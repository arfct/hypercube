// One perspective camera for every view. Its pose is the sky camera's of plan 39: it stands at
// centre + dist * axis(azimuth, elevation), looks at the centre, and takes the lens that frames
// the level's half-height from there, fov = 2 atan(halfH / dist). The map levels (plan 20's
// projection table: azimuth 45 + k times 90, elevation 30, 60, 90 or, from below, minus 30) stand
// SKY_DOLLY system radii out (main.js), a narrow lens that keeps the dimetric look with a little
// foreshortening; the builder and the thumbnails, which have no
// system to stand off from, take FLAT_FOV. A pose is given with either a lens (fov, the distance
// follows the half-height) or a distance (the lens follows). A step between tiers, a zoom within
// one, a quarter turn, a tilt or the move into build mode is one tween of the pose: centre, azimuth and
// elevation linear (through the ground to the view from below in a straight line), half-height
// and distance geometric, the centre by the share of the half-height change done, so the lens runs monotonic through a ten-times zoom and the frame rate
// of change is even; the next move interrupts from the pose on screen. The orthographic camera this replaced is recorded in plan 02.
import * as THREE from "three";

export const VIEW_FOV = 40;
export const FLAT_FOV = 1;
// The map levels stand this many system radii from the frame centre (plan 39's D).
export const SKY_DOLLY = 5;
export const COMPASS_ELEVATION = 30;
export const BELOW_ELEVATION = -30;
// The low stops, 15 degrees above and below the surface plane (below only in a building mode).
export const LOW_ELEVATION = 15;
// The overhead map views (plan 20, the projection table): straight down, north up.
export const OVERHEAD_ELEVATION = 90;
export const MORPH_MS = 500;
export const ZOOM_MS = 550;
export const TURN_MS = 350;
export const TILT_ELEVATION = 60;
// A move that tilts the camera takes at least this long for its change of elevation: 340 ms for 15
// degrees, 430 for 30, 610 for overhead to the three-quarter view's 60. At the zoom's own pace a
// planet-to-surface step turned 60 degrees in 283 ms, peaking near 640 degrees a second.
export const tiltMs = (deg) => 250 + 6 * Math.abs(deg);
const RAD = Math.PI / 180;
const tanHalf = (fovDeg) => Math.tan((fovDeg / 2) * RAD);
export const distFor = (halfH, fovDeg) => halfH / tanHalf(fovDeg);
export const fovFor = (halfH, dist) => (2 * Math.atan(halfH / dist)) / RAD;

export const compassAzimuth = (k) => 45 + 90 * (((k % 4) + 4) % 4);
// The compass view whose azimuth is nearest the given one.
export function nearestCompass(az) { return (Math.round((az - 45) / 90) % 4 + 4) % 4; }

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
// The elevation's ease: its peak rate is 1.57 times the mean, against the cubic's 3, so a tilt has no lurch at its middle.
const easeInOutSine = (t) => (1 - Math.cos(Math.PI * t)) / 2;
const lerpAngle = (a, b, e) => { let d = ((b - a + 540) % 360) - 180; return a + d * e; };
// The page's projection puts +x down-right and +y down-left on screen, a mirror of a right-handed
// frame seen from +x+y, so the scene is scaled by -1 in y (index.js) and every game coordinate
// crossing into Three space negates y here. Azimuths and centres are given in game coordinates.
const dirOf = (az, el, out) => { const a = az * RAD, l = el * RAD; return out.set(Math.cos(a) * Math.cos(l), -Math.sin(a) * Math.cos(l), Math.sin(l)); };

const _dir = new THREE.Vector3();
// The camera's position and the point it looks at, in Three space, for a pose {centre, az, el, dist}.
export function cameraPose(p, out = { pos: new THREE.Vector3(), at: new THREE.Vector3() }) {
  out.at.set(p.centre.x, -p.centre.y, p.centre.z || 0);
  out.pos.copy(out.at).addScaledVector(dirOf(p.az, p.el, _dir), p.dist);
  return out;
}

// A pose: {centre: Vector3, az, el (degrees), halfH (world units of frame half-height), dist (the
// camera's distance from the centre), fov (degrees, from the two), lens (true when the lens is the
// fixed quantity and the distance follows the half-height)}.
export function createRig(aspect) {
  const camera = new THREE.PerspectiveCamera(VIEW_FOV, aspect, 0.05, 1e6);
  camera.up.set(0, 0, 1);
  const normalize = (n) => {
    const halfH = n.halfH, lens = n.fov !== undefined || n.dist === undefined, fov = lens ? (n.fov ?? VIEW_FOV) : fovFor(halfH, n.dist);
    return { centre: new THREE.Vector3(n.centre.x, n.centre.y, n.centre.z || 0), az: n.az, el: n.el, halfH, dist: lens ? distFor(halfH, fov) : n.dist, fov, lens, span: n.span };
  };
  let pose = normalize({ centre: { x: 0, y: 0, z: 0 }, az: 45, el: COMPASS_ELEVATION, halfH: 10, fov: FLAT_FOV });
  // The pose on screen this frame; a tween starts from it, so an interruption continues from where it was.
  const shown = { centre: new THREE.Vector3(), az: 45, el: COMPASS_ELEVATION, halfH: 10, dist: pose.dist, fov: FLAT_FOV };
  let tween = null, tweenEase = 0, generation = 0;
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const placed = { pos: new THREE.Vector3(), at: new THREE.Vector3() };

  // The up hint is world up, blended near vertical (the view line within about 30 degrees of it,
  // either way) to the ground direction away from the view, as the sky's basis does (starfield.js):
  // continuous through every tilt, so the view from below is reached by turning down through the
  // ground with no flip, and still defined at 90, where world up would be the view line. The
  // ground-away direction alone is parallel to the view line at the horizon, so the frame snapped
  // over there.
  const _hint = new THREE.Vector3(), _away = new THREE.Vector3();
  const smooth = (t) => t * t * (3 - 2 * t);
  function apply(p) {
    cameraPose(p, placed);
    camera.position.copy(placed.pos);
    const a = p.az * RAD, bz = Math.sin(p.el * RAD), w = smooth(Math.min(1, Math.max(0, (Math.abs(bz) - 0.85) / (0.99 - 0.85))));
    _away.set(-Math.cos(a), Math.sin(a), 0).multiplyScalar(Math.sign(bz) || 1);
    camera.up.copy(_hint.set(0, 0, 1).lerp(_away, w).normalize());
    camera.lookAt(placed.at);
    camera.aspect = aspect; camera.fov = fovFor(p.halfH, p.dist);
    // The depth range: with a span (the radius round the centre the scene can occupy), near and far
    // close in to it. The map levels stand SKY_DOLLY system radii out; at the structure view a 0.05
    // to 4 times range left a depth step of about 1% of the base's width, and lines on the ground
    // fought the faces under them.
    const s = p.span;
    camera.near = Math.max(0.02, p.dist * 0.05, s ? p.dist - s : 0); camera.far = s ? Math.min(p.dist * 4, p.dist + s) : p.dist * 4; camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    shown.centre.copy(p.centre); shown.az = p.az; shown.el = p.el; shown.halfH = p.halfH; shown.dist = p.dist; shown.fov = camera.fov; shown.span = p.span;
  }
  const snapshot = () => ({ centre: shown.centre.clone(), az: shown.az, el: shown.el, halfH: shown.halfH, dist: shown.dist, span: shown.span });

  // Sets the pose, tweened over ms (the zoom step's time by default; a turn or a tilt passes
  // TURN_MS, a step between tiers MORPH_MS); animate false cuts.
  // ease: the move's own curve, a function of the share of its time gone (a lift-off's, client/launch.js).
  function set(next, { animate = true, ms = ZOOM_MS, ease = null } = {}) {
    const from = snapshot();
    generation++; tweenEase = 0;
    pose = normalize(next);
    // A change of elevation (into or out of the three-quarter view, a tilt) gets its own minimum time.
    const tilt = Math.abs(pose.el - from.el);
    if (tilt > 1) ms = Math.max(ms, tiltMs(tilt));
    if (animate && !reduced) { tween = { from, start: performance.now(), ms, ease }; return; }
    tween = null; apply(pose);
  }
  // A zoom within a tier (plan 59): moves the target of the move in flight (a zoom, a turn, a step
  // between tiers) without restarting it, else starts a zoom that eases out. A wheel or trackpad sends an event a frame; restarting an
  // ease-in-out on each held the camera still until the stream stopped.
  function retarget(next, { ms = ZOOM_MS } = {}) {
    if (tween && !reduced) { pose = normalize(next); return; }
    if (reduced) { set(next, { animate: false }); return; }
    set(next, { ms });
    tween.retarget = true;
  }
  // Moves the settled pose's centre, azimuth and half-height (the follow of a moving focus) without restarting a tween.
  function follow(centre, az, halfH) {
    pose.centre.set(centre.x, centre.y, centre.z || 0);
    if (az !== undefined) pose.az = az;
    if (halfH !== undefined) { pose.halfH = halfH; if (pose.lens) pose.dist = distFor(halfH, pose.fov); }
    if (!tween) apply(pose);
  }

  // Steps the tween; returns the camera to render with.
  function update(now) {
    if (tween) {
      const t = Math.min(1, (now - tween.start) / tween.ms), e = (tween.ease ?? (tween.retarget ? easeOutCubic : easeInOutCubic))(t), f = tween.from;
      tweenEase = e;
      // The centre advances by the share of the half-height change done (plan 39's rule, plan 51),
      // not by time: with the half-height geometric, a time-linear centre outruns the zoom and the
      // point zoomed to leaves the screen mid-tween.
      const halfH = f.halfH * (pose.halfH / f.halfH) ** e, zoomed = Math.abs(Math.log(pose.halfH / f.halfH)) > 0.01;
      const share = zoomed ? (halfH - f.halfH) / (pose.halfH - f.halfH) : e;
      const p = { centre: f.centre.clone().lerp(pose.centre, share), az: lerpAngle(f.az, pose.az, e), el: f.el + (pose.el - f.el) * (tween.retarget ? e : easeInOutSine(t)), halfH, dist: f.dist * (pose.dist / f.dist) ** e, span: f.span && pose.span ? Math.max(f.span, pose.span) : undefined };
      apply(p);
      if (t >= 1) { tween = null; apply(pose); }
    }
    return camera;
  }
  function resize(a) { aspect = a; if (!tween) apply(pose); }

  const _v = new THREE.Vector3();
  // World point to CSS pixels in a width x height viewport.
  function project(x, y, z, width, height) {
    _v.set(x, -y, z).project(camera);
    return [((_v.x + 1) / 2) * width, ((1 - _v.y) / 2) * height, _v.z];
  }
  // World units per CSS pixel at a world point: the frame height at that point's depth over the
  // viewport height. At the frame centre it is 2 halfH / height.
  function worldPerPixelAt(x, y, z, height) {
    _v.set(x, -y, z).applyMatrix4(camera.matrixWorldInverse);
    return (2 * Math.max(1e-6, -_v.z) * Math.tan((camera.fov / 2) * RAD)) / height;
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = new THREE.Vector3(), ndc = new THREE.Vector2(), planeNormal = new THREE.Vector3(0, 0, 1);
  // CSS pixel to the point on the plane z = level (the ground by default), or null when the ray misses it.
  function unproject(px, py, width, height, level = 0) {
    ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2);
    ray.setFromCamera(ndc, camera);
    plane.set(planeNormal, -level);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: -hit.y } : null;
  }

  // CSS pixel to a ray in game coordinates (origin and unit direction), for picking cells.
  function rayAt(px, py, width, height) {
    ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    return { ox: o.x, oy: -o.y, oz: o.z, dx: d.x, dy: -d.y, dz: d.z };
  }

  apply(pose);
  return {
    camera, get pose() { return pose; }, get shown() { return shown; },
    get animating() { return !!tween; },
    // For the sky (starfield.js): the eased progress of the move in flight (null when none), and a
    // count of the moves set, so a new move starts the sky's own tween from the pose it shows.
    get progress() { return tween ? tweenEase : null; },
    get generation() { return generation; },
    set, retarget, follow, update, resize, project, worldPerPixelAt, unproject, pickPlane: unproject, rayAt, distance: () => shown.dist,
  };
}
