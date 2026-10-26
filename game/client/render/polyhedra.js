// Bodies as polyhedra (plan 10, decision 15): the five Platonic solids, ten Archimedean solids
// from their vertex coordinates, and the Catalan duals of those, built once each as the convex
// hull of a point set, with unit circumradius and a vertex pointing down so the body stands on
// its point. Faces are flat fills by the page's shade rule, edges are the polygon edges (an edge
// between two hull triangles that are not coplanar), and each face keeps its vertex loop so the
// face level can frame one.
import * as THREE from "three";
import { ConvexHull } from "three/examples/jsm/math/ConvexHull.js";
import { shadeOf } from "./palette.js";

const PHI = (1 + Math.sqrt(5)) / 2, R2 = Math.SQRT2;
const signs = (v) => { const out = [[]]; for (const c of v) { const next = []; for (const o of out) { next.push([...o, c]); if (c !== 0) next.push([...o, -c]); } out.splice(0, out.length, ...next); } return out; };
const allPerms = (v) => { const [a, b, c] = v; return [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]; };
const evenPerms = (v) => { const [a, b, c] = v; return [[a, b, c], [b, c, a], [c, a, b]]; };
const points = (perm, ...seeds) => { const set = new Map(); for (const s of seeds) for (const p of perm(s)) for (const q of signs(p)) set.set(q.map((x) => x.toFixed(6)).join(","), q); return [...set.values()]; };

const ARCHIMEDEAN = {
  tetrahedron: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  cube: () => points(allPerms, [1, 1, 1]),
  octahedron: () => points(allPerms, [1, 0, 0]),
  dodecahedron: () => [...points(allPerms, [1, 1, 1]), ...points(evenPerms, [0, 1 / PHI, PHI])],
  icosahedron: () => points(evenPerms, [0, 1, PHI]),
  cuboctahedron: () => points(allPerms, [1, 1, 0]),
  "truncated octahedron": () => points(allPerms, [0, 1, 2]),
  "truncated cube": () => points(allPerms, [R2 - 1, 1, 1]),
  rhombicuboctahedron: () => points(allPerms, [1, 1, 1 + R2]),
  "truncated cuboctahedron": () => points(allPerms, [1, 1 + R2, 1 + 2 * R2]),
  icosidodecahedron: () => [...points(evenPerms, [0, 0, PHI]), ...points(evenPerms, [0.5, PHI / 2, PHI * PHI / 2])],
  "truncated icosahedron": () => points(evenPerms, [0, 1, 3 * PHI], [1, 2 + PHI, 2 * PHI], [PHI, 2, 2 * PHI + 1]),
  "truncated dodecahedron": () => points(evenPerms, [0, 1 / PHI, 2 + PHI], [1 / PHI, PHI, 2 * PHI], [PHI, 2, PHI + 1]),
  rhombicosidodecahedron: () => points(evenPerms, [1, 1, PHI ** 3], [PHI * PHI, PHI, 2 * PHI], [2 + PHI, 0, PHI * PHI]),
  "truncated icosidodecahedron": () => points(evenPerms, [1 / PHI, 1 / PHI, 3 + PHI], [2 / PHI, PHI, 1 + 2 * PHI], [1 / PHI, PHI * PHI, 3 * PHI - 1], [2 * PHI - 1, 2, 2 + PHI], [PHI, 3, 2 * PHI]),
};
const CATALAN = {
  "rhombic dodecahedron": "cuboctahedron", "tetrakis hexahedron": "truncated octahedron", "triakis octahedron": "truncated cube",
  "deltoidal icositetrahedron": "rhombicuboctahedron", "disdyakis dodecahedron": "truncated cuboctahedron", "rhombic triacontahedron": "icosidodecahedron",
  "pentakis dodecahedron": "truncated icosahedron", "triakis icosahedron": "truncated dodecahedron", "deltoidal hexecontahedron": "rhombicosidodecahedron",
  "disdyakis triacontahedron": "truncated icosidodecahedron",
};

// The hull of a point set as polygon faces: {n, d, loop} with n the unit normal, d the plane distance
// and loop the vertices in order; coplanar hull triangles are merged by normal.
function hullFaces(pts) {
  const hull = new ConvexHull().setFromPoints(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const groups = [];
  const groupOf = new Map();
  for (const f of hull.faces) {
    let g = groups.find((g) => g.n.dot(f.normal) > 0.9999);
    if (!g) { g = { n: f.normal.clone(), d: f.constant, tris: [] }; groups.push(g); }
    g.tris.push(f); groupOf.set(f, g);
  }
  // The boundary half-edges of a merged face form one cycle; follow tail to head round it.
  const key = (v) => `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}`;
  for (const g of groups) {
    const next = new Map();
    for (const f of g.tris) { let e = f.edge; do { if (groupOf.get(e.twin.face) !== g) next.set(key(e.tail().point), e.head().point); e = e.next; } while (e !== f.edge); }
    const start = next.values().next().value, loop = [start];
    for (let v = next.get(key(start)); v && key(v) !== key(start) && loop.length < 64; v = next.get(key(v))) loop.push(v);
    g.loop = loop;
  }
  return groups;
}
function dualPoints(faces) { return faces.map((f) => { const v = f.n.clone().multiplyScalar(1 / f.d); return [v.x, v.y, v.z]; }); }

const cache = new Map();
// Face triangles by shade, edge segments, and the face loops, unit circumradius, a vertex at -z.
export function polyData(name) {
  if (cache.has(name)) return cache.get(name);
  const base = ARCHIMEDEAN[name] ? ARCHIMEDEAN[name]() : ARCHIMEDEAN[CATALAN[name]] ? dualPoints(hullFaces(ARCHIMEDEAN[CATALAN[name]]())) : ARCHIMEDEAN.cube();
  const faces = hullFaces(base);
  const verts = faces.flatMap((f) => f.loop);
  const r = Math.max(...verts.map((v) => v.length()));
  const down = verts[0].clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(down, new THREE.Vector3(0, 0, -1));
  const tris = [[], [], []], lines = [], out = [];
  for (const f of faces) {
    const loop = f.loop.map((v) => v.clone().multiplyScalar(1 / r).applyQuaternion(q));
    const n = f.n.clone().applyQuaternion(q);
    const shade = shadeOf([n.x, n.y, n.z]);
    for (let i = 1; i + 1 < loop.length; i++) tris[shade].push(loop[0].x, loop[0].y, loop[0].z, loop[i].x, loop[i].y, loop[i].z, loop[i + 1].x, loop[i + 1].y, loop[i + 1].z);
    for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; lines.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    out.push({ n: [n.x, n.y, n.z], loop: loop.map((v) => [v.x, v.y, v.z]) });
  }
  const data = { tris: tris.map((t) => new Float32Array(t)), lines: new Float32Array(lines), faces: out, ring: midlineSection(out) };
  cache.set(name, data);
  return data;
}
// The body's cross-section at its midline (z = 0, halfway between the bottom vertex and the top
// one): every edge crossing the plane gives one point; the points sorted by angle form the
// polygon. A ring follows this outline, so a cube on its point gets six sides, an octahedron
// four, an icosahedron ten (decision 15).
function midlineSection(faces) {
  const pts = new Map();
  for (const f of faces) for (let i = 0; i < f.loop.length; i++) {
    const a = f.loop[i], b = f.loop[(i + 1) % f.loop.length];
    if ((a[2] < 0) === (b[2] < 0)) continue;
    const t = a[2] / (a[2] - b[2]), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    pts.set(`${x.toFixed(4)},${y.toFixed(4)}`, [x, y]);
  }
  return [...pts.values()].sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
}
export const SHAPE_NAMES = [...Object.keys(ARCHIMEDEAN), ...Object.keys(CATALAN)];

// The face whose normal points most nearly up; a turn about the vertical axis does not change it.
export function topFace(data) {
  let best = 0, bestZ = -2;
  data.faces.forEach((f, i) => { if (f.n[2] > bestZ) { bestZ = f.n[2]; best = i; } });
  return best;
}
// A face's loop after the spin, on the ground plane (z dropped), as [x, y] pairs.
export function faceOnGround(data, index, spin) {
  const c = Math.cos(spin), s = Math.sin(spin);
  return data.faces[index].loop.map(([x, y]) => [x * c - y * s, x * s + y * c]);
}
