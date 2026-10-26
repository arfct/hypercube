// Builds every polyhedron a body can be and checks its face count against the sim's table.
import { polyData } from "../client/render/polyhedra.js";
import { SHAPES } from "../client/sim/index.js";
let bad = 0;
for (const s of SHAPES) {
  const d = polyData(s.name);
  const ok = d.faces.length === s.faces;
  const loops = d.faces.map((f) => f.loop.length);
  if (!ok) bad++;
  console.log(`${ok ? "ok " : "BAD"} ${s.name.padEnd(28)} faces=${d.faces.length} (table ${s.faces}) sides=${[...new Set(loops)].join("/")} edges=${d.lines.length / 6}`);
}
if (bad) { console.log(`${bad} shapes off`); process.exit(1); }
