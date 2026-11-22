// The face view (plan 71, Decision 4): zoomed out at the surface tier's wide end, the faces next to the one the
// ship is on are named where they fall away past each edge, and the face the next stage asks for is outlined in
// chartreuse. Only the body's own faces are shown: the system and the galaxy stay closed until reached (plan 36).
// The geometry is render/faceground.js neighbourFaces; scene.js calls draw each frame the ground is drawn.
import { neighbourFaces } from "./faceground.js";
import { edgeNear, CELL_UNITS } from "../sim/index.js";

// Where in the surface tier's zoom (0 its wide end, 1 its close end) the names are fully drawn and where they are gone.
export const FACE_VIEW_FULL = 0.04, FACE_VIEW_NONE = 0.16;
/** The face view's opacity at a place in the surface tier's zoom. */
export function faceViewAlpha(z) { return Math.min(1, Math.max(0, (FACE_VIEW_NONE - z) / (FACE_VIEW_NONE - FACE_VIEW_FULL))); }
/** A face's name, as the log and the console write it. */
export const faceName = (i) => `FACE ${i}`;

/**
 * The face the next stage asks for, or null. Stage 2 is the home planet's other faces (plan 36): every face but the
 * landing face has Aluminum ore, so until the ship's track has crossed (the goals' cross step), on the home planet,
 * it is the face across the edge nearest the ship. Past the crossing the next stages are orbit and the moon: no face.
 * done: the ship's track (state.goals.tracks[ship.id]); layout and faces: the face the ship is on and the body's table.
 */
export function nextStageFace({ done, home, ship, face, layout, faces }) {
  if (!home || !ship || !layout || done?.cross !== undefined) return null;
  const e = edgeNear(layout, ship.x / CELL_UNITS, ship.y / CELL_UNITS), n = faces[face]?.across[e.k];
  return n == null || n === face ? null : n;
}

// The labels keep clear of the telemetry and the strip at the top, the bar at the bottom and the sides.
const inset = (w, h) => ({ l: 56, r: w - 56, t: Math.round(h * (w < 600 ? 0.34 : 0.22)), b: h - 120 });

/** view: the render view (label, stroke, project, width, height); colours: { name, next }. */
export function createFaceView(view, colours) {
  const labels = new Map();
  const outline = view.stroke({ color: colours.next, max: 12, closed: true });
  outline.show(false);
  let shown = [];
  const hide = () => { for (const l of labels.values()) l.show(false); outline.show(false); shown = []; };
  /**
   * faces: the body's table; face: the one shown; pose: the body's face pose; a: opacity 0 to 1; next: the face the
   * next stage asks for or null; from: the world point the view is centred on (the ship), always on screen.
   */
  function draw({ faces, face, pose, a, next, from }) {
    if (!(a > 0)) { hide(); return; }
    const near = neighbourFaces(faces, face, pose, 0.002), w = view.width, h = view.height, box = inset(w, h);
    const on = ([x, y, z]) => { const [px, py, d] = view.project(x, y, z); return d <= 1 && px >= box.l && px <= box.r && py >= box.t && py <= box.b; };
    const seen = new Set(); shown = [];
    for (const n of near) {
      // The name sits on the ground's plane just past the shared edge (the face itself falls away under it, and seen
      // from the side it can lie behind the ground); when that is off the screen it comes back along the way from
      // the ship to the last point that is on it.
      const out = [n.mid[0] - n.own[0], n.mid[1] - n.own[1]], far = [n.mid[0] + out[0] * 0.14, n.mid[1] + out[1] * 0.14, n.mid[2]];
      const along = (t) => (t <= 1 ? [0, 1, 2].map((i) => from[i] + (n.mid[i] - from[i]) * t) : [0, 1, 2].map((i) => n.mid[i] + (far[i] - n.mid[i]) * (t - 1)));
      let t = 2;
      if (!on(far)) { let lo = 0, hi = 2; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (on(along(m))) lo = m; else hi = m; } t = lo; }
      const at = along(t);
      let l = labels.get(n.face);
      if (!l) { l = view.label(colours.name, 3); l.el.classList.add("face"); labels.set(n.face, l); }
      l.el.style.color = n.face === next ? colours.next : colours.name; l.el.style.opacity = a >= 1 ? "" : String(a);
      l.place(at[0], at[1], at[2], faceName(n.face), 0, "", true); l.show(true);
      seen.add(n.face);
      const [px, py] = view.project(at[0], at[1], at[2]);
      shown.push({ face: n.face, name: faceName(n.face), x: Math.round(px), y: Math.round(py), next: n.face === next, pulled: t < 2 });
    }
    for (const [k, l] of labels) if (!seen.has(k)) l.show(false);
    // The next stage's face is outlined where the solid's own face is; turned away from the camera (its centre on
    // the ground's side of the shared edge on screen), only the edge it is reached across is.
    const target = near.find((n) => n.face === next);
    if (target) {
      const [ax, ay] = view.project(...target.a), [bx, by] = view.project(...target.b), side = ([x, y, z]) => { const [px, py] = view.project(x, y, z); return Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax)); };
      const away = side(target.centre) === side(target.own);
      outline.set(away ? [target.a, target.b] : target.loop); shown.outline = away ? "edge" : "face";
    }
    outline.show(!!target && view.fade(outline, a));
  }
  return { draw, hide, list: () => shown, remove() { for (const l of labels.values()) l.remove(); labels.clear(); outline.remove(); } };
}
