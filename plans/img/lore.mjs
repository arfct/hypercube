// Draws the lore figures as SVG in the page's style: 2:1 dimetric for anything in the world,
// eigengrau fills, Landroid line colours, orbits as faded ellipses. Run: node plans/img/lore.mjs
// Each SVG carries a baked caption in a <text class="bakedcap">; the page drops it and uses its own.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const C = { BG: "#16161D", LEFT: "#1C1C26", TOP: "#232330", GRID: "#2C2C3C", LINE: "#3A3A4D", MUTED: "#9B9BB2",
  INK: "#C6C6D9", LAV: "#B7B7FF", CYAN: "#6FE3E0", PEACH: "#FFC79A", PINK: "#FFB7D5", FLAG: "#C6FF00" };
const FONT = `font-family="IBM Plex Mono, ui-monospace, Menlo, monospace"`;
const f = (n) => Number(n.toFixed(1));
const pts = (ps) => ps.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
const text = (x, y, t, c = C.MUTED, size = 11, anchor = "start") => `<text x="${f(x)}" y="${f(y)}" fill="${c}" font-size="${size}" text-anchor="${anchor}" ${FONT} letter-spacing="0.06em">${t}</text>`;
const line = (a, b, c, dash, w = 1) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
const ellipse = (cx, cy, rx, ry, c, dash, op = 1, w = 1) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="none" stroke="${c}" stroke-opacity="${op}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
function svg(W, H, body, caption) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${caption}">
<rect width="${W}" height="${H}" fill="${C.BG}"/>${body}
<text class="bakedcap" x="18" y="${H - 14}" fill="${C.MUTED}" font-size="11" ${FONT} letter-spacing="0.06em">${caption.toUpperCase()}</text>
</svg>`;
}

// ---- vectors and the page's projection: screen (x - y, (x + y) / 2 - z); the viewer looks along -(1, 1, 1) ----
const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, k) => a.map((v) => v * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / Math.hypot(...a));
const VIEW = norm([1, 1, 1]);
const proj = (p, ox, oy, k) => [ox + (p[0] - p[1]) * k, oy + ((p[0] + p[1]) / 2 - p[2]) * k];
function rotZ(p, t) { const c = Math.cos(t), s = Math.sin(t); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; }
function rotX(p, t) { const c = Math.cos(t), s = Math.sin(t); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; }

// ---- solids ----
const PHI = (1 + Math.sqrt(5)) / 2;
const cyc = ([a, b, c]) => [[a, b, c], [b, c, a], [c, a, b]];
function signed(seeds, perms = cyc) {
  const m = new Map();
  for (const s of seeds) for (const p of perms(s)) for (let k = 0; k < 8; k++) {
    const q = p.map((v, i) => (k >> i) & 1 ? -v : v);
    m.set(q.map((v) => v.toFixed(5)).join(), q);
  }
  return [...m.values()];
}
const ICOSA = signed([[0, 1, PHI]]).map(norm);
const DODECA = signed([[1, 1, 1], [0, 1 / PHI, PHI]]).map(norm);
const ICOSIDODECA = signed([[0, 0, PHI], [0.5, PHI * PHI / 2, PHI / 2]]).map(norm);
// The Earth: the disdyakis triacontahedron, 120 triangles. Each icosahedron face splits into six:
// one icosahedron vertex, the face's centre and one edge's midpoint. Radii make it canonical: every
// edge touches the unit midsphere, so for an edge between directions at angle t with inverse radii
// u and v, u^2 + v^2 - 2uv cos t = sin^2 t; three edge kinds, three radii, solved by Newton.
function earthSolid() {
  const icoFaces = [];
  for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) {
    const e = (p, q) => dot(ICOSA[p], ICOSA[q]) > 0.4;
    if (e(a, b) && e(b, c) && e(a, c)) icoFaces.push([a, b, c]);
  }
  const A = ICOSA[0], B = norm(add(add(ICOSA[icoFaces[0][0]], ICOSA[icoFaces[0][1]]), ICOSA[icoFaces[0][2]]));
  const t = (p, q) => Math.acos(dot(p, q));
  const f0 = icoFaces[0].map((k) => ICOSA[k]), cF = norm(add(add(f0[0], f0[1]), f0[2])), mE = norm(add(f0[0], f0[1]));
  const T = [t(f0[0], cF), t(f0[0], mE), t(cF, mE)]; // vertex-centre, vertex-mid, centre-mid
  void A; void B;
  const eq = ([ui, ud, um]) => [[ui, ud, T[0]], [ui, um, T[1]], [ud, um, T[2]]].map(([u, v, th]) => u * u + v * v - 2 * u * v * Math.cos(th) - Math.sin(th) ** 2);
  let x = [0.9, 1.0, 1.05];
  for (let it = 0; it < 60; it++) {
    const F = eq(x), J = [0, 1, 2].map((k) => { const h = 1e-7, y = [...x]; y[k] += h; return eq(y).map((v, r) => (v - F[r]) / h); });
    // solve J^T columns: J[k][r] = dF_r/dx_k
    const M = [0, 1, 2].map((r) => [J[0][r], J[1][r], J[2][r], -F[r]]);
    for (let c = 0; c < 3; c++) { let pv = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r; [M[c], M[pv]] = [M[pv], M[c]]; for (let r = 0; r < 3; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let q = c; q < 4; q++) M[r][q] -= k * M[c][q]; } }
    x = x.map((v, k) => v + M[k][3] / M[k][k]);
  }
  const [ri, rd, rm] = x.map((u) => 1 / u), sc = 1 / Math.max(ri, rd, rm);
  const faces = [];
  for (const fc of icoFaces) {
    const v = fc.map((k) => ICOSA[k]), cen = norm(add(add(v[0], v[1]), v[2]));
    for (let a = 0; a < 3; a++) for (const b of [(a + 1) % 3, (a + 2) % 3]) {
      let tri = [mul(v[a], ri * sc), mul(cen, rd * sc), mul(norm(add(v[a], v[b])), rm * sc)];
      const n = norm(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])));
      if (dot(n, tri[0]) < 0) tri = [tri[0], tri[2], tri[1]];
      faces.push(tri);
    }
  }
  const all = faces.flat();
  const convex = faces.every((tr) => { const n = norm(cross(sub(tr[1], tr[0]), sub(tr[2], tr[0]))); return all.every((p) => dot(sub(p, tr[0]), n) < 1e-6); });
  console.log(`earth radii ${(ri * sc).toFixed(4)} ${(rd * sc).toFixed(4)} ${(rm * sc).toFixed(4)}, residual ${Math.max(...eq(x).map(Math.abs)).toExponential(1)}, convex ${convex}`);
  return faces;
}
const CUBE = (() => {
  const v = (x, y, z) => [x, y, z];
  const q = [[v(1, 1, 1), v(1, -1, 1), v(1, -1, -1), v(1, 1, -1)]];
  const faces = [];
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const loop = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => { const p = [0, 0, 0]; p[ax] = s; p[(ax + 1) % 3] = a; p[(ax + 2) % 3] = b; return p; });
    const n = cross(sub(loop[1], loop[0]), sub(loop[2], loop[0]));
    faces.push(dot(n, loop[0]) < 0 ? loop.reverse() : loop);
  }
  void q;
  return faces.map((l) => l.map((p) => mul(p, 1 / Math.sqrt(3))));
})();
// A solid stood on a vertex like the page's bodies: turn so the cube's body diagonal is vertical.
const standOnPoint = (faces) => faces.map((l) => l.map((p) => rotX(rotZ(p, Math.PI / 4), Math.atan(Math.SQRT2))));

// Draw a solid: back faces culled, far to near, each filled by its normal (top, left, right shade)
// and stroked; `mark(i, n)` may return a tint for a face.
function solid(faces, cx, cy, k, stroke = C.LAV, mark = () => null, w = 1) {
  const items = faces.map((l, i) => {
    const n = norm(cross(sub(l[1], l[0]), sub(l[2], l[0])));
    const cen = mul(l.reduce(add, [0, 0, 0]), 1 / l.length);
    return { l, n, i, d: dot(cen, VIEW) };
  }).filter((o) => dot(o.n, VIEW) > 0).sort((a, b) => a.d - b.d);
  let out = "";
  for (const o of items) {
    const fill = o.n[2] > 0.45 ? C.TOP : o.n[0] > o.n[1] ? C.LEFT : C.BG;
    const tint = mark(o.i, o.n);
    out += `<polygon points="${pts(o.l.map((p) => proj(p, cx, cy, k)))}" fill="${tint ? tint.fill : fill}" stroke="${tint ? tint.stroke : stroke}" stroke-width="${w}" stroke-linejoin="round"${tint && tint.op ? ` fill-opacity="${tint.op}"` : ""}/>`;
  }
  return { svg: out, visible: items };
}
const files = {};

// ---- L2: the Earth, 120 faces, and the step at a range ----
{
  const W = 960, H = 470;
  const faces = earthSolid().map((l) => l.map((p) => rotZ(rotX(p, 0.35), 0.5)));
  // The Middle Face is the face nearest the viewer; Syene's face is its neighbour lowest on screen.
  const front = faces.map((l, i) => ({ i, d: dot(norm(cross(sub(l[1], l[0]), sub(l[2], l[0]))), VIEW) })).sort((a, b) => b.d - a.d)[0].i;
  const key = (p) => p.map((v) => v.toFixed(4)).join();
  const shared = (a, b) => faces[a].filter((p) => faces[b].some((q) => key(q) === key(p))).length;
  const K = 170, OX = 250, OY = 230;
  const neigh = faces.map((_, i) => i).filter((i) => i !== front && shared(i, front) === 2);
  const south = neigh.map((i) => ({ i, y: faces[i].reduce((s, p) => s + proj(p, OX, OY, K)[1], 0) })).sort((a, b) => b.y - a.y)[0].i;
  const n1 = norm(cross(sub(faces[front][1], faces[front][0]), sub(faces[front][2], faces[front][0])));
  const n2 = norm(cross(sub(faces[south][1], faces[south][0]), sub(faces[south][2], faces[south][0])));
  const step = Math.acos(dot(n1, n2)) * 180 / Math.PI;
  const { svg: body } = solid(faces, OX, OY, K, C.LAV, (i) => i === front ? { fill: C.CYAN, stroke: C.CYAN, op: 0.28 } : i === south ? { fill: C.PEACH, stroke: C.PEACH, op: 0.28 } : null);
  const cen = (i) => proj(mul(faces[i].reduce(add, [0, 0, 0]), 1 / 3), OX, OY, K);
  const [mx, my] = cen(front), [sx, sy] = cen(south);
  let s = body;
  s += line([mx, my], [470, 120], C.CYAN, "2 3") + text(476, 124, "THE MIDDLE FACE: OUR SEA AND ITS SHORES", C.CYAN);
  s += line([sx, sy], [470, 392], C.PEACH, "2 3") + text(476, 396, "SYENE'S FACE, ONE RANGE SOUTH", C.PEACH);
  s += text(30, 36, `THE EARTH: 120 FLAT FACES · EVERY EDGE A RANGE WITH ONE PASS`, C.MUTED, 10);
  // Section through the fold: two faces meeting at a range, the Sun's rays parallel.
  const fx = 700, fy = 300, L = 200, a = step * Math.PI / 180;
  const left = [fx - L, fy], right = [fx + L * Math.cos(a), fy + L * Math.sin(a)];
  s += line(left, [fx, fy], C.PEACH, null, 2) + line([fx, fy], right, C.CYAN, null, 2);
  s += `<polygon points="${pts([[fx - 16, fy], [fx - 2, fy - 34], [fx + 4, fy - 30], [fx + 16, fy + 2]])}" fill="${C.TOP}" stroke="${C.LAV}"/>`;
  s += text(fx, fy - 44, "THE RANGE", C.LAV, 10, "middle");
  for (let x = fx - 180; x <= fx + 180; x += 45) s += line([x, 150], [x, 220], C.FLAG, "1 4");
  s += text(fx, 140, "THE SUN, OVERHEAD AT SYENE", C.FLAG, 10, "middle");
  const g1 = fx - 110; s += line([g1, fy], [g1, fy - 60], C.PEACH, null, 2) + text(g1, fy + 22, "SYENE: NO SHADOW", C.PEACH, 10, "middle");
  const gp = [fx + 120 * Math.cos(a), fy + 120 * Math.sin(a)], gn = [Math.sin(a), -Math.cos(a)];
  const top = [gp[0] + gn[0] * 60, gp[1] + gn[1] * 60];
  const tip = [top[0], gp[1] + (top[0] - gp[0]) * Math.tan(a)];
  s += line(gp, top, C.CYAN, null, 2) + line(top, tip, C.FLAG, "1 3") + line(gp, tip, C.CYAN, null, 3);
  s += text(gp[0] + 6, gp[1] + 26, `ALEXANDRIA: ${step.toFixed(1)}°`, C.CYAN, 10, "middle");
  s += text(fx, 420, `THE SUN'S HEIGHT IS THE SAME ACROSS A FACE AND STEPS ${step.toFixed(1)}° AT A RANGE`, C.MUTED, 10, "middle");
  files["earth.svg"] = svg(W, H, s, `Fig. L2 · The Earth is a solid of ${faces.length} faces; Eratosthenes measured the fold, ${step.toFixed(1)}° at each range`);
  console.log(`earth: ${faces.length} faces, step ${step.toFixed(2)} deg`);
}

// ---- L3: the spheres and the new shores ----
{
  const W = 960, H = 520, OX = 330, OY = 250, k = 1;
  const orb = (r) => [Math.SQRT2 * r * k, Math.SQRT2 * r * k / 2];
  const at = (r, t) => [OX + Math.SQRT2 * r * Math.cos(t), OY + Math.SQRT2 * r * Math.sin(t) / 2];
  let s = "";
  const planets = [["MERCURY", 36, 0.6], ["VENUS", 58, 2.2], ["EARTH", 84, 0.9], ["MARS", 112, 3.6], ["JUPITER", 148, 5.2], ["SATURN", 184, 1.9]];
  // the eighth sphere: fixed stars on a dotted ellipse
  const [ex, ey] = orb(212);
  s += ellipse(OX, OY, ex, ey, C.LINE, "2 5");
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { const t = rnd() * Math.PI * 2, r = 206 + rnd() * 14; const [x, y] = at(r, t); s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.8 + rnd() * 1.1)}" fill="${C.FLAG}" opacity="${f(0.35 + rnd() * 0.6)}"/>`; }
  s += text(OX, OY - ey - 14, "THE EIGHTH SPHERE: THE FIXED STARS", C.FLAG, 10, "middle");
  for (const [, r] of planets) { const [rx, ry] = orb(r); s += ellipse(OX, OY, rx, ry, C.CYAN, null, 0.4); }
  const sun = solid(standOnPoint(CUBE), OX, OY - 10, 12, C.PEACH);
  s += sun.svg + text(OX, OY + 22, "THE SUN", C.PEACH, 9, "middle");
  let earthAt;
  for (const [name, r, t] of planets) {
    const [x, y] = at(r, t);
    if (name === "EARTH") earthAt = [x, y];
    s += solid(standOnPoint(CUBE), x, y - 4, name === "JUPITER" || name === "SATURN" ? 7 : 4.5, C.LAV).svg;
    s += text(x + 9, y + 12, name, C.MUTED, 9);
  }
  // the Moon's sphere round the Earth: the border of the four elements
  const [mx, my] = [earthAt[0], earthAt[1]];
  s += ellipse(mx, my, 22, 11, C.PINK, "3 3", 1, 1.4);
  s += line([mx + 22, my - 2], [664, 92], C.PINK, "2 3") + text(670, 84, "THE MOON'S SPHERE", C.PINK, 10) + text(670, 98, "BELOW: EARTH, WATER, AIR, FIRE", C.MUTED, 9) + text(670, 111, "ABOVE: QUINTESSENCE (W1545, 1497)", C.MUTED, 9);
  // voyages: out past Saturn and home, then the throw beyond the eighth sphere
  const path = [];
  for (let i = 0; i <= 40; i++) { const t = 0.9 + i / 40 * Math.PI * 1.6, r = 84 + Math.sin(i / 40 * Math.PI) * 112; path.push(at(r, t)); }
  s += `<polyline points="${pts(path)}" fill="none" stroke="${C.LAV}" stroke-dasharray="5 4" stroke-width="1.3"/>`;
  const [tx, ty] = at(260, 5.75);
  s += line(earthAt, [tx, ty], C.FLAG, "6 4", 1.6) + `<circle cx="${f(tx)}" cy="${f(ty)}" r="3" fill="${C.FLAG}"/>`;
  s += text(tx + 8, ty + 4, "THE THROW, W1580 (1532)", C.FLAG, 10);
  const rows = [["W1536 · 1488", "THE PHAROS ABOVE: FIRST IN ORBIT"], ["W1540 · 1492", "ROHINI OF TAXILA: NINE CIRCUITS"], ["W1545 · 1497", "THE MOON; QUINTESSENCE ABOVE IT"], ["W1550–65", "VENUS, MARS, JUPITER'S MOONS"], ["W1567–70", "FIVE SHIPS ROUND THE SPHERES; ONE BACK"], ["W1580 · 1532", "THE THROW: A SHIP TO THE STARS"]];
  s += text(670, 210, "NEW SHORES", C.LAV, 11);
  rows.forEach(([d, e], i) => { s += text(670, 234 + i * 30, d, C.CYAN, 10) + text(670, 248 + i * 30, e, C.INK, 10); });
  files["spheres.svg"] = svg(W, H, s, "Fig. L3 · New shores: the age of exploration crosses the Moon's sphere, rounds the planets and throws a ship to the stars");
}

// ---- L4: the Firmament ----
{
  const W = 960, H = 520, OX = 330, OY = 260, R = 210;
  const P = (x, y) => [OX + (x - y) * R / Math.SQRT2, OY + (x + y) / 2 * R / Math.SQRT2];
  let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Blue-noise sectors in a unit disc, denser toward the rim, none in the centre (plan 41's layout, drawn here only).
  const nodes = [];
  for (let tries = 0; nodes.length < 46 && tries < 20000; tries++) {
    const r = Math.sqrt(0.04 + rnd() * 0.96), t = rnd() * Math.PI * 2, p = [r * Math.cos(t), r * Math.sin(t)];
    if (r < 0.16) continue;
    if (nodes.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.17)) nodes.push(p);
  }
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const edges = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const dij = d(nodes[i], nodes[j]);
    if (!nodes.some((r, k) => k !== i && k !== j && Math.max(d(nodes[i], r), d(nodes[j], r)) < dij)) edges.push([i, j]);
  }
  let s = "";
  const ring = (r, c, dash, op) => ellipse(OX, OY, r * R, r * R / 2, c, dash, op);
  s += ring(1.06, C.PEACH, null, 0.5) + ring(0.72, C.CYAN, null, 0.4) + ring(0.42, C.LAV, null, 0.5) + ring(0.14, C.FLAG, "2 4", 0.9);
  for (const [i, j] of edges) s += line(P(...nodes[i]), P(...nodes[j]), C.LINE);
  const region = (r) => r > 0.72 ? C.PEACH : r > 0.42 ? C.CYAN : C.LAV;
  for (const p of nodes) { const [x, y] = P(...p); s += `<circle cx="${f(x)}" cy="${f(y)}" r="3" fill="${C.BG}" stroke="${region(Math.hypot(...p))}"/>`; }
  // The climb: from the landfall (a rim sector at the front) to the core sector nearest the centre, along lanes.
  const land = nodes.map((p, i) => ({ i, v: p[0] + p[1] - 0.3 * Math.abs(p[0] - p[1]) })).sort((a, b) => b.v - a.v)[0].i;
  const goal = nodes.map((p, i) => ({ i, r: Math.hypot(...p) })).sort((a, b) => a.r - b.r)[0].i;
  const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1), done = new Set(); dist[land] = 0;
  while (done.size < nodes.length) {
    let u = -1; for (let i = 0; i < nodes.length; i++) if (!done.has(i) && (u < 0 || dist[i] < dist[u])) u = i;
    if (dist[u] === Infinity) break; done.add(u);
    for (const [a, b] of edges) { const v = a === u ? b : b === u ? a : -1; if (v >= 0 && dist[u] + d(nodes[u], nodes[v]) < dist[v]) { dist[v] = dist[u] + d(nodes[u], nodes[v]); prev[v] = u; } }
  }
  const route = []; for (let v = goal; v >= 0; v = prev[v]) route.unshift(P(...nodes[v]));
  s += `<polyline points="${pts(route)}" fill="none" stroke="${C.LAV}" stroke-width="2" stroke-dasharray="6 4"/>`;
  const [lx, ly] = P(...nodes[land]);
  s += `<line x1="${f(lx)}" y1="${f(ly)}" x2="${f(lx)}" y2="${f(ly - 18)}" stroke="${C.FLAG}" stroke-width="2"/><polygon points="${f(lx)},${f(ly - 18)} ${f(lx + 14)},${f(ly - 13)} ${f(lx)},${f(ly - 8)}" fill="${C.FLAG}"/>`;
  s += text(lx - 10, ly + 4, "A LANDFALL", C.FLAG, 10, "end");
  s += text(OX, OY + 4, "?", C.FLAG, 14, "middle");
  const [gx, gy] = P(...nodes[goal]);
  s += line([gx, gy], [150, 92], C.LAV, "2 3") + text(40, 84, "THE THROW FROM THE SUN LANDS IN THE CORE", C.LAV, 9);
  const key = [["CENTRE", "THE STONE · NOT VISITED", C.FLAG], ["CORE", "ARCHIVES · THE READERS · CULTURE", C.LAV], ["MIDDLE", "WORKS · THE FURNACE · LATTICE", C.CYAN], ["RIM", "DEPOTS · THE LEDGER · QUINTESSENCE", C.PEACH], ["- - -", "THE CLIMB INWARD, ALONG LANES", C.LAV]];
  s += text(640, 150, "THE FIRMAMENT", C.INK, 12);
  key.forEach(([k, v, c], i) => { s += text(640, 182 + i * 34, k, c, 10) + text(640, 196 + i * 34, v, C.MUTED, 10); });
  files["firmament.svg"] = svg(W, H, s, "Fig. L4 · The Firmament: Foundings land on the rim and climb inward toward the Archives and the Stone");
}

// ---- L1: the Chronicle as a timeline ----
{
  const W = 960, H = 400, Y = 200, X0 = 40, X1 = 920, BREAK = 1450, XB = 470;
  const x = (w) => w <= BREAK ? X0 + (w + 260) / (BREAK + 260) * (XB - X0) : XB + 14 + (w - BREAK) / (1800 - BREAK) * (X1 - XB - 14);
  const ev = [[-235, "LIBRARY FOUNDED", C.MUTED], [-96, "SCHOLARS EXPELLED", C.MUTED], [1, "THE WIND · RULE OF COPIES", C.FLAG], [150, "THE DAQIN HOUSE", C.LAV], [345, "GOLD BOOKS BURNED · COIN FAILS", C.LAV], [690, "THE FIRE-DRUG", C.PEACH], [950, "BREATH ENGINES", C.LAV], [1400, "THE WEDDING", C.PEACH],
    [1520, "LAST FACE CHARTED", C.CYAN], [1536, "PHAROS ABOVE", C.CYAN], [1540, "ROHINI IN ORBIT", C.CYAN], [1545, "QUINTESSENCE", C.CYAN], [1567, "ROUND THE SPHERES", C.CYAN], [1580, "THE THROW", C.FLAG], [1600, "FIRST HOUSE IN THE FIRMAMENT", C.LAV], [1624, "RULE OF PROOF", C.LAV], [1690, "THE STONE NAMED", C.FLAG], [1800, "NOW", C.FLAG]];
  let s = line([X0, Y], [XB, Y], C.LINE, null, 2) + line([XB + 14, Y], [X1, Y], C.LINE, null, 2) + text(XB + 7, Y + 4, "/", C.MUTED, 12, "middle");
  for (const w of [-200, 1, 400, 800, 1200]) s += line([x(w), Y - 4], [x(w), Y + 4], C.MUTED) + text(x(w), Y + 18, w === 1 ? "W1" : `W${w}`, C.MUTED, 9, "middle");
  for (const w of [1500, 1600, 1700, 1800]) s += line([x(w), Y - 4], [x(w), Y + 4], C.MUTED) + text(x(w), Y + 18, `W${w}`, C.MUTED, 9, "middle");
  const rows = [[], [], [], [], [], [], [], []];
  ev.forEach(([w, label, c], i) => {
    const px = x(w), wpx = label.length * 6.4 + 46;
    let r = 0;
    for (; r < rows.length; r++) if (rows[r].every(([a, b]) => px > b + 6 || px + wpx < a - 6)) break;
    rows[r].push([px, px + wpx]);
    const up = r % 2 === 0, lvl = Math.floor(r / 2), ly = up ? Y - 34 - lvl * 30 : Y + 44 + lvl * 30;
    s += line([px, Y], [px, ly + (up ? 4 : -12)], c, "1 3") + `<circle cx="${f(px)}" cy="${Y}" r="3.5" fill="${C.BG}" stroke="${c}" stroke-width="1.5"/>`;
    s += text(px + 3, ly - 8, w > 0 ? `W${w}` : `${49 - w} BCE`, C.MUTED, 8) + text(px + 3, ly + 3, label, c, 10);
  });
  s += text(X0, 36, "YEARS OF THE WIND · W1 = 48 BCE · W = CE + 48", C.MUTED, 10);
  const zoom = ((X1 - XB - 14) / (1800 - BREAK)) / ((XB - X0) / (BREAK + 260));
  s += text(XB + 20, 36, `FROM W${BREAK}: SCALE ×${Math.round(zoom)}`, C.CYAN, 10);
  files["timeline.svg"] = svg(W, H, s, "Fig. L1 · The Chronicle: eighteen centuries of the Library, then the sky in one lifetime");
}

for (const [name, content] of Object.entries(files)) writeFileSync(join(OUT, `lore-${name}`), content);
console.log(Object.keys(files).join(" "));
