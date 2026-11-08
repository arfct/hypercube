// The client's pose (docs/netcode.md): while you fly your ship by hand its position is your
// client's. The server takes a pose message in place of its own step's when it is plausible and
// refuses it otherwise; the client keeps its own position across server states while the two agree
// within the server's slack and takes the server's back when they do not.
// Usage: node scripts/pose-path.mjs [seed]
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, step, act, acceptPose, poseOf, poseSlack, planetAt, planetById, spaceRadius, descend, layoutOf, shipBlockedAt, faceOf, facesOf, CELL_UNITS, DT } from "../client/sim/index.js";
import { createOwnShip } from "../client/predict.js";

const seed = process.argv[2] ?? "pose";
let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };

function inSpace() {
  const state = createWorld(seed, 0), ship = spawnFlyer(state, "POSE");
  act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 });
  for (let i = 0; i < 40; i++) step(state, DT);
  return { state, ship };
}
function onSurface() {
  const state = createWorld(seed, 0), ship = spawnFlyer(state, "DRIVER"), p = state.sectors[state.galaxy.home].planets[0];
  const { pos, vel } = planetAt(p, state.t);
  Object.assign(ship, { landed: null, pad: null, holding: p.id, x: pos.x + spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y });
  const why = descend(state, ship);
  check("the ship is down on a surface", !why && ship.surface === p.id, why ?? "");
  return { state, ship, p };
}

// The server side.
{
  const { state, ship } = inSpace(), pose = { ...poseOf(ship), x: ship.x + 500, y: ship.y - 300, vx: 1200, vy: -40, heading: 1 };
  check("in space, a pose near the server's is taken", acceptPose(state, ship, pose) === null && ship.x === pose.x && ship.vx === 1200 && ship.heading === 1);
  check("through act, as a message, with no refusal", act(state, ship, { type: "pose", ...pose, x: pose.x + 10 }) === null && ship.x === pose.x + 10);
  const far = poseSlack(ship) + 1;
  check("a pose further than the slack is refused", acceptPose(state, ship, { ...pose, x: ship.x + far }) === "TOO FAR", `slack ${poseSlack(ship)} units`);
  { const run = { ...pose }; let refused = null;
    for (let i = 0; i < 6 && !refused; i++) { run.x = ship.x + 0.9 * poseSlack(ship); refused = acceptPose(state, ship, run); }
    check("a run of poses each within the slack cannot outpace the ship", refused === "TOO FAR"); }
  delete ship.posed;
  check("a pose with a non-number is refused", acceptPose(state, ship, { ...pose, y: NaN }) === "BAD POSE");
  check("a pose in another sector is refused", acceptPose(state, ship, { ...pose, sector: ship.sectorIndex + 1 }) === "ANOTHER FRAME");
  check("a pose naming a surface the ship is not on is refused", acceptPose(state, ship, { ...pose, surface: "p1" }) === "ANOTHER FRAME");
  const v = { ...pose, vx: 1e9, vy: 0 };
  check("a pose's speed is held to the craft limit", acceptPose(state, ship, v) === null && Math.abs(Math.hypot(ship.vx, ship.vy) - 5000) < 1e-6);
  ship.order = { kind: "go", target: "p1" };
  check("a ship under an order is the server's", acceptPose(state, ship, pose) === "NOT UNDER YOUR HAND");
  ship.order = null; ship.holding = "p1";
  check("a holding ship is the server's", acceptPose(state, ship, pose) === "NOT UNDER YOUR HAND");
}
{
  const { state, ship, p } = onSurface(), face = faceOf(ship, p), L = layoutOf(state, p, face), blocked = shipBlockedAt(state, ship, p, face);
  let free = null, wall = null;
  const cx = Math.floor(ship.x / CELL_UNITS), cy = Math.floor(ship.y / CELL_UNITS);
  for (let r = 1; r < 12 && (!free || !wall); r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= L.side || y >= L.side) continue;
    if (!free && !blocked(x, y) && (dx || dy)) free = [x, y];
    if (!wall && blocked(x, y)) wall = [x, y];
  }
  const at = ([x, y]) => ({ ...poseOf(ship), x: (x + 0.5) * CELL_UNITS, y: (y + 0.5) * CELL_UNITS, brad: 64, speed: 8, turnTicks: 3 });
  check("on a surface, a pose in a clear cell is taken", free && acceptPose(state, ship, at(free)) === null && ship.x === Math.round(at(free).x) && ship.brad === 64 && ship.speed === 8);
  check("its velocity follows its heading and speed", Math.abs(Math.hypot(ship.vx, ship.vy) - 8 / 0.02) < 1e-6);
  delete ship.posed;
  check("a pose in a cell the ship cannot enter is refused", !wall || acceptPose(state, ship, at(wall)) === "BLOCKED", wall ? "" : "no blocked cell near; skipped");
  check("a pose off the surface is refused", acceptPose(state, ship, { ...poseOf(ship), x: -5 }) === "OFF THE SURFACE");
  const other = facesOf(p.shape)[face].across[0];
  check("a pose on a face across an edge is refused while driving", acceptPose(state, ship, { ...poseOf(ship), face: other }) === "ANOTHER FRAME");
  check("a pose on a face not across an edge is refused", facesOf(p.shape).length < 5 || acceptPose(state, ship, { ...poseOf(ship), face: facesOf(p.shape).findIndex((_, k) => k !== face && !facesOf(p.shape)[face].across.includes(k)) }) === "ANOTHER FRAME");
}

// The client side: the own ship keeps its position across a server state while the two agree.
{
  const { state, ship } = inSpace(), own = createOwnShip();
  own.rebase(state, ship, state.t);
  own.input({ type: "pilot", on: true, turn: 1, thrust: 1 }, state.t);
  const t1 = state.t + 0.5, mine = own.pose(t1);
  // The server's state lags and differs a little (its own step, an older stick).
  const server = structuredClone(state), sShip = server.ships.find((s) => s.id === ship.id);
  for (let i = 0; i < 6; i++) step(server, DT);
  const nudged = { ...sShip, x: sShip.x + 40, items: { Carbon: 99 } };
  own.rebase({ ...server, ships: server.ships.map((s) => (s.id === ship.id ? nudged : s)) }, nudged, t1);
  const after = own.pose(t1);
  check("a server state within the slack leaves your ship where you have it", Math.hypot(after.x - mine.x, after.y - mine.y) < 1e-6, `moved ${Math.hypot(after.x - mine.x, after.y - mine.y).toFixed(3)}`);
  check("everything else about the ship is the server's", own.ship().items.Carbon === 99);
  check("it is yours to send", own.owned());
  const far = { ...nudged, x: mine.x + poseSlack(nudged) + 100 };
  own.rebase({ ...server, ships: server.ships.map((s) => (s.id === ship.id ? far : s)) }, far, t1);
  check("a server state past the slack is taken back", Math.abs(own.ship().x - far.x) < 2000, `at ${Math.round(own.ship().x - mine.x)} from yours`);
  const ordered = { ...nudged, order: { kind: "go", target: "p1" } };
  own.rebase({ ...server, ships: server.ships.map((s) => (s.id === ship.id ? ordered : s)) }, ordered, t1);
  check("a ship under an order follows the server", !own.owned() && Math.abs(own.ship().x - ordered.x) < 2000);
}
{
  const { state, ship, p } = onSurface(), own = createOwnShip();
  own.rebase(state, ship, state.t);
  own.input({ type: "pilot", on: true, turn: 1, thrust: 1 }, state.t);
  const t1 = state.t + 1, mine = own.pose(t1);
  const server = structuredClone(state), sShip = server.ships.find((s) => s.id === ship.id);
  for (let i = 0; i < 4; i++) step(server, DT);
  own.rebase(server, sShip, t1);
  const after = own.pose(t1);
  check("on a surface, a server state leaves your ship where you drove it", Math.hypot(after.x - mine.x, after.y - mine.y) < 1e-6 && Math.hypot(mine.x - sShip.x, mine.y - sShip.y) > 1, `server ${Math.round(Math.hypot(mine.x - sShip.x, mine.y - sShip.y))} units off`);
  const moved = { ...sShip, face: facesOf(planetById(server, p.id).shape)[faceOf(sShip, p)].across[0] };
  own.rebase({ ...server, ships: server.ships.map((s) => (s.id === ship.id ? moved : s)) }, moved, t1);
  check("the server's move to another face is taken", own.ship().face === moved.face);
  // Your own crossing, ahead of the server's: the next state still has the face you left.
  own.ship().face = facesOf(planetById(server, p.id).shape)[moved.face].across.find((k) => k !== faceOf(sShip, p)) ?? faceOf(sShip, p);
  const mineFace = own.ship().face;
  own.rebase({ ...server, ships: server.ships.map((s) => (s.id === ship.id ? moved : s)) }, moved, t1);
  check("a face you crossed to first is kept while the server catches up", own.ship().face === mineFace && mineFace !== moved.face);
}
if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("the client's pose holds");
