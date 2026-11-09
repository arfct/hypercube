// Draws plan 58's figure: the build row closed, the window in Build mode on Structure, Motion
// and Systems, and outside editing on Materials. Names, costs and what each block provides come
// from the sim's catalog, so the figure follows it. Run: node plans/img/buildmenu.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BLOCKS, ITEMS, TABS } from "../../game/client/sim/catalog.js";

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

const PW = 410, NP = 5, W = 24 + NP * (PW + 20), H = 860;
out.push(`<rect width="${W}" height="${H}" fill="${C.BG}"/>`);
text(24, 34, "PLAN 58: THE BUILD AND CATALOG WINDOW", { c: C.LAV, size: 15, weight: 600 });
const byId = new Map(BLOCKS.map((b) => [b.id, b]));
// The riddles are the catalog's `hint` on each block (plan 58, Riddles), so the figure follows it.
const HINTS = Object.fromEntries(BLOCKS.map((b) => [b.id, b.hint]));
const up = (v) => String(v).toUpperCase();
const provides = (b) => up(b.does.replace(/\s*\((plan|plans) [^)]*\)/g, "").replace(/;/g, ","));
const requires = (b) => Object.entries(b.cost).map(([n, k]) => `${up(n)} ${k.toLocaleString("en-US")}`).join(" · ");
function wrap(s, n) { const out = []; let line = ""; for (const w of s.split(" ")) { if ((line + " " + w).trim().length > n) { out.push(line.trim()); line = w; } else line += " " + w; } if (line.trim()) out.push(line.trim()); return out; }
function panel(i, title) { const x = 24 + i * (PW + 20); text(x, 76, title, { c: C.FLAG, size: 12, weight: 600 }); rect(x, 88, PW, H - 88 - 16, { stroke: C.GRID, fill: "none", dash: "2 4" }); baseBar(x + 10, PW - 20); return x + 10; }
// The tabs are icons with no labels. The window draws Material Symbols Sharp at weight 100; an SVG shown in an <img> cannot
// load the font, so each icon is drawn here as a thin-line stand-in, 24 units square, in the catalog's order and names.
const ICONS = {
  deployed_code: (c) => `<path d="M12 3 L20 7.5 V16.5 L12 21 L4 16.5 V7.5 Z M4 7.5 L12 12 L20 7.5 M12 12 V21" fill="none" stroke="${c}"/>`,
  package_2: (c) => `<path d="M3.5 8 L12 3.5 L20.5 8 V17 L12 21.5 L3.5 17 Z M3.5 8 L12 12.5 L20.5 8 M12 12.5 V21.5 M8 5.8 L16.5 10.3" fill="none" stroke="${c}"/>`,
  category: (c) => `<path d="M12 3 L16.5 10.5 H7.5 Z M4 14 H10 V20 H4 Z" fill="none" stroke="${c}"/><circle cx="17" cy="17" r="3.5" fill="none" stroke="${c}"/>`,
  science: (c) => `<path d="M9.5 3.5 H14.5 M10 3.5 V9.5 L4.5 19 Q4 20.5 5.5 20.5 H18.5 Q20 20.5 19.5 19 L14 9.5 V3.5 M7.2 15 H16.8" fill="none" stroke="${c}"/>`,
  bolt: (c) => `<path d="M13 2.5 L5.5 13.5 H11 L10 21.5 L18.5 10 H12.5 Z" fill="none" stroke="${c}" stroke-linejoin="round"/>`,
  rocket: (c) => `<path d="M12 2.5 Q17.5 6 17.5 13 L17.5 16.5 H6.5 V13 Q6.5 6 12 2.5 Z M6.5 14 L3.5 17.5 V20 L6.5 18 M17.5 14 L20.5 17.5 V20 L17.5 18 M12 17 V21.5" fill="none" stroke="${c}" stroke-linejoin="round"/><circle cx="12" cy="10" r="1.8" fill="none" stroke="${c}"/>`,
  memory: (c) => `<rect x="7" y="7" width="10" height="10" fill="none" stroke="${c}"/><rect x="10" y="10" width="4" height="4" fill="none" stroke="${c}"/><path d="M9.5 7 V3.5 M14.5 7 V3.5 M9.5 17 V20.5 M14.5 17 V20.5 M7 9.5 H3.5 M7 14.5 H3.5 M17 9.5 H20.5 M17 14.5 H20.5" fill="none" stroke="${c}"/>`,
};
// The bottom bar: the tabs as icons, then the All toggle at its right end.
const ALLW = 78;
function tabs(x0, y, on, list = TABS, all = false) {
  const w = (PW - 20 - ALLW) / list.length;
  rect(x0, y, PW - 20, 32, { stroke: C.LAV, fill: C.BG });
  list.forEach((t, i) => {
    if (i === on) out.push(`<rect x="${f(x0 + i * w)}" y="${y}" width="${f(w)}" height="32" fill="${C.FLAG}"/>`);
    out.push(`<g transform="translate(${f(x0 + i * w + w / 2 - 10)} ${y + 6}) scale(0.833)"><title>${t.name}</title>${ICONS[t.icon](i === on ? C.BG : C.MUTED)}</g>`);
  });
  const ax = x0 + PW - 20 - ALLW;
  line(ax, y, ax, y + 32, C.LINE);
  const tx = ax + 12;
  out.push(`<rect x="${tx}" y="${y + 9}" width="26" height="14" rx="7" fill="${all ? C.FLAG : C.BG}" stroke="${all ? C.FLAG : C.LINE}"/><circle cx="${all ? tx + 19 : tx + 7}" cy="${y + 16}" r="5" fill="${all ? C.BG : C.MUTED}"/>`);
  text(tx + 32, y + 20, "ALL", { c: all ? C.FLAG : C.MUTED, size: 9, weight: all ? 600 : 400 });
}
// The head: the tab's name and close.
function head(x0, y, name) {
  text(x0 + 12, y + 16, name, { c: C.LAV, size: 9.5 });
  text(x0 + PW - 32, y + 17, "×", { c: C.MUTED, size: 14, anchor: "middle" });
}
function windowFrame(x0, top, bottom) { rect(x0, top, PW - 20, bottom - top, { stroke: C.LAV, fill: C.FILL }); line(x0, top + 34, x0 + PW - 20, top + 34, C.LINE); }
// A list row: name and state, what it provides, what it takes to build.
const unlearned = (r) => r.s === "learn";
const ROW = (b, r = {}) => 26 + 12 * (unlearned(r) ? 1 : wrap(provides(b), 56).length + wrap(requires(b), 56).length);
function rows(x0, top, list, act = null) {
  let y = top;
  for (const r of list) {
    const b = byId.get(r.id), grey = r.s === "learn" || r.s === "locked", on = r.s === "on";
    const pl = wrap(provides(b), 56), rl = wrap(requires(b), 56), h = ROW(b, r) + (r.open ? 28 : 0);
    if (on || r.open) rect(x0 + 4, y + 1, PW - 28, h - 4, { stroke: on ? C.FLAG : C.LAV, fill: C.FILL2, sw: on ? 2 : 1 });
    thumb(x0 + 26, y + 9, b.shape === "slope" ? "slope" : "cube", "straight", grey ? C.DIM : C.LAV, 10);
    text(x0 + 52, y + 17, up(b.name), { c: grey ? C.MUTED : on ? C.FLAG : C.LAV, size: 10.5 });
    const tag = r.s === "learn" ? `LEARN ${b.price.toLocaleString("en-US")} DATA` : r.tag ?? "";
    text(x0 + PW - 30, y + 17, tag, { c: r.s === "learn" ? C.PEACH : r.s === "known" ? C.CYAN : C.DIM, size: 8.5, anchor: "end" });
    let ly = y + 30;
    if (unlearned(r)) { out.push(`<text x="${f(x0 + 52)}" y="${f(ly)}" fill="${C.MUTED}" font-size="9" font-style="italic" font-family="IBM Plex Sans, ui-sans-serif, sans-serif">${HINTS[r.id] ?? ""}</text>`); ly += 12; }
    else {
      for (const l of pl) { text(x0 + 52, ly, l, { c: grey ? C.DIM : C.MUTED, size: 8.5 }); ly += 12; }
      for (const [i, l] of rl.entries()) { text(x0 + 52, ly, (i ? "   " : "") + l, { c: grey ? C.DIM : C.PEACH, size: 8.5 }); ly += 12; }
    }
    if (r.open) { rect(x0 + 52, ly - 2, 140, 20, { stroke: C.PEACH, fill: C.BG }); text(x0 + 122, ly + 12, `LEARN: ${b.price.toLocaleString("en-US")} DATA`, { c: C.PEACH, size: 8.5, anchor: "middle" }); }
    y += h;
  }
  return y;
}
const height = (list) => list.reduce((a, r) => a + ROW(byId.get(r.id), r) + (r.open ? 28 : 0), 0);
const tY = ROW_Y - 38;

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
text(r1.firstRecent, ROW_Y - 2 * B - 30, "CURRENT, THEN RECENTS →", { size: 9.5 });

// 2. Build mode, Structure: the cube as its own row with its cost, the shapes under it.
x = panel(1, "2  STRUCTURE");
buildRow(x, true);
const KINDS = ["slope", "corner", "inner"], PROFS = ["straight", "convex", "concave"], cw = 74, ch = 62;
const wTop2 = tY - 34 - 34 - 58 - 3 * ch - 14;
windowFrame(x, wTop2, tY + 32); head(x, wTop2 + 5, "STRUCTURE"); tabs(x, tY, 0);
const armor = [["armor", true], ["heavy", false], ["titanium", false]];
armor.forEach(([id, on], i) => { const w = 84, bx = x + 8 + i * (w + 4), nm = up(byId.get(id).name.replace(" armor", "")); rect(bx, wTop2 + 42, w, 24, { stroke: on ? C.FLAG : C.LINE, fill: on ? C.FILL2 : C.BG }); text(bx + w / 2, wTop2 + 58, nm, { c: on ? C.FLAG : C.MUTED, size: 9, anchor: "middle" }); });
const cubeY = wTop2 + 74, mat = byId.get("armor");
rect(x + 6, cubeY, PW - 32, 50, { stroke: C.LINE });
thumb(x + 32, cubeY + 12, "cube", "straight", C.LAV, 13);
text(x + 62, cubeY + 20, "CUBE", { c: C.LAV, size: 10.5 }); text(x + PW - 34, cubeY + 20, "KNOWN", { c: C.CYAN, size: 8.5, anchor: "end" });
text(x + 62, cubeY + 36, `${provides(mat)}  ·  ${requires(mat)} EACH`, { c: C.PEACH, size: 8.5 });
const gx0 = x + 8, gy0 = cubeY + 58;
PROFS.forEach((pr, j) => KINDS.forEach((k, i) => { const cx = gx0 + i * cw, cy = gy0 + j * ch, on = k === "slope" && pr === "convex";
  rect(cx, cy, cw - 6, ch - 6, { stroke: on ? C.FLAG : C.LINE, sw: on ? 2 : 1 }); thumb(cx + (cw - 6) / 2, cy + 14, k, pr, C.LAV, 15); }));
arrow(gx0 + cw * 0.5, gy0 + ch * 2 - 6, x + 2 * (B + GAP) + 2 + B / 2 + 6, ROW_Y - 2, C.FLAG);

// 3. Build mode, Motion on a ship, unavailable hidden.
x = panel(2, "3  MOTION, ALL OFF");
buildRow(x, true, ["slope", "straight", C.LAV]);
const MOT = [{ id: "wheels", tag: "S1" }, { id: "thruster", tag: "S1" }, { id: "flightThruster", s: "on", tag: "S2" }, { id: "launchThruster", tag: "S2" }];
const wTop3 = tY - 40 - height(MOT) - 6;
windowFrame(x, wTop3, tY + 32); head(x, wTop3 + 5, "MOTION"); tabs(x, tY, TABS.findIndex((t) => t.id === "motion"));
rows(x, wTop3 + 38, MOT);

// 4. Build mode, Systems on a base, everything shown: one row per Computer.
x = panel(3, "4  SYSTEMS, ALL ON");
buildRow(x, true);
const SYS = [{ id: "computer", tag: "S1" }, { id: "computer2", tag: "S1" }, { id: "computer3", s: "learn" }, { id: "computer4", s: "learn" }, { id: "computer5", s: "learn" }, { id: "sensor", s: "learn" }, { id: "pad", tag: "S1" }];
const wTop4 = tY - 40 - height(SYS) - 6;
windowFrame(x, wTop4, tY + 32); head(x, wTop4 + 5, "SYSTEMS"); tabs(x, tY, TABS.findIndex((t) => t.id === "systems"), TABS, true);
rows(x, wTop4 + 38, SYS);

// 5. Outside editing (K): the same window, no build row; Materials holds the items.
x = panel(4, "5  NOT EDITING (K): MATERIALS");
const tY5 = BAR_Y - 42, CT = TABS, itemOf = (n) => ITEMS.find((i) => i.name === n);
const MAT = [
  ["Copper ore", ["FOUND ON TERRAN, ARID", "REFINES TO COPPER INGOT"]],
  ["Copper ingot", ["FROM COPPER ORE", "FURNACE 2:1 · REFINERY 3:2 · FOUNDRY 1:1"]],
  ["Steel", ["IRON INGOT + CARBON", "ALEMBIC · FABRICATOR"]],
  ["Quintessence", null]];
const wTop5 = tY5 - 40 - MAT.reduce((a, [, l]) => a + 26 + 12 * (l ? l.length : 1), 0) - 6;
windowFrame(x, wTop5, tY5 + 32); head(x, wTop5 + 5, "MATERIALS"); tabs(x, tY5, TABS.findIndex((t) => t.id === "materials"), CT, true);
let y5 = wTop5 + 38;
for (const [n, lines] of MAT) {
  const it = itemOf(n), h = 26 + 12 * (lines ? lines.length : 1);
  out.push(`<rect x="${x + 16}" y="${y5 + 6}" width="20" height="20" rx="2" fill="${lines ? it.colour : C.FILL2}" stroke="${lines ? "none" : C.LINE}"/>`);
  text(x + 52, y5 + 17, lines ? up(n) : "UNDISCOVERED", { c: lines ? C.LAV : C.MUTED, size: 10.5 });
  let ly = y5 + 30;
  if (lines) for (const [i, l] of lines.entries()) { text(x + 52, ly, l, { c: i ? C.PEACH : C.MUTED, size: 8.5 }); ly += 12; }
  else out.push(`<text x="${f(x + 52)}" y="${f(ly)}" fill="${C.MUTED}" font-size="9" font-style="italic" font-family="IBM Plex Sans, ui-sans-serif, sans-serif">Found above the Moon's sphere, and nowhere below it.</text>`);
  y5 += h;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join("")}</svg>\n`;
writeFileSync(join(OUT, "build-menu.svg"), svg);
console.log("wrote plans/img/build-menu.svg", W, H, { wTop2, wTop3, wTop4, wTop5 });
