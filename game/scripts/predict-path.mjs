// The own-ship prediction (client/predict.js, docs/netcode.md) against the server's step: a ship
// piloted in space and one driven on a surface, the same stick from the same state, one second on.
// The prediction runs the sim's own step on a scratch world, so the two must agree to the unit.
// Usage: node scripts/predict-path.mjs [seed]
import { spawnFlyer, flyer } from "./flyer.mjs";
import { createWorld, spawnShip, step, act, planetAt, spaceRadius, descend, DT } from "../client/sim/index.js";
import { createOwnShip } from "../client/predict.js";

const seed = process.argv[2] ?? "predict";
let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };

function compare(label, state, ship, stick) {
  // The server runs on its own copy; the prediction reads the original, which must come out unchanged.
  const server = structuredClone(state), serverShip = server.ships.find((s) => s.id === ship.id), before = JSON.stringify(state);
  const own = createOwnShip(), t0 = state.t;
  own.rebase(state, ship, t0);
  own.input({ type: "pilot", on: true, ...stick }, t0);
  act(server, serverShip, { type: "pilot", on: true, ...stick });
  for (let i = 0; i < 20; i++) step(server, DT);
  const p = own.pose(server.t), d = Math.hypot(p.x - serverShip.x, p.y - serverShip.y);
  check(label, d < 1e-6 && Math.abs(p.heading - serverShip.heading) < 1e-9, `off by ${d.toExponential(1)} units at ${Math.round(Math.hypot(serverShip.vx, serverShip.vy))} u/s`);
  check(`${label}: the drawn state is untouched`, JSON.stringify(state) === before);
}

// 1. In space, off the rim point, thrusting and turning.
{
  const state = createWorld(seed, 0), ship = spawnFlyer(state, "PRED");
  act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 });
  for (let i = 0; i < 80; i++) step(state, DT);
  compare("in space, thrust and turn", state, ship, { turn: 1, thrust: 1 });
}
// 2. On a surface, driving and turning (Bolo's ticks inside the step).
{
  const state = createWorld(seed, 0), ship = spawnFlyer(state, "DRIVER"), p = state.sectors[state.galaxy.home].planets[0];
  const { pos, vel } = planetAt(p, state.t);
  Object.assign(ship, { landed: null, pad: null, holding: p.id, x: pos.x + spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y });
  const why = descend(state, ship);
  check("the ship is down on a surface", !why && ship.surface === p.id, why ?? "");
  act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 });
  for (let i = 0; i < 20; i++) step(state, DT);
  compare("on a surface, drive and turn", state, ship, { turn: -1, thrust: 1 });
}
if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("prediction matches the server's step");
