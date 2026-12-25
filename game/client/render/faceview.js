// The face view (plan 71, Decision 4): zoomed out at the surface tier's wide end, the faces next to the one the
// ship is on each carry their Roman numeral at the centre of what shows of them, and the face the next stage asks for is outlined in
// chartreuse. Only the body's own faces are shown: the system and the galaxy stay closed until reached (plan 36).
// The geometry is render/faceground.js neighbourFaces; scene.js calls draw each frame the ground is drawn.
import { neighbourFaces, posePoint } from "./faceground.js";
import { edgeNear, faceNumeral, CELL_UNITS } from "../sim/index.js";

// Where in the surface tier's zoom (0 its wide end, 1 its close end) the names are fully drawn and where they are gone.
export const FACE_VIEW_FULL = 0.04, FACE_VIEW_NONE = 0.16;
/** The face view's opacity at a place in the surface tier's zoom. */
export function faceViewAlpha(z) { return Math.min(1, Math.max(0, (FACE_VIEW_NONE - z) / (FACE_VIEW_NONE - FACE_VIEW_FULL))); }

const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const areaOf = (P) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
// The part of a convex polygon inside a box ({ l, r, t, b }).
function clip(P, { l, r, t, b }) {
  for (const [k, at, sign] of [[0, l, 1], [0, r, -1], [1, t, 1], [1, b, -1]]) {
    P = P.flatMap((p, i) => {
      const q = P[(i + 1) % P.length], dp = (p[k] - at) * sign, dq = (q[k] - at) * sign, out = dp >= 0 ? [p] : [];
      if ((dp >= 0) !== (dq >= 0)) { const u = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]); }
      return out;
    });
  }
  return P;
}
/** The centre of the part of a convex screen polygon inside a box, or null when it is nearer than `room` pixels to a side. */
export function visibleCentre(loop, box, room = 0) {
  const P = clip(loop, box), A = P.length > 2 ? areaOf(P) : 0;
  if (Math.abs(A) < 1) return null;
  const c = [0, 0];
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], w = (a[0] * b[1] - b[0] * a[1]) / (6 * A); c[0] += (a[0] + b[0]) * w; c[1] += (a[1] + b[1]) * w; });
  const near = Math.min(...P.map((a, i) => { const b = P[(i + 1) % P.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); return d < 1e-6 ? Infinity : Math.abs(cross(a, b, c)) / d; }));
  return near >= room ? c : null;
}
// A numeral stands this far, in CSS pixels, from the sides of what shows of its face, or is not drawn.
const ROOM_PX = 10;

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
   * next stage asks for or null.
   */
  function draw({ faces, face, pose, a, next }) {
    if (!(a > 0)) { hide(); return; }
    const near = neighbourFaces(faces, face, pose, 0.002), w = view.width, h = view.height, box = inset(w, h);
    const seen = new Set(); shown = [];
    // A face turned away from the camera runs the other way round on screen from the ground's own face: no numeral.
    const px = (loop) => loop.map((q) => view.project(...q)), ground = Math.sign(areaOf(px(faces[face].loop.map((q) => posePoint(pose, q)))));
    for (const n of near) {
      const loop = px(n.loop), at = loop.every((q) => q[2] <= 1) && Math.sign(areaOf(loop)) === ground ? visibleCentre(loop, box, ROOM_PX) : null;
      if (!at) continue;
      let l = labels.get(n.face);
      if (!l) { l = view.label(colours.name, 3); l.el.classList.add("face"); labels.set(n.face, l); }
      l.el.style.color = n.face === next ? colours.next : colours.name; l.el.style.opacity = a >= 1 ? "" : String(a);
      const name = faceNumeral(n.face);
      l.show(true); l.placeAt(at[0], at[1], name, 0, "", true);
      seen.add(n.face);
      shown.push({ face: n.face, name, x: Math.round(at[0]), y: Math.round(at[1]), next: n.face === next, loop: loop.map((q) => [Math.round(q[0]), Math.round(q[1])]) });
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
