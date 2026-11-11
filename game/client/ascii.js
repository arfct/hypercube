// The game's text regions drawn through system-ascii (plan 24): the top-corner consoles, the away
// log, the toast and the tips, as cells of the vector jgs face in the Landroid theme. Each region keeps its text in
// a visually hidden span for screen readers (and for scripts reading textContent) and draws a
// canvas from the same lines. A region flickers with the system's motion (the old .console.loaded
// keyframes, spec/motion.json `flicker`); under reduced motion it draws at rest.
import { Grid, cellSize, motionDuration, panel, play, prefersReducedMotion, render, themes, wrap } from "@arfct/system-ascii";
import { GLYPHS, GLYPH_BOX } from "./glyphs.js";
import { itemOf } from "./sim/index.js";

export const FACE = "jgs-vector";
const THEME = themes.landroid;
// The item symbols of plan 37 are not in jgs; the renderer draws them as text in this family.
const FALLBACK = '"Noto Sans Symbols"';
const SYMBOL_WEIGHT = 600;

// Plan 37: an item's symbol is a square tile in its family's colour with the symbol's outline
// (glyphs.js) in the world colour. The tile is two cells wide and a third cell keeps it off the next letter, so a run
// carries the symbol and two spaces under the role TILE + colour; the region hides those cells and paints the tile.
const TILE = "tile:";
/** An item's symbol as a run, `lead` before it: [lead + symbol + "  ", TILE + colour], three columns. */
export function itemRun(name, lead = "") {
  const i = itemOf(name);
  return [`${lead}${i?.symbol ?? "?"}  `, TILE + (i?.colour ?? THEME.dim)];
}
/** An item's symbol inside a plain string line; textRegion and markedRuns turn it into its run. */
export const itemMark = (name) => `\u0001${name}\u0002`;
const MARK = /\u0001(.*?)\u0002/gu;
/** A string line with item marks as runs: text in `fg` (upper-cased with `upper`), each mark as its tile run. */
export function markedRuns(line, fg = "accent", upper = false) {
  const runs = [], text = (s) => runs.push([upper ? s.toUpperCase() : s, fg]);
  let at = 0;
  for (const m of line.matchAll(MARK)) {
    if (m.index > at) text(line.slice(at, m.index));
    runs.push(itemRun(m[1]));
    at = m.index + m[0].length;
  }
  if (at < line.length) text(line.slice(at));
  return runs.length ? runs : [[" ", fg]];
}
const FLICKER_MS = motionDuration({ w: 1, h: 1, pattern: "flicker" });

// The text size (Settings, Font size): one of FONT_SCALES, kept in localStorage. It scales the
// consoles' cells here and the page's HTML text through --font-scale (index.html: zoom on menus,
// dialogs and labels). The default is one step above the old 1.
export const FONT_SCALES = [1, 1.25, 1.5, 1.75];
const FONT_KEY = "exo.fontScale";
let scale = (() => { const s = parseFloat(localStorage.getItem(FONT_KEY) ?? ""); return FONT_SCALES.includes(s) ? s : FONT_SCALES[1]; })();
document.documentElement.style.setProperty("--font-scale", String(scale));
export function getFontScale() { return scale; }
export function setFontScale(s) {
  scale = s; localStorage.setItem(FONT_KEY, String(s)); document.documentElement.style.setProperty("--font-scale", String(s));
  for (const r of regions) r.redraw();
  dispatchEvent(new Event("resize"));
}

// Issue 176: at a fractional devicePixelRatio (120% display scaling is 1.25) the library sizes the canvas by
// scale * dpr device pixels and the cells land between device pixels, so strokes come out uneven. Draw at the
// next whole ratio instead (2 for 1.25) and show the canvas at the same CSS size, so the browser only ever
// scales a crisp 2x raster. At a whole ratio nothing changes.
const backingRatio = () => { const dpr = globalThis.devicePixelRatio || 1; return Number.isInteger(dpr) ? dpr : Math.ceil(dpr); };

let ready = false;
const regions = new Set();
Promise.all([document.fonts.load(`14px ${FACE}`), document.fonts.load(`${SYMBOL_WEIGHT} 14px ${FALLBACK}`)]).then(() => { ready = true; for (const r of regions) r.redraw(); });
addEventListener("resize", () => { for (const r of regions) r.redraw(); });


/** A line: a string (item marks allowed), or runs [[text, role], ...] with roles from the Landroid theme. */
const runsOf = (line, fg) => (typeof line !== "string" ? line : line.includes("\u0001") ? markedRuns(line, fg) : [[line, fg]]);

// Hides the grid's tile cells from the system's pass and returns the tiles to paint: one per symbol.
function takeTiles(g) {
  const tiles = [];
  g.cells.forEach((c, i) => {
    if (typeof c.fg !== "string" || !c.fg.startsWith(TILE)) return;
    if (c.ch !== " ") tiles.push({ i, ch: c.ch, colour: c.fg.slice(TILE.length) });
    c.fg = "transparent";
  });
  return tiles;
}
const glyphPaths = new Map();
const glyphPath = (ch) => {
  if (!glyphPaths.has(ch)) glyphPaths.set(ch, GLYPHS[ch] ? new Path2D(GLYPHS[ch]) : null);
  return glyphPaths.get(ch);
};
// A square of two cells' width, centred on the row, with the symbol's 24 px outline scaled to fill it:
// the outline's own padding (a 20 px live area) is the tile's margin.
function paintTiles(canvas, g, tiles) {
  if (!tiles.length) return;
  const ctx = canvas.getContext("2d"), cw = canvas.width / g.cols, ch = canvas.height / g.rows;
  const side = Math.round(Math.min(2 * cw, ch)), r = cw / 7;
  for (const t of tiles) {
    const x = Math.round((t.i % g.cols) * cw), y = Math.round(Math.floor(t.i / g.cols) * ch + (ch - side) / 2);
    ctx.fillStyle = t.colour;
    ctx.beginPath(); ctx.roundRect(x, y, side, side, r); ctx.fill();
    const path = glyphPath(t.ch);
    if (!path) continue;
    ctx.save();
    ctx.translate(x, y); ctx.scale(side / GLYPH_BOX, side / GLYPH_BOX);
    ctx.fillStyle = THEME.ink; ctx.fill(path);
    ctx.restore();
  }
}
const plain = (line) => runsOf(line, "").map(([t]) => t).join("");
const width = (line) => [...plain(line)].length;

/**
 * A text region inside `host`.
 * o.cols(): the most columns a line may take (longer lines end in an ellipsis, or wrap with `wrap`).
 * o.align: "left" | "right"; o.fg: the default role; o.wrap: wrap instead of clip;
 * o.frame: a panel around the text (the tip), lines centred, or left with o.left (the How to play sheet).
 */
export function textRegion(host, o) {
  const sr = document.createElement("span");
  sr.className = "sr";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  host.replaceChildren(sr, canvas);
  // pending: a flicker asked for before the font loaded (null: every line); undefined: none.
  let lines = [], key = "", motions = [], stop = () => {}, last = null, pending;
  const fg = o.fg ?? "accent";

  // Lines to rows: each line clipped to the columns, or wrapped; `of` maps a row to its line.
  function layout(cols) {
    const rows = [];
    lines.forEach((l, i) => {
      if (o.wrap && typeof l === "string") for (const w of wrap(l, cols)) rows.push({ line: w, of: i });
      else rows.push({ line: l, of: i });
    });
    return rows;
  }

  function draw(now) {
    if (!ready) return null;
    const cols = Math.max(4, o.cols() - (o.frame ? 4 : 0));
    const rows = layout(cols);
    if (!rows.length) { canvas.width = canvas.height = 0; canvas.style.width = canvas.style.height = "0px"; return null; }
    const textW = Math.min(cols, Math.max(...rows.map((r) => width(r.line))));
    const pad = o.frame ? 2 : 0, top = o.frame ? 1 : 0;
    const g = new Grid(textW + pad * 2, rows.length + top * 2);
    if (o.frame) panel(g, 0, 0, g.cols, g.rows, { tone: fg });
    rows.forEach((r, y) => {
      const n = Math.min(width(r.line), textW);
      const x = o.frame ? pad + (o.left ? 0 : (textW - n) >> 1) : o.align === "right" ? g.cols - 1 : 0;
      g.line(x, y + top, runsOf(r.line, fg), { width: textW, align: o.frame ? "left" : o.align, fg, halo: !o.frame });
    });
    // Tiles sit out a running flicker on their rows: the system hides cells, not the painted squares.
    const flickering = new Set();
    for (const m of motions) {
      const ys = rows.map((r, y) => (m.lines === null || m.lines.includes(r.of) ? y : -1)).filter((y) => y >= 0);
      if (ys.length) g.flicker(0, ys[0] + top, g.cols, ys.at(-1) - ys[0] + 1, { start: m.start });
      if (now < m.start + FLICKER_MS && !prefersReducedMotion()) for (const y of ys) flickering.add(y + top);
    }
    if (o.frame && motions.some((m) => m.lines === null)) g.flicker(0, 0, g.cols, g.rows, { start: motions[0].start });
    const tiles = takeTiles(g).filter((t) => !flickering.has(Math.floor(t.i / g.cols)));
    const R = backingRatio(), dpr = globalThis.devicePixelRatio || 1;
    render(canvas, g, { face: FACE, scale: (scale * R) / dpr, theme: THEME, now, fallback: FALLBACK });
    if (R !== dpr) { canvas.style.width = `${canvas.width / R}px`; canvas.style.height = `${canvas.height / R}px`; }
    paintTiles(canvas, g, tiles);
    last = g;
    return g;
  }

  const animating = (now) => motions.some((m) => now < m.start + FLICKER_MS);

  /** Starts a flicker of every line (null) or of the lines at these indexes. */
  function flicker(which = null) {
    if (prefersReducedMotion()) { draw(performance.now()); return; }
    if (!ready) { pending = which; return; }
    const now = performance.now();
    motions = motions.filter((m) => now < m.start + FLICKER_MS);
    motions.push({ start: now, lines: which });
    stop();
    stop = play((t) => {
      const g = draw(t);
      if (!animating(t)) motions = [];
      return g;
    });
  }

  const r = {
    host,
    /** Sets the lines; draws only when they or the column budget changed. */
    set(next, { flicker: which } = {}) {
      const k = JSON.stringify(next);
      // The text for screen readers is written with the lines, not every frame: a write dirties the page's layout.
      if (k !== key) { key = k; lines = next; sr.textContent = next.map(plain).join("\n"); if (!animating(performance.now())) draw(performance.now()); }
      if (which !== undefined && which !== false) flicker(which === true ? null : which);
    },
    flicker,
    text: () => sr.textContent,
    redraw() {
      if (pending === undefined) { draw(performance.now()); return; }
      const p = pending;
      pending = undefined;
      flicker(p);
    },
    get grid() { return last; },
  };
  regions.add(r);
  return r;
}

/** Columns that fit `px` CSS pixels. */
export function colsFor(px) { return Math.max(0, Math.floor(px / cellSize(FACE, scale, backingRatio()).w)); }
/** Rows that fit `px` CSS pixels. */
export function rowsFor(px) { return Math.max(0, Math.floor(px / cellSize(FACE, scale, backingRatio()).h)); }
