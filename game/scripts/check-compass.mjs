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
