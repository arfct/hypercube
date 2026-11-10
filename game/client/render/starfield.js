// The sky behind the system, planet and station levels, the game's addition (Landroid's
// VisibleUniverse draws only the world grid on Eigengrau). Plan 39: the sky is drawn by a camera
// with a position, a point looked at and a lens, and stars at infinity, so the camera's position
// moves nothing and only its turn and its lens move the sky. At the map levels that camera is the
// world's own (camera.js: one perspective camera standing SKY_DOLLY system radii out on the view
// axis with the lens that frames the level), read straight from it each frame, so the sky and the
// world agree by construction: a zoom narrows the lens about the screen centre and brings the
// dim stars up, a rotate or a tilt turns the sky, a pan moves it not at all. The cockpit's pinned
// sky camera went with the cockpit (plan 59): every tier reads the world camera. On a surface the
// sky is faded out.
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
import { SKY_DOLLY } from "./camera.js";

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
  let D = 1, lens0 = 0.1, opacity = 1;
  const shown = { pos: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0.1, az: 45 };
  const _m = new THREE.Matrix4();
  return {
    get fov() { return uniforms.fov.value; },
    get mlim() { return uniforms.mlim.value; },
    // The pose on screen: position and pointing in Three space, lens in radians.
    get pose() { return { pos: shown.pos.toArray(), at: shown.at.toArray(), fov: shown.fov, az: shown.az }; },
    // The system level's frame half-height and the system's radius, which fix D and the system lens.
    frame(systemHalfH, systemRadius) { D = SKY_DOLLY * systemRadius; lens0 = 2 * Math.atan(systemHalfH / D); },
    // The sky's opacity, 1 down to 0 at the surface level.
    fade(o) { opacity = o; },
    // Draws the sky: call after the clear and before the world's render, with autoClear off.
    // rig is the camera rig and camera the world camera it placed this frame: the sky is its view.
    render(renderer, rig, camera, width, height) {
      if (opacity <= 0) return;
      const p = rig.shown;
      shown.pos.copy(camera.position); shown.at.set(p.centre.x, -p.centre.y, p.centre.z || 0); shown.fov = (camera.fov * Math.PI) / 180; shown.az = p.az;
      uniforms.basis.value.setFromMatrix4(_m.copy(camera.matrixWorld));
      uniforms.fov.value = shown.fov; uniforms.mlim.value = limitFor(shown.fov, lens0);
      const dpr = renderer.getPixelRatio();
      uniforms.resolution.value.set(width * dpr, height * dpr); uniforms.dpr.value = dpr; uniforms.opacity.value = opacity;
      renderer.render(scene, flat);
    },
  };
}
