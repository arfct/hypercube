// The catalogs of plans 46 (materials), 47 (blocks) and 48 (power): the one place the sim reads
// items, machines, recipes, blocks, capacity and power from. Every table here mirrors a table in
// those plans; scripts/check-catalog.mjs fails when they differ, so change both together.

export type Stage = "raw" | "material" | "composite" | "exotic";
// refinesTo: the material a raw becomes, or null for a raw used as it is (Compound, Resin).
export type Item = { name: string; symbol: string; stage: Stage; refinesTo: string | null; where?: string };

// Plan 46, Raw, in the table's order (the order breaks a machine's ties).
const RAW: [string, string, string, string | null][] = [
  ["Aluminum ore", "🝅", "every surface", "Aluminum ingot"],
  ["Clay", "🝙", "every surface", "Ceramic"],
  ["Quartz", "🝂", "every surface", "Glass"],
  ["Graphite", "🝗", "every surface", "Carbon"],
  ["Compound", "🜘", "every surface", null],
  ["Resin", "🝉", "every surface but moons", null],
  ["Zinc ore", "🝍", "terran, terran moon", "Zinc ingot"],
  ["Copper ore", "♀", "terran, arid", "Copper ingot"],
  ["Tungsten ore", "🝑", "arid, terran moon", "Tungsten ingot"],
  ["Iron ore", "♂", "tundra, exotic moon", "Iron ingot"],
  ["Titanium ore", "🝏", "tundra, exotic", "Titanium ingot"],
  ["Lithium ore", "🜶", "exotic, exotic moon", "Lithium ingot"],
  ["Regolith", "🜃", "loose in space, spilled by Extractors", "Aluminum ingot"],
  ["Scrap", "🝎", "old worlds' grinding", "Aluminum ingot"],
  ["Rock", "🝌", "cleared from a surface by the builder (plan 54)", "a universal ore"],
];
// Plan 46, Materials.
const MATERIALS: [string, string][] = [
  ["Aluminum ingot", "🝅"], ["Ceramic", "🝙"], ["Glass", "🝂"], ["Carbon", "🝗"], ["Zinc ingot", "🝍"],
  ["Copper ingot", "♀"], ["Tungsten ingot", "🝑"], ["Iron ingot", "♂"], ["Titanium ingot", "🝏"], ["Lithium ingot", "🜶"],
];
// Plan 46, Composites: one of each input to one output in a Chemistry Lab.
export const COMPOSITES: { name: string; symbol: string; inputs: [string, string] }[] = [
  { name: "Steel", symbol: "🜟", inputs: ["Iron ingot", "Carbon"] },
  { name: "Alloy", symbol: "🝛", inputs: ["Aluminum ingot", "Copper ingot"] },
  { name: "Carbide", symbol: "🝒", inputs: ["Tungsten ingot", "Carbon"] },
  { name: "Plastic", symbol: "🝊", inputs: ["Compound", "Carbon"] },
];

// Plan 46, Exotics (plans 36 and 49): no ore, no refining; only NPC stock (and later, jobs) has them.
export const EXOTICS: { name: string; symbol: string }[] = [
  { name: "Isotope", symbol: "🜀" }, { name: "Lattice", symbol: "🜎" }, { name: "Culture", symbol: "🝇" },
];

export const ITEMS: Item[] = [
  ...RAW.map(([name, symbol, where, refinesTo]) => ({ name, symbol, stage: "raw" as Stage, refinesTo, where })),
  ...MATERIALS.map(([name, symbol]) => ({ name, symbol, stage: "material" as Stage, refinesTo: null })),
  ...COMPOSITES.map(({ name, symbol }) => ({ name, symbol, stage: "composite" as Stage, refinesTo: null })),
  ...EXOTICS.map(({ name, symbol }) => ({ name, symbol, stage: "exotic" as Stage, refinesTo: null })),
];
const ITEM_BY_NAME = new Map(ITEMS.map((i) => [i.name, i]));
export function itemOf(name: string): Item | undefined { return ITEM_BY_NAME.get(name); }
export const RAW_ORDER = RAW.map(([n]) => n);

// Regolith refines at 4 to 1 and Scrap at 1 to 1 in every machine that takes them, whatever its yield.
export const FIXED_BATCHES: Record<string, { in: number; out: number }> = { Regolith: { in: 4, out: 1 }, Scrap: { in: 1, out: 1 }, Rock: { in: 10, out: 1 } };
// Rock (plan 54) refines only in the Kit, at 10 to 1, into one of the universal ores picked by a
// seeded roll (rockYield), not into a material; ROCK_YIELD stands for that ore until the roll.
export const ROCK_ITEM = "Rock", ROCK_YIELD = "a universal ore";
export const ROCK_ORES = ["Compound", "Resin", "Clay", "Quartz", "Aluminum ore", "Graphite"];
export function rockYield(pieceId: string, n: number): string {
  let h = 2166136261;
  for (const c of `${pieceId}:${n}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ROCK_ORES[(h >>> 0) % ROCK_ORES.length];
}
// A Chemistry Lab stops making a composite once its reach holds this many.
export const LAB_RESERVE = 10;

// Plan 46, Refining machines. takes: the raws a refiner takes, null for every raw that refines;
// a lab takes two materials or Compound. block: the block the machine is (the Kit is the Cockpit's).
export type Machine = { id: string; block: BlockId; name: string; symbol: string; grid: "ship" | "ship or base" | "base"; kind: "refiner" | "lab"; takes: string[] | null; batchIn: number; batchOut: number; seconds: number; power: number; rung: string };
export const MACHINES: Machine[] = [
  { id: "kit", block: "cockpit", name: "Kit", symbol: "🝦", grid: "ship", kind: "refiner", takes: ["Aluminum ore", "Clay", "Quartz", "Graphite", "Regolith", "Scrap", "Rock"], batchIn: 3, batchOut: 1, seconds: 10, power: 0, rung: "R0" },
  { id: "furnace", block: "furnace", name: "Furnace", symbol: "🝥", grid: "ship or base", kind: "refiner", takes: null, batchIn: 2, batchOut: 1, seconds: 10, power: 1, rung: "R0" },
  { id: "refinery", block: "refinery", name: "Refinery", symbol: "🝣", grid: "base", kind: "refiner", takes: null, batchIn: 3, batchOut: 2, seconds: 6, power: 4, rung: "R2" },
  { id: "foundry", block: "foundry", name: "Foundry", symbol: "🝧", grid: "base", kind: "refiner", takes: null, batchIn: 1, batchOut: 1, seconds: 2, power: 8, rung: "R4" },
  { id: "lab", block: "lab", name: "Chemistry Lab", symbol: "🝭", grid: "base", kind: "lab", takes: null, batchIn: 1, batchOut: 1, seconds: 20, power: 2, rung: "R1" },
];
export function machineOf(block: string): Machine | undefined { return MACHINES.find((m) => m.block === block); }

// Plan 47, The catalog. grid: S a ship, B a base. shape: "any" for armor, else the one shape the
// block takes (flat lies on the foundation). makes / draws in U/s (plan 48); store and rate for
// the blocks that hold Power; holds for the blocks that add capacity; fuel for the burners.
export type BlockId = "armor" | "pad" | "cockpit" | "computer" | "computer2" | "computer3" | "computer4" | "cargo" | "wheels" | "storage" | "thruster" | "solar" | "furnace" | "battery" | "generator" | "extractor" | "lab" | "heavy" | "drill" | "refinery" | "ion" | "reactor" | "largeBattery" | "thrusterMk2" | "foundry" | "warpDrive" | "heatShield" | "titanium";
export type Shape = "any" | "flat" | "cube" | "slope";
export type Block = {
  id: BlockId; name: string; symbol: string; grid: "both" | "S" | "B" | "B, at a planet"; shape: Shape; cost: Record<string, number>;
  makes?: number; solar?: boolean; draws?: number; store?: number; rate?: number; holds?: number; fuel?: { item: string; seconds: number };
  // A thruster's thrust (plan 47, Thrust and mass) and, for a fuel thruster, what it burns per seconds of full thrust.
  thrust?: number; burns?: { item: string; seconds: number };
  does: string; needs: BlockId | null; rung: string;
};
export const BLOCKS: Block[] = [
  { id: "armor", name: "Light armor", symbol: "", grid: "both", shape: "any", cost: { "Aluminum ingot": 1 }, does: "hull", needs: null, rung: "R0" },
  { id: "pad", name: "Pad", symbol: "", grid: "B", shape: "flat", cost: { "Aluminum ingot": 2 }, does: "a ship sets down on it (plan 44)", needs: null, rung: "R0" },
  { id: "cockpit", name: "Cockpit", symbol: "🝦", grid: "S", shape: "cube", cost: { "Aluminum ingot": 4, Glass: 2 }, holds: 10, store: 10, rate: 1, does: "the Kit (plan 46); holds 10; a 10 U battery", needs: null, rung: "R0" },
  { id: "computer", name: "Computer", symbol: "", grid: "B", shape: "cube", cost: { "Aluminum ingot": 2, Glass: 1 }, does: "the base core (plan 50)", needs: null, rung: "R0" },
  { id: "cargo", name: "Cargo", symbol: "🝝", grid: "S", shape: "cube", cost: { "Aluminum ingot": 2 }, holds: 10, does: "holds 10", needs: null, rung: "R0" },
  // Plan 22, The ground start: the rover's running gear. A ship with Wheels (or any thruster) drives on a surface.
  { id: "wheels", name: "Wheels", symbol: "", grid: "S", shape: "flat", cost: { "Aluminum ingot": 1 }, does: "drives on a surface; no flight", needs: null, rung: "R0" },
  { id: "storage", name: "Storage", symbol: "🝜", grid: "B", shape: "cube", cost: { "Aluminum ingot": 2, Ceramic: 2 }, holds: 50, does: "holds 50", needs: null, rung: "R0" },
  { id: "thruster", name: "Thruster", symbol: "🝞", grid: "S", shape: "slope", cost: { "Aluminum ingot": 2, Ceramic: 1 }, thrust: 1, burns: { item: "Carbon", seconds: 60 }, does: "thrust 1; burns 1 Carbon per 60 s of full thrust", needs: null, rung: "R0" },
  { id: "solar", name: "Solar panel", symbol: "🜚", grid: "both", shape: "flat", cost: { "Aluminum ingot": 1, Glass: 2 }, makes: 1, solar: true, does: "Power from the star", needs: null, rung: "R0" },
  { id: "furnace", name: "Furnace", symbol: "🝥", grid: "both", shape: "cube", cost: { "Aluminum ingot": 3, Ceramic: 2 }, draws: 1, does: "refines every raw, 2 to 1", needs: null, rung: "R0" },
  { id: "battery", name: "Battery", symbol: "🝓", grid: "both", shape: "cube", cost: { "Aluminum ingot": 1, "Zinc ingot": 1, "Copper ingot": 1 }, store: 50, rate: 5, does: "stores 50 U", needs: "furnace", rung: "R1" },
  { id: "generator", name: "Generator", symbol: "🜂", grid: "both", shape: "cube", cost: { "Aluminum ingot": 2, "Copper ingot": 1, Ceramic: 1 }, makes: 4, fuel: { item: "Carbon", seconds: 30 }, does: "burns 1 Carbon per 30 s at full draw", needs: "furnace", rung: "R1" },
  { id: "extractor", name: "Extractor", symbol: "🝤", grid: "B, at a planet", shape: "flat", cost: { "Aluminum ingot": 4, Ceramic: 2 }, does: "spills the planet's primary ore (plan 31)", needs: "furnace", rung: "R1" },
  { id: "lab", name: "Chemistry Lab", symbol: "🝭", grid: "B", shape: "cube", cost: { Ceramic: 6, "Tungsten ingot": 30, Glass: 6, "Zinc ingot": 30 }, draws: 2, does: "makes composites", needs: "furnace", rung: "R1" },
  { id: "computer2", name: "Computer Mk.2", symbol: "", grid: "B", shape: "cube", cost: { "Aluminum ingot": 6, "Copper ingot": 40, "Zinc ingot": 40 }, draws: 2, does: "the base core at Mk.2: R2 blocks (plan 50)", needs: "lab", rung: "R1" },
  { id: "heavy", name: "Heavy armor", symbol: "", grid: "both", shape: "any", cost: { Steel: 1 }, does: "hull, three times the mass", needs: "lab", rung: "R2" },
  { id: "drill", name: "Drill", symbol: "🝋", grid: "S", shape: "cube", cost: { "Aluminum ingot": 1, Carbide: 1 }, draws: 1, does: "hand mining half again as fast per Drill, two at most", needs: "lab", rung: "R2" },
  { id: "refinery", name: "Refinery", symbol: "🝣", grid: "B", shape: "cube", cost: { Steel: 12, "Copper ingot": 40, "Tungsten ingot": 40, Glass: 6 }, draws: 4, does: "refines every raw, 3 to 2", needs: "lab", rung: "R2" },
  { id: "ion", name: "Ion thruster", symbol: "🜁", grid: "S", shape: "slope", cost: { "Aluminum ingot": 2, "Copper ingot": 1, Glass: 1 }, draws: 2, thrust: 0.5, does: "thrust 0.5 on Power, no fuel", needs: "battery", rung: "R2" },
  { id: "computer3", name: "Computer Mk.3", symbol: "", grid: "B", shape: "cube", cost: { Steel: 16, "Titanium ingot": 30, Carbide: 12, "Iron ingot": 80, "Copper ingot": 120 }, draws: 5, does: "the base core at Mk.3: R3 blocks (plan 50)", needs: "refinery", rung: "R2" },
  { id: "reactor", name: "Reactor", symbol: "🜏", grid: "B", shape: "cube", cost: { "Titanium ingot": 30, Carbide: 12, "Lithium ingot": 20, "Zinc ingot": 160 }, makes: 20, fuel: { item: "Lithium ingot", seconds: 600 }, does: "burns 1 Lithium ingot per 600 s at full draw", needs: "refinery", rung: "R3" },
  { id: "largeBattery", name: "Large battery", symbol: "🝓", grid: "B", shape: "cube", cost: { Alloy: 2, Plastic: 1, "Lithium ingot": 2 }, store: 500, rate: 25, does: "stores 500 U", needs: "refinery", rung: "R3" },
  { id: "thrusterMk2", name: "Thruster Mk2", symbol: "🝞", grid: "S", shape: "slope", cost: { "Titanium ingot": 2, Carbide: 1, Ceramic: 1 }, thrust: 2, burns: { item: "Carbon", seconds: 40 }, does: "thrust 2; burns 1 Carbon per 40 s of full thrust", needs: "refinery", rung: "R3" },
  { id: "computer4", name: "Computer Mk.4", symbol: "", grid: "B", shape: "cube", cost: { Steel: 20, "Zinc ingot": 160, "Copper ingot": 160, Isotope: 1 }, draws: 10, does: "the base core at Mk.4: R4 and R5 blocks (plan 50)", needs: "computer3", rung: "R3" },
  { id: "foundry", name: "Foundry", symbol: "🝧", grid: "B", shape: "cube", cost: { Steel: 20, Ceramic: 12, "Tungsten ingot": 160, Isotope: 1 }, draws: 8, does: "refines every raw, 1 to 1", needs: "reactor", rung: "R4" },
  { id: "warpDrive", name: "Warp drive", symbol: "", grid: "S", shape: "cube", cost: { "Titanium ingot": 40, Alloy: 16, "Copper ingot": 120, "Iron ingot": 100, Isotope: 2 }, does: "a jump to a neighbouring sector along a lane (plan 41)", needs: "foundry", rung: "R4" },
  // Plan 40, Hazards: the answers to heat and burn (cold's is the Battery).
  { id: "heatShield", name: "Heat Shield", symbol: "🜄", grid: "S", shape: "cube", cost: { Ceramic: 2, "Aluminum ingot": 1 }, does: "the ship ignores heat (plan 40)", needs: "furnace", rung: "R1" },
  { id: "titanium", name: "Titanium armor", symbol: "", grid: "both", shape: "any", cost: { "Titanium ingot": 1 }, does: "hull, 20 hit points; ignores burn", needs: "furnace", rung: "R1" },
];
// Plan 50: every grid has one core, a ship's Cockpit and a base's Computer (Mk.1 here; the tiers are sim/cores.ts).
export function coreOf(onShip: boolean): BlockId { return onShip ? "cockpit" : "computer"; }
const BLOCK_BY_ID = new Map(BLOCKS.map((b) => [b.id, b]));
export function blockOf(id: string | undefined): Block { return BLOCK_BY_ID.get((id ?? "armor") as BlockId) ?? BLOCK_BY_ID.get("armor")!; }
export function isBlockId(id: unknown): id is BlockId { return typeof id === "string" && BLOCK_BY_ID.has(id as BlockId); }

// Plan 47, Capacity: every item counts alike.
export const SHIP_HOLDS_PER_COCKPIT = 10;
export const SHIP_HOLDS_PER_CARGO = 10;
export const BASE_HOLDS = 20;
export const BASE_HOLDS_PER_STORAGE = 50;

// Plan 48: light is (rim distance / distance)², clamped; the Drill's bonus and its cap.
export const LIGHT_MIN = 0.25;
export const LIGHT_MAX = 2;
export const DRILL_BONUS = 0.5;
export const DRILLS_MAX = 2;

// Plan 47, Thrust and mass: acceleration against the starter's, clamped; Heavy armor's mass; the
// fuel item and the reserve a ship keeps when it unloads (and is given new and on migration).
export const ACCEL_MIN = 0.5;
export const ACCEL_MAX = 1.5;
export const HEAVY_MASS = 3;
export const FUEL_ITEM = "Carbon";
export const FUEL_RESERVE = 6;
