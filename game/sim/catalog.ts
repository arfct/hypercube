// The catalogs of plans 46 (materials), 47 (blocks) and 48 (power): the one place the sim reads
// items, machines, recipes, blocks, capacity and power from. Every table here mirrors a table in
// those plans; scripts/check-catalog.mjs fails when they differ, so change both together.

export type Stage = "raw" | "material" | "composite";
// refinesTo: the material a raw becomes, or null for a raw used as it is (Compound, Resin).
export type Item = { name: string; symbol: string; stage: Stage; refinesTo: string | null; where?: string };

// Plan 46, Raw, in the table's order (the order breaks a machine's ties).
const RAW: [string, string, string, string | null][] = [
  ["Laterite", "🝅", "every surface", "Aluminum"],
  ["Clay", "🝙", "every surface", "Ceramic"],
  ["Quartz", "🝂", "every surface", "Glass"],
  ["Graphite", "🝗", "every surface", "Carbon"],
  ["Compound", "🜘", "every surface", null],
  ["Resin", "🝉", "every surface but moons", null],
  ["Sphalerite", "🝍", "terran, terran moon", "Zinc"],
  ["Malachite", "♀", "terran, arid", "Copper"],
  ["Wolframite", "🝑", "arid, terran moon", "Tungsten"],
  ["Hematite", "♂", "tundra, exotic moon", "Iron"],
  ["Titanite", "🝏", "tundra, exotic", "Titanium"],
  ["Lithium ore", "🜶", "exotic, exotic moon", "Lithium"],
  ["Regolith", "🜃", "loose in space, spilled by Extractors", "Aluminum"],
  ["Scrap", "🝎", "old worlds' grinding", "Aluminum"],
];
// Plan 46, Materials.
const MATERIALS: [string, string][] = [
  ["Aluminum", "🝅"], ["Ceramic", "🝙"], ["Glass", "🝂"], ["Carbon", "🝗"], ["Zinc", "🝍"],
  ["Copper", "♀"], ["Tungsten", "🝑"], ["Iron", "♂"], ["Titanium", "🝏"], ["Lithium", "🜶"],
];
// Plan 46, Composites: one of each input to one output in a Chemistry Lab.
export const COMPOSITES: { name: string; symbol: string; inputs: [string, string] }[] = [
  { name: "Steel", symbol: "🜟", inputs: ["Iron", "Carbon"] },
  { name: "Alloy", symbol: "🝛", inputs: ["Aluminum", "Copper"] },
  { name: "Carbide", symbol: "🝒", inputs: ["Tungsten", "Carbon"] },
  { name: "Plastic", symbol: "🝊", inputs: ["Compound", "Carbon"] },
];

export const ITEMS: Item[] = [
  ...RAW.map(([name, symbol, where, refinesTo]) => ({ name, symbol, stage: "raw" as Stage, refinesTo, where })),
  ...MATERIALS.map(([name, symbol]) => ({ name, symbol, stage: "material" as Stage, refinesTo: null })),
  ...COMPOSITES.map(({ name, symbol }) => ({ name, symbol, stage: "composite" as Stage, refinesTo: null })),
];
const ITEM_BY_NAME = new Map(ITEMS.map((i) => [i.name, i]));
export function itemOf(name: string): Item | undefined { return ITEM_BY_NAME.get(name); }
export const RAW_ORDER = RAW.map(([n]) => n);

// Regolith refines at 4 to 1 and Scrap at 1 to 1 in every machine that takes them, whatever its yield.
export const FIXED_BATCHES: Record<string, { in: number; out: number }> = { Regolith: { in: 4, out: 1 }, Scrap: { in: 1, out: 1 } };
// A Chemistry Lab stops making a composite once its reach holds this many.
export const LAB_RESERVE = 10;

// Plan 46, Refining machines. takes: the raws a refiner takes, null for every raw that refines;
// a lab takes two materials or Compound. block: the block the machine is (the Kit is the Cockpit's).
export type Machine = { id: string; block: BlockId; name: string; symbol: string; grid: "ship" | "ship or base" | "base"; kind: "refiner" | "lab"; takes: string[] | null; batchIn: number; batchOut: number; seconds: number; power: number; rung: string };
export const MACHINES: Machine[] = [
  { id: "kit", block: "cockpit", name: "Kit", symbol: "🝦", grid: "ship", kind: "refiner", takes: ["Laterite", "Clay", "Quartz", "Graphite", "Regolith", "Scrap"], batchIn: 3, batchOut: 1, seconds: 10, power: 0, rung: "R0" },
  { id: "furnace", block: "furnace", name: "Furnace", symbol: "🝥", grid: "ship or base", kind: "refiner", takes: null, batchIn: 2, batchOut: 1, seconds: 5, power: 1, rung: "R0" },
  { id: "refinery", block: "refinery", name: "Refinery", symbol: "🝣", grid: "base", kind: "refiner", takes: null, batchIn: 3, batchOut: 2, seconds: 3, power: 4, rung: "R2" },
  { id: "lab", block: "lab", name: "Chemistry Lab", symbol: "🝭", grid: "base", kind: "lab", takes: null, batchIn: 1, batchOut: 1, seconds: 10, power: 2, rung: "R1" },
];
export function machineOf(block: string): Machine | undefined { return MACHINES.find((m) => m.block === block); }

// Plan 47, The catalog. grid: S a ship, B a base. shape: "any" for armor, else the one shape the
// block takes (flat lies on the foundation). makes / draws in U/s (plan 48); store and rate for
// the blocks that hold Power; holds for the blocks that add capacity; fuel for the burners.
export type BlockId = "armor" | "pad" | "cockpit" | "cargo" | "storage" | "thruster" | "solar" | "furnace" | "battery" | "generator" | "extractor" | "lab" | "heavy" | "drill" | "refinery" | "reactor" | "largeBattery";
export type Shape = "any" | "flat" | "cube" | "slope";
export type Block = {
  id: BlockId; name: string; symbol: string; grid: "both" | "S" | "B" | "B, at a planet"; shape: Shape; cost: Record<string, number>;
  makes?: number; solar?: boolean; draws?: number; store?: number; rate?: number; holds?: number; fuel?: { item: string; seconds: number };
  does: string; needs: BlockId | null; rung: string;
};
export const BLOCKS: Block[] = [
  { id: "armor", name: "Light armor", symbol: "", grid: "both", shape: "any", cost: { Aluminum: 1 }, does: "hull", needs: null, rung: "R0" },
  { id: "pad", name: "Pad", symbol: "", grid: "B", shape: "flat", cost: { Aluminum: 2 }, does: "a ship sets down on it (plan 44)", needs: null, rung: "R0" },
  { id: "cockpit", name: "Cockpit", symbol: "🝦", grid: "S", shape: "cube", cost: { Aluminum: 4, Glass: 2 }, holds: 10, store: 10, rate: 1, does: "the Kit (plan 46); holds 10; a 10 U battery", needs: null, rung: "R0" },
  { id: "cargo", name: "Cargo", symbol: "🝝", grid: "S", shape: "cube", cost: { Aluminum: 2 }, holds: 10, does: "holds 10", needs: null, rung: "R0" },
  { id: "storage", name: "Storage", symbol: "🝜", grid: "B", shape: "cube", cost: { Aluminum: 4, Ceramic: 1 }, holds: 50, does: "holds 50", needs: null, rung: "R0" },
  { id: "thruster", name: "Thruster", symbol: "🝞", grid: "S", shape: "slope", cost: { Aluminum: 2, Ceramic: 1 }, does: "lets the ship fly", needs: null, rung: "R0" },
  { id: "solar", name: "Solar panel", symbol: "🜚", grid: "both", shape: "flat", cost: { Aluminum: 1, Glass: 2 }, makes: 1, solar: true, does: "Power from the star", needs: null, rung: "R0" },
  { id: "furnace", name: "Furnace", symbol: "🝥", grid: "both", shape: "cube", cost: { Aluminum: 3, Ceramic: 2 }, draws: 1, does: "refines every raw, 2 to 1", needs: null, rung: "R0" },
  { id: "battery", name: "Battery", symbol: "🝓", grid: "both", shape: "cube", cost: { Aluminum: 1, Zinc: 1, Copper: 1 }, store: 50, rate: 5, does: "stores 50 U", needs: "furnace", rung: "R1" },
  { id: "generator", name: "Generator", symbol: "🜂", grid: "both", shape: "cube", cost: { Aluminum: 2, Copper: 1, Ceramic: 1 }, makes: 4, fuel: { item: "Carbon", seconds: 30 }, does: "burns 1 Carbon per 30 s at full draw", needs: "furnace", rung: "R1" },
  { id: "extractor", name: "Extractor", symbol: "🝤", grid: "B, at a planet", shape: "flat", cost: { Aluminum: 4, Ceramic: 2 }, does: "spills the planet's primary ore (plan 31)", needs: "furnace", rung: "R1" },
  { id: "lab", name: "Chemistry Lab", symbol: "🝭", grid: "B", shape: "cube", cost: { Ceramic: 2, Tungsten: 1, Glass: 2 }, draws: 2, does: "makes composites", needs: "furnace", rung: "R1" },
  { id: "heavy", name: "Heavy armor", symbol: "", grid: "both", shape: "any", cost: { Steel: 1 }, does: "hull, three times the mass", needs: "lab", rung: "R2" },
  { id: "drill", name: "Drill", symbol: "🝋", grid: "S", shape: "cube", cost: { Aluminum: 1, Carbide: 1 }, draws: 1, does: "hand mining half again as fast per Drill, two at most", needs: "lab", rung: "R2" },
  { id: "refinery", name: "Refinery", symbol: "🝣", grid: "B", shape: "cube", cost: { Steel: 4, Glass: 2, Copper: 1 }, draws: 4, does: "refines every raw, 3 to 2", needs: "lab", rung: "R2" },
  { id: "reactor", name: "Reactor", symbol: "🜏", grid: "B", shape: "cube", cost: { Titanium: 4, Carbide: 2, Lithium: 2 }, makes: 20, fuel: { item: "Lithium", seconds: 600 }, does: "burns 1 Lithium per 600 s at full draw", needs: "refinery", rung: "R3" },
  { id: "largeBattery", name: "Large battery", symbol: "🝓", grid: "B", shape: "cube", cost: { Alloy: 2, Plastic: 1, Lithium: 2 }, store: 500, rate: 25, does: "stores 500 U", needs: "refinery", rung: "R3" },
];
const BLOCK_BY_ID = new Map(BLOCKS.map((b) => [b.id, b]));
export function blockOf(id: string | undefined): Block { return BLOCK_BY_ID.get((id ?? "armor") as BlockId) ?? BLOCK_BY_ID.get("armor")!; }
export function isBlockId(id: unknown): id is BlockId { return typeof id === "string" && BLOCK_BY_ID.has(id as BlockId); }

// Plan 47, Capacity: every item counts alike.
export const SHIP_HOLDS_PER_COCKPIT = 10;
export const SHIP_HOLDS_PER_CARGO = 10;
export const BASE_HOLDS = 20;
export const BASE_HOLDS_PER_STORAGE = 50;
export const HUB_HOLDS = 500;

// Plan 48: light is (hub distance / distance)², clamped; the Drill's bonus and its cap.
export const LIGHT_MIN = 0.25;
export const LIGHT_MAX = 2;
export const DRILL_BONUS = 0.5;
export const DRILLS_MAX = 2;
