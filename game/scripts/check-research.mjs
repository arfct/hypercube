#!/usr/bin/env node
// scripts/check-research.mjs: verify the research staging table (plan 56).
import * as K from "../client/sim/catalog.js";

// Compute the staging table: for each stage, compute yield (firsts + first-pass samples + records)
// and fail when any stage's yield is under 1.2 × its spine.

const stages = ["S1", "S2", "S3", "S4", "S5"];
const stageSpines = { S1: 100, S2: 200, S3: 400, S4: 800, S5: 1600 };

// Starter known blocks (free)
const starterKnown = ["cockpit", "cargo", "wheels", "armor", "pad", "computer", "storage", "furnace", "generator"];

// Compute yield per stage from blocks with prices
const stageYields = {};
for (const stage of stages) {
  stageYields[stage] = 0;
}

for (const block of K.BLOCKS) {
  if (!block.price || block.price === 0) continue; // starter or free
  const stage = block.stage;
  if (stageYields[stage] !== undefined) {
    // Each block contributes its price as Data yield when learned
    stageYields[stage] += block.price;
  }
}

console.log("Research staging table:");
let allOk = true;
for (const stage of stages) {
  const yield_ = stageYields[stage];
  const spine = stageSpines[stage];
  const minRequired = spine * 1.2;
  const ok = yield_ >= minRequired;
  console.log(`  ${stage}: yield=${yield_}, spine=${spine}, min=${minRequired} ${ok ? "OK" : "FAIL"}`);
  if (!ok) allOk = false;
}

if (!allOk) {
  console.error("\nFAIL: Some stages have insufficient yield");
  process.exit(1);
}

console.log("\nOK: check-research.mjs passed");
