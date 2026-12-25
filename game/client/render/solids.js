// Solids (plan 65): everything with faces is one of these. solid() is a list of pieces merged into
// one faces mesh and its line sets (a base, a ship, a figure); solid({ instanced: true }) is boxes
// by the thousand, one unit box drawn once per box (the ground's rock); solid({ body: shape, color,
// ring }) is a body, one polyhedron on a vertex; solid({ flag: true }) is the builder's flag. All
// take the two face shades and draw their edges as one-pixel lines on top.
import * as THREE from "three";
import { C } from "./palette.js";
import { mergePieces, pieceData } from "./pieces.js";
import { facesGeometry } from "./bodies.js";
import { polyData } from "./polyhedra.js";
import { FADE_LEVELS } from "./zoom.js";

export function makeSolids({ scene, faceMaterials, lineMaterial, vertexLines, vertexContours, dashedMaterial, lineGeometry, dispose, fade }) {
  // A station: any list of pieces merged into one faces mesh, one line set, one contour set and
  // one dashed frame set. set(pieces) rebuilds; the frame dash runs in pixels.
  function pieces() {
    const group = new THREE.Group(); scene.add(group);
    const content = new THREE.Group(), fxGroup = new THREE.Group(); group.add(content, fxGroup);
    let frameMat = null;
    const adopt = (o) => o.traverse((c) => { c.layers.mask = group.layers.mask; });
    function set(pieces) {
      for (const child of [...content.children]) dispose(child);
      const m = mergePieces(pieces);
      const faces = new THREE.Mesh(facesGeometry(m.faces), faceMaterials); faces.frustumCulled = false; content.add(faces);
      if (m.lines.length) { const l = new THREE.LineSegments(lineGeometry(m.lines, m.lineColors), vertexLines); l.frustumCulled = false; content.add(l); }
      if (m.contours.length) { const l = new THREE.LineSegments(lineGeometry(m.contours, m.contourColors), vertexContours); l.frustumCulled = false; content.add(l); }
      if (m.frames.length) {
        if (!frameMat) frameMat = dashedMaterial();
        const l = new THREE.LineSegments(lineGeometry(m.frames, m.frameColors), frameMat); l.computeLineDistances(); l.frustumCulled = false; content.add(l);
      }
      adopt(content);
      if ((group.userData.fade ?? FADE_LEVELS) < FADE_LEVELS) { group.userData.refade = true; fade({ group }, group.userData.fade / FADE_LEVELS); }
    }
    // Block status (plan 62): overlays over the merged pieces, one per key, each a piece's models as their own
    // lines in one colour at an opacity (and their faces when `faces`, so a scaled-up copy hides the block under
    // it), scaled by `scale` about (px, py, pz). Built once per key; fx(list) shows those listed and drops the rest.
    const fxs = new Map();
    function fx(list) {
      for (const o of fxs.values()) o.seen = false;
      for (const e of list) {
        let o = fxs.get(e.key);
        if (!o) {
          const m = mergePieces(typeof e.models === "function" ? e.models() : e.models), g = new THREE.Group(), mat = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false });
          mat.userData.noFade = true; group.userData.refade = true; // its opacity is its own, set each frame
          const f = new THREE.Mesh(facesGeometry(m.faces), faceMaterials); f.frustumCulled = false; g.add(f);
          const l = new THREE.LineSegments(lineGeometry(m.lines), mat); l.frustumCulled = false; g.add(l);
          o = { g, mat, faces: f }; fxs.set(e.key, o); fxGroup.add(g); adopt(g);
        }
        o.seen = true; o.faces.visible = !!e.faces;
        o.mat.color.set(e.color); o.mat.opacity = e.opacity;
        o.g.scale.setScalar(e.scale); o.g.position.set(e.px * (1 - e.scale), e.py * (1 - e.scale), e.pz * (1 - e.scale));
      }
      for (const [k, o] of fxs) if (!o.seen) { dispose(o.g); o.mat.dispose(); fxs.delete(k); }
    }
    return { group, set, fx, remove: () => { for (const o of fxs.values()) o.mat.dispose(); dispose(group); } };
  }

  // Boxes by the thousand (the ground's rock, plan 65): one unit box drawn once per box, so a
  // surface uploads a matrix a box instead of every box's corners. set(boxes) takes the station's
  // box pieces ({ x, y, z, w, d, h, color }); the lines are in each box's colour.
  function instanced() {
    const group = new THREE.Group(); scene.add(group);
    const unit = pieceData("box", "", "straight");
    const faceGeo = facesGeometry(unit.tris), lineGeo = lineGeometry(new Float32Array(unit.lines));
    faceGeo.userData.shared = lineGeo.userData.shared = true;
    // Instanced objects have materials of their own: one material drawn both ways makes the renderer
    // swap its program every frame.
    const boxFaces = faceMaterials.map((fm) => fm.clone()), boxLines = new Map();
    const boxLine = (color) => { if (!boxLines.has(color)) boxLines.set(color, new THREE.LineBasicMaterial({ color })); return boxLines.get(color); };
    const m = new THREE.Matrix4();
    function set(list) {
      for (const child of [...group.children]) { group.remove(child); child.dispose?.(); }
      const byColor = new Map();
      for (const b of list) { if (!byColor.has(b.color)) byColor.set(b.color, []); byColor.get(b.color).push(b); }
      for (const [color, bs] of byColor) {
        const faces = new THREE.InstancedMesh(faceGeo, boxFaces, bs.length);
        bs.forEach((b, i) => { m.makeScale(b.w, b.d, b.h).setPosition(b.x, b.y, b.z); faces.setMatrixAt(i, m); });
        // The lines are line segments drawn the same way: the renderer instances any object that says it is instanced.
        const lines = new THREE.LineSegments(lineGeo, boxLine(color));
        lines.isInstancedMesh = true; lines.instanceMatrix = faces.instanceMatrix; lines.instanceColor = null; lines.morphTexture = null; lines.count = bs.length;
        faces.frustumCulled = lines.frustumCulled = false;
        group.add(faces, lines);
      }
      if ((group.userData.fade ?? FADE_LEVELS) < FADE_LEVELS) { group.userData.refade = true; fade({ group }, group.userData.fade / FADE_LEVELS); }
    }
    return { group, set, remove() { for (const child of [...group.children]) child.dispose?.(); faceGeo.dispose(); lineGeo.dispose(); group.removeFromParent(); } };
  }

  // A body: a polyhedron by name (polyhedra.js), faces, edges in its colour, the ring in dim lavender
  // (never the body's own pink, or an unexplored ringed cube reads as one tangled double solid, #206)
  // as the body's own midline outline scaled out, so it has as many sides as the body has there. place() moves it so its bottom vertex sits at (x, y, z) and
  // scales it to the circumradius r; spin() turns it about its axis.
  function body(color, ring = false, shape = "cube") {
    const d = polyData(shape), group = new THREE.Group();
    group.add(new THREE.Mesh(facesGeometry(d.tris), faceMaterials));
    group.add(new THREE.LineSegments(lineGeometry(d.lines), lineMaterial(color)));
    let ringLine = null;
    if (ring) { const rr = 1.5; ringLine = new THREE.LineLoop(lineGeometry(new Float32Array(d.ring.flatMap(([x, y]) => [x * rr, y * rr, 0]))), lineMaterial(C.DIM, 0.7)); group.add(ringLine); }
    scene.add(group);
    // The face a landing comes down on (#178): chartreuse, a faint fill and its outline, a hair outside the body so
    // it lies over the shade. n is the sim face's normal in polyData's frame, matched to the face nearest it; null clears.
    let mark = null, markKey = null;
    function markFace(n) {
      const key = n ? n.join() : null;
      if (key === markKey) return;
      markKey = key;
      if (mark) { dispose(mark); mark = null; }
      if (!n) return;
      let best = d.faces[0], bd = -2;
      for (const f of d.faces) { const t = f.n[0] * n[0] + f.n[1] * n[1] + f.n[2] * n[2]; if (t > bd) { bd = t; best = f; } }
      const L = best.loop, fan = [];
      for (let i = 1; i + 1 < L.length; i++) fan.push(...L[0], ...L[i], ...L[i + 1]);
      const edge = L.flatMap((a, i) => [...a, ...L[(i + 1) % L.length]]);
      mark = new THREE.Group();
      const fill = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(fan, 3)), new THREE.MeshBasicMaterial({ color: C.FLAG, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      const line = new THREE.LineSegments(lineGeometry(new Float32Array(edge)), lineMaterial(C.FLAG));
      fill.frustumCulled = line.frustumCulled = false;
      mark.add(fill, line); mark.scale.setScalar(1.006); group.add(mark);
    }
    return {
      markFace, group, data: d, place(x, y, z, r) { group.position.set(x, y, z + r); group.scale.setScalar(r); }, spin(a) { group.rotation.set(0, 0, a); },
      // A full pose (faceground.js): the centre, the turn as a quaternion and the circumradius; the ring hides while the body is posed into its face.
      pose(p) { group.position.set(p.x, p.y, p.z); group.quaternion.copy(p.q); group.scale.setScalar(p.r); },
      // The ring fades out as the body turns into its face.
      showRing(a) { if (ringLine) ringLine.visible = fade({ line: ringLine }, a); },
      remove: () => dispose(group),
    };
  }

  // A flag: a pole and a triangle, chartreuse, height 1 before scaling. The triangle lies in the
  // x-z plane, so it is seen from every compass view.
  const flagTri = new THREE.BufferGeometry(); flagTri.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1, 0.78, 0, 0.72, 0, 0, 0.45, 0, 0, 1, 0, 0, 0.45, 0.78, 0, 0.72], 3));
  const flagPole = lineGeometry(new Float32Array([0, 0, 0, 0, 0, 1]));
  flagTri.userData.shared = flagPole.userData.shared = true;
  const flagFill = new THREE.MeshBasicMaterial({ color: C.FLAG, side: THREE.DoubleSide });
  function flag() {
    const group = new THREE.Group();
    group.add(new THREE.Line(flagPole, lineMaterial(C.FLAG)), new THREE.Mesh(flagTri, flagFill));
    scene.add(group);
    return { group, place(x, y, z, h) { group.position.set(x, y, z); group.scale.setScalar(h); }, remove: () => dispose(group) };
  }

  return ({ body: shape, color, ring = false, instanced: many = false, flag: asFlag = false } = {}) => (shape ? body(color, ring, shape) : many ? instanced() : asFlag ? flag() : pieces());
}
