// A planet's surface (plan 16, plan 54): one face of the body's solid on a grid of cells, laid out from the world seed and the
// planet's type, with rock that blocks driving, flats, and ore fields by Astroneer's table.
// Everything here is a function of (seed, planet); the world stores only what players change
// (structures, ore taken).
import * as K from "./constants.js";
import { hashSeed, makeRng } from "./rng.js";
import type { Planet } from "./universe.js";
import { facesOf, faceLoop2, faceTo3, faceAlong, edgeKey, meanFaceArea, type V3 } from "./faces.js";

export type SurfaceType = "terran" | "arid" | "tundra" | "exotic" | "moon terran" | "moon exotic";
export type Field = { x: number; y: number; r: number; ore: string; kind: "primary" | "secondary" | "universal"; amount: number };
// The ground of a cell (plan 54): clear, interior rock (the builder clears it), border range (never
// cleared), or off the face (outside the polygon, a wall to everything).
export const CLEAR = 0, ROCK = 1, RANGE = 2, OFF = 3;
// A surface is one face of its body (plan 54), laid on a square of side cells that holds the face's
// polygon. Cell (x, y) has its centre at (x + 0.5, y + 0.5); +x is the face's east and +y its north.
// ground: a cell's class; rockAt: anything but clear (what stops driving); onFace: inside the polygon.
// polygon: the corners in cells; origin: the area centroid in cells; scale: cells per unit of the
// body's radius; band: the border range's depth in cells; passes: each edge's pass, in cells.
export type Layout = {
  type: SurfaceType; side: number; face: number; ores: [string, string]; fields: Field[]; rock: Uint8Array;
  // height: rock levels per cell, 1 for lone rock and 2 to 5 in a cluster's pile, 0 where clear.
  height: Uint8Array;
  polygon: [number, number][]; origin: [number, number]; scale: number; band: number; passes: [number, number][];
  ground(x: number, y: number): number; rockAt(x: number, y: number): boolean; onFace(x: number, y: number): boolean; clearCell(x: number, y: number): [number, number];
};

// Plan 16: six types picked from the planet's Landroid-style description; a "moon" takes a moon type.
const TYPE_WORDS: [RegExp, SurfaceType][] = [[/frozen|salt|glassy/, "tundra"], [/volcanic|burned|cratered|tessellated/, "exotic"], [/arid|plastic|hollow/, "arid"]];
const FIELD_SETS = 4;
// Primary and secondary ore per type, Astroneer's table (plan 16, Ores and planet types).
export const TYPE_ORES: Record<SurfaceType, [string, string]> = {
  terran: ["Zinc ore", "Copper ore"], arid: ["Copper ore", "Tungsten ore"], tundra: ["Titanium ore", "Iron ore"], exotic: ["Lithium ore", "Titanium ore"],
  "moon terran": ["Tungsten ore", "Zinc ore"], "moon exotic": ["Iron ore", "Lithium ore"],
};
// The ores on the home planet's landing face (plan 36). Quartz
// (Glass, for the Computer, the Cockpit and Solar panels) is laid after the first three, so the
// fields of worlds made before it keep their places and indices.
export const HOME_ORES = ["Stone", "Resin", "Clay", "Graphite"], HOME_LATE_ORES = ["Quartz"];
export const HOME_FIELDS = 2, HOME_FIELD_AMOUNT = 300;
export const UNIVERSAL_ORES = ["Resin", "Stone", "Clay", "Quartz", "Aluminum ore", "Graphite"];
// Plan 36: ores on the home planet's landing face (homeFace) - no Aluminum ore, no Zinc ore.
export const LANDING_FACE_ORES = ["Stone", "Resin", "Clay", "Graphite", "Quartz", "Copper ore", "Iron ore"];
// Plan 36: ores on the home planet's other faces - universal less Aluminum, plus Aluminum, Zinc, Lead.
export const HOME_OTHER_ORES = ["Zinc ore", "Aluminum ore", "Lead ore", "Resin", "Stone", "Clay", "Graphite", "Quartz"];
// Plan 36: the home moon's type ores. Its terran-moon secondary (Zinc ore) becomes Titanium ore, and
// Silver ore is laid beside them in every field set; the moon universals stay.
export const HOME_MOON_ORES: [string, string] = ["Tungsten ore", "Titanium ore"], HOME_MOON_SILVER = "Silver ore";
// The smaller home fields (plan 36): Iron ore on the landing face, Lead ore past it, and the universals
// on the other faces, at radius 2 and half a home field's amount.
export const HOME_SMALL_ORES = ["Iron ore", "Lead ore"], HOME_SMALL_AMOUNT = 150;
// Rock clusters: one per this many interior cells (at least 2 a face), radius in cells.
const CLUSTER_CELLS = 2500, CLUSTER_R: [number, number] = [1.5, 3.5], CLUSTER_GAP = 3;
const ROCK_DENSITY: Record<SurfaceType, number> = { terran: 0.16, arid: 0.04, tundra: 0, exotic: 0, "moon terran": 0.1, "moon exotic": 0.1 };

export function surfaceType(p: Planet): SurfaceType {
  // The home planet is terran whatever its description says (plan 22), so no one starts under a hazard.
  if (p.home) return "terran";
  if (p.ground) return p.ground;
  if (/moon/.test(p.type)) return hashSeed(p.name) % 2 ? "moon terran" : "moon exotic";
  for (const [re, t] of TYPE_WORDS) if (re.test(p.type)) return t;
  return "terran";
}

// Plan 54, surface size: a planet's mean face holds 16,384 cells at radius 300 rising to 65,536 at
// 2000; a moon's 4,096 at radius 60 rising to 16,384 at the largest moon (0.3 of a 2000 planet).
// The cell scale (cells per unit of radius) follows, so a body's faces keep their true sizes.
export function cellScale(p: Planet): number {
  const moon = !!p.parent, [r0, r1] = moon ? [K.MOON_MIN_RADIUS, K.MOON_RADIUS_RANGE[1] * K.PLANET_RADIUS_RANGE[1]] : K.PLANET_RADIUS_RANGE;
  const [c0, c1] = moon ? [4096, 16384] : [16384, 65536], t = Math.max(0, Math.min(1, (p.radius - r0) / (r1 - r0)));
  return Math.sqrt((c0 + (c1 - c0) * t) / meanFaceArea(p.shape));
}
// The border range's depth in cells: 7 percent of the cell scale, 3 to 20 (plan 54).
export const rangeBand = (scale: number) => Math.max(3, Math.min(20, scale * 0.07));

// Value noise in 3D (hashed lattice, smoothstep), three octaves: sampled at a cell's point on the
// body, so the two faces of an edge read the same values there.
function hash3(x: number, y: number, z: number, s: number): number { let h = (x * 374761393 + y * 668265263 + z * 1274126177 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x: number, y: number, z: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), sm = (t: number) => t * t * (3 - 2 * t), fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
  let v = 0;
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) v += hash3(xi + dx, yi + dy, zi + dz, s) * (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
  return v;
}
export function fbm(p: V3, k: number, s: number): number { return (vnoise(p[0] * k, p[1] * k, p[2] * k, s) * 4 + vnoise(p[0] * k * 2.03, p[1] * k * 2.03, p[2] * k * 2.03, s + 1) * 2 + vnoise(p[0] * k * 4.07, p[1] * k * 4.07, p[2] * k * 4.07, s + 2)) / 7; }
function segDist(px: number, py: number, a: [number, number], b: [number, number]): { d: number; t: number } {
  const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey, t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (py - a[1]) * ey) / L2));
  return { d: Math.hypot(px - a[0] - ex * t, py - a[1] - ey * t), t };
}
export function insidePolygon(px: number, py: number, poly: [number, number][]): boolean {
  let s = 0;
  for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], c = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]); if (c < -1e-9) { if (s > 0) return false; s = -1; } else if (c > 1e-9) { if (s < 0) return false; s = 1; } }
  return true;
}
// The face a body's surface is when nothing else says (the home site, a structure or test with no
// face): the face the prime meridian at the equator passes through, the point a ship approaching
// along +x at mid depth comes down on (plan 54, Decided 4).
export function homeFace(p: Planet): number { return faceAlong(p.shape, [1, 0, 0]).face; }

// Plan 36: which universal/home ores to lay on this face of the home planet.
function homePlanetOres(face: number, homeFace: number): string[] {
  return face === homeFace ? LANDING_FACE_ORES : HOME_OTHER_ORES;
}


const layouts = new Map<string, Layout>();
export function surfaceLayout(seed: string, p: Planet, face = homeFace(p)): Layout {
  const key = `${seed}:${p.id}:f${face}`;
  const cached = layouts.get(key);
  if (cached) return cached;
  const F = facesOf(p.shape)[face], S = cellScale(p), W = rangeBand(S), loop = faceLoop2(F);
  const us = loop.map((q) => q[0]), vs = loop.map((q) => q[1]), u0 = Math.min(...us), v0 = Math.min(...vs);
  const side = Math.ceil(Math.max(Math.max(...us) - u0, Math.max(...vs) - v0) * S) + 2, ox = 1 - u0 * S, oy = 1 - v0 * S;
  const polygon = loop.map(([u, v]) => [ox + u * S, oy + v * S] as [number, number]);
  const P = (x: number, y: number) => faceTo3(F, (x - ox) / S, (y - oy) / S), noise = hashSeed(`${seed}:${p.id}`) % 100000;
  // A field set (plan 16) per 16,384 cells of the face, two to four; a moon has two (plan 18).
  const moon = !!p.parent, type = surfaceType(p), rng = makeRng(hashSeed(key)), ores = p.homeMoon ? HOME_MOON_ORES : TYPE_ORES[type];
  const cells = F.area * S * S, sets = moon ? FIELD_SETS / 2 : Math.max(2, Math.min(FIELD_SETS, Math.round(cells / 16384)));
  // Each edge's pass: a point along it hashed from its two corners, the same from both faces.
  const passT = loop.map((_, k) => { const e = edgeKey(F, k); return { t: 0.25 + (hashSeed(`${seed}:${p.id}:${e}`) % 1000) / 2000, flip: e.split("|")[0] !== F.loop[k].map((x) => x.toFixed(4)).join(",") }; });
  const passes = polygon.map((a, k) => { const b = polygon[(k + 1) % polygon.length], t = passT[k].flip ? 1 - passT[k].t : passT[k].t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as [number, number]; });
  const edgeDist = (x: number, y: number) => { let d = Infinity; for (let k = 0; k < polygon.length; k++) d = Math.min(d, segDist(x, y, polygon[k], polygon[(k + 1) % polygon.length]).d); return d; };
  const fields: Field[] = [];
  // Fields never overlap and keep clear of the range: the range's widest reach plus the field's
  // radius plus 2 cells from every edge (plan 54). A candidate that fails is drawn again.
  const lay = (ore: string, kind: Field["kind"], r: number, amount: number, attempts = 60) => {
    for (let tries = 0; tries < attempts; tries++) {
      const x = rng.int(1, side - 2), y = rng.int(1, side - 2);
      if (!insidePolygon(x + 0.5, y + 0.5, polygon) || edgeDist(x + 0.5, y + 0.5) < r + 2 + W * 1.45) continue;
      if (fields.some((f) => Math.hypot(f.x - x, f.y - y) <= f.r + r + 2)) continue;
      fields.push({ x, y, r, ore, kind, amount }); return;
    }
  };
  const universal = UNIVERSAL_ORES.filter((o) => !(type.startsWith("moon") && o === "Resin"));
  // Plan 36: on the home planet, filter universals per face (landing face has no Aluminum ore).
  const faceOres = p.home ? homePlanetOres(face, homeFace(p)) : null;
  const faceUniversal = faceOres ? universal.filter((o) => faceOres.includes(o)) : universal;
  // Skip TYPE_ORES laying for home planet faces - they get their ores from homePlanetOres instead.
  if (!p.home) {
    for (let set = 0; set < sets; set++) {
      lay(ores[0], "primary", rng.int(3, 4), type === "arid" ? 240 : rng.int(120, 180));
      if (type !== "arid") lay(ores[0], "primary", rng.int(2, 3), rng.int(60, 120));
      lay(ores[1], "secondary", rng.int(2, 3), rng.int(60, 180));
      if (p.homeMoon) lay(HOME_MOON_SILVER, "secondary", 2, rng.int(60, 120));
      for (const ore of [rng.pick(faceUniversal), rng.pick(faceUniversal)]) lay(ore, "universal", 2, rng.int(40, 80));
    }
  }
  // Plan 36: the home planet's landing face has Stone, Resin, Clay, Graphite, Quartz, Copper ore, Iron ore.
  // Other faces have Aluminum ore, Zinc ore, Lead ore plus the universals. The home moon has Tungsten, Titanium, Silver.
  if (p.home) {
    const landing = face === homeFace(p), ores = homePlanetOres(face, homeFace(p));
    // The landing face lays its ores as home fields, Iron ore smaller. Past it Zinc ore (the terran
    // primary), Aluminum ore and Lead ore are laid first; the universals there are smaller.
    for (let k = 0; k < HOME_FIELDS; k++) for (const ore of ores) {
      if (ore === "Quartz") continue;
      const small = HOME_SMALL_ORES.includes(ore) || (!landing && !["Zinc ore", "Aluminum ore"].includes(ore));
      lay(ore, ore === "Zinc ore" ? "primary" : "universal", small ? 2 : 3, small ? HOME_SMALL_AMOUNT : HOME_FIELD_AMOUNT);
    }
    for (const ore of HOME_LATE_ORES) {
      for (let k = 0; k < HOME_FIELDS; k++) lay(ore, "universal", 3, HOME_FIELD_AMOUNT);
      // A small or crowded face may have no room for a 3-cell field: a smaller one then, drawn harder, so the ore is still there.
      for (const r of [2, 1]) if (!fields.some((f) => f.ore === ore)) lay(ore, "universal", r, HOME_FIELD_AMOUNT, 400);
    }
  }
  const cellRng = (x: number, y: number) => makeRng(hashSeed(key) ^ Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)).next();
  const rock = new Uint8Array(side * side).fill(OFF), inner: number[] = [], rough = new Float32Array(side * side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    if (!insidePolygon(cx, cy, polygon)) continue;
    // The border range: on every edge, deep W cells give or take the noise, low at the pass.
    const Q = P(cx, cy);
    let h = 0;
    for (let k = 0; k < polygon.length; k++) {
      const a = polygon[k], b = polygon[(k + 1) % polygon.length], { d, t } = segDist(cx, cy, a, b), w = W * (0.55 + 0.9 * fbm(Q, S / 16, noise + 7));
      let hk = 1 - d / w;
      if (hk <= 0) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), tp = passT[k].flip ? 1 - passT[k].t : passT[k].t, gap = Math.abs(t - tp) * len, pw = Math.max(2.5, W * 0.7);
      if (gap < pw) hk *= (gap / pw) ** 3;
      h = Math.max(h, hk * (0.75 + 0.5 * fbm(Q, S / 6, noise + 3)));
    }
    if (h > 0.2) { rock[y * side + x] = RANGE; continue; }
    rock[y * side + x] = CLEAR; inner.push(y * side + x); rough[y * side + x] = fbm(Q, S / 26, noise + 11);
  }
  // Interior rock: the same noise at a coarser scale, its threshold set so the type's density of
  // the interior is rock (plan 16's densities); tundra in ridges, exotic in rings round the fields.
  const density = ROCK_DENSITY[type], sorted = inner.map((i) => rough[i]).sort((a, b) => a - b), cut = density > 0 ? sorted[Math.floor(sorted.length * (1 - density))] ?? 1 : Infinity;
  for (const i of inner) {
    const x = i % side, y = (i - x) / side;
    let solid = rough[i] >= cut;
    if (type === "tundra") solid = y % 7 === 3 && cellRng(x, y) < 0.7;
    if (type === "exotic") solid = fields.some((f) => { const d = Math.hypot(x - f.x, y - f.y); return d > f.r + 1 && d < f.r + 3; }) && cellRng(x, y) < 0.8;
    if (fields.some((f) => Math.hypot(x - f.x, y - f.y) <= f.r)) solid = false;
    if (solid) rock[i] = ROCK;
  }
  // Rock clusters: a few piles scattered over the interior, one per CLUSTER_CELLS of it, each a
  // disc of CLUSTER_R cells whose rock stacks from 1 level at its rim to 2 to 5 at its centre. They
  // keep CLUSTER_GAP cells off every field and draw from their own stream, so fields and the rest of
  // the rock stay where they were.
  const height = new Uint8Array(side * side);
  for (const i of inner) if (rock[i] === ROCK) height[i] = 1;
  const crng = makeRng(hashSeed(`${key}:clusters`)), clusters = Math.max(2, Math.round(inner.length / CLUSTER_CELLS));
  for (let c = 0; c < clusters && inner.length; c++) {
    const at = inner[crng.int(0, inner.length - 1)], cx = at % side, cy = (at - cx) / side;
    const r = CLUSTER_R[0] + crng.next() * (CLUSTER_R[1] - CLUSTER_R[0]), peak = crng.int(2, 5);
    if (fields.some((f) => Math.hypot(cx - f.x, cy - f.y) <= f.r + r + CLUSTER_GAP)) continue;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
      const x = cx + dx, y = cy + dy, d = Math.hypot(dx, dy);
      if (d > r || x < 0 || y < 0 || x >= side || y >= side) continue;
      const i = y * side + x;
      if (rock[i] === OFF || rock[i] === RANGE || (d > r * 0.5 && cellRng(x, y) < 0.3)) continue;
      rock[i] = ROCK; height[i] = Math.max(height[i], Math.max(1, Math.round(peak * (1 - d / (r + 0.5)))));
    }
  }
  const ground = (x: number, y: number) => (x >= 0 && y >= 0 && x < side && y < side ? rock[y * side + x] : OFF);
  const rockAt = (x: number, y: number) => ground(x, y) !== CLEAR;
  const onFace = (x: number, y: number) => ground(x, y) !== OFF;
  // The nearest clear cell to (x, y), searched in growing rings, for a descent that would land in rock.
  const clearCell = (x: number, y: number): [number, number] => {
    x = Math.max(0, Math.min(side - 1, x)); y = Math.max(0, Math.min(side - 1, y));
    for (let ring = 0; ring < side; ring++) for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
      if (!rockAt(x + dx, y + dy)) return [x + dx, y + dy];
    }
    return [x, y];
  };
  const layout: Layout = { type, side, face, ores, fields, rock, height, polygon, origin: [ox, oy], scale: S, band: W, passes, ground, rockAt, onFace, clearCell };
  layouts.set(key, layout);
  return layout;
}
// A cell's direction from the body's centre (unit length), and the face and cell a direction
// meets: how a descent and a liftoff map between a planet's space and its faces (plan 54).
export function cellDirection(p: Planet, layout: Layout, x: number, y: number): V3 {
  const q = faceTo3(facesOf(p.shape)[layout.face], (x - layout.origin[0]) / layout.scale, (y - layout.origin[1]) / layout.scale), n = Math.hypot(...q);
  return [q[0] / n, q[1] / n, q[2] / n];
}
export function faceCellAlong(seed: string, p: Planet, d: V3): { face: number; layout: Layout; x: number; y: number } {
  const hit = faceAlong(p.shape, d), layout = surfaceLayout(seed, p, hit.face);
  return { face: hit.face, layout, x: layout.origin[0] + hit.u * layout.scale, y: layout.origin[1] + hit.v * layout.scale };
}

// Face crossing (plan 55). The edge of a face's polygon nearest a point in cells: its index k (the
// edge from loop[k] to loop[k + 1], across which lies across[k]) and the distance in cells.
export function edgeNear(layout: Layout, x: number, y: number): { k: number; d: number; t: number } {
  let best = { k: 0, d: Infinity, t: 0 };
  for (let k = 0; k < layout.polygon.length; k++) { const r = segDist(x, y, layout.polygon[k], layout.polygon[(k + 1) % layout.polygon.length]); if (r.d < best.d) best = { k, d: r.d, t: r.t }; }
  return best;
}
// A point of edge k at its fraction t, moved `inset` cells into the face (negative: out past it).
export function edgePoint(layout: Layout, k: number, t: number, inset: number): [number, number] {
  const a = layout.polygon[k], b = layout.polygon[(k + 1) % layout.polygon.length], [cx, cy] = layout.origin;
  const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t, ex = b[0] - a[0], ey = b[1] - a[1], n = Math.hypot(ex, ey) || 1;
  let nx = -ey / n, ny = ex / n;
  if ((cx - px) * nx + (cy - py) * ny < 0) { nx = -nx; ny = -ny; }
  return [px + nx * inset, py + ny * inset];
}
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (a: V3): V3 => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
// Across edge k: the point (x, y) in cells, just past the edge on this face's plane, seen from the
// body's centre on the face across it (its cells), and a heading turned about the shared edge so the
// angle to the edge is kept across the fold.
export function acrossEdge(seed: string, p: Planet, layout: Layout, k: number, x: number, y: number, heading: number): { face: number; layout: Layout; x: number; y: number; heading: number } {
  const faces = facesOf(p.shape), F = faces[layout.face], to = F.across[k], G = faces[to];
  const P = faceTo3(F, (x - layout.origin[0]) / layout.scale, (y - layout.origin[1]) / layout.scale);
  const t = dot3(G.n, G.c) / dot3(G.n, P), Q = sub3([P[0] * t, P[1] * t, P[2] * t], G.c);
  const L = surfaceLayout(seed, p, to), u = dot3(Q, G.east), v = dot3(Q, G.north);
  const A = F.loop[k], B = F.loop[(k + 1) % F.loop.length], e = unit3(sub3(B, A));
  let out = unit3(cross3(e, F.n)); if (dot3(out, sub3(A, F.c)) < 0) out = [-out[0], -out[1], -out[2]];
  let inn = unit3(cross3(e, G.n)); if (dot3(inn, sub3(G.c, A)) < 0) inn = [-inn[0], -inn[1], -inn[2]];
  const h: V3 = [F.east[0] * Math.cos(heading) + F.north[0] * Math.sin(heading), F.east[1] * Math.cos(heading) + F.north[1] * Math.sin(heading), F.east[2] * Math.cos(heading) + F.north[2] * Math.sin(heading)];
  const along = dot3(h, e), across = dot3(h, out), h2: V3 = [e[0] * along + inn[0] * across, e[1] * along + inn[1] * across, e[2] * along + inn[2] * across];
  return { face: to, layout: L, x: L.origin[0] + u * L.scale, y: L.origin[1] + v * L.scale, heading: Math.atan2(dot3(h2, G.north), dot3(h2, G.east)) };
}
// The next face on the way from one face of a body to another: the target if it is across an edge,
// else the face across an edge whose centroid is nearest the target's. Returns the edge to cross.
export function nextFaceEdge(p: Planet, from: number, to: number): number {
  const faces = facesOf(p.shape), F = faces[from], goal = faces[to].c;
  const direct = F.across.indexOf(to);
  if (direct >= 0) return direct;
  let best = 0, bd = Infinity;
  F.across.forEach((f, k) => { const d = Math.hypot(...sub3(faces[f].c, goal)); if (d < bd) { bd = d; best = k; } });
  return best;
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

// A walking path between two cells round what blocks (plan 54): A* over the 8 neighbours, a
// diagonal only when both cells beside it are clear, a diagonal step costing the square root of 2.
// The goal may be entered when `enterGoal` is set (the field's own cell, a rock being cleared); the
// start is always passable. The search stays within `reach` path length; null when nothing is
// reachable within it. The path runs from the start to the goal, both included.
export function findPath(side: number, blocked: (x: number, y: number) => boolean, from: [number, number], to: [number, number], reach = Infinity, enterGoal = false): [number, number][] | null {
  const at = (x: number, y: number) => y * side + x, goal = at(to[0], to[1]), start = at(from[0], from[1]);
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < side && y < side && (!blocked(x, y) || (enterGoal && at(x, y) === goal) || at(x, y) === start);
  if (!free(to[0], to[1])) return null;
  const g = new Map<number, number>([[start, 0]]), prev = new Map<number, number>(), heap: [number, number][] = [];
  const h = (i: number) => { const x = i % side, y = (i - x) / side, dx = Math.abs(x - to[0]), dy = Math.abs(y - to[1]); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
  const push = (f: number, i: number) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  push(h(start), start);
  while (heap.length) {
    const [, i] = pop(), gi = g.get(i)!, x = i % side, y = (i - x) / side;
    if (i === goal) { const path: [number, number][] = []; for (let c: number | undefined = i; c !== undefined; c = prev.get(c)) path.unshift([c % side, Math.floor(c / side)]); return path; }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!free(nx, ny) || (dx && dy && (!free(x + dx, y) || !free(x, y + dy)))) continue;
      const ng = gi + (dx && dy ? Math.SQRT2 : 1), n = at(nx, ny);
      if (ng > reach || ng >= (g.get(n) ?? Infinity)) continue;
      g.set(n, ng); prev.set(n, i); push(ng + h(n), n);
    }
  }
  return null;
}
// A path's length in cells.
export function pathLength(path: [number, number][]): number { let n = 0; for (let i = 1; i < path.length; i++) n += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); return n; }
