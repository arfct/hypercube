// Build-grid frames (client/frame.js, plan 59's amendment): a ship's grid on a surface turns with its
// heading, so cell -> world -> cell must round-trip at any heading, a pointer ray through a cell's
// centre must pick that cell on the turned grid, and the view quarter must follow the heading.
// Usage: node scripts/frame-path.mjs
import { gridFrame, axisFrame, cellToWorld, worldToCell, rayToCells, gridQuarter } from "../client/frame.js";
import { walkCells } from "../client/cells.js";

let failures = 0;
const check = (label, ok) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}`); };
const near = (a, b, e = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < e);
const HEADINGS = [0, 0.3, Math.PI / 4, 1, Math.PI / 2, 2.2, Math.PI, -0.7, 5.9];

// Round trips, and the pivot maps to the ship's point.
let trips = true, pivots = true, sizes = true;
for (const rot of HEADINGS) {
  const f = gridFrame({ cx: 103.25, cy: -41.5, px: 3, py: 2.5, step: 1 / 3, rot, n: 6 });
  if (!near(cellToWorld(f, 3, 2.5, 0), [103.25, -41.5, 0])) pivots = false;
  for (const c of [[0, 0, 0], [5.5, 0.25, 2], [2, 4, 1], [-1, 7, 0.5]]) if (!near(worldToCell(f, ...cellToWorld(f, ...c)), c)) trips = false;
  // A cell's edge stays one step long whatever the heading.
  const a = cellToWorld(f, 1, 1), b = cellToWorld(f, 2, 1);
  if (Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - f.step) > 1e-12) sizes = false;
  // (ox, oy) is cell (0, 0)'s corner, as the drawn groups are placed.
  if (!near([f.ox, f.oy], cellToWorld(f, 0, 0).slice(0, 2))) pivots = false;
}
check("cell -> world -> cell round-trips at nine headings", trips);
check("the pivot lands on the ship's point and (ox, oy) on cell (0, 0)", pivots);
check("a cell keeps its size at every heading", sizes);

// The +x axis of the grid (the nose) points along the heading.
{
  const rot = 1.1, f = gridFrame({ cx: 0, cy: 0, px: 0, py: 0, step: 1, rot, n: 6 }), [x, y] = cellToWorld(f, 1, 0);
  check("the grid's +x (the nose) points along the heading", Math.abs(Math.atan2(y, x) - rot) < 1e-12);
}

// An axis-aligned frame is today's: ox + x * step.
{
  const f = axisFrame(10, 20, 0.5, 12);
  check("an axis-aligned frame keeps ox + x * step", near(cellToWorld(f, 3, 4, 2), [11.5, 22, 1]) && f.rot === 0);
}

// Picking: a ray from a camera above at 30 degrees through a cell's top-face centre hits that cell on a turned grid.
let picks = 0, picked = 0;
for (const rot of HEADINGS) {
  const f = gridFrame({ cx: 50, cy: 50, px: 3, py: 3, step: 0.25, rot, n: 6 });
  for (const [cx, cy] of [[0, 0], [2, 3], [5, 5], [4, 1]]) {
    const occupied = (x, y, z) => x === cx && y === cy && z === 0;
    const [tx, ty, tz] = cellToWorld(f, cx + 0.5, cy + 0.5, 1); // the top face's centre
    for (const az of [45, 135, 225, 315, 80]) {
      const a = (az * Math.PI) / 180, el = Math.PI / 6, d = [-Math.cos(a) * Math.cos(el), -Math.sin(a) * Math.cos(el), -Math.sin(el)];
      const ray = { ox: tx - d[0] * 40, oy: ty - d[1] * 40, oz: tz - d[2] * 40, dx: d[0], dy: d[1], dz: d[2] };
      const { hit, attach } = walkCells(rayToCells(f, ray), [6, 6, 3], occupied);
      picks++; if (hit && hit[0] === cx && hit[1] === cy && hit[2] === 0 && attach && attach[2] === 1) picked++;
    }
  }
}
check(`a ray to a block's top picks it and attaches above it on a turned grid (${picked}/${picks})`, picked === picks);

// The view quarter relative to the grid: the compass on an unturned grid, turned back by the heading.
{
  const f0 = axisFrame(0, 0, 1, 6), quarters = [45, 135, 225, 315].map((az) => gridQuarter(f0, az));
  check("an unturned grid's quarter is the compass", quarters.join() === "0,1,2,3");
  const f90 = gridFrame({ cx: 0, cy: 0, step: 1, rot: Math.PI / 2, n: 6 });
  check("a grid turned a quarter left reads the camera a quarter back", gridQuarter(f90, 135) === 0 && gridQuarter(f90, 45) === 3);
  const f30 = gridFrame({ cx: 0, cy: 0, step: 1, rot: (30 * Math.PI) / 180, n: 6 });
  check("a 30 degree heading keeps the nearest quarter", gridQuarter(f30, 45) === 0 && gridQuarter(f30, 135) === 1);
}
if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("frame-path: all checks passed");
