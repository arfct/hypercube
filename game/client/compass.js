// The surface compass (issue 192). North is -y and east +x, as on the camera gizmo beside it
// (client/camctl.js), in the view names and in build mode; the sim's own face axes (sim/faces.ts)
// call +y north, and no player sees those. The rose puts N, E, S and W where those directions fall on screen (projected by the
// caller, so a quarter turn, a tilt or a drag of the camera turns it), and the heading reads the
// ship's course in degrees clockwise from the face's north. Pure: main.js draws the lines in the
// system-ascii region #compass, scripts/navigation-path.mjs tests them.

/** A surface heading (radians, 0 along +x east, turning toward +y south) as a bearing: whole degrees clockwise from north, 0 to 359. */
export function bearingOf(heading) {
  const d = Math.round((Math.atan2(Math.cos(heading), -Math.sin(heading)) * 180) / Math.PI);
  return ((d % 360) + 360) % 360;
}
/** The eight points of a bearing, for the line under the rose. */
export function pointOf(bearing) { return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(bearing / 45) % 8]; }

// The rose is 9 columns by 5 rows (cells are about twice as tall as wide, so it reads round):
// the eight screen directions sit on its rim, clockwise from the right, with + at the centre.
const RIM = [[8, 2], [8, 4], [4, 4], [0, 4], [0, 2], [0, 0], [4, 0], [8, 0]];
const octant = ([dx, dy]) => ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;

/**
 * The rose as five strings: `n` and `e` are the screen vectors (x right, y down) of the face's north
 * and east. S and W are opposite them; the empty rim points are dots. When the view is so skewed that
 * N and E would share a point, E steps to the next one on its side.
 */
export function roseCells(n, e) {
  const rows = Array.from({ length: 5 }, () => [..."         "]);
  for (const [x, y] of RIM) rows[y][x] = ".";
  rows[2][4] = "+";
  const kn = octant(n);
  let ke = octant(e);
  if (ke === kn) ke = (kn + (n[0] * e[1] - n[1] * e[0] >= 0 ? 2 : 6)) % 8;
  for (const [k, ch] of [[kn, "N"], [(kn + 4) % 8, "S"], [ke, "E"], [(ke + 4) % 8, "W"]]) { const [x, y] = RIM[k]; rows[y][x] = ch; }
  return rows.map((r) => r.join(""));
}

/** The region's lines as runs: the rose (N in the flag colour, the rest of the letters lavender, dots dim) and the heading. */
export function compassLines(n, e, heading) {
  const runs = roseCells(n, e).map((row) => [...row].map((ch) => [ch, ch === "N" ? "flag" : ch === "." || ch === "+" ? "dim" : "accent"]));
  const b = bearingOf(heading);
  return [...runs, [[`${String(b).padStart(3, "0")} ${pointOf(b).padEnd(2)}`, "accent"]]];
}
