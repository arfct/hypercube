// The window host (plan 68, EX-2): draws a container of the app's own controls in system-ascii and
// lays those controls over the drawn targets. The container keeps its children, ids, classes,
// roles, data-* and handlers (the builders in main.js, coop.js, jobs.js, recipes.js and drones.js
// are unchanged); the host reads them as items, lays the items out with a pure layout (menus.js),
// paints the grid behind them through paint.js, and positions each control over its target's box.
// Controls are transparent (their text is still theirs for screen readers and scripts); text that
// is not a control is visually hidden. The host redraws when the container's children, their
// classes, hidden or aria state change, on hover and focus, and on a size change.
import { domBox, targetBoxes } from "@arfct/system-ascii";
import { closeGrow, isClose, setCloseHit } from "./close.js";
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
  // Containers of controls: their own box is dissolved (display: contents), their controls placed.
  const own = [];
  let title = "";
  let close = null;
  let n = 0;
  const walk = (parent) => {
    for (const e of parent.children) {
      if (e.classList.contains("ui-paint") || !shown(e)) continue;
      const c = e.classList;
      if (!e.classList.contains("ui-box") && e.tagName !== "BUTTON" && e.querySelector(":scope .ui-box") && !e.querySelector("button")) {
        // A text region (client/ascii.js) keeps drawing itself; the layout leaves it rows and the host places it.
        const b = e.querySelector(".ui-box");
        const c = cell();
        const id = `r${n++}`;
        items.push({ kind: "region", id, cols: Math.ceil(b.offsetWidth / c.w - 0.01), rows: Math.ceil(b.offsetHeight / c.h - 0.01) });
        ctl.set(id, e);
      } else if (e.tagName === "H2" && !items.length && !title) {
        title = txt(e);
        hide.push(e);
      } else if (c.contains("steprow") || c.contains("agentrow")) {
        const range = e.querySelector("input[type=range]");
        const it = { kind: "ctl", label: [...(e.querySelector(".t")?.childNodes ?? [])].map((x) => x.textContent).join("").trim(), icon: txt(e.querySelector(".ms")) || undefined, value: txt(e.querySelector(".v")) || undefined };
        if (range) {
          const id = `r${n++}`;
          it.range = id;
          it.num = Number(range.value);
          it.min = Number(range.min || 0);
          it.max = Number(range.max || 100);
          ctl.set(id, range);
        }
        const u = e.querySelector(".u");
        if (u) it.text = txt(u);
        const bs = [...e.querySelectorAll("button")].filter(shown);
        if (bs.length) it.buttons = bs.map((b) => {
          const id = `r${n++}`;
          ctl.set(id, b);
          return { id, icon: txt(b.querySelector(".ms")) || "radio_button_unchecked", label: b.getAttribute("aria-label") || txt(b) };
        });
        items.push(it);
        own.push(e);
      } else if (c.contains("line")) {
        items.push({ kind: "kv", label: txt(e.querySelector(".t")), value: [...e.children].filter((x) => !x.classList.contains("t")).map(txt).join(" ") });
        hide.push(e);
      } else if (c.contains("err")) {
        if (txt(e)) items.push({ kind: "note", text: txt(e), tone: "error" });
        hide.push(e);
      } else if (c.contains("foot")) {
        for (const b of e.children) {
          if (!shown(b)) continue;
          if (b.tagName !== "BUTTON") {
            walk({ children: [b] });
            continue;
          }
          const id = `r${n++}`;
          // A close goes on the title bar (system-ascii's panel close), not in the foot.
          if (isClose(b) && !close) close = { id, label: b.getAttribute("aria-label") || txt(b) || "Close" };
          else items.push({ kind: "button", id, label: txt(b) });
          ctl.set(id, b);
        }
        own.push(e);
      } else if (e.tagName === "INPUT") {
        // A bare text input (the invite link): a framed field around it.
        const id = `r${n++}`;
        items.push({ kind: "field", id });
        ctl.set(id, e);
      } else if (e.tagName === "BUTTON" || c.contains("row")) {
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
        items.push({ kind: "note", text: txt(e), tone: e.dataset.tone });
        hide.push(e);
      }
    }
  };
  walk(root);
  return { items, ctl, hide, own, title, close };
}

/**
 * Hosts `root` (a .menu) drawn by `layout(items, { minCols, maxCols, state })` => { g, slots }.
 * o.minPx: the least width in CSS px (today's min-width); o.marginPx: the space kept to the screen's edges.
 */
export function hostWindow(root, layout, o = {}) {
  const layer = paintLayer();
  layer.host.classList.add("sa-bg");
  root.classList.add("sa-win");
  // The controls and the paint layer are placed against the host's box.
  if (getComputedStyle(root).position === "static") root.style.position = "relative";
  const state = { hover: null, focus: null };
  let ids = new Map();
  let queued = false;
  let lastKey = "";
  let mo;

  function draw() {
    queued = false;
    if (root.hidden) return;
    if (layer.host.parentNode !== root) root.prepend(layer.host);
    const { items, ctl, hide, own, title, close } = readItems(root);
    ids = ctl;
    for (const e of hide) e.classList.add("sa-sr");
    for (const e of own) e.classList.add("sa-own");
    const c = cell();
    const vw = innerWidth - (o.marginPx ?? 20);
    const maxCols = Math.max(8, Math.floor(vw / c.w));
    const minPx = typeof o.minPx === "function" ? o.minPx() : (o.minPx ?? 240);
    const minCols = Math.min(maxCols, Math.ceil(minPx / c.w));
    // Focus: the controller's lit control (.padfocus) or keyboard focus.
    state.focus = null;
    for (const [id, e] of ctl) if (e.classList.contains("padfocus") || (e === document.activeElement && e.matches(":focus-visible"))) state.focus = id;
    if (state.hover && !ctl.has(state.hover)) state.hover = null;
    // Builders rewrite the same text often (Settings' controller line every frame): skip a redraw that changes nothing.
    const key = JSON.stringify([items, state, minCols, maxCols, title, close, getFontScale(), devicePixelRatio, layer.host.parentNode === root && layer.box !== null]);
    if (key === lastKey && [...ctl.values()].every((e) => e.dataset.saId || e.classList.contains("sa-ctl"))) {
      mo.takeRecords();
      return;
    }
    lastKey = key;
    const { g, slots } = layout(items, { minCols, maxCols, state, title: title || o.title, close, scale: getFontScale() });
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
      if (close && r.id === close.id) setCloseHit(e, closeGrow(r, rects, box.width, box.height), dpr);
      const s = slots[r.id];
      const input = e.querySelector("input");
      if (s && input) {
        Object.assign(input.style, { left: `${s.x * b.cellW - r.x0 / dpr}px`, top: `${box.rows.glyph(s.y) / dpr - r.y0 / dpr}px`, width: `${s.w * b.cellW}px`, height: `${b.cellH}px` });
      }
    }
    // Slots: the app's own element over the slot's rows (a range input over its meter).
    for (const s of g.slots ?? []) {
      const e = ctl.get(s.id);
      if (!e) continue;
      if (s.kind === "region") e.classList.add("sa-place");
      else if (s.kind === "text") e.classList.add("sa-place", "sa-input");
      else e.classList.add("sa-ctl");
      const x0 = Math.round(s.x * 7 * box.k) / dpr;
      const x1 = Math.round((s.x + s.w) * 7 * box.k) / dpr;
      const y0 = box.rows.top(s.y) / dpr;
      const y1 = box.rows.bottom(s.y + s.h - 1) / dpr;
      Object.assign(e.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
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
  // A slider's meter follows its value as it is dragged.
  root.addEventListener("input", queue);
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
