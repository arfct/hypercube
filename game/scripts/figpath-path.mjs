// The welding figure's paths (client/figpath.js): no path passes through a piece, a wall is crossed
// over the top or round the side, a figure ends next to the piece it works on, or as near as the
// pieces allow, and a seeded fuzz of random grids holds the same. Usage: node scripts/figpath-path.mjs
import { createField, reachFrom, standFor, pathTo, track, pathClear, cellOf } from "../client/figpath.js";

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
if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("figure paths hold");
