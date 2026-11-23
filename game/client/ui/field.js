// Text entry in system-ascii (plan 68, EX-5): the app's own <input> keeps its id, form, autofill,
// caret and handlers, set in the jgs-extended face at the cell size, and a paint layer behind it
// draws system-ascii's `field` frame around it in whole cells (the line in `focus` while focused).
// The layer is placed over the input's box (position: fixed, from its client rect) and follows it.
import { Grid, field } from "@arfct/system-ascii";
import { cell, onRedraw, paintLayer } from "./paint.js";

const fields = new Set();
let timer = 0;
const tick = () => {
  for (const f of fields) f();
};

/** Dresses `input` as a framed field. */
export function dressField(input) {
  if (input.dataset.saField) return;
  input.dataset.saField = "1";
  input.classList.add("sa-field");
  const layer = paintLayer("span");
  layer.host.classList.add("sa-field-bg");
  let last = "";
  const draw = () => {
    const shown = input.isConnected && input.getClientRects().length > 0;
    if (!shown) {
      if (layer.host.isConnected) layer.host.remove();
      last = "";
      return;
    }
    if (layer.host.nextSibling !== input) input.before(layer.host);
    // The input paints over the layer: both positioned, the input later in the document.
    if (getComputedStyle(input).position === "static") input.style.position = "relative";
    const c = cell();
    const r = input.getBoundingClientRect();
    const cols = Math.max(6, Math.floor(r.width / c.w + 0.01));
    const focus = document.activeElement === input;
    const z = getComputedStyle(input).zIndex;
    const key = JSON.stringify([r.left, r.top, r.width, r.height, cols, focus, c.w, z]);
    if (key === last && layer.box) return;
    last = key;
    const g = new Grid(cols, 3);
    field(g, 0, 0, cols, { id: "f", style: "frame", state: focus ? "focus" : "rest" });
    g.slots = [];
    const d = layer.draw(g);
    if (!d) return;
    // The frame's middle row lines up with the input's text row (the input is three rows tall).
    Object.assign(layer.host.style, { position: "fixed", left: `${r.left}px`, top: `${r.top + (r.height - d.height) / 2}px`, zIndex: z === "auto" ? "" : z });
  };
  fields.add(draw);
  input.addEventListener("focus", draw);
  input.addEventListener("blur", draw);
  new ResizeObserver(draw).observe(input);
  onRedraw(draw);
  if (!timer) timer = setInterval(tick, 250);
  draw();
}
