// Undo and Redo (plan 72, workstream A, Decision 4; client/undo.js) against the sim: an entry made on the base is gone
// after a switch to the ship and after leaving build mode; undo then redo of a place, a delete, a turn and a recolour
// restores each; a new act empties Redo; an entry follows a piece that was removed and put back under a new id.
// The messages undo.js sends are run through the sim's own `act`, so a refusal fails the test.
// Usage: node scripts/undo-path.mjs [seed]
import assert from "assert/strict";
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, found, dock, act, planetAt, HOLD_RADII, PIECE_COLORS, knowAll } from "../client/sim/index.js";
import { createUndo } from "../client/undo.js";

const seed = process.argv[2] ?? "undo";
// A ship docked at its own base in space, and an editor over them: `on` is the grid edited (null out of build mode).
function world() {
  const state = createWorld(seed, Date.now());
  state.sector = state.sectors[state.galaxy.home];
  const q = state.sector.planets[1], ship = spawnFlyer(state, "ALPHA");
  const { pos, vel } = planetAt(q, state.t);
  Object.assign(ship, { landed: null, surface: null, pad: null, holding: q.id, x: pos.x + q.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y }); q.explored = true;
  knowAll(state, ship);
  assert.equal(found(state, ship), null); const base = state.structures.at(-1);
  dock(state, ship);
  const ed = { on: null, sent: [], refused: [], changes: [], seq: 0 };
  const send = (msg) => { ed.sent.push(msg); const why = act(state, ship, msg); if (why) ed.refused.push(`${msg.type}: ${why}`); };
  const undo = createUndo({ depth: 50, send, editedStructure: () => ed.on, pending: new Map(), nextSeq: () => ed.seq++, onChange: (u, r) => ed.changes.push([u, r]) });
  const grid = (g) => ({ id: g.id, pieces: g.pieces });
  // The acts of main.js and place.js, each sent and remembered as they do.
  const free = (() => { let n = 0; return () => { for (;;) { const c = [n % 9, Math.floor(n / 9), 2]; n++; if (!ed.on.pieces.some((p) => p.x === c[0] && p.y === c[1] && p.z === c[2])) return c; } }; })();
  const lay = (over = {}) => { const [x, y, z] = free(), piece = { id: `p${ed.seq++}`, x, y, z, kind: "cube", block: "armor", dir: "", profile: "straight", color: PIECE_COLORS[0], ...over }; send({ type: "place", structure: ed.on.id, piece }); undo.remember({ placed: [piece.id], removed: [] }); return piece.id; };
  const del = (id) => { const q = ed.on.pieces.find((p) => p.id === id); send({ type: "remove", structure: ed.on.id, id }); undo.remember({ placed: [], removed: [q] }); };
  const turn = (id, to) => { const q = ed.on.pieces.find((p) => p.id === id), from = q.orient; send({ type: "turn", structure: ed.on.id, id, quarters: 0, orient: to }); undo.remember({ placed: [], removed: [], turned: [{ id, from, to }] }); };
  const paint = (id, to) => { const was = ed.on.pieces.find((p) => p.id === id).color; send({ type: "recolor", structure: ed.on.id, id, color: to }); undo.remember({ placed: [], removed: [], recolored: [{ id, color: was, to }] }); };
  return { state, ship, base, ed, undo, grid, lay, del, turn, paint };
}
const cellOf = (q) => q && `${q.x},${q.y},${q.z}`;
const shape = (pieces) => JSON.stringify(pieces.map((q) => [q.x, q.y, q.z, q.kind, q.block, q.orient, q.color]).sort());

// One grid, one session: an entry made on the base is not undone on the ship, nor after leaving build mode.
{
  const { ship, base, ed, undo, grid, lay } = world();
  ed.on = grid(base);
  const id = lay(), shipWas = shape(ship.pieces);
  assert(base.pieces.some((q) => q.id === id) && undo.history.length === 1, "a frame laid on the base is one entry");
  ed.on = grid(ship); const sent = ed.sent.length;
  assert.equal(undo.undo(), false, "Undo on the ship after a base entry does nothing");
  assert(ed.sent.length === sent && shape(ship.pieces) === shipWas && base.pieces.some((q) => q.id === id), "nothing is sent, the ship and the base are as they were");
  assert(undo.history.length === 0 && undo.redone.length === 0, "the switch emptied the history");
  ed.on = grid(base);
  assert.equal(undo.undo(), false, "back on the base the entry is still gone");
  // Leaving build mode.
  const id2 = lay(); assert.equal(undo.history.length, 1);
  ed.on = null; undo.clear();
  assert.deepEqual(ed.changes.at(-1), [0, 0], "leaving build mode reports nothing to undo or redo");
  ed.on = grid(base);
  assert(undo.undo() === false && undo.redo() === false && base.pieces.some((q) => q.id === id2), "re-entering, Undo and Redo change nothing");
  // An undone entry does not survive the session either.
  lay(); undo.undo(); assert.equal(undo.redone.length, 1);
  ed.on = grid(ship); undo.sync();
  assert(undo.redone.length === 0 && undo.redo() === false, "Redo is emptied with the history");
  assert.deepEqual(ed.refused, [], "the sim refused nothing");
  console.log("ok   an entry made on the base is gone after a switch to the ship and after leaving build mode");
}
// Undo then Redo of a place, a delete, a turn and a recolour restores each.
{
  const { base, ed, undo, grid, lay, del, turn, paint } = world();
  ed.on = grid(base);
  const start = shape(base.pieces);
  // A place.
  const a = lay(), at = cellOf(base.pieces.find((q) => q.id === a)), laid = shape(base.pieces);
  assert(undo.undo() && shape(base.pieces) === start, "Undo of a place removes the frame");
  assert(undo.redo() && shape(base.pieces) === laid, "Redo lays it again in its cell, the same piece");
  assert(undo.undo() && shape(base.pieces) === start && undo.redo() && shape(base.pieces) === laid, "and again, both ways");
  const a2 = base.pieces.find((q) => cellOf(q) === at).id;
  // A delete.
  del(a2); assert.equal(shape(base.pieces), start);
  assert(undo.undo() && shape(base.pieces) === laid, "Undo of a delete puts the piece back");
  assert(undo.redo() && shape(base.pieces) === start, "Redo deletes it again");
  assert(undo.undo() && shape(base.pieces) === laid, "and Undo puts it back once more");
  // A turn, on a slope.
  const s = lay({ kind: "slope", dir: "E" }), sq = () => base.pieces.find((q) => q.id === s), o0 = sq().orient, o1 = (o0 + 1) % 4;
  turn(s, o1); assert.equal(sq().orient, o1, "the slope turned");
  assert(undo.undo() && sq().orient === o0, "Undo of a turn is the orientation it had");
  assert(undo.redo() && sq().orient === o1, "Redo turns it again");
  // A recolour.
  const c0 = sq().color, c1 = PIECE_COLORS.find((c) => c !== c0);
  paint(s, c1); assert.equal(sq().color, c1);
  assert(undo.undo() && sq().color === c0, "Undo of a recolour is the colour it had");
  assert(undo.redo() && sq().color === c1, "Redo colours it again");
  assert.deepEqual(ed.refused, [], "the sim refused nothing");
  console.log("ok   undo then redo of a place, a delete, a turn and a recolour restores each");
}
// A new act empties Redo; the history is 50 deep; a dropped entry is not offered to Redo.
{
  const { base, ed, undo, grid, lay } = world();
  ed.on = grid(base);
  lay(); lay(); undo.undo();
  assert.deepEqual([undo.history.length, undo.redone.length], [1, 1]);
  lay();
  assert.deepEqual([undo.history.length, undo.redone.length], [2, 0], "a new act empties Redo");
  assert.deepEqual(ed.changes.at(-1), [2, 0], "and the buttons are told");
  assert.equal(undo.redo(), false, "Redo then does nothing");
  const n = base.pieces.length; lay();
  assert(undo.drop() && base.pieces.length === n && undo.redone.length === 0, "a tap taken back as a pan is removed and not redoable");
  for (let i = 0; i < 60; i++) undo.remember({ placed: [], removed: [] });
  assert.equal(undo.history.length, 50, "the history keeps 50 entries");
  assert.deepEqual(ed.refused, []);
  console.log("ok   a new act empties redo, a dropped tap is not redoable, the history is 50 deep");
}
// An older entry follows a piece that was removed and put back: the piece comes back under a new id.
{
  const { base, ed, undo, grid, lay, del, turn } = world();
  ed.on = grid(base);
  const s = lay({ kind: "slope", dir: "E" }), at = cellOf(base.pieces.find((q) => q.id === s)), here = () => base.pieces.find((q) => cellOf(q) === at);
  const o0 = here().orient, o1 = (o0 + 1) % 4;
  turn(s, o1); del(s);
  assert(!here(), "turned, then deleted");
  undo.undo(); assert(here() && here().id !== s && here().orient === o1, "Undo puts it back under a new id, turned as it was");
  undo.undo(); assert.equal(here().orient, o0, "the Undo before it turns the piece that came back");
  undo.undo(); assert(!here(), "and the one before that removes it");
  undo.redo(); undo.redo(); undo.redo(); assert(!here(), "three Redos: laid, turned, deleted");
  undo.undo(); assert(here() && here().orient === o1, "the delete undone again");
  // Put back many times, the id stays inside the sim's 40 characters.
  for (let i = 0; i < 12; i++) { undo.redo(); undo.undo(); }
  assert(here() && here().id.length <= 40 && /^[A-Za-z0-9_-]+$/.test(here().id), `the id stays valid: ${here()?.id}`);
  assert.deepEqual(ed.refused, [], "the sim refused nothing");
  console.log("ok   an entry follows a piece put back under a new id, and the id stays valid");
}
console.log("undo-path: ok");
