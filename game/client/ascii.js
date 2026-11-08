// The game's text regions drawn through system-ascii (plan 24): the top-corner consoles, the away
// log, the toast and the tips, as cells of the vector jgs face in the Landroid theme. Each region keeps its text in
// a visually hidden span for screen readers (and for scripts reading textContent) and draws a
// canvas from the same lines. A region flickers with the system's motion (the old .console.loaded
// keyframes, spec/motion.json `flicker`); under reduced motion it draws at rest.
import { Grid, cellSize, motionDuration, panel, play, prefersReducedMotion, render, themes, wrap } from "@arfct/system-ascii";

export const FACE = "jgs-vector";
export const SCALE = 1;
const THEME = themes.landroid;
// The item symbols of plan 37 are not in jgs; the renderer draws them as text in this family.
const FALLBACK = '"Noto Sans Symbols"';
const FLICKER_MS = motionDuration({ w: 1, h: 1, pattern: "flicker" });

// Font scale from CSS variable --font-scale (persisted in localStorage).
const getFontScale = () => {
  const stored = localStorage.getItem("exo.fontScale");
  return stored ? parseFloat(stored) : 1.2; // Default one step larger than 1.0
};
const setFontScale = (s) => { localStorage.setItem("exo.fontScale", String(s)); };

let ready = false;
const regions = new Set();
// Apply font scale from CSS variable --font-scale.
const applyFontScale = () => {
  const s = getComputedStyle(document.documentElement).getPropertyValue("--font-scale").trim() || "1";
  const scale = parseFloat(s) || 1;
  document.documentElement.style.fontSize = `${16 * scale}px`;
};
applyFontScale();
window.addEventListener("resize", applyFontScale);
document.fonts.load(`14px ${FACE}`).then(() => { ready = true; for (const r of regions) r.redraw(); });
addEventListener("resize", () => { for (const r of regions) r.redraw(); });

// Export font scale functions for Settings.
export { getFontScale, setFontScale };

/** A line: a string, or runs [[text, role], ...] with roles from the Landroid theme. */
const runsOf = (line, fg) => (typeof line === "string" ? [[line, fg]] : line);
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
    for (const m of motions) {
      const ys = rows.map((r, y) => (m.lines === null || m.lines.includes(r.of) ? y : -1)).filter((y) => y >= 0);
      if (ys.length) g.flicker(0, ys[0] + top, g.cols, ys.at(-1) - ys[0] + 1, { start: m.start });
    }
    if (o.frame && motions.some((m) => m.lines === null)) g.flicker(0, 0, g.cols, g.rows, { start: motions[0].start });
    render(canvas, g, { face: FACE, scale: SCALE, theme: THEME, now, fallback: FALLBACK });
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
      sr.textContent = next.map(plain).join("\n");
      if (k !== key) { key = k; lines = next; if (!animating(performance.now())) draw(performance.now()); }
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
export function colsFor(px) { return Math.max(0, Math.floor(px / cellSize(FACE, SCALE).w)); }
/** Rows that fit `px` CSS pixels. */
export function rowsFor(px) { return Math.max(0, Math.floor(px / cellSize(FACE, SCALE).h)); }
