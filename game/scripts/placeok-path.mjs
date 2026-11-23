// Asking before drawing (plan 72, workstream A, bug 2; client/placeok.js) against the sim: for every cell of the grid
// round the starter rover, and of a new base's grid, `placeReason` is what the sim's placePiece answers; the box the
// Cockpit allows holds exactly the cells the sim does not refuse for size, and for a hull that fills its limit it is
// the tier's COCKPIT_SIZES entry.
// Usage: node scripts/placeok-path.mjs [seed]
import assert from "assert/strict";
import { createWorld, spawnShip, found, placePiece, sizeReason, knowAll, gridCells, COCKPIT_SIZES, SHIP_CELLS, STRUCTURE_LAYERS, PIECE_COLORS, blockOf } from "../client/sim/index.js";
import { placeReason, allowedBox, inBox, boxSize, cockpitOf } from "../client/placeok.js";

const seed = process.argv[2] ?? "placeok";
const state = createWorld(seed, Date.now()), ship = spawnShip(state, "ALPHA");
knowAll(state, ship);
let seq = 0;
// What the sim answers for this pick in this cell, the grid left as it was.
function simSays(id, pieces, cell, pick) {
  const kind = blockOf(pick.block).shape === "any" ? pick.kind : blockOf(pick.block).shape;
  const piece = { id: `k${seq++}`, x: cell[0], y: cell[1], z: cell[2], kind, block: pick.block, dir: kind === "slope" ? "E" : "", profile: "straight", color: PIECE_COLORS[0] };
  const n = pieces.length, why = placePiece(state, ship, id, piece);
  if (why === null) { assert.equal(pieces.length, n + 1); pieces.pop(); }
  return why;
}
const cellsOf = (n) => { const out = []; for (let z = 0; z < STRUCTURE_LAYERS; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out.push([x, y, z]); return out; };
const tally = (m, k) => m.set(k, (m.get(k) || 0) + 1);

// The starter rover's grid, every cell, with picks of each kind of answer: an armor cube and slope, a Cargo, Wheels
// (flat: only on the foundation), a Furnace (a base's block).
{
  const target = { kind: "ship", id: ship.id, pieces: ship.pieces, structure: null, frame: { n: SHIP_CELLS } }, seen = new Map();
  assert.equal(cockpitOf(ship.pieces)?.block, "cockpit", "the starter rover has a Cockpit Mk.1");
  let n = 0;
  for (const pick of [{ block: "armor", kind: "cube" }, { block: "armor", kind: "slope" }, { block: "cargo", kind: "cube" }, { block: "wheels", kind: "flat" }, { block: "furnace", kind: "cube" }]) {
    for (const cell of cellsOf(SHIP_CELLS)) {
      const mine = placeReason(target, cell, pick), sim = simSays(ship.id, ship.pieces, cell, pick);
      assert.equal(mine, sim, `${pick.block} ${pick.kind} at ${cell}: placeReason ${mine}, the sim ${sim}`);
      tally(seen, mine ?? "ok"); n++;
    }
  }
  for (const why of ["ok", "CELL TAKEN", "COCKPIT: 3x4x2 MAX", "NOT ON A SHIP", "A WHEELS SITS ON THE FOUNDATION"]) assert(seen.get(why) > 0, `the run met ${why}: ${JSON.stringify([...seen])}`);
  // Off the grid, which a tap cannot reach but a caller can ask.
  for (const cell of [[-1, 6, 0], [SHIP_CELLS, 6, 0], [6, 6, STRUCTURE_LAYERS], [6.5, 6, 0]]) assert.equal(placeReason(target, cell, { block: "armor", kind: "cube" }), simSays(ship.id, ship.pieces, cell, { block: "armor", kind: "cube" }));
  assert.equal(placeReason(target, null, { block: "armor", kind: "cube" }), "OFF THE GRID");
  console.log(`ok   on the starter rover placeReason is the sim's answer in ${n} cells: ${[...seen].map(([k, v]) => `${k} ${v}`).join(", ")}`);

  // The box: exactly the cells not refused for size. The rover is 3 wide and 2 long on the foundation, so the box is
  // its width, a length of 6 (two cells of room at either end of a hull that may be 4 long) and both layers.
  const box = allowedBox(ship.pieces, SHIP_CELLS);
  for (const cell of cellsOf(SHIP_CELLS)) assert.equal(inBox(box, cell), sizeReason(ship.pieces, { x: cell[0], y: cell[1], z: cell[2] }, "armor") === null, `cell ${cell}`);
  assert.deepEqual(boxSize(box), [3, 6, 2]); assert.deepEqual(box.limit, [3, 4, 2]);
  // A frame not yet echoed counts: with one laid at the back of the box, the front of it closes.
  const back = { id: "pend", x: box.x[0], y: box.y[0], z: 0, kind: "cube", block: "armor", welded: false }, front = [box.x[1], box.y[0], 0];
  assert.equal(placeReason(target, front, { block: "armor", kind: "cube" }), null);
  assert.equal(placeReason(target, front, { block: "armor", kind: "cube" }, [back]), "COCKPIT: 3x4x2 MAX");
  assert.equal(placeReason(target, [back.x, back.y, 0], { block: "armor", kind: "cube" }, [back]), "CELL TAKEN");
  console.log(`ok   the allowed box round the rover is the cells the sim does not refuse for size: ${boxSize(box).join("x")} for a limit of ${box.limit.join("x")}`);
}
// The box at each tier: a hull that fills its limit has a box of the COCKPIT_SIZES entry; a Cockpit alone may grow
// either way; a hull past the limit keeps its span; no Cockpit, no box.
{
  const c = Math.floor(SHIP_CELLS / 2);
  for (const [block, [w, l, h]] of Object.entries(COCKPIT_SIZES)) {
    const x0 = c - Math.floor(l / 2), y0 = c - Math.floor(w / 2);
    const hull = [{ id: "c", x: x0, y: y0, z: 0, block, welded: true }, { id: "a", x: x0 + l - 1, y: y0 + w - 1, z: h - 1, block: "armor", welded: false }];
    const box = allowedBox(hull, SHIP_CELLS);
    assert.deepEqual(boxSize(box), [w, l, h], `${block}: the box of a full hull is ${w}x${l}x${h}`);
    assert.deepEqual([box.x[0], box.y[0], box.z[0]], [x0, y0, 0]);
    for (const cell of cellsOf(SHIP_CELLS)) assert.equal(inBox(box, cell), sizeReason(hull, { x: cell[0], y: cell[1], z: cell[2] }, "armor") === null, `${block} cell ${cell}`);
    const alone = allowedBox([hull[0]], SHIP_CELLS);
    assert.deepEqual(boxSize(alone), [Math.min(SHIP_CELLS - 1, y0 + w - 1) - Math.max(0, y0 - w + 1) + 1, Math.min(SHIP_CELLS - 1, x0 + l - 1) - Math.max(0, x0 - l + 1) + 1, h], `${block}: a Cockpit alone`);
    for (const cell of cellsOf(SHIP_CELLS)) assert.equal(inBox(alone, cell), sizeReason([hull[0]], { x: cell[0], y: cell[1], z: cell[2] }, "armor") === null, `${block} alone, cell ${cell}`);
  }
  const long = [{ id: "c", x: 2, y: 6, z: 0, block: "cockpit", welded: true }, { id: "a", x: 9, y: 6, z: 0, block: "armor", welded: true }];
  assert.deepEqual(allowedBox(long, SHIP_CELLS).x, [2, 9], "a hull longer than its Cockpit allows keeps its length");
  assert.equal(allowedBox([{ id: "a", x: 1, y: 1, z: 0, block: "armor", welded: true }], SHIP_CELLS), null, "no Cockpit: no box");
  assert.equal(allowedBox([{ id: "c", x: 1, y: 1, z: 0, block: "cockpit", welded: false }], SHIP_CELLS), null, "a Cockpit's frame sets no size yet");
  console.log(`ok   the allowed box at each tier is its COCKPIT_SIZES entry: ${Object.entries(COCKPIT_SIZES).map(([k, v]) => `${k} ${v.join("x")}`).join(", ")}`);
}
// A new base on the surface: the area, the wrong grid and a taken cell, in every cell of its grid.
{
  assert.equal(found(state, ship), null, "the rover founds a base where it stands");
  const base = state.structures.at(-1), n = gridCells(base), target = { kind: "structure", id: base.id, pieces: base.pieces, structure: base, frame: { n } }, seen = new Map();
  let count = 0;
  for (const pick of [{ block: "armor", kind: "cube" }, { block: "pad", kind: "flat" }, { block: "furnace", kind: "cube" }, { block: "wheels", kind: "flat" }, { block: "cargo", kind: "cube" }]) {
    for (const cell of cellsOf(n)) {
      const mine = placeReason(target, cell, pick), sim = simSays(base.id, base.pieces, cell, pick);
      assert.equal(mine, sim, `${pick.block} at ${cell} of the base: placeReason ${mine}, the sim ${sim}`);
      tally(seen, mine ?? "ok"); count++;
    }
  }
  for (const why of ["ok", "CELL TAKEN", "OUTSIDE THE BASE'S AREA", "ONLY ON A SHIP", "A PAD SITS ON THE FOUNDATION"]) assert(seen.get(why) > 0, `the run met ${why}: ${JSON.stringify([...seen])}`);
  console.log(`ok   on a new base placeReason is the sim's answer in ${count} cells: ${[...seen].map(([k, v]) => `${k} ${v}`).join(", ")}`);
}
console.log("placeok-path: ok");
