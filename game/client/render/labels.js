// Labels (plan 65's third drawable): HTML in the page's type, placed at a world point each frame
// and settled against each other after the render. project(x, y, z) gives a point's CSS pixel and
// depth, size() the view's width and height.
import { hasSpoken, upper } from "../names.js";
export function makeLabels({ layer, project, size }) {
  const labels = new Set();
  let labelGuard = null;
  // HTML labels in the page's type, placed at a world point each frame. priority orders the
  // overlap check at render: when two anchors come within LABEL_GAP_PX, the lower one hides.
  // free: a mark (render/marks.js), a symbol on a block for a moment: it yields to the HUD's guards and to no label,
  // and no label yields to it.
  function label(color, priority = 0, free = false) {
    const el = document.createElement("div");
    el.className = "lbl"; el.style.color = color; layer.appendChild(el);
    const h = {
      el, priority, free, px: 0, py: 0, w: 0, h: 0, stale: true, on: false, shown: false, blocked: false, clearSince: undefined,
      // dy: a screen offset in pixels, down positive, for a label that sits below its point.
      // sym: an item symbol drawn before the text at twice its size.
      // mid: centre the label on its point instead of standing it above.
      place(x, y, z, text, dy = 0, sym = "", mid = false) {
        const [px, py, depth] = project(x, y, z), [width, height] = size();
        h.on = !(depth > 1 || px < -200 || px > width + 200 || py < -50 || py > height + 50);
        if (h.on) h.placeAt(px, py, text, dy, sym, mid);
      },
      // The same at a point of the screen, in CSS pixels.
      placeAt(px, py, text, dy = 0, sym = "", mid = false) {
        h.px = px; h.py = py + dy; h.mid = mid;
        if (h.text !== text || h.sym !== sym) {
          h.text = text; h.sym = sym; h.stale = true; el.textContent = "";
          if (sym) { const s = document.createElement("span"); s.className = "sym"; s.textContent = sym; el.appendChild(s); }
          // A name in the phonemic script keeps its own letters: the stylesheet's capitals are written here instead.
          const spoken = !!text && hasSpoken(text);
          el.style.textTransform = spoken ? "none" : "";
          if (text) el.append(sym ? ` ${spoken ? upper(text) : text}` : spoken ? upper(text) : text);
        }
        el.style.transform = mid ? `translate(-50%, -50%) translate(${px.toFixed(1)}px, ${(py + dy).toFixed(1)}px)` : `translate(-50%, -100%) translate(${px.toFixed(1)}px, ${(py - 6 + dy).toFixed(1)}px)`;
      },
      show(on) { h.on = on; },
      remove() { el.remove(); labels.delete(h); },
    };
    labels.add(h);
    return h;
  }
  // Two labels collide when their boxes (anchored bottom-centre) would meet with LABEL_GAP_PX
  // between them. The check has hysteresis so nothing toggles frame to frame: a label that is
  // shown stays shown until a higher one overlaps it by more than its own height; one that was
  // hidden comes back only after LABEL_CLEAR_MS of clear space.
  // A label whose box meets a guard (a HUD panel's rect, from main.js) hides at once and returns at
  // once: the top-left checklist and the telemetry are text too, and a world label under them reads as theirs.
  const LABEL_GAP_PX = 6, LABEL_CLEAR_MS = 500;
  function settle() {
    const kept = [], now = performance.now(), guards = labelGuard ? labelGuard() : [];
    for (const h of [...labels].sort((a, b) => b.priority - a.priority)) {
      let visible = h.on;
      // A label's size is read when its text changes (or the type's size, labelsChanged), not every
      // frame: the read forces a layout. A hidden label reads 0, so it stays stale until it is shown.
      if (visible && (h.stale || !h.w)) { const w = h.el.offsetWidth, hh = h.el.offsetHeight; if (w) { h.w = w; h.h = hh; h.stale = false; } }
      if (visible && guards.some((g) => h.px + h.w / 2 > g.left - LABEL_GAP_PX && h.px - h.w / 2 < g.right + LABEL_GAP_PX && (h.mid ? h.py + h.h / 2 : h.py) > g.top - LABEL_GAP_PX && (h.mid ? h.py - h.h / 2 : h.py - h.h - 6) < g.bottom + LABEL_GAP_PX)) { visible = false; h.guarded = true; }
      else h.guarded = false;
      if (visible && h.free) { h.shown = true; h.wasGuarded = h.guarded; h.el.style.display = ""; continue; }
      if (visible) {
        const was = h.shown || h.wasGuarded;
        let clear = true, deep = false;
        for (const k of kept) {
          const dx = Math.abs(k.px - h.px) - (k.w + h.w) / 2, dy = Math.abs(k.py - h.py) - Math.max(k.h, h.h);
          if (dx < LABEL_GAP_PX && dy < LABEL_GAP_PX) clear = false;
          if (dx < -h.h && dy < -h.h) deep = true;
        }
        if (clear) { if (h.clearSince === undefined) h.clearSince = now; } else h.clearSince = undefined;
        // Only a label that a collision hid waits for its clear space; one that was off (unselected, off screen) returns at once.
        visible = was ? !deep : clear && (!h.blocked || now - h.clearSince >= LABEL_CLEAR_MS);
        h.blocked = !visible;
      } else { h.clearSince = undefined; h.blocked = false; }
      h.wasGuarded = h.guarded;
      if (visible) kept.push(h);
      h.shown = visible;
      h.el.style.display = visible ? "" : "none";
    }
  }

  // The type changed size (the window, the font scale): every label is measured again.
  function changed() { for (const h of labels) h.stale = true; }

  return { label, settle, changed, /** fn() returns the rects (CSS pixels) no world label may be drawn over. */ guard(fn) { labelGuard = fn; } };
}
