// The window host (plan 68, EX-2): draws a container of the app's own controls in system-ascii and
// lays those controls over the drawn targets. The container keeps its children, ids, classes,
// roles, data-* and handlers (the builders in main.js, coop.js, jobs.js, recipes.js and drones.js
// are unchanged); the host reads them as items, lays the items out with a pure layout (menus.js),
// paints the grid behind them through paint.js, and positions each control over its target's box.
// Controls are transparent (their text is still theirs for screen readers and scripts); text that
// is not a control is visually hidden. The host redraws when the container's children, their
// classes, hidden or aria state change, on hover and focus, and on a size change.
import { domBox, targetBoxes } from "@arfct/system-ascii";
import { FACE, cell, getFontScale, onRedraw, paintLayer } from "./paint.js";

const txt = (e) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();
const shown = (e) => !e.hidden && e.style.display !== "none";

/** A row's parts: label (.t's own text or .n), icon (.ms), key (kbd), value (.v), line2 (.why, .in). */
function rowItem(b, id) {
  const t = b.querySelector(".t");
  let label = "";
  if (t) {
    const n = t.querySelector(".n");
    label = n ? txt(n) : [...t.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join("").trim();
  } else label = txt(b);
  const second = b.querySelector(".why, .in");
  const input = b.querySelector("input");
  return {
    kind: "row",
    id,
    label: label || b.getAttribute("aria-label") || "",
    icon: txt(b.querySelector(".ms")) || undefined,
    key: txt(b.querySelector("kbd")) || undefined,
    value: input ? undefined : txt(b.querySelector(".v")) || undefined,
    input: input ? Math.max(12, input.maxLength > 0 ? Math.min(input.maxLength, 20) : 12) : undefined,
    on: b.classList.contains("on") || b.classList.contains("set"),
    grey: b.classList.contains("grey"),
    line2: second ? txt(second) : undefined,
    sub: b.classList.contains("sub"),
  };
}

/** The container's items, in order, and the element behind each target id. */
export function readItems(root) {
  const items = [];
  const ctl = new Map();
  const hide = [];
  let n = 0;
  const walk = (parent) => {
    for (const e of parent.children) {
      if (e.classList.contains("ui-paint") || !shown(e)) continue;
      const c = e.classList;
      if (e.tagName === "BUTTON" || c.contains("row")) {
        const id = `r${n++}`;
        items.push(rowItem(e, id));
        ctl.set(id, e);
      } else if (c.contains("kv")) {
        items.push({ kind: "kv", label: txt(e.querySelector(".t")), value: txt(e.querySelector(".v")), head: c.contains("hd") });
        hide.push(e);
      } else if (c.contains("sep")) {
        items.push({ kind: "sep" });
        hide.push(e);
      } else if (c.contains("empty")) {
        items.push({ kind: "note", text: txt(e) });
        hide.push(e);
      } else if (c.contains("h") || e.tagName === "H2" || e.tagName === "H3") {
        items.push({ kind: "heading", text: txt(e) });
        hide.push(e);
      } else if (c.contains("zrow")) {
        const chips = [];
        for (const b of e.querySelectorAll("button")) {
          if (!shown(b)) continue;
          const id = `r${n++}`;
          chips.push({ id, label: txt(b.querySelector(".t")) || b.getAttribute("aria-label") || "", icon: txt(b.querySelector(".ms")) || undefined, grey: b.classList.contains("grey") });
          ctl.set(id, b);
        }
        items.push({ kind: "sep" }, { kind: "chips", items: chips });
      } else if (e.children.length) walk(e);
      else if (txt(e)) {
        items.push({ kind: "note", text: txt(e) });
        hide.push(e);
      }
    }
  };
  walk(root);
  return { items, ctl, hide };
}

/**
 * Hosts `root` (a .menu) drawn by `layout(items, { minCols, maxCols, state })` => { g, slots }.
 * o.minPx: the least width in CSS px (today's min-width); o.marginPx: the space kept to the screen's edges.
 */
export function hostWindow(root, layout, o = {}) {
  const layer = paintLayer();
  layer.host.classList.add("sa-bg");
  root.classList.add("sa-win");
  const state = { hover: null, focus: null };
  let ids = new Map();
  let queued = false;
  let mo;

  function draw() {
    queued = false;
    if (root.hidden) return;
    if (layer.host.parentNode !== root) root.prepend(layer.host);
    const { items, ctl, hide } = readItems(root);
    ids = ctl;
    for (const e of hide) e.classList.add("sa-sr");
    const c = cell();
    const vw = innerWidth - (o.marginPx ?? 20);
    const maxCols = Math.max(8, Math.floor(vw / c.w));
    const minCols = Math.min(maxCols, Math.ceil((o.minPx ?? 240) / c.w));
    // Focus: the controller's lit control (.padfocus) or keyboard focus.
    state.focus = null;
    for (const [id, e] of ctl) if (e.classList.contains("padfocus") || (e === document.activeElement && e.matches(":focus-visible"))) state.focus = id;
    if (state.hover && !ctl.has(state.hover)) state.hover = null;
    const { g, slots } = layout(items, { minCols, maxCols, state });
    const dpr = devicePixelRatio || 1;
    const box = domBox(g, FACE, getFontScale(), dpr);
    const rects = targetBoxes(g, FACE, box, 0, dpr);
    const b = layer.draw(g);
    if (!b) return;
    root.style.width = `${b.width}px`;
    root.style.height = `${b.height}px`;
    for (const r of rects) {
      const e = ctl.get(r.id);
      if (!e) continue;
      e.classList.add("sa-ctl");
      e.dataset.saId = r.id;
      Object.assign(e.style, { left: `${r.x0 / dpr}px`, top: `${r.y0 / dpr}px`, width: `${(r.x1 - r.x0) / dpr}px`, height: `${(r.y1 - r.y0) / dpr}px` });
      const s = slots[r.id];
      const input = e.querySelector("input");
      if (s && input) {
        Object.assign(input.style, { left: `${s.x * b.cellW - r.x0 / dpr}px`, top: `${box.rows.glyph(s.y) / dpr - r.y0 / dpr}px`, width: `${s.w * b.cellW}px`, height: `${b.cellH}px` });
      }
    }
    mo.takeRecords();
  }
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };
  mo = new MutationObserver(queue);
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden", "class", "aria-checked", "aria-disabled", "aria-label"] });
  const idOf = (e) => e.target.closest?.(".sa-ctl")?.dataset.saId ?? null;
  root.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const id = idOf(e);
    if (id !== state.hover) {
      state.hover = id;
      queue();
    }
  });
  root.addEventListener("pointerleave", () => {
    state.hover = null;
    queue();
  });
  root.addEventListener("focusin", queue);
  root.addEventListener("focusout", queue);
  onRedraw(queue);
  queue();
  return { redraw: draw, layer, get ids() {
    return ids;
  } };
}
