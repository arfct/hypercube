// Frames and chips for surfaces whose layout stays HTML flow (plan 68, EX-4): the inventory, the
// build window, the colour popover. `dressFrame` paints a system-ascii windowFrame behind the
// element, sized to its box in whole cells, with a divider (├─┤, or ┬│┴ for a column) at the edge
// of each child the caller names; the element's own border and background go, and it is padded by
// a cell so its content sits inside the strokes. The window's name and short status go on the
// frame's title bar (system-ascii's panel title and status), read from the app's own elements,
// which stay in the DOM visually hidden. `dressChip` paints a text button as a system-ascii
// chip (button): dim at rest, inverted when on, ghost when greyed. The elements keep their ids,
// classes, roles and handlers; a ResizeObserver and a MutationObserver keep the drawing current.
import { Grid, button, divider, dividerV, panel } from "@arfct/system-ascii";
import { placeClose } from "./close.js";
import { cell, onRedraw, paintLayer } from "./paint.js";
import { fillBar } from "./theme.js";

const later = (fn) => {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fn();
    });
  };
};

/** An element's text for the title bar, or "" when it or an ancestor inside `root` is hidden. */
function barText(root, sel) {
  const e = sel ? root.querySelector(sel) : null;
  for (let p = e; p && p !== root; p = p.parentElement) if (p.hidden) return "";
  return (e?.textContent ?? "").replace(/\s+/g, " ").trim().toUpperCase();
}

/**
 * Paints a frame behind `el`. o.seps: selectors of children that start a section (a divider at
 * their top edge, or at their left edge when they sit beside the section before them). o.close:
 * the selector of the window's close button, which the frame draws on its title bar and lays
 * the button over (client/ui/close.js). o.title: the title, a string; or o.titleSel, the
 * element whose text is the title. o.statusSel: the element whose text is the status, drawn
 * right-aligned on the title bar left of the close in o.statusTone. The elements named by
 * o.titleSel, o.statusSel and o.hide stay in the DOM (their text, ids and classes are the
 * app's) and are visually hidden.
 */
export function dressFrame(el, o = {}) {
  if (el.dataset.saFrame) return;
  el.dataset.saFrame = "1";
  el.classList.add("sa-frame");
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  const layer = paintLayer();
  layer.host.classList.add("sa-frame-bg");
  let last = "";
  let hover = false;
  const closeEl = () => (o.close ? el.querySelector(o.close) : null);
  const onBar = () => {
    for (const sel of [o.titleSel, o.statusSel, ...(o.hide ?? [])]) if (sel) for (const e of el.querySelectorAll(sel)) e.classList.add("sa-sr");
  };
  const draw = later(() => {
    if (el.hidden || !el.isConnected) return;
    if (layer.host.parentNode !== el) el.prepend(layer.host);
    const c = cell();
    const r = el.getBoundingClientRect();
    const cols = Math.max(4, Math.floor(r.width / c.w + 0.01));
    const rows = Math.max(3, Math.round(r.height / c.h));
    const seps = [];
    for (const sel of o.seps ?? [])
      for (const s of el.querySelectorAll(sel)) {
        if (!s.getClientRects().length) continue;
        const q = s.getBoundingClientRect();
        if (q.left - r.left > c.w * 2 && Math.abs(q.top - s.parentElement.getBoundingClientRect().top) < c.h) seps.push({ v: true, x: Math.round((q.left - r.left) / c.w), top: (q.top - r.top) / c.h });
        // The stroke sits mid-cell: the divider's row is the last whose middle is above the section.
        else {
          const y = Math.floor((q.top - r.top) / c.h - 0.5);
          seps.push({ v: false, y });
          // A scrolling section above a divider is cut at the stroke, not at its own bottom up to a cell lower, so
          // its text never shows below the line (the build window's list over its tabs, 2026-11-15).
          const prev = s.previousElementSibling, cut = Math.max(0, Math.round(q.top - r.top - (y + 0.5) * c.h));
          if (prev && /auto|scroll/.test(getComputedStyle(prev).overflowY)) prev.style.clipPath = cut ? `inset(0 0 ${cut}px 0)` : "";
        }
      }
    const x = closeEl();
    const xOn = x && !x.hidden;
    const xState = xOn ? (x.matches(":focus-visible") || x.classList.contains("padfocus") ? "focus" : hover ? "hover" : "rest") : null;
    onBar();
    const title = (o.titleSel ? barText(el, o.titleSel) : (o.title ?? "").toUpperCase()) || undefined;
    const status = (o.statusSel && barText(el, o.statusSel)) || undefined;
    // The room above the window the close's hit may reach into (none when the window clips).
    const above = getComputedStyle(el).overflowY === "visible" ? Math.max(0, Math.min(44, Math.floor(r.top))) : 0;
    const key = JSON.stringify([cols, rows, seps, c.w, xState, devicePixelRatio, title, status, above]);
    if (key === last && layer.box) return;
    last = key;
    const g = new Grid(cols, rows);
    const close = xOn ? { id: "close", label: x.getAttribute("aria-label") ?? "Close", state: xState } : undefined;
    // Chip style, and fillBar for the rest of the bar: the whole title row gets the window's fill, so
    // the world and HUD text behind the bar's upper half never show through it, between the title,
    // the status and the close (a halo is an outline, not a fill).
    panel(g, 0, 0, cols, rows, { title, status: status ? { text: status, tone: o.statusTone } : undefined, titleStyle: "chip", titleSpaces: true, close });
    fillBar(g, 0, 0, cols);
    for (const s of seps) {
      if (!s.v && s.y > 0 && s.y < rows - 1) divider(g, 0, s.y, cols);
    }
    // A column divider starts at the section divider above it (or the frame's top) and runs to the bottom.
    for (const s of seps) {
      if (!s.v || s.x <= 0 || s.x >= cols - 1) continue;
      const above = seps.filter((h) => !h.v && h.y <= s.top + 0.5).map((h) => h.y);
      const y0 = above.length ? Math.max(...above) : 0;
      dividerV(g, s.x, y0, rows - y0);
    }
    // The close's box is read before the paint layer drops the grid's targets.
    if (xOn) {
      const probe = new Grid(cols, rows);
      panel(probe, 0, 0, cols, rows, { close });
      // The window's other controls, which the close's hit area stops short of.
      const others = [...el.querySelectorAll("button, input, select, [role=button], [tabindex]")]
        .filter((e) => e !== x && !x.contains(e) && e.getClientRects().length)
        .map((e) => {
          const q = e.getBoundingClientRect();
          return { x0: q.left - r.left, y0: q.top - r.top, x1: q.right - r.left, y1: q.bottom - r.top };
        });
      placeClose(x, probe, "close", others, above);
    }
    layer.draw(g);
  });
  const x0 = closeEl();
  if (x0) {
    x0.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      hover = true;
      draw();
    });
    x0.addEventListener("pointerleave", () => {
      hover = false;
      draw();
    });
    x0.addEventListener("focus", draw);
    x0.addEventListener("blur", draw);
    new MutationObserver(draw).observe(x0, { attributes: true, attributeFilter: ["class"] });
  }
  new ResizeObserver(draw).observe(el);
  // characterData: the title and status are read from text that changes in place (a tab switch, the Data count).
  new MutationObserver(draw).observe(el, { attributes: true, attributeFilter: ["hidden"], childList: true, subtree: true, characterData: true });
  onRedraw(draw);
  draw();
  return { redraw: draw };
}

/** Paints `btn` (a text button) as a chip; its label is its .t text or its own text. */
export function dressChip(btn) {
  if (btn.dataset.saChip) return;
  btn.dataset.saChip = "1";
  btn.classList.add("sa-chip");
  const layer = paintLayer("span");
  btn.append(layer.host);
  const draw = later(() => {
    const t = btn.querySelector(".t") ?? btn;
    const label = [...t.childNodes].filter((n) => n.nodeType === 3 || (n.nodeType === 1 && !n.classList.contains("ui-paint") && !n.classList.contains("ms") && !n.classList.contains("trk"))).map((n) => n.textContent).join("").trim().toUpperCase();
    const on = btn.classList.contains("on") || btn.getAttribute("aria-pressed") === "true" || btn.getAttribute("aria-checked") === "true";
    const disabled = btn.disabled || btn.classList.contains("grey") || btn.classList.contains("learn") || btn.getAttribute("aria-disabled") === "true";
    const g = new Grid([...label].length + 2, 1);
    button(g, 0, 0, { id: "c", label, on, disabled });
    g.targets = [];
    const d = layer.draw(g);
    if (!d) return;
    const dpr = devicePixelRatio || 1;
    const at = (outer, inner) => `${Math.max(0, Math.round(((outer - inner) / 2) * dpr) / dpr)}px`;
    layer.host.style.left = at(btn.clientWidth, d.width);
    layer.host.style.top = at(btn.clientHeight, d.height);
    // The chip's hit area stays at least 44 px (plan 68, Settled 10).
    btn.style.minWidth = `${Math.max(44, Math.ceil(d.width))}px`;
  });
  new MutationObserver(draw).observe(btn, { attributes: true, attributeFilter: ["class", "disabled", "aria-pressed", "aria-checked", "aria-disabled"], childList: true, subtree: true, characterData: true });
  // A chip dressed inside a closed window has no size yet: drawn again when it gets one (the window opens).
  new ResizeObserver(draw).observe(btn);
  onRedraw(draw);
  draw();
}
