// An icon-only button in system-ascii (plan 68, Settled 8): the app's own <button> keeps its id,
// classes, label and handlers, and a paint layer inside it draws `iconButton`, the icon alone in a
// frame of whole cells nearest the button's size, centred in the button. The button keeps its CSS
// size, so its hit area stays at least 44 px. The drawing follows the button's state: on (.on,
// aria-pressed, aria-expanded), greyed (.grey, disabled, aria-disabled), hover and focus.
import { Grid, faces, iconBox, iconButton, icons } from "@arfct/system-ascii";
import { FACE, getFontScale, onRedraw, paintLayer } from "./paint.js";

/** Dresses `btn` as an icon button of `size` ("ib", "close", "step", "bar", "fit", "bare" or { box, icon }).
 *  "bare" is "fit" without the frame: the icon alone, for the bar, where the gradient behind it sets it off. */
export function dressIconButton(btn, size = "ib") {
  if (btn.dataset.saIb) return;
  btn.dataset.saIb = typeof size === "string" ? size : "custom";
  btn.classList.add("sa-ib");
  const layer = paintLayer("span");
  btn.append(layer.host);
  let hover = false;
  let queued = false;
  const draw = () => {
    queued = false;
    const icon = (btn.querySelector(".ms")?.textContent ?? "").trim();
    if (!icon) return;
    // "fit": system-ascii's lg (the toolbar button) at the button's own side (the bar's --b): the
    // frame inside the side by half a cell, so a scrolling bar does not clip it, the icon 0.72 of it.
    const side = Math.min(btn.clientWidth, btn.clientHeight) || 44;
    const lg = icons.sizes.lg;
    const spec = size === "fit" || size === "bare" ? { ...lg, box: side, icon: (side * lg.icon) / lg.box, ...(size === "bare" ? { boxed: false } : {}) } : typeof size === "string" ? icons.sizes[size] : size;
    const b = iconBox(spec, FACE, getFontScale(), faces);
    const g = new Grid(b.cols, b.rows);
    const on = btn.classList.contains("on") || btn.getAttribute("aria-pressed") === "true";
    const disabled = btn.disabled || btn.classList.contains("grey") || btn.getAttribute("aria-disabled") === "true";
    const focus = btn.matches(":focus-visible") || btn.classList.contains("padfocus");
    // A selected tab is on and filled with hover, as system-ascii's sized tabs draw it.
    const tab = btn.getAttribute("role") === "tab" && btn.getAttribute("aria-selected") === "true";
    iconButton(g, 0, 0, { id: btn.id || "b", icon, label: btn.getAttribute("aria-label") ?? "", size: spec, face: FACE, scale: getFontScale(), on: on || tab, disabled, state: focus ? "focus" : hover || tab ? "hover" : "rest" });
    const d = layer.draw(g);
    if (!d) return;
    // Centred in the button on whole device pixels.
    const dpr = devicePixelRatio || 1;
    const at = (outer, inner) => `${Math.round(((outer - inner) / 2) * dpr) / dpr}px`;
    layer.host.style.left = at(btn.clientWidth, d.width);
    layer.host.style.top = at(btn.clientHeight, d.height);
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };
  // Every size: a button dressed inside a closed window has no size yet, and is centred again when it gets one.
  new ResizeObserver(queue).observe(btn);
  new MutationObserver(queue).observe(btn, { attributes: true, attributeFilter: ["class", "disabled", "aria-pressed", "aria-disabled", "aria-selected"], childList: true, subtree: true, characterData: true });
  btn.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return;
    hover = true;
    queue();
  });
  btn.addEventListener("pointerleave", () => {
    hover = false;
    queue();
  });
  btn.addEventListener("focus", queue);
  btn.addEventListener("blur", queue);
  onRedraw(queue);
  queue();
}
