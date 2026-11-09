// Draws plan 58's figure: the build row closed, the window in Build mode on Structure and on
// Motion, and in Catalog mode on Refinement. Run: node plans/img/buildmenu.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const C = { BG: "#16161D", FILL: "#1C1C26", FILL2: "#232330", GRID: "#2C2C3C", LINE: "#3A3A4D", MUTED: "#9B9BB2", DIM: "#5A5A72",
  LAV: "#B7B7FF", CYAN: "#6FE3E0", PEACH: "#FFC79A", PINK: "#FFB7D5", FLAG: "#C6FF00" };
const FONT = `font-family="IBM Plex Mono, ui-monospace, Menlo, monospace"`;
const f = (n) => Math.round(n * 10) / 10;
const out = [];
const text = (x, y, s, { c = C.MUTED, size = 11, anchor = "start", weight = 400 } = {}) =>
  out.push(`<text x="${f(x)}" y="${f(y)}" fill="${c}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" ${FONT} letter-spacing="0.06em">${s}</text>`);
const rect = (x, y, w, h, { stroke = C.LAV, fill = C.FILL, dash = null, sw = 1 } = {}) =>
  out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
const line = (x1, y1, x2, y2, c = C.MUTED, dash = null) =>
  out.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${c}" stroke-width="1"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
function arrow(x1, y1, x2, y2, c = C.CYAN) {
  line(x1, y1, x2, y2, c, "4 3");
  const a = Math.atan2(y2 - y1, x2 - x1), L = 7;
  out.push(`<polygon points="${f(x2)},${f(y2)} ${f(x2 - L * Math.cos(a - 0.4))},${f(y2 - L * Math.sin(a - 0.4))} ${f(x2 - L * Math.cos(a + 0.4))},${f(y2 - L * Math.sin(a + 0.4))}" fill="${c}"/>`);
}

// A piece thumbnail: the height field over a unit cell, the S and E walls, in iso.
const PROF = { straight: (t) => 1 - t, convex: (t) => Math.sqrt(Math.max(0, 1 - t * t)), concave: (t) => 1 - Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)) };
const T = { cube: () => 0, slope: (u) => u, corner: (u, v) => Math.min(1, Math.hypot(u, v)), inner: (u, v) => 1 - Math.min(1, Math.hypot(1 - u, 1 - v)) };
function thumb(cx, cy, kind, profile = "straight", c = C.LAV, s = 15) {
  const h = (u, v) => (kind === "cube" ? 1 : PROF[profile](T[kind](u, v)));
  const P = (u, v, z) => [cx + (u - v) * s, cy + (u + v) * s / 2 - z * s + s * 0.25];
  const N = 8, pts = (ps) => ps.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
  let g = "";
  for (let k = 0; k <= 2 * (N - 1); k++) for (let i = 0; i < N; i++) { const j = k - i; if (j < 0 || j >= N) continue;
    const u0 = i / N, u1 = (i + 1) / N, v0 = j / N, v1 = (j + 1) / N;
    const q = [P(u0, v0, h(u0, v0)), P(u1, v0, h(u1, v0)), P(u1, v1, h(u1, v1)), P(u0, v1, h(u0, v1))];
    g += `<polygon points="${pts(q)}" fill="${C.FILL2}" stroke="${C.FILL2}" stroke-width="0.6"/>`; }
  const edge = (fn) => Array.from({ length: N + 1 }, (_, i) => fn(i / N));
  const sTop = edge((t) => P(t, 1, h(t, 1))), eTop = edge((t) => P(1, t, h(1, t)));
  g += `<polygon points="${pts([...sTop, P(1, 1, 0), P(0, 1, 0)])}" fill="${C.FILL}" stroke="${c}" stroke-width="1" stroke-linejoin="round"/>`;
  g += `<polygon points="${pts([...eTop, P(1, 1, 0), P(1, 0, 0)])}" fill="${C.BG}" stroke="${c}" stroke-width="1" stroke-linejoin="round"/>`;
  g += `<polyline points="${pts([...edge((t) => P(0, 1 - t, h(0, 1 - t))), ...edge((t) => P(t, 0, h(t, 0)))])}" fill="none" stroke="${c}" stroke-width="1" stroke-linejoin="round"/>`;
  out.push(g);
}
function sphere(cx, cy, r, c) {
  out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.FILL2}" stroke="${c}"/><ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.32}" fill="none" stroke="${c}" stroke-opacity="0.5"/><circle cx="${cx - r * 0.35}" cy="${cy - r * 0.4}" r="${r * 0.22}" fill="${c}" fill-opacity="0.6"/>`);
}
function selectIcon(cx, cy, c) { out.push(`<polygon points="${cx - 6},${cy - 9} ${cx - 6},${cy + 8} ${cx - 1},${cy + 3} ${cx + 3},${cy + 10} ${cx + 6},${cy + 8} ${cx + 2},${cy + 2} ${cx + 8},${cy + 2}" fill="none" stroke="${c}" stroke-linejoin="round"/>`); }
function gridIcon(cx, cy, c) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(`<rect x="${cx + i * 7 - 2.5}" y="${cy + j * 7 - 2.5}" width="5" height="5" fill="${c}"/>`); }
function rotateIcon(cx, cy, c) { out.push(`<path d="M ${cx - 7} ${cy + 3} A 8 8 0 1 1 ${cx + 2} ${cy + 8}" fill="none" stroke="${c}"/><polygon points="${cx - 10},${cy - 1} ${cx - 7},${cy + 6} ${cx - 2},${cy + 1}" fill="${c}"/>`); text(cx + 13, cy + 14, "E", { c, size: 9 }); }

const B = 44, GAP = 6, BAR_Y = 750, ROW_Y = BAR_Y - B - 10;
// The game's base toolbar (plan 44's bar), drawn dim: it is not part of this plan.
function baseBar(x0, w) {
  rect(x0, BAR_Y, w, B, { stroke: C.LINE, fill: C.BG });
  for (let i = 0; i < 6; i++) rect(x0 + 8 + i * 40, BAR_Y + 8, 28, 28, { stroke: C.LINE, fill: C.FILL });
  text(x0 + w - 8, BAR_Y + 27, "BASE TOOLBAR", { c: C.DIM, size: 10, anchor: "end" });
}
// The build row: select, the menu button, then recents with the current block first.
function buildRow(x0, menuOpen, first = ["slope", "convex", C.LAV]) {
  rect(x0, ROW_Y, B, B, { stroke: C.LAV }); selectIcon(x0 + B / 2, ROW_Y + B / 2, C.LAV);
  const mx = x0 + B + GAP;
  rect(mx, ROW_Y, B, B, { stroke: menuOpen ? C.FLAG : C.LAV, fill: menuOpen ? C.FILL2 : C.FILL }); gridIcon(mx + B / 2, ROW_Y + B / 2, menuOpen ? C.FLAG : C.LAV);
  line(mx + B + GAP + 1, ROW_Y + 6, mx + B + GAP + 1, ROW_Y + B - 6, C.LINE);
  const recents = [first, ["cube", "straight", C.LAV], ["corner", "straight", C.PEACH], ["inner", "concave", C.LAV], ["slope", "straight", C.CYAN]];
  let x = mx + B + GAP * 2 + 2;
  recents.forEach(([k, p, c], i) => { rect(x, ROW_Y, B, B, { stroke: i === 0 ? C.FLAG : C.LINE, sw: i === 0 ? 2 : 1 }); thumb(x + B / 2, ROW_Y + 9, k, p, c, 13); x += B + GAP; });
  return { mx, firstRecent: mx + B + GAP * 2 + 2, end: x };
}

const PW = 410, W = 24 + 4 * (PW + 20), H = 850, TOP = 104, FRAME_H = H - TOP - 24;
out.push(`<rect width="${W}" height="${H}" fill="${C.BG}"/>`);
text(24, 34, "PLAN 58: THE BUILD AND CATALOG WINDOW", { c: C.LAV, size: 15, weight: 600 });
const TABS = ["STRUCTURE", "MOTION", "POWER", "REFINEMENT", "SUPPLY", "SYSTEMS"];
function panel(i, title) { const x = 24 + i * (PW + 20); text(x, 76, title, { c: C.FLAG, size: 12, weight: 600 }); rect(x, 88, PW, H - 88 - 16, { stroke: C.GRID, fill: "none", dash: "2 4" }); baseBar(x + 10, PW - 20); return x + 10; }
// The tab row: the window's bottom edge. Catalog mode adds Materials.
function tabs(x0, y, on, list = TABS) {
  const w = (PW - 20) / list.length;
  rect(x0, y, PW - 20, 32, { stroke: C.LAV, fill: C.BG });
  list.forEach((t, i) => { if (i === on) out.push(`<rect x="${f(x0 + i * w)}" y="${y}" width="${f(w)}" height="32" fill="${C.FLAG}"/>`);
    text(x0 + i * w + w / 2, y + 20, t, { c: i === on ? C.BG : C.MUTED, size: list.length > 6 ? 7.2 : 8.2, anchor: "middle", weight: i === on ? 600 : 400 }); });
}
// The window's head: the mode switch, the same window in both.
function modes(x0, y, mode, buildOff = false) {
  [["BUILD", "build"], ["CATALOG", "catalog"]].forEach(([m, id], i) => { const w = 92, x = x0 + 10 + i * (w + 4), on = id === mode;
    rect(x, y, w, 24, { stroke: on ? C.FLAG : C.LINE, fill: on ? C.FILL2 : C.BG }); text(x + w / 2, y + 16, m, { c: on ? C.FLAG : buildOff && id === "build" ? C.DIM : C.MUTED, size: 9, anchor: "middle", weight: on ? 600 : 400 }); });
  out.push(`<g>`); text(x0 + PW - 34, y + 16, "×", { c: C.MUTED, size: 14, anchor: "middle" }); out.push(`</g>`);
}
function windowFrame(x0, top, bottom) { rect(x0, top, PW - 20, bottom - top, { stroke: C.LAV, fill: C.FILL }); line(x0, top + 34, x0 + PW - 20, top + 34, C.LINE); }
function listRows(x0, top, rows, RH = 46) {
  let y = top;
  for (const r of rows) {
    const h = r.open ? RH + 58 : RH, grey = r.s === "learn" || r.s === "locked", on = r.s === "on";
    if (on || r.open) rect(x0 + 4, y, PW - 28, h - 4, { stroke: on ? C.FLAG : C.LAV, fill: C.FILL2, sw: on ? 2 : 1 });
    thumb(x0 + 30, y + 8, r.k ?? "cube", "straight", grey ? C.DIM : r.c ?? C.LAV, 11);
    text(x0 + 60, y + 18, r.n.toUpperCase(), { c: grey ? C.DIM : on ? C.FLAG : C.LAV, size: 10.5 });
    text(x0 + 60, y + 33, r.d, { c: grey ? C.DIM : C.MUTED, size: 9 });
    text(x0 + PW - 34, y + 18, r.tag, { c: r.s === "learn" ? C.PEACH : r.s === "known" ? C.CYAN : C.DIM, size: 9, anchor: "end" });
    if (r.open) {
      text(x0 + 60, y + 54, r.cost, { c: C.MUTED, size: 9 }); text(x0 + 60, y + 70, r.makes, { c: C.MUTED, size: 9 });
      rect(x0 + 60, y + 78, 150, 20, { stroke: C.PEACH, fill: C.BG }); text(x0 + 135, y + 92, r.act, { c: C.PEACH, size: 9, anchor: "middle" });
    }
    y += h;
  }
  return y;
}

// 1. Closed: the build row and its modifiers.
let x = panel(0, "1  EDITING, WINDOW CLOSED");
const r1 = buildRow(x, false), modX = r1.firstRecent;
rect(modX, ROW_Y - B - 8, B, B); sphere(modX + B / 2, ROW_Y - B / 2 - 8, 13, C.LAV);
rect(modX, ROW_Y - 2 * B - 16, B, B); rotateIcon(modX + B / 2, ROW_Y - 1.5 * B - 16, C.LAV);
const lab = (lx, ly, s, tx, ty) => { text(lx, ly, s, { c: C.MUTED, size: 9.5 }); arrow(lx + 10, ly + 6, tx, ty, C.DIM); };
lab(x, ROW_Y - 150, "SELECT", x + B / 2, ROW_Y - 4);
lab(x + 52, ROW_Y - 182, "WINDOW", r1.mx + B / 2, ROW_Y - 4);
text(modX + B + 10, ROW_Y - B / 2 - 4, "COLOUR", { size: 9.5 });
text(modX + B + 10, ROW_Y - 1.5 * B - 12, "ORIENTATION", { size: 9.5 });
text(modX + B * 2 + 70, ROW_Y + B + 2 - B - 22, "", {});
text(r1.firstRecent, ROW_Y - 2 * B - 30, "CURRENT, THEN RECENTS →", { size: 9.5 });

// 2. Build mode, Structure: every shape of the chosen material at once.
x = panel(1, "2  BUILD MODE: STRUCTURE");
buildRow(x, true);
const tY = ROW_Y - 38, wTop2 = 330;
windowFrame(x, wTop2, tY + 32); modes(x, wTop2 + 5, "build"); tabs(x, tY, 0);
[["LIGHT", true], ["HEAVY", false], ["TITANIUM", false]].forEach(([m, on], i) => { const w = 84, bx = x + 10 + i * (w + 4); rect(bx, wTop2 + 46, w, 24, { stroke: on ? C.FLAG : C.LINE, fill: on ? C.FILL2 : C.BG }); text(bx + w / 2, wTop2 + 62, m, { c: on ? C.FLAG : C.MUTED, size: 9, anchor: "middle" }); });
const KINDS = ["cube", "slope", "corner", "inner"], PROFS = ["straight", "convex", "concave"], cw = 70, ch = 64, gx0 = x + 10, gy0 = wTop2 + 82;
PROFS.forEach((p, j) => KINDS.forEach((k, i) => { const cx = gx0 + i * cw, cy = gy0 + j * ch;
  if (k === "cube" && j > 0) return;
  const on = k === "slope" && p === "convex";
  rect(cx, cy, cw - 6, ch - 6, { stroke: on ? C.FLAG : C.LINE, sw: on ? 2 : 1 }); thumb(cx + (cw - 6) / 2, cy + 15, k, p, C.LAV, 15); }));
arrow(gx0 + cw * 1.5 - 3, gy0 + ch - 6, x + 2 * (B + GAP) + 2 + B / 2 + 6, ROW_Y - 2, C.FLAG);

// 3. Build mode, Motion: a labelled list, wheels to warp.
x = panel(2, "3  BUILD MODE: MOTION");
buildRow(x, true, ["slope", "straight", C.LAV]);
const MOTION = [
  { n: "Wheels", d: "drives on a surface", tag: "S1" },
  { n: "Flight engine", k: "slope", d: "thrust 1, burns Carbon", tag: "S1" },
  { n: "Flight engine Mk2", k: "slope", d: "over ranges and face edges", tag: "S2", s: "on" },
  { n: "Launch thrusters", k: "slope", d: "to the planet's space", tag: "S2" },
  { n: "Ion thruster", k: "slope", d: "thrust 0.5 on Power", tag: "LEARN 600", s: "learn" },
  { n: "Launch thrusters Mk2", k: "slope", d: "leaves the well", tag: "S4", s: "locked" },
  { n: "Warp core", d: "jumps a lane", tag: "S5", s: "locked" }];
const wTop3 = tY - 36 - MOTION.length * 46 - 8;
windowFrame(x, wTop3, tY + 32); modes(x, wTop3 + 5, "build"); tabs(x, tY, 1);
listRows(x, wTop3 + 40, MOTION);
arrow(x + 150, wTop3 + 40 + 2 * 46 + 40, x + 2 * (B + GAP) + 2 + B / 2 + 6, ROW_Y - 2, C.FLAG);

// 4. Catalog mode, Refinement: the same window, outside editing; rows open to cost and recipe.
x = panel(3, "4  CATALOG MODE: REFINEMENT");
const tY4 = BAR_Y - 42, CT = [...TABS, "MATERIALS"];
const REF = [
  { n: "Furnace", d: "every raw, 2 to 1", tag: "KNOWN", s: "known" },
  { n: "Alembic", d: "Vitriol, Gold, Propellant", tag: "KNOWN", s: "known" },
  { n: "Fabricator", d: "Titanium ingot, Quintessence", tag: "LEARN 1,200", s: "learn" },
  { n: "Refinery", d: "every raw, 3 to 2", tag: "LEARN 1,500", s: "learn", open: true, cost: "STEEL 12  COPPER INGOT 40  TUNGSTEN INGOT 40  GLASS 6", makes: "DRAWS 4  ·  STAGE 4", act: "LEARN: 1,500 DATA" },
  { n: "Foundry", d: "every raw, 1 to 1", tag: "S5", s: "locked" }];
const wTop4 = tY4 - 36 - REF.length * 46 - 58 - 8;
windowFrame(x, wTop4, tY4 + 32); modes(x, wTop4 + 5, "catalog", true); tabs(x, tY4, 3, CT);
listRows(x, wTop4 + 40, REF);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join("")}</svg>\n`;
writeFileSync(join(OUT, "build-menu.svg"), svg);
console.log("wrote plans/img/build-menu.svg", W, H);
