// Two cameras standing at the same distance from the centre, so a projection switch is a pure
// rotation (size.fyi's scene.ts): an orthographic camera for the compass views (azimuth 45 + k
// times 90 degrees, elevation 30, which gives the page's 2:1 tile) and the from-below view, and a
// perspective camera (vertical fov 40) for piloting. A switch between projections is size.fyi's
// morph: distance and the frame half-height are interpolated and the lens follows, fov = 2
// atan(halfH / d), dollying 50x toward the orthographic limit, so every frame of the transition
// is a real perspective projection; the cameras swap at the end. A turn between compass views
// is a cut (plan 20, proposal 2).
import * as THREE from "three";

export const VIEW_FOV = 40;
export const ORTHO_DOLLY = 50;
export const COMPASS_ELEVATION = 30;
export const BELOW_ELEVATION = -30;
export const PILOT_ELEVATION = 60;
export const MORPH_MS = 500;
const TAN_HALF_FOV = Math.tan((VIEW_FOV / 2) * Math.PI / 180);

export const compassAzimuth = (k) => 45 + 90 * (((k % 4) + 4) % 4);
// The compass view whose azimuth is nearest the given one.
export function nearestCompass(az) { return (Math.round((az - 45) / 90) % 4 + 4) % 4; }

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// size.fyi interpolates 1/distance and the half-height linearly, which suits two frames holding
// the same content. The game's switch also zooms about 10x (sector to ship), and with linear
// steps the lens would pass through 85 degrees mid-way; interpolating both geometrically keeps
// fov = 2 atan(halfH / d) monotonic, from under a degree to VIEW_FOV, and the zoom rate even.
function morphStep(m, e) {
  const dist = m.fromDist * (m.toDist / m.fromDist) ** e;
  const halfH = m.fromHalfH * (m.toHalfH / m.fromHalfH) ** e;
  return { dist, halfH, fovDeg: (2 * Math.atan(halfH / dist) * 180) / Math.PI };
}
const lerpAngle = (a, b, e) => { let d = ((b - a + 540) % 360) - 180; return a + d * e; };
// The page's projection puts +x down-right and +y down-left on screen, a mirror of a right-handed
// frame seen from +x+y, so the scene is scaled by -1 in y (index.js) and every game coordinate
// crossing into Three space negates y here. Azimuths and centres are given in game coordinates.
const dirOf = (az, el, out) => { const a = (az * Math.PI) / 180, l = (el * Math.PI) / 180; return out.set(Math.cos(a) * Math.cos(l), -Math.sin(a) * Math.cos(l), Math.sin(l)); };

// A pose: {centre: Vector3, az, el (degrees), halfH (world units of frame half-height), ortho}.
export function createRig(aspect) {
  const persp = new THREE.PerspectiveCamera(VIEW_FOV, aspect, 0.05, 1e6);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 1e6);
  persp.up.set(0, 0, 1); ortho.up.set(0, 0, 1);
  let camera = ortho, pose = { centre: new THREE.Vector3(), az: 45, el: COMPASS_ELEVATION, halfH: 10, ortho: true };
  let morph = null;
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const _dir = new THREE.Vector3(), _centre = new THREE.Vector3();

  function place(cam, p, dist) {
    _centre.set(p.centre.x, -p.centre.y, p.centre.z);
    cam.position.copy(_centre).addScaledVector(dirOf(p.az, p.el, _dir), dist);
    cam.lookAt(_centre);
  }
  function applyOrtho(p) {
    const dist = p.halfH / TAN_HALF_FOV;
    place(ortho, p, dist);
    ortho.top = p.halfH; ortho.bottom = -p.halfH; ortho.right = p.halfH * aspect; ortho.left = -ortho.right;
    ortho.near = 0.001; ortho.far = dist * 3; ortho.updateProjectionMatrix();
    camera = ortho;
  }
  function applyPersp(p, dist, fov) {
    place(persp, p, dist);
    persp.aspect = aspect; persp.fov = fov; persp.near = Math.max(0.02, dist * 0.002); persp.far = dist * 4; persp.updateProjectionMatrix();
    camera = persp;
  }
  function apply(p) { if (p.ortho) applyOrtho(p); else applyPersp(p, p.halfH / TAN_HALF_FOV, VIEW_FOV); }

  // Sets the pose now. A change of projection animates (unless reduced motion); anything else cuts.
  function set(next, { animate = true } = {}) {
    const from = pose;
    pose = { centre: new THREE.Vector3(next.centre.x, next.centre.y, next.centre.z || 0), az: next.az, el: next.el, halfH: next.halfH, ortho: next.ortho };
    if (animate && !reduced && from.ortho !== next.ortho) {
      const fromNear = from.halfH / TAN_HALF_FOV, toNear = next.halfH / TAN_HALF_FOV;
      morph = {
        from, start: performance.now(),
        fromDist: from.ortho ? fromNear * ORTHO_DOLLY : fromNear, toDist: next.ortho ? toNear * ORTHO_DOLLY : toNear,
        fromHalfH: from.halfH, toHalfH: next.halfH,
      };
      return;
    }
    morph = null; apply(pose);
  }
  // Moves the settled pose's centre and azimuth (the pilot follow) without restarting a morph.
  function follow(centre, az) { pose.centre.set(centre.x, centre.y, centre.z || 0); if (az !== undefined) pose.az = az; if (!morph) apply(pose); }

  // Steps the morph; returns the camera to render with.
  function update(now) {
    if (!morph) return camera;
    const t = Math.min(1, (now - morph.start) / MORPH_MS), e = easeInOutCubic(t);
    morph.toDist = (pose.ortho ? ORTHO_DOLLY : 1) * pose.halfH / TAN_HALF_FOV; morph.toHalfH = pose.halfH;
    const { dist, fovDeg } = morphStep(morph, e);
    const p = { centre: morph.from.centre.clone().lerp(pose.centre, e), az: lerpAngle(morph.from.az, pose.az, e), el: morph.from.el + (pose.el - morph.from.el) * e };
    applyPersp(p, dist, fovDeg);
    if (t >= 1) { morph = null; apply(pose); }
    return camera;
  }
  function resize(a) { aspect = a; if (!morph) apply(pose); }

  const _v = new THREE.Vector3();
  // World point to CSS pixels in a width x height viewport.
  function project(x, y, z, width, height) {
    _v.set(x, -y, z).project(camera);
    return [((_v.x + 1) / 2) * width, ((1 - _v.y) / 2) * height, _v.z];
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  // CSS pixel to the point on the plane z = level, or null when the ray misses it.
  function pickPlane(px, py, width, height, level = 0) {
    ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2);
    ray.setFromCamera(ndc, camera);
    plane.set(new THREE.Vector3(0, 0, 1), -level);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: -hit.y } : null;
  }

  const distance = () => camera.position.distanceTo(_centre);
  return { persp, ortho, get camera() { return camera; }, get pose() { return pose; }, get morphing() { return !!morph; }, set, follow, update, resize, project, pickPlane, distance };
}
