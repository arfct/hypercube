// A text region's layout (plan 68): lines to a grid, clipped or wrapped, left, right or centred in a
// frame. Pure; client/ascii.js renders it and scripts/ui-path.mjs snapshots it.
import { Grid, panel, wrap } from "@arfct/system-ascii";
import { itemOf } from "../sim/index.js";
import { THEME, fillBar } from "./theme.js";

// Plan 37: an item's symbol is a square tile in its family's colour with the symbol's outline
// (glyphs.js) in the world colour. The tile is two cells wide and a third cell keeps it off the next letter, so a run
// carries the symbol and two spaces under the role TILE + colour; the region clears those cells and lays the tile over them.
import { upper as raise, cols } from "../names.js";
export const TILE = "tile:";
/** An item's symbol as a run, `lead` before it: [lead + symbol + "  ", TILE + colour], three columns. */
export function itemRun(name, lead = "") {
  const i = itemOf(name);
  return [`${lead}${i?.symbol ?? "?"}  `, TILE + (i?.colour ?? THEME.ghostText)];
}
/** An item's symbol inside a plain string line; textRegion and markedRuns turn it into its run. */
export const itemMark = (name) => `\u0001${name}\u0002`;
const MARK = /\u0001(.*?)\u0002/gu;
/** A string line with item marks as runs: text in `fg` (upper-cased with `upper`), each mark as its tile run. */
export function markedRuns(line, fg = "accent", upper = false) {
  const runs = [];
  const text = (s) => runs.push([upper ? raise(s) : s, fg]);
  let at = 0;
  for (const m of line.matchAll(MARK)) {
    if (m.index > at) text(line.slice(at, m.index));
    runs.push(itemRun(m[1]));
    at = m.index + m[0].length;
  }
  if (at < line.length) text(line.slice(at));
  return runs.length ? runs : [[" ", fg]];
}
/** A line: a string (item marks allowed), or runs [[text, role], ...] with roles from the Landroid theme. */
export const runsOf = (line, fg) => (typeof line !== "string" ? line : line.includes("\u0001") ? markedRuns(line, fg) : [[line, fg]]);
/** A line's text without roles. */
export const plain = (line) =>
  runsOf(line, "")
    .map(([t]) => t)
    .join("");
export const width = (line) => cols(plain(line));

/** Clears a grid's tile cells (they become spaces) and returns the tiles to lay over them: one per symbol. */
export function tilesOf(g) {
  const tiles = [];
  g.cells.forEach((c, i) => {
    if (typeof c.fg !== "string" || !c.fg.startsWith(TILE)) return;
    if (c.ch !== " ") tiles.push({ x: i % g.cols, y: Math.floor(i / g.cols), ch: c.ch, colour: c.fg.slice(TILE.length) });
    c.ch = " ";
    c.fg = "accent";
  });
  return tiles;
}

/**
 * Lines laid out in at most `cols` columns: `{ g, rows, top }`, or null for no lines. `rows[y].of`
 * is the line a grid row came from; `top` is the first text row (1 in a frame).
 * o.align: "left" | "right"; o.fg: the default role; o.wrap: wrap instead of clip;
 * o.frame: a panel around the text (the tip), lines centred, or left with o.left.
 */
export function regionGrid(lines, o, budget) {
  const fg = o.fg ?? "accent";
  const cols = Math.max(4, budget - (o.frame ? 4 : 0));
  const rows = [];
  lines.forEach((l, i) => {
    if (o.wrap && typeof l === "string") for (const w of wrap(l, cols)) rows.push({ line: w, of: i });
    else rows.push({ line: l, of: i });
  });
  if (!rows.length) return null;
  const textW = Math.min(cols, Math.max(...rows.map((r) => width(r.line))));
  const pad = o.frame ? 2 : 0;
  const top = o.frame ? 1 : 0;
  const g = new Grid(textW + pad * 2, rows.length + top * 2);
  // o.title and o.close: the title and the close button on the frame's title bar (the How to play sheet; client/ui/close.js).
  if (o.frame) {
    panel(g, 0, 0, g.cols, g.rows, { tone: fg, title: o.title, titleStyle: "chip", titleSpaces: !!o.title, close: o.close });
    if (o.title || o.close) fillBar(g, 0, 0, g.cols);
  }
  rows.forEach((r, y) => {
    const n = Math.min(width(r.line), textW);
    const x = o.frame ? pad + (o.left ? 0 : (textW - n) >> 1) : o.align === "right" ? g.cols - 1 : 0;
    g.line(x, y + top, runsOf(r.line, fg), { width: textW, align: o.frame ? "left" : o.align, fg, halo: !o.frame });
  });
  return { g, rows, top };
}
