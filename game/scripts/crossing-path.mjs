// Face crossing (plan 55) and the reach gates (plan 36), headless: a ship with a Flight engine
// flying straight at its face's edge comes out on the face across it, inside the polygon, near the
// mapped point, with its angle to the edge kept; T1 flight is refused the range; driving stops at
// the edge; the cross message is refused away from the edge and crosses at it; an order to a field
// two faces away arrives with a crossing ship and is refused for a T1 ship.
// Usage: node scripts/crossing-path.mjs [seed]
import * as S from "../client/sim/index.js";

const seed = process.argv[2] ?? "climb";
let failures = 0;
const check = (label, ok, info = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${info ? `  (${info})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / S.DT); n > 0; n--) S.step(state, S.DT); };
const C = S.CELL_UNITS;

function setup(thruster) {
  const state = S.createWorld(seed, 0), home = S.homePlanet(state), ship = S.spawnShip(state, "CROSSER");
  ship.pieces = S.defaultHull(ship.id, thruster); ship.items = { Carbon: 8 }; // the fuel reserve and a little: the hull holds 20
  return { state, home, ship };
}
// Puts the ship flying, at rest, `inset` cells in from the middle of edge k of its face, nose at the edge.
function atEdge(state, home, ship, k, inset) {
  const face = S.faceOf(ship, home), L = S.layoutOf(state, home, face);
  check(`flight is allowed (${S.canMode(ship, "fly", state)})`, S.setMode(ship, "fly", state) === null);
  const [x, y] = S.edgePoint(L, k, 0.5, inset), [ex, ey] = S.edgePoint(L, k, 0.5, -1);
  ship.x = x * C; ship.y = y * C; ship.speed = 0;
  ship.brad = S.bradOf(Math.atan2(ey - y, ex - x)); ship.heading = S.headingOf(ship.brad);
  return { face, L };
}
// The angle between a heading and the edge's inward normal on that face.
function angleToNormal(L, k, heading) {
  const [ax, ay] = S.edgePoint(L, k, 0.5, 0), [bx, by] = S.edgePoint(L, k, 0.5, 1), n = Math.atan2(by - ay, bx - ax);
  return Math.abs(((heading - n + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
}

// 1. Flying straight at an edge crosses it.
{
  const { state, home, ship } = setup("flightThruster");
  const { face, L } = atEdge(state, home, ship, 0, 4);
  const want = S.facesOf(home.shape)[face].across[0];
  const before = angleToNormal(L, 0, S.headingOf(ship.brad)); // nose out: pi, straight at the edge
  S.act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 });
  let t = 0; for (; t < 20 && S.faceOf(ship, home) === face; t += S.DT) S.step(state, S.DT);
  S.act(state, ship, { type: "pilot", on: false });
  const L2 = S.layoutOf(state, home, S.faceOf(ship, home)), cx = Math.floor(ship.x / C), cy = Math.floor(ship.y / C);
  check(`it comes out on across[0] (face ${want})`, S.faceOf(ship, home) === want, `face ${S.faceOf(ship, home)} after ${t.toFixed(1)} s`);
  check("inside the polygon, on a cell open to flight", L2.onFace(cx, cy) && !S.blockedAt(state, home, "fly", want, S.shipReach(state, ship))(cx, cy));
  const back = S.edgeNear(L2, ship.x / C, ship.y / C);
  check("within two cells of the shared edge", back.d <= 2.5 && S.facesOf(home.shape)[want].across[back.k] === face, `${back.d.toFixed(2)} cells from edge ${back.k}`);
  // Going in: angle to the old edge's inward normal is pi; coming out it is 0 to the new edge's.
  const after = angleToNormal(L2, back.k, S.headingOf(ship.brad));
  check("the heading is continuous across the fold (square to the edge on both sides)", Math.abs(before - Math.PI) < 0.1 && after < 0.25, `in ${before.toFixed(2)}, out ${after.toFixed(2)} rad`);
  check("the log names the first crossing", state.log.some((l) => l.startsWith(`CROSSER CROSSED TO FACE ${S.faceNumeral(want)} OF`)), state.log.at(-1));
  check("and the crossing completes the goal", ship.crossed === true);
}

// 2. T1 flight is refused the range; driving stops at the edge.
{
  const { state, home, ship } = setup("thruster");
  const face = S.faceOf(ship, home), L = S.layoutOf(state, home, face), g = S.groundAt(state, home, face);
  let range = null; for (let y = 0; y < L.side && !range; y++) for (let x = 0; x < L.side; x++) if (g(x, y) === S.RANGE) { range = [x, y]; break; }
  check("a T1 ship's flight treats the range as solid", !!range && S.shipBlockedAt(state, ship, home, face) && (S.setMode(ship, "fly", state), S.shipBlockedAt(state, ship, home, face)(...range)));
  check("an Antigravity field ship may not cross: NEEDS A FLIGHT ENGINE", S.canCross(state, ship, 0) === "NEEDS A FLIGHT ENGINE");
  atEdge(state, home, ship, 0, 4);
  S.act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 }); run(state, 8);
  check("flown at the edge, it stays on its face", S.faceOf(ship, home) === face);
  const rover = S.spawnShip(state, "ROVER");
  check("a rover on Wheels cannot fly", S.canMode(rover, "fly", state) === "NO ANTIGRAVITY FIELD" && S.canCross(state, rover, 0) === "ONLY WHILE FLYING");
}

// 3. The cross message.
{
  const { state, home, ship } = setup("flightThruster");
  const { face } = atEdge(state, home, ship, 1, 10);
  check("cross from 10 cells inside the edge is refused: NOT AT THE EDGE", S.act(state, ship, { type: "cross", edge: 1 }) === "NOT AT THE EDGE");
  S.setMode(ship, "drive", state);
  check("driving, it is refused: ONLY WHILE FLYING", S.act(state, ship, { type: "cross", edge: 1 }) === "ONLY WHILE FLYING");
  atEdge(state, home, ship, 1, 1);
  check("from 1 cell it crosses", S.act(state, ship, { type: "cross", edge: 1 }) === null && S.faceOf(ship, home) === S.facesOf(home.shape)[face].across[1]);
}

// 4. An order to a Lead ore field two faces away.
{
  const { state, home, ship } = setup("flightThruster");
  const faces = S.facesOf(home.shape), from = S.faceOf(ship, home);
  const near = new Set([from, ...faces[from].across]);
  const two = faces.map((_, i) => i).find((i) => !near.has(i) && faces[from].across.some((j) => faces[j].across.includes(i)) && S.layoutOf(state, home, i).fields.some((f) => f.ore === "Lead ore"));
  const field = S.layoutOf(state, home, two).fields.findIndex((f) => f.ore === "Lead ore");
  const t1 = S.spawnShip(state, "SLOW"); t1.pieces = S.defaultHull(t1.id, "thruster"); t1.items = { Carbon: 8 };
  check("an Antigravity field ship's order to it is refused: NEEDS A FLIGHT ENGINE", S.giveOrder(state, t1, { kind: "scoop", target: home.id, field, face: two }) === "NEEDS A FLIGHT ENGINE");
  { const why = S.giveOrder(state, ship, { kind: "scoop", target: home.id, field, face: two }); check(`a crossing ship's order to it (face ${two}) is taken`, why === null, why ?? ""); }
  const t0 = state.t;
  while (state.t - t0 < 900 && !(S.faceOf(ship, home) === two && (ship.items["Lead ore"] || 0) > 0) && ship.order) run(state, 1);
  check("it arrives and mines Lead ore there", S.faceOf(ship, home) === two && (ship.items["Lead ore"] || 0) > 0, `face ${S.faceOf(ship, home)}, ${Math.round(state.t - t0)} s, ${JSON.stringify(ship.items)}, ${ship.order?.exe ?? state.log.at(-1)}`);
}

console.log(failures ? `${failures} failures` : "all crossing checks pass");
process.exitCode = failures ? 1 : 0;
