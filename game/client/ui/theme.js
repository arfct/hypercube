// The system-ascii settings every surface shares (plan 68): the face, the theme and the size steps.
// Pure, so the layouts and scripts/ui-path.mjs can import it outside a browser.
import { themes } from "@arfct/system-ascii";

// jgs-extended (plan 71, workstream E): jgs-vector with the phonemic script's letters added, the same cell and
// metrics and every jgs-vector glyph unchanged, so a heard name stays on the grid and nothing else moves.
export const FACE = "jgs-extended";
export const THEME = themes.landroid;
/** The face's cell in font px (spec/faces.json; jgs-vector's and jgs-extended's are the same). */
export const CELL = [7, 15];
/** Plan 37's item symbols are not in jgs; the renderer draws a missing glyph in this family. */
export const FALLBACK = { family: "Noto Sans Symbols", weight: 600 };
export const ICON_FONT = "Material Symbols Sharp";

// The text size (Settings, Size). Scale 1.25 is labelled 100% and the other steps relative to it
// (plan 68, Settled 4); the scales, their storage (exo.fontScale) and the default are unchanged.
export const FONT_SCALES = [1, 1.25, 1.5, 1.75];
export const FONT_LABELS = ["80%", "100%", "120%", "140%"];
export const DEFAULT_SCALE = 1.25;
/** The label Settings shows for a scale. */
export const scaleLabel = (s) => FONT_LABELS[FONT_SCALES.indexOf(s)] ?? `${Math.round((s / DEFAULT_SCALE) * 100)}%`;
/** The cell in CSS px at a scale. */
export const cellAt = (s) => ({ w: CELL[0] * s, h: CELL[1] * s });

/**
 * Gives a frame's whole title bar (row `y`, columns `x + 1` to `x + w - 2`) the window's fill, so
 * the bar is title, status and close on one band and nothing behind the window (a rover on the
 * map, a label) shows above the stroke between them. Cells that already have a background (the
 * close's hover) keep it.
 */
export function fillBar(g, x, y, w) {
  for (let i = x + 1; i <= x + w - 2; i++) {
    const c = g.at(i, y);
    if (c && !c.bg) c.bg = "panel";
  }
}
