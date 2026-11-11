// The renderer: one WebGL canvas, the page's look (flat dark faces with no lights, 1 px line
// edges on top through polygon offset, eigengrau clear), the camera rig, the grids, and the
// handles the map and the builder draw with. Geometry is built when state changes; a frame
// only moves objects and renders.
import * as THREE from "three";
import { C, SHADES } from "./palette.js";
import { mergePieces, pieceData } from "./pieces.js";
import { facesGeometry } from "./bodies.js";
import { polyData } from "./polyhedra.js";
import { makeLattice, makeSubcell, updateGrids } from "./grid.js";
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
  const grids = new Set(), dashed = new Set(), labels = new Set();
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

  // A station: any list of pieces merged into one faces mesh, one line set, one contour set and
  // one dashed frame set. set(pieces) rebuilds; the frame dash runs in pixels.
  function station() {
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
  function boxes() {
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
    return { group, set, remove() { for (const child of [...group.children]) child.dispose?.(); faceGeo.dispose(); lineGeo.dispose(); scene.remove(group); } };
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
    return {
      group, data: d, place(x, y, z, r) { group.position.set(x, y, z + r); group.scale.setScalar(r); }, spin(a) { group.rotation.set(0, 0, a); },
      // A full pose (faceground.js): the centre, the turn as a quaternion and the circumradius; the ring hides while the body is posed into its face.
      pose(p) { group.position.set(p.x, p.y, p.z); group.quaternion.copy(p.q); group.scale.setScalar(p.r); },
      // The ring fades out as the body turns into its face.
      showRing(a) { if (ringLine) ringLine.visible = fade({ line: ringLine }, a); },
      remove: () => dispose(group),
    };
  }

  // Unit shapes, built once and shared: a ring, a square and a trail are one of these under a
  // transform, so placing one each frame uploads nothing (plan 65).
  const unitCircles = new Map();
  function unitCircle(segments) {
    let g = unitCircles.get(segments);
    if (!g) {
      const a = new Float32Array(segments * 3);
      for (let i = 0; i < segments; i++) { const t = (i / segments) * 2 * Math.PI; a[i * 3] = Math.cos(t); a[i * 3 + 1] = Math.sin(t); }
      g = lineGeometry(a); g.userData.shared = true; unitCircles.set(segments, g);
    }
    return g;
  }
  const unitSquare = lineGeometry(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])); unitSquare.userData.shared = true;

  // A circle on a horizontal plane, faded: orbits (decision 15). Dashed in pixels when `dash`
  // (a base's perimeter, plan 60; the dash ignores the opacity): the dash is measured on the unit
  // circle, so the material's scale carries the radius.
  function circle(color, opacity = 0.3, segments = 96, dash = false) {
    const line = new THREE.LineLoop(unitCircle(segments), dash ? dashedMaterial(color) : lineMaterial(color, opacity));
    if (dash) line.computeLineDistances();
    scene.add(line);
    return {
      line,
      place(cx, cy, z, r) { line.position.set(cx, cy, z); line.scale.set(r, r, 1); if (dash) line.material.scale = r; },
      show(on) { line.visible = on; },
      remove: () => dispose(line),
    };
  }

  // An orbit that fades out over one turn (decision 15): full opacity at the body, falling to nothing
  // a whole turn behind it, so the ring reads as the path the body has come along. Built once round
  // the origin; aim(angle, dir) turns it so the bright end sits at the body's angle with the fade
  // trailing against its direction of travel (dir +1 for anticlockwise). A unit ring under a transform.
  function trail(color, opacity = 0.3, segments = 128) {
    const pos = new Float32Array((segments + 1) * 3), rgba = new Float32Array((segments + 1) * 4), c = new THREE.Color(color);
    for (let i = 0; i <= segments; i++) { const u = i / segments; rgba.set([c.r, c.g, c.b, opacity * (1 - u)], i * 4); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(rgba, 4));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    scene.add(line);
    let dir = 1;
    const build = () => {
      const a = geo.attributes.position.array;
      for (let i = 0; i <= segments; i++) { const t = -dir * (i / segments) * 2 * Math.PI; a[i * 3] = Math.cos(t); a[i * 3 + 1] = Math.sin(t); a[i * 3 + 2] = 0; }
      geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
    };
    build();
    return {
      line,
      place(cx, cy, z, radius) { line.position.set(cx, cy, z); line.scale.set(radius, radius, 1); },
      aim(angle, d = 1) { const nd = d >= 0 ? 1 : -1; if (nd !== dir) { dir = nd; build(); } line.rotation.z = angle; },
      show(on) { line.visible = on; },
      remove() { scene.remove(line); geo.dispose(); line.material.dispose(); },
    };
  }

  // A loop of up to `max` points anywhere in space: the lit outline of a face under the pointer.
  function loop(color, max = 8) {
    const geo = lineGeometry(new Float32Array(max * 3));
    geo.setDrawRange(0, 0);
    const line = new THREE.LineLoop(geo, lineMaterial(color));
    line.frustumCulled = false; scene.add(line);
    return {
      line,
      set(points) { const a = geo.attributes.position.array, n = Math.min(points.length, max); for (let i = 0; i < n; i++) { a[i * 3] = points[i][0]; a[i * 3 + 1] = points[i][1]; a[i * 3 + 2] = points[i][2]; } geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; },
      show(on) { line.visible = on; },
      remove: () => dispose(line),
    };
  }
  // The twelve edges of a unit cube, for the lit outline of a block under the pointer.
  const boxEdges = new Float32Array([0,0,0, 1,0,0, 1,0,0, 1,1,0, 1,1,0, 0,1,0, 0,1,0, 0,0,0, 0,0,1, 1,0,1, 1,0,1, 1,1,1, 1,1,1, 0,1,1, 0,1,1, 0,0,1, 0,0,0, 0,0,1, 1,0,0, 1,0,1, 1,1,0, 1,1,1, 0,1,0, 0,1,1]);
  function box(color) {
    const line = new THREE.LineSegments(lineGeometry(boxEdges), lineMaterial(color));
    line.frustumCulled = false; scene.add(line);
    return { line, place(x, y, z, size = 1, rot = 0) { line.position.set(x, y, z); line.scale.setScalar(size); line.rotation.z = rot; }, show(on) { line.visible = on; }, remove: () => dispose(line) };
  }

  // An outline of points on a horizontal plane: the face of a body projected to the ground.
  function outline(color, max = 16) {
    const geo = lineGeometry(new Float32Array(max * 3));
    geo.setDrawRange(0, 0);
    const line = new THREE.LineLoop(geo, lineMaterial(color));
    line.frustumCulled = false; scene.add(line);
    return {
      line,
      set(points, z = 0) { const a = geo.attributes.position.array, n = Math.min(points.length, max); for (let i = 0; i < n; i++) { a[i * 3] = points[i][0]; a[i * 3 + 1] = points[i][1]; a[i * 3 + 2] = z; } geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; },
      show(on) { line.visible = on; },
      remove: () => dispose(line),
    };
  }

  // A flag: a pole and a triangle, chartreuse, height 1 before scaling. The triangle lies in the
  // x-z plane, so it is seen from every compass view.
  const flagTri = new THREE.BufferGeometry(); flagTri.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1, 0.78, 0, 0.72, 0, 0, 0.45, 0, 0, 1, 0, 0, 0.45, 0.78, 0, 0.72], 3));
  const flagPole = lineGeometry(new Float32Array([0, 0, 0, 0, 0, 1]));
  const flagFill = new THREE.MeshBasicMaterial({ color: C.FLAG, side: THREE.DoubleSide });
  function flag() {
    const group = new THREE.Group();
    group.add(new THREE.Line(flagPole, lineMaterial(C.FLAG)), new THREE.Mesh(flagTri, flagFill));
    scene.add(group);
    return { group, place(x, y, z, h) { group.position.set(x, y, z); group.scale.setScalar(h); }, remove: () => dispose(group) };
  }

  // A square on a horizontal plane: orbits, markers, ranges. Solid or dashed in pixels. The unit
  // square under a transform; corners() gives its corners in world coordinates.
  function square(color, dash = false) {
    const line = new THREE.LineLoop(unitSquare, dash ? dashedMaterial(color) : lineMaterial(color));
    if (dash) line.computeLineDistances();
    scene.add(line);
    let at = { cx: 0, cy: 0, z: 0, half: 1, rot: 0 };
    return {
      line,
      // rot turns the square about its centre (radians, counter-clockwise in game coordinates).
      place(cx, cy, z, half, rot = 0) { at = { cx, cy, z, half, rot }; line.position.set(cx, cy, z); line.scale.set(half, half, 1); line.rotation.z = rot; if (dash) line.material.scale = half; },
      corners() { const c = Math.cos(at.rot) * at.half, s = Math.sin(at.rot) * at.half; return [[at.cx - c + s, at.cy - s - c, at.z], [at.cx + c + s, at.cy + s - c, at.z], [at.cx + c - s, at.cy + s + c, at.z], [at.cx - c - s, at.cy - s + c, at.z]]; },
      show(on) { line.visible = on; },
      remove: () => dispose(line),
    };
  }

  // A polyline of up to `max` points, solid or dashed: trails, the heading line, the thrust line.
  function polyline(color, max = 64, dash = false, opacity = 1) {
    const geo = lineGeometry(new Float32Array(max * 3));
    geo.setDrawRange(0, 0);
    const line = new THREE.Line(geo, dash ? dashedMaterial(color) : lineMaterial(color, opacity));
    line.frustumCulled = false;
    scene.add(line);
    let drawn = 0;
    return {
      line,
      set(points) {
        const a = geo.attributes.position.array, n = Math.min(points.length, max);
        if (!n && !drawn) return; // nothing drawn before or now: nothing to upload
        drawn = n;
        for (let i = 0; i < n; i++) { a[i * 3] = points[i][0]; a[i * 3 + 1] = points[i][1]; a[i * 3 + 2] = points[i][2]; }
        geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; if (dash) line.computeLineDistances();
      },
      show(on) { line.visible = on; },
      remove: () => dispose(line),
    };
  }

  function lattice(opts) { const l = makeLattice(opts); grids.add(l); scene.add(l); return { line: l, show(on) { l.visible = on; }, remove: () => { grids.delete(l); dispose(l); } }; }
  // The sky (starfield.js): its own scene, drawn under the world each frame through the world camera's pose.
  function starfield(seed) { sky = makeStarfield(seed); return sky; }
  function subcell() {
    const l = makeSubcell(); grids.add(l); scene.add(l);
    return { line: l, place(x, y, z, size = 1, rot = 0) { l.position.set(x, y, z); l.scale.setScalar(size); l.rotation.z = rot; }, show(on) { l.visible = on; }, remove: () => { grids.delete(l); dispose(l); } };
  }

  // HTML labels in the page's type, placed at a world point each frame. priority orders the
  // overlap check at render: when two anchors come within LABEL_GAP_PX, the lower one hides.
  function label(color, priority = 0) {
    const el = document.createElement("div");
    el.className = "lbl"; el.style.color = color; labelLayer.appendChild(el);
    const h = {
      el, priority, px: 0, py: 0, w: 0, h: 0, stale: true, on: false, shown: false, blocked: false, clearSince: undefined,
      // dy: a screen offset in pixels, down positive, for a label that sits below its point.
      // sym: an item symbol drawn before the text at twice its size.
      // mid: centre the label on its point instead of standing it above.
      place(x, y, z, text, dy = 0, sym = "", mid = false) {
        const [px, py, depth] = rig.project(x, y, z, width, height);
        h.on = !(depth > 1 || px < -200 || px > width + 200 || py < -50 || py > height + 50);
        if (!h.on) return;
        h.px = px; h.py = py + dy; h.mid = mid;
        if (h.text !== text || h.sym !== sym) {
          h.text = text; h.sym = sym; h.stale = true; el.textContent = "";
          if (sym) { const s = document.createElement("span"); s.className = "sym"; s.textContent = sym; el.appendChild(s); }
          if (text) el.append(sym ? ` ${text}` : text);
        }
        el.style.transform = mid ? `translate(-50%, -50%) translate(${px.toFixed(1)}px, ${(py + dy).toFixed(1)}px)` : `translate(-50%, -100%) translate(${px.toFixed(1)}px, ${(py - 6 + dy).toFixed(1)}px)`;
      },
      show(on) { h.on = on; },
      remove() { el.remove(); labels.delete(h); },
    };
    labels.add(h);
    return h;
  }
  // Two labels collide when their boxes (anchored bottom-centre) would meet with LABEL_GAP_PX
  // between them. The check has hysteresis so nothing toggles frame to frame: a label that is
  // shown stays shown until a higher one overlaps it by more than its own height; one that was
  // hidden comes back only after LABEL_CLEAR_MS of clear space.
  // A label whose box meets a guard (a HUD panel's rect, from main.js) hides at once and returns at
  // once: the top-left checklist and the telemetry are text too, and a world label under them reads as theirs.
  const LABEL_GAP_PX = 6, LABEL_CLEAR_MS = 500;
  let labelGuard = null;
  function settleLabels() {
    const kept = [], now = performance.now(), guards = labelGuard ? labelGuard() : [];
    for (const h of [...labels].sort((a, b) => b.priority - a.priority)) {
      let visible = h.on;
      // A label's size is read when its text changes (or the type's size, labelsChanged), not every
      // frame: the read forces a layout. A hidden label reads 0, so it stays stale until it is shown.
      if (visible && (h.stale || !h.w)) { const w = h.el.offsetWidth, hh = h.el.offsetHeight; if (w) { h.w = w; h.h = hh; h.stale = false; } }
      if (visible && guards.some((g) => h.px + h.w / 2 > g.left - LABEL_GAP_PX && h.px - h.w / 2 < g.right + LABEL_GAP_PX && (h.mid ? h.py + h.h / 2 : h.py) > g.top - LABEL_GAP_PX && (h.mid ? h.py - h.h / 2 : h.py - h.h - 6) < g.bottom + LABEL_GAP_PX)) { visible = false; h.guarded = true; }
      else h.guarded = false;
      if (visible) {
        const was = h.shown || h.wasGuarded;
        let clear = true, deep = false;
        for (const k of kept) {
          const dx = Math.abs(k.px - h.px) - (k.w + h.w) / 2, dy = Math.abs(k.py - h.py) - Math.max(k.h, h.h);
          if (dx < LABEL_GAP_PX && dy < LABEL_GAP_PX) clear = false;
          if (dx < -h.h && dy < -h.h) deep = true;
        }
        if (clear) { if (h.clearSince === undefined) h.clearSince = now; } else h.clearSince = undefined;
        // Only a label that a collision hid waits for its clear space; one that was off (unselected, off screen) returns at once.
        visible = was ? !deep : clear && (!h.blocked || now - h.clearSince >= LABEL_CLEAR_MS);
        h.blocked = !visible;
      } else { h.clearSince = undefined; h.blocked = false; }
      h.wasGuarded = h.guarded;
      if (visible) kept.push(h);
      h.shown = visible;
      h.el.style.display = visible ? "" : "none";
    }
  }

  // The type changed size (the window, the font scale): every label is measured again.
  function labelsChanged() { for (const h of labels) h.stale = true; }
  function resize() {
    width = canvas.clientWidth || innerWidth; height = canvas.clientHeight || innerHeight;
    renderer.setSize(width, height, false);
    rig.resize(width / height);
    labelsChanged();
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

  const _subject = new THREE.Vector3();
  // Steps the camera, feeds the grids, renders. subject is where the flashlight centres.
  // Returns the CPU time of the render call in ms.
  function render(now, subject) {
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
    settleLabels();
    return performance.now() - t0;
  }

  resize();
  return {
    renderer, scene, rig, station, boxes, body, circle, trail, outline, loop, box, flag, square, polyline, lattice, starfield, subcell, label, labelsChanged, overlay, under, fade, render, resize,
    // Compiles every material in the scene now (hidden objects too), so the first frame that shows one does not wait on its shader.
    compile() { renderer.compile(scene, rig.camera); },
    get width() { return width; }, get height() { return height; },
    /** fn() returns the rects (CSS pixels) no world label may be drawn over. */
    set labelGuard(fn) { labelGuard = fn; },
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
