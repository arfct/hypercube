// Research (plan 56): Data per crew, the blocks a crew knows and its firsts. Data comes from
// firsts (the first time a crew's grids make a material or hold a new raw), samples brought home
// from a surface and read when the ship sets down at a base, and Records read by a base's
// Computer. It is spent in the picker: a block outside the starter set is greyed with its price
// until learned. The Computer-tier gate (cores.ts) sits above this one.
import type { Ship, WorldState } from "./world.js";
import { crewOf, type Crew } from "./crew.js";
import { RESEARCH_SECONDS } from "./constants.js";
import { blockOf, itemOf, BLOCKS, NOT_IN_GAME } from "./catalog.js";
import { crewById } from "./crew.js";
import { isBaseCore } from "./cores.js";
import { recordFor, recordLine } from "./records.js";

// Known from the start (plan 56, Settled 4).
export const STARTER_KNOWN: string[] = ["cockpit", "cargo", "wheels", "armor", "pad", "computer", "storage", "furnace", "generator", "sensor"];

// The stage of place of each item (plan 36's stage table): the first stage whose reach holds it.
const STAGE_OF: Record<string, number> = {
  Stone: 1, Resin: 1, Clay: 1, Coal: 1, Quartz: 1, "Copper ore": 1, "Iron ore": 1,
  Ceramic: 1, Carbon: 1, Glass: 1, "Copper ingot": 1, "Iron ingot": 1,
  "Aluminum ore": 2, "Zinc ore": 2, "Lead ore": 2, "Aluminum ingot": 2, "Zinc ingot": 2, "Lead ingot": 2, Vitriol: 2, Gold: 2,
  Steel: 2, Alloy: 2, Plastic: 2, Propellant: 2,
  "Tungsten ore": 3, "Titanium ore": 3, "Silver ore": 3, Regolith: 3, "Tungsten ingot": 3, "Silver ingot": 3, "Titanium ingot": 3, Carbide: 3,
  "Lithium ore": 4, "Lithium ingot": 4, Scrap: 4, Argon: 4, Methane: 4, Hydrogen: 4,
  Isotope: 5, Lattice: 5, Culture: 5, Quintessence: 5,
};
const RAW_WORTH = [0, 50, 100, 200, 300, 500], MATERIAL_WORTH = [0, 100, 200, 400, 600, 1000];
const COMPOSITE_WORTH: Record<string, number> = { Steel: 300, Alloy: 300, Plastic: 300, Propellant: 300, Carbide: 500, Isotope: 1000, Lattice: 1000, Culture: 1000, Quintessence: 1000 };
export function stageOfItem(name: string): number { return STAGE_OF[name] ?? 1; }
// What a first of this item is worth (plan 56, Worth by stage of place); 0 for items that give none (Record).
export function firstWorth(name: string): number {
  const it = itemOf(name);
  if (!it || name === "Record") return 0;
  if (it.stage === "raw" || it.stage === "gas") return RAW_WORTH[stageOfItem(name)];
  if (it.stage === "material") return MATERIAL_WORTH[stageOfItem(name)];
  return COMPOSITE_WORTH[name] ?? 0;
}
// What a sample is worth by the surface it lies on (plan 56): the home planet's landing face 25,
// its other faces 50, its moon 100, other bodies of the home sector 400, elsewhere 800.
export const SAMPLE_WORTH = { landing: 25, face: 50, moon: 100, system: 400, far: 800 } as const;
export const RECORD_WORTH = 500;
export const RECORD_READ_SECONDS = 10;

export function priceOf(block: string): number { return blockOf(block).price ?? 0; }
export function knownFor(state: WorldState, ship: Ship): Set<string> { return new Set(crewOf(state, ship.id)?.known ?? STARTER_KNOWN); }
export function isKnown(state: WorldState, ship: Ship, block: string): boolean { return knownFor(state, ship).has(block); }
export function dataOf(state: WorldState, ship: Ship): number { return crewOf(state, ship.id)?.data ?? 0; }
// Why a block cannot be welded by this ship's crew yet, or null: the picker's grey reason.
export function learnReason(state: WorldState, ship: Ship, block: string): string | null {
  if (blockOf(block).notYet) return `${blockOf(block).name.toUpperCase()}: ${NOT_IN_GAME}`;
  if (isKnown(state, ship, block)) return null;
  if (researchOf(state, ship)?.block === block) return `RESEARCHING ${blockOf(block).name.toUpperCase()}`;
  return `LEARN ${blockOf(block).name.toUpperCase()}: ${priceOf(block)} DATA`;
}
// Research takes time (plan 72, Decision 1): what the ship's crew is learning now, or null. t0 and
// t1 are sim times; the block is known when the clock reaches t1 (finishResearch).
export type Research = { block: string; t0: number; t1: number };
export function researchOf(state: WorldState, ship: Ship): Research | null { return crewOf(state, ship.id)?.research ?? null; }
// The seconds a crew's research has left, 0 with none.
export function researchLeft(state: WorldState, ship: Ship): number { const r = researchOf(state, ship); return r ? Math.max(0, r.t1 - state.t) : 0; }
// `learn {block}`: spends the crew's Data and starts the research, which ends RESEARCH_SECONDS
// later; a crew learns one block at a time, and a second learn is refused naming the one under way.
export function learn(state: WorldState, ship: Ship, block: string): string | null {
  if (!BLOCKS.some((b) => b.id === block)) return "UNKNOWN BLOCK";
  if (blockOf(block).notYet) return `${blockOf(block).name.toUpperCase()}: ${NOT_IN_GAME}`;
  const crew = crewOf(state, ship.id);
  if (!crew) return "NO CREW";
  if (crew.known.includes(block)) return "ALREADY KNOWN";
  if (crew.research) return `RESEARCHING ${blockOf(crew.research.block).name.toUpperCase()}`;
  const price = priceOf(block);
  if (crew.data < price) return `NEEDS ${price} DATA`;
  crew.data -= price;
  crew.research = { block, t0: state.t, t1: state.t + RESEARCH_SECONDS };
  state.log.push(`${ship.name} is researching ${blockOf(block).name}: ${RESEARCH_SECONDS} s`.toUpperCase());
  return null;
}
// The research whose time is up at the state's clock becomes known; returns a line for each. The
// step calls it every tick and the fast-forward once at the end of the absence, so a world that
// slept across t1 wakes with the block known.
export function finishResearch(state: WorldState): string[] {
  const lines: string[] = [];
  for (const crew of state.crews ?? []) {
    const r = crew.research;
    if (!r || state.t < r.t1 - 1e-6) continue;
    crew.research = null;
    if (BLOCKS.some((b) => b.id === r.block) && !crew.known.includes(r.block)) { crew.known.push(r.block); lines.push(`${crew.name} learned ${blockOf(r.block).name}`); }
  }
  return lines;
}
// Ends a crew's research now, whatever its time: the tests of other mechanics, which learn and build in one breath.
export function researchNow(state: WorldState, crew: Crew | undefined): void {
  if (!crew?.research) return;
  crew.research.t1 = state.t;
  finishResearch(state);
}
// Every block known at once: scripts testing other mechanics, and plan 34's chains use grant.
export function knowAll(state: WorldState): void {
  for (const crew of state.crews) { crew.known = BLOCKS.map((b) => b.id); crew.research = null; }
}
// A block given, not bought (plan 34's chains).
export function grant(state: WorldState, ship: Ship, block: string): void {
  const crew = crewOf(state, ship.id);
  if (crew && !crew.known.includes(block)) { crew.known.push(block); state.log.push(`${ship.name} learned ${blockOf(block).name}`); }
}
export function credit(state: WorldState, ship: Ship, amount: number, reason: string): void {
  const crew = crewOf(state, ship.id);
  if (!crew || amount <= 0) return;
  crew.data += amount;
  state.log.push(`${reason}: +${amount} DATA`);
}
// A first: the item's name goes into the crew's firsts once, and its worth into Data.
export function noteFirst(state: WorldState, ship: Ship | null | undefined, item: string): void {
  const crew = ship ? crewOf(state, ship.id) : undefined;
  if (!crew || crew.firsts.includes(item)) return;
  const worth = firstWorth(item);
  if (!worth) return;
  crew.firsts.push(item);
  crew.data += worth;
  state.log.push(`FIRST ${item.toUpperCase()}: +${worth} DATA`);
}
// Samples a ship carries unread (plan 56): read into the crew's Data where it sets down at a base.
export function readUnread(state: WorldState, ship: Ship): void {
  const n = ship.unread ?? 0;
  if (n <= 0) return;
  ship.unread = 0;
  credit(state, ship, n, "SAMPLES READ");
}

// Once a second: firsts for every item a crew's grids hold, and a base's Computer reading one
// Record from the pool every RECORD_READ_SECONDS, crediting the base's crew (the unloader is not
// kept on pool items).
export function tickResearch(state: WorldState): void {
  for (const ship of state.ships) for (const [item, n] of Object.entries(ship.items)) if (n > 0) noteFirst(state, ship, item);
  for (const s of state.structures) {
    const crew = crewById(state, s.access?.crew);
    if (!crew) continue;
    for (const [item, n] of Object.entries(s.items)) if (n > 0 && !crew.firsts.includes(item)) {
      const worth = firstWorth(item);
      if (!worth) continue;
      crew.firsts.push(item); crew.data += worth; state.log.push(`FIRST ${item.toUpperCase()}: +${worth} DATA`);
    }
    if ((s.items.Record ?? 0) > 0 && s.pieces.some((q) => q.welded && isBaseCore(q.block))) {
      s.recordAt ??= state.t;
      if (state.t - s.recordAt >= RECORD_READ_SECONDS) {
        s.items.Record -= 1; if (s.items.Record <= 0) delete s.items.Record;
        s.recordAt = state.t;
        const worth = RECORD_WORTH;
        crew.data += worth; state.log.push(`RECORD READ: +${worth} DATA`);
        // The Record's text (plan 11, step 5): the log prints what was read.
        state.log.push(recordLine(recordFor(state.seed, s.id, state.t)));
      }
    } else delete s.recordAt;
  }
}

// Sight (plan 51): every view is open. The Sensor gated the orbit, system and galaxy views until plan 47's
// amendment of 2026-11-15 made it a material sensor (world.ts, sensesFace). canZoomOut stays as the one place a
// later gate goes; today it refuses nothing.
export const SIGHT_TIERS = ["planet", "system", "galaxy"];
export function canZoomOut(_state: WorldState, _ship: Ship | null | undefined, _tier: string): string | null {
  return null;
}
