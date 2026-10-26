import { test } from "node:test";
import assert from "node:assert/strict";
import { MODES, run, MAP_SPEED } from "./clocks.mjs";

const SECONDS = 600;
const PILOTED = 200;

test("wall: sim time is real time whether piloting or not", () => {
  const { state, mapWhilePiloting } = run(MODES.wall, SECONDS);
  assert.equal(state.mapTime, SECONDS);
  assert.equal(mapWhilePiloting, PILOTED);
});

test("global: the map slows to real time while anyone pilots", () => {
  const { state, mapWhilePiloting } = run(MODES.global, SECONDS);
  assert.equal(mapWhilePiloting, PILOTED);
  assert.equal(state.mapTime, (SECONDS - PILOTED) * MAP_SPEED + PILOTED);
});

test("instance: the map keeps its speed and the encounter runs at real time", () => {
  const { state, mapWhilePiloting } = run(MODES.instance, SECONDS);
  assert.equal(state.mapTime, SECONDS * MAP_SPEED);
  assert.equal(state.encounterTime, PILOTED);
  assert.equal(mapWhilePiloting, PILOTED * MAP_SPEED);
});

test("every mode runs 600 simulated seconds without drift at dt 0.1", () => {
  for (const [name, mode] of Object.entries(MODES)) {
    const { state } = run(mode, SECONDS, { dt: 0.1 });
    assert.ok(Number.isFinite(state.mapTime), name);
    assert.ok(state.mapTime >= SECONDS - 1e-6, name);
  }
});
