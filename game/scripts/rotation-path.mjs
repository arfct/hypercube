// Plan 42 headless: the 24 orientations (sim/orient.ts), the keys' frame, the stored shape's
// migration, the place and turn messages through the inbound boundary and the sim, and the
// renderer's tipped models. Usage: node scripts/rotation-path.mjs
import { spawnFlyer } from "./flyer.mjs";
import * as sim from "../client/sim/index.js";
import { pieceData } from "../client/render/pieces.js";
import { compassAzimuth } from "../client/render/camera.js";
const { createWorld, act, upgradeState, checkInbound, PIECE_COLORS, ORIENTS, ORIENT_COUNT, orientOfMatrix, turnOrient, yawOrient, turnInView, tiltOf, yawOf, apply, orientOfDir, dirOfOrient, canTip, fitOrient, mul } = sim;

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
const transpose = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---- the 24 ----
{
  check("there are 24 orientations", ORIENTS.length === 24 && ORIENT_COUNT === 24);
  check("the 24 are distinct", new Set(ORIENTS.map((m) => m.join())).size === 24);
  check("each is a rotation: integer, orthonormal, determinant 1", ORIENTS.every((m) => m.every(Number.isInteger) && det(m) === 1 && mul(m, transpose(m)).join() === "1,0,0,0,1,0,0,0,1"));
  check("each index reads back from its matrix", ORIENTS.every((m, i) => orientOfMatrix(m) === i));
  let closed = true;
  for (let o = 0; o < 24; o++) for (const a of AXES) { const t = turnOrient(o, a); if (!(t >= 0 && t < 24)) closed = false; }
  check("closed under a quarter turn about every grid axis", closed);
  let undo = true;
  for (let o = 0; o < 24; o++) for (let q = 0; q < 4; q++) for (const axis of ["yaw", "pitch", "roll"]) if (turnInView(turnInView(o, axis, 1, q), axis, -1, q) !== o) undo = false;
  check("each key pair undoes itself (D after A, S after W) from every orientation and view", undo);
  let fours = true;
  for (let o = 0; o < 24; o++) for (const axis of ["yaw", "pitch", "roll"]) { let x = o; for (let i = 0; i < 4; i++) x = turnInView(x, axis, 1, 0); if (x !== o) fours = false; }
  check("four quarter turns about one axis come back", fours);
  // Yaw and pitch alone (no roll) reach all 24 from the default.
  const seen = new Set([0]), queue = [0];
  while (queue.length) { const o = queue.shift(); for (const [axis, n] of [["yaw", 1], ["yaw", -1], ["pitch", 1], ["pitch", -1]]) { const t = turnInView(o, axis, n, 0); if (!seen.has(t)) { seen.add(t); queue.push(t); } } }
  check("yaw and pitch reach all 24 without roll", seen.size === 24, `${seen.size}`);
  check("the index is 4 x tilt + yaw, the top going to up, E, S, W, N, down", [0, 1, 2, 3, 4, 5].every((t) => apply(4 * t, [0, 0, 1]).join() === [[0, 0, 1], [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, -1]][t].join()));
  check("a yaw from upright steps the dir as the old turn did (N, E, S, W)", [0, 1, 2, 3].every((k) => yawOrient(k, 1) === (k + 1) % 4 && dirOfOrient("slope", yawOrient(k, 1)) === ["N", "E", "S", "W"][(k + 1) % 4]));
}

// ---- dir to orient: the reading of an old piece, and the v25 migration ----
{
  check("an upright slope's orient is its dir's index", ["N", "E", "S", "W"].every((d, i) => orientOfDir("slope", d) === i && dirOfOrient("slope", i) === d));
  check("a corner's is too (NE, SE, SW, NW)", ["NE", "SE", "SW", "NW"].every((d, i) => orientOfDir("corner", d) === i && orientOfDir("inner", d) === i && dirOfOrient("inner", i) === d));
  check("a cube and a flat piece are 0 with dir \"\"", orientOfDir("cube", "") === 0 && orientOfDir("flat", "") === 0 && dirOfOrient("cube", 7) === "");
  const state = createWorld("rotation-old", 0), ship = spawnFlyer(state, "OLDHAND");
  const base = { id: "ob", name: "OLD BASE", planet: null, plane: "space", x: 0, y: 0, by: "OLDHAND", items: {}, foundedAt: 0, lastPad: {},
    pieces: [["slope", "W"], ["slope", "S"], ["corner", "NW"], ["inner", "SE"], ["cube", ""], ["flat", ""]].map(([kind, dir], i) => ({ id: `o${i}`, x: i, y: 0, z: kind === "flat" ? 0 : 1, kind, dir, profile: "straight", color: PIECE_COLORS[0], welded: true, by: "OLDHAND", block: kind === "flat" ? "pad" : "armor" })) };
  state.structures.push(base);
  for (const q of ship.pieces) delete q.orient;
  state.v = 24;
  upgradeState(state);
  check("a v24 world loads as the current version", state.v === createWorld("v", 0).v && state.v === 26);
  check("every old piece takes the orientation its dir names", base.pieces.map((q) => q.orient).join() === "3,2,3,1,0,0", base.pieces.map((q) => q.orient).join());
  check("a ship's pieces are migrated too", ship.pieces.every((q) => q.orient === orientOfDir(q.kind, q.dir)));
  check("dirs are untouched, so every old piece draws as before", base.pieces.map((q) => q.dir).join() === "W,S,NW,SE,,");
  const again = JSON.stringify(state.structures); upgradeState(state);
  check("the migration is idempotent", JSON.stringify(state.structures) === again);
}

// ---- the place and turn messages: the boundary and the sim ----
const place = (o = {}) => ({ id: `p${Math.random().toString(36).slice(2, 8)}`, x: 0, y: 0, z: 2, kind: "slope", dir: "E", profile: "straight", color: PIECE_COLORS[0], block: "armor", ...o });
{
  const p = checkInbound({ type: "place", structure: "s", piece: place({ orient: 17 }) });
  check("the boundary keeps a piece's orient", p && p.piece.orient === 17);
  const t = checkInbound({ type: "turn", structure: "s", id: "x", quarters: 0, orient: 9, junk: 1 });
  check("the boundary keeps a turn's orient and drops unknown fields", t && t.orient === 9 && !("junk" in t));
  check("an orient that is not a number fails the message", checkInbound({ type: "turn", structure: "s", id: "x", orient: "9" }) === null && checkInbound({ type: "place", structure: "s", piece: place({ orient: {} }) }) === null && checkInbound({ type: "turn", structure: "s", id: "x", orient: Infinity }) === null);
}
// A ship editing its own grid: a free cell for each test piece.
const state = createWorld("rotation", 0), ship = spawnFlyer(state, "TURNER");
const free = () => { for (let z = 2; z >= 0; z--) for (let y = 0; y < sim.SHIP_CELLS; y++) for (let x = 0; x < sim.SHIP_CELLS; x++) if (!ship.pieces.some((q) => q.x === x && q.y === y && q.z === z) && !sim.sizeReason(ship.pieces, { x, y, z }, "armor")) return { x, y, z }; };
const placed = (o) => { const pc = place({ ...free(), ...o }), why = act(state, ship, { type: "place", structure: ship.id, piece: pc }); return { why, q: ship.pieces.find((q) => q.id === pc.id) }; };
{
  const { why, q } = placed({ dir: "E" });
  check("a piece sent without orient takes its dir's, upright", why === null && q.orient === 1 && q.dir === "E");
  check("orient 24, -1 and 1.5 are refused", ["24", "-1", "1.5"].every((v) => placed({ orient: Number(v) }).why === "BAD PIECE"));
  check("an orient that names another dir is refused", placed({ dir: "E", orient: 2 }).why === "BAD PIECE");
  const thr = placed({ block: "thruster", dir: "W", orient: 4 * 1 + 3 });
  check("a thruster tipped off upright is refused", thr.why === "A FLIGHT ENGINE STAYS UPRIGHT", thr.why);
  sim.crewOf(state, ship.id).known.push("thruster");
  const up2 = placed({ block: "thruster", dir: "S", orient: 2 });
  check("a thruster upright with an orient is placed", up2.q?.orient === 2, up2.why);
  check("a cube's orient is stored as 0", placed({ kind: "cube", dir: "", orient: 13 }).q?.orient === 0);
  check("only armor's slope, corner and inner corner may tip", canTip("armor", "slope") && canTip("heavy", "corner") && canTip("titanium", "inner") && !canTip("armor", "cube") && !canTip("thruster", "slope") && !canTip("pad", "flat") && !canTip("solar", "flat") && !canTip("furnace", "cube"));
  check("a block that may not tip keeps only its yaw", fitOrient("thruster", "slope", 4 * 3 + 2) === 2 && fitOrient("armor", "slope", 4 * 3 + 2) === 14 && fitOrient("armor", "cube", 9) === 0);

  // Exit test 1: a slope turned with W from the pick lands standing on its side, stored with the orientation the table names.
  const pickO = turnInView(1, "pitch", 1, 0), view = 0, o = yawOrient(fitOrient("armor", "slope", pickO), view);
  const w = placed({ dir: dirOfOrient("slope", o), orient: o });
  // The model's low side is the N model's -y turned by the orientation.
  const top = apply(w.q.orient, [0, 0, 1]), low = apply(w.q.orient, [0, -1, 0]);
  check("W from the pick: the slope lands on its side, its top horizontal and its low side still E", w.why === null && w.q.orient === o && top[2] === 0 && low.join() === "1,0,0", `orient ${w.q.orient} top ${top} low ${low}`);
  check("the stored orientation is the table's (tilt N, dir E)", tiltOf(w.q.orient) === 4 && w.q.dir === "E" && yawOf(w.q.orient) === 1);

  // Exit test 2: at azimuth 45 and at 135, W tips the top away from the camera both times, and the
  // stored orientations differ by the yaw between the views.
  const away = (q) => { const a = (compassAzimuth(q) * Math.PI) / 180; return [-Math.cos(a), -Math.sin(a), 0]; };
  const tips = [0, 1, 2, 3].map((q) => turnInView(1, "pitch", 1, q));
  check("W tips the top away from the camera at every compass view", tips.every((t, q) => dot(apply(t, [0, 0, 1]), away(q)) > 0), tips.map((t, q) => `${compassAzimuth(q)}: top ${apply(t, [0, 0, 1])}`).join("; "));
  check("S tips it toward the camera", [0, 1, 2, 3].every((q) => dot(apply(turnInView(1, "pitch", -1, q), [0, 0, 1]), away(q)) < 0));
  const at45 = yawOrient(turnInView(1, "pitch", 1, 0), 0), at135 = yawOrient(turnInView(1, "pitch", 1, 0), 1);
  check("the pick pitched with W and placed at 45 and at 135 differ by the yaw between the views", at135 === yawOrient(at45, 1) && at45 !== at135 && dot(apply(at135, [0, 0, 1]), away(1)) > 0);
  check("the pitch axis is the camera's right snapped to the grid", [0, 1, 2, 3].every((q) => { const a = (compassAzimuth(q) * Math.PI) / 180, right = [Math.sin(a), -Math.cos(a), 0], axis = sim.PITCH_AXES[q]; return dot(axis, right) > 0.7; }));
  // Roll (A and D): about the camera's forward snapped to the grid, D tips the top to the screen's right.
  const right = (q) => { const a = (compassAzimuth(q) * Math.PI) / 180; return [Math.sin(a), -Math.cos(a), 0]; };
  check("D (roll +1) tips the top to the screen's right at every compass view", [0, 1, 2, 3].every((q) => dot(apply(turnInView(1, "roll", 1, q), [0, 0, 1]), right(q)) > 0));
  check("A (roll -1) tips it to the screen's left", [0, 1, 2, 3].every((q) => dot(apply(turnInView(1, "roll", -1, q), [0, 0, 1]), right(q)) < 0));
  check("the roll axis is horizontal and square to the pitch axis", [0, 1, 2, 3].every((q) => sim.ROLL_AXES[q][2] === 0 && dot(sim.ROLL_AXES[q], sim.PITCH_AXES[q]) === 0));
  check("yaw -1 turns the front to the screen's right: from low side S toward the camera (azimuth 45), to E", dirOfOrient("slope", turnInView(2, "yaw", -1, 0)) === "E");

  // Exit test 3 in sim terms: a placed slope cycles through four yaws and back, and pitches the same way.
  const s = placed({ dir: "N" }).q, seen = [];
  for (let i = 0; i < 4; i++) { act(state, ship, { type: "turn", structure: ship.id, id: s.id, quarters: 0, orient: turnInView(s.orient, "yaw", -1, 0) }); seen.push(s.dir); }
  check("a placed slope cycles through all four yaws", seen.join() === "W,S,E,N" && s.orient === 0, seen.join());
  const pitched = [];
  for (let i = 0; i < 4; i++) { act(state, ship, { type: "turn", structure: ship.id, id: s.id, quarters: 0, orient: turnInView(s.orient, "pitch", 1, 1) }); pitched.push(s.orient); }
  check("and through four pitches back to where it was", new Set(pitched).size === 4 && s.orient === 0, pitched.join());
  const rolled = [];
  for (let i = 0; i < 4; i++) { act(state, ship, { type: "turn", structure: ship.id, id: s.id, quarters: 0, orient: turnInView(s.orient, "roll", 1, 2) }); rolled.push(s.orient); }
  check("and through four rolls back to where it was", new Set(rolled).size === 4 && s.orient === 0, rolled.join());
  check("a turn without orient still yaws by quarters", act(state, ship, { type: "turn", structure: ship.id, id: s.id, quarters: 1 }) === null && s.dir === "E" && s.orient === 1);
  check("a turn to a bad orientation is refused and changes nothing", act(state, ship, { type: "turn", structure: ship.id, id: s.id, orient: 30 }) === "BAD ORIENTATION" && s.orient === 1);
  const t = ship.pieces.find((q) => q.block === "thruster");
  check("a placed thruster may not tip", !t || act(state, ship, { type: "turn", structure: ship.id, id: t.id, orient: 20 }) === "A FLIGHT ENGINE STAYS UPRIGHT");
  const c = placed({ kind: "cube", dir: "" }).q;
  check("a cube does not turn", act(state, ship, { type: "turn", structure: ship.id, id: c.id, orient: 5 }) === "THAT PIECE DOES NOT TURN" && c.orient === 0);
}

// ---- the renderer: a tipped model stays in its cell and is lit by its faces' new facing ----
{
  let inCell = true;
  for (const kind of ["slope", "corner", "inner"]) for (let t = 0; t < 6; t++) {
    const d = pieceData(kind, kind === "slope" ? "E" : "SE", "convex", t);
    for (const a of [...d.tris, d.lines]) for (const v of a) if (v < -1e-6 || v > 1 + 1e-6) inCell = false;
  }
  check("every tipped model stays inside its cell", inCell);
  const up = pieceData("slope", "E", "straight", 0), down = pieceData("slope", "E", "straight", 5);
  check("upright is the old model", pieceData("slope", "E", "straight").tris.every((a, i) => a.length === up.tris[i].length));
  const topZ = (d) => [...d.tris[0]].filter((_, i) => i % 3 === 2);
  check("a slope hung upside down is lit on its old bottom: every top-lit vertex at the cell's top", topZ(down).length > 0 && topZ(down).every((z) => Math.abs(z - 1) < 1e-9) && topZ(up).some((z) => z < 1e-9), `${topZ(down)}`);
}

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1); }
console.log("\nrotation: all ok");
