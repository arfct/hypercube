// Draws plan 58's figure: the build row closed, the menu open on Structure, the menu open on
// Thrusters, and the rules that join them. Run: node plans/img/buildmenu.mjs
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

const W = 1320, H = 980;
out.push(`<rect width="${W}" height="${H}" fill="${C.BG}"/>`);
text(24, 34, "PLAN 58: THE BUILD MENU", { c: C.LAV, size: 15, weight: 600 });
text(24, 54, "Bottom up: base toolbar, build row, then the modifiers (closed) or the tabs and their variants (open).", { size: 11 });

// 1. Closed.
const X1 = 24, PW = 410;
text(X1, 92, "1  CLOSED: THE BUILD ROW", { c: C.FLAG, size: 12, weight: 600 });
rect(X1, 104, PW, H - 104 - 150, { stroke: C.GRID, fill: "none", dash: "2 4" });
baseBar(X1 + 10, PW - 20);
const r1 = buildRow(X1 + 10, false);
// The modifiers, stacked above the row over the current block: colour (a sphere), then orientation.
const modX = r1.firstRecent;
rect(modX, ROW_Y - B - 8, B, B); sphere(modX + B / 2, ROW_Y - B / 2 - 8, 13, C.LAV);
rect(modX, ROW_Y - 2 * B - 16, B, B); rotateIcon(modX + B / 2, ROW_Y - 1.5 * B - 16, C.LAV);
text(modX + B + 10, ROW_Y - B / 2 - 4, "COLOUR: a sphere, current colour", { size: 10 });
text(modX + B + 10, ROW_Y - 1.5 * B - 12, "ORIENTATION: rotate, low side tag", { size: 10 });
text(X1 + 10, ROW_Y + B + 22 - 300, "", {});
const labY = ROW_Y - 2 * B - 60;
text(X1 + 10, labY, "SELECT", { c: C.LAV, size: 10 }); arrow(X1 + 30, labY + 6, X1 + 32, ROW_Y - 4, C.MUTED);
text(X1 + 66, labY - 18, "MENU (9 GRID)", { c: C.LAV, size: 10 }); arrow(r1.mx + 22, labY - 12, r1.mx + 22, ROW_Y - 4, C.MUTED);
text(r1.firstRecent, ROW_Y + B + 18 - 0, "", {});
text(X1 + 10, 130, "Select: tap a placed block to turn or recolour it", { size: 10 });
text(X1 + 10, 146, "(the selection tool of #183).", { size: 10 });
text(X1 + 10, 170, "Menu: opens the tabs above the row.", { size: 10 });
text(X1 + 10, 194, "Recents: the current block first, outlined in", { size: 10 });
text(X1 + 10, 210, "chartreuse; the rest trail right, newest first.", { size: 10 });
text(X1 + 10, 234, "Modifiers sit over the current block and act on it.", { size: 10 });
text(X1 + 10, 250, "Miter leaves the modifiers: it is a row of the", { size: 10 });
text(X1 + 10, 266, "Structure grid.", { size: 10 });
text(r1.firstRecent + B / 2 + 8, ROW_Y + B + 34, "", {});

// 2. Open on Structure.
const X2 = X1 + PW + 20;
text(X2, 92, "2  OPEN: STRUCTURE IS A GRID", { c: C.FLAG, size: 12, weight: 600 });
rect(X2, 104, PW, H - 104 - 150, { stroke: C.GRID, fill: "none", dash: "2 4" });
baseBar(X2 + 10, PW - 20);
buildRow(X2 + 10, true);
const TABS = ["STRUCTURE", "THRUSTERS", "POWER", "MACHINES", "STORAGE", "CORE"];
function tabs(x0, on) {
  const y = ROW_Y - 38, w = (PW - 20) / TABS.length;
  rect(x0, y, PW - 20, 32, { stroke: C.LAV, fill: C.BG });
  TABS.forEach((t, i) => { if (i === on) out.push(`<rect x="${f(x0 + i * w)}" y="${y}" width="${f(w)}" height="32" fill="${C.FLAG}"/>`);
    text(x0 + i * w + w / 2, y + 20, t, { c: i === on ? C.BG : C.MUTED, size: 8.5, anchor: "middle", weight: i === on ? 600 : 400 }); });
  return y;
}
const t2 = tabs(X2 + 10, 0);
// The variants panel above the tabs.
const gx = X2 + 10, gTop = 330;
rect(gx, gTop, PW - 20, t2 - gTop - 4, { stroke: C.LAV, fill: C.FILL });
// Material as the panel's own segment (proposed).
const MATS = [["LIGHT", true], ["HEAVY", false], ["TITANIUM", false]];
MATS.forEach(([m, on], i) => { const w = 80, x = gx + 92 + i * (w + 4); rect(x, gTop + 10, w, 24, { stroke: on ? C.FLAG : C.LINE, fill: on ? C.FILL2 : C.BG }); text(x + w / 2, gTop + 26, m, { c: on ? C.FLAG : C.MUTED, size: 9, anchor: "middle" }); });
text(gx + 10, gTop + 26, "ARMOR", { c: C.DIM, size: 9 });
const KINDS = ["cube", "slope", "corner", "inner"], PROFS = ["straight", "convex", "concave"];
const cw = 66, ch = 66, gx0 = gx + 92, gy0 = gTop + 64;
KINDS.forEach((k, i) => text(gx0 + i * cw + cw / 2 - 3, gy0 - 8, k.toUpperCase(), { size: 9, anchor: "middle" }));
PROFS.forEach((p, j) => {
  text(gx + 10, gy0 + j * ch + ch / 2 + 2, p.toUpperCase(), { size: 9 });
  KINDS.forEach((k, i) => { const x = gx0 + i * cw, y = gy0 + j * ch;
    if (k === "cube" && j > 0) { rect(x, y, cw - 6, ch - 6, { stroke: C.GRID, fill: C.BG, dash: "2 3" }); return; }
    const on = k === "slope" && p === "convex";
    rect(x, y, cw - 6, ch - 6, { stroke: on ? C.FLAG : C.LINE, sw: on ? 2 : 1 }); thumb(x + (cw - 6) / 2, y + 16, k, p, C.LAV, 15); });
});
text(gx + 10, gy0 + 3 * ch + 14, "Columns are the kind, rows the miter; a cube has one.", { size: 9.5 });
arrow(gx0 + cw * 1.5 - 3, gy0 + ch * 2 - 6, X2 + 10 + 2 * (B + GAP) + 2 + B / 2 + 6, ROW_Y - 2, C.FLAG);
text(X2 + 10, 130, "Tabs sit in the bottom row of the menu.", { size: 10 });
text(X2 + 10, 146, "Above them, the selected tab's variants.", { size: 10 });
text(X2 + 10, 170, "Structure (today's armor) shows every shape", { size: 10 });
text(X2 + 10, 186, "at once: kind by miter, in the material chosen", { size: 10 });
text(X2 + 10, 202, "at the top. A pick becomes the current block,", { size: 10 });
text(X2 + 10, 218, "first in recents, and the menu closes.", { size: 10 });
text(X2 + 10, 242, "The modifiers hide while the menu is open.", { size: 10 });
text(X2 + 10, 258, "Colour still applies: thumbs draw in it.", { size: 10 });

// 3. Open on Thrusters.
const X3 = X2 + PW + 20;
text(X3, 92, "3  OPEN: OTHER TABS ARE A LIST", { c: C.FLAG, size: 12, weight: 600 });
rect(X3, 104, PW, H - 104 - 150, { stroke: C.GRID, fill: "none", dash: "2 4" });
baseBar(X3 + 10, PW - 20);
buildRow(X3 + 10, true, ["slope", "straight", C.LAV]);
const t3 = tabs(X3 + 10, 1);
const THR = [["Flight engine", "S1", "thrust 1, Carbon", "ok"], ["Flight engine Mk2", "S2", "over ranges and face edges", "on"], ["Launch thrusters", "S2", "to the planet's space", "ok"],
  ["Ion thruster", "S3", "thrust 0.5 on Power", "learn"], ["Launch thrusters Mk2", "S4", "leaves the well", "locked"], ["Wheels", "S1", "drives; no flight", "ok"]];
const RH = 46, lTop = t3 - 4 - THR.length * RH - 8;
rect(X3 + 10, lTop, PW - 20, THR.length * RH + 8, { stroke: C.LAV, fill: C.FILL });
THR.forEach(([n, st, does, s], i) => { const y = lTop + 4 + i * RH, on = s === "on", grey = s === "learn" || s === "locked";
  if (on) rect(X3 + 14, y, PW - 28, RH - 4, { stroke: C.FLAG, fill: C.FILL2, sw: 2 });
  thumb(X3 + 40, y + 8, n === "Wheels" ? "cube" : "slope", "straight", grey ? C.DIM : C.LAV, 11);
  text(X3 + 70, y + 18, n.toUpperCase(), { c: grey ? C.DIM : on ? C.FLAG : C.LAV, size: 10.5 });
  text(X3 + 70, y + 33, does + (s === "learn" ? ": LEARN, 40 DATA" : s === "locked" ? ": NEEDS S4" : ""), { c: grey ? C.DIM : C.MUTED, size: 9 });
  text(X3 + PW - 26, y + 18, st, { c: C.DIM, size: 9, anchor: "end" }); });
arrow(X3 + 120, lTop + 4 + RH + RH - 6, X3 + 10 + 2 * (B + GAP) + 2 + B / 2 + 6, ROW_Y - 2, C.FLAG);
text(X3 + 10, 130, "Every other tab lists its blocks one per row,", { size: 10 });
text(X3 + 10, 146, "with the name and what it does, so the labels", { size: 10 });
text(X3 + 10, 162, "read. Thrusters nest every engine, by stage.", { size: 10 });
text(X3 + 10, 186, "A block the crew has not learned or cannot", { size: 10 });
text(X3 + 10, 202, "place is grey with its reason; a tap on an", { size: 10 });
text(X3 + 10, 218, "unlearned one learns it (plan 56).", { size: 10 });
text(X3 + 10, 242, "A tab with nothing placeable on this grid hides.", { size: 10 });

// The rules strip.
const RY = H - 130;
text(24, RY, "THE RULES", { c: C.LAV, size: 12, weight: 600 });
const RULES = [
  "1  One current block. Picking from recents or the menu makes it current and moves it to the head of recents (max 5).",
  "2  Menu button toggles the menu; a pick, Escape, Select, or a tap on the world closes it. Inventory and menu never stack (#173).",
  "3  Tabs: Structure, Thrusters, Power, Machines, Storage, Core. Structure is a kind-by-miter grid; the rest are labelled lists.",
  "4  Modifiers act on the current block: colour (sphere) and orientation (rotate; later yaw and roll, #183). They hide while the menu is open.",
  "5  Select is a tool, not a block: with it on, a tap picks a placed block and the modifiers act on that block instead.",
];
RULES.forEach((r, i) => text(24, RY + 22 + i * 19, r, { size: 10.5, c: i % 2 ? C.MUTED : C.LAV }));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join("")}</svg>\n`;
writeFileSync(join(OUT, "build-menu.svg"), svg);
console.log("wrote plans/img/build-menu.svg");
