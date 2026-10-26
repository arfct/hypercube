// Builds every piece kind and profile in Node and prints triangle, line and contour counts; fails on NaN.
import { pieceData, mergePieces } from "../client/render/pieces.js";
for (const kind of ["box", "slope", "corner", "inner"]) for (const prof of ["straight", "convex", "concave"]) {
  const d = pieceData(kind, kind === "box" ? "" : kind === "slope" ? "E" : "SE", prof);
  const tris = d.tris.map((t) => t.length / 9);
  console.log(kind.padEnd(7), prof.padEnd(9), "tris", tris.join("/"), "lines", d.lines.length / 6, "contours", d.contours.length / 6, "nan", [...d.tris.flatMap((t) => [...t]), ...d.lines].some((v) => Number.isNaN(v)));
}
const m = mergePieces([{ kind: "box", x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color: "#B7B7FF" }, { kind: "slope", dir: "E", profile: "convex", x: 1, y: 0, z: 0, w: 1, d: 1, h: 1, color: "#6FE3E0", frame: true }]);
const bad = m.faces.some((f) => [...f].some(Number.isNaN));
if (bad) { console.error("NaN in merged geometry"); process.exit(1); }
console.log("merged", m.faces.map((f) => f.length / 9), m.lines.length / 6, m.lineColors.length / 3, m.frames.length / 6);
