// Thumbnails for the piece picker: one piece (or a small stack of pieces) rendered with the same
// geometry and materials as the world (pieces.js, the page's look) by an offscreen renderer under
// the compass camera at the flat lens (camera.js), on an eigengrau tile, to a data URL. About fifteen tiles are redrawn when a
// pick changes; each is one render of a few hundred triangles.
import * as THREE from "three";
import { C, SHADES } from "./palette.js";
import { mergePieces } from "./pieces.js";
import { facesGeometry } from "./bodies.js";
import { createRig, COMPASS_ELEVATION, FLAT_FOV } from "./camera.js";

export const THUMB_PX = 44;
const DASH_PX = 3, GAP_PX = 2;
let r = null;

function setup() {
  if (r) return r;
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(THUMB_PX, THUMB_PX, false);
  renderer.setClearColor(new THREE.Color(C.BG), 1);
  const scene = new THREE.Scene();
  scene.scale.y = -1; // the page's handedness, as in index.js
  r = {
    renderer, scene, rig: createRig(1),
    faces: SHADES.map((c) => new THREE.MeshBasicMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })),
    lines: new THREE.LineBasicMaterial({ vertexColors: true }),
    contours: new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35 }),
    frames: new THREE.LineDashedMaterial({ vertexColors: true, dashSize: 1, gapSize: 1 }),
  };
  return r;
}

// pieces: the list mergePieces() takes, in cell units. The frame is centred on `centre` with
// `halfH` world units of half-height, seen at 30 degrees from the given azimuth (the current
// compass view by default, so a thumbnail shows the piece as the world will).
export function renderThumb(pieces, { centre = { x: 0.5, y: 0.5, z: 0.45 }, halfH = 1.05, az = 45 } = {}) {
  const t = setup(), group = new THREE.Group();
  t.scene.add(group);
  const m = mergePieces(pieces);
  const line = (pos, colors, mat, dashed) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const l = new THREE.LineSegments(g, mat); if (dashed) l.computeLineDistances(); l.frustumCulled = false; group.add(l);
  };
  const faces = new THREE.Mesh(facesGeometry(m.faces), t.faces); faces.frustumCulled = false; group.add(faces);
  if (m.lines.length) line(m.lines, m.lineColors, t.lines);
  if (m.contours.length) line(m.contours, m.contourColors, t.contours);
  const wpp = (2 * halfH) / THUMB_PX;
  t.frames.dashSize = DASH_PX * wpp; t.frames.gapSize = GAP_PX * wpp;
  if (m.frames.length) line(m.frames, m.frameColors, t.frames, true);
  t.rig.set({ centre, az, el: COMPASS_ELEVATION, halfH, fov: FLAT_FOV }, { animate: false });
  const camera = t.rig.update(performance.now());
  t.renderer.render(t.scene, camera);
  const url = t.renderer.domElement.toDataURL("image/png");
  group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  t.scene.remove(group);
  return url;
}
