// NPC bases (plan 49): a small welded station the seed places in the space of one planet, one in
// the home sector and about one sector in three elsewhere. Nothing here is stored but the
// structure itself; which sectors hold one, the base's name, kind and trade table are derived
// from the world seed, so the client and the server agree and a table never moves (plan 33).
import * as K from "./constants.js";
import { hashSeed, makeRng, Bag, type Rng } from "./rng.js";
import { TYPE_ORES, surfaceType } from "./surface.js";
import { neighboursOf, laneBetween, type Galaxy, type Region } from "./galaxy.js";
import type { Sector, Planet } from "./universe.js";
import type { Structure, Piece, PieceKind, Profile } from "./world.js";
import type { BlockId } from "./catalog.js";
import { orientOfDir } from "./orient.js";

export type NpcKind = "Depot" | "Works" | "Archive";
export type RowShape = "Staple" | "Swap" | "Composite" | "Exotic" | "Buy-back" | "Supply" | "Import";
// A row of a trade table: take takeN of one item from the ship's cargo, give giveN of another;
// standing is the least standing at this base that may take it (plan 33). floor: the least the row
// ever takes, where the standing discount stops (plan 64); absent, 1.
export type TradeRow = { shape: RowShape; take: string; takeN: number; give: string; giveN: number; standing: number; floor?: number };
export type NpcBase = { id: string; sectorIndex: number; name: string; kind: NpcKind; region: Region; faction: string; planet: string; sells: string; wants: string; rows: TradeRow[] };

export const NPC_PREFIX = "npc-";
export const NPC_CHANCE = 3; // one sector in three (plan 49)
export const KIND_OF: Record<Region, NpcKind> = { rim: "Depot", middle: "Works", core: "Archive" };
// Each kind is one power's house (lore/powers.md): the Quiet Ledger keeps the Depots on the rim, the
// Cinnabar Furnace the Works in the middle, the Readers the Archives at the core.
export const FACTION_OF: Record<NpcKind, string> = { Depot: "The Quiet Ledger", Works: "The Cinnabar Furnace", Archive: "The Readers" };
// What each kind sells and wants (plan 49's table; the Readers' Culture is the Spirit of lore/the-art.md).
export const EXOTIC_OF: Record<NpcKind, { sells: string; wants: string; composite: string }> = {
  Depot: { sells: "Isotope", wants: "Lattice", composite: "Steel" },
  Works: { sells: "Lattice", wants: "Isotope", composite: "Alloy" },
  Archive: { sells: "Culture", wants: "Lattice", composite: "Carbide" },
};
// The table's numbers, proposals sized to the starter ship's hold of 20 (plan 49, The trade table).
export const ROW_RATES: Record<RowShape, { takeN: number; giveN: number; standing: number }> = {
  Staple: { takeN: 5, giveN: 2, standing: 0 },
  Swap: { takeN: 4, giveN: 3, standing: 0 },
  Composite: { takeN: 6, giveN: 2, standing: 1 },
  Exotic: { takeN: 4, giveN: 1, standing: 3 },
  "Buy-back": { takeN: 1, giveN: 3, standing: 0 },
  Supply: { takeN: 4, giveN: 3, standing: 0 },
  Import: { takeN: 4, giveN: 1, standing: 3 },
};
// Standing (plan 33): 0 to 10 a crew a base, and each point lowers what a row takes by 5%.
export const STANDING_MAX = 10;
export const STANDING_DISCOUNT = 0.05;
// What a row takes at a standing: 5% less a point, rounded up, never under 1 and never under the
// row's floor.
export function rowTakes(row: TradeRow, standing: number): number {
  return Math.max(1, row.floor ?? 1, Math.ceil(row.takeN * (1 - STANDING_DISCOUNT * Math.min(standing, STANDING_MAX)) - 1e-9));
}
// A discount never makes a circle of rows at one base pay (plan 64): walking rows that lead back to
// the goods they started from must return less than it took, at every standing. Standing by
// standing, a row whose next point of discount would close such a circle keeps the take it had, and
// that take is its floor. Tables are a dozen rows at most, so every circle is walked.
function payingCycle(rows: TradeRow[], standing: number): number[] | null {
  const open = rows.map((r) => standing >= r.standing), rate = rows.map((r) => r.giveN / rowTakes(r, standing));
  const walk = (start: string, at: string, path: number[], product: number): number[] | null => {
    for (let i = 0; i < rows.length; i++) {
      if (!open[i] || rows[i].take !== at || path.includes(i)) continue;
      if (rows[i].give === start) { if (product * rate[i] >= 1 - 1e-9) return [...path, i]; continue; }
      if (path.some((k) => rows[k].take === rows[i].give)) continue;
      const hit = walk(start, rows[i].give, [...path, i], product * rate[i]);
      if (hit) return hit;
    }
    return null;
  };
  for (let i = 0; i < rows.length; i++) { if (!open[i]) continue; const hit = walk(rows[i].take, rows[i].give, [i], rate[i]); if (hit) return hit; }
  return null;
}
export function withFloors(rows: TradeRow[]): TradeRow[] {
  const out = rows.map((r) => ({ ...r }));
  for (let standing = 1; standing <= STANDING_MAX; standing++) {
    const before = out.map((r) => rowTakes(r, standing - 1));
    for (let guard = 0; guard < 100; guard++) {
      const cycle = payingCycle(out, standing);
      if (!cycle) break;
      const fell = cycle.filter((i) => rowTakes(out[i], standing) < before[i]);
      if (!fell.length) break; // a circle that pays at the listed rates: no floor mends it (check-trade.mjs fails on it)
      for (const i of fell) out[i].floor = before[i];
    }
  }
  return out;
}

// What the home base imports besides its Supply rows (plan 49, amended): what the Folding Core needs
// that the home sector cannot give before its first warp. The Lattice is the middle's exotic, a lane
// or more away; Hydrogen is drawn only by a Condenser on an exotic world, which a home sector may
// lack. Taken whole like any row, outside the Exotic row's daily cap.
export const HOME_IMPORTS = ["Lattice", "Hydrogen"];
// What the home base supplies besides its five rows (plan 49, The home base): Carbon and Aluminum
// ingot always (the fuel, the Steel and Carbide every climb burns through, and the starter metal a
// sector can run short of), and each later metal the home sector has no ore of, so a crew is never
// stuck below the Folding Core for something it cannot mine.
export const HOME_SUPPLY = ["Carbon", "Aluminum ingot", "Titanium ingot", "Iron ingot"];
const HOME_ALWAYS = new Set(["Carbon", "Aluminum ingot"]);
const UNIVERSAL = ["Aluminum ingot", "Ceramic", "Glass", "Carbon"];
const METALS = ["Zinc ingot", "Copper ingot", "Tungsten ingot", "Iron ingot", "Titanium ingot", "Lithium ingot"];
// A House is named for a place, a founder or an ordinal (lore/style.md): Depots and Works for their
// first factor (KESSLER DEPOT, OLM WORKS), Archives by ordinal (THE THIRD ARCHIVE).
const NAMES = ["Kessler", "Olm", "Vanta", "Meridian", "Pell", "Ostrander", "Quill", "Harrow", "Lumen", "Tarsk", "Brine", "Calder", "Ebb", "Fennick", "Grist", "Ixley"];
const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"];
// One pull from NAMES for every kind, so an Archive's table draws the same numbers it always did.
function houseName(rng: Rng, kind: NpcKind): string {
  const pulled = new Bag(NAMES).pull(rng);
  return (kind === "Archive" ? `The ${ORDINALS[NAMES.indexOf(pulled) % ORDINALS.length]} Archive` : `${pulled} ${kind}`).toUpperCase();
}

export const isNpcId = (id: string | null | undefined): boolean => typeof id === "string" && id.startsWith(NPC_PREFIX);
export const isNpcBase = (s: { id: string } | null | undefined): boolean => !!s && isNpcId(s.id);
export const npcIdOf = (sectorIndex: number): string => `${NPC_PREFIX}${sectorIndex}`;
export const npcSectorOfId = (id: string): number => Number(id.slice(NPC_PREFIX.length));

// The sectors that hold an NPC base: home always (so trade is met in the first hour), each other
// sector one chance in three from its seed, and the nearest neighbour of home when none rolled one
// (plan 49, so the R4 exotic is never more than a lane away).
const sectorsCache = new Map<string, Set<number>>();
export function npcSectors(g: Galaxy): Set<number> {
  const key = `${g.count}\n${g.seed}`;
  const hit = sectorsCache.get(key);
  if (hit) return hit;
  const out = new Set<number>([g.home]);
  for (const s of g.sectors) if (s.index !== g.home && hashSeed(`${s.seed}:npc`) % NPC_CHANCE === 0) out.add(s.index);
  const near = neighboursOf(g, g.home);
  if (near.length && !near.some((i) => out.has(i))) out.add(near.reduce((a, b) => (laneBetween(g, g.home, a)![2] <= laneBetween(g, g.home, b)![2] ? a : b)));
  sectorsCache.set(key, out);
  return out;
}

// The metal ingots the sector's bodies hold the ores of.
function metalsIn(sector: Sector): Set<string> {
  const out = new Set<string>();
  for (const p of [...sector.planets, ...(sector.moons ?? [])]) for (const ore of TYPE_ORES[surfaceType(p)]) out.add(ore.replace(" ore", " ingot"));
  return out;
}
// The sector's commonest metal: the one most bodies hold as their primary ore (ties by the METALS order).
function commonestMetal(sector: Sector): string {
  const n: Record<string, number> = {};
  for (const p of [...sector.planets, ...(sector.moons ?? [])]) { const m = TYPE_ORES[surfaceType(p)][0].replace(" ore", " ingot"); n[m] = (n[m] || 0) + 1; }
  return METALS.reduce((a, b) => ((n[b] || 0) > (n[a] || 0) ? b : a));
}
// The planet an NPC base holds at: the outermost, the one nearest the sector's rim and the lane edges.
export function npcPlanet(sector: Sector): Planet { return sector.planets[sector.planets.length - 1]; }

// The base in a sector, or null when the seed put none there.
const baseCache = new Map<string, NpcBase | null>();
export function npcBaseOf(g: Galaxy, sectorIndex: number, sector: Sector): NpcBase | null {
  const key = `${g.count}\n${g.seed}\n${sectorIndex}`;
  if (baseCache.has(key)) return baseCache.get(key)!;
  let base: NpcBase | null = null;
  if (npcSectors(g).has(sectorIndex)) {
    const gs = g.sectors[sectorIndex], rng = makeRng(hashSeed(`${gs.seed}:npc:table`)), kind = KIND_OF[gs.region], ex = EXOTIC_OF[kind];
    const name = houseName(rng, kind), faction = FACTION_OF[kind].toUpperCase();
    rng.next(); // the draw the faction once took; kept so no existing base's table moves (plan 33)
    base = { id: npcIdOf(sectorIndex), sectorIndex, name, kind, region: gs.region, faction, planet: npcPlanet(sector).id, sells: ex.sells, wants: ex.wants, rows: withFloors([...tableOf(rng, sector, kind), ...(sectorIndex === g.home ? [...supplyRows(sector), ...importRows(kind)] : [])]) };
  }
  baseCache.set(key, base);
  return base;
}

// Five rows, one of each shape (plan 49): the Staple gives a metal ingot the sector lacks, the Swap
// trades a metal it has for another it lacks, the Composite row gives the composite the Exotic row
// takes, so a crew can reach the exotic from the universal materials alone.
function tableOf(rng: Rng, sector: Sector, kind: NpcKind): TradeRow[] {
  const ex = EXOTIC_OF[kind], have = metalsIn(sector);
  const lacks = METALS.filter((m) => !have.has(m)), held = METALS.filter((m) => have.has(m));
  const missing = rng.pick(lacks.length ? lacks : METALS);
  const swapFrom = rng.pick(held.length ? held : METALS.filter((m) => m !== missing));
  const swapTo = rng.pick((lacks.length > 1 ? lacks : METALS).filter((m) => m !== swapFrom && m !== missing)) ?? missing;
  const row = (shape: RowShape, take: string, give: string): TradeRow => ({ shape, take, give, ...ROW_RATES[shape] });
  return [
    row("Staple", rng.pick(UNIVERSAL), missing),
    row("Swap", swapFrom, swapTo),
    row("Composite", rng.pick(UNIVERSAL), ex.composite),
    row("Exotic", ex.composite, ex.sells),
    row("Buy-back", ex.wants, ex.composite),
    // An Archive sells Records (plan 56): a Staple-shaped sixth row, after the five so no index moves.
    ...(kind === "Archive" ? [row("Staple", ex.composite, "Record")] : []),
  ];
}

// The home base's Supply rows, after the five so no row's index moves: the sector's commonest metal
// for Carbon and Aluminum ingot, and for each other HOME_SUPPLY metal the sector holds no ore of.
function supplyRows(sector: Sector): TradeRow[] {
  const have = metalsIn(sector), take = commonestMetal(sector);
  return HOME_SUPPLY.filter((give) => give !== take && (HOME_ALWAYS.has(give) || !have.has(give))).map((give) => ({ shape: "Supply" as RowShape, take, give, ...ROW_RATES.Supply }));
}

// The home base's Import rows, after its Supply rows: each takes the composite its Exotic row takes.
function importRows(kind: NpcKind): TradeRow[] {
  return HOME_IMPORTS.map((give) => ({ shape: "Import" as RowShape, take: EXOTIC_OF[kind].composite, give, ...ROW_RATES.Import }));
}

// The station (plan 49): a welded 4 by 4 block two layers high with its Computer and a Storage on
// the roof, slopes round the roof's edge and two Pads either side, along x or y by the seed. It is
// never edited, so its ids only need to be unique. Open to all, with no owner (plan 23).
const HALF = K.STRUCTURE_CELLS / 2;
export function npcStructure(base: NpcBase, sector: Sector): Structure {
  const rng = makeRng(hashSeed(`${sector.seed}:npc:layout`)), alongX = rng.next() < 0.5, accent = ["#6FE3E0", "#FFC79A", "#FFB7D5"][rng.int(0, 2)];
  const pieces: Piece[] = [];
  const put = (x: number, y: number, z: number, kind: PieceKind, dir: string, color: string, block: BlockId, profile: Profile = "straight") =>
    pieces.push({ id: `${base.id}-${x}-${y}-${z}`, x, y, z, kind, dir, orient: orientOfDir(kind, dir), profile, color, welded: true, by: "", block });
  for (let z = 0; z < 2; z++) for (let y = HALF - 2; y < HALF + 2; y++) for (let x = HALF - 2; x < HALF + 2; x++) put(x, y, z, "cube", "", "#B7B7FF", "armor");
  put(HALF - 1, HALF - 1, 2, "cube", "", accent, "computer");
  put(HALF, HALF, 2, "cube", "", accent, "storage");
  for (let i = HALF - 2; i < HALF + 2; i++) { put(i, HALF - 2, 2, "slope", "N", "#B7B7FF", "armor", "convex"); put(i, HALF + 1, 2, "slope", "S", "#B7B7FF", "armor", "convex"); }
  const pads: [number, number][] = alongX ? [[HALF - 4, HALF], [HALF + 3, HALF - 1]] : [[HALF, HALF - 4], [HALF - 1, HALF + 3]];
  for (const [x, y] of pads) pieces.push({ id: `${base.id}-pad-${x}-${y}`, x, y, z: 0, kind: "flat", dir: "", orient: 0, profile: "straight", color: accent, welded: true, by: "", block: "pad" });
  const p = npcPlanet(sector), a = rng.next() * 2 * Math.PI, r = p.radius * K.HOLD_RADII;
  return { id: base.id, name: base.name, planet: base.planet, plane: "space", x: r * Math.cos(a) - HALF * K.SPACE_CELL_UNITS, y: r * Math.sin(a) - HALF * K.SPACE_CELL_UNITS, by: "", pieces, items: {}, foundedAt: 0, lastPad: {}, access: { crew: null, members: {}, open: true } };
}
