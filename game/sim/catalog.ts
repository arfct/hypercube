// The catalogs of plans 46 (materials), 47 (blocks) and 48 (power): the one place the sim reads
// items, machines, recipes, blocks, capacity and power from. Every table here mirrors a table in
// those plans; scripts/check-catalog.mjs fails when they differ, so change both together.

export type Stage = "raw" | "gas" | "material" | "composite" | "exotic";
// refinesTo: the material a raw becomes, or null for a raw used as it is.
export type Item = { name: string; symbol: string; colour: string; stage: Stage; refinesTo: string | null; where?: string };

// Plan 46, Raw, in the table's order (the order breaks a machine's ties).
const RAW: [string, string, string, string | null][] = [
  ["Aluminum ore", "🜲", "every surface", "Aluminum ingot"],
  ["Clay", "🜃", "every surface", "Ceramic"],
  ["Quartz", "🝘", "every surface", "Glass"],
  ["Coal", "🝗", "every surface", "Carbon"],
  ["Resin", "🝉", "every surface but moons", null],
  ["Stone", "🝌", "clearing rock, landing face", null],
  ["Lead ore", "♄", "home planet other faces", "Lead ingot"],
  ["Silver ore", "🜛", "home moon", "Silver ingot"],
  ["Zinc ore", "🝍", "terran, terran moon", "Zinc ingot"],
  ["Copper ore", "♀", "terran, arid", "Copper ingot"],
  ["Tungsten ore", "🝑", "arid, terran moon", "Tungsten ingot"],
  ["Iron ore", "♂", "tundra, exotic moon", "Iron ingot"],
  ["Titanium ore", "🝏", "tundra, exotic", "Titanium ingot"],
  ["Lithium ore", "🜶", "exotic, exotic moon", "Lithium ingot"],
  ["Regolith", "🝋", "loose in space, spilled by Extractors", "Aluminum ingot"],
  ["Scrap", "🝎", "old worlds' grinding", "Aluminum ingot"],
];
// Plan 46, Gases: no field, no refining; a Condenser draws its planet's gas into its base's pool.
export const GASES: { name: string; symbol: string; where: string }[] = [
  { name: "Argon", symbol: "🝣", where: "terran, tundra" },
  { name: "Methane", symbol: "🝬", where: "arid" },
  { name: "Hydrogen", symbol: "🜂", where: "exotic" },
];
// Plan 46, Gases: the gas a Condenser draws by its planet's kind, one unit per CONDENSER_SECONDS
// while lit; a moon has no atmosphere and gives none.
export const GAS_OF_KIND: Record<string, string> = { terran: "Argon", tundra: "Argon", arid: "Methane", exotic: "Hydrogen" };
export const CONDENSER_SECONDS = 60;
// Plan 46, Materials.
const MATERIALS: [string, string][] = [
  ["Aluminum ingot", "🜲"], ["Ceramic", "🜃"], ["Glass", "🝘"], ["Carbon", "🝗"], ["Zinc ingot", "🝍"],
  ["Copper ingot", "♀"], ["Tungsten ingot", "🝑"], ["Iron ingot", "♂"], ["Titanium ingot", "🝏"], ["Lithium ingot", "🜶"],
  ["Lead ingot", "♄"], ["Silver ingot", "🜛"], ["Vitriol", "🜖"], ["Gold", "🜚"],
];
// Plan 46, Composites: one of each input to one output in an Alembic or Fabricator; fabricator,
// a composite only the Fabricator makes.
export const COMPOSITES: { name: string; symbol: string; inputs: [string, string]; fabricator?: boolean }[] = [
  { name: "Steel", symbol: "🜟", inputs: ["Iron ingot", "Carbon"] },
  { name: "Alloy", symbol: "🝛", inputs: ["Aluminum ingot", "Copper ingot"] },
  { name: "Carbide", symbol: "🝒", inputs: ["Tungsten ingot", "Carbon"] },
  { name: "Plastic", symbol: "🝊", inputs: ["Resin", "Carbon"] },
  { name: "Propellant", symbol: "🝈", inputs: ["Resin", "Carbon"] },
  { name: "Quintessence", symbol: "🜉", inputs: ["Hydrogen", "Argon"], fabricator: true },
];

// Plan 36, Alchemy: every two-input recipe and the machines that make it. The composites run in
// both alchemy machines, but Quintessence only in the Fabricator; Vitriol and Gold in both;
// Titanium ingot only in the Fabricator.
export type Recipe = { name: string; inputs: [string, string]; machines: string[] };
export const RECIPES: Recipe[] = [
  { name: "Vitriol", inputs: ["Glass", "Carbon"], machines: ["alembic", "fabricator"] },
  { name: "Gold", inputs: ["Lead ingot", "Vitriol"], machines: ["alembic", "fabricator"] },
  ...COMPOSITES.map((c) => ({ name: c.name, inputs: c.inputs, machines: c.fabricator ? ["fabricator"] : ["alembic", "fabricator"] })),
  { name: "Titanium ingot", inputs: ["Titanium ore", "Vitriol"], machines: ["fabricator"] },
];
// Raws no refiner takes: only an alchemy recipe turns them into their material (plan 36).
export const ALCHEMY_ONLY = ["Titanium ore"];

// Plan 46, Exotics (plans 36 and 49): no ore, no refining; only NPC stock has them.
export const EXOTICS: { name: string; symbol: string }[] = [
  { name: "Isotope", symbol: "🜀" }, { name: "Lattice", symbol: "🜎" }, { name: "Culture", symbol: "🝇" }, { name: "Record", symbol: "🝮" },
];

// Plan 37, each family's colour: the tile its symbol is drawn on. An ore and its ingot, a raw and its
// material, share one. OKLCH L 0.72 to 0.92, chroma 0.12 at most; grays on stone's warm hue or slate's cool one.
const FAMILY_COLOURS: [string[], string][] = [
  [[ "Aluminum ore", "Aluminum ingot"], "#D2D8DF"], [["Clay", "Ceramic"], "#E5B099"], [["Quartz", "Glass"], "#8DDFDE"],
  [[ "Coal", "Carbon"], "#B0A9A5"], [["Resin"], "#F1C17F"], [["Stone"], "#CAC3B9"], [["Copper ore", "Copper ingot"], "#F5B488"],
  [[ "Iron ore", "Iron ingot"], "#D4A498"], [["Zinc ore", "Zinc ingot"], "#B0C9D3"], [["Lead ore", "Lead ingot"], "#A9B1C5"],
  [[ "Tungsten ore", "Tungsten ingot"], "#C1B5A9"], [["Silver ore", "Silver ingot"], "#D9DFE5"], [["Titanium ore", "Titanium ingot"], "#BDBAD3"],
  [[ "Regolith"], "#C7BCAA"], [["Lithium ore", "Lithium ingot"], "#EFAFC7"], [["Scrap"], "#9EA6AB"], [["Vitriol"], "#A6DBA7"],
  [[ "Gold"], "#F0D777"], [["Steel"], "#ACC1D3"], [["Alloy"], "#D5B89D"], [["Carbide"], "#A5AAB9"], [["Plastic"], "#C3BBFB"],
  [[ "Propellant"], "#F5BE9C"], [["Quintessence"], "#B9E3F0"], [["Argon"], "#CCB9F1"], [["Methane"], "#EEB2B5"], [["Hydrogen"], "#FBB7B0"],
  [[ "Isotope"], "#85E9B6"], [["Lattice"], "#CEACF7"], [["Culture"], "#F1A9E0"], [["Record"], "#9B7FD9"],
];
const COLOUR_OF = new Map(FAMILY_COLOURS.flatMap(([names, c]) => names.map((n) => [n, c] as [string, string])));
const colourOf = (name: string) => COLOUR_OF.get(name) ?? "#8A8AA8";

export const ITEMS: Item[] = [
  ...RAW.map(([name, symbol, where, refinesTo]) => ({ name, symbol, colour: colourOf(name), stage: "raw" as Stage, refinesTo, where })),
  ...GASES.map(({ name, symbol, where }) => ({ name, symbol, colour: colourOf(name), stage: "gas" as Stage, refinesTo: null, where })),
  ...MATERIALS.map(([name, symbol]) => ({ name, symbol, colour: colourOf(name), stage: "material" as Stage, refinesTo: null })),
  ...COMPOSITES.map(({ name, symbol }) => ({ name, symbol, colour: colourOf(name), stage: "composite" as Stage, refinesTo: null })),
  ...EXOTICS.map((e) => ({ name: e.name, symbol: e.symbol, colour: colourOf(e.name), stage: "exotic" as Stage, refinesTo: null })),
];
const ITEM_BY_NAME = new Map(ITEMS.map((i) => [i.name, i]));
export function itemOf(name: string): Item | undefined { return ITEM_BY_NAME.get(name); }

// Each ore's colour on the surface (its field's tint and symbol), distinct across the ores that share a body.
const ORE_COLOURS: Record<string, string> = {
  Stone: "#A8A8BC", Quartz: "#F4F4FF", Clay: "#FFC79A", Coal: "#B7B7FF", Resin: "#C6FF00", "Aluminum ore": "#6FE3E0",
  "Copper ore": "#FF8A50", "Iron ore": "#FF6F6F", "Lead ore": "#8FA3FF", "Zinc ore": "#9FFFB0", "Silver ore": "#D8F2FF",
  "Tungsten ore": "#FFE36F", "Titanium ore": "#FFB7D5", "Lithium ore": "#FF6FD8", Regolith: "#C8B89A", Scrap: "#9A9A9A",
};
export function oreColour(oreName: string): string { return ORE_COLOURS[oreName] || "#FFC79A"; }

export const RAW_ORDER = RAW.map(([n]) => n);

// Regolith refines at 4 to 1 and Scrap at 1 to 1 in every machine that takes them.
export const FIXED_BATCHES: Record<string, { in: number; out: number }> = { Regolith: { in: 4, out: 1 }, Scrap: { in: 1, out: 1 } };

// Clearing a rock cell yields 1 Stone per level directly into cargo (plan 36, Stone).
// An Alembic or Fabricator stops making a composite once its reach holds this many.
export const LAB_RESERVE = 10;

// Plan 46, Refining machines. takes: the raws a refiner takes, null for every raw that refines;
// a lab takes two materials. block: the block the machine is (the Kit is the Cockpit's).
export type Machine = { id: string; block: BlockId; name: string; grid: "ship" | "ship or base" | "base"; kind: "refiner" | "lab"; takes: string[] | null; batchIn: number; batchOut: number; seconds: number; power: number; stage: string };
export const MACHINES: Machine[] = [
  { id: "kit", block: "cockpit", name: "Kit", grid: "ship", kind: "refiner", takes: ["Aluminum ore", "Clay", "Quartz", "Coal", "Regolith", "Scrap"], batchIn: 3, batchOut: 1, seconds: 10, power: 0, stage: "S1" },
  { id: "furnace", block: "furnace", name: "Furnace", grid: "base", kind: "refiner", takes: null, batchIn: 2, batchOut: 1, seconds: 10, power: 1, stage: "S1" },
  { id: "refinery", block: "refinery", name: "Refinery", grid: "base", kind: "refiner", takes: null, batchIn: 3, batchOut: 2, seconds: 6, power: 4, stage: "S4" },
  { id: "foundry", block: "foundry", name: "Foundry", grid: "base", kind: "refiner", takes: null, batchIn: 1, batchOut: 1, seconds: 2, power: 8, stage: "S5" },
  { id: "alembic", block: "alembic", name: "Alembic", grid: "base", kind: "lab", takes: null, batchIn: 1, batchOut: 1, seconds: 20, power: 2, stage: "S2" },
  { id: "fabricator", block: "fabricator", name: "Fabricator", grid: "base", kind: "lab", takes: null, batchIn: 1, batchOut: 1, seconds: 20, power: 4, stage: "S3" },
];
export function machineOf(block: string): Machine | undefined { return MACHINES.find((m) => m.block === block); }

// Plan 47, The catalog. grid: S a ship, B a base. shape: "any" for armor, else the one shape the
// block takes (flat lies on the foundation). makes / draws in U/s (plan 48); store and rate for
// the blocks that hold Power; holds for the blocks that add capacity; fuel for the burners.
export type BlockId = "armor" | "pad" | "cockpit" | "computer" | "computer2" | "computer3" | "computer4" | "computer5" | "cargo" | "wheels" | "storage" | "thruster" | "flightThruster" | "launchThruster" | "thrusterMk3" | "solar" | "furnace" | "battery" | "generator" | "extractor" | "sensor" | "condenser" | "alembic" | "fabricator" | "heavy" | "drill" | "refinery" | "ion" | "reactor" | "largeBattery" | "foundry" | "warpDrive" | "heatShield" | "titanium";
export type Shape = "any" | "flat" | "cube" | "slope";
export type Block = {
  id: BlockId; name: string; grid: "both" | "S" | "B" | "B, at a planet"; shape: Shape; cost: Record<string, number>;
  makes?: number; solar?: boolean; draws?: number; store?: number; rate?: number; holds?: number;
  // fuel: what a burner takes, one unit per seconds at full draw; alt, a second item it burns when the
  // first is out, one unit per altSeconds.
  fuel?: { item: string; seconds: number; alt?: string; altSeconds?: number };
  // A thruster's thrust (plan 36, Reach) and, for a fuel thruster, what it burns per seconds of full
  // thrust. Each fuel thruster burns its own item, so a ship holding two fuels feeds each its own.
  thrust?: number; burns?: { item: string; seconds: number };
  // What a jump burns: the Warp core takes n of item from the ship's cargo per warp.
  jump?: { item: string; n: number };
  does: string; stage: string;
  // Research (plan 56): price in Data to learn, 0 for starter set.
  price?: number;
};

export const BLOCKS: Block[] = [
  { id: "armor", name: "Light armor", grid: "both", shape: "any", cost: { Stone: 1 }, does: "hull", stage: "S1", price: 0 },
  { id: "pad", name: "Pad", grid: "B", shape: "flat", cost: { Stone: 2 }, does: "a ship sets down on it (plan 44)", stage: "S1", price: 0 },
  { id: "cockpit", name: "Cockpit", grid: "S", shape: "cube", cost: { Stone: 4, Glass: 2 }, holds: 10, store: 10, rate: 1, does: "the Kit (plan 46); holds 10; a 10 U battery", stage: "S1", price: 0 },
  { id: "computer", name: "Computer", grid: "B", shape: "cube", cost: { Stone: 2, Glass: 1 }, does: "the base core (plan 50)", stage: "S1", price: 0 },
  { id: "cargo", name: "Cargo", grid: "S", shape: "cube", cost: { Resin: 2 }, holds: 10, does: "holds 10", stage: "S1", price: 0 },
  { id: "wheels", name: "Wheels", grid: "S", shape: "flat", cost: { Resin: 1 }, does: "drives on a surface; no flight", stage: "S1", price: 0 },
  { id: "storage", name: "Storage", grid: "B", shape: "cube", cost: { Stone: 2, Resin: 2 }, holds: 50, does: "holds 50", stage: "S1", price: 0 },
  { id: "thruster", name: "Flight engine", grid: "S", shape: "slope", cost: { Resin: 2, "Copper ingot": 1, Ceramic: 1 }, thrust: 1, burns: { item: "Carbon", seconds: 60 }, does: "thrust 1; burns Carbon; flies its face, not over a range", stage: "S1", price: 150 },
  { id: "furnace", name: "Furnace", grid: "B", shape: "cube", cost: { Stone: 3, Ceramic: 2 }, draws: 1, does: "refines every raw, 2 to 1", stage: "S1", price: 0 },
  { id: "generator", name: "Generator", grid: "B", shape: "cube", cost: { Stone: 2, Glass: 2, Ceramic: 1 }, makes: 4, fuel: { item: "Coal", seconds: 60, alt: "Carbon", altSeconds: 120 }, does: "burns 1 Coal per 60 s, or 1 Carbon per 120 s, at full draw", stage: "S1", price: 0 },
  { id: "computer2", name: "Computer Mk.2", grid: "B", shape: "cube", cost: { Stone: 6, "Copper ingot": 20, "Iron ingot": 20, Glass: 4 }, draws: 2, does: "the base core at Mk.2: runs stage 2 machines", stage: "S1", price: 400 },
  { id: "sensor", name: "Sensor", grid: "both", shape: "cube", cost: { Glass: 2, "Copper ingot": 2, "Iron ingot": 1 }, does: "the crew sees past the surface: the orbit, system and galaxy views", stage: "S2", price: 200 },
  { id: "alembic", name: "Alembic", grid: "B", shape: "cube", cost: { Stone: 4, Glass: 6, "Copper ingot": 4 }, draws: 2, does: "Vitriol, Gold, Propellant and the composites (Alchemy)", stage: "S2", price: 300 },
  { id: "solar", name: "Solar panel", grid: "both", shape: "flat", cost: { "Aluminum ingot": 1, Glass: 2 }, makes: 1, solar: true, does: "Power from the star", stage: "S2", price: 300 },
  { id: "battery", name: "Battery", grid: "both", shape: "cube", cost: { "Aluminum ingot": 1, "Zinc ingot": 1, "Copper ingot": 1 }, store: 50, rate: 5, does: "stores 50 U", stage: "S2", price: 300 },
  { id: "flightThruster", name: "Flight engine Mk2", grid: "S", shape: "slope", cost: { "Iron ingot": 2, "Copper ingot": 1, Ceramic: 1 }, thrust: 1, burns: { item: "Carbon", seconds: 60 }, does: "thrust 1; burns Carbon; flies over ranges and across a face's edge", stage: "S2", price: 300 },
  { id: "launchThruster", name: "Launch thrusters", grid: "S", shape: "slope", cost: { "Aluminum ingot": 2, "Iron ingot": 1, Ceramic: 1 }, thrust: 1.5, burns: { item: "Propellant", seconds: 60 }, does: "thrust 1.5; burns Propellant; lifts off to the planet's space and flies it to its moons", stage: "S2", price: 600 },
  { id: "computer3", name: "Computer Mk.3", grid: "B", shape: "cube", cost: { "Lead ingot": 10, "Aluminum ingot": 6, "Zinc ingot": 40, "Iron ingot": 40 }, draws: 5, does: "the base core at Mk.3: runs stage 3 machines", stage: "S2", price: 1000 },
  { id: "ion", name: "Ion thruster", grid: "S", shape: "slope", cost: { "Aluminum ingot": 2, "Copper ingot": 1, Glass: 1 }, draws: 2, thrust: 0.5, does: "thrust 0.5 on Power, inside the planet's space", stage: "S3", price: 600 },
  { id: "fabricator", name: "Fabricator", grid: "B", shape: "cube", cost: { "Tungsten ingot": 30, "Silver ingot": 10, "Lead ingot": 10, Glass: 6 }, draws: 4, does: "every Alembic recipe, Titanium ingot and Quintessence", stage: "S3", price: 1200 },
  { id: "extractor", name: "Extractor", grid: "B, at a planet", shape: "flat", cost: { Stone: 4, Ceramic: 2 }, does: "spills its planet's primary ore; Copper ore on the home planet", stage: "S3", price: 500 },
  { id: "drill", name: "Drill", grid: "S", shape: "cube", cost: { "Aluminum ingot": 1, Carbide: 1 }, draws: 1, does: "hand mining half again as fast per Drill, two at most", stage: "S3", price: 500 },
  { id: "computer4", name: "Computer Mk.4", grid: "B", shape: "cube", cost: { "Titanium ingot": 16, "Silver ingot": 12, Carbide: 12, "Zinc ingot": 40 }, draws: 8, does: "the base core at Mk.4: runs stage 4 machines", stage: "S3", price: 2000 },
  { id: "thrusterMk3", name: "Launch thrusters Mk2", grid: "S", shape: "slope", cost: { "Titanium ingot": 2, Carbide: 1, Ceramic: 1 }, thrust: 2, burns: { item: "Propellant", seconds: 40 }, does: "thrust 2; burns Propellant; leaves the well for the system", stage: "S4", price: 1200 },
  { id: "heavy", name: "Heavy armor", grid: "both", shape: "any", cost: { Steel: 1 }, does: "hull, three times the mass", stage: "S4", price: 600 },
  { id: "refinery", name: "Refinery", grid: "B", shape: "cube", cost: { Steel: 12, "Copper ingot": 40, "Tungsten ingot": 40, Glass: 6 }, draws: 4, does: "refines every raw, 3 to 2", stage: "S4", price: 1500 },
  { id: "heatShield", name: "Heat Shield", grid: "S", shape: "cube", cost: { Ceramic: 2, "Aluminum ingot": 1 }, does: "the ship ignores heat (plan 40)", stage: "S4", price: 800 },
  { id: "titanium", name: "Titanium armor", grid: "both", shape: "any", cost: { "Titanium ingot": 1 }, does: "hull, 20 hit points; ignores burn", stage: "S4", price: 1000 },
  { id: "condenser", name: "Condenser", grid: "B, at a planet", shape: "flat", cost: { "Titanium ingot": 4, Glass: 4, "Copper ingot": 4 }, draws: 1, does: "draws its planet's gas into the base, 1 per 60 s: Argon on terran and tundra, Methane on arid, Hydrogen on exotic; none on a moon", stage: "S4", price: 800 },
  { id: "computer5", name: "Computer Mk.5", grid: "B", shape: "cube", cost: { Steel: 20, "Lithium ingot": 40, Isotope: 1 }, draws: 10, does: "the base core at Mk.5: runs stage 5 machines", stage: "S4", price: 4000 },
  { id: "reactor", name: "Reactor", grid: "B", shape: "cube", cost: { "Titanium ingot": 30, Carbide: 12, "Lithium ingot": 20 }, makes: 20, fuel: { item: "Lithium ingot", seconds: 600 }, does: "burns 1 Lithium ingot per 600 s at full draw", stage: "S5", price: 2500 },
  { id: "largeBattery", name: "Large battery", grid: "B", shape: "cube", cost: { Alloy: 2, Plastic: 1, "Lithium ingot": 2 }, store: 500, rate: 25, does: "stores 500 U", stage: "S5", price: 1500 },
  { id: "foundry", name: "Foundry", grid: "B", shape: "cube", cost: { Steel: 20, Ceramic: 12, "Tungsten ingot": 40, Isotope: 1 }, draws: 8, does: "refines every raw, 1 to 1", stage: "S5", price: 2000 },
  { id: "warpDrive", name: "Warp core", grid: "S", shape: "cube", cost: { "Titanium ingot": 40, Alloy: 16, "Copper ingot": 120, "Iron ingot": 100, Gold: 10, Lattice: 2 }, jump: { item: "Quintessence", n: 1 }, does: "a jump to a neighbouring sector along a lane (plan 41); burns 1 Quintessence a jump", stage: "S5", price: 5000 },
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
// reserve of each fuel its thrusters burn a ship keeps when it unloads (and is given new and on
// migration). The Kit's emergency fuel is the Flight engines' Carbon, the one fuel it can make.
export const ACCEL_MIN = 0.5;
export const ACCEL_MAX = 1.5;
export const HEAVY_MASS = 3;
export const KIT_FUEL = "Carbon";
export const FUEL_RESERVE = 6;
// The fuels a ship's welded pieces burn: each fuel thruster's item, and the Warp core's jump item.
export function fuelsOf(pieces: { block: string; welded: boolean }[]): string[] {
  const out: string[] = [];
  for (const q of pieces) {
    if (!q.welded) continue;
    const b = blockOf(q.block), item = b.burns?.item ?? b.jump?.item;
    if (item && !out.includes(item)) out.push(item);
  }
  return out;
}
// What a ship keeps of an item when it unloads or trades: FUEL_RESERVE of a thruster fuel, a jump's
// worth of the Warp core's, 0 of anything its pieces do not burn.
export function reserveOf(pieces: { block: string; welded: boolean }[], item: string): number {
  let keep = 0;
  for (const q of pieces) {
    if (!q.welded) continue;
    const b = blockOf(q.block);
    if (b.burns?.item === item) keep = Math.max(keep, FUEL_RESERVE);
    if (b.jump?.item === item) keep = Math.max(keep, b.jump.n);
  }
  return keep;
}

