// The ground lattice, drawn with size.fyi's grid shader: a screen-space flashlight centred on
// the subject so the grid is bright under it and gone past the viewport edge, and a near fade
// so lines right in front of the camera do not blare through the middle. The room's facing cull
// is kept for walls (normal per vertex) and off for the ground, which is seen from both sides.
import * as THREE from "three";
import { C } from "./palette.js";

const LIGHT_INNER = 0.0, LIGHT_OUTER = 1.1, FACING_CULL = 0.1, NEAR_FADE_START = -0.95, NEAR_FADE_END = -0.1;

export function gridMaterial(color, opacity, cull) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity },
      uCameraPos: { value: new THREE.Vector3() }, uViewDir: { value: new THREE.Vector3(0, 0, -1) }, uOrtho: { value: 0 },
      uCenter: { value: new THREE.Vector3() }, uRadius: { value: 1 },
      uResolution: { value: new THREE.Vector2(1, 1) }, uLightCenter: { value: new THREE.Vector2() },
    },
    vertexShader: `varying vec3 vN; varying vec3 vW;
void main() { vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; uniform vec3 uCameraPos; uniform vec3 uViewDir; uniform float uOrtho;
uniform vec3 uCenter; uniform float uRadius; uniform vec2 uResolution; uniform vec2 uLightCenter;
varying vec3 vN; varying vec3 vW;
void main() {
  vec3 dir = uOrtho > 0.5 ? uViewDir : normalize(vW - uCameraPos);
  float facing = ${cull ? `smoothstep(0.0, ${FACING_CULL.toFixed(2)}, dot(vN, dir))` : "1.0"};
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float light = 1.0 - smoothstep(${LIGHT_INNER.toFixed(2)}, ${LIGHT_OUTER.toFixed(2)}, length(ndc - uLightCenter));
  float depth = dot(vW - uCenter, uViewDir) / uRadius;
  float near = smoothstep(${NEAR_FADE_START.toFixed(2)}, ${NEAR_FADE_END.toFixed(2)}, depth);
  gl_FragColor = vec4(uColor, facing * light * near * uOpacity);
}`,
  });
}

// A lattice of (2n + 1) lines each way on the plane z, cell size step, centred on (cx, cy). With
// `major`, every major-th line is heavier, Landroid's VisibleUniverse grid (its 3 px against
// 1.5 px); WebGL lines are one pixel, so the weight is opacity here: the major lines at full,
// the rest at `minor` of it. Returns a group of one or two line sets under the grid shader.
export function makeLattice({ cx = 0, cy = 0, z = 0, n = 10, step = 1, color = C.GRID, opacity = 0.9, major = 0, minor = 0.45 } = {}) {
  const sets = { minor: { pos: [], norm: [] }, major: { pos: [], norm: [] } }, lo = -n * step, hi = n * step;
  for (let i = -n; i <= n; i++) {
    const c = i * step, set = major && i % major === 0 ? sets.major : sets.minor;
    set.pos.push(cx + c, cy + lo, z, cx + c, cy + hi, z, cx + lo, cy + c, z, cx + hi, cy + c, z);
    for (let k = 0; k < 4; k++) set.norm.push(0, 0, 1);
  }
  const group = new THREE.Group();
  for (const [name, set] of Object.entries(sets)) {
    if (!set.pos.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(set.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(set.norm, 3));
    const lines = new THREE.LineSegments(geo, gridMaterial(color, name === "minor" && major ? opacity * minor : opacity, false));
    lines.renderOrder = -1; lines.frustumCulled = false;
    group.add(lines);
  }
  group.userData.center = new THREE.Vector3(cx, -cy, z); // in Three space: the scene mirrors y, see camera.js
  group.userData.radius = n * step * Math.SQRT2;
  return group;
}

// The 3 x 3 subcell lattice inside one unit cell (plan 21): the two inner lines each way. The
// cell's own edges belong to the large lattice. Moved to the current cell per frame.
export function makeSubcell(color = C.GRID, opacity = 0.9) {
  const pos = [], norm = [];
  for (const t of [1 / 3, 2 / 3]) { pos.push(t, 0, 0, t, 1, 0, 0, t, 0, 1, t, 0); for (let k = 0; k < 4; k++) norm.push(0, 0, 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  const lines = new THREE.LineSegments(geo, gridMaterial(color, opacity, false));
  lines.renderOrder = -1;
  return lines;
}

const _camPos = new THREE.Vector3(), _viewDir = new THREE.Vector3(), _light = new THREE.Vector3(), _size = new THREE.Vector2();
// Feeds every grid material the per-frame camera state. subject is the world point the
// flashlight centres on; the near fade is measured against the lattice's own centre and radius.
export function updateGrids(grids, camera, renderer, subject) {
  camera.getWorldPosition(_camPos); camera.getWorldDirection(_viewDir); renderer.getDrawingBufferSize(_size);
  _light.copy(subject).project(camera);
  const ortho = camera.isOrthographicCamera ? 1 : 0;
  for (const g of grids) for (const m of g.isGroup ? g.children.map((c) => c.material) : [g.material]) {
    const u = m.uniforms;
    u.uCameraPos.value.copy(_camPos); u.uViewDir.value.copy(_viewDir); u.uResolution.value.copy(_size);
    u.uLightCenter.value.set(_light.x, _light.y); u.uOrtho.value = ortho;
    u.uCenter.value.copy(g.userData.center || subject); u.uRadius.value = g.userData.radius || 1;
  }
}
