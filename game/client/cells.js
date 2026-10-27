// Where a pointer's ray lands on a grid of whole cells (decision 10): the ray walks the cells it
// crosses one axis at a time (a 3D DDA, so a crossing at a cell's corner never skips diagonally),
// the first occupied cell is the hit and the cell before it is where a new piece attaches, which
// is the face that was pointed at. A ray that meets no piece gives no hit. Shared by the map's
// Edit tool and the standalone builder.
// ray: {ox, oy, oz, dx, dy, dz} in grid units; size: [nx, ny, nz]; occupied(x, y, z) -> truthy.
export function walkCells(ray, size, occupied) {
  const o = [ray.ox, ray.oy, ray.oz], d = [ray.dx, ray.dy, ray.dz];
  let t0 = -Infinity, t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < 0 || o[a] >= size[a]) return { hit: null, attach: null }; continue; }
    const ta = -o[a] / d[a], tb = (size[a] - o[a]) / d[a];
    t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
  }
  if (t1 < Math.max(t0, 0)) return { hit: null, attach: null };
  const t = Math.max(t0, 0) + 1e-6;
  const c = [0, 1, 2].map((a) => Math.floor(o[a] + d[a] * t));
  const step = d.map((v) => (v > 0 ? 1 : v < 0 ? -1 : 0));
  const tDelta = d.map((v) => (v === 0 ? Infinity : Math.abs(1 / v)));
  const tMax = [0, 1, 2].map((a) => (d[a] === 0 ? Infinity : ((d[a] > 0 ? c[a] + 1 : c[a]) - o[a]) / d[a]));
  let prev = null;
  for (let guard = 0; guard < 4 * (size[0] + size[1] + size[2]); guard++) {
    const inside = c.every((v, a) => v >= 0 && v < size[a]);
    if (inside) { if (occupied(c[0], c[1], c[2])) return { hit: c.slice(), attach: prev }; prev = c.slice(); }
    const a = tMax[0] <= tMax[1] ? (tMax[0] <= tMax[2] ? 0 : 2) : tMax[1] <= tMax[2] ? 1 : 2;
    if (tMax[a] > t1) break;
    c[a] += step[a]; tMax[a] += tDelta[a];
    if (!inside && (c[a] < 0 && step[a] < 0 || c[a] >= size[a] && step[a] > 0)) break;
  }
  return { hit: null, attach: null };
}
