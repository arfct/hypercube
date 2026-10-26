// A body (planet, moon, star) is one cube standing on its point: the body diagonal vertical,
// bottom vertex on the ground at the origin, top vertex straight above. side 1; phi turns it
// about the axis (the page's default 45 degrees shows two upper faces and one lower face).
// The ring is a horizontal square at the centre height, 0.8 side half-width.
import * as THREE from "three";
import { shadeOf } from "./palette.js";

const cache = new Map();
export function bodyData(phi = 45) {
  if (cache.has(phi)) return cache.get(phi);
  const a = (phi * Math.PI) / 180;
  const base = [[1 / Math.SQRT2, 1 / Math.sqrt(6), 1 / Math.sqrt(3)], [-1 / Math.SQRT2, 1 / Math.sqrt(6), 1 / Math.sqrt(3)], [0, -2 / Math.sqrt(6), 1 / Math.sqrt(3)]];
  const e = base.map((v) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]]);
  const h = Math.sqrt(3) / 2, cen = [0, 0, h];
  const tris = [[], [], []], lines = [];
  for (let i = 0; i < 3; i++) for (let sg = 1; sg >= -1; sg -= 2) {
    const j = (i + 1) % 3, k = (i + 2) % 3, n = [sg * e[i][0], sg * e[i][1], sg * e[i][2]];
    const fc = [cen[0] + sg * e[i][0] / 2, cen[1] + sg * e[i][1] / 2, cen[2] + sg * e[i][2] / 2];
    // Corners in an order that winds counter-clockwise seen from outside.
    const order = sg > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, -1], [-1, 1], [1, 1], [1, -1]];
    const pts = order.map(([p, q]) => [0, 1, 2].map((d) => fc[d] + p * e[j][d] / 2 + q * e[k][d] / 2));
    tris[shadeOf(n)].push(...pts[0], ...pts[1], ...pts[2], ...pts[0], ...pts[2], ...pts[3]);
    for (let m = 0; m < 4; m++) lines.push(...pts[m], ...pts[(m + 1) % 4]);
  }
  const rr = 0.8;
  const ring = [[-rr, -rr, h], [rr, -rr, h], [rr, rr, h], [-rr, rr, h]].flat();
  const data = { tris: tris.map((t) => new Float32Array(t)), lines: new Float32Array(lines), ring: new Float32Array(ring), height: h };
  cache.set(phi, data);
  return data;
}
export const bodyHeight = Math.sqrt(3) / 2;

export function facesGeometry(tris) {
  const geo = new THREE.BufferGeometry();
  const total = tris.reduce((n, t) => n + t.length, 0), pos = new Float32Array(total);
  let off = 0;
  tris.forEach((t, s) => { pos.set(t, off); geo.addGroup(off / 3, t.length / 3, s); off += t.length; });
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return geo;
}
