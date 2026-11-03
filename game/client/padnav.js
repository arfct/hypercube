// The controller's D-pad inside a sheet (plan 38): from the lit button, the next one in the pressed
// direction by where the buttons are drawn, so the D-pad walks the inventory's two columns, the
// trade rows and the Core and jobs sheets the way they look. Pure: rects in, an index out.

/**
 * rects: [{ x, y, w, h }] of the shown buttons; from: the lit one's index or -1; dx, dy: -1, 0 or 1.
 * Returns the index to light: the nearest button whose centre lies that way, those in the lit one's
 * row (or column) first (along the axis counts once, across it twice), else the one lit; with
 * nothing lit, the first.
 */
export function nextInDirection(rects, from, dx, dy) {
  if (!rects.length) return -1;
  if (from < 0 || from >= rects.length) return 0;
  const c = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }), a = c(rects[from]);
  let best = from, score = Infinity;
  rects.forEach((r, i) => {
    if (i === from) return;
    const b = c(r), along = (b.x - a.x) * dx + (b.y - a.y) * dy, across = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx);
    if (along <= 1) return;
    // A button in the lit one's row (or column) wins over any off it; then the nearest.
    const band = dx ? r.y < rects[from].y + rects[from].h && rects[from].y < r.y + r.h : r.x < rects[from].x + rects[from].w && rects[from].x < r.x + r.w;
    const s = (band ? 0 : 1e6) + along + 2 * across;
    if (s < score) { score = s; best = i; }
  });
  return best;
}
