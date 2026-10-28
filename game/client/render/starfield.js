// The sky behind the system, planet and station levels, the game's addition (Landroid's
// VisibleUniverse draws only the world grid on Eigengrau). Plan 39: the sky is drawn by a camera
// with a position, a point looked at and a lens, and stars at infinity, so the camera's position
// moves nothing and only its turn and its lens move the sky. At the map levels that camera is the
// world's own (camera.js: one perspective camera standing SKY_DOLLY system radii out on the view
// axis with the lens that frames the level), read straight from it each frame, so the sky and the
// world agree by construction: a step of the zoom path narrows the lens about the screen centre
// and brings the dim stars up, a rotate or a tilt turns the sky, a pan moves it not at all. Only
// the cockpit keeps a sky camera of its own: the world camera rides with the ship there and would
// leave the sky frozen, so the sky's camera is pinned, the same point D out on the follow axis
// from the sun, turning to track the ship with the cockpit's half-height, so the ship's motion
// turns it and sweeps the sky behind the ship. On a surface the sky is faded out.
//
// Into and out of the cockpit the sky tweens on the rig's own tween (its eased progress and its
// generation) between the world camera's pose and the pinned one: the lens runs geometrically, and
// the position and the pointing advance by the share of the lens change done so far, s = (1 - r) /
// (1 - r1) with r = fov / fov_a and r1 = fov_b / fov_a, so the ship stays in frame all the way.
//
// The shader: one full-screen quad; each pixel's ray is built from its NDC, the lens and the
// basis (right, up, back), mapped to a cube-map face and a tangent-angle cell grid on it, and the
// 2 x 2 cells nearest the ray are hashed (face, cell, octave, world seed) for a star: whether one
// is there, where in the cell, its luminance (exponential in the hash, equal counts per halving
// from a tenth of Eigengrau4 to full, so most stars are faint) and its magnitude. The star is projected back through the camera and shaded by its pixel
// distance with a half-pixel smoothstep, a crisp one to two pixel dot at any zoom. The octaves are
// magnitude bands: octave k has four times the cells of k - 1 and holds m in [2k, 2k + 2), so the
// count brighter than m doubles per magnitude. The lens sets the limit, m_lim = m0 + ramp / 2 +
// 2 log2(lens0 / lens) with lens0 the system level's lens on this screen, which holds the count per
// screen area across zoom; a star arrives over the ramp of magnitudes before the limit and sits at
// its full luminance past it, so the bright stars never dim and zooming brings the dim ones
// up. Octaves run while 2k < m_lim, at most OCTAVES. Across a face edge the neighbouring cells on
// the other face are not checked, so a star within a pixel of a seam can be clipped on one side.
import * as THREE from "three";
import { C } from "./palette.js";
import { SKY_DOLLY, cameraPose } from "./camera.js";

export { SKY_DOLLY };
export const OCTAVES = 13, BASE_CELLS = 48, FILL = 0.35, M0 = 3, RAMP = 3;
// Luminance halvings between the faintest star and the brightest: 7 puts one star in seven above half.
export const LUM_RANGE = 7;

const vertex = `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const fragment = `
uniform mat3 basis; uniform float fov; uniform vec2 resolution; uniform uint seed; uniform float opacity; uniform float dpr;
uniform float mlim; uniform float ramp;
out vec4 fragColor;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float unit(uint h) { return float(h >> 8u) / 16777216.0; }
// The face coordinate is the tangent angle (atan of the cube-map coordinate, scaled to [-1, 1]),
// which keeps a cell's solid angle within about a third across the face; the raw coordinate
// would make cells near a face corner a third the size of those at the centre.
int faceOf(vec3 d, out vec2 uv) {
  vec3 a = abs(d); int f;
  if (a.x >= a.y && a.x >= a.z) { uv = d.zy / a.x; f = d.x > 0.0 ? 0 : 1; }
  else if (a.y >= a.z) { uv = d.xz / a.y; f = d.y > 0.0 ? 2 : 3; }
  else { uv = d.xy / a.z; f = d.z > 0.0 ? 4 : 5; }
  uv = atan(uv) * (4.0 / PI);
  return f;
}
vec3 dirOf(int f, vec2 uv) {
  uv = tan(uv * (PI / 4.0));
  if (f == 0) return vec3(1.0, uv.y, uv.x);
  if (f == 1) return vec3(-1.0, uv.y, uv.x);
  if (f == 2) return vec3(uv.x, 1.0, uv.y);
  if (f == 3) return vec3(uv.x, -1.0, uv.y);
  if (f == 4) return vec3(uv.x, uv.y, 1.0);
  return vec3(uv.x, uv.y, -1.0);
}
void main() {
  vec2 ndc = (gl_FragCoord.xy / resolution) * 2.0 - 1.0;
  float tanHalf = tan(fov * 0.5), aspect = resolution.x / resolution.y;
  vec3 d = normalize(basis * vec3(ndc.x * tanHalf * aspect, ndc.y * tanHalf, -1.0));
  vec2 uv; int f = faceOf(d, uv);
  vec3 col = BG;
  for (int k = 0; k < OCTAVES; k++) {
    float mk = 2.0 * float(k); if (mk >= mlim) break;
    float n = float(BASE_CELLS << uint(k));
    vec2 base = floor((uv + 1.0) * 0.5 * n - 0.5);
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      vec2 c = base + vec2(float(i), float(j));
      if (c.x < 0.0 || c.y < 0.0 || c.x >= n || c.y >= n) continue;
      uint h = pcg(uint(c.x) ^ pcg(uint(c.y) ^ pcg((uint(f) + 6u * uint(k)) ^ seed)));
      if (unit(h) > FILL) continue;
      uint h2 = pcg(h), h3 = pcg(h2), h4 = pcg(h3), h5 = pcg(h4);
      // The star's magnitude in its octave's band; it comes up over ramp magnitudes before the limit.
      float m = mk + unit(h5) * 2.0;
      float arrive = smoothstep(0.0, ramp, mlim - m); if (arrive <= 0.0) continue;
      vec2 off = vec2(unit(h2), unit(h3)) * 0.8 + 0.1;
      vec3 s = dirOf(f, ((c + off) / n) * 2.0 - 1.0) * basis; // the star in camera space (basis is orthonormal)
      if (s.z >= 0.0) continue;
      vec2 sp = s.xy / -s.z / vec2(tanHalf * aspect, tanHalf);
      vec2 spx = (sp * 0.5 + 0.5) * resolution;
      float dist = length(gl_FragCoord.xy - spx);
      // Luminance is exponential in the hash: equal counts per halving, from a tenth up to full,
      // so most stars are faint and few are at the top; the dot grows a little with it.
      float lum = mix(0.1, 1.0, exp2(-LUM_RANGE * (1.0 - unit(h4))));
      float r = mix(0.5, 1.0, lum) * dpr;
      float a = smoothstep(r + 0.5, r - 0.5, dist) * lum * arrive;
      col = mix(col, E4, a * opacity);
    }
  }
  fragColor = vec4(col, 1.0);
}`;

// The quad writes to the canvas directly, so the colours go in as the page's sRGB values, not Three's linear ones.
const glslColor = (hex) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(", ")})`;

const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => { const d = ((b - a + 540) % 360) - 180; return a + d * t; };
const smooth = (t) => t * t * (3 - 2 * t);
// The view axis in Three space (camera.js: game y is negated there).
const axisOf = (az, el, out) => { const a = (az * Math.PI) / 180, l = (el * Math.PI) / 180; return out.set(Math.cos(a) * Math.cos(l), -Math.sin(a) * Math.cos(l), Math.sin(l)); };

// The pinned sky camera's pose for a rig pose {centre, az, el, halfH} (game coordinates): {pos, at,
// fov, az} in Three space. The sun is the origin; D is the camera's distance from it; it looks at the centre.
export function pinnedPose(p, D, out = { pos: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0, az: 0 }) {
  axisOf(p.az, p.el, out.pos).multiplyScalar(D);
  out.at.set(p.centre.x, -p.centre.y, p.centre.z || 0);
  out.fov = 2 * Math.atan(p.halfH / Math.max(1e-6, out.at.distanceTo(out.pos)));
  out.az = p.az;
  return out;
}
// The world camera's pose for a rig pose {centre, az, el, halfH, dist}: the same point and lens the rig places the camera at.
export function worldPose(p, out = { pos: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0, az: 0 }) {
  cameraPose(p, out);
  out.fov = 2 * Math.atan(p.halfH / p.dist);
  out.az = p.az;
  return out;
}
// The lens runs geometrically; the position, the pointing and the azimuth run with it, by the share
// of the lens change done so far, so the target's offset on screen never exceeds what it was at the start.
export function mixPose(a, b, t, out) {
  const fov = Math.exp(lerp(Math.log(a.fov), Math.log(b.fov), t));
  const r = fov / a.fov, r1 = b.fov / a.fov;
  const s = Math.abs(1 - r1) < 1e-6 ? t : (1 - r) / (1 - r1);
  out.pos.lerpVectors(a.pos, b.pos, s); out.at.lerpVectors(a.at, b.at, s); out.fov = fov; out.az = lerpAngle(a.az, b.az, s);
  return out;
}
const _back = new THREE.Vector3(), _hint = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _away = new THREE.Vector3();
// The basis (right, up, back as columns) of a pose. The up hint is the world's up, blended near
// overhead to the ground direction away from the view azimuth (the limit the tilt heads for, and
// the rig's own up), so the view neither rolls at the end of a tilt nor turns with the ship's
// bearing when the camera is a few degrees off vertical.
export function basisOf(pose, out) {
  _back.subVectors(pose.pos, pose.at).normalize();
  const w = smooth(Math.min(1, Math.max(0, (Math.abs(_back.z) - 0.85) / (0.99 - 0.85))));
  const a = (pose.az * Math.PI) / 180;
  _away.set(-Math.cos(a), Math.sin(a), 0);
  _hint.set(0, 0, 1).lerp(_away, w).normalize();
  _right.crossVectors(_hint, _back);
  if (_right.lengthSq() < 1e-12) _right.set(0, 1, 0).cross(_back);
  _right.normalize(); _up.crossVectors(_back, _right);
  out.set(_right.x, _up.x, _back.x, _right.y, _up.y, _back.y, _right.z, _up.z, _back.z);
  return out;
}
// The limit magnitude for a lens: the system level's lens on this screen is lens0; a narrower lens
// raises the limit two magnitudes per halving. Half the ramp is added so a longer ramp keeps the
// count: the stars in the ramp are dim, not gone.
export const limitFor = (fov, lens0) => M0 + RAMP / 2 + 2 * Math.log2(lens0 / fov);

export function makeStarfield(seed) {
  const uniforms = {
    basis: { value: new THREE.Matrix3() }, fov: { value: 0.1 }, resolution: { value: new THREE.Vector2(1, 1) }, seed: { value: seed >>> 0 },
    opacity: { value: 1 }, dpr: { value: 1 }, mlim: { value: M0 }, ramp: { value: RAMP },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    defines: { OCTAVES, PI: Math.PI.toFixed(8), BASE_CELLS: `${BASE_CELLS}u`, FILL: FILL.toFixed(3), LUM_RANGE: LUM_RANGE.toFixed(1), BG: glslColor(C.BG), E4: glslColor(C.EIGENGRAU4) },
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false; scene.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let D = 1, lens0 = 0.1, opacity = 1, generation = -1, mixing = false, shownPinned = false;
  const blank = () => ({ pos: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0.1, az: 45 });
  const target = blank(), shown = blank(), from = blank();
  let first = true;
  const copy = (dst, src) => { dst.pos.copy(src.pos); dst.at.copy(src.at); dst.fov = src.fov; dst.az = src.az; };
  const _m = new THREE.Matrix4();
  return {
    get fov() { return uniforms.fov.value; },
    get mlim() { return uniforms.mlim.value; },
    // The pose on screen: position and pointing in Three space, lens in radians.
    get pose() { return { pos: shown.pos.toArray(), at: shown.at.toArray(), fov: shown.fov, az: shown.az, pinned: mixing }; },
    // The system level's frame half-height and the system's radius, which fix D and the system lens.
    frame(systemHalfH, systemRadius) { D = SKY_DOLLY * systemRadius; lens0 = 2 * Math.atan(systemHalfH / D); },
    // The sky's opacity, 1 down to 0 at the surface level.
    fade(o) { opacity = o; },
    // Draws the sky: call after the clear and before the world's render, with autoClear off.
    // rig is the camera rig and camera the world camera it placed this frame. At the map levels the
    // sky is the camera's own view; a pinned pose (the cockpit) and the moves into and out of one
    // mix on the rig's tween (progress, generation) between the settled poses.
    render(renderer, rig, camera, width, height) {
      if (opacity <= 0) return;
      const p = rig.pose;
      if (p.pinned) pinnedPose(p, D, target); else worldPose(p, target);
      if (rig.generation !== generation) { generation = rig.generation; copy(from, first ? target : shown); mixing = p.pinned || shownPinned; }
      const e = rig.progress;
      if (e === null) mixing = p.pinned;
      if (mixing && !first) { if (e === null) copy(shown, target); else mixPose(from, target, e, shown); basisOf(shown, uniforms.basis.value); }
      else {
        shown.pos.copy(camera.position); shown.at.set(p.centre.x, -p.centre.y, p.centre.z || 0); shown.fov = (camera.fov * Math.PI) / 180; shown.az = rig.shown.az;
        uniforms.basis.value.setFromMatrix4(_m.copy(camera.matrixWorld));
      }
      first = false; shownPinned = p.pinned;
      uniforms.fov.value = shown.fov; uniforms.mlim.value = limitFor(shown.fov, lens0);
      const dpr = renderer.getPixelRatio();
      uniforms.resolution.value.set(width * dpr, height * dpr); uniforms.dpr.value = dpr; uniforms.opacity.value = opacity;
      renderer.render(scene, flat);
    },
  };
}
