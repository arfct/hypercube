// The client's cell layouts (plan 68): every layout in client/ui/ is a pure function that returns a
// system-ascii Grid. This test snapshots each one's Grid.toString() at 44 and 64 columns (44 is a
// 390 px phone at the 100% size), checks every glyph it emits is drawable in jgs-vector, and checks
// that no two hit rects overlap and that each is at least 44 x 44 CSS px for a coarse pointer at
// the 100% and 140% sizes.
//   node scripts/ui-path.mjs            check against scripts/fixtures/ui-snapshots.json
//   node scripts/ui-path.mjs --update   rewrite the snapshots
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { canDraw } from "@arfct/system-ascii";
import { cases } from "./lib/ui-cases.mjs";
import { FACE, cellAt } from "../client/ui/theme.js";

const SNAP = new URL("./fixtures/ui-snapshots.json", import.meta.url);
const update = process.argv.includes("--update");
const old = existsSync(SNAP) ? JSON.parse(readFileSync(SNAP, "utf8")) : {};
const next = {};
let fail = 0;
const bad = (msg) => {
  fail++;
  console.log(`FAIL ${msg}`);
};

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const c of cases) {
  for (const cols of [44, 64]) {
    const name = `${c.name}@${cols}`;
    const out = c.build(cols);
    const text = out.g.toString();
    next[name] = text;
    if (!update && old[name] !== undefined && old[name] !== text) bad(`${name}: snapshot differs\n--- was\n${old[name]}\n--- now\n${text}`);
    if (!update && old[name] === undefined) bad(`${name}: no snapshot (run with --update)`);
    const missing = new Set([...text].filter((ch) => ch !== "\n" && !canDraw(FACE, ch)));
    if (missing.size) bad(`${name}: not drawable in ${FACE}: ${[...missing].map((ch) => `U+${ch.codePointAt(0).toString(16)}`).join(" ")}`);
    // Hit rects: CSS px, at the 100% and 140% sizes, a coarse pointer.
    for (const s of [1.25, 1.75]) {
      const hits = (out.hits ?? (() => []))(cellAt(s), true);
      for (const h of hits) if (h.w < 44 - 1e-6 || h.h < 44 - 1e-6) bad(`${name} at ${s}: ${h.id} is ${h.w.toFixed(1)} x ${h.h.toFixed(1)} CSS px`);
      for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) if (overlap(hits[i], hits[j])) bad(`${name} at ${s}: ${hits[i].id} overlaps ${hits[j].id}`);
    }
  }
}

if (update) {
  writeFileSync(SNAP, `${JSON.stringify(next, null, 1)}\n`);
  console.log(`wrote ${Object.keys(next).length} snapshots`);
}
const stale = Object.keys(old).filter((k) => !(k in next));
if (stale.length && !update) bad(`snapshots with no layout: ${stale.join(", ")} (run with --update)`);
console.log(`${cases.length} layouts at 44 and 64 columns: ${fail ? `${fail} failures` : "ok"}`);
process.exit(fail ? 1 : 0);
