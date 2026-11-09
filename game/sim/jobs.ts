// Jobs at the depot (plan 34, its simplest form): carry jobs the home sector's NPC depot (plan 49)
// posts for the whole world, "bring N of an item", paying goods into the deliverer's cargo. At most JOBS_OPEN are open at once; a job
// done is replaced JOB_REPOST seconds of sim time later. What a job asks and pays comes from the
// world seed and the job's number, from templates that follow the climb (plan 36): the first asks
// for the universal materials and pays in metals a trip away; after a Furnace is welded, metal
// ingots for rarer ones; after an Alembic, composites for an exotic. State: state.jobs.
// Types only from world.ts, so this module has no runtime cycle with it.
import { hashSeed } from "./rng.js";
import { addItem, totalOf, shipCapacity, type Items } from "./economy.js";
import { KIT_FUEL, FUEL_RESERVE, reserveOf } from "./catalog.js";
import { npcIdOf } from "./npc.js";
import type { WorldState, Ship } from "./world.js";

export type Job = { id: string; item: string; n: number; pays: Items; postedAt: number };
export type JobsState = { open: Job[]; posted: number; nextAt: number; done: number };
export const JOBS_OPEN = 3;
export const JOB_REPOST = 120;

type Template = { after: string | null; asks: [string, number][]; pays: Items[] };
// Every number here is a proposal until a playtest (plan 34).
export const JOB_TEMPLATES: Template[] = [
  { after: null, asks: [["Aluminum ingot", 8], ["Ceramic", 6], ["Glass", 6], ["Carbon", 8]], pays: [{ "Copper ingot": 2 }, { "Zinc ingot": 2 }, { "Tungsten ingot": 1 }, { "Iron ingot": 2 }] },
  { after: "furnace", asks: [["Copper ingot", 4], ["Zinc ingot", 4], ["Aluminum ingot", 12], ["Ceramic", 10]], pays: [{ "Tungsten ingot": 2 }, { "Iron ingot": 3 }, { "Titanium ingot": 2 }, { "Lithium ingot": 2 }] },
  { after: "alembic", asks: [["Steel", 3], ["Alloy", 3], ["Carbide", 2], ["Plastic", 3]], pays: [{ Isotope: 1 }, { "Titanium ingot": 3 }, { Carbide: 2 }, { "Iron ingot": 4 }] },
];

export function emptyJobs(): JobsState { return { open: [], posted: 0, nextAt: 0, done: 0 }; }
// A template opens once its block has been welded somewhere in the world (plan 34).
const weldedAnywhere = (state: WorldState, block: string) => state.structures.some((s) => s.pieces.some((q) => q.welded && q.block === block)) || state.ships.some((s) => s.pieces.some((q) => q.welded && q.block === block));
const up = (s: string) => s.toUpperCase();
export const paysText = (pays: Items) => Object.entries(pays).map(([k, n]) => `${n} ${k}`).join(", ");

// The job numbered k: the highest template the world has opened weighs most, the rest stay possible.
function makeJob(state: WorldState, k: number): Job {
  const open = JOB_TEMPLATES.filter((t) => !t.after || weldedAnywhere(state, t.after));
  const h = (what: string) => hashSeed(`${state.seed}:job:${k}:${what}`);
  const tpl = open[h("tier") % 3 === 0 ? h("any") % open.length : open.length - 1];
  const taken = new Set(state.jobs?.open.map((j) => j.item));
  const asks = tpl.asks.filter(([item]) => !taken.has(item)), from = asks.length ? asks : tpl.asks;
  const [item, n] = from[h("ask") % from.length];
  const pays = tpl.pays.filter((p) => !(item in p));
  return { id: `j${k}`, item, n, pays: { ...pays[h("pay") % pays.length] }, postedAt: state.t };
}

// Posts jobs while fewer than JOBS_OPEN are open and the repost time has come (the tick calls it).
export function tickJobs(state: WorldState): string[] {
  const j = (state.jobs ??= emptyJobs()), lines: string[] = [];
  while (j.open.length < JOBS_OPEN && state.t >= j.nextAt) {
    const job = makeJob(state, ++j.posted);
    j.open.push(job);
    lines.push(`JOB AT ${depotName(state)}: BRING ${job.n} ${up(job.item)}. PAYS ${up(paysText(job.pays))}`);
  }
  return lines;
}

// The board is the home depot's (plan 22: there is no hub): its id and name.
export function depotId(state: WorldState): string { return npcIdOf(state.galaxy.home); }
export function depotName(state: WorldState): string { return up(state.structures.find((s) => s.id === depotId(state))?.name ?? "THE DEPOT"); }
function atDepot(state: WorldState, ship: Ship): boolean { return !ship.warp && ship.pad?.structure === depotId(state); }
// What a delivery draws from: the ship's cargo, less its fuel reserves (Carbon's always; the depot's
// pool never joins a ship's, plan 49).
function have(ship: Ship, item: string): number { return Math.max(0, (ship.items[item] || 0) - Math.max(item === KIT_FUEL ? FUEL_RESERVE : 0, reserveOf(ship.pieces, item))); }
const payRoom = (ship: Ship, job: Job) => shipCapacity(ship.pieces) - totalOf(ship.items) + job.n - totalOf(job.pays);
// Why a job cannot be delivered now, or null: the bar and the sheet grey with it, the server refuses with it.
export function canDeliver(state: WorldState, ship: Ship, id: string): string | null {
  const job = state.jobs?.open.find((q) => q.id === id);
  if (!job) return "NO SUCH JOB";
  if (!atDepot(state, ship)) return `DOCK AT ${depotName(state)} TO DELIVER`;
  const n = have(ship, job.item);
  if (n < job.n) return `NEED ${job.n} ${up(job.item)}, HAVE ${n}`;
  return payRoom(ship, job) < 0 ? "NO ROOM FOR THE PAY" : null;
}
// Delivers a job: its items from the cargo, its pay into the cargo. Returns the refusal, or null.
export function deliverJob(state: WorldState, ship: Ship, id: string, log: (line: string) => void): string | null {
  const why = canDeliver(state, ship, id);
  if (why) return why;
  const j = state.jobs!, job = j.open.find((q) => q.id === id)!;
  take(ship.items, job.item, job.n);
  for (const [k, n] of Object.entries(job.pays)) addItem(ship.items, k, n);
  j.open = j.open.filter((q) => q !== job); j.done++;
  j.nextAt = state.t + JOB_REPOST;
  log(`JOB DONE: ${job.n} ${up(job.item)} BY ${ship.name}. PAID ${up(paysText(job.pays))}`);
  return null;
}
function take(items: Items, k: string, n: number): void { if (n <= 0) return; items[k] -= n; if (items[k] <= 0) delete items[k]; }
