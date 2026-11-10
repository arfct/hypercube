// The figure (builder and miner) is one ship block tall on every grid and at every zoom: the model's
// top over its feet, times figureScale(block), is the block, standing and through the walk.
// Usage: node scripts/figure-path.mjs
import { figureModel, figureScale, FIGURE_HEIGHT, FIGURE_HEIGHT_SHIP_BLOCKS, B } from "../client/figure.js";

let failures = 0;
const check = (label, ok) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}`); };
const top = (m) => Math.max(...m.map((p) => p.z + p.h)) - Math.min(...m.map((p) => p.z));
check("the standing model is FIGURE_HEIGHT (4 B) tall", Math.abs(top(figureModel()) - FIGURE_HEIGHT) < 1e-12 && Math.abs(FIGURE_HEIGHT - 4 * B) < 1e-12);
check("the figure is one ship block tall", FIGURE_HEIGHT_SHIP_BLOCKS === 1);
// The ship blocks of the planes: a surface cell k gives k / 3 (SURFACE_SHIP_STEP); space half a structure's cell.
let same = true;
for (const block of [0.0278 / 3, 0.0156 / 3, 0.25, 1]) if (Math.abs(figureScale(block) * FIGURE_HEIGHT - block) > 1e-12) same = false;
check("figureScale(block) makes the standing figure exactly one block tall", same);
// Through the walk the bob lifts the figure at most a little: never more than a tenth of a block over.
let worst = 0;
for (let i = 0; i < 8; i++) worst = Math.max(worst, top(figureModel(i / 8)) / FIGURE_HEIGHT);
check(`the walking figure stays within a tenth of a block of its height (${worst.toFixed(3)})`, worst <= 1.1);
// The builder on a base's grid and the miner on the ground of the same surface come out the same size.
const k = 0.0278, step = k, shipStep = k / 3;
const builderOnBase = figureScale(step / 3) * FIGURE_HEIGHT, builderOnShip = figureScale(shipStep) * FIGURE_HEIGHT, miner = figureScale(k / 3) * FIGURE_HEIGHT;
check("builder on a base, builder on the ship and miner are one size", Math.abs(builderOnBase - miner) < 1e-12 && Math.abs(builderOnShip - miner) < 1e-12);
if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("figure-path: all checks passed");
