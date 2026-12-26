// The top-left column: the telemetry console and the crew panel stacked in that order (the goals
// panel between them went with plan 52's amendment of 2026-11-15), each starting where the one above
// ends, so none overlaps another at any width. On a phone (narrow) the crew collapses to one line that
// a tap expands. Pure DOM measuring; no state.
export const NARROW = 600;
export const narrow = () => innerWidth < NARROW;
// Room kept free at the bottom for the bar, the away log and the chat line.
export const BOTTOM_ROOM = 170;

/** Places the goals and returns the crew's top, in CSS pixels. */
export function stackTopLeft({ catalog, ship, goals }) {
  // Faded telemetry (client/main.js setQuiet) gives its room up: what sits under it starts at the screen's usable top.
  const quiet = "faded" in catalog.dataset, box = catalog.getBoundingClientRect();
  let y = quiet ? box.top + 8 : box.bottom;
  if (goals && !goals.hidden) {
    const r = goals.getBoundingClientRect(), right = ship.getBoundingClientRect();
    if (!quiet && r.right > right.left + 8) y = Math.max(y, right.bottom);
    goals.style.top = `${Math.round(y)}px`;
    y += r.height;
  }
  return Math.round(y);
}
