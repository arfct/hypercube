// Draws the plan diagrams as SVG in the page's style: 2:1 dimetric, painter's order,
// eigengrau fills, Landroid line colours. Run: node plans/img/build.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const C = { BG: "#16161D", LEFT: "#1C1C26", TOP: "#232330", GRID: "#2C2C3C", LINE: "#3A3A4D", MUTED: "#9B9BB2",
  LAV: "#B7B7FF", CYAN: "#6FE3E0", PEACH: "#FFC79A", PINK: "#FFB7D5", FLAG: "#C6FF00" };
const FONT = `font-family="IBM Plex Mono, ui-monospace, Menlo, monospace"`;

function Iso({ W, H, TW = 36, TH = 18, ZH = 20, OX = W / 2, OY = H / 2 }) {
  const items = [], over = [];
  const P = (x, y, z) => [OX + (x - y) * TW / 2, OY + (x + y) * TH / 2 - z * ZH];
  const fmt = (n) => Math.round(n * 10) / 10;
  const pts = (ps) => ps.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" ");
  function poly(ps, fill, stroke, dash, w = 1) {
    const d = dash ? ` stroke-dasharray="4 3"` : "";
    return `<polygon points="${pts(ps)}" fill="${fill ?? "none"}" stroke="${stroke ?? "none"}" stroke-width="${w}" stroke-linejoin="round"${d}/>`;
  }
  const add = (k, s) => items.push({ k, s });
  function box(x, y, z, w, d, h, c, frame) {
    const fL = frame ? null : C.LEFT, fR = frame ? null : C.BG, fT = frame ? null : C.TOP;
    add(x + y + z, poly([P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)], fL, c, frame)
      + poly([P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)], fR, c, frame)
      + poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], fT, c, frame));
  }
  const cube = (x, y, z, c, frame, s = 1) => box(x, y, z, s, s, s, c, frame);
  function slope(x, y, z, dir, c, s = 1, frame) {
    const X = x + s, Y = y + s, Z = z + s, fL = frame ? null : C.LEFT, fR = frame ? null : C.BG, fT = frame ? null : C.TOP;
    let out = "";
    if (dir === "E") { out += poly([P(x, Y, Z), P(X, Y, z), P(x, Y, z)], fL, c, frame); out += poly([P(x, y, Z), P(X, y, z), P(X, Y, z), P(x, Y, Z)], fT, c, frame); }
    else if (dir === "W") { out += poly([P(X, Y, Z), P(X, Y, z), P(x, Y, z)], fL, c, frame); out += poly([P(X, y, Z), P(X, Y, Z), P(X, Y, z), P(X, y, z)], fR, c, frame); out += poly([P(x, y, z), P(X, y, Z), P(X, Y, Z), P(x, Y, z)], fT, c, frame); }
    else if (dir === "S") { out += poly([P(X, y, Z), P(X, Y, z), P(X, y, z)], fR, c, frame); out += poly([P(x, y, Z), P(X, y, Z), P(X, Y, z), P(x, Y, z)], fT, c, frame); }
    else { out += poly([P(x, Y, Z), P(X, Y, Z), P(X, Y, z), P(x, Y, z)], fL, c, frame); out += poly([P(X, Y, Z), P(X, Y, z), P(X, y, z)], fR, c, frame); out += poly([P(x, y, z), P(X, y, z), P(X, Y, Z), P(x, Y, Z)], fT, c, frame); }
    add(x + y + z, out);
  }
  function grid(n, step = 1, cx = 0, cy = 0) {
    let s = "";
    for (let i = -n; i <= n; i += step) {
      const a = P(cx + i, cy - n, 0), b = P(cx + i, cy + n, 0), c = P(cx - n, cy + i, 0), d = P(cx + n, cy + i, 0);
      s += `<line x1="${fmt(a[0])}" y1="${fmt(a[1])}" x2="${fmt(b[0])}" y2="${fmt(b[1])}" stroke="${C.GRID}"/><line x1="${fmt(c[0])}" y1="${fmt(c[1])}" x2="${fmt(d[0])}" y2="${fmt(d[1])}" stroke="${C.GRID}"/>`;
    }
    return s;
  }
  function path3(ps, c, dash, w = 1) { return `<polyline points="${pts(ps.map(([x, y, z]) => P(x, y, z)))}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`; }
  function rect3(x, y, z, w, d, c, dash) { return poly([P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)], null, c, false) .replace("/>", `${dash ? ` stroke-dasharray="${dash}"` : ""}/>`); }
  function label(x, y, z, text, c = C.MUTED, dx = 0, dy = 0, anchor = "middle", size = 11) {
    const [sx, sy] = P(x, y, z);
    over.push(`<text x="${fmt(sx + dx)}" y="${fmt(sy + dy)}" fill="${c}" font-size="${size}" text-anchor="${anchor}" ${FONT} letter-spacing="0.06em">${text}</text>`);
  }
  function flag(x, y, z) {
    const p = P(x, y, z);
    over.push(`<line x1="${fmt(p[0])}" y1="${fmt(p[1])}" x2="${fmt(p[0])}" y2="${fmt(p[1] - 18)}" stroke="${C.FLAG}" stroke-width="2"/><polygon points="${fmt(p[0])},${fmt(p[1] - 18)} ${fmt(p[0] + 14)},${fmt(p[1] - 13)} ${fmt(p[0])},${fmt(p[1] - 8)}" fill="${C.FLAG}"/>`);
  }
  function ship(ox, oy, z, s = 1, c = C.LAV) {
    for (const [i, j] of [[0, 1], [1, 1], [2, 1], [1, 0], [1, 2]]) cube(ox + i * s, oy + j * s, z, c, false, s);
    slope(ox + 3 * s, oy + s, z, "E", c, s);
  }
  function body(x, y, z, side, c, ring, phi = 45) {
    phi *= Math.PI / 180;
    const base = [[1 / Math.SQRT2, 1 / Math.sqrt(6), 1 / Math.sqrt(3)], [-1 / Math.SQRT2, 1 / Math.sqrt(6), 1 / Math.sqrt(3)], [0, -2 / Math.sqrt(6), 1 / Math.sqrt(3)]];
    const e = base.map(([a, b, d]) => [(a * Math.cos(phi) - b * Math.sin(phi)) * side, (a * Math.sin(phi) + b * Math.cos(phi)) * side, d * side]);
    const h = side * Math.sqrt(3) / 2, cen = [x, y, z + h], rr = side * 0.8, VIEW = [1, 1, TH / ZH];
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    let out = "";
    if (ring) out += `<polyline points="${pts([P(cen[0] + rr, cen[1] - rr, cen[2]), P(cen[0] - rr, cen[1] - rr, cen[2]), P(cen[0] - rr, cen[1] + rr, cen[2])])}" fill="none" stroke="${C.PINK}"/>`;
    const faces = [];
    for (let i = 0; i < 3; i++) for (const sg of [1, -1]) {
      const j = (i + 1) % 3, k = (i + 2) % 3, n = e[i].map((v) => sg * v / side);
      if (dot(n, VIEW) <= 0) continue;
      const fc = e[i].map((v, d) => cen[d] + sg * v / 2);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [0, 1, 2].map((d) => fc[d] + a * e[j][d] / 2 + b * e[k][d] / 2));
      faces.push({ n, pts: corners, depth: dot(fc, VIEW) });
    }
    faces.sort((p, q) => p.depth - q.depth);
    for (const f of faces) out += poly(f.pts.map((q) => P(...q)), f.n[2] >= 0.6 ? C.TOP : f.n[1] > f.n[0] ? C.LEFT : C.BG, c);
    if (ring) out += `<polyline points="${pts([P(cen[0] + rr, cen[1] - rr, cen[2]), P(cen[0] + rr, cen[1] + rr, cen[2]), P(cen[0] - rr, cen[1] + rr, cen[2])])}" fill="none" stroke="${C.PINK}"/>`;
    add(x + y + z + h, out);
  }
  function flush() { items.sort((a, b) => a.k - b.k); return items.map((i) => i.s).join("") + over.join(""); }
  return { P, box, cube, slope, grid, path3, rect3, label, flag, ship, body, flush, raw: (s) => over.push(s), under: (s) => items.push({ k: -1e9, s }) };
}

function svg(W, H, body, caption) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${caption}">
<rect width="${W}" height="${H}" fill="${C.BG}"/>${body}
<text x="18" y="${H - 14}" fill="${C.MUTED}" font-size="11" ${FONT} letter-spacing="0.06em">${caption.toUpperCase()}</text>
</svg>`;
}
const text = (x, y, t, c = C.MUTED, size = 11, anchor = "start") => `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="${anchor}" ${FONT} letter-spacing="0.06em">${t}</text>`;
const line = (a, b, c, dash, w = 1) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
const rect = (x, y, w, h, c, fill = "none", dash) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${c}" rx="3"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
const files = {};

// ---- planet: one cube standing on a corner, square ring, moon on a square orbit (plan 10) ----
{
  const W = 720, H = 400, iso = Iso({ W, H, TW: 40, TH: 20, ZH: 24, OX: 300, OY: 250 });
  iso.raw(iso.rect3(-5, -5, 0, 10, 10, C.CYAN));
  iso.body(0, 0, 0, 4, C.LAV, true);
  iso.body(5, -5, 0, 1.2, C.LAV);
  iso.flag(0, 0, 4 * Math.sqrt(3) + 0.2);
  iso.raw(text(300, 64, "N POLE", C.FLAG, 11, "middle"));
  iso.raw(text(300, 270, "S POLE", C.FLAG, 11, "middle"));
  iso.raw(text(420, 170, "RING: A SQUARE ROUND THE MIDLINE", C.PINK, 11, "start"));
  iso.label(5.6, -5, 1.2, "MOON, SAME ORIENTATION", C.CYAN, 10, -6, "start");
  iso.label(5, 5, 0, "ORBIT: A SQUARE", C.CYAN, 12, 4, "start");
  iso.raw(text(18, 36, "ONE CUBE, NOT CELLS · STANDING ON ITS POINT · SAME PROJECTION AS THE BLOCKS", C.MUTED, 10));
  files["planet.svg"] = svg(W, H, iso.flush(), "Fig. P1 · Planets stand on a corner: poles at two three-face corners, ring and orbits square");
}

// ---- thruster tiers and levels (plan 12) ----
{
  const W = 720, H = 470, iso = Iso({ W, H, TW: 40, TH: 20, ZH: 20, OX: 200, OY: 330 });
  iso.under(iso.grid(5, 1, 2, 2));
  for (let x = -2; x < 6; x++) for (let y = -1; y < 5; y++) iso.box(x, y, -0.2, 1, 1, 0.2, C.LINE);
  iso.box(0, 1, 0, 1, 1, 1 / 3, C.LAV); iso.box(1, 1, 0, 1, 1, 1, C.LAV);
  const tiers = [["T1", 0, "WHEELS · LEVEL 0"], ["T2", 1.4, "HOVER · LEVEL 1 · CLEARS THIRDS"], ["T3", 4, "FLIGHT · LEVEL 4 · CLEARS ANY GRID"], ["T4", 7.5, "ORBIT"], ["T5", 10, "SYSTEM · FUEL BY DISTANCE × MASS"], ["T6", 12.5, "WARP · BETWEEN SECTORS"]];
  tiers.forEach(([t, z, l], i) => {
    const col = i < 3 ? C.LAV : i < 5 ? C.CYAN : C.FLAG, dashed = i >= 3;
    iso.ship(4, 3 - i * 0.9, z, 0.45, col);
    const [sx, sy] = iso.P(6.4, 3 - i * 0.9, z + 0.3);
    iso.raw(line([sx - 10, sy], [sx + 4, sy], C.LINE, "2 2") + text(sx + 10, sy + 4, `${t}  ${l}`, col, 11));
  });
  iso.raw(iso.path3([[3.5, 4.5, 0], [3.5, 4.5, 13.5]], C.LINE, "2 4"));
  files["thrusters.svg"] = svg(W, H, iso.flush(), "Fig. M1 · Thruster tiers set how far a grid can go; levels are steps, not a coordinate");
}

// ---- layers (plan 20) ----
{
  const W = 960, H = 300, panels = ["SURFACE", "ORBIT", "SYSTEM", "GALAXY"];
  // A circle on the plane at height z, sampled in 48 steps; faded when it is an orbit.
  const circle = (iso, cx, cy, z, r, c, dash, faded) => iso.path3(Array.from({ length: 49 }, (_, k) => [cx + r * Math.cos(k * Math.PI / 24), cy + r * Math.sin(k * Math.PI / 24), z]), c, dash).replace("/>", faded ? ` stroke-opacity="0.5"/>` : "/>");
  let body = "";
  panels.forEach((name, i) => {
    const ox = 20 + i * 232;
    body += rect(ox, 18, 212, 240, C.LINE) + text(ox + 10, 36, `0${i + 1} ${name}`, C.LAV, 11);
    const iso = Iso({ W, H, TW: 22, TH: 11, ZH: 12, OX: ox + 106, OY: 150 });
    if (i === 0) {
      iso.under(iso.grid(4, 1, 0, 0));
      for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) iso.cube(x, y, 0, C.LAV);
      iso.cube(0, 0, 1, C.LAV); iso.flag(0.5, 0.5, 2);
      iso.cube(2.5, -2, 0, C.PEACH, true); iso.ship(-4, 1, 0, 0.5, C.CYAN);
      iso.box(-0.5, 2.5, 0.2, 0.3, 0.3, 0.3, C.FLAG);
      iso.raw(text(ox + 10, 246, "THE PLANE · LEVELS 0 1 4", C.MUTED, 10));
    } else if (i === 1) {
      iso.body(0, 0, 0, 2.6, C.LAV);
      iso.raw(circle(iso, 0, 0, 4.8, 3.6, C.CYAN, "3 3"));
      iso.ship(-3.3, 2.6, 4.8, 0.5, C.CYAN);
      iso.raw(text(ox + 10, 246, "SPACE · DOCK OR DESCEND", C.MUTED, 10));
    } else if (i === 2) {
      iso.body(0, 0, 0, 0.7, C.FLAG);
      iso.raw(circle(iso, 0, 0, 0, 2 * Math.SQRT2, C.CYAN, null, true)); iso.raw(circle(iso, 0, 0, 0, 3.4 * Math.SQRT2, C.CYAN, null, true));
      iso.body(2, -2, 0, 0.8, C.LAV); iso.body(-3.4, 3.4, 0, 1.1, C.LAV);
      iso.raw(circle(iso, 0, 2, 0, 2.2, C.PEACH, "2 3"));
      iso.ship(-1.3, 1.5, 0, 0.35, C.CYAN);
      iso.raw(text(ox + 10, 246, "RANGE · FADED CIRCULAR ORBITS", C.MUTED, 10));
    } else {
      const nodes = [[60, 80], [140, 60], [110, 140], [180, 150], [50, 190]];
      const edges = [[0, 1], [0, 2], [1, 3], [2, 3], [2, 4]];
      edges.forEach(([a, b]) => body += line([ox + nodes[a][0], nodes[a][1] + 20], [ox + nodes[b][0], nodes[b][1] + 20], C.LINE, a === 2 && b === 3 ? "3 3" : null));
      nodes.forEach(([x, y], k) => body += rect(ox + x - 6, y + 14, 12, 12, k === 0 ? C.FLAG : C.LAV, k === 3 ? "none" : C.TOP));
      body += text(ox + 10, 246, "LANES · ZOOM IN TO WARP", C.MUTED, 10);
    }
    body += iso.flush();
  });
  files["layers.svg"] = svg(W, H, body, "Fig. L1 · Four levels a grid can be in and the view of each; the ship level sits inside every one");
}

// ---- four compass views + roof off (plan 20) ----
{
  const W = 960, H = 280;
  let body = "";
  const base = [];
  for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) base.push([x, y, 0, C.LAV]);
  base.push([0, 0, 1, C.CYAN], [1, 0, 1, C.CYAN], [3, 2, 1, C.PEACH], [3, 2, 2, C.PEACH]);
  const rot = ([x, y, z, c], q) => { let X = x, Y = y; for (let k = 0; k < q; k++) [X, Y] = [Y, 3 - X]; return [X, Y, z, c]; };
  ["N", "E", "S", "W", "ROOF OFF"].forEach((v, i) => {
    const ox = 20 + i * 186, iso = Iso({ W, H, TW: 26, TH: 13, ZH: 14, OX: ox + 85, OY: 140 });
    body += rect(ox, 18, 170, 220, C.LINE) + text(ox + 10, 36, v, C.LAV, 11);
    iso.under(iso.grid(3, 1, 1.5, 1.5));
    const q = i < 4 ? i : 0;
    base.forEach((b) => { const [x, y, z, c] = rot(b, q); if (i === 4 && z >= 1) iso.cube(x, y, z + 1.6, c, true); else iso.cube(x, y, z, c); });
    if (i === 4) { iso.box(1, 1, 1, 1, 1, 0.08, C.PEACH); iso.box(2, 1, 1, 0.14, 1, 0.8, C.PEACH); }
    body += iso.flush();
  });
  files["views.svg"] = svg(W, H, body, "Fig. L2 · Four compass views are a cut, not a tween; the roof lifts as frames");
}

// ---- subgrid and thirds (plan 21) ----
{
  const W = 760, H = 300, iso = Iso({ W, H, TW: 40, TH: 20, ZH: 24, OX: 90, OY: 160 });
  iso.under(iso.grid(2, 1, 4, -4));
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) iso.cube(x / 3, y / 3, z / 3, C.CYAN, false, 1 / 3);
  iso.label(0.5, 0.5, 0, "27 SMALL CELLS = 1 LARGE", C.CYAN, 0, 34);
  iso.box(2.5, -2.5, 0, 1, 1, 1 / 3, C.LAV); iso.label(3, -1.5, 0, "FLOOR ⅓", C.LAV, 0, 20);
  iso.box(5.5, -5.5, 1 / 3, 1, 1, 1 / 3, C.PEACH); iso.cube(5.5, -5.5, 0, C.LAV, true); iso.label(6, -4.5, 0, "PANEL · CENTRED", C.PEACH, 0, 20);
  const ramp = (x, y, h, lbl) => { const X = x + 1, Y = y + 1; iso.raw(`<polygon points="${[iso.P(x, Y, h), iso.P(X, Y, 0), iso.P(x, Y, 0)].map((p) => p.join(",")).join(" ")}" fill="${C.LEFT}" stroke="${C.LAV}"/><polygon points="${[iso.P(x, y, h), iso.P(X, y, 0), iso.P(X, Y, 0), iso.P(x, Y, h)].map((p) => p.join(",")).join(" ")}" fill="${C.TOP}" stroke="${C.LAV}"/>`); iso.label(x + 0.5, Y, 0, lbl, C.LAV, 0, 20); };
  ramp(8.5, -8.5, 1 / 3, "RAMP ⅓"); ramp(11, -11, 2 / 3, "RAMP ⅔");
  files["subgrid.svg"] = svg(W, H, iso.flush(), "Fig. B1 · Both grids subdivide 3 × 3 × 3; thirds are drawn, the whole cell is occupied");
}

// ---- the figure's trips (plan 14) ----
{
  const W = 720, H = 300, iso = Iso({ W, H, TW: 40, TH: 20, ZH: 22, OX: 300, OY: 150 });
  iso.under(iso.grid(5, 1, 1, 1));
  iso.ship(-3, 0, 0, 0.6, C.LAV); iso.label(-2, -0.5, 0.8, "SHIP = PLAYER", C.LAV, 0, -8);
  iso.cube(3, 2, 0, C.PEACH, true); iso.cube(4, 2, 0, C.PEACH, true); iso.label(3.5, 3, 0, "FRAME, OFF THE GRID", C.PEACH, 0, 20);
  iso.cube(3, -2, 0, C.LAV); iso.label(3.5, -1, 0, "STORAGE", C.LAV, 0, 20);
  iso.box(0.4, 0.4, 0.9, 0.25, 0.25, 0.35, C.FLAG); iso.label(0.5, 0.5, 1.6, "FIGURE", C.FLAG, 0, -6);
  iso.raw(iso.path3([[-1.2, 0.3, 0.6], [0.5, 0.5, 1.1], [3.5, -1.5, 0.6]], C.FLAG, "3 4"));
  iso.raw(iso.path3([[3.5, -1.5, 0.6], [3.9, 1.9, 0.6]], C.FLAG, "3 4"));
  iso.raw(iso.path3([[3.9, 1.9, 0.6], [-1.2, 0.3, 0.6]], C.FLAG, "1 5"));
  iso.raw(iso.rect3(-3.5, -2.5, 0, 7, 6, C.LINE, "2 4")); iso.label(-3.5, 3.5, 0, "RANGE", C.MUTED, 0, 12, "start");
  files["figure.svg"] = svg(W, H, iso.flush(), "Fig. F1 · One tap; the figure zips loads from the nearest source to the frame and back");
}

// ---- grids and pools (plan 32) ----
{
  const W = 720, H = 320, iso = Iso({ W, H, TW: 36, TH: 18, ZH: 20, OX: 340, OY: 130 });
  iso.under(iso.grid(6, 1, 1, 1));
  for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) iso.cube(x, y, 0, C.LAV);
  iso.cube(0, 0, 1, C.PEACH); iso.cube(3, 1, 1, C.CYAN); iso.cube(1, 0, 1, C.LAV, true);
  iso.label(0.5, 0.5, 2, "REFINER", C.PEACH, 0, -6); iso.label(3.5, 1.5, 2, "STORAGE", C.CYAN, 0, -6);
  iso.raw(iso.rect3(-0.2, -0.2, 1.02, 4.4, 2.4, C.FLAG, "4 3")); iso.label(4.2, 2.2, 1, "ONE GRID, ONE POOL", C.FLAG, 10, 14, "start");
  iso.ship(4.5, 0.2, 0, 0.5, C.CYAN); iso.label(5.5, -0.3, 0.6, "DOCKED: POOLS JOIN", C.CYAN, 0, -10);
  for (let x = -6; x < -4; x++) iso.cube(x, 4, 0, C.LAV); iso.cube(-6, 4, 1, C.CYAN);
  iso.label(-5, 5, 0, "OTHER GRID · HAUL OR FETCH BETWEEN", C.MUTED, 0, 22);
  iso.raw(iso.path3([[-4, 4.5, 1.2], [0, 1.2, 1.2]], C.MUTED, "2 4"));
  files["grids.svg"] = svg(W, H, iso.flush(), "Fig. G1 · Resources pool within a grid; between grids something travels; docking joins pools");
}

// ---- resource classes (plan 30) ----
{
  const W = 720, H = 260;
  const b = (x, y, w, t, c) => rect(x, y, w, 36, c, C.LEFT) + text(x + w / 2, y + 23, t, c, 11, "middle");
  let body = b(30, 40, 130, "MINED · ORE", C.LAV) + b(200, 40, 130, "REFINED · METAL", C.LAV) + b(370, 40, 150, "FABRICATED · PARTS", C.PEACH) + b(560, 40, 130, "GRIDS · BLOCKS", C.CYAN);
  body += line([160, 58], [200, 58], C.LAV) + line([330, 58], [370, 58], C.LAV) + line([520, 58], [560, 58], C.PEACH);
  body += b(30, 120, 130, "EARNED · QUESTS", C.FLAG) + b(200, 120, 130, "TRADED · EXOTICS", C.PINK) + b(370, 120, 150, "FUEL · REFINED", C.LAV) + b(560, 120, 130, "POWER · NO STORE", C.CYAN);
  body += line([95, 120], [95, 76], C.FLAG, "3 3") + line([265, 120], [445, 76], C.PINK, "3 3") + line([445, 120], [445, 76], C.LAV, "3 3") + line([625, 120], [625, 76], C.CYAN, "3 3");
  body += text(30, 200, "NO CASH. EVERY EXCHANGE IS GOODS FOR GOODS, OR GOODS FOR A JOB DONE.", C.MUTED, 11);
  files["resources.svg"] = svg(W, H, body, "Fig. R1 · Four classes by how a crew gets them; Power and fuel beside them");
}

// ---- two clocks (plan 31) ----
{
  const W = 720, H = 220;
  let body = text(30, 50, "SESSION SPEED · A PERSON PRESENT", C.CYAN) + line([30, 70], [690, 70], C.LINE);
  for (let i = 0; i < 60; i++) body += rect(30 + i * 11, 60, 6, 10, C.CYAN, C.CYAN);
  body += text(30, 120, "DAY CLOCK · MINERS AND DRONES, NOBODY NEEDED", C.LAV) + line([30, 140], [690, 140], C.LINE);
  for (let i = 0; i < 3; i++) body += rect(30 + i * 220, 130, 6, 10, C.LAV, C.LAV);
  body += text(690, 160, "ONE HOUR BY HAND ≈ ONE DRONE DAY (20×, TO TUNE)", C.MUTED, 10, "end");
  files["clocks.svg"] = svg(W, H, body, "Fig. R2 · Two clocks, one rule: anything with a person at it runs fast");
}

// ---- server timeline (plan 03) ----
{
  const W = 720, H = 220;
  let body = line([30, 90], [690, 90], C.LINE);
  const seg = (x, w, c, t) => rect(x, 74, w, 32, c, c === C.LINE ? "none" : C.LEFT) + text(x + w / 2, 94, t, c === C.LINE ? C.MUTED : c, 10, "middle");
  body += seg(30, 150, C.CYAN, "AWAKE · 2 ON") + seg(180, 220, C.LINE, "ASLEEP · NO COST · NO TICKS") + seg(400, 60, C.FLAG, "WAKE") + seg(460, 230, C.CYAN, "AWAKE · 1 ON");
  body += text(430, 140, "FAST-FORWARD: ORBITS, MINERS, ARRIVALS IN CLOSED FORM;", C.MUTED, 10, "middle") + text(430, 156, "ONLY ENCOUNTERS TICK. 72 H IS 15,552,000 TICKS AT 60 HZ.", C.MUTED, 10, "middle");
  files["server.svg"] = svg(W, H, body, "Fig. S1 · A world is alive only while someone is connected; it catches up on wake");
}

// ---- spike graph (plan 01) ----
{
  const W = 720, H = 240;
  const n = { S1: [60, 110, "SIM PORT"], S2: [220, 50, "WORLD COST"], S3: [220, 110, "TWO CLOCKS"], S4: [220, 170, "RENDERER FPS"], S5: [400, 50, "STATE FORMAT"], S8: [400, 110, "LATENCY"], S6: [400, 170, "SHELLS"], S7: [580, 50, "IDENTITY"] };
  let body = "";
  [["S1", "S2"], ["S1", "S3"], ["S1", "S4"], ["S2", "S5"], ["S3", "S8"], ["S4", "S6"], ["S5", "S7"]].forEach(([a, b]) => body += line([n[a][0] + 110, n[a][1] + 16], [n[b][0], n[b][1] + 16], C.LINE));
  for (const [k, [x, y, t]] of Object.entries(n)) body += rect(x, y, 110, 32, k === "S1" ? C.FLAG : C.LAV, C.LEFT) + text(x + 55, y + 20, `${k} ${t}`, k === "S1" ? C.FLAG : C.LAV, 10, "middle");
  files["spikes.svg"] = svg(W, H, body, "Fig. T1 · S1 first; S2, S3, S4 in parallel; each pair settles one plan");
}

mkdirSync(OUT, { recursive: true });
for (const [name, content] of Object.entries(files)) writeFileSync(join(OUT, name), content);
console.log(Object.keys(files).join(" "));
