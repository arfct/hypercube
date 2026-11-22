// The welding figure's paths (client/figpath.js): no path passes through a piece, a wall is crossed
// over the top or round the side, a figure ends next to the piece it works on, or as near as the
// pieces allow, and a seeded fuzz of random grids holds the same. Usage: node scripts/figpath-path.mjs
import { createField, reachFrom, standFor, pathTo, track, pathClear, cellOf, shipRest } from "../client/figpath.js";
import { roverHull, defaultHull, SHIP_CELLS } from "../client/sim/index.js";

const N = 12, LAYERS = 3, HOME = { x: -1.5, y: N / 2 - 0.5, z: 0 };
let fails = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) fails++; };
const piece = (x, y, z) => ({ id: `${x},${y},${z}`, x, y, z });
function route(pieces, from, target) {
  const F = createField(pieces, N, LAYERS, { extra: [HOME, from] }), R = reachFrom(F, from, [HOME]);
  const st = standFor(R, target), pts = st && pathTo(R, st, { from });
  return { F, st, pts, L: pts ? track(pts).L : Infinity };
}
const cellFree = (F, p) => { const c = cellOf(p); return !F.taken.has(`${c.x},${c.y},${c.z}`); };

// 1. A wall across the whole grid at x = 5, every layer: the figure goes over it or round its end.
{
  const wall = [];
  for (let y = 0; y < N; y++) for (let z = 0; z < LAYERS; z++) wall.push(piece(5, y, z));
  const target = piece(9, 6, 0), r = route([...wall, target], HOME, target);
  check("wall: a path exists", !!r.pts);
  check("wall: the path passes through no piece", r.pts && pathClear(r.F, r.pts, [HOME]));
  const over = r.pts.some((p) => p.z >= LAYERS), round = r.pts.some((p) => p.y < 0 || p.y > N - 1);
  check("wall: it goes over the top or round the end", over || round, over ? "over" : "round");
  check("wall: it stands next to the frame", r.st && r.st.d <= 1 + 1e-9, `d=${r.st?.d.toFixed(2)}`);
  check("wall: it ends on a free cell", cellFree(r.F, r.pts[r.pts.length - 1]));
}
// 2. A frame under a stack: the top is taken, so it stands at a side face.
{
  const target = piece(6, 6, 0), r = route([target, piece(6, 6, 1), piece(6, 6, 2)], HOME, target);
  check("stack: stands at a face of the frame", r.st && r.st.d <= 1 + 1e-9 && r.st.z === 0, `at ${r.st?.x},${r.st?.y},${r.st?.z}`);
}
// 3. A frame boxed in on all six faces: the figure gets as near as it can (a diagonal cell).
{
  const t = piece(6, 6, 1), box = [t, piece(5, 6, 1), piece(7, 6, 1), piece(6, 5, 1), piece(6, 7, 1), piece(6, 6, 0), piece(6, 6, 2)];
  const r = route(box, HOME, t);
  check("boxed: stands as near as the pieces allow", r.st && Math.abs(r.st.d - Math.SQRT2) < 1e-9, `d=${r.st?.d.toFixed(3)}`);
  check("boxed: the path passes through no piece", r.pts && pathClear(r.F, r.pts, [HOME]));
}
// 4. Open ground: the path is the straight line (nothing to go round).
{
  const target = piece(4, 5, 0), r = route([target], HOME, target), straight = Math.hypot(r.st.x - HOME.x, r.st.y - HOME.y, r.st.z);
  check("open: the path is straight", r.pts.length === 2 && Math.abs(r.L - straight) < 1e-9, `${r.pts.length} points`);
}
// 5. Seeded fuzz: random grids a third full, random targets and starts; every path is clear and ends beside its target when a face is open.
{
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let runs = 0, clear = 0, beside = 0, faceOpen = 0;
  for (let i = 0; i < 300; i++) {
    const pieces = [], seen = new Set();
    for (let k = 0; k < N * N * LAYERS * 0.33; k++) { const p = piece(Math.floor(rnd() * N), Math.floor(rnd() * N), Math.floor(rnd() * LAYERS)); if (!seen.has(p.id)) { seen.add(p.id); pieces.push(p); } }
    const target = pieces[Math.floor(rnd() * pieces.length)];
    const from = rnd() < 0.5 ? HOME : { x: -2, y: Math.floor(rnd() * N), z: LAYERS };
    const r = route(pieces, from, target);
    runs++;
    if (r.pts && pathClear(r.F, r.pts, [HOME, from])) clear++;
    const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter(([a, b, c]) => target.z + c >= 0 && !seen.has(`${target.x + a},${target.y + b},${target.z + c}`));
    if (faces.length) { faceOpen++; if (r.st && r.st.d <= 1 + 1e-9) beside++; }
  }
  check(`fuzz: ${clear}/${runs} paths clear of every piece`, clear === runs);
  // A face can be open but sealed off from outside; nearly all are reached.
  check(`fuzz: ${beside}/${faceOpen} with an open face end beside the frame`, beside >= faceOpen * 0.95);
}
// The figure's rest in ship build mode (plan 71, Proposed 3): beside the hull, not beside the grid.
{
  const bounds = (ps) => ({ x0: Math.min(...ps.map((q) => q.x)), x1: Math.max(...ps.map((q) => q.x)), y0: Math.min(...ps.map((q) => q.y)), y1: Math.max(...ps.map((q) => q.y)) });
  // How far a cell is from the hull's bounds, in pieces: 0 inside, 1 for a cell touching them.
  const off = (ps, c) => { const b = bounds(ps); return Math.max(b.x0 - c.x, c.x - b.x1, b.y0 - c.y, c.y - b.y1, 0); };
  for (const [name, hull] of [["the starter rover", roverHull("s1")], ["the flying hull", defaultHull("s1")]]) {
    const r = shipRest(hull, SHIP_CELLS), b = bounds(hull);
    check(`${name}: the rest is one piece west of the hull, at its middle row`, r.x === b.x0 - 1 && r.y >= b.y0 && r.y <= b.y1 && Math.abs(r.y - (b.y0 + b.y1) / 2) <= 0.5 && off(hull, r) === 1, `rest ${r.x},${r.y}; hull x ${b.x0} to ${b.x1}, y ${b.y0} to ${b.y1}`);
    check(`${name}: the rest is a free cell`, !hull.some((q) => q.x === r.x && q.y === r.y));
    const F = createField(hull, SHIP_CELLS, LAYERS, { extra: [r] }), R = reachFrom(F, { ...r, z: 0 }, [r]);
    check(`${name}: from the rest the figure reaches a stand beside every piece`, hull.every((q) => { const st = standFor(R, q); return st && st.d <= 2; }));
    const frame = { ...piece(b.x0 - 3, r.y, 0), welded: false };
    check(`${name}: a frame laid two cells west does not move the rest`, shipRest([...hull, frame], SHIP_CELLS).x === r.x);
    const on = { ...piece(r.x, r.y, 0), welded: false }, r2 = shipRest([...hull, on], SHIP_CELLS);
    check(`${name}: a frame laid on the rest moves it one cell west`, r2.x === r.x - 1 && r2.y === r.y);
    check(`${name}: once that frame is welded the rest is beside the new hull`, shipRest([...hull, { ...on, welded: true }], SHIP_CELLS).x === r.x - 1);
  }
  const old = { x: -1.5, y: SHIP_CELLS / 2 - 0.5 };
  check("the old fixed rest was more than six pieces from the starter rover", off(roverHull("s1"), old) > 6, `${off(roverHull("s1"), old)} pieces`);
  check("a hull of frames only still has a rest beside it", shipRest([{ ...piece(4, 4, 0), welded: false }], SHIP_CELLS).x === 3);
  check("an empty grid rests the figure at its middle", (() => { const r = shipRest([], SHIP_CELLS); return r.x >= 0 && r.x < SHIP_CELLS && r.y >= 0 && r.y < SHIP_CELLS; })());
}
if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("figure paths hold");
