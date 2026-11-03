// Jobs at the hub (plan 34, its simplest form): carry jobs the hub posts for the whole world, "bring
// N of an item", paying goods into the deliverer's cargo. At most JOBS_OPEN are open at once; a job
// done is replaced JOB_REPOST seconds of sim time later. What a job asks and pays comes from the
// world seed and the job's number, from templates that follow the climb (plan 36): the first asks
// for the universal materials and pays in metals a trip away; after a Furnace is welded, metal
// ingots for rarer ones; after a Chemistry Lab, composites for an exotic. State: state.jobs.
// Types only from world.ts, so this module has no runtime cycle with it.
import { hashSeed } from "./rng.js";
import { addItem, totalOf, shipCapacity, type Items } from "./economy.js";
import { FUEL_ITEM, FUEL_RESERVE } from "./catalog.js";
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
  { after: "lab", asks: [["Steel", 3], ["Alloy", 3], ["Carbide", 2], ["Plastic", 3]], pays: [{ Isotope: 1 }, { "Titanium ingot": 3 }, { Carbide: 2 }, { "Iron ingot": 4 }] },
];

export function emptyJobs(): JobsState { return { open: [], posted: 0, nextAt: 0, done: 0 }; }
const up = (s: string) => s.toUpperCase();
export const paysText = (pays: Items) => Object.entries(pays).map(([k, n]) => `${n} ${k}`).join(", ");

// The job numbered k: the highest template the world has opened weighs most, the rest stay possible.
function makeJob(state: WorldState, k: number): Job {
  const open = JOB_TEMPLATES.filter((t) => !t.after || state.unlocked.includes(t.after as never));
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
    lines.push(`JOB AT THE HUB: BRING ${job.n} ${up(job.item)}. PAYS ${up(paysText(job.pays))}`);
  }
  return lines;
}

// Where a delivery draws from: the ship's cargo (less its fuel reserve), then the hub's pool.
function atHub(state: WorldState, ship: Ship): boolean { return ship.sectorIndex === state.galaxy.home && (ship.landed === "hub" || ship.pad?.structure === "hub"); }
function have(state: WorldState, ship: Ship, item: string): number {
  const hub = state.structures.find((s) => s.id === "hub");
  const cargo = Math.max(0, (ship.items[item] || 0) - (item === FUEL_ITEM ? FUEL_RESERVE : 0));
  return cargo + (hub?.items[item] || 0);
}
// Why a job cannot be delivered now, or null: the bar and the sheet grey with it, the server refuses with it.
export function canDeliver(state: WorldState, ship: Ship, id: string): string | null {
  const job = state.jobs?.open.find((q) => q.id === id);
  if (!job) return "NO SUCH JOB";
  if (!atHub(state, ship)) return "DOCK AT THE HUB TO DELIVER";
  const n = have(state, ship, job.item);
  return n < job.n ? `NEED ${job.n} ${up(job.item)}, HAVE ${n}` : null;
}
// Delivers a job: its items from the cargo, then the hub's pool; its pay into the cargo as far as it
// has room, the rest into the hub's pool. Returns the refusal, or null.
export function deliverJob(state: WorldState, ship: Ship, id: string, log: (line: string) => void): string | null {
  const why = canDeliver(state, ship, id);
  if (why) return why;
  const j = state.jobs!, job = j.open.find((q) => q.id === id)!, hub = state.structures.find((s) => s.id === "hub")!;
  const fromCargo = Math.min(job.n, Math.max(0, (ship.items[job.item] || 0) - (job.item === FUEL_ITEM ? FUEL_RESERVE : 0)));
  take(ship.items, job.item, fromCargo); take(hub.items, job.item, job.n - fromCargo);
  for (const [k, n] of Object.entries(job.pays)) {
    const room = Math.max(0, shipCapacity(ship.pieces) - totalOf(ship.items)), toCargo = Math.min(n, room);
    addItem(ship.items, k, toCargo); addItem(hub.items, k, n - toCargo);
  }
  j.open = j.open.filter((q) => q !== job); j.done++;
  j.nextAt = state.t + JOB_REPOST;
  log(`JOB DONE: ${job.n} ${up(job.item)} BY ${ship.name}. PAID ${up(paysText(job.pays))}`);
  return null;
}
function take(items: Items, k: string, n: number): void { if (n <= 0) return; items[k] -= n; if (items[k] <= 0) delete items[k]; }
