// The faces of a body's solid (plan 54): the table in faces-data.ts (generated from the renderer's
// solids by scripts/build-faces.mjs) and the geometry a surface needs from it. Unit circumradius,
// the solid standing on a vertex at -z (the south pole), +z north. Pure.
import { FACES } from "./faces-data.js";

export type V3 = [number, number, number];
// c: the area centroid; n: the outward normal; north and east: the face's axes (north is the pole
// axis projected onto the face, +x where the face is square to it); loop: the corners in order;
// across[k]: the face across the edge from loop[k] to loop[k + 1].
export type FaceData = { c: V3; n: V3; north: V3; east: V3; area: number; loop: V3[]; across: number[] };

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export function facesOf(shape: string): FaceData[] {
  const f = FACES[shape];
  if (!f) throw new Error(`no faces for ${shape}`);
  return f;
}
// A face's name to a player: its place in the table as a Roman numeral, the first face I.
const NUMERALS: [number, string][] = [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export function faceNumeral(face: number): string { let n = face + 1, s = ""; for (const [v, t] of NUMERALS) while (n >= v) { s += t; n -= v; } return s; }
// The mean face area of a solid at unit circumradius: the cell scale is set from it (plan 54).
export function meanFaceArea(shape: string): number { const f = facesOf(shape); return f.reduce((a, x) => a + x.area, 0) / f.length; }
// A face's corners in its own frame: east and north from the area centroid, unit circumradius.
export function faceLoop2(face: FaceData): [number, number][] { return face.loop.map((p) => { const d = sub(p, face.c); return [dot(d, face.east), dot(d, face.north)]; }); }
// A point of the face from its own frame, and back.
export function faceTo3(face: FaceData, u: number, v: number): V3 { return [face.c[0] + face.east[0] * u + face.north[0] * v, face.c[1] + face.east[1] * u + face.north[1] * v, face.c[2] + face.east[2] * u + face.north[2] * v]; }
// A direction from the body's centre: the face it passes through (the largest n . d over the
// face's plane distance, so the ray meets that plane first) and where, in the face's frame.
export function faceAlong(shape: string, d: V3): { face: number; u: number; v: number } {
  const faces = facesOf(shape);
  let best = 0, bt = Infinity;
  faces.forEach((f, i) => { const k = dot(f.n, d); if (k <= 1e-9) return; const t = dot(f.n, f.c) / k; if (t < bt) { bt = t; best = i; } });
  const f = faces[best], p: V3 = [d[0] * bt, d[1] * bt, d[2] * bt], q = sub(p, f.c);
  return { face: best, u: dot(q, f.east), v: dot(q, f.north) };
}
// An edge's identity, the same from both faces that share it: its two corners, sorted.
export function edgeKey(face: FaceData, k: number): string {
  const a = face.loop[k].map((x) => x.toFixed(4)).join(","), b = face.loop[(k + 1) % face.loop.length].map((x) => x.toFixed(4)).join(",");
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}
