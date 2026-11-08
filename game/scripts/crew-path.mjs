#!/usr/bin/env node
// scripts/crew-path.mjs: verify the crew system (plan 57) works end-to-end.
import * as K from "../client/sim/catalog.js";
import { createWorld } from "../client/sim/world.js";
import { crewOf, crewmatesOf, joinCrew } from "../client/sim/crew.js";

const seed = "crew-path-test";
const now = Date.now();
const state = createWorld(seed, now);

// Check that the default crew was created
if (!state.crews || state.crews.length === 0) {
  console.error("FAIL: No crews created");
  process.exit(1);
}

const defaultCrew = state.crews[0];
console.log(`OK: Default crew created: ${defaultCrew.name}`);

// Check that the default crew has the starter known set
const starterKnown = ["cockpit", "cargo", "wheels", "armor", "pad", "computer", "storage", "furnace", "generator"];
for (const block of starterKnown) {
  if (!defaultCrew.known.includes(block)) {
    console.error(`FAIL: Starter known missing ${block}`);
    process.exit(1);
  }
}
console.log(`OK: Starter known set has ${starterKnown.length} blocks`);

// Check that ships are in the default crew
for (const ship of state.ships) {
  if (!ship.crew || ship.crew.crewId !== defaultCrew.id) {
    console.error(`FAIL: Ship ${ship.id} not in default crew`);
    process.exit(1);
  }
}
console.log(`OK: All ${state.ships.length} ships in default crew`);

// Check crewmatesOf
if (state.ships.length > 1) {
  const ship = state.ships[0];
  const crewmates = crewmatesOf(state, ship.id);
  console.log(`OK: crewmatesOf returns ${crewmates.size} crewmates`);
}

console.log("OK: crew-path.mjs passed");
