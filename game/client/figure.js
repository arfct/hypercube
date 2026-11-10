// The welding and mining figure's model and its walk (plan 14), shared by the game client and the figure check.
import { C } from "./render/index.js";

// The figure (plan 14, point 7): Bolo's builder in blocks each a sixth of a small cube, so an
// eighteenth of a cell: a head over a bar of three, a body, two feet with a gap between. The page's
// palette has no red, so the head takes pink; the rest is chartreuse. Facing +x, centred on the origin.
export const B = 1 / 18;
// The builder and the miner are one figure at one size everywhere: FIGURE_HEIGHT_SHIP_BLOCKS of the
// plane's ship block tall (its feet to the top of its head, 4 B in the model), on a base's grid, on
// the ship's grid and on the ground at every zoom. figureScale(block) is the scale for a ship block of
// `block` world units; the load on its back is in the same model units, so it keeps its proportion.
export const FIGURE_HEIGHT = 4 * B, FIGURE_HEIGHT_SHIP_BLOCKS = 1;
export const figureScale = (block) => (FIGURE_HEIGHT_SHIP_BLOCKS * block) / FIGURE_HEIGHT;
// The walk (a waddle): `phase` runs 0 to 1 over one stride. The feet swing forward and back in turn,
// each lifted on its forward swing; the arms (the bar's ends) swing against the foot on their side;
// the body bobs up twice a stride and sways toward the foot it stands on. Phase 0 is standing still.
export function figureModel(phase = 0) {
  const a = phase * 2 * Math.PI, sw = Math.sin(a), bob = Math.abs(sw) * 0.35 * B, sway = Math.cos(a) * 0.2 * B;
  const block = (i, k, color, dx = 0, dz = 0, dy = 0) => ({ kind: "box", x: -B / 2 + dx, y: (i - 1.5) * B + dy, z: k * B + dz, w: B, d: B, h: B, color });
  const stride = 0.9 * B, lift = 0.5 * B, arm = 0.8 * B;
  return [
    block(0, 0, C.FLAG, sw * stride, Math.max(0, sw) * lift), block(2, 0, C.FLAG, -sw * stride, Math.max(0, -sw) * lift),
    block(1, 1, C.FLAG, 0, bob, sway),
    block(0, 2, C.FLAG, -sw * arm, bob + Math.abs(sw) * 0.25 * B, sway), block(1, 2, C.FLAG, 0, bob, sway), block(2, 2, C.FLAG, sw * arm, bob + Math.abs(sw) * 0.25 * B, sway),
    block(1, 3, C.PINK, 0, bob, sway),
  ];
}
// One stride is FIGURE_STRIDE of the figure's heights of travel (each foot swings 0.9 B either way, so
// the feet do not slide), drawn in WALK_POSES poses; `moved` is in figure heights. A station is
// rebuilt only when its pose changes. A figure that stops settles back to standing.
const FIGURE_STRIDE = (4 * 0.9 * B) / FIGURE_HEIGHT, WALK_POSES = 8;
export function walkFigure(st, w, moved, dt) {
  if (moved > 1e-4) w.phase = (w.phase + moved / FIGURE_STRIDE) % 1;
  else if (w.phase) { const to = w.phase < 0.25 ? 0 : w.phase < 0.75 ? 0.5 : 1; w.phase += Math.sign(to - w.phase) * Math.min(Math.abs(to - w.phase), dt * 2); if (Math.abs(w.phase - to) < 1e-3) w.phase = to % 1; }
  const pose = Math.round(w.phase * WALK_POSES) % WALK_POSES;
  if (pose !== w.pose) { w.pose = pose; st.set(figureModel(pose / WALK_POSES)); }
}
