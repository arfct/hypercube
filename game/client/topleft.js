// The top-left column: the telemetry console, the goals panel and the crew panel stacked in that
// order, each starting where the one above ends, so none overlaps another at any width. On a phone
// (narrow) the goals and the crew each collapse to one line that a tap expands. The goals step
// below the top-right console too where the two meet. Pure DOM measuring; no state.
export const NARROW = 600;
export const narrow = () => innerWidth < NARROW;
// Room kept free at the bottom for the bar, the away log and the chat line.
export const BOTTOM_ROOM = 170;

/** Places the goals and returns the crew's top, in CSS pixels. */
export function stackTopLeft({ catalog, ship, goals }) {
  let y = catalog.getBoundingClientRect().bottom;
  if (goals && !goals.hidden) {
    const r = goals.getBoundingClientRect(), right = ship.getBoundingClientRect();
    if (r.right > right.left + 8) y = Math.max(y, right.bottom);
    goals.style.top = `${Math.round(y)}px`;
    y += r.height;
  }
  return Math.round(y);
}
