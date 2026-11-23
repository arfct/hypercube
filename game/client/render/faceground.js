// The surface as a face of the body (plans 16 and 20): the ground outline is the polygon of the
// body's top face, sized so the sim's square map fits inside it, and near the surface the body's
// solid is drawn scaled and turned so that face lies just under the ground, its neighbours falling
// away beyond each edge. Pure geometry here; main.js picks the body and the blend.
import * as THREE from "three";
import { polyData, topFace } from "./polyhedra.js";

const Z = new THREE.Vector3(0, 0, 1);
const PSI_STEPS = 720;
const fits = new Map();

// The fit of a shape's top face round a square of half-width 1 centred on the face's centroid:
// q turns the unit solid so the face points up and its polygon is at the turn that needs the least
// scale; s is that scale (the solid's circumradius per unit of the square's half-width); c is the
// face centroid after the turn (its z is the face's plane distance); poly is the ground outline
// for a square of half-width 1, in the order of the face's loop.
export function faceFit(shape) {
  if (fits.has(shape)) return fits.get(shape);
  const data = polyData(shape), face = data.faces[topFace(data)];
  const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...face.n).normalize(), Z);
  const pts = face.loop.map((p) => new THREE.Vector3(...p).applyQuaternion(align));
  const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  let flat = pts.map((p) => [p.x - c.x, p.y - c.y]);
  let area = 0;
  for (let i = 0; i < flat.length; i++) { const a = flat[i], b = flat[(i + 1) % flat.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) flat = flat.reverse(); // counter-clockwise, so each edge's outward normal is (dy, -dx)
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  let best = { s: Infinity, psi: 0 };
  for (let k = 0; k < PSI_STEPS; k++) {
    const psi = (k / PSI_STEPS) * 2 * Math.PI, cs = Math.cos(psi), sn = Math.sin(psi);
    const rot = flat.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
    let s = 0;
    for (let i = 0; i < rot.length; i++) {
      const a = rot[i], b = rot[(i + 1) % rot.length], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
      const mx = ey / len, my = -ex / len, d = mx * a[0] + my * a[1];
      for (const [qx, qy] of corners) s = Math.max(s, (mx * qx + my * qy) / d);
    }
    if (s < best.s - 1e-9) best = { s, psi };
  }
  const q = new THREE.Quaternion().setFromAxisAngle(Z, best.psi).multiply(align);
  const cTurned = c.clone().applyAxisAngle(Z, best.psi);
  const cs = Math.cos(best.psi), sn = Math.sin(best.psi);
  const poly = flat.map(([x, y]) => [(x * cs - y * sn) * best.s, (x * sn + y * cs) * best.s]);
  const fit = { q, s: best.s, c: cTurned, poly, sides: poly.length };
  fits.set(shape, fit);
  return fit;
}

// Plan 54: the pose of a body's solid with a given face lying flat as the ground, the face's east
// along +x and its north along +y, its area centroid at (cx, cy), `depth` under the ground; R is the
// circumradius in world cells. face is the sim's FaceData (sim/faces.ts), in polyData's frame.
export function facePoseOf(face, cx, cy, R, depth) {
  const e = new THREE.Vector3(...face.east), nr = new THREE.Vector3(...face.north), n = new THREE.Vector3(...face.n);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, nr, n).transpose());
  const c = new THREE.Vector3(...face.c).applyQuaternion(q);
  return { r: R, q, x: cx - c.x * R, y: cy - c.y * R, z: -depth - c.z * R };
}

// The ground outline in world cells for a square of half-width `half` centred on (cx, cy).
export function groundPolygon(shape, cx, cy, half) {
  return faceFit(shape).poly.map(([x, y]) => [cx + x * half, cy + y * half]);
}

// The solid's pose with its top face lying `depth` under the ground at (cx, cy), fitted round the
// square of half-width `half`: the circumradius, the turn and the centre.
export function facePose(shape, cx, cy, half, depth) {
  const fit = faceFit(shape), r = fit.s * half;
  return { r, q: fit.q.clone(), x: cx - fit.c.x * r, y: cy - fit.c.y * r, z: -depth - fit.c.z * r };
}

// The body's pose blended between its standing pose (bottom vertex on the plane at (x, y), spin a,
// circumradius r) and the face pose, by b in [0, 1]: the centre moves linearly, the size
// geometrically and the turn by slerp, so the zoom into the face is one continuous solid.
const _q0 = new THREE.Quaternion(), _v = new THREE.Vector3();
export function blendPose(stand, face, b) {
  // stand.z: the body's centre height (default its radius: standing on its bottom vertex at z 0).
  const z0 = stand.z ?? stand.r;
  if (b <= 0) return { x: stand.x, y: stand.y, z: z0, r: stand.r, q: _q0.setFromAxisAngle(Z, stand.a).clone() };
  const q = new THREE.Quaternion().setFromAxisAngle(Z, stand.a).slerp(face.q, b);
  const r = stand.r * Math.pow(face.r / stand.r, b);
  return { x: stand.x + (face.x - stand.x) * b, y: stand.y + (face.y - stand.y) * b, z: z0 + (face.z - z0) * b, r, q };
}

// How far into the face the view is, from the frame's half-height: 0 at or above `far` (the
// planet tier's mid stop), 1 at or below `near` (its close stop), smoothstepped in log scale.
export function faceBlend(halfH, near, far) {
  if (!(far > near)) return halfH <= near ? 1 : 0;
  const t = Math.min(1, Math.max(0, Math.log(far / halfH) / Math.log(far / near)));
  return t * t * (3 - 2 * t);
}

// Plan 72, the lift-off: the blend as a function of the ship's height h (0 on the ground, 1 in orbit), not of the
// zoom. The height puts the frame between the half-height the ship left at (h0) and orbit's (h1), geometrically,
// and the blend is the face's at that frame; so the face sinks into the solid as the ship climbs, by the one number
// the view pulls out by, and never rises on the way up (h1 >= h0 on a launch).
export function liftBlend(h, h0, h1, near, far) {
  const k = Math.min(1, Math.max(0, h));
  return faceBlend(h0 > 0 && h1 > 0 ? h0 * (h1 / h0) ** k : h1, near, far);
}

// A point of the solid (in its own frame, circumradius 1) where a pose puts it, in world cells.
export function posePoint(pose, p) {
  _v.set(p[0], p[1], p[2]).applyQuaternion(pose.q).multiplyScalar(pose.r);
  return [_v.x + pose.x, _v.y + pose.y, _v.z + pose.z];
}

// Plan 71, the face view: the faces across each edge of face i, placed by the body's face pose (facePoseOf), so each
// lies where the solid's own face is drawn, falling away beyond its edge. faces is the sim's table (facesOf).
// Each: face, its index; edge, the edge of face i it lies across; a, b and mid, that edge's ends and middle on the
// ground; own, face i's centroid; centre, its area centroid; loop, its corners; all in world cells. lift moves the loop off the solid along the face's normal
// (in circumradii), so an outline drawn on it does not fight the solid's own edges.
export function neighbourFaces(faces, i, pose, lift = 0) {
  const F = faces[i], seen = new Set(), out = [];
  const tf = (p, n = null) => { _v.set(p[0], p[1], p[2]); if (n) _v.addScaledVector(new THREE.Vector3(n[0], n[1], n[2]), lift); _v.applyQuaternion(pose.q).multiplyScalar(pose.r); return [_v.x + pose.x, _v.y + pose.y, _v.z + pose.z]; };
  const own = tf(F.c);
  F.across.forEach((n, k) => {
    if (n == null || n === i || seen.has(n) || !faces[n]) return;
    seen.add(n);
    const N = faces[n], a = tf(F.loop[k]), b = tf(F.loop[(k + 1) % F.loop.length]);
    out.push({ face: n, edge: k, a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], own, centre: tf(N.c), loop: N.loop.map((q) => tf(q, N.n)) });
  });
  return out;
}
