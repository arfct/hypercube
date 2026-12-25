// Navigation aids (issue 192), headless: an order away from a surface pad leaves it (Move and Follow
// no longer refuse DRIVE OFF FIRST); Shift under the autopilot raises the surface cap as the stick's
// fast does, and lapses without the client's repeat; a Move to a cell on another face flies across
// the edges and ends in that cell, and is refused for a ship that cannot cross; Home from the home
// planet's surface away from the landing site launches, flies and lands at the site, is refused with
// Launch's reason for a rover, and is refused by the site; the compass's bearing (client/compass.js).
// Usage: node scripts/navigation-path.mjs [seed]
import * as S from "../client/sim/index.js";
import { bearingOf, roseCells } from "../client/compass.js";

const seed = process.argv[2] ?? "climb";
let failures = 0;
const check = (label, ok, info = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${info ? `  (${info})` : ""}`); if (!ok) failures++; };
const C = S.CELL_UNITS, cell = (v) => Math.floor(v / C);
const run = (state, seconds, until = () => false) => { let n = Math.round(seconds / S.DT); for (; n > 0 && !until(); n--) S.step(state, S.DT); return n > 0; };
const pad = (id, x = 0, y = 0) => ({ id, x, y, z: 0, kind: "flat", block: "pad", dir: "", orient: 0, profile: "straight", color: "#B7B7FF", welded: true, by: "BUILDER" });

// A free cell at least `rmin` from (x0, y0) the ship can drive to on its face.
function freeNear(state, ship, x0, y0, rmin) {
  const p = S.planetById(state, ship.surface), face = S.faceOf(ship, p), L = S.layoutOf(state, p, face), b = S.shipBlockedAt(state, ship, p, face), from = [cell(ship.x), cell(ship.y)];
  for (let r = rmin; r < rmin + 40; r++) for (const [dx, dy] of [[r, 0], [0, r], [-r, 0], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
    const x = x0 + dx, y = y0 + dy;
    if (x >= 0 && y >= 0 && x < L.side && y < L.side && !b(x, y) && S.surfaceWaypoint(L.side, b, from, [x, y])) return [x, y];
  }
  return null;
}

// ---- auto-undock: Move and Follow from a surface pad ----
{
  const state = S.createWorld(seed, 0), a = S.spawnShip(state, "PARKER"), b = S.spawnShip(state, "LEADER");
  a.items = { ...a.items, "Aluminum ingot": 20 };
  check("a base is founded where the rover stands", S.found(state, a) === null);
  const base = state.structures.at(-1);
  base.pieces.push(pad("navpad", 1, 1));
  a.pad = { structure: base.id, piece: "navpad" };
  const to = freeNear(state, a, cell(a.x), cell(a.y), 8);
  check("Move from the pad is accepted", S.canMove(state, a, to[0], to[1]) === null && S.act(state, a, { type: "order", kind: "move", x: to[0], y: to[1] }) === null, S.canMove(state, a, to[0], to[1]) ?? "");
  check("and leaves the pad with the undock's log line", !a.pad && state.log.some((l) => /drove off a pad/i.test(l)));
  check("and drives to the cell", run(state, 120, () => !a.order) && cell(a.x) === to[0] && cell(a.y) === to[1], `${cell(a.x)},${cell(a.y)} for ${to}`);
  a.pad = { structure: base.id, piece: "navpad" };
  check("Follow from the pad is accepted and leaves it", S.act(state, a, { type: "order", kind: "follow", target: b.id }) === null && !a.pad && a.order?.kind === "follow");
}

// ---- Shift under the autopilot ----
{
  const state = S.createWorld(seed, 0), a = S.spawnShip(state, "BOOSTER");
  const to = freeNear(state, a, cell(a.x), cell(a.y), 30);
  S.act(state, a, { type: "order", kind: "move", x: to[0], y: to[1] });
  run(state, 2);
  check("the autopilot drives without the boost", a.order && !a.drive.fast);
  check("a boost message is taken", S.act(state, a, { type: "boost", on: true }) === null);
  run(state, 0.5);
  check("and the autopilot drives fast", !!a.order && a.drive.fast === true);
  run(state, S.PILOT_DEADMAN + 0.5);
  check("without the client's repeat it lapses", !a.order || !a.drive.fast);
  S.act(state, a, { type: "boost", on: true }); S.act(state, a, { type: "boost", on: false });
  run(state, 0.2);
  check("a boost off ends it at once", a.boostAt === undefined && (!a.order || !a.drive.fast));
  // The raised cap: the same order with Shift held goes faster than without.
  const top = (boost) => { const w = S.createWorld(seed, 0), s = S.spawnShip(w, "RACER"), t = freeNear(w, s, cell(s.x), cell(s.y), 30); S.act(w, s, { type: "order", kind: "move", x: t[0], y: t[1] }); let v = 0; for (let i = 0; i < 6 / S.DT; i++) { if (boost && i % 10 === 0) S.act(w, s, { type: "boost", on: true }); S.step(w, S.DT); v = Math.max(v, s.speed); } return v; };
  const slow = top(false), fast = top(true);
  check("the top speed under the autopilot is raised by FAST_CAP", fast > slow * 1.3, `${slow.toFixed(2)} to ${fast.toFixed(2)}`);
}

// ---- a Move to another face ----
{
  const state = S.createWorld(seed, 0), home = S.homePlanet(state), ship = S.spawnShip(state, "CROSSER");
  ship.pieces = S.defaultHull(ship.id, "flightThruster"); ship.items = { Carbon: 8 };
  const face = S.faceOf(ship, home), F = S.facesOf(home.shape)[face], to = F.across[0], L2 = S.layoutOf(state, home, to);
  const fly = S.blockedAt(state, home, "fly", to, S.shipReach(state, ship));
  let goal = null;
  for (let r = 0; r < 40 && !goal; r++) for (let dx = -r; dx <= r && !goal; dx++) for (let dy = -r; dy <= r && !goal; dy++) { const x = Math.floor(L2.origin[0]) + dx, y = Math.floor(L2.origin[1]) + dy; if (L2.onFace(x, y) && !fly(x, y) && !S.shipBlockedAt(state, ship, home, to)(x, y)) goal = [x, y]; }
  check(`a cell on face ${to} near its middle`, !!goal);
  check("a Move there is accepted for a crossing ship", S.act(state, ship, { type: "order", kind: "move", x: goal[0], y: goal[1], face: to }) === null && ship.order?.face === to);
  check("it crosses and ends in that cell", run(state, 400, () => !ship.order) && S.faceOf(ship, home) === to && cell(ship.x) === goal[0] && cell(ship.y) === goal[1], `face ${S.faceOf(ship, home)} at ${cell(ship.x)},${cell(ship.y)}; ${state.log.slice(-2).join(" / ")}`);
  const rover = S.spawnShip(state, "ROVER");
  check("a rover is refused it with the crossing reason", /NO ANTIGRAVITY FIELD|NEEDS A FLIGHT/.test(S.canMove(state, rover, goal[0], goal[1], to) ?? ""), S.canMove(state, rover, goal[0], goal[1], to) ?? "null");
  check("a face that is not there is refused", S.canMove(state, ship, 1, 1, 99) === "NO SUCH FACE");
}

// ---- Home as a flight from the home planet ----
{
  const state = S.createWorld(seed, 0), home = S.homePlanet(state), site = S.landingSite(state), ship = S.spawnShip(state, "HOMER");
  const far = freeNear(state, ship, site.x, site.y, S.HOME_SITE_CELLS + 4);
  ship.x = (far[0] + 0.5) * C; ship.y = (far[1] + 0.5) * C;
  check("away from the site a rover is refused with Launch's reason", S.canGo(state, ship, { kind: "home", id: home.id }) === S.canLaunch(state, ship) && !!S.canLaunch(state, ship), S.canGo(state, ship, { kind: "home", id: home.id }) ?? "null");
  ship.pieces = S.defaultHull(ship.id, "thrusterMk3"); ship.items = { Carbon: 6, Propellant: 6 };
  { const at = [ship.x, ship.y]; ship.x = (site.x + 0.5) * C; ship.y = (site.y + 0.5) * C;
    check("by the landing site Home is refused with where the ship is", S.canGo(state, ship, { kind: "home", id: home.id }) === `ALREADY ON ${home.name.toUpperCase()}`, S.canGo(state, ship, { kind: "home", id: home.id }) ?? "null");
    [ship.x, ship.y] = at; }
  const fuel = (ship.items.Carbon ?? 0) + (ship.items.Propellant ?? 0);
  check("with a thruster it is accepted", S.canGo(state, ship, { kind: "home", id: home.id }) === null && S.act(state, ship, { type: "order", kind: "return" }) === null, S.canGo(state, ship, { kind: "home", id: home.id }) ?? "null");
  let left = false, maxAlt = 0, t = 0, launched = false;
  for (; t < 300 && ship.order; t += S.DT) {
    S.step(state, S.DT);
    if (!ship.surface) { left = true; const { pos } = S.planetAt(home, state.t); maxAlt = Math.max(maxAlt, Math.hypot(ship.x - pos.x, ship.y - pos.y)); if (!ship.holding && ship.thrust > 0) launched = true; }
  }
  check("it lifts off the surface", left);
  check("burns out of the hold and flies", launched && maxAlt > 0, `${maxAlt.toFixed(0)} units out`);
  check("and lands by the landing site", !ship.order && ship.surface === home.id && S.atHomeSite(state, ship), `${ship.surface} at ${cell(ship.x)},${cell(ship.y)} after ${t.toFixed(1)} s`);
  check("it took more than an instant", t > 3, `${t.toFixed(1)} s`);
  { const now = (ship.items.Carbon ?? 0) + (ship.items.Propellant ?? 0); check("and burned fuel as the flight does", now < fuel, `${fuel} to ${now}`); }
  check("the log tells the launch and the landing", state.log.some((l) => /lifted off/i.test(l)) && state.log.some((l) => /came home/i.test(l)));
}

// ---- the compass ----
{
  check("heading 0 (east) reads 90", bearingOf(0) === 90);
  check("heading pi/2 (+y, south) reads 180", bearingOf(Math.PI / 2) === 180);
  check("heading pi (west) reads 270", bearingOf(Math.PI) === 270);
  check("heading -pi/2 (-y, north) reads 0", bearingOf(-Math.PI / 2) === 0);
  // North up and east right on screen: N at the top, E at the right.
  const g = roseCells([0, -1], [1, 0]);
  check("north up puts N on top and E on the right", g[0].includes("N") && g[2].trimEnd().endsWith("E") && g[4].includes("S") && g[2].trimStart().startsWith("W"), JSON.stringify(g));
  const d = roseCells([-1, 1], [1, 1]);
  check("north down-left puts N at the bottom left", d[4].startsWith("N") && d[4].trimEnd().endsWith("E") && d[0].startsWith("W") && d[0].trimEnd().endsWith("S"), JSON.stringify(d));
}

if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("navigation-path: all passed");
