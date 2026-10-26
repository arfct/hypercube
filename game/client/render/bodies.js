// Face triangles grouped by shade into one geometry with a material group per shade; bodies
// themselves come from polyhedra.js and pieces from pieces.js.
import * as THREE from "three";

export function facesGeometry(tris) {
  const geo = new THREE.BufferGeometry();
  const total = tris.reduce((n, t) => n + t.length, 0), pos = new Float32Array(total);
  let off = 0;
  tris.forEach((t, s) => { pos.set(t, off); geo.addGroup(off / 3, t.length / 3, s); off += t.length; });
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return geo;
}
