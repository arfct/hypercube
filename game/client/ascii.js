// The game's text regions drawn through system-ascii (plans 24 and 68): the top-corner consoles, the
// away log, the toast, the tip, the crew lines, the checklist, How to play, and the inventory and
// trade text, as cells of the vector jgs face in the Landroid theme through the HTML renderer,
// renderDOM (client/ui/paint.js). Each region keeps its text in a visually hidden .sr span for
// screen readers and scripts reading textContent, and paints the same lines in a shadow root. A
// region flickers with the system's motion, row by row (plan 68, Settled 9); under reduced motion
// it draws at rest. The layout is client/ui/region.js.
import { Grid, motionDuration, play, prefersReducedMotion } from "@arfct/system-ascii";
import { GLYPHS, GLYPH_BOX } from "./glyphs.js";
import { FACE, FONT_SCALES, THEME, cell, fontLabel, fontsLoaded, getFontScale, onRedraw, paintLayer, setFontScale } from "./ui/paint.js";
import { itemMark, itemRun, markedRuns, plain, regionGrid, tilesOf } from "./ui/region.js";

export { FACE, FONT_SCALES, fontLabel, getFontScale, itemMark, itemRun, markedRuns, setFontScale, tilesOf };

// The flicker cascades line by line (plan 68, Settled 9): each row starts the 900 ms pattern this
// long after the row above. (system-ascii's rowDelay, written here until the pin carries it.)
export const ROW_DELAY = 60;
const FLICKER_MS = motionDuration({ w: 1, h: 1, pattern: "flicker" });

const SVG = "http://www.w3.org/2000/svg";
/**
 * Lays item tiles over a paint layer: a square two cells wide (at most a cell high), centred on its
 * row, in the item's colour, with the symbol's 24 px outline in the world colour scaled to fill it
 * (the outline's own padding is the tile's margin). Corners round by one font pixel.
 */
export function layTiles(layer, tiles) {
  const box = layer.box;
  if (!box || !tiles.length) {
    layer.tiles.replaceChildren();
    return;
  }
  const { cellW: cw, cellH: ch } = box;
  const side = Math.min(2 * cw, ch);
  const out = tiles.map((t) => {
    const d = document.createElement("span");
    d.className = "tile";
    Object.assign(d.style, { left: `${t.x * cw}px`, top: `${t.y * ch + (ch - side) / 2}px`, width: `${side}px`, height: `${side}px`, background: t.colour, borderRadius: `${cw / 7}px` });
    const path = GLYPHS[t.ch];
    if (path) {
      const svg = document.createElementNS(SVG, "svg");
      svg.setAttribute("viewBox", `0 0 ${GLYPH_BOX} ${GLYPH_BOX}`);
      const p = document.createElementNS(SVG, "path");
      p.setAttribute("d", path);
      p.setAttribute("fill", THEME.ink);
      svg.append(p);
      d.append(svg);
    }
    return d;
  });
  layer.tiles.replaceChildren(...out);
}

/**
 * A text region inside `host`.
 * o.cols(): the most columns a line may take (longer lines end in an ellipsis, or wrap with `wrap`).
 * o.align: "left" | "right"; o.fg: the default role; o.wrap: wrap instead of clip;
 * o.frame: a panel around the text (the tip), lines centred, or left with o.left (the How to play sheet).
 */
export function textRegion(host, o) {
  const sr = document.createElement("span");
  sr.className = "sr";
  // The drawn box: a positioned wrapper sized to the grid, holding the paint layer and an empty
  // canvas of the same size, so scripts that measure a region by its canvas read the drawn box.
  const box = document.createElement("span");
  box.className = "ui-box";
  const size = document.createElement("canvas");
  size.width = size.height = 0;
  size.setAttribute("aria-hidden", "true");
  const layer = paintLayer();
  box.append(size, layer.host);
  host.replaceChildren(sr, box);
  // pending: a flicker asked for before the font loaded (null: every line); undefined: none.
  let lines = [];
  let key = "";
  let motions = [];
  let stop = () => {};
  let last = null;
  let pending;

  const sizeTo = (w, h) => {
    box.style.width = size.style.width = `${w}px`;
    box.style.height = size.style.height = `${h}px`;
  };

  function draw(now) {
    if (!fontsLoaded()) return null;
    const laid = regionGrid(lines, o, o.cols());
    if (!laid) {
      layer.clear();
      sizeTo(0, 0);
      last = null;
      return null;
    }
    const { g, rows, top } = laid;
    // Each flickering row starts ROW_DELAY after the one above it; a whole-region flicker of a
    // framed region takes the frame's rows too. Tiles sit out their row's flicker.
    const busy = new Set();
    for (const m of motions) {
      let ys = rows.map((r, y) => (m.lines === null || m.lines.includes(r.of) ? y + top : -1)).filter((y) => y >= 0);
      if (o.frame && m.lines === null) ys = [...Array(g.rows).keys()];
      ys.forEach((y, i) => {
        const start = m.start + i * ROW_DELAY;
        g.motion(0, y, g.cols, 1, { start });
        if (now < start + FLICKER_MS && !prefersReducedMotion()) busy.add(y);
      });
    }
    const tiles = tilesOf(g).filter((t) => !busy.has(t.y));
    const b = layer.draw(g, { now });
    if (!b) return null;
    sizeTo(b.width, b.height);
    layTiles(layer, tiles);
    last = g;
    return g;
  }

  // A flicker runs the pattern plus one row delay per row, frame rows included.
  const span = () => FLICKER_MS + ROW_DELAY * (Math.max(1, last?.rows ?? lines.length + 2) - 1);
  const animating = (now) => motions.some((m) => now < m.start + span());

  /** Starts a flicker of every line (null) or of the lines at these indexes. */
  function flicker(which = null) {
    if (prefersReducedMotion()) {
      draw(performance.now());
      return;
    }
    if (!fontsLoaded()) {
      pending = which;
      return;
    }
    const now = performance.now();
    motions = motions.filter((m) => now < m.start + span());
    motions.push({ start: now, lines: which });
    stop();
    stop = play((t) => {
      const g = draw(t);
      if (!animating(t)) motions = [];
      return g ?? new Grid(1, 1);
    });
  }

  const r = {
    host,
    /** Sets the lines; draws only when they or the column budget changed. */
    set(next, { flicker: which } = {}) {
      const k = JSON.stringify(next);
      // The text for screen readers is written with the lines, not every frame: a write dirties the page's layout.
      if (k !== key) {
        key = k;
        lines = next;
        sr.textContent = next.map(plain).join("\n");
        if (!animating(performance.now())) draw(performance.now());
      }
      if (which !== undefined && which !== false) flicker(which === true ? null : which);
    },
    flicker,
    text: () => sr.textContent,
    redraw() {
      if (pending === undefined) {
        draw(performance.now());
        return;
      }
      const p = pending;
      pending = undefined;
      flicker(p);
    },
    get grid() {
      return last;
    },
  };
  onRedraw(() => r.redraw());
  return r;
}

/** Columns that fit `px` CSS pixels. */
export function colsFor(px) {
  return Math.max(0, Math.floor(px / cell().w));
}
/** Rows that fit `px` CSS pixels. */
export function rowsFor(px) {
  return Math.max(0, Math.floor(px / cell().h));
}
