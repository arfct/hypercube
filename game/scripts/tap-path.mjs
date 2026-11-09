// Tap rule (issue #174): a tap selects a field only on the field's own disc, never from bare ground
// beside it. Usage: node scripts/tap-path.mjs
import { onField } from "../client/tap.js";
import { createWorld, layoutOf, fieldAt, CELL_UNITS } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}`); };

const fd = { x: 10, y: 20, r: 3 };
check("the field's centre is on it", onField(fd, 10.5, 20.5));
check("a point just inside the rim is on it", onField(fd, 10.5 + 2.9, 20.5));
check("a point just outside the rim is not", !onField(fd, 10.5 + 3.1, 20.5));
check("bare ground a few cells away is not", !onField(fd, 16, 24));

// The same disc as the sim's fieldAt, over every field of a few worlds: onField agrees with it cell by cell.
let agree = true, cells = 0;
for (const seed of ["home", "alpha", "tap"]) {
  const s = createWorld(seed, 0), sec = s.sectors[s.galaxy.home];
  for (const p of [...sec.planets, ...sec.moons]) {
    const L = layoutOf(s, p);
    for (let y = 0; y < L.side; y += 3) for (let x = 0; x < L.side; x += 3) {
      const sim = fieldAt(L, (x + 0.5) * CELL_UNITS, (y + 0.5) * CELL_UNITS) >= 0, tap = L.fields.some((f) => onField(f, x + 0.5, y + 0.5));
      cells++; if (sim !== tap) agree = false;
    }
  }
}
check(`onField agrees with the sim's fieldAt on ${cells} sampled cells`, agree && cells > 1000);
if (failures) { console.log(`${failures} failed`); process.exit(1); }
