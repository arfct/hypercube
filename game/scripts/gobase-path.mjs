import { spawnFlyer } from "./flyer.mjs";
import * as S from "../client/sim/index.js";
const seed = process.argv[2] ?? "gobase";
let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };
const run = (state, ship, s, until = () => !ship.order) => { for (let n = Math.round(s / S.DT); n > 0 && !until(); n--) S.step(state, S.DT); };
const cell = (v) => Math.floor(v / S.CELL_UNITS);
const pad = (id, x = 0, y = 0) => ({ id, x, y, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "BUILDER" });
// How far outside a base's area a ship is, in cells (plan 60: a circle round the grid's centre); negative inside.
const gap = (ship, b) => Math.round((S.baseDistance(ship, b) - S.baseRadius(b)) * 10) / 10;

// A base on the home planet's surface, founded by a builder ship that then leaves; a second ship drives to it.
const state = createWorldOn(seed);
function createWorldOn(seed) { return S.createWorld(seed, 0); }
const p = state.sectors[state.galaxy.home].planets[0];
const down = (ship) => { const { pos, vel } = S.planetAt(p, state.t); Object.assign(ship, { landed: null, pad: null, holding: p.id, x: pos.x + S.spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y }); return S.descend(state, ship); };
const builder = spawnFlyer(state, "BUILDER");
check("the builder is down", !down(builder) && builder.surface === p.id);
builder.items = { Stone: 200, Ceramic: 200, "Iron ingot": 200, "Copper ingot": 200, Quartz: 200, Glass: 200 };
const why = S.found(state, builder);
check("it founds a base", why === null, why ?? "");
const base = state.structures.at(-1);
state.ships.splice(state.ships.indexOf(builder), 1);

const ship = spawnFlyer(state, "GOER");
check("the goer is down on the same face", !down(ship) && S.faceOf(ship, p) === S.faceOf(base, p));
// Start it 20 cells from the base's footprint if it landed nearer.
{ const L = S.layoutOf(state, p, S.faceOf(ship, p)), blocked = S.shipBlockedAt(state, ship, p, S.faceOf(ship, p));
  outer: for (let r = 20; r < 60; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const x = base.x + 14 + dx, y = base.y + 14 + dy; if (x >= 0 && y >= 0 && x < L.side && y < L.side && !blocked(x, y) && S.surfaceWaypoint(L.side, blocked, [x, y], S.baseDoor(state, p, base))) { ship.x = (x + 0.5) * S.CELL_UNITS; ship.y = (y + 0.5) * S.CELL_UNITS; break outer; } } }
check("it starts well outside the perimeter", gap(ship, base) > 8, `${gap(ship, base)} cells`);
check("Go to the base is accepted", S.canGo(state, ship, { kind: "structure", id: base.id }) === null);
check("Go is sent", S.act(state, ship, { type: "order", kind: "go", target: base.id }) === null);
run(state, ship, 120);
check("with no pad, Go ends inside the base's area, at its edge", !ship.order && !ship.pad && gap(ship, base) <= 0 && gap(ship, base) > -2, `${gap(ship, base)} cells off`);
run(state, ship, 3, () => false);
check("and stays inside once stopped", S.nearStructure(state, ship, base), `${gap(ship, base)} cells off`);
{ const at = { x: ship.x, y: ship.y }; const [cx, cy] = S.baseCentre(base); ship.x = cx * S.CELL_UNITS; ship.y = (cy + S.baseRadius(base) + 3) * S.CELL_UNITS;
  check("3 cells outside the area, Go is still accepted", gap(ship, base) > 0 && S.canGo(state, ship, { kind: "structure", id: base.id }) === null, `${gap(ship, base)} cells`); ship.x = at.x; ship.y = at.y; }
check("there, Go is refused: already at it", S.canGo(state, ship, { kind: "structure", id: base.id }) === `ALREADY AT ${base.name.toUpperCase()}`);

// A pad on the base: Go from the far side docks.
base.pieces.push(pad("gopad", 14, 10));
check("with a free pad, Go is accepted again", S.canGo(state, ship, { kind: "structure", id: base.id }) === null);
S.act(state, ship, { type: "order", kind: "go", target: base.id }); run(state, ship, 60, () => !!ship.pad);
check("with a free pad, Go docks on it", ship.pad?.structure === base.id, JSON.stringify(ship.pad));
check("parked, Go is refused", S.canGo(state, ship, { kind: "structure", id: base.id }) === `PARKED AT ${base.name.toUpperCase()}`);

// From the planet's space: Go descends beside the base and docks.
S.undock(state, ship); S.liftOff(state, ship); run(state, ship, 5, () => false);
check("lifted off into the planet's space", !ship.surface && !ship.pad, `surface ${ship.surface} holding ${ship.holding}`);
check("Go to the base from space is accepted", S.canGo(state, ship, { kind: "structure", id: base.id }) === null, S.canGo(state, ship, { kind: "structure", id: base.id }) ?? "");
S.act(state, ship, { type: "order", kind: "go", target: base.id }); run(state, ship, 120, () => !!ship.pad || !ship.order);
check("from space, Go lands beside the base and docks", ship.surface === p.id && ship.pad?.structure === base.id, `surface ${ship.surface} pad ${JSON.stringify(ship.pad)}`);

// An orbital base: from the planet's space, Go docks on its pad.
{ S.undock(state, ship); S.liftOff(state, ship); run(state, ship, 5, () => false);
  const b2 = spawnFlyer(state, "ORBITER"); { const { pos, vel } = S.planetAt(p, state.t); Object.assign(b2, { landed: null, pad: null, surface: null, holding: p.id, x: pos.x + S.spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y }); }
  b2.items = { Stone: 200, Ceramic: 200, "Iron ingot": 200, "Copper ingot": 200, Quartz: 200, Glass: 200 };
  const w2 = S.found(state, b2); check("an orbital base is founded", w2 === null, w2 ?? ""); const orbit = state.structures.at(-1); orbit.pieces.push(pad("opad", 1, 1));
  state.ships.splice(state.ships.indexOf(b2), 1);
  check("holding in the planet's space, Go to the orbital base is accepted", orbit.plane === "space" && S.canGo(state, ship, { kind: "structure", id: orbit.id }) === null, S.canGo(state, ship, { kind: "structure", id: orbit.id }) ?? "");
  S.act(state, ship, { type: "order", kind: "go", target: orbit.id }); run(state, ship, 30, () => !!ship.pad || !ship.order);
  check("Go docks on the orbital base's pad", ship.pad?.structure === orbit.id, JSON.stringify(ship.pad)); }

console.log(failures ? `${failures} failures` : "all go-to-base checks pass");
if (failures) process.exitCode = 1;
