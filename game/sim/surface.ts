// A planet's surface (plan 16): a square plane of cells laid out from the world seed and the
// planet's type, with rock that blocks driving, flats, and ore fields by Astroneer's table.
// Everything here is a function of (seed, planet); the world stores only what players change
// (structures, ore taken).
import * as K from "./constants.js";
import { hashSeed, makeRng } from "./rng.js";
import type { Planet } from "./universe.js";

export type SurfaceType = "terran" | "arid" | "tundra" | "exotic" | "moon terran" | "moon exotic";
export type Field = { x: number; y: number; r: number; ore: string; kind: "primary" | "secondary" | "universal"; amount: number };
export type Layout = { type: SurfaceType; side: number; ores: [string, string]; fields: Field[]; rock: Uint8Array; rockAt(x: number, y: number): boolean; clearCell(x: number, y: number): [number, number] };

// Plan 16: six types picked from the planet's Landroid-style description; a "moon" takes a moon type.
const TYPE_WORDS: [RegExp, SurfaceType][] = [[/frozen|salt|glassy/, "tundra"], [/volcanic|burned|cratered|tessellated/, "exotic"], [/arid|plastic|hollow/, "arid"]];
// Every surface is a Bolo map, 256 cells a side; the type lays its features inside that.
export const TYPE_SIDES: Record<SurfaceType, number> = { terran: K.SURFACE_SIDE, arid: K.SURFACE_SIDE, tundra: K.SURFACE_SIDE, exotic: K.SURFACE_SIDE, "moon terran": K.SURFACE_SIDE, "moon exotic": K.SURFACE_SIDE };
const FIELD_SETS = 4;
// Primary and secondary ore per type, Astroneer's table (plan 16, Ores and planet types).
export const TYPE_ORES: Record<SurfaceType, [string, string]> = {
  terran: ["Zinc ore", "Copper ore"], arid: ["Copper ore", "Tungsten ore"], tundra: ["Titanium ore", "Iron ore"], exotic: ["Lithium ore", "Titanium ore"],
  "moon terran": ["Tungsten ore", "Zinc ore"], "moon exotic": ["Iron ore", "Lithium ore"],
};
// The ores every home planet has, HOME_FIELDS fields each of HOME_FIELD_AMOUNT (plan 22).
export const HOME_ORES = ["Aluminum ore", "Clay", "Graphite"];
export const HOME_FIELDS = 2, HOME_FIELD_AMOUNT = 300;
export const UNIVERSAL_ORES = ["Compound", "Resin", "Clay", "Quartz", "Aluminum ore", "Graphite"];
const ROCK_DENSITY: Record<SurfaceType, number> = { terran: 0.16, arid: 0.04, tundra: 0, exotic: 0, "moon terran": 0.1, "moon exotic": 0.1 };

export function surfaceType(p: Planet): SurfaceType {
  // The home planet is terran whatever its description says (plan 22), so no one starts under a hazard.
  if (p.home) return "terran";
  if (p.ground) return p.ground;
  if (/moon/.test(p.type)) return hashSeed(p.name) % 2 ? "moon terran" : "moon exotic";
  for (const [re, t] of TYPE_WORDS) if (re.test(p.type)) return t;
  return "terran";
}

const layouts = new Map<string, Layout>();
export function surfaceLayout(seed: string, p: Planet): Layout {
  const key = `${seed}:${p.id}`;
  const cached = layouts.get(key);
  if (cached) return cached;
  // A moon's surface (plan 18) is smaller with half the field sets; a planet's layout is unchanged.
  const moon = !!p.parent, sets = moon ? FIELD_SETS / 2 : FIELD_SETS;
  const type = surfaceType(p), side = moon ? K.MOON_SURFACE_SIDE : TYPE_SIDES[type], rng = makeRng(hashSeed(key)), ores = TYPE_ORES[type];
  const fields: Field[] = [];
  // Fields never overlap: a candidate that would is dropped and drawn again, a few tries each.
  const lay = (ore: string, kind: Field["kind"], r: number, amount: number) => {
    for (let tries = 0; tries < 20; tries++) {
      const x = rng.int(r + 2, side - r - 3), y = rng.int(r + 2, side - r - 3);
      if (fields.some((f) => Math.hypot(f.x - x, f.y - y) <= f.r + r + 2)) continue;
      fields.push({ x, y, r, ore, kind, amount }); return;
    }
  };
  const universal = UNIVERSAL_ORES.filter((o) => !(type.startsWith("moon") && o === "Resin"));
  for (let set = 0; set < sets; set++) {
    lay(ores[0], "primary", rng.int(3, 4), type === "arid" ? 240 : rng.int(120, 180));
    if (type !== "arid") lay(ores[0], "primary", rng.int(2, 3), rng.int(60, 120));
    lay(ores[1], "secondary", rng.int(2, 3), rng.int(60, 120));
    for (const ore of [rng.pick(universal), rng.pick(universal)]) lay(ore, "universal", 2, rng.int(40, 80));
  }
  // The home planet (plan 22) always has the first Thruster's ores and its fuel's, a large field
  // each of Aluminum ore, Clay and Graphite twice over, since every new player's rover mines there.
  if (p.home) for (let k = 0; k < HOME_FIELDS; k++) for (const ore of HOME_ORES) lay(ore, "universal", 3, HOME_FIELD_AMOUNT);
  const cell = (x: number, y: number) => makeRng(hashSeed(key) ^ Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)).next();
  const rock = new Uint8Array(side * side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    let solid = cell(x, y) < ROCK_DENSITY[type];
    if (type === "tundra") solid = y % 7 === 3 && cell(x, y) < 0.7;
    if (type === "exotic") solid = fields.some((f) => { const d = Math.hypot(x - f.x, y - f.y); return d > f.r + 1 && d < f.r + 3; }) && cell(x, y) < 0.8;
    if (fields.some((f) => Math.hypot(x - f.x, y - f.y) <= f.r)) solid = false;
    rock[y * side + x] = solid ? 1 : 0;
  }
  const rockAt = (x: number, y: number) => x >= 0 && y >= 0 && x < side && y < side && rock[y * side + x] === 1;
  // The nearest clear cell to (x, y), searched in growing rings, for a descent that would land in rock.
  const clearCell = (x: number, y: number): [number, number] => {
    x = Math.max(0, Math.min(side - 1, x)); y = Math.max(0, Math.min(side - 1, y));
    for (let ring = 0; ring < side; ring++) for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
      const cx = x + dx, cy = y + dy;
      if (cx >= 0 && cy >= 0 && cx < side && cy < side && !rockAt(cx, cy)) return [cx, cy];
    }
    return [x, y];
  };
  const layout = { type, side, ores, fields, rock, rockAt, clearCell };
  layouts.set(key, layout);
  return layout;
}

export const surfaceSpan = (layout: Layout) => layout.side * K.CELL_UNITS;
export const fieldAt = (layout: Layout, x: number, y: number): number => layout.fields.findIndex((f) => Math.hypot(x / K.CELL_UNITS - f.x - 0.5, y / K.CELL_UNITS - f.y - 0.5) <= f.r);
export const fieldCentre = (f: Field) => ({ x: (f.x + 0.5) * K.CELL_UNITS, y: (f.y + 0.5) * K.CELL_UNITS });

// Whether the straight line between two cell centres crosses only clear cells (a DDA walk).
// A step that changes both x and y crosses a corner, so both cells beside it must be clear too.
export function clearLine(blocked: (x: number, y: number) => boolean, ax: number, ay: number, bx: number, by: number): boolean {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 4;
  let px = ax, py = ay;
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0, x = Math.floor(ax + 0.5 + (bx - ax) * t), y = Math.floor(ay + 0.5 + (by - ay) * t);
    if (blocked(x, y)) return false;
    if (x !== px && y !== py && (blocked(px, y) || blocked(x, py))) return false;
    px = x; py = y;
  }
  return true;
}

// The next point to drive for on the way from one cell to another round what blocks: a
// breadth-first flood from the goal gives every cell its distance, the path follows it downhill,
// and the waypoint is the farthest path cell in a clear line of sight. Null when no path exists.
export function surfaceWaypoint(side: number, blocked: (x: number, y: number) => boolean, from: [number, number], to: [number, number]): [number, number] | null {
  const dist = new Int32Array(side * side).fill(-1), queue: number[] = [];
  const at = (x: number, y: number) => y * side + x;
  if (blocked(to[0], to[1])) return null;
  const was = blocked; blocked = (x, y) => (x === from[0] && y === from[1] ? false : was(x, y)); // the start is passable even when solid: the ship is nudged off it
  dist[at(to[0], to[1])] = 0; queue.push(at(to[0], to[1]));
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], x = i % side, y = (i - x) / side;
    if (x === from[0] && y === from[1]) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= side || ny >= side || blocked(nx, ny) || dist[at(nx, ny)] >= 0) continue;
      dist[at(nx, ny)] = dist[i] + 1; queue.push(at(nx, ny));
    }
  }
  if (dist[at(from[0], from[1])] < 0) return null;
  const path: [number, number][] = [from];
  let [x, y] = from;
  while (dist[at(x, y)] > 0) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < side && ny < side && dist[at(nx, ny)] === dist[at(x, y)] - 1) { x = nx; y = ny; break; }
    }
    path.push([x, y]);
  }
  let best = path[path.length - 1];
  for (let i = path.length - 1; i > 0; i--) if (clearLine(blocked, from[0], from[1], path[i][0], path[i][1])) { best = path[i]; break; }
  return best;
}
