// Research (plan 56): Data per crew, the blocks a crew knows and its firsts. Data comes from
// firsts (the first time a crew's grids make a material or hold a new raw), samples brought home
// from a surface and read when the ship sets down at a base, and Records read by a base's
// Computer. It is spent in the picker: a block outside the starter set is greyed with its price
// until learned. The Computer-tier gate (cores.ts) sits above this one.
import type { Ship, WorldState } from "./world.js";
import { crewOf } from "./crew.js";
import { blockOf, itemOf, BLOCKS, NOT_IN_GAME } from "./catalog.js";
import { crewById } from "./crew.js";
import { isBaseCore } from "./cores.js";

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
  return `LEARN ${blockOf(block).name.toUpperCase()}: ${priceOf(block)} DATA`;
}
// `learn {block}`: spends the crew's Data and writes the block into what it knows.
export function learn(state: WorldState, ship: Ship, block: string): string | null {
  if (!BLOCKS.some((b) => b.id === block)) return "UNKNOWN BLOCK";
  if (blockOf(block).notYet) return `${blockOf(block).name.toUpperCase()}: ${NOT_IN_GAME}`;
  const crew = crewOf(state, ship.id);
  if (!crew) return "NO CREW";
  if (crew.known.includes(block)) return "ALREADY KNOWN";
  const price = priceOf(block);
  if (crew.data < price) return `NEEDS ${price} DATA`;
  crew.data -= price;
  crew.known.push(block);
  state.log.push(`${ship.name} learned ${blockOf(block).name}`);
  return null;
}
// Every block known at once: scripts testing other mechanics, and plan 34's chains use grant.
export function knowAll(state: WorldState): void {
  for (const crew of state.crews) crew.known = BLOCKS.map((b) => b.id);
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
      }
    } else delete s.recordAt;
  }
}

// Sight (plan 51, gated by plan 47's Sensor): the views above a surface (its planet's orbit, the
// system and the galaxy) open once a ship or base of the crew has a Sensor welded. Until then a
// ship on a surface sees only the surface and below; a ship off the ground keeps its planet's orbit,
// since that is where it is, and the system and galaxy stay shut.
export const SIGHT_TIERS = ["planet", "system", "galaxy"];
export const SIGHT_REFUSAL = "NEEDS A SENSOR";
const hasWelded = (pieces: { block?: string; welded?: boolean }[] | undefined, block: string) => !!pieces?.some((q) => q.welded && q.block === block);
export function hasSensor(state: WorldState, ship: Ship): boolean {
  const crew = crewOf(state, ship.id), ids = new Set(crew ? [...crew.members, ship.id] : [ship.id]);
  if (state.ships.some((s) => ids.has(s.id) && hasWelded(s.pieces, "sensor"))) return true;
  return !!crew && state.structures.some((s) => s.access?.crew === crew.id && hasWelded(s.pieces, "sensor"));
}
// Why this ship may not zoom out to a view tier (galaxy, system, planet, surface, structure, ship), or null.
export function canZoomOut(state: WorldState, ship: Ship | null | undefined, tier: string): string | null {
  if (!ship || !SIGHT_TIERS.includes(tier)) return null;
  if (tier === "planet" && !ship.surface) return null;
  return hasSensor(state, ship) ? null : SIGHT_REFUSAL;
}
