// The sky behind the system, planet and station levels, the game's addition (Landroid's
// VisibleUniverse draws only the world grid on Eigengrau). Stars are at infinity, so the sky is
// one full-screen quad under a shader: each pixel's view ray is built from its NDC, the lens and
// the camera's basis (right, up, back, copied each frame), mapped to a cube-map face and a cell
// grid on it, and the cells near the ray are hashed (face, cell, octave, world seed) for a star:
// whether one is there, where in the cell, and its brightness bin (Eigengrau4 at alpha 0.9 and
// 0.5, Eigengrau3 solid). The star is shaded by its pixel distance from the ray with a half-pixel
// smoothstep, so it is a crisp one to two pixel dot at any zoom. A turn, a tilt or the pilot
// morph turns the sky 1:1 with the camera; a zoom changes the lens, which magnifies the sky about
// the screen centre. A pan turns the sky by the camera centre's movement times a parallax factor
// (0 at the system level, where the stars are fixed; rising with the zoom to the cockpit, where
// the stars stream past a ship at cruise): the sky is rotated about the world's horizontal axes by
// parallax times the angle a point on the centre plane would move through on screen, so following
// a moving ship scrolls the stars behind it at that fraction of the ground's rate.
//
// Density holds across zoom by octaves: K grids of N0, 2 N0, 4 N0, ... cells per face edge, each
// with its own salt, every star fixed in direction. An octave's weight follows its mean star
// spacing on screen (the cell's angle over the square root of the fill, in pixels): full at TARGET_PX
// and above, thinning as the spacing drops to half that (denser than the target) along
// (4 (spacing / TARGET_PX)^2 - 1) / 3, which is the share that keeps the total count per screen
// area constant between octaves, and fading out again past 16 times the target, where it would
// show about one star per screen. The weight thins the octave rather than dimming it whole: each
// star has its own arrival threshold from its hash and fades in over a short run of the weight
// past it, so new stars arrive dim one by one, the count on screen follows the weight, and the
// per-star bin keeps a bright star bright.
//
// The lens: the real fov in the cockpit; in the orthographic views a synthetic one,
// fov = 2 atan(halfH / D), with D = SKY_DOLLY frame half-heights of the system level over
// tan(fov / 2), so the system level sees about 8 degrees and a zoom to a planet about 300 times
// less on a phone; over the pilot morph the lens runs geometrically from the synthetic value to the
// cockpit's, so the two ends meet with no step. Across a face edge the neighbouring cells on the
// other face are not checked, so a star within a pixel of a seam can be clipped on one side.
import * as THREE from "three";
import { C } from "./palette.js";
import { VIEW_FOV } from "./camera.js";

export const OCTAVES = 13, BASE_CELLS = 48, FILL = 0.35, TARGET_PX = 48, SKY_DOLLY = 5;
const TAN_HALF_FOV = Math.tan((VIEW_FOV / 2) * Math.PI / 180);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const vertex = `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const fragment = `
uniform mat3 basis; uniform float fov; uniform vec2 resolution; uniform uint seed; uniform float opacity; uniform float dpr;
uniform float weights[OCTAVES];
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
    float w = weights[k]; if (w <= 0.0) continue;
    float n = float(BASE_CELLS << uint(k));
    vec2 base = floor((uv + 1.0) * 0.5 * n - 0.5);
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      vec2 c = base + vec2(float(i), float(j));
      if (c.x < 0.0 || c.y < 0.0 || c.x >= n || c.y >= n) continue;
      uint h = pcg(uint(c.x) ^ pcg(uint(c.y) ^ pcg((uint(f) + 6u * uint(k)) ^ seed)));
      float t = unit(h) / FILL; if (t > 1.0) continue;
      float arrive = smoothstep(t, t + 0.15, w); if (arrive <= 0.0) continue;
      uint h2 = pcg(h), h3 = pcg(h2), h4 = pcg(h3);
      vec2 off = vec2(unit(h2), unit(h3)) * 0.8 + 0.1;
      vec3 s = dirOf(f, ((c + off) / n) * 2.0 - 1.0) * basis; // the star in camera space (basis is orthonormal)
      if (s.z >= 0.0) continue;
      vec2 sp = s.xy / -s.z / vec2(tanHalf * aspect, tanHalf);
      vec2 spx = (sp * 0.5 + 0.5) * resolution;
      float dist = length(gl_FragCoord.xy - spx);
      float b = unit(h4);
      int bin = b < 0.15 ? 0 : b < 0.5 ? 1 : 2;
      float r = (bin == 0 ? 1.0 : bin == 1 ? 0.75 : 0.5) * dpr;
      float a = smoothstep(r + 0.5, r - 0.5, dist) * (bin == 0 ? 0.9 : bin == 1 ? 0.5 : 1.0) * arrive;
      col = mix(col, bin == 2 ? E3 : E4, a * opacity);
    }
  }
  fragColor = vec4(col, 1.0);
}`;

// The quad writes to the canvas directly, so the colours go in as the page's sRGB values, not Three's linear ones.
const glslColor = (hex) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(", ")})`;

export function makeStarfield(seed) {
  const uniforms = {
    basis: { value: new THREE.Matrix3() }, fov: { value: 0.1 }, resolution: { value: new THREE.Vector2(1, 1) }, seed: { value: seed >>> 0 },
    opacity: { value: 1 }, dpr: { value: 1 }, weights: { value: new Float32Array(OCTAVES) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    defines: { OCTAVES, PI: Math.PI.toFixed(8), BASE_CELLS: `${BASE_CELLS}u`, FILL: FILL.toFixed(3), BG: glslColor(C.BG), E3: glslColor(C.EIGENGRAU3), E4: glslColor(C.EIGENGRAU4) },
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false; scene.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let systemHalfH = 1, opacity = 1, parallax = 0;
  const _pan = new THREE.Matrix4(), _rx = new THREE.Matrix4(), _cam = new THREE.Matrix3(), _panT = new THREE.Matrix3();
  const synthetic = (halfH) => 2 * Math.atan(halfH / ((SKY_DOLLY * systemHalfH) / TAN_HALF_FOV));
  function lens(camera, morph) {
    if (morph) {
      const ortho = synthetic(morph.fromOrtho ? morph.fromHalfH : morph.toHalfH), persp = (VIEW_FOV * Math.PI) / 180;
      const [a, b] = morph.fromOrtho ? [ortho, persp] : [persp, ortho];
      return a * (b / a) ** morph.e;
    }
    return camera.isPerspectiveCamera ? (camera.fov * Math.PI) / 180 : synthetic(camera.top);
  }
  return {
    get fov() { return uniforms.fov.value; },
    // The system level's frame half-height, which fixes D; the sky's opacity, 1 down to 0 at the face level.
    frame(halfH) { systemHalfH = halfH; },
    fade(o) { opacity = o; },
    // The parallax factor for the pan: 0 leaves the stars fixed, 1 moves them with the ground.
    pan(p) { parallax = p; },
    get parallax() { return parallax; },
    // Draws the sky: call after the clear and before the world's render, with autoClear off.
    // shown is the camera pose on screen: its centre (game coordinates) and frame half-height.
    render(renderer, camera, morph, width, height, shown) {
      if (opacity <= 0) return;
      camera.updateMatrixWorld();
      _cam.setFromMatrix4(camera.matrixWorld);
      const fov = (uniforms.fov.value = lens(camera, morph));
      if (parallax > 0 && shown) {
        // Angle per world unit on the centre plane, times the parallax: the sky turns about world y
        // for x movement and about world x for y movement (Three space, where y is the game's -y).
        const rate = (parallax * fov) / (2 * shown.halfH), cx = shown.centre.x, cy = -shown.centre.y;
        _pan.makeRotationY(-cx * rate); _rx.makeRotationX(cy * rate); _pan.premultiply(_rx);
        _panT.setFromMatrix4(_pan).transpose();
        uniforms.basis.value.multiplyMatrices(_panT, _cam);
      } else uniforms.basis.value.copy(_cam);
      const dpr = renderer.getPixelRatio();
      uniforms.resolution.value.set(width * dpr, height * dpr); uniforms.dpr.value = dpr; uniforms.opacity.value = opacity;
      for (let k = 0; k < OCTAVES; k++) {
        const spacingPx = (Math.PI / 2 / (BASE_CELLS << k) / Math.sqrt(FILL)) * (height / fov);
        uniforms.weights.value[k] = Math.min(1, Math.max(0, (4 * (spacingPx / TARGET_PX) ** 2 - 1) / 3)) * (1 - smooth(TARGET_PX * 16, TARGET_PX * 32, spacingPx));
      }
      renderer.render(scene, flat);
    },
  };
}
