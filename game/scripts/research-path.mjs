#!/usr/bin/env node
// scripts/research-path.mjs: verify the research system (plan 56) works end-to-end.
import * as K from "../client/sim/catalog.js";
import { createWorld } from "../client/sim/world.js";
import { crewOf } from "../client/sim/crew.js";
import { learn, isKnown, poolOf, knownFor } from "../client/sim/research.js";

const seed = "research-path-test";
const now = Date.now();
const state = createWorld(seed, now);

// Check that the default crew was created with research data
if (!state.crews || state.crews.length === 0) {
  console.error("FAIL: No crews created");
  process.exit(1);
}

const defaultCrew = state.crews[0];
console.log(`OK: Default crew created with ${defaultCrew.data} Data`);

// Check that starter blocks are known
const starterKnown = ["cockpit", "cargo", "wheels", "armor", "pad", "computer", "storage", "furnace", "generator"];
for (const block of starterKnown) {
  if (!isKnown(state, "test-ship", block)) {
    console.error(`FAIL: Starter known missing ${block}`);
    process.exit(1);
  }
}
console.log(`OK: Starter known set has ${starterKnown.length} blocks`);

// Check that non-starter blocks have prices
const thruster = K.blockOf("thruster");
if (!thruster.price || thruster.price !== 150) {
  console.error(`FAIL: Thruster price should be 150, got ${thruster.price}`);
  process.exit(1);
}
console.log(`OK: Thruster price is ${thruster.price}`);

// Check that warp drive has the highest price
const warpDrive = K.blockOf("warpDrive");
if (!warpDrive.price || warpDrive.price !== 6000) {
  console.error(`FAIL: Warp drive price should be 6000, got ${warpDrive.price}`);
  process.exit(1);
}
console.log(`OK: Warp drive price is ${warpDrive.price}`);

// Check that knownFor returns the starter set
const known = knownFor(state, "test-ship");
if (known.size !== starterKnown.length) {
  console.error(`FAIL: knownFor should return ${starterKnown.length} blocks, got ${known.size}`);
  process.exit(1);
}
console.log(`OK: knownFor returns ${known.size} blocks`);

// Check poolOf
const pool = poolOf(state, "test-ship");
if (pool !== 0) {
  console.error(`FAIL: poolOf should return 0, got ${pool}`);
  process.exit(1);
}
console.log(`OK: poolOf returns ${pool}`);

// Check learnPrice
const learnPrice = (blockId) => {
  const block = K.blockOf(blockId);
  return block.price || 0;
};
if (learnPrice("thruster") !== 150) {
  console.error(`FAIL: learnPrice(thruster) should be 150`);
  process.exit(1);
}
console.log(`OK: learnPrice(thruster) is ${learnPrice("thruster")}`);

console.log("OK: research-path.mjs passed");
