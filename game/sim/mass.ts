// Vehicle mass (plan 61): a ship's mass in kilograms, from its welded blocks and its cargo. A ship's
// block is a 1 m cube; a cargo unit is a 20 L tote, so an item's mass is 0.02 m³ times its bulk
// density. One mass for driving, flying on a surface and acceleration in space. The tables mirror
// plan 61's; mass-path.mjs diffs them.

// Blocks a ship can carry (grid S or both), in kg as a cube; frames weigh nothing.
export const BLOCK_KG: Record<string, number> = {
  armor: 200, heavy: 600, titanium: 230, cockpit: 330, cockpit2: 330, cockpit3: 330, cockpit4: 330, cockpit5: 330, cargo: 100, wheels: 120,
  thruster: 160, flightThruster: 200, launchThruster: 300, thrusterMk3: 260, ion: 150,
  sensor: 80, solar: 25, battery: 450, drill: 350, heatShield: 250, warpDrive: 2000,
};
// A block not in the table (a base block, never on a ship).
export const BLOCK_KG_DEFAULT = 200;
// Armour is a shell, so its mass scales with the shell's area against the cube's.
export const ARMOR_SHAPE: Record<string, number> = { cube: 1, inner: 0.9, slope: 0.75, corner: 0.4, flat: 0.2 };
const ARMOR = new Set(["armor", "heavy", "titanium"]);

// One cargo unit of each item, in kg.
export const ITEM_KG: Record<string, number> = {
  Stone: 32, Clay: 36, Quartz: 32, Coal: 16, Resin: 13, "Aluminum ore": 26, "Copper ore": 44, "Iron ore": 52,
  "Lead ore": 76, "Zinc ore": 42, "Silver ore": 40, "Tungsten ore": 72, "Titanium ore": 48, "Lithium ore": 32,
  Regolith: 30, Scrap: 24, Argon: 19, Methane: 15, Hydrogen: 12,
  "Aluminum ingot": 43, Ceramic: 34, Glass: 40, Carbon: 10, "Zinc ingot": 114, "Copper ingot": 143,
  "Tungsten ingot": 309, "Iron ingot": 126, "Titanium ingot": 72, "Lithium ingot": 9, "Lead ingot": 181,
  "Silver ingot": 168, Vitriol: 34, Gold: 309, Steel: 126, Alloy: 45, Carbide: 250, Plastic: 12,
  Propellant: 20, Quintessence: 1, Isotope: 60, Lattice: 15, Culture: 20, Record: 1,
};
export const ITEM_KG_DEFAULT = 30;

type MassPiece = { block: string; kind: string; welded: boolean };
export function pieceMass(q: MassPiece): number {
  if (!q.welded) return 0;
  const kg = BLOCK_KG[q.block] ?? BLOCK_KG_DEFAULT;
  return ARMOR.has(q.block) ? kg * (ARMOR_SHAPE[q.kind] ?? 1) : kg;
}
export function hullMass(pieces: MassPiece[]): number { return pieces.reduce((m, q) => m + pieceMass(q), 0); }
export function itemMass(name: string): number { return ITEM_KG[name] ?? ITEM_KG_DEFAULT; }
export function cargoMass(items: Record<string, number> | undefined): number {
  let m = 0;
  for (const [name, n] of Object.entries(items ?? {})) if (n > 0) m += n * itemMass(name);
  return m;
}
// The one mass (plan 61): welded blocks plus cargo, in kg.
export function shipMass(ship: { pieces: MassPiece[]; items?: Record<string, number> }): number { return hullMass(ship.pieces) + cargoMass(ship.items); }

// Driving on Wheels (plan 61): each welded Wheel carries WHEEL_LOAD_KG. The encumbrance is the mass
// over that; past 1 the acceleration is times 1/e (never under ACCEL_FLOOR) and the top speed times
// 1/sqrt(e) (never under SPEED_FLOOR). More Wheels always lower e.
export const WHEEL_LOAD_KG = 350;
export const SPEED_FLOOR = 0.8;
export const ACCEL_FLOOR = 0.5;
export function encumbrance(mass: number, wheels: number): number { return wheels > 0 ? mass / (wheels * WHEEL_LOAD_KG) : 0; }
export function wheelSpeedFactor(e: number): number { return e <= 1 ? 1 : Math.max(SPEED_FLOOR, 1 / Math.sqrt(e)); }
export function wheelAccelFactor(e: number): number { return e <= 1 ? 1 : Math.max(ACCEL_FLOOR, 1 / e); }
// Flying or hovering on a surface (plan 61): acceleration is thrust over mass against the first rover
// that flies (the starter rover and one Antigravity field, unladen), clamped to ACCEL_FLOOR..1; the top
// speed is not touched. `thrust` is the welded thrusters' catalog thrust.
export const FIRST_FLYER_KG = BLOCK_KG.cockpit + BLOCK_KG.cargo + 4 * BLOCK_KG.wheels + BLOCK_KG.thruster;
export function hoverAccelFactor(thrust: number, mass: number): number {
  if (thrust <= 0) return ACCEL_FLOOR;
  return Math.min(1, Math.max(ACCEL_FLOOR, (thrust / Math.max(1, mass)) * FIRST_FLYER_KG));
}
// The metre scale (plan 61): a ship's block is 1 m and a third of a surface cell, so a cell is 3 m.
export const METRES_PER_CELL = 3;
