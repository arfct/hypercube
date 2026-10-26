// S5 replay test skeleton. The exit test: replaying the event log from the
// seed and loading the snapshot produce identical state. The reducer here is
// a stand-in; S1's sim replaces `apply` and `generate`.
// Run: node --test spikes/s5/replay.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(readFileSync(join(here, "state.schema.json"), "utf8"));

function generate(seed) {
  return { seed, t: 0, grids: {}, orders: {} };
}

function apply(state, event) {
  const next = structuredClone(state);
  next.t = event.t;
  switch (event.kind) {
    case "place": {
      const grid = (next.grids[event.data.grid] ??= { blocks: [] });
      grid.blocks.push(event.data.block);
      break;
    }
    case "grind": {
      const grid = next.grids[event.data.grid];
      grid.blocks = grid.blocks.filter((b) => b.cell.join() !== event.data.cell.join());
      break;
    }
    case "order":
      next.orders[event.data.order.id] = event.data.order;
      break;
    case "arrive":
      delete next.orders[event.data.order];
      break;
  }
  return next;
}

function replay(seed, events) {
  return events.reduce(apply, generate(seed));
}

function snapshot(state, atSeq) {
  return { atSeq, t: state.t, state: structuredClone(state) };
}

const session = [
  { seq: 0, t: 0, kind: "place", by: "ash", data: { grid: "ship-1", block: { cell: [0, 0, 0], kind: "cube" } } },
  { seq: 1, t: 2, kind: "place", by: "ash", data: { grid: "ship-1", block: { cell: [1, 0, 0], kind: "slope", dir: "E" } } },
  { seq: 2, t: 5, kind: "order", by: "ash", data: { order: { id: "o-1", grid: "ship-1", kind: "goto", target: [800, 0], issued: 5, eta: 405 } } },
  { seq: 3, t: 30, kind: "grind", by: "ash", data: { grid: "ship-1", cell: [1, 0, 0] } },
  { seq: 4, t: 405, kind: "arrive", data: { order: "o-1", grid: "ship-1" } },
];

test("events in the fixture validate against the schema's required fields", () => {
  for (const e of session) for (const key of schema.$defs.event.required) assert.ok(key in e, `${key} on seq ${e.seq}`);
  assert.ok(session.every((e, i) => e.seq === i), "seq is dense");
});

test("log replay and snapshot load produce identical state", () => {
  const full = replay(7, session);
  const snap = snapshot(replay(7, session.slice(0, 3)), 2);
  const fromSnapshot = session.slice(3).reduce(apply, snap.state);
  assert.deepEqual(fromSnapshot, full);
});

test("replay is deterministic", () => {
  assert.deepEqual(replay(7, session), replay(7, session));
});

test.todo("one hour of two players' play: record the log and snapshot sizes in bytes (needs S1's sim)");
