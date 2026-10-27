// Two cameras standing at the same distance from the centre, so a projection switch is a pure
// rotation (size.fyi's scene.ts): an orthographic camera for the compass views (azimuth 45 + k
// times 90 degrees, elevation 30, which gives the page's 2:1 tile) and the from-below view, and a
// perspective camera (vertical fov 40) for piloting. A switch between projections is size.fyi's
// morph: distance and the frame half-height are interpolated and the lens follows, fov = 2
// atan(halfH / d), dollying 50x toward the orthographic limit, so every frame of the transition
// is a real perspective projection; the cameras swap at the end. A step of the zoom path (plan 20)
// is a tween of the centre and the half-height under the orthographic camera, interrupted by the
// next step; a quarter turn or a tilt is a tween of the azimuth or the elevation (plan 20).
import * as THREE from "three";

export const VIEW_FOV = 40;
export const ORTHO_DOLLY = 50;
export const COMPASS_ELEVATION = 30;
export const BELOW_ELEVATION = -30;
export const PILOT_ELEVATION = 60;
// The overhead map views (plan 20, the projection table): straight down, north up.
export const OVERHEAD_ELEVATION = 90;
export const MORPH_MS = 500;
export const ZOOM_MS = 550;
export const TURN_MS = 350;
export const TILT_ELEVATION = 60;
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
  // The pose on screen this frame; a morph or a tween starts from it, so an interruption continues from where it was.
  let shown = { centre: new THREE.Vector3(), az: 45, el: COMPASS_ELEVATION, halfH: 10, ortho: true, dist: 10 / TAN_HALF_FOV };
  let morph = null, tween = null, morphEase = 0, tweenEase = 0, generation = 0;
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const _dir = new THREE.Vector3(), _centre = new THREE.Vector3();

  // The up vector is the horizontal direction away from the camera: the same orientation as world
  // up at every elevation below 90, and still defined at 90, where world up would be the view line.
  function place(cam, p, dist) {
    _centre.set(p.centre.x, -p.centre.y, p.centre.z);
    cam.position.copy(_centre).addScaledVector(dirOf(p.az, p.el, _dir), dist);
    const a = (p.az * Math.PI) / 180; cam.up.set(-Math.cos(a), Math.sin(a), 0);
    cam.lookAt(_centre);
  }
  function remember(p, isOrtho, dist) { shown.centre.copy(p.centre); shown.az = p.az; shown.el = p.el; shown.halfH = p.halfH; shown.ortho = isOrtho; shown.dist = dist; }
  function applyOrtho(p) {
    const dist = p.halfH / TAN_HALF_FOV;
    place(ortho, p, dist);
    ortho.top = p.halfH; ortho.bottom = -p.halfH; ortho.right = p.halfH * aspect; ortho.left = -ortho.right;
    ortho.near = 0.001; ortho.far = dist * 3; ortho.updateProjectionMatrix();
    camera = ortho; remember(p, true, dist);
  }
  function applyPersp(p, dist, fov) {
    place(persp, p, dist);
    persp.aspect = aspect; persp.fov = fov; persp.near = Math.max(0.02, dist * 0.002); persp.far = dist * 4; persp.updateProjectionMatrix();
    camera = persp; remember({ ...p, halfH: dist * Math.tan((fov / 2) * Math.PI / 180) }, false, dist);
  }
  function apply(p) { if (p.ortho) applyOrtho(p); else applyPersp(p, p.halfH / TAN_HALF_FOV, VIEW_FOV); }
  const snapshot = () => ({ centre: shown.centre.clone(), az: shown.az, el: shown.el, halfH: shown.halfH, ortho: shown.ortho, dist: shown.dist });

  // Sets the pose. A change of projection morphs; any other change tweens over ms (the zoom step's
  // time by default; a turn or a tilt passes TURN_MS); animate false cuts.
  function set(next, { animate = true, ms = ZOOM_MS } = {}) {
    const from = snapshot();
    generation++; morphEase = 0; tweenEase = 0;
    pose = { centre: new THREE.Vector3(next.centre.x, next.centre.y, next.centre.z || 0), az: next.az, el: next.el, halfH: next.halfH, ortho: next.ortho };
    if (animate && !reduced && from.ortho !== next.ortho) {
      const fromNear = from.halfH / TAN_HALF_FOV, toNear = next.halfH / TAN_HALF_FOV;
      tween = null;
      morph = {
        from, start: performance.now(),
        fromDist: from.ortho ? fromNear * ORTHO_DOLLY : from.dist || fromNear, toDist: next.ortho ? toNear * ORTHO_DOLLY : toNear,
        fromHalfH: from.halfH, toHalfH: next.halfH,
      };
      return;
    }
    if (animate && !reduced) {
      morph = null;
      tween = { from, start: performance.now(), ms };
      return;
    }
    morph = null; tween = null; apply(pose);
  }
  // Moves the settled pose's centre, azimuth and half-height (the follow of a moving focus) without restarting a morph or a tween.
  function follow(centre, az, halfH) {
    pose.centre.set(centre.x, centre.y, centre.z || 0);
    if (az !== undefined) pose.az = az;
    if (halfH !== undefined) pose.halfH = halfH;
    if (!morph && !tween) apply(pose);
  }

  // Steps the morph or the tween; returns the camera to render with.
  function update(now) {
    if (morph) {
      const t = Math.min(1, (now - morph.start) / MORPH_MS), e = easeInOutCubic(t);
      morphEase = e;
      morph.toDist = (pose.ortho ? ORTHO_DOLLY : 1) * pose.halfH / TAN_HALF_FOV; morph.toHalfH = pose.halfH;
      const { dist, fovDeg } = morphStep(morph, e);
      const p = { centre: morph.from.centre.clone().lerp(pose.centre, e), az: lerpAngle(morph.from.az, pose.az, e), el: morph.from.el + (pose.el - morph.from.el) * e };
      applyPersp(p, dist, fovDeg);
      if (t >= 1) { morph = null; apply(pose); }
      return camera;
    }
    if (tween) {
      const t = Math.min(1, (now - tween.start) / tween.ms), e = easeInOutCubic(t);
      tweenEase = e;
      const p = { centre: tween.from.centre.clone().lerp(pose.centre, e), az: lerpAngle(tween.from.az, pose.az, e), el: tween.from.el + (pose.el - tween.from.el) * e, halfH: tween.from.halfH * (pose.halfH / tween.from.halfH) ** e, ortho: pose.ortho };
      apply(p);
      if (t >= 1) { tween = null; apply(pose); }
    }
    return camera;
  }
  function resize(a) { aspect = a; if (!morph && !tween) apply(pose); }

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

  // CSS pixel to a ray in game coordinates (origin and unit direction), for picking cells.
  function rayAt(px, py, width, height) {
    ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    return { ox: o.x, oy: -o.y, oz: o.z, dx: d.x, dy: -d.y, dz: d.z };
  }

  const distance = () => camera.position.distanceTo(_centre);
  return {
    persp, ortho, get camera() { return camera; }, get pose() { return pose; }, get shown() { return shown; },
    get morphing() { return !!morph; }, get animating() { return !!morph || !!tween; },
    // For the sky (starfield.js): the eased progress of the move in flight (null when none), and a
    // count of the moves set, so a new move starts the sky's own tween from the pose it shows.
    get progress() { return morph ? morphEase : tween ? tweenEase : null; },
    get generation() { return generation; },
    set, follow, update, resize, project, pickPlane, rayAt, distance,
  };
}
