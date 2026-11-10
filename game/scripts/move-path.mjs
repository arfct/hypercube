// Move (a double-click on the ground): the order drives the ship to a cell of the face it is on,
// round what blocks it, and is refused where it could never get there. The bar leaves out Edit
// outside a base or ship view.
// Usage: node scripts/move-path.mjs [seed]
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, step, act, planetAt, spaceRadius, descend, layoutOf, shipBlockedAt, faceOf, canMove, CELL_UNITS, DT } from "../client/sim/index.js";
import { barActions } from "../client/actions.js";

const seed = process.argv[2] ?? "move";
let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };

const state = createWorld(seed, 0), ship = spawnFlyer(state, "MOVER"), p = state.sectors[state.galaxy.home].planets[0];
check("in space, Move is refused", canMove(state, ship, 1, 1) === "ONLY ON A SURFACE");
{ const { pos, vel } = planetAt(p, state.t); Object.assign(ship, { landed: null, pad: null, holding: p.id, x: pos.x + spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y }); }
check("the ship is down on a surface", !descend(state, ship) && ship.surface === p.id);
const face = faceOf(ship, p), L = layoutOf(state, p, face), blocked = shipBlockedAt(state, ship, p, face), cell = (v) => Math.floor(v / CELL_UNITS);
const from = [cell(ship.x), cell(ship.y)];
// A clear cell 8 to 20 cells off, and a blocked one.
let to = null, wall = null;
for (let r = 8; r <= 20 && !to; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]]) {
  const x = from[0] + dx, y = from[1] + dy;
  if (x >= 0 && y >= 0 && x < L.side && y < L.side && !blocked(x, y) && canMove(state, ship, x, y) === null) { to = [x, y]; break; }
}
for (let y = 0; y < L.side && !wall; y++) for (let x = 0; x < L.side && !wall; x++) if (blocked(x, y)) wall = [x, y];
check("a clear cell in reach is found", !!to, to ? `${to} from ${from}` : "");
check("a blocked cell is refused", !wall || canMove(state, ship, wall[0], wall[1]) === "CANNOT DRIVE THERE");
check("off the grid is refused", canMove(state, ship, -1, 0) === "OFF THE SURFACE" && canMove(state, ship, L.side, 0) === "OFF THE SURFACE");
check("a non-integer cell is refused", canMove(state, ship, 1.5, 2) === "OFF THE SURFACE");
check("the cell the ship is in is refused", canMove(state, ship, from[0], from[1]) === "ALREADY THERE");
check("the order is taken", act(state, ship, { type: "order", kind: "move", x: to[0], y: to[1] }) === null && ship.order?.kind === "move");
let t = 0;
while (ship.order && t < 120) { step(state, DT); t += DT; }
check("the ship drives there and the order ends", !ship.order && cell(ship.x) === to[0] && cell(ship.y) === to[1], `${t.toFixed(1)} s, at ${cell(ship.x)},${cell(ship.y)}`);
for (let i = 0; i < 40; i++) step(state, DT);
check("and stops in the cell", cell(ship.x) === to[0] && cell(ship.y) === to[1] && ship.speed === 0, `speed ${ship.speed}`);

// The bar (plan 59): Edit is always on it, its target the ship here (no base), whatever the tier;
// greyed only in a lane.
const editAt = (level) => barActions(state, ship, { level, focusId: null, selection: null, editing: false, pilotOn: false }).find((a) => a.id === "edit");
for (const level of ["surface", "planet", "system", "galaxy", "ship"]) check(`Edit shows and can run at the ${level} level`, !!editAt(level) && !editAt(level).hidden && !editAt(level).reason, JSON.stringify(editAt(level)));
check("Edit is the same at every level", new Set(["surface", "planet", "system", "galaxy", "ship"].map((l) => JSON.stringify(editAt(l)))).size === 1);
{ const warp = ship.warp; ship.warp = { from: 0, to: 1, t0: 0, t1: 999 }; check("Edit is greyed in a lane", editAt("galaxy").reason === "IN THE LANE"); ship.warp = warp; }

if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("move drives there");
