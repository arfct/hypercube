// Bakes the solids of client/render/polyhedra.js into demos/face-surfaces.html: for each shape in
// the sim's list, every face's 3D loop (unit circumradius, standing on a vertex at -z with a vertex
// at +z where the solid has one), its normal, its area centroid, its pole-aligned axes (north = +z
// projected onto the face, east = north x normal) and the face across each edge. The page does the
// rest (cells, rock, the border ranges). Usage: node scripts/build-face-demo.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { polyData } from "../client/render/polyhedra.js";
import { SHAPES } from "../client/sim/universe.js";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / Math.hypot(...a));
const r6 = (v) => v.map((x) => Math.round(x * 1e6) / 1e6);
const key = (p) => p.map((x) => x.toFixed(5)).join(",");

const shapes = {};
for (const s of SHAPES) {
  const d = polyData(s.name);
  const faces = d.faces.map((f) => {
    const n = norm(f.n), L = f.loop;
    // Area centroid: the fan's triangles weighted by area.
    let A = 0, c = [0, 0, 0];
    for (let i = 1; i + 1 < L.length; i++) { const a = Math.hypot(...cross(sub(L[i], L[0]), sub(L[i + 1], L[0]))) / 2; A += a; c = add(c, mul(add(add(L[0], L[i]), L[i + 1]), a / 3)); }
    c = mul(c, 1 / A);
    // North: the pole axis on the face; a face square to the axis (the tetrahedron's bottom) falls back to +x, the prime meridian.
    let north = sub([0, 0, 1], mul(n, n[2])), fallback = false;
    if (Math.hypot(...north) < 1e-6) { north = sub([1, 0, 0], mul(n, n[0])); fallback = true; }
    north = norm(north);
    const east = cross(north, n);
    return { n: r6(n), c: r6(c), north: r6(north), east: r6(east), area: A, fallback, loop: L.map(r6) };
  });
  // The face across each edge of each face.
  const byEdge = new Map();
  faces.forEach((f, i) => f.loop.forEach((p, k) => { const q = f.loop[(k + 1) % f.loop.length], e = [key(p), key(q)].sort().join("|"); (byEdge.get(e) || byEdge.set(e, []).get(e)).push(i); }));
  faces.forEach((f, i) => { f.across = f.loop.map((p, k) => { const q = f.loop[(k + 1) % f.loop.length], e = [key(p), key(q)].sort().join("|"); return byEdge.get(e).find((j) => j !== i); }); });
  const areas = faces.map((f) => f.area), ratio = Math.max(...areas) / Math.min(...areas);
  const zs = faces.flatMap((f) => f.loop.map((p) => p[2])), top = Math.max(...zs);
  const topVertex = new Set(faces.flatMap((f) => f.loop).filter((p) => p[2] > top - 1e-6).map(key)).size === 1;
  shapes[s.name] = { faces: faces.map(({ area, ...f }) => ({ ...f, area: Math.round(area * 1e6) / 1e6 })), ratio: Math.round(ratio * 100) / 100, weight: s.weight, poles: topVertex ? "vertex" : "face" };
}
const page = new URL("../../demos/face-surfaces.html", import.meta.url);
const html = readFileSync(page, "utf8").replace(/\/\*DATA\*\/[\s\S]*?\/\*END\*\//, `/*DATA*/${JSON.stringify(shapes)}/*END*/`);
writeFileSync(page, html);
console.log(`baked ${Object.keys(shapes).length} shapes into demos/face-surfaces.html`);
