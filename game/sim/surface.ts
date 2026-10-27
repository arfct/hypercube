// A planet's surface (plan 16): a square plane of cells laid out from the world seed and the
// planet's type, with rock that blocks flight, flats, and ore fields. Everything here is a
// function of (seed, planet); the world stores only what players change (structures, ore taken).
import * as K from "./constants.js";
import { hashSeed, makeRng } from "./rng.js";
import type { Planet } from "./universe.js";

export type SurfaceType = "rocky" | "desert" | "ice" | "volcanic";
export type Field = { x: number; y: number; r: number; ore: number };
export type Layout = { type: SurfaceType; side: number; fields: Field[]; rock: Uint8Array; rockAt(x: number, y: number): boolean; clearCell(x: number, y: number): [number, number] };

// Plan 16, proposal 1: four types, picked from the planet's Landroid-style description.
const TYPE_WORDS: [RegExp, SurfaceType][] = [[/frozen|salt|glassy/, "ice"], [/volcanic|burned|cratered/, "volcanic"], [/arid|plastic|hollow/, "desert"]];
export const TYPE_SIDES: Record<SurfaceType, number> = { rocky: 48, desert: 64, ice: 48, volcanic: 32 };
const FIELDS: Record<SurfaceType, [number, number]> = { rocky: [4, 5], desert: [1, 1], ice: [3, 4], volcanic: [3, 4] };
const ROCK_DENSITY: Record<SurfaceType, number> = { rocky: 0.16, desert: 0.04, ice: 0, volcanic: 0 };

export function surfaceType(p: Planet): SurfaceType {
  for (const [re, t] of TYPE_WORDS) if (re.test(p.type)) return t;
  return "rocky";
}

const layouts = new Map<string, Layout>();
export function surfaceLayout(seed: string, p: Planet): Layout {
  const key = `${seed}:${p.id}`;
  const cached = layouts.get(key);
  if (cached) return cached;
  const type = surfaceType(p), side = TYPE_SIDES[type], rng = makeRng(hashSeed(key));
  const [lo, hi] = FIELDS[type], fields: Field[] = [];
  for (let n = rng.int(lo, hi); n > 0; n--) {
    const r = rng.int(2, 4);
    fields.push({ x: rng.int(r + 2, side - r - 3), y: rng.int(r + 2, side - r - 3), r, ore: type === "desert" ? 240 : rng.int(60, 180) });
  }
  const cell = (x: number, y: number) => makeRng(hashSeed(key) ^ Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)).next();
  const rock = new Uint8Array(side * side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    let solid = cell(x, y) < ROCK_DENSITY[type];
    if (type === "ice") solid = y % 7 === 3 && cell(x, y) < 0.7;
    if (type === "volcanic") solid = fields.some((f) => { const d = Math.hypot(x - f.x, y - f.y); return d > f.r + 1 && d < f.r + 3; }) && cell(x, y) < 0.8;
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
  const layout = { type, side, fields, rock, rockAt, clearCell };
  layouts.set(key, layout);
  return layout;
}

export const surfaceSpan = (layout: Layout) => layout.side * K.CELL_UNITS;
export const fieldAt = (layout: Layout, x: number, y: number): number => layout.fields.findIndex((f) => Math.hypot(x / K.CELL_UNITS - f.x - 0.5, y / K.CELL_UNITS - f.y - 0.5) <= f.r);

// Whether the straight line between two cell centres crosses only clear cells (a DDA walk).
export function clearLine(layout: Layout, ax: number, ay: number, bx: number, by: number): boolean {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2;
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0, x = Math.floor(ax + 0.5 + (bx - ax) * t), y = Math.floor(ay + 0.5 + (by - ay) * t);
    if (layout.rockAt(x, y)) return false;
  }
  return true;
}

// The next point to fly for on the way from one cell to another round the rock: a breadth-first
// flood from the goal gives every cell its distance, the path follows it downhill, and the
// waypoint is the farthest path cell in a clear line of sight. Null when no path exists.
export function surfaceWaypoint(layout: Layout, from: [number, number], to: [number, number]): [number, number] | null {
  const { side } = layout, dist = new Int32Array(side * side).fill(-1), queue: number[] = [];
  const at = (x: number, y: number) => y * side + x;
  if (layout.rockAt(to[0], to[1]) || layout.rockAt(from[0], from[1])) return null;
  dist[at(to[0], to[1])] = 0; queue.push(at(to[0], to[1]));
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], x = i % side, y = (i - x) / side;
    if (x === from[0] && y === from[1]) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= side || ny >= side || layout.rockAt(nx, ny) || dist[at(nx, ny)] >= 0) continue;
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
  for (let i = path.length - 1; i > 0; i--) if (clearLine(layout, from[0], from[1], path[i][0], path[i][1])) { best = path[i]; break; }
  return best;
}
