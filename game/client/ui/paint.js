// The one place the client draws cells (plan 68): system-ascii's HTML renderer, renderDOM, in the
// jgs-extended face and the Landroid theme, at the player's text size. A paint layer is an element
// whose shadow root holds one renderDOM stage; the shadow keeps the painted glyphs out of the
// page's textContent, so scripts and screen readers read the app's own elements and mirrors,
// never the cells. Every surface (text regions, windows, rows, the bar) paints through here.
import { faces, ready as fontsReady, renderDOM } from "@arfct/system-ascii";
import DOM_CSS from "@arfct/system-ascii/dom.css";
import { DEFAULT_SCALE, FACE, FALLBACK, FONT_LABELS, FONT_SCALES, ICON_FONT, THEME, cellAt, scaleLabel } from "./theme.js";

const FONT_KEY = "exo.fontScale";
export { FACE, FONT_SCALES, FONT_LABELS, THEME };
let scale = (() => {
  const s = Number.parseFloat(globalThis.localStorage?.getItem(FONT_KEY) ?? "");
  return FONT_SCALES.includes(s) ? s : DEFAULT_SCALE;
})();
export const getFontScale = () => scale;
export const fontLabel = (s = scale) => scaleLabel(s);
/** The cell in CSS px at the current size. */
export const cell = () => cellAt(scale);

const listeners = new Set();
/** Calls `fn` when the fonts load, the size changes or the window resizes. Returns a remover. */
export function onRedraw(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const redrawAll = () => {
  for (const fn of listeners) fn();
};
export function setFontScale(s) {
  scale = s;
  localStorage.setItem(FONT_KEY, String(s));
  cssScale();
  redrawAll();
  dispatchEvent(new Event("resize"));
}
// The size in CSS: --cell-w and --cell-h for the surfaces laid out in cells, --cell-font for the face
// at the cell size, --font-px for one font pixel (focus rings, the touch stick).
function cssScale() {
  const s = document.documentElement.style;
  s.setProperty("--cell-w", `${cell().w}px`);
  s.setProperty("--cell-h", `${cell().h}px`);
  // The face at the cell size, for the app's own inputs over field slots (renderDOM's --sa-font).
  s.setProperty("--cell-font", `${faces[FACE].size * scale}px`);
  s.setProperty("--font-px", `${scale}px`);
}
cssScale();

let loaded = false;
export const fontsLoaded = () => loaded;
fontsReady(FACE, { fallback: FALLBACK, iconFont: ICON_FONT }).then(() => {
  loaded = true;
  redrawAll();
});
addEventListener("resize", redrawAll);

let sheet = null;
const domSheet = () => {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    // The client's additions: icon blocks take their weight per size (icons.js), item tiles.
    sheet.replaceSync(`${DOM_CSS}
:host { display:block; position:relative; text-transform:none; letter-spacing:normal; font-variant-ligatures:normal; }
.tiles { position:absolute; left:0; top:0; pointer-events:none; }
.tile { position:absolute; display:block; }
.tile svg { position:absolute; inset:0; width:100%; height:100%; }`);
  }
  return sheet;
};

/**
 * A paint layer: `<div class="ui-paint" aria-hidden="true">` with a shadow root holding a
 * renderDOM root. `draw(grid, o)` renders the grid and sizes the layer to it; it returns
 * renderDOM's box ({ cellW, cellH, width, height }) or null before the fonts load.
 */
export function paintLayer(tag = "div") {
  const host = document.createElement(tag);
  host.className = "ui-paint";
  host.setAttribute("aria-hidden", "true");
  const shadow = host.attachShadow({ mode: "open" });
  shadow.adoptedStyleSheets = [domSheet()];
  const root = document.createElement("div");
  const tiles = document.createElement("div");
  tiles.className = "tiles";
  shadow.append(root, tiles);
  let last = null;
  return {
    host,
    root,
    shadow,
    tiles,
    get box() {
      return last;
    },
    draw(g, o = {}) {
      if (!loaded) return null;
      // Every control is the app's own element over the painted cells, so the grid carries no targets.
      if (g.targets.length) g.targets = [];
      root.style.display = "";
      last = renderDOM(root, g, { face: FACE, scale, theme: THEME, fallback: FALLBACK, iconFont: ICON_FONT, minTarget: 0, ...o });
      host.style.width = `${last.width}px`;
      host.style.height = `${last.height}px`;
      return last;
    },
    clear() {
      // Hidden, not emptied: renderDOM keeps the stage it built in this root and draws into it again, so a root
      // emptied here would show nothing from then on (the log's and the feed's lines after the first had gone).
      root.style.display = "none";
      tiles.replaceChildren();
      host.style.width = host.style.height = "0px";
      last = null;
    },
  };
}
