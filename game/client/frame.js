// A building grid's frame in the world (plans 21, 22 and 61's amendment to 59): where cell (x, y, z)
// is drawn. A structure's grid is axis-aligned; your ship's on a surface turns with its heading, so
// build mode draws the vehicle where it is in the world and as it faces. One transform both ways,
// used by everything that draws on the grid (pieces, ghost, outlines, figure, shots) and by picking.
// (cx, cy) is the pivot in world cells, (px, py) the same point in grid cells, step the world size of
// one grid cell, rot the grid's turn about the vertical (radians, counter-clockwise in game
// coordinates, as a ship's heading and a station group's rotation.z). (ox, oy) is cell (0, 0)'s corner.
export function gridFrame({ cx, cy, px = 0, py = 0, step, rot = 0, n, ...rest }) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const ox = cx - (px * cos - py * sin) * step, oy = cy - (px * sin + py * cos) * step;
  return { ...rest, cx, cy, px, py, step, rot, cos, sin, n, ox, oy };
}
// An axis-aligned frame with cell (0, 0)'s corner at (ox, oy).
export const axisFrame = (ox, oy, step, n, rest = {}) => gridFrame({ ...rest, cx: ox, cy: oy, px: 0, py: 0, step, rot: 0, n });
// Grid cells to world: [x, y, z].
export function cellToWorld(f, x, y, z = 0) {
  const u = (x - f.px) * f.step, v = (y - f.py) * f.step;
  return [f.cx + u * f.cos - v * f.sin, f.cy + u * f.sin + v * f.cos, z * f.step];
}
// World to grid cells (fractional): [x, y, z].
export function worldToCell(f, wx, wy, wz = 0) {
  const u = wx - f.cx, v = wy - f.cy;
  return [f.px + (u * f.cos + v * f.sin) / f.step, f.py + (-u * f.sin + v * f.cos) / f.step, wz / f.step];
}
// A world ray {ox, oy, oz, dx, dy, dz} in grid units, for cells.js's walk.
export function rayToCells(f, r) {
  const [ox, oy, oz] = worldToCell(f, r.ox, r.oy, r.oz);
  return { ox, oy, oz, dx: r.dx * f.cos + r.dy * f.sin, dy: -r.dx * f.sin + r.dy * f.cos, dz: r.dz };
}
// The compass view (0 to 3, azimuth 45 + 90 k) the camera at azimuth az (degrees) is in relative to
// the grid's own axes, so a piece placed "toward the camera" lands toward it on a turned grid too.
export function gridQuarter(f, az) { const a = az - (f.rot * 180) / Math.PI; return (((Math.round((a - 45) / 90) % 4) + 4) % 4); }
