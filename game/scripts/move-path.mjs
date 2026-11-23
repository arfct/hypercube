// Move (a double-click on the ground): the order drives the ship to a cell of the face it is on,
// round what blocks it, brakes to stop in it (plan 72, bug 5), and is refused where it could never get there.
// A landing sets down where the ship last stood on the body (plan 72, Decision 7). The bar leaves out Edit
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

// Plan 72, workstream B (the brake and the landing): the sim namespace, a run of seconds, the cell of a coordinate.
const S = await import("../client/sim/index.js");
const run = (state, seconds) => { for (let n = Math.round(seconds / S.DT); n > 0; n--) S.step(state, S.DT); };
const U = S.CELL_UNITS;
{
// Bug 5: a Move of 20 cells down a clear run, driving and flying. The ship enters the cell once,
  // never leaves it, and the order ends with the ship at rest there.
  for (const seed of ["move", "ci"]) for (const mode of ["drive", "fly"]) {
    const state = S.createWorld(seed, 0), ship = mode === "fly" ? spawnFlyer(state, "M") : S.spawnShip(state, "M");
    let p;
    if (mode === "fly") {
      p = state.sectors[state.galaxy.home].planets.find((q) => q.home) ?? state.sectors[state.galaxy.home].planets[0];
      const { pos, vel } = S.planetAt(p, state.t);
      Object.assign(ship, { landed: null, pad: null, holding: p.id, x: pos.x + S.spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y });
      S.descend(state, ship); S.setMode(ship, "fly", state);
    } else p = S.planetById(state, ship.surface);
    const face = S.faceOf(ship, p), L = S.layoutOf(state, p, face), blocked = S.shipBlockedAt(state, ship, p, face);
    let from = null;
    for (let y = 5; y < L.side - 5 && !from; y++) for (let x = 5; x + 26 < L.side - 5 && !from; x++) {
      let clear = true;
      for (let k = -1; k <= 25 && clear; k++) for (let dy = -1; dy <= 1; dy++) if (blocked(x + k, y + dy)) clear = false;
      if (clear) from = [x, y];
    }
    if (!from) { check(`${seed} ${mode}: a clear run of 26 cells on the face`, false); continue; }
    Object.assign(ship, { x: (from[0] + 0.5) * U, y: (from[1] + 0.5) * U, speed: 0, brad: 0, heading: 0 });
    const to = [from[0] + 20, from[1]], cx = (to[0] + 0.5) * U;
    const why = S.act(state, ship, { type: "order", kind: "move", x: to[0], y: to[1] });
    let t = 0, past = 0, entered = false, left = false, top = 0;
    while (ship.order && t < 60) {
      S.step(state, S.DT); t += S.DT;
      const inside = cell(ship.x) === to[0] && cell(ship.y) === to[1];
      if (inside) entered = true; else if (entered) left = true;
      past = Math.max(past, (ship.x - cx) / U); top = Math.max(top, ship.speed);
    }
    check(`${seed} ${mode}: a Move of 20 cells ends at rest in the cell, never past it (top speed ${top}, ${t.toFixed(1)} s, ${past.toFixed(2)} cells past its centre)`,
      why === null && !ship.order && entered && !left && ship.speed === 0 && cell(ship.x) === to[0] && cell(ship.y) === to[1] && past < 0.5 && top > 6, `${why} entered ${entered} left ${left} speed ${ship.speed}`);
  }
}
{
// Decision 7: a landing sets down where the ship last stood on the body.
  {
    const state = S.createWorld("landing", 0), ship = spawnFlyer(state, "ALPHA");
    const p = state.sectors[state.galaxy.home].planets.find((q) => q.home) ?? state.sectors[state.galaxy.home].planets[0];
    const hold = () => { const { pos, vel } = S.planetAt(p, state.t); Object.assign(ship, { landed: null, pad: null, surface: null, face: null, holding: p.id, x: pos.x + S.spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y }); };
    hold();
    check("a ship that never stood on the body has no record of it", S.lastStood(state, ship, p) === null && !ship.lastAt);
    check("its first landing is where the approach maps to", S.act(state, ship, { type: "land", on: true }) === null && ship.surface === p.id);
    const first = [ship.face, cell(ship.x), cell(ship.y)];
    // Drive it to another face's clear cell, then lift off.
    const other = (ship.face + 2) % S.facesOf(p.shape).length, L = S.layoutOf(state, p, other), b = S.blockedAt(state, p, "drive", other);
    let spot = null; for (let y = 12; y < L.side - 12 && !spot; y += 3) for (let x = 12; x < L.side - 12 && !spot; x += 3) if (!b(x, y)) spot = [x, y];
    ship.face = other; ship.x = (spot[0] + 0.5) * U; ship.y = (spot[1] + 0.5) * U; ship.speed = 0;
    ship.items.Propellant = 20; ship.items.Carbon = 20;
    const up = S.act(state, ship, { type: "land", on: false });
    check("liftoff writes where it stood: the face and the cell", up === null && JSON.stringify(ship.lastAt?.[p.id]) === JSON.stringify({ face: other, x: spot[0], y: spot[1] }), `${up} ${JSON.stringify(ship.lastAt)}`);
    check("landingFace names that face before the landing", S.landingFace(state, ship, p.id) === other, `${S.landingFace(state, ship, p.id)}`);
    run(state, 30);
    check("the next landing sets down there, whatever the approach", S.act(state, ship, { type: "land", on: true }) === null && ship.face === other && cell(ship.x) === spot[0] && cell(ship.y) === spot[1] && (first[0] !== other), `${ship.face} ${cell(ship.x)},${cell(ship.y)} want ${other} ${spot}`);
    // A face chosen comes first.
    S.act(state, ship, { type: "land", on: false }); run(state, 5);
    const third = (other + 1) % S.facesOf(p.shape).length;
    check("a face chosen for the landing comes first", S.land(state, ship, null, third) === null && ship.face === third, `${ship.face}`);
    // A base chosen as the target comes first: the ship lands at its door.
    ship.face = other; ship.x = (spot[0] + 0.5) * U; ship.y = (spot[1] + 0.5) * U;
    S.act(state, ship, { type: "land", on: false }); run(state, 5);
    const founder = S.spawnShip(state, "BRAVO"), why = S.act(state, founder, { type: "found" }), base = state.structures.filter((s) => s.plane === "surface" && s.planet === p.id).at(-1);
    if (why === null && base) {
      const door = S.baseDoor(state, p, base), bf = S.faceOf(base, p);
      const got = S.land(state, ship, base.id);
      check("navigating to a base, it lands at that base and not where it last stood", got === null && ship.face === bf && Math.hypot(cell(ship.x) - door[0], cell(ship.y) - door[1]) <= 3 && !(bf === other && cell(ship.x) === spot[0] && cell(ship.y) === spot[1]), `${got} face ${ship.face}/${bf} at ${cell(ship.x)},${cell(ship.y)} door ${door}`);
    } else check("a base founded on the body", false, String(why));
    // A stored record that no longer names a cell of the body is ignored; a ship stored before the field loads without it.
    const saved = JSON.parse(JSON.stringify(state)), v = saved.v;
    for (const sh of saved.ships) delete sh.lastAt;
    S.upgradeState(saved);
    check("a world stored before the field loads at the same version with no reset, its ships without a record", saved.v === v && saved.ships.every((sh) => sh.lastAt === undefined));
    ship.lastAt[p.id] = { face: 99, x: 1, y: 1 };
    check("a record naming no face of the body is ignored", S.lastStood(state, ship, p) === null);
  }
}

if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("move drives there");
