// The edge markers' geometry, the cursor's cases and the range's line (plan 71, workstream F): client/markers.js
// and client/pointer.js, without a browser.
import { edgePoint, markerAt, clearOf, clearOfBoth, shortName, stoppedByRange, RANGE_LINE, MARKER_HALF } from "../client/markers.js";
import { cursorFor, HOVER_NAMED } from "../client/pointer.js";
import { createRig, compassAzimuth, FLAT_FOV } from "../client/render/camera.js";
const ELEVATIONS = [-30, -15, 15, 30, 60, 90];
import { RANGE, CELL_UNITS } from "../client/sim/index.js";
let failed = 0;
const check = (name, ok, detail) => { if (!ok) { failed++; console.log(`FAIL ${name}`, detail ?? ""); } else console.log(`ok   ${name}`); };

const rect = { l: 0, t: 80, r: 1280, b: 740 };
{ const p = edgePoint({ x: 640, y: 400 }, 1, 0, rect, 22); check("a ray right leaves at the right edge, inset", p.edge === "r" && p.x === 1258 && p.y === 400, p); }
{ const p = edgePoint({ x: 640, y: 400 }, -3, -1, rect, 22); check("a shallow ray up-left leaves at the left edge on its line", p.edge === "l" && p.x === 22 && Math.abs(p.y - (400 - 618 / 3)) < 1e-9, p); }
{ const p = edgePoint({ x: 640, y: 400 }, 0.1, -1, rect, 22); check("a steep ray up leaves at the top edge", p.edge === "t" && p.y === 102, p); }
check("no direction gives no point", edgePoint({ x: 640, y: 400 }, 0, 0, rect, 22) === null);
{ const p = edgePoint({ x: 640, y: 20 }, 0, 1, rect, 22); check("a centre under the readouts is pulled inside first", p.edge === "b" && p.y === 718 && p.x === 640, p); }

// Against the real camera at each quarter and tilt: a thing on screen has no marker; a thing off it has one at
// the edge, on the line from the centre to it when it is in front of the camera, and on its side always.
const W = 1280, H = 800, rig = createRig(W / H);
let on = 0, off = 0, worstEdge = 0, worstLine = 0, wrongSide = 0, missing = 0;
for (const k of [0, 1, 2, 3]) for (const el of ELEVATIONS) for (const halfH of [0.3, 2]) {
  rig.set({ centre: { x: 5, y: -3, z: 0 }, az: compassAzimuth(k), el, halfH, fov: FLAT_FOV }, { animate: false });
  rig.update(0).updateMatrixWorld();
  const project = (x, y, z) => rig.project(x, y, z, W, H), centre = { x: 5, y: -3, z: 0 }, o = project(5, -3, 0);
  for (let a = 0; a < 360; a += 15) for (const d of [0.2, 3, 40]) {
    const t = { x: 5 + Math.cos((a * Math.PI) / 180) * d * halfH, y: -3 + Math.sin((a * Math.PI) / 180) * d * halfH, z: 0 };
    const q = project(t.x, t.y, t.z), inFront = Math.abs(q[2]) <= 1, held = inFront && q[0] >= rect.l && q[0] <= rect.r && q[1] >= rect.t && q[1] <= rect.b;
    const m = markerAt(project, centre, t, rect);
    if (held) { on++; if (m) missing++; continue; }
    off++;
    if (!m) { missing++; continue; }
    worstEdge = Math.max(worstEdge, Math.min(m.x - rect.l, rect.r - m.x, m.y - rect.t, rect.b - m.y));
    if (Math.min(m.x - rect.l, rect.r - m.x, m.y - rect.t, rect.b - m.y) < MARKER_HALF - 1e-6) worstEdge = 99;
    // A nearby point toward the target, always in front of the camera, gives the side the marker must be on.
    const near = project(centre.x + (t.x - centre.x) * 1e-3, centre.y + (t.y - centre.y) * 1e-3, 0), sx = near[0] - o[0], sy = near[1] - o[1];
    if (sx * (m.x - o[0]) + sy * (m.y - o[1]) <= 0) wrongSide++;
    if (inFront) { const dx = q[0] - o[0], dy = q[1] - o[1]; worstLine = Math.max(worstLine, Math.abs(dx * (m.y - o[1]) - dy * (m.x - o[0])) / Math.hypot(dx, dy)); }
  }
}
check("a thing the screen holds has no marker, and every thing off it has one", on > 100 && off > 100 && missing === 0, { on, off, missing });
check("each marker stands 22 px inside the free view's edge", Math.abs(worstEdge - MARKER_HALF) < 1e-6, worstEdge);
check("each marker is on the line from the view's centre to its thing", worstLine < 2, worstLine);
check("a thing behind the camera is still pointed at on its own side", wrongSide === 0, wrongSide);

{ const block = { l: 1100, t: 80, r: 1280, b: 220 }, a = clearOf({ x: 1200, y: 102, edge: "t", angle: -60 }, block), b = clearOf({ x: 1258, y: 150, edge: "r", angle: -10 }, block), c = clearOf({ x: 600, y: 102, edge: "t", angle: -90 }, block);
  const clear = (m) => m.x + MARKER_HALF <= block.l || m.y - MARKER_HALF >= block.b;
  check("a marker under the camera control slides clear of it along its edge", clear(a) && a.y === 102 && clear(b) && b.x === 1258 && c.x === 600, { a, b, c }); }
{ const cam = { l: 1106, t: 56, r: 1274, b: 180 }, strip = { l: 0, t: 76, r: 453, b: 133 }, a = clearOfBoth({ x: 91, y: 107, edge: "t", angle: -150 }, cam, strip), b = clearOfBoth({ x: 22, y: 100, edge: "l", angle: 170 }, cam, strip), c = clearOfBoth({ x: 700, y: 107, edge: "t", angle: -90 }, cam, strip);
  check("a marker under the guide strip slides to its right along the top, or under it on the left edge", a.x - MARKER_HALF >= strip.r && a.y === 107 && b.y - MARKER_HALF >= strip.b && b.x === 22 && c.x === 700, { a, b, c });
  // A phone: the strip and the control leave no room between them, so the marker goes under both.
  const pc = { l: 216, t: 126, r: 384, b: 250 }, ps = { l: 0, t: 125, r: 212, b: 280 }, d = clearOfBoth({ x: 150, y: 147, edge: "t", angle: -90 }, pc, ps);
  check("with no room between the strip and the control the marker sits under both", d.y - MARKER_HALF >= Math.max(pc.b, ps.b) && d.x === 150, d); }
check("a marker's name is short and upper case", shortName("Tharsis Deep Station") === "THARSIS DEEP" && shortName("ab") === "AB" && shortName("") === "");

// The cursor's cases.
check("grab over ground a drag pans", cursorFor({}) === "grab");
check("grabbing while a drag pans, in build mode too", cursorFor({ gesture: "pan" }) === "grabbing" && cursorFor({ gesture: "pan", editing: true, tool: "delete" }) === "grabbing");
check("pointer over a thing a click selects", cursorFor({ hit: true }) === "pointer" && cursorFor({ hit: true, pilotOn: true }) === "pointer");
check("crosshair in build mode, the Delete and Select tools keeping theirs", cursorFor({ editing: true }) === "crosshair" && cursorFor({ editing: true, hit: true }) === "crosshair" && cursorFor({ editing: true, tool: "delete" }) === "not-allowed" && cursorFor({ editing: true, tool: "select" }) === "pointer");
check("no grab where a drag steers", cursorFor({ pilotOn: true }) === "default" && cursorFor({ gesture: "boost" }) === "default");
check("a hover names fields, samples, bases and ships", ["field", "sample", "structure", "ship"].every((k) => HOVER_NAMED.includes(k)) && !HOVER_NAMED.includes("planet"));

// The range's line: only a ship pushing forward, stopped, with range ahead.
{ const ground = (x, y) => (x >= 10 ? RANGE : 0), blocked = (x, y) => ground(x, y) !== 0, at = (cx, o = {}) => ({ surface: "p", x: cx * CELL_UNITS, y: 5.5 * CELL_UNITS, heading: 0, speed: 0, drive: { accel: 1, turn: 0 }, ...o });
  check("a ship pushing into a range is held by it", stoppedByRange(at(9.8), ground, blocked, CELL_UNITS) === true);
  check("a ship sliding along a range it pushes into is held by it", stoppedByRange(at(9.8, { heading: 1.2, speed: 9 }), ground, blocked, CELL_UNITS) === true);
  check("a ship coasting, parked, or pushing away or along is not", !stoppedByRange(at(9.8, { drive: { accel: 0, turn: 0 } }), ground, blocked, CELL_UNITS) && !stoppedByRange(at(9.8, { drive: null }), ground, blocked, CELL_UNITS) && !stoppedByRange(at(9.8, { heading: Math.PI }), ground, blocked, CELL_UNITS) && !stoppedByRange(at(9.8, { heading: Math.PI / 2 }), ground, blocked, CELL_UNITS) && !stoppedByRange(at(9.8, { pad: "x" }), ground, blocked, CELL_UNITS) );
  check("a ship a Flight engine Mk2 flies over the range is not; a lesser one in flight is", !stoppedByRange(at(9.8, { mode: "fly" }), ground, () => false, CELL_UNITS) && stoppedByRange(at(9.8, { mode: "fly" }), ground, blocked, CELL_UNITS));
  check("a ship half a cell short of a range, or in open ground, is not", !stoppedByRange(at(9.5), ground, blocked, CELL_UNITS) && !stoppedByRange(at(4.5), ground, blocked, CELL_UNITS));
  check("the line names the Flight engine Mk2", RANGE_LINE === "THE RANGE: A FLIGHT ENGINE MK2 FLIES OVER IT"); }
console.log(failed ? `\n${failed} FAILED` : "\nmarkers-path: all passed");
process.exit(failed ? 1 : 0);
