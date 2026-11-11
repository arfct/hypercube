// Strokes (plan 65): every line that is not a solid's edge is one of these, in one line style: one
// pixel wide, a colour at an opacity, solid or dashed in pixels, faded by view.fade.
//   stroke({ color, max, closed })      up to `max` points set each time they change: a trail, a
//                                       heading line, the outline of a face (closed)
//   stroke({ color, shape })            a unit shape under a transform, so placing it uploads nothing:
//                                       "circle" (segments, 96 by default), "square" (half-side 1),
//                                       "cube" (the twelve edges of a unit cube), "trail" (a ring that
//                                       fades out over one turn behind its bright end), "subcell"
//                                       (the half-cell grid of one cell)
//   stroke({ grid })                    a square lattice under the flashlight fade (grid.js)
// Every handle has place(x, y, z, scale, rot), show(on) and remove(); points take set(points, z).
import * as THREE from "three";
import { makeLattice, makeSubcell } from "./grid.js";

// The twelve edges of a unit cube, for the lit outline of a block under the pointer.
const CUBE_EDGES = [0,0,0, 1,0,0, 1,0,0, 1,1,0, 1,1,0, 0,1,0, 0,1,0, 0,0,0, 0,0,1, 1,0,1, 1,0,1, 1,1,1, 1,1,1, 0,1,1, 0,1,1, 0,0,1, 0,0,0, 0,0,1, 1,0,0, 1,0,1, 1,1,0, 1,1,1, 0,1,0, 0,1,1];

export function makeStrokes({ scene, lineMaterial, dashedMaterial, lineGeometry, dispose, grids }) {
  // Unit shapes, built once and shared.
  const shapes = new Map();
  const shared = (key, make) => { let g = shapes.get(key); if (!g) { g = make(); g.userData.shared = true; shapes.set(key, g); } return g; };
  const ring = (segments, turn = 1) => { const n = turn < 0 ? segments + 1 : segments, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = turn * (i / segments) * 2 * Math.PI; a[i * 3] = Math.cos(t); a[i * 3 + 1] = Math.sin(t); } return a; };
  const circle = (segments) => shared(`circle${segments}`, () => lineGeometry(ring(segments)));
  const square = () => shared("square", () => lineGeometry(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])));
  const cube = () => shared("cube", () => lineGeometry(new Float32Array(CUBE_EDGES)));
  // A trail's ring runs clockwise from its bright end, its opacity falling to nothing a whole turn behind.
  const trail = (color, opacity, segments) => shared(`trail${color}|${opacity}|${segments}`, () => {
    const g = lineGeometry(ring(segments, -1)), rgba = new Float32Array((segments + 1) * 4), c = new THREE.Color(color);
    for (let i = 0; i <= segments; i++) rgba.set([c.r, c.g, c.b, opacity * (1 - i / segments)], i * 4);
    g.setAttribute("color", new THREE.BufferAttribute(rgba, 4));
    return g;
  });
  const tapered = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });

  return function stroke({ color, opacity = 1, dash = false, shape = null, segments, max = 64, closed = false, grid = null } = {}) {
    if (grid || shape === "subcell") {
      const l = grid ? makeLattice(grid) : makeSubcell(); grids.add(l); scene.add(l);
      return { line: l, place(x, y, z, size = 1, rot = 0) { l.position.set(x, y, z); l.scale.setScalar(size); l.rotation.z = rot; }, show(on) { l.visible = on; }, remove: () => { grids.delete(l); dispose(l); } };
    }
    const material = shape === "trail" ? tapered : dash ? dashedMaterial(color) : lineMaterial(color, opacity);
    let line, geo = null;
    if (shape === "circle") line = new THREE.LineLoop(circle(segments ?? 96), material);
    else if (shape === "square") line = new THREE.LineLoop(square(), material);
    else if (shape === "cube") line = new THREE.LineSegments(cube(), material);
    else if (shape === "trail") line = new THREE.Line(trail(color, opacity, segments ?? 128), material);
    else { geo = lineGeometry(new Float32Array(max * 3)); geo.setDrawRange(0, 0); line = new (closed ? THREE.LineLoop : THREE.Line)(geo, material); }
    if (dash && shape) line.computeLineDistances();
    if (!shape || shape === "cube") line.frustumCulled = false;
    scene.add(line);
    let at = { x: 0, y: 0, z: 0, s: 1, rot: 0 }, dir = 1, drawn = 0;
    return {
      line,
      // The points, each [x, y] on the plane z or [x, y, z]; nothing is uploaded while there is nothing to draw.
      set(points, z = 0) {
        const a = geo.attributes.position.array, n = Math.min(points.length, max);
        if (!n && !drawn) return;
        drawn = n;
        for (let i = 0; i < n; i++) { a[i * 3] = points[i][0]; a[i * 3 + 1] = points[i][1]; a[i * 3 + 2] = points[i][2] ?? z; }
        geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; if (dash) line.computeLineDistances();
      },
      // A shape's centre, its size (a circle's radius, a square's half-side, a cube's side) and its turn
      // about the centre (radians, counter-clockwise in game coordinates). A dash is measured on the
      // unit shape, so the material's scale carries the size.
      place(x, y, z, s = 1, rot = 0) { at = { x, y, z, s, rot }; line.position.set(x, y, z); line.scale.set(s, s * dir, s); line.rotation.z = rot; if (dash) line.material.scale = s; },
      // A trail's bright end at `angle`, the fade trailing against the direction of travel (d +1 for anticlockwise).
      aim(angle, d = 1) { dir = d >= 0 ? 1 : -1; line.scale.y = at.s * dir; line.rotation.z = angle; },
      // A square's corners in world coordinates.
      corners() { const c = Math.cos(at.rot) * at.s, s = Math.sin(at.rot) * at.s; return [[at.x - c + s, at.y - s - c, at.z], [at.x + c + s, at.y + s - c, at.z], [at.x + c - s, at.y + s + c, at.z], [at.x - c - s, at.y - s + c, at.z]]; },
      show(on) { line.visible = on; },
      remove: () => dispose(line),
    };
  };
}
