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
// The Earth: the Goldberg polyhedron GP(10,0), 1002 flat faces (12 pentagons, 990 hexagons). Built as the
// polar dual of the frequency-10 geodesic icosahedron: each geodesic vertex n becomes the face plane n·x = 1,
// each geodesic triangle the corner where its three planes meet. Inradius 1 before scaling.
const EARTH_FREQ = 10;
function earthSolid(n = EARTH_FREQ) {
  const icoFaces = [];
  for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) {
    const e = (p, q) => dot(ICOSA[p], ICOSA[q]) > 0.4;
    if (e(a, b) && e(b, c) && e(a, c)) icoFaces.push([a, b, c]);
  }
  const verts = [], ids = new Map();
  const vid = (p) => { const q = norm(p), k = q.map((v) => v.toFixed(5)).join(); if (!ids.has(k)) { ids.set(k, verts.length); verts.push(q); } return ids.get(k); };
  const tris = [];
  for (const [a, b, c] of icoFaces) {
    const [A, B, Cc] = [ICOSA[a], ICOSA[b], ICOSA[c]];
    const g = (i, j) => vid(add(add(mul(A, n - i - j), mul(B, i)), mul(Cc, j)));
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      tris.push([g(i, j), g(i + 1, j), g(i, j + 1)]);
      if (i + j < n - 1) tris.push([g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]);
    }
  }
  const corner = ([a, b, c]) => { const [A, B, Cc] = [verts[a], verts[b], verts[c]]; const bc = cross(B, Cc); return mul(add(add(bc, cross(Cc, A)), cross(A, B)), 1 / dot(A, bc)); };
  const corners = tris.map(corner);
  const around = verts.map(() => []);
  tris.forEach((t, k) => t.forEach((v) => around[v].push(k)));
  let rmax = 0; for (const c of corners) rmax = Math.max(rmax, Math.hypot(...c));
  const faces = verts.map((nv, v) => {
    const u = norm(cross(nv, Math.abs(nv[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), w = cross(nv, u);
    const loop = around[v].map((k) => corners[k]).sort((p, q) => Math.atan2(dot(p, w), dot(p, u)) - Math.atan2(dot(q, w), dot(q, u)));
    const l = loop.map((p) => mul(p, 1 / rmax));
    return dot(cross(sub(l[1], l[0]), sub(l[2], l[0])), nv) < 0 ? l.reverse() : l;
  });
  const convex = corners.every((c) => verts.every((nv) => dot(nv, c) <= 1 + 1e-9));
  const nbr = verts.map(() => new Set());
  for (const t of tris) for (const a of t) for (const b of t) if (a !== b) nbr[a].add(b);
  const steps = [];
  nbr.forEach((set, a) => set.forEach((b) => { if (a < b) steps.push(Math.acos(Math.min(1, dot(verts[a], verts[b]))) * 180 / Math.PI); }));
  const pent = faces.map((l, k) => l.length === 5 ? k : -1).filter((k) => k >= 0);
  console.log(`earth: ${faces.length} faces (${pent.length} pentagons), ${steps.length} folds, step ${Math.min(...steps).toFixed(2)} to ${Math.max(...steps).toFixed(2)} deg, mean ${(steps.reduce((x, y) => x + y) / steps.length).toFixed(2)}, convex ${convex}`);
  return { faces, normals: verts, nbr: nbr.map((s) => [...s]), pent, steps };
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

// ---- L2: the Earth, 1002 faces, and why two gnomons see a curve ----
{
  const W = 960, H = 500, K = 150, OX = 230, OY = 262;
  const E = earthSolid();
  const tilt = (p) => rotZ(rotX(p, 0.42), 0.35);
  const faces = E.faces.map((l) => l.map(tilt)), normals = E.normals.map(tilt);
  const ang = (a, b) => Math.acos(Math.min(1, dot(normals[a], normals[b]))) * 180 / Math.PI;
  const scr = (k) => proj(faces[k].reduce(add, [0, 0, 0]).map((v) => v / faces[k].length), OX, OY, K);
  // Alexandria: a hexagon facing the viewer; Syene: its neighbour lowest on screen (south), the pair whose fold is nearest 7.2 degrees.
  const facing = normals.map((nv, k) => ({ k, d: dot(nv, VIEW) })).filter((o) => o.d > 0.93 && faces[o.k].length === 6);
  let best = null;
  for (const { k } of facing) for (const m of E.nbr[k]) {
    const [ax, ay] = scr(k), [sx, sy] = scr(m); if (sy - ay < Math.abs(sx - ax) * 1.2) continue;
    const e = Math.abs(ang(k, m) - 7.2); if (!best || e < best.e) best = { k, m, e };
  }
  const alex = best.k, syene = best.m, step = ang(alex, syene);
  const pent = new Set(E.pent);
  const { svg: body } = solid(faces, OX, OY, K, C.LAV, (i) => i === alex ? { fill: C.CYAN, stroke: C.CYAN, op: 0.5 } : i === syene ? { fill: C.PEACH, stroke: C.PEACH, op: 0.5 } : pent.has(i) ? { fill: C.FLAG, stroke: C.FLAG, op: 0.25 } : null, 0.5);
  let s = body;
  const [ax, ay] = scr(alex), [sx, sy] = scr(syene);
  s += line([ax, ay], [470, 96], C.CYAN, "2 3") + text(476, 92, "ALEXANDRIA'S FACE", C.CYAN, 10);
  s += line([sx, sy], [470, 116], C.PEACH, "2 3") + text(476, 120, "SYENE'S FACE, ONE SEAM SOUTH", C.PEACH, 10);
  const pv = E.pent.filter((k) => dot(normals[k], VIEW) > 0.35).map((k) => ({ k, p: scr(k) })).sort((a, b) => a.p[0] - b.p[0]).pop();
  s += line(pv.p, [470, 140], C.FLAG, "2 3") + text(476, 144, "ONE OF THE TWELVE: FIVE NEIGHBOURS, NOT SIX", C.FLAG, 10);
  s += text(30, 36, `THE EARTH: ${faces.length} FLAT FACES, EACH ABOUT 5,000 STADIA ACROSS`, C.MUTED, 10);
  // The road south: noon Sun height against distance. A face is level, so the Sun stands still on it and jumps at a fold.
  const gx = 500, gy = 200, gw = 420, gh = 200, N = 6, fw = gw / N;
  s += line([gx, gy + gh], [gx + gw, gy + gh], C.LINE) + line([gx, gy], [gx, gy + gh], C.LINE);
  s += text(gx, gy - 12, "NOON SUN HEIGHT ON THE ROAD SOUTH", C.INK, 10);
  s += text(gx + gw, gy + gh + 18, "DISTANCE SOUTH, IN FACES", C.MUTED, 9, "end");
  const yOf = (k) => gy + gh - 22 - k * (gh - 44) / (N - 1);
  let stair = [];
  for (let k = 0; k < N; k++) { stair.push([gx + k * fw, yOf(k)], [gx + (k + 1) * fw, yOf(k)]); }
  s += `<polyline points="${pts(stair)}" fill="none" stroke="${C.LAV}" stroke-width="2"/>`;
  s += line([gx + fw / 2, yOf(0)], [gx + gw - fw / 2, yOf(N - 1)], C.FLAG, "4 4", 1.2);
  const a1 = [gx + fw * 1.5, yOf(1)], s1 = [gx + fw * 2.5, yOf(2)];
  s += `<circle cx="${f(a1[0])}" cy="${f(a1[1])}" r="5" fill="${C.BG}" stroke="${C.CYAN}" stroke-width="2"/><circle cx="${f(s1[0])}" cy="${f(s1[1])}" r="5" fill="${C.BG}" stroke="${C.PEACH}" stroke-width="2"/>`;
  s += text(a1[0], a1[1] - 12, "ALEXANDRIA", C.CYAN, 9, "middle") + text(s1[0], s1[1] + 20, "SYENE", C.PEACH, 9, "middle");
  s += text(gx + 12, gy + 14, "ERATOSTHENES'S TWO GNOMONS:", C.FLAG, 9) + text(gx + 12, gy + 26, `A CURVE, ${step.toFixed(1)}° = 1/${Math.round(360 / step)} OF A CIRCLE`, C.FLAG, 9);
  s += text(gx + 4, gy + gh + 40, "A GNOMON AT EVERY MILESTONE: STEPS. THE LIBRARY'S ROAD SURVEY.", C.LAV, 9);
  files["earth.svg"] = svg(W, H, s, `Fig. L2 · The Earth: ${faces.length} faces, round to two gnomons and faceted to a road of them`);
  console.log(`earth figure: Alexandria-Syene fold ${step.toFixed(2)} deg`);
}

// ---- L3: the nested spheres, the Earth at the centre, and the new shores ----
{
  const W = 960, H = 520, OX = 330, OY = 250;
  const at = (r, t) => [OX + Math.SQRT2 * r * Math.cos(t), OY + Math.SQRT2 * r * Math.sin(t) / 2];
  const orb = (r) => [Math.SQRT2 * r, Math.SQRT2 * r / 2];
  let s = "";
  // Eudoxus's order: the Moon, Mercury, Venus, the Sun, Mars, Jupiter, Saturn, then the fixed stars.
  const spheres = [["MOON", 30, 5.4, C.PINK], ["MERCURY", 52, 3.5, C.LAV], ["VENUS", 74, 4.1, C.LAV], ["SUN", 98, 5.5, C.PEACH], ["MARS", 124, 1.5, C.LAV], ["JUPITER", 152, 3.2, C.LAV], ["SATURN", 182, 0.2, C.LAV]];
  const [ex, ey] = orb(212);
  s += ellipse(OX, OY, ex, ey, C.LINE, "2 5");
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { const t = rnd() * Math.PI * 2, r = 206 + rnd() * 14; const [x, y] = at(r, t); s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.8 + rnd() * 1.1)}" fill="${C.FLAG}" opacity="${f(0.35 + rnd() * 0.6)}"/>`; }
  s += text(OX, OY - ey - 14, "THE EIGHTH SPHERE: THE FIXED STARS", C.FLAG, 10, "middle");
  for (const [name, r, , c] of spheres) { const [rx, ry] = orb(r); s += ellipse(OX, OY, rx, ry, name === "MOON" ? C.PINK : C.CYAN, name === "MOON" ? "3 3" : null, name === "MOON" ? 1 : 0.4, name === "MOON" ? 1.4 : 1); void c; }
  const E = earthSolid(4);
  s += solid(E.faces, OX, OY - 4, 11, C.CYAN, () => null, 0.5).svg + text(OX, OY + 34, "EARTH", C.CYAN, 9, "middle");
  for (const [name, r, t, c] of spheres) {
    const [x, y] = at(r, t), big = name === "SUN" ? 8 : name === "JUPITER" || name === "SATURN" ? 6 : 4;
    s += solid(standOnPoint(CUBE), x, y - 3, big, c).svg + text(x + 9, y + 12, name, name === "SUN" ? C.PEACH : C.MUTED, 9);
  }
  const [mx, my] = at(30, 5.4);
  s += line([mx + 6, my - 4], [664, 92], C.PINK, "2 3") + text(670, 84, "THE MOON'S SPHERE", C.PINK, 10) + text(670, 98, "BELOW: EARTH, WATER, AIR, FIRE", C.MUTED, 9) + text(670, 111, "ABOVE: QUINTESSENCE (W1545, 1497)", C.MUTED, 9);
  // voyages: out past Saturn and home, then the throw beyond the eighth sphere
  const path = [];
  for (let i = 0; i <= 40; i++) { const u = i / 40, t = 1.0 + u * Math.PI * 1.7, r = 14 + Math.sin(u * Math.PI) * 182; path.push(at(r, t)); }
  s += `<polyline points="${pts(path)}" fill="none" stroke="${C.LAV}" stroke-dasharray="5 4" stroke-width="1.3"/>`;
  const [tx, ty] = at(262, 5.75);
  s += line([OX, OY - 4], [tx, ty], C.FLAG, "6 4", 1.6) + `<circle cx="${f(tx)}" cy="${f(ty)}" r="3" fill="${C.FLAG}"/>`;
  s += text(tx + 8, ty + 4, "THE THROW, W1580 (1532)", C.FLAG, 10);
  const rows = [["W1536 · 1488", "THE PHAROS ABOVE: FIRST IN ORBIT"], ["W1540 · 1492", "ROHINI OF TAXILA: NINE CIRCUITS"], ["W1545 · 1497", "THE MOON; QUINTESSENCE ABOVE IT"], ["W1550–65", "VENUS, MARS, JUPITER'S MOONS"], ["W1567–70", "FIVE SHIPS ROUND THE SPHERES; ONE BACK"], ["W1580 · 1532", "THE THROW: A SHIP TO THE STARS"]];
  s += text(670, 210, "NEW SHORES", C.LAV, 11);
  rows.forEach(([d, e], i) => { s += text(670, 234 + i * 30, d, C.CYAN, 10) + text(670, 248 + i * 30, e, C.INK, 10); });
  files["spheres.svg"] = svg(W, H, s, "Fig. L3 · New shores: the voyages cross the Moon's sphere, round the planets' spheres and throw a ship past the eighth");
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
  for (const [r, op] of [[34, 0.08], [24, 0.14], [15, 0.25], [8, 0.5]]) s += `<ellipse cx="${OX}" cy="${OY}" rx="${r}" ry="${r / 2}" fill="${C.PEACH}" fill-opacity="${op}"/>`;
  s += `<circle cx="${OX}" cy="${OY}" r="3" fill="${C.FLAG}"/>` + text(OX, OY + 30, "THE ATHANOR", C.PEACH, 9, "middle");
  const [gx, gy] = P(...nodes[goal]);
  s += line([gx, gy], [150, 92], C.LAV, "2 3") + text(40, 84, "THE THROW FROM THE SUN LANDS IN THE CORE", C.LAV, 9);
  const key = [["CENTRE", "THE ATHANOR · NOT VISITED", C.FLAG], ["CORE", "ARCHIVES · THE READERS · CULTURE", C.LAV], ["MIDDLE", "WORKS · THE FURNACE · LATTICE", C.CYAN], ["RIM", "DEPOTS · THE LEDGER · QUINTESSENCE", C.PEACH], ["- - -", "THE CLIMB INWARD, ALONG LANES", C.LAV]];
  s += text(640, 150, "THE FIRMAMENT", C.INK, 12);
  key.forEach(([k, v, c], i) => { s += text(640, 182 + i * 34, k, c, 10) + text(640, 196 + i * 34, v, C.MUTED, 10); });
  files["firmament.svg"] = svg(W, H, s, "Fig. L4 · The Firmament: Foundings land on the rim and climb inward toward the Archives and the Athanor");
}

// ---- L1: the Chronicle as a timeline ----
{
  const W = 960, H = 400, Y = 200, X0 = 40, X1 = 920, BREAK = 1450, XB = 470;
  const x = (w) => w <= BREAK ? X0 + (w + 260) / (BREAK + 260) * (XB - X0) : XB + 14 + (w - BREAK) / (1800 - BREAK) * (X1 - XB - 14);
  const ev = [[-235, "LIBRARY FOUNDED", C.MUTED], [-96, "SCHOLARS EXPELLED", C.MUTED], [1, "THE WIND · RULE OF COPIES", C.FLAG], [214, "THE DAQIN HOUSE", C.LAV], [344, "GOLD BOOKS BURNED · COIN FAILS", C.LAV], [690, "THE FIRE-DRUG", C.PEACH], [950, "BREATH ENGINES", C.LAV], [1400, "THE WEDDING", C.PEACH],
    [1520, "LAST FACE CHARTED", C.CYAN], [1536, "PHAROS ABOVE", C.CYAN], [1540, "ROHINI IN ORBIT", C.CYAN], [1545, "QUINTESSENCE", C.CYAN], [1567, "ROUND THE SPHERES", C.CYAN], [1580, "THE THROW", C.FLAG], [1600, "FIRST HOUSE IN THE FIRMAMENT", C.LAV], [1624, "RULE OF PROOF", C.LAV], [1690, "A RECORD OF THE ATHANOR", C.FLAG], [1760, "LAST THROW FROM HOME", C.PEACH], [1790, "THE EARTH GOES QUIET", C.PINK], [1800, "NOW", C.FLAG]];
  let s = line([X0, Y], [XB, Y], C.LINE, null, 2) + line([XB + 14, Y], [X1, Y], C.LINE, null, 2) + text(XB + 7, Y + 4, "/", C.MUTED, 12, "middle");
  for (const w of [-200, 1, 400, 800, 1200]) s += line([x(w), Y - 4], [x(w), Y + 4], C.MUTED) + text(x(w), Y + 18, w === 1 ? "W1" : `W${w}`, C.MUTED, 9, "middle");
  for (const w of [1500, 1600, 1700, 1800]) s += line([x(w), Y - 4], [x(w), Y + 4], C.MUTED) + text(x(w), Y + 18, `W${w}`, C.MUTED, 9, "middle");
  const rows = [[], [], [], [], [], [], [], []];
  ev.forEach(([w, label, c]) => {
    const px = x(w), wpx = label.length * 6.4 + 10, right = px + wpx > W - 16;
    const span = right ? [px - wpx, px] : [px, px + wpx];
    let r = 0;
    for (; r < rows.length; r++) if (rows[r].every(([a, b]) => span[0] > b + 6 || span[1] < a - 6)) break;
    rows[r].push(span);
    const up = r % 2 === 0, lvl = Math.floor(r / 2), ly = up ? Y - 34 - lvl * 30 : Y + 44 + lvl * 30;
    const tx = right ? px - 3 : px + 3, anchor = right ? "end" : "start";
    s += line([px, Y], [px, ly + (up ? 4 : -12)], c, "1 3") + `<circle cx="${f(px)}" cy="${Y}" r="3.5" fill="${C.BG}" stroke="${c}" stroke-width="1.5"/>`;
    s += text(tx, ly - 8, w > 0 ? `W${w}` : `${49 - w} BCE`, C.MUTED, 8, anchor) + text(tx, ly + 3, label, c, 10, anchor);
  });
  s += text(X0, 36, "YEARS OF THE WIND · W1 = 48 BCE · W = CE + 48", C.MUTED, 10);
  const zoom = ((X1 - XB - 14) / (1800 - BREAK)) / ((XB - X0) / (BREAK + 260));
  s += text(XB + 20, 36, `FROM W${BREAK}: SCALE ×${Math.round(zoom)}`, C.CYAN, 10);
  files["timeline.svg"] = svg(W, H, s, "Fig. L1 · The Chronicle: eighteen centuries of the Library, then the sky in one lifetime");
}

for (const [name, content] of Object.entries(files)) writeFileSync(join(OUT, `lore-${name}`), content);
console.log(Object.keys(files).join(" "));
