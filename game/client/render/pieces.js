// Piece geometry from the page's height field (index.html, topSurface() behind FIG. 05): a piece's top is a
// height field over its unit cell in one of four kinds, box, slope, corner (outer) and inner,
// with a straight, convex or concave profile; corners sweep the profile round a vertex. The
// solid is closed by walls that rise to wherever the top meets each side. Each (kind, dir,
// profile) is built once into flat arrays of triangles by shade, crease lines and contour
// hairlines in unit-cell coordinates; mergePieces() lays them into one geometry per station.
import * as THREE from "three";
import { shadeOf } from "./palette.js";
import { ORIENTS } from "../sim/orient.js";

export const CURVE_STEPS = 8;
export const CREASE_COS = Math.cos((25 * Math.PI) / 180);
const CONTOUR_COS = Math.cos(Math.PI / 180);

const PROFILES = {
  straight: { height: (t) => 1 - t, samples: () => [0, 1] },
  convex: { height: (t) => Math.sqrt(Math.max(0, 1 - t * t)), samples: () => angleSamples((a) => Math.sin(a)) },
  concave: { height: (t) => 1 - Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))), samples: () => angleSamples((a) => 1 - Math.cos(a)) },
};
function angleSamples(f) { const out = []; for (let k = 0; k <= CURVE_STEPS; k++) out.push(f((k / CURVE_STEPS) * Math.PI / 2)); out[CURVE_STEPS] = 1; return out; }

// The top surface as polygons [fx, fy, h] with per-edge contour flags. Same as the page's.
export function topSurface(kind, dir, profileName) {
  const prof = PROFILES[profileName || "straight"], g = prof.height;
  const ex = /E/.test(dir) ? 1 : /W/.test(dir) ? -1 : 0, ey = /S/.test(dir) ? 1 : /N/.test(dir) ? -1 : 0;
  const polys = [];
  if (kind === "box") {
    polys.push({ pts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], contour: [0, 0, 0, 0] });
  } else if (kind === "slope") {
    const ts = prof.samples(), n = ts.length - 1;
    const at = (t, s) => { const h = g(t); return ex ? [ex > 0 ? t : 1 - t, s, h] : [s, ey > 0 ? t : 1 - t, h]; };
    for (let i = 0; i < n; i++) polys.push({ pts: [at(ts[i], 0), at(ts[i + 1], 0), at(ts[i + 1], 1), at(ts[i], 1)], contour: [0, (i + 1) % 2 === 0 && i + 1 < n, 0, i % 2 === 0 && i > 0] });
  } else {
    const outer = kind === "corner";
    let rs = prof.samples();
    const nr = rs.length === 2 ? CURVE_STEPS : rs.length - 1;
    if (rs.length === 2) { rs = []; for (let q = 0; q <= nr; q++) rs.push(q / nr); }
    const cell = (u, v, h) => [ex > 0 ? u : 1 - u, ey > 0 ? v : 1 - v, h];
    const polar = (r, a) => (outer ? cell(r * Math.cos(a), r * Math.sin(a), g(r)) : cell(1 - r * Math.cos(a), 1 - r * Math.sin(a), g(1 - r)));
    const na = CURVE_STEPS;
    for (let k = 0; k < nr; k++) for (let m = 0; m < na; m++) {
      const a0 = (m / na) * Math.PI / 2, a1 = ((m + 1) / na) * Math.PI / 2;
      polys.push({ pts: [polar(rs[k], a0), polar(rs[k + 1], a0), polar(rs[k + 1], a1), polar(rs[k], a1)], contour: [m % 2 === 0 && m > 0, (k + 1) % 2 === 0 && k + 1 < nr, (m + 1) % 2 === 0 && m + 1 < na, k % 2 === 0 && k > 0] });
    }
    const rest = [];
    for (let m = 0; m <= na; m++) rest.push(polar(1, (m / na) * Math.PI / 2));
    rest.push(outer ? cell(1, 1, g(1)) : cell(0, 0, g(0)));
    polys.push({ pts: rest, contour: rest.map(() => 0) });
  }
  return polys;
}

function solid(top) {
  const faces = top.map((p) => ({ pts: p.pts, contour: p.contour, out: [0, 0, 1] }));
  const sides = [[0, 0, [-1, 0, 0]], [0, 1, [1, 0, 0]], [1, 0, [0, -1, 0]], [1, 1, [0, 1, 0]]];
  for (const [axis, val, out] of sides) {
    const other = 1 - axis, seen = {}, edge = [];
    for (const p of top) for (const q of p.pts) {
      if (Math.abs(q[axis] - val) < 1e-6) { const k = q[other].toFixed(6); if (!seen[k]) { seen[k] = 1; edge.push(q); } }
    }
    edge.sort((a, b) => a[other] - b[other]);
    const lo = [0, 0, 0], hi = [0, 0, 0]; lo[axis] = hi[axis] = val; hi[other] = 1;
    const pts = [lo, hi].concat(edge.slice().reverse());
    faces.push({ pts, contour: pts.map(() => 0), out });
  }
  faces.push({ pts: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], contour: [0, 0, 0, 0], out: [0, 0, -1] });
  return faces;
}

// An open tube: a ring round the unit cell's axis through its centre, along x, y or z (dir's first
// letter), open through the middle. dir "y" is a Wheel's tyre, TUBE_STEPS facets round, outer
// radius 0.5; a dir with a count ("z4") has that many flat sides, turned so a square's sides lie on
// the cell's walls (the Cargo bin's walls). inner: the inner size over the outer. The ends are flat
// rings, so each draws its two outlines and nothing else.
const TUBE_STEPS = 16;
function tubeFaces(dir, inner) {
  const axisName = dir[0], steps = Number(dir.slice(1)) || TUBE_STEPS, turn = steps === TUBE_STEPS ? 0 : Math.PI / steps;
  const ro = steps === TUBE_STEPS ? 0.5 : 0.5 / Math.cos(Math.PI / steps), ri = ro * (inner > 0 && inner < 1 ? inner : 0.6), faces = [];
  const at = (r, a, t) => { const u = 0.5 + r * Math.cos(a), v = 0.5 + r * Math.sin(a); return axisName === "x" ? [t, u, v] : axisName === "z" ? [u, v, t] : [u, t, v]; };
  const radialOf = (a) => (axisName === "x" ? [0, Math.cos(a), Math.sin(a)] : axisName === "z" ? [Math.cos(a), Math.sin(a), 0] : [Math.cos(a), 0, Math.sin(a)]);
  const axis = axisName === "x" ? [1, 0, 0] : axisName === "z" ? [0, 0, 1] : [0, 1, 0];
  for (let k = 0; k < steps; k++) {
    const a0 = turn + (k / steps) * 2 * Math.PI, a1 = turn + ((k + 1) / steps) * 2 * Math.PI, radial = radialOf((a0 + a1) / 2);
    faces.push({ pts: [at(ro, a0, 0), at(ro, a1, 0), at(ro, a1, 1), at(ro, a0, 1)], contour: [0, 0, 0, 0], out: radial });
    faces.push({ pts: [at(ri, a0, 0), at(ri, a0, 1), at(ri, a1, 1), at(ri, a1, 0)], contour: [0, 0, 0, 0], out: radial.map((v) => -v) });
    faces.push({ pts: [at(ri, a0, 0), at(ro, a0, 0), at(ro, a1, 0), at(ri, a1, 0)], contour: [0, 0, 0, 0], out: axis.map((v) => -v) });
    faces.push({ pts: [at(ri, a0, 1), at(ri, a1, 1), at(ro, a1, 1), at(ro, a0, 1)], contour: [0, 0, 0, 0], out: axis });
  }
  return faces;
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function newell(pts) {
  const n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(n[0], n[1], n[2]);
  return l < 1e-9 ? null : [n[0] / l, n[1] / l, n[2] / l];
}

// Triangulates a planar polygon by dropping its dominant axis and running earcut, then orients
// every triangle so its winding faces along n.
function triangulate(pts, n) {
  const drop = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])].indexOf(Math.max(Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])));
  const keep = [0, 1, 2].filter((i) => i !== drop);
  const flat = pts.map((p) => new THREE.Vector2(p[keep[0]], p[keep[1]]));
  const tris = THREE.ShapeUtils.triangulateShape(flat, []);
  const out = [];
  for (const [a, b, c] of tris) {
    const p = pts[a], q = pts[b], r = pts[c];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (dot(cross, n) >= 0) out.push(...p, ...q, ...r); else out.push(...p, ...r, ...q);
  }
  return out;
}

// A face turned by an orientation's matrix (row-major, integer) about the unit cell's centre.
const turnVec = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
function tiltFace(f, m) {
  return { ...f, pts: f.pts.map((p) => turnVec(m, [p[0] - 0.5, p[1] - 0.5, p[2] - 0.5]).map((v) => Math.round((v + 0.5) * 1e9) / 1e9 + 0)), out: turnVec(m, f.out) };
}

const cache = new Map();
// Unit-cell arrays for one piece: tris by shade (0 top, 1 left, 2 background), crease lines, and
// contour hairlines. Edges are creases past 25 degrees between two faces; curved facets get a
// contour every second step. Silhouettes of curves are view-dependent and are not stroked.
// tilt (plan 42, sim/orient.ts): 0 to 5, where the model's top goes (up, +x, +y, -x, -y, down); the
// model is turned about the cell's centre before shading, so a slope on a wall is lit as a wall.
export function pieceData(kind, dir, profile, tilt = 0) {
  const key = `${kind}|${dir}|${profile}|${tilt}`;
  if (cache.has(key)) return cache.get(key);
  if (kind === "pad" || kind === "band") { const d = kind === "pad" ? padData() : bandData(); cache.set(key, d); return d; }
  const tris = [[], [], []], lines = [], contours = [], edges = new Map();
  const faces = kind === "tube" ? tubeFaces(dir, Number(profile)) : solid(topSurface(kind, dir, profile));
  for (const f of tilt ? faces.map((f) => tiltFace(f, ORIENTS[4 * tilt])) : faces) {
    let n = newell(f.pts); if (!n) continue;
    if (dot(n, f.out) < 0) n = [-n[0], -n[1], -n[2]];
    tris[shadeOf(n)].push(...triangulate(f.pts, n));
    const face = { n };
    for (let i = 0; i < f.pts.length; i++) {
      const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length];
      const ka = a.map((v) => v.toFixed(5)).join(), kb = b.map((v) => v.toFixed(5)).join();
      if (ka === kb) continue;
      const ek = ka < kb ? ka + "|" + kb : kb + "|" + ka;
      let e = edges.get(ek);
      if (!e) edges.set(ek, (e = { a, b, faces: [], contour: false }));
      e.faces.push(face); if (f.contour[i]) e.contour = true;
    }
  }
  for (const e of edges.values()) {
    let kind = "line";
    if (e.faces.length === 2) {
      const cos = dot(e.faces[0].n, e.faces[1].n);
      kind = cos < CREASE_COS ? "line" : e.contour && cos < CONTOUR_COS ? "contour" : null;
    }
    if (kind === "line") lines.push(...e.a, ...e.b); else if (kind === "contour") contours.push(...e.a, ...e.b);
  }
  const data = { tris: tris.map((t) => new Float32Array(t)), lines: new Float32Array(lines), contours: new Float32Array(contours) };
  cache.set(key, data);
  return data;
}

// A landing pad (plan 23): a flat piece, the cell's outline with a cross, lines only, lifted a
// little off the foundation so it reads over a grid line.
const PAD_LIFT = 0.02;
function padData() {
  const z = PAD_LIFT, c = [[0, 0], [1, 0], [1, 1], [0, 1]], lines = [];
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; lines.push(a[0], a[1], z, b[0], b[1], z); }
  lines.push(0, 0, z, 1, 1, z, 1, 0, z, 0, 1, z);
  return { tris: [new Float32Array(), new Float32Array(), new Float32Array()], lines: new Float32Array(lines), contours: new Float32Array() };
}
// A band (plan 71): the cell's outline at its floor, lines only. A running machine's batch line is one of these
// round its cell, set at the height of the batch's share done (render/blockmodels.js, batchLine).
function bandData() {
  const c = [[0, 0], [1, 0], [1, 1], [0, 1]], lines = [];
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; lines.push(a[0], a[1], 0, b[0], b[1], 0); }
  return { tris: [new Float32Array(), new Float32Array(), new Float32Array()], lines: new Float32Array(lines), contours: new Float32Array() };
}

// Lays a list of pieces into merged arrays. A piece is {kind, dir, profile, tilt, x, y, z, w, d, h,
// color, frame}: the unit cell is scaled by (w, d, h) and moved to (x, y, z). Frames have no
// fill, dashed lines and no contours. Returns typed arrays for faces (with one group per
// shade), lines with per-vertex colour, contours, and frame lines with colour.
export function mergePieces(pieces) {
  const faces = [[], [], []], lines = [], lineColors = [], contours = [], contourColors = [], frames = [], frameColors = [];
  const color = new THREE.Color();
  const put = (src, dst, p) => { for (let i = 0; i < src.length; i += 3) dst.push(p.x + src[i] * p.w, p.y + src[i + 1] * p.d, p.z + src[i + 2] * p.h); };
  const putColor = (count, dst, c) => { color.set(c); for (let i = 0; i < count; i++) dst.push(color.r, color.g, color.b); };
  for (const p of pieces) {
    const data = pieceData(p.kind, p.dir || "", p.profile || "straight", p.tilt || 0);
    if (p.frame) { put(data.lines, frames, p); putColor(data.lines.length / 3, frameColors, p.color); continue; }
    for (let s = 0; s < 3; s++) put(data.tris[s], faces[s], p);
    put(data.lines, lines, p); putColor(data.lines.length / 3, lineColors, p.color);
    put(data.contours, contours, p); putColor(data.contours.length / 3, contourColors, p.color);
  }
  const f32 = (a) => new Float32Array(a);
  return { faces: faces.map(f32), lines: f32(lines), lineColors: f32(lineColors), contours: f32(contours), contourColors: f32(contourColors), frames: f32(frames), frameColors: f32(frameColors) };
}
