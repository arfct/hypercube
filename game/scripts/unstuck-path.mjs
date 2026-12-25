// Unstuck (issue #207) headless: the player's message sets a stranded ship down at the home landing site at rest,
// driving, logs it without a cheat line, and is refused in a warp lane; the large button offers it when the ship cannot move.
import { createWorld, spawnShip, homePlanet, act, canUnstuck, isStuck } from "../client/sim/index.js";
import { primaryAction } from "../client/actions.js";

let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };

const state = createWorld("unstuck", Date.now());
const ship = spawnShip(state, "ALPHA");
const home = homePlanet(state);
const view = { selection: null, editing: false, pilotOn: false, landIntent: null };

check("a fresh rover is not stuck", !isStuck(state, ship));
// Strand it: no wheels, no thrusters, off the landing site.
ship.pieces = ship.pieces.filter((q) => q.block !== "wheels");
ship.x += 400; ship.y += 400; ship.vx = 3; ship.speed = 3;
check("no wheels is stuck", isStuck(state, ship));
const prim = primaryAction(state, ship, view);
check("the large button offers Unstuck", prim?.id === "unstuck" && !prim.reason && prim.msg.type === "unstuck", JSON.stringify(prim?.label));

const before = state.log.length, x0 = ship.x;
check("unstuck runs", act(state, ship, { type: "unstuck" }) === null);
check("set down on the home planet at rest", ship.surface === home.id && ship.vx === 0 && ship.speed === 0 && ship.mode === "drive" && ship.x !== x0);
const lines = state.log.slice(before);
check("one away-log line, no cheat line", lines.length === 1 && /UNSTUCK/.test(lines[0]) && !/CHEAT/i.test(lines[0]), lines[0]);

ship.warp = { to: 1, from: 0, t: 0 };
check("refused in a lane", canUnstuck(state, ship) === "IN THE LANE" && act(state, ship, { type: "unstuck" }) === "IN THE LANE");
process.exit(failures ? 1 : 0);
