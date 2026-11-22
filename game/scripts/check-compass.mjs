// Prints where the compass directions land on screen (pixels right and down from the centre) at
// each compass view, which settles the picker's orientation rule (plan 21): a quarter turn right
// of the view moves each stored side one step round N, E, S, W, so E picked at compass 0 and S
// picked at compass 1 land on the same screen side (down-right).
import { createRig, compassAzimuth, COMPASS_ELEVATION, FLAT_FOV } from "../client/render/camera.js";
const rig = createRig(1.5);
for (const k of [0, 1, 2, 3]) {
  rig.set({ centre: { x: 0, y: 0, z: 0 }, az: compassAzimuth(k), el: COMPASS_ELEVATION, halfH: 2, fov: FLAT_FOV }, { animate: false });
  rig.update(0).updateMatrixWorld();
  const o = rig.project(0, 0, 0, 300, 200);
  const where = (dx, dy) => { const q = rig.project(dx, dy, 0, 300, 200); const sx = q[0] - o[0], sy = q[1] - o[1]; return `(${sx.toFixed(0)}, ${sy.toFixed(0)})`; };
  console.log(`compass ${k} az ${compassAzimuth(k)}: N(-y) ${where(0, -1)}  E(+x) ${where(1, 0)}  S(+y) ${where(0, 1)}  W(-x) ${where(-1, 0)}`);
}

// The camera control (plan 71, client/camctl.js): its axes agree with the rig's projection, its needle's angle is
// the view's turn from north at each quarter and through a drag, and north returns it to zero.
import { axisEnds, needleAngle, tapAct, snapElevation, NORTH_AZIMUTH, DEG_PER_PX } from "../client/camctl.js";
import { nearestCompass } from "../client/render/camera.js";
const ELEVATIONS = [-30, -15, 15, 30, 60, 90];
let failed = 0;
const check = (name, ok, detail) => { if (!ok) { failed++; console.log(`FAIL ${name}`, detail ?? ""); } else console.log(`ok   ${name}`); };
check("north is compass view 0", NORTH_AZIMUTH === compassAzimuth(0));
{ let worst = 0;
  for (const az of [45, 75, 135, 200, 225, 315, 359]) for (const el of ELEVATIONS) {
    if (Math.abs(el) === 90) continue;
    rig.set({ centre: { x: 0, y: 0, z: 0 }, az, el, halfH: 2, fov: FLAT_FOV }, { animate: false });
    rig.update(0).updateMatrixWorld();
    const o = rig.project(0, 0, 0, 300, 200), ends = axisEnds(az, el);
    for (const [key, d] of [["e", [1, 0, 0]], ["n", [0, -1, 0]], ["z", [0, 0, 1]]]) {
      const q = rig.project(d[0] * 0.01, d[1] * 0.01, d[2] * 0.01, 300, 200), sx = q[0] - o[0], sy = q[1] - o[1], len = Math.hypot(sx, sy), gl = Math.hypot(ends[key][0], ends[key][1]);
      // Directions on screen agree wherever the axis is not end-on, and the nearer end is the one the rig draws nearer.
      if (len > 1e-3 && gl > 0.05) worst = Math.max(worst, Math.hypot(sx / len - ends[key][0] / gl, sy / len - ends[key][1] / gl));
      if (Math.abs(ends[key][2]) > 0.05 && Math.sign(o[2] - q[2]) !== Math.sign(ends[key][2])) worst = Math.max(worst, 9);
    }
  }
  check("the gizmo's axes point where the rig projects them, the near end nearer", worst < 0.02, worst); }
check("the needle is upright at the north view", needleAngle(compassAzimuth(0)) === 0);
check("the needle's angle is the view's turn at each quarter", [0, 1, 2, 3].every((k) => needleAngle(compassAzimuth(k)) === [0, -90, 180, 90][k]), [0, 1, 2, 3].map((k) => needleAngle(compassAzimuth(k))));
check("the needle follows a drag degree for degree", [1, 17, 44, 90, 133].every((px) => Math.abs(needleAngle(NORTH_AZIMUTH + px * DEG_PER_PX) + px * DEG_PER_PX) < 1e-9 && Math.abs(needleAngle(NORTH_AZIMUTH - px * DEG_PER_PX) - px * DEG_PER_PX) < 1e-9));
check("the needle wraps past a full turn", needleAngle(45 + 720) === 0 && needleAngle(45 - 360 - 90) === 90);
check("north returns the needle to zero from every quarter", [0, 1, 2, 3].every((k) => needleAngle(compassAzimuth((k + ((4 - k) % 4)) % 4)) === 0));
check("a tap right or left of the gizmo's centre turns a quarter that way, above or below tilts", tapAct(20, 3).rotate === 1 && tapAct(-20, 3).rotate === -1 && tapAct(2, -20).tilt === 1 && tapAct(2, 20).tilt === -1);
check("a released drag snaps to the nearest quarter and tilt stop", nearestCompass(75) === 0 && nearestCompass(95) === 1 && snapElevation(40, ELEVATIONS) === 30 && snapElevation(50, ELEVATIONS) === 60);
process.exit(failed ? 1 : 0);
