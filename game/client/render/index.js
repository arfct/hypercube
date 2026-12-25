// The renderer: one WebGL canvas, the page's look (flat dark faces with no lights, 1 px line
// edges on top through polygon offset, eigengrau clear), the camera rig, the passes and the fades,
// and the three drawables the map and the builder draw with: solids (solids.js), strokes
// (strokes.js) and labels (labels.js). Geometry is built when state changes; a frame
// only moves objects and renders.
import * as THREE from "three";
import { C, SHADES } from "./palette.js";
import { updateGrids } from "./grid.js";
import { makeSolids } from "./solids.js";
import { makeStrokes } from "./strokes.js";
import { makeLabels } from "./labels.js";
import { createRig } from "./camera.js";
import { makeStarfield } from "./starfield.js";
import { FADE_LEVELS, fadeLevel } from "./zoom.js";

export { C } from "./palette.js";
export * from "./camera.js";

const DASH_PX = 4, GAP_PX = 3;

export function createView(canvas, labelLayer) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(new THREE.Color(C.BG), 1);
  renderer.sortObjects = true;
  renderer.autoClear = false; // the sky pass draws first, then the world over it
  const scene = new THREE.Scene();
  scene.scale.y = -1; // the page's handedness, see camera.js
  // render() works the scene's matrices out once a frame, not once a pass: the scene's own is set here.
  scene.updateMatrix(); scene.matrixWorld.copy(scene.matrix); scene.matrixWorldAutoUpdate = false;
  let width = canvas.clientWidth || innerWidth, height = canvas.clientHeight || innerHeight;
  const rig = createRig(width / height);
  const grids = new Set(), dashed = new Set();
  let worldPerPixel = 1, sky = null;

  const faceMaterials = SHADES.map((c) => new THREE.MeshBasicMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
  const lineMaterials = new Map();
  const lineMaterial = (color, opacity = 1) => {
    const key = color + opacity;
    if (!lineMaterials.has(key)) lineMaterials.set(key, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
    return lineMaterials.get(key);
  };
  const vertexLines = new THREE.LineBasicMaterial({ vertexColors: true });
  const vertexContours = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35 });
  const dashedMaterial = (color) => { const m = new THREE.LineDashedMaterial(color === undefined ? { vertexColors: true, dashSize: DASH_PX, gapSize: GAP_PX } : { color, dashSize: DASH_PX, gapSize: GAP_PX }); dashed.add(m); return m; };

  function lineGeometry(pos, colors) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    if (colors) g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }
  function dispose(obj) {
    obj.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    obj.parent?.remove(obj);
  }

  // The three drawables (plan 65): solids, strokes and labels.
  const solid = makeSolids({ scene, faceMaterials, lineMaterial, vertexLines, vertexContours, dashedMaterial, lineGeometry, dispose, fade });
  const stroke = makeStrokes({ scene, lineMaterial, dashedMaterial, lineGeometry, dispose, grids });
  const labels = makeLabels({ layer: labelLayer, project: (x, y, z) => rig.project(x, y, z, width, height), size: () => [width, height] });

  // The sky (starfield.js): its own scene, drawn under the world each frame through the world camera's pose.
  function starfield(seed) { sky = makeStarfield(seed); return sky; }
  function resize() {
    width = canvas.clientWidth || innerWidth; height = canvas.clientHeight || innerHeight;
    renderer.setSize(width, height, false);
    rig.resize(width / height);
    labels.changed();
  }

  // Orbiters (ships in space, loose ore, extractors, space structures) draw in a second pass over a
  // cleared depth buffer, so they are never hidden behind a planet (plan 20): overlay(handle, true)
  // moves a handle's objects to that pass.
  const ORBITER_LAYER = 1, UNDER_LAYER = 2;
  const rootOf = (handle) => handle.group || handle.line || handle.mesh;
  function overlay(handle, on) {
    rootOf(handle).traverse((o) => { if (on) o.layers.set(ORBITER_LAYER); else o.layers.set(0); });
  }
  // The body whose face is the ground draws in a pass of its own before the world while it turns
  // into the face (plan 65), so the ground and what stands on it are never behind the turning solid:
  // under(handle, true) moves a handle there. The pass runs only while something is in it.
  // The carrier (plan 72): a group under one transform, the identity but through a lift-off, when it is the move of
  // the body's face from the ground to where the solid has turned it; so the ground and what stands on it ride the
  // face as it sinks into the solid. carry(handle, true) puts a handle's objects in it; carryPose(m) sets the
  // transform (a Matrix4 in world cells), null for none. A carried handle is placed as any other.
  const carrier = new THREE.Group(); carrier.matrixAutoUpdate = false; scene.add(carrier);
  function carry(handle, on) {
    const root = rootOf(handle), to = on ? carrier : scene;
    if (root.parent !== to) to.add(root);
  }
  function carryPose(m) { if (m) carrier.matrix.copy(m); else carrier.matrix.identity(); carrier.matrixWorldNeedsUpdate = true; }
  const unders = new Set();
  function under(handle, on) {
    const root = rootOf(handle);
    if (unders.has(root) === on) return;
    if (on) unders.add(root); else unders.delete(root);
    root.traverse((o) => { o.layers.set(on ? UNDER_LAYER : 0); });
  }

  // Fades (plan 65): fade(handle, a) draws a handle's objects at opacity a, in FADE_LEVELS steps so
  // faded things share materials: each material has one copy per level, made when first used; the
  // top level is the material itself. Returns whether anything is left to draw.
  const faded = new Map();
  function fadedMaterial(m, level) {
    let set = faded.get(m);
    if (!set) faded.set(m, (set = new Array(FADE_LEVELS)));
    if (!set[level]) {
      const c = m.clone(); c.transparent = true; c.opacity = m.opacity * (level / FADE_LEVELS);
      if (m.map) c.map = m.map;
      if (dashed.has(m)) dashed.add(c);
      c.userData.fadeOf = m; set[level] = c;
    }
    return set[level];
  }
  const fadeOne = (m, level) => { if (m.userData.noFade) return m; const base = m.userData.fadeOf || m; return level >= FADE_LEVELS ? base : fadedMaterial(base, level); };
  function fade(handle, a) {
    const root = rootOf(handle), level = fadeLevel(a);
    if ((root.userData.fade ?? FADE_LEVELS) === level && !root.userData.refade) return level > 0;
    root.userData.fade = level; root.userData.refade = false;
    if (level > 0) root.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => fadeOne(m, level)) : fadeOne(o.material, level); });
    return level > 0;
  }

  const _subject = new THREE.Vector3(), last = { now: 0, subject: { x: 0, y: 0, z: 0 } };
  // Steps the camera, feeds the grids, renders. subject is where the flashlight centres.
  // Returns the CPU time of the render call in ms.
  function render(now, subject) {
    last.now = now; last.subject = subject;
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
    const camera = rig.update(now);
    worldPerPixel = (2 * rig.shown.halfH) / height;
    for (const m of dashed) { m.dashSize = DASH_PX * worldPerPixel; m.gapSize = GAP_PX * worldPerPixel; }
    _subject.set(subject.x, -subject.y, subject.z || 0);
    updateGrids(grids, camera, renderer, _subject);
    const t0 = performance.now();
    renderer.clear();
    if (sky) sky.render(renderer, rig, camera, width, height);
    // The scene's matrices are worked out once a frame, not once a pass.
    scene.updateMatrixWorld();
    if (unders.size) { camera.layers.set(UNDER_LAYER); renderer.render(scene, camera); renderer.clearDepth(); }
    camera.layers.set(0); renderer.render(scene, camera);
    renderer.clearDepth();
    camera.layers.set(ORBITER_LAYER); renderer.render(scene, camera);
    camera.layers.set(0);
    labels.settle();
    return performance.now() - t0;
  }

  // The last frame again, copied to a 2D canvas in the same task: the WebGL buffer is cleared once it is shown.
  function snapshot() {
    render(last.now, last.subject);
    const copy = document.createElement("canvas");
    copy.width = canvas.width; copy.height = canvas.height;
    copy.getContext("2d").drawImage(canvas, 0, 0);
    return copy;
  }

  resize();
  return {
    renderer, scene, rig, solid, stroke, label: labels.label, labelsChanged: labels.changed, starfield, overlay, under, carry, carryPose, fade, render, snapshot, resize,
    // Compiles every material in the scene now and uploads every geometry, hidden objects too, so the
    // first frame that shows one (build mode's lattices, the ground) waits on neither its shader nor its
    // buffers. renderer.compile alone walks only visible objects and uploads no buffers, and a program's
    // first use (its link status read back) still stalls the frame that draws with it; so the whole
    // scene is drawn once, unculled, into one pixel of the canvas (a render target would build other
    // programs: its colour space is not the canvas's), and put back as it was. The next frame clears it.
    compile() {
      const hidden = [], culled = [];
      scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      const mask = rig.camera.layers.mask;
      try {
        renderer.compile(scene, rig.camera);
        renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1);
        rig.camera.layers.enableAll();
        renderer.render(scene, rig.camera);
      } finally {
        renderer.setScissorTest(false);
        rig.camera.layers.mask = mask;
        for (const o of hidden) o.visible = false;
        for (const o of culled) o.frustumCulled = true;
      }
    },
    get width() { return width; }, get height() { return height; },
    /** fn() returns the rects (CSS pixels) no world label may be drawn over. */
    set labelGuard(fn) { labels.guard(fn); },
    // World units per CSS pixel at the frame centre's depth; under a perspective lens a point nearer
    // the camera gets fewer, so anything sized in pixels at a point uses worldPerPixelAt there.
    get worldPerPixel() { return worldPerPixel; },
    worldPerPixelAt: (x, y, z) => rig.worldPerPixelAt(x, y, z || 0, height),
    get skyFov() { return sky ? sky.fov : null; },
    get sky() { return sky ? { ...sky.pose, mlim: sky.mlim } : null; },
    project: (x, y, z) => rig.project(x, y, z, width, height),
    // CSS pixel to the point on the plane z = level (the ground by default): the ray through the pixel meets the plane.
    unproject: (px, py, level) => rig.unproject(px, py, width, height, level),
    pickPlane: (px, py, level) => rig.unproject(px, py, width, height, level),
    rayAt: (px, py) => rig.rayAt(px, py, width, height),
  };
}
