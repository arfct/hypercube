// The close button on a window's title bar (system-ascii's panel \`close\`): the frame draws the
// close icon on its top stroke, right-aligned as the title is left-aligned, and the app's own
// button (its id, classes, label and handlers unchanged) is laid transparent over those two
// cells. Its hit area grows to 44 CSS px through a ::before. A scrolling window clips what lies
// outside it, so there the growth stays inside the window and what the top cannot take goes to
// the bottom, short of the next target below. A window that does not clip (the build window and
// the inventory, client/ui/frame.js) passes the room above it, and the growth reaches outward
// past the top stroke, as system-ascii's plan 04 draws it: what the bottom cannot take, short of
// the next target, goes to the top.
import { domBox, targetBoxes } from "@arfct/system-ascii";
import { FACE, getFontScale } from "./paint.js";

/** Whether `b` is a window's close: an X icon button, or a text button reading Close. */
export const isClose = (b) =>
  b.tagName === "BUTTON" && (b.dataset.close !== undefined || b.classList.contains("close") || /^close$/i.test((b.textContent ?? "").trim()) || (b.querySelector(".ms")?.textContent ?? "").trim() === "close");

/**
 * The growth of target `r` (from targetBoxes) in a window `W` x `H` device px: { l, t, r, b } in
 * device px. `above`: device px the growth may reach above the window's top (0 for a window that
 * clips).
 */
export function closeGrow(r, rects, W, H, others = [], above = 0) {
  const g = r.grow;
  const room = r.y0 + Math.max(0, above);
  const t0 = Math.min(g.t, room);
  const l = Math.min(g.l, r.x0);
  const rt = Math.min(g.r, Math.max(0, W - r.x1));
  // Stop short of a control beside it (the inventory's amount button left of the close). One that
  // runs under the close (the build window's material chips) is below it, not beside it.
  const side = (q) => q.y0 < r.y1 + g.b && q.y1 > r.y0 - t0;
  const lx = others.filter((q) => side(q) && q.x0 < r.x0 && q.x1 <= r.x0).reduce((m, q) => Math.max(m, q.x1), -Infinity);
  const l2 = Number.isFinite(lx) ? Math.max(0, Math.min(l, r.x0 - lx)) : l;
  const below = [...rects.filter((q) => q !== r).map((q) => ({ ...q, y0: q.y0 - q.grow.t })), ...others];
  const next = below.filter((q) => q.x0 < r.x1 + rt && q.x1 > r.x0 - l2 && q.y0 >= r.y1).reduce((m, q) => Math.min(m, q.y0), H);
  const want = g.b + (g.t - t0);
  const b = Math.max(0, Math.min(want, next - r.y1));
  const t = Math.min(room, t0 + (want - b));
  return { l: l2, t, r: rt, b };
}

/** Sets `btn`'s hit growth (CSS vars read by .sa-tclose::before) from a growth in device px. */
export function setCloseHit(btn, grow, dpr) {
  btn.classList.add("sa-tclose");
  for (const [k, v] of Object.entries(grow)) btn.style.setProperty(`--tc-${k}`, `${-v / dpr}px`);
}

/**
 * Lays \`btn\` over the close target \`id\` of \`g\`, whose paint layer sits at the top left of the
 * button's offset parent. \`others\`: the boxes of the window's other controls in CSS px against
 * the same corner ({ x0, y0, x1, y1 }), which the hit area stops short of. Returns the target's
 * box in CSS px, or null. \`above\`: CSS px the hit may reach above the window's top (0 when the
 * window clips).
 */
export function placeClose(btn, g, id, others = [], above = 0) {
  const dpr = devicePixelRatio || 1;
  const box = domBox(g, FACE, getFontScale(), dpr);
  const rects = targetBoxes(g, FACE, box, 0, dpr);
  const r = rects.find((q) => q.id === id);
  if (!r) return null;
  const at = { left: r.x0 / dpr, top: r.y0 / dpr, width: (r.x1 - r.x0) / dpr, height: (r.y1 - r.y0) / dpr };
  Object.assign(btn.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` });
  const dev = others.map((q) => ({ x0: q.x0 * dpr, y0: q.y0 * dpr, x1: q.x1 * dpr, y1: q.y1 * dpr }));
  setCloseHit(btn, closeGrow(r, rects, box.width, box.height, dev, above * dpr), dpr);
  return at;
}
