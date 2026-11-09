// The research staging table (plan 56, Staging): each stage's spine price from the catalog against
// what the stage's reach yields on its own (firsts by the stage of place, one pass of samples at
// the plan's per-face counts, Records), failing when any stage's yield is under 1.2 × its spine.
// Usage: node scripts/check-research.mjs
import { BLOCKS, ITEMS, firstWorth, stageOfItem, SAMPLE_WORTH, RECORD_WORTH, SAMPLES_HOME, SAMPLES_ELSEWHERE } from "../client/sim/index.js";

const SPINE = { 1: ["thruster", "alembic", "computer2"], 2: ["flightThruster", "launchThruster", "computer3"], 3: ["orbitalThruster", "fabricator", "computer4"], 4: ["thrusterMk3", "computer5"], 5: ["warpDrive"] };
// Samples a stage's reach adds, first pass, six faces assumed (plan 56): the landing face, the home
// planet's five other faces, one moon face, two faces of two planets, one far face.
const SAMPLES = { 1: SAMPLES_HOME * SAMPLE_WORTH.landing, 2: 5 * SAMPLES_HOME * SAMPLE_WORTH.face, 3: SAMPLES_HOME * SAMPLE_WORTH.moon, 4: 4 * SAMPLES_ELSEWHERE * SAMPLE_WORTH.system, 5: SAMPLES_ELSEWHERE * SAMPLE_WORTH.far };
const RECORDS = { 1: 0, 2: 0, 3: 2 * RECORD_WORTH, 4: 2 * RECORD_WORTH, 5: 4 * RECORD_WORTH };

let failures = 0;
const byId = Object.fromEntries(BLOCKS.map((b) => [b.id, b]));
for (const ids of Object.values(SPINE)) for (const id of ids) if (!byId[id]) { console.log(`FAIL no block ${id}`); failures++; }
console.log("stage  spine   firsts  samples records  yield  ratio");
for (const stage of [1, 2, 3, 4, 5]) {
  const spine = SPINE[stage].reduce((n, id) => n + (byId[id]?.price ?? 0), 0);
  const firsts = ITEMS.filter((it) => stageOfItem(it.name) === stage).reduce((n, it) => n + firstWorth(it.name), 0);
  const yield_ = firsts + SAMPLES[stage] + RECORDS[stage], ratio = yield_ / spine;
  const ok = ratio >= 1.2;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${stage}  ${String(spine).padStart(6)} ${String(firsts).padStart(7)} ${String(SAMPLES[stage]).padStart(8)} ${String(RECORDS[stage]).padStart(7)} ${String(yield_).padStart(7)}  ${ratio.toFixed(2)}`);
}
const total = Object.values(SPINE).flat().reduce((n, id) => n + (byId[id]?.price ?? 0), 0);
console.log(`spine to the first warp: ${total} Data`);
if (failures) { console.log(`${failures} research staging check(s) failed`); process.exit(1); }
