// The welding figure's paths (plan 14): the figure flies on its jetpack through the free cells of a
// grid and never through a piece, frame or welded. Cells are whole grid cells (x, y across, z the
// layer the figure stands in); the space searched is the grid plus a margin round it and one free
// layer above the top, so a figure can go up and over or round the side. Pure: no DOM, no state.

const key = (x, y, z) => `${x},${y},${z}`;
export const cellOf = (p) => ({ x: Math.round(p.x), y: Math.round(p.y), z: Math.max(0, Math.round(p.z || 0)) });

// The field a figure moves in: what is taken and how far the search runs. `extra` are points that
// must lie inside (the ship's rest, the figure itself), `margin` the free cells kept round the grid.
export function createField(pieces, n, layers, { extra = [], margin = 2 } = {}) {
  const taken = new Set(pieces.map((q) => key(q.x, q.y, q.z)));
  let x0 = -margin, y0 = -margin, x1 = n - 1 + margin, y1 = n - 1 + margin;
  for (const p of extra) { const c = cellOf(p); x0 = Math.min(x0, c.x - 1); y0 = Math.min(y0, c.y - 1); x1 = Math.max(x1, c.x + 1); y1 = Math.max(y1, c.y + 1); }
  return { taken, x0, y0, x1, y1, z1: layers, n, layers };
}
const inside = (F, x, y, z) => x >= F.x0 && x <= F.x1 && y >= F.y0 && y <= F.y1 && z >= 0 && z <= F.z1;
// Free for the figure: inside the field and not taken, or one of the cells let through (where it
// starts, and a goal it enters, such as the ship's rest over the pad).
function free(F, allow, x, y, z) { const k = key(x, y, z); return allow.has(k) || (inside(F, x, y, z) && !F.taken.has(k)); }

// A move to any of the 26 neighbours, refused when it would cut the corner of a taken cell: every
// cell in the box the move spans must be free.
const STEPS = [];
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (dx || dy || dz) STEPS.push([dx, dy, dz, Math.hypot(dx, dy, dz)]);
function stepOk(F, allow, x, y, z, dx, dy, dz) {
  for (let a = Math.min(0, dx); a <= Math.max(0, dx); a++) for (let b = Math.min(0, dy); b <= Math.max(0, dy); b++) for (let c = Math.min(0, dz); c <= Math.max(0, dz); c++) if (!free(F, allow, x + a, y + b, z + c)) return false;
  return true;
}

// Every cell the figure can reach from `from`, with the path length to it (Dijkstra over the cells).
export function reachFrom(F, from, allowExtra = []) {
  const s = cellOf(from), allow = new Set([key(s.x, s.y, s.z), ...allowExtra.map((p) => { const c = cellOf(p); return key(c.x, c.y, c.z); })]);
  const cost = new Map([[key(s.x, s.y, s.z), 0]]), prev = new Map(), heap = [[0, s.x, s.y, s.z]];
  while (heap.length) {
    const [d, x, y, z] = pop(heap), k = key(x, y, z);
    if (d > cost.get(k)) continue;
    // A cell let through only as a goal (the ship's rest) is entered but not passed through.
    if (d > 0 && allow.has(k) && F.taken.has(k)) continue;
    for (const [dx, dy, dz, w] of STEPS) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (!stepOk(F, allow, x, y, z, dx, dy, dz)) continue;
      const nk = key(nx, ny, nz), nd = d + w;
      if (nd < (cost.get(nk) ?? Infinity)) { cost.set(nk, nd); prev.set(nk, k); push(heap, [nd, nx, ny, nz]); }
    }
  }
  return { F, start: s, allow, cost, prev };
}
function push(h, v) { h.push(v); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
function pop(h) {
  const top = h[0], last = h.pop();
  if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
  return top;
}

// Where the figure stands to work on the piece in `cell`: the reachable cell closest to it (a face
// neighbour or the top when one is open, else as near as the field allows), the shorter path among
// equals. Null when nothing at all is reachable, which a field with a margin never is.
export function standFor(R, cell) {
  let best = null;
  for (const [k, c] of R.cost) {
    if (R.F.taken.has(k)) continue;
    const [x, y, z] = k.split(",").map(Number), d = Math.hypot(x - cell.x, y - cell.y, z - cell.z);
    if (d < 0.5) continue;
    if (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) <= 1e-6 && c < best.cost)) best = { x, y, z, d, cost: c };
  }
  return best;
}

// The path to a reached cell as points (cell centres), from the start to `end`, straightened: a
// corner is cut only where the straight line keeps the figure's body clear of every taken cell.
export function pathTo(R, end, { exact = null, from = null } = {}) {
  const ek = key(end.x, end.y, end.z);
  if (!R.cost.has(ek)) return null;
  const cells = [];
  for (let k = ek; k; k = R.prev.get(k)) { const [x, y, z] = k.split(",").map(Number); cells.unshift({ x, y, z }); }
  // A start off a cell centre (the ship's rest, a figure mid-leg) goes by its cell's centre first,
  // so the straightening cannot cut across a piece beside it.
  const pts = [...(from && Math.hypot(from.x - cells[0].x, from.y - cells[0].y, (from.z || 0) - cells[0].z) > 1e-6 ? [{ x: from.x, y: from.y, z: from.z || 0 }] : []), ...cells];
  if (exact) pts.push({ x: exact.x, y: exact.y, z: exact.z || 0 });
  return straighten(R, pts);
}
const BODY = 0.3;
function clear(R, a, b) {
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.1));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
    for (const ox of [-BODY, BODY]) for (const oy of [-BODY, BODY]) for (const oz of [0, BODY]) if (!free(R.F, R.allow, Math.round(x + ox), Math.round(y + oy), Math.max(0, Math.round(z + oz)))) return false;
  }
  return true;
}
function straighten(R, pts) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clear(R, pts[i], pts[j])) j--;
    out.push(pts[j]); i = j;
  }
  return out;
}

// A path as a track to move along: its length, and the point and heading at a distance along it.
export function track(pts) {
  const seg = []; let L = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); seg.push({ a, b, d, s: L }); L += d; }
  return { pts, seg, L };
}
export function pointAt(T, s) {
  if (!T.seg.length) { const p = T.pts[T.pts.length - 1]; return { x: p.x, y: p.y, z: p.z, facing: null }; }
  const g = T.seg.find((q) => s <= q.s + q.d) || T.seg[T.seg.length - 1], t = g.d > 0 ? Math.min(1, Math.max(0, (s - g.s) / g.d)) : 1;
  const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y;
  return { x: g.a.x + dx * t, y: g.a.y + dy * t, z: g.a.z + (g.b.z - g.a.z) * t, facing: Math.hypot(dx, dy) > 1e-6 ? Math.atan2(dy, dx) : null };
}
// True when a path walks through no taken cell other than those let through (for tests and replanning).
export function pathClear(F, pts, allowPts = []) {
  const allow = new Set(allowPts.map((p) => { const c = cellOf(p); return key(c.x, c.y, c.z); }));
  const R = { F, allow };
  for (let i = 1; i < pts.length; i++) if (!clear(R, pts[i - 1], pts[i])) return false;
  return true;
}

// Where the figure rests in ship build mode, in the ship grid's cells (plan 71, Proposed 3): beside
// the hull, the free ground cell nearest the west side (the tail; the nose is along +x) of its
// footprint at its middle row. The footprint is the welded pieces', so a frame laid beside the hull
// does not move the rest until it is welded; a piece laid on the rest itself moves it one cell on.
// The rest used to be a fixed cell west of a 5 cell grid, nine pieces from a hull in the 13 cell grid.
export function shipRest(pieces, n) {
  const hull = pieces.some((q) => q.welded) ? pieces.filter((q) => q.welded) : pieces;
  if (!hull.length) return { x: Math.floor(n / 2) - 1, y: Math.floor(n / 2) };
  const x0 = Math.min(...hull.map((q) => q.x)), y0 = Math.min(...hull.map((q) => q.y)), y1 = Math.max(...hull.map((q) => q.y));
  const row = Math.floor((y0 + y1) / 2), taken = new Set(pieces.filter((q) => q.z === 0).map((q) => `${q.x},${q.y}`));
  let x = x0 - 1;
  while (taken.has(`${x},${row}`)) x--;
  return { x, y: row };
}
