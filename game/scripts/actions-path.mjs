// The action bar against the server (plan 44, exit test): in each situation, every action the bar
// offers is one the server accepts, and every greyed action's reason is the string the server
// refuses with when it is sent anyway. The bar is client/actions.js; the server's answer is the
// sim's act(), the dispatch the server runs on each message, applied to a copy of the world.
// Usage: node scripts/actions-path.mjs [seed]
import { flyer } from "./flyer.mjs";
import { knowAll } from "../client/sim/index.js";
import { createWorld, spawnShip, setLanded, found, dock, act, planetAt, layoutOf, homePlanet, HOLD_RADII, CELL_UNITS, STRUCTURE_CELLS, galaxyOf, neighboursOf } from "../client/sim/index.js";
import { barActions, primaryAction, ACTION_IDS } from "../client/actions.js";

const seed = process.argv[2] ?? "actions";
let failures = 0;
const clone = (o) => structuredClone(o);

function world() {
  const state = createWorld(seed, Date.now());
  state.sector = state.sectors[state.galaxy.home];
  const ship = flyer(state, spawnShip(state, "ALPHA"));
  return { state, ship, p: state.sector.planets[0] };
}
// A new world's rover on the home planet (plan 22): it drives and cannot fly.
function roverWorld() {
  const state = createWorld(seed, Date.now());
  state.sector = state.sectors[state.galaxy.home];
  const ship = spawnShip(state, "ALPHA");
  return { state, ship, p: homePlanet(state) };
}
// A world whose home sector has a moon, with its planet (plan 18).
function moonWorld() {
  const w = world(), moon = w.state.sector.moons[0];
  return { ...w, moon, host: w.state.sector.planets.find((q) => q.id === moon.parent) };
}
function holdAt(state, ship, p) {
  const { pos, vel } = planetAt(p, state.t);
  ship.landed = null; ship.surface = null; ship.holding = p.id; ship.x = pos.x + p.radius * HOLD_RADII; ship.y = pos.y; ship.vx = vel.x; ship.vy = vel.y; p.explored = true;
}
const pad = (id) => ({ id, x: 0, y: 0, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "ALPHA" });
const noThrusters = (ship) => { ship.pieces = ship.pieces.filter((q) => q.block !== "thruster"); };

// The situations of the exit test: [name, build -> { state, ship, view }].
const situations = [
  ["in space", () => { const w = world(); w.ship.x = w.state.sector.rim.x * 0.6; w.ship.y = 0; return { ...w, view: { level: "system" } }; }],
  ["a new rover on the home planet", () => { const w = roverWorld(); return { ...w, view: { level: "surface", focusId: w.p.id } }; }],
  ["a new rover, another planet selected", () => { const w = roverWorld(); return { ...w, view: { level: "surface", focusId: w.p.id, selection: { kind: "planet", id: w.state.sector.planets.find((q) => q.id !== w.p.id).id } } }; }],
  ["a new rover with ore, a field selected", () => { const w = roverWorld(); w.ship.items = { Clay: 3 }; return { ...w, view: { level: "surface", focusId: w.p.id, selection: { kind: "field", id: w.p.id, field: 1 } } }; }],
  ["a rover beside its own surface base, with cargo", () => { const w = roverWorld(); found(w.state, w.ship); w.ship.items = { Clay: 3 }; return { ...w, view: { level: "surface", focusId: w.p.id } }; }],
  ["a rover far from its own surface base, with cargo", () => { const w = roverWorld(); found(w.state, w.ship); w.ship.x += 40 * CELL_UNITS; w.ship.items = { Clay: 3 }; return { ...w, view: { level: "surface", focusId: w.p.id } }; }],
  ["on a pad in orbit, with cargo", () => { const w = world(); holdAt(w.state, w.ship, w.p); found(w.state, w.ship); w.state.structures.at(-1).pieces.push(pad("p1")); dock(w.state, w.ship); w.ship.items = { Regolith: 3, Carbon: 6 }; return { ...w, view: { level: "structure", focusId: w.state.structures.at(-1).id } }; }],
  ["holding with cargo, own orbit base with a free pad", () => { const w = world(); const q = w.state.sector.planets[1]; holdAt(w.state, w.ship, w.p); found(w.state, w.ship); w.state.structures.at(-1).pieces.push(pad("p1")); holdAt(w.state, w.ship, q); w.ship.items = { Regolith: 3, Carbon: 6 }; return { ...w, view: { level: "planet", focusId: q.id } }; }],
  ["holding, no base", () => { const w = world(); holdAt(w.state, w.ship, w.p); return { ...w, view: { level: "planet", focusId: w.p.id } }; }],
  ["holding, own base, short of ore", () => { const w = world(); holdAt(w.state, w.ship, w.p); found(w.state, w.ship); w.ship.items = { Regolith: 2 }; return { ...w, view: { level: "planet", focusId: w.p.id } }; }],
  ["holding, own base with a pad and ore", () => { const w = world(); holdAt(w.state, w.ship, w.p); found(w.state, w.ship); w.state.structures.at(-1).pieces.push(pad("p1")); w.ship.items = { Regolith: 10 }; return { ...w, view: { level: "planet", focusId: w.p.id } }; }],
  ["on a pad in orbit", () => { const w = world(); holdAt(w.state, w.ship, w.p); found(w.state, w.ship); w.state.structures.at(-1).pieces.push(pad("p1")); dock(w.state, w.ship); return { ...w, view: { level: "structure", focusId: w.state.structures.at(-1).id } }; }],
  ["on a surface away from a base", () => { const w = world(); holdAt(w.state, w.ship, w.p); setLanded(w.state, w.ship, true); return { ...w, view: { level: "surface", focusId: w.p.id } }; }],
  ["on a surface inside its base's area, a free pad", () => { const w = roverWorld(); found(w.state, w.ship); w.state.structures.at(-1).pieces.push({ ...pad("p1"), x: 14, y: 10 }); return { ...w, view: { level: "surface", focusId: w.p.id } }; }],
  ["parked at its surface base", () => { const w = roverWorld(); found(w.state, w.ship); w.state.structures.at(-1).pieces.push({ ...pad("p1"), x: 14, y: 10 }); dock(w.state, w.ship); return { ...w, view: { level: "structure", focusId: w.state.structures.at(-1).id } }; }],
  ["on a surface just outside its base's area, with cargo", () => { const w = roverWorld(); found(w.state, w.ship); const b = w.state.structures.at(-1); w.ship.x = (b.x + 14) * CELL_UNITS; w.ship.y = (b.y + 14 + 6.3) * CELL_UNITS; w.ship.items = { Clay: 3 }; return { ...w, view: { level: "surface", focusId: w.p.id } }; }],
  ["on a surface at its own base", () => { const w = world(); holdAt(w.state, w.ship, w.p); setLanded(w.state, w.ship, true); found(w.state, w.ship); w.ship.items = { Regolith: 8 }; return { ...w, view: { level: "structure", focusId: w.state.structures.at(-1).id } }; }],
  ["on a surface, a field selected", () => { const w = world(); holdAt(w.state, w.ship, w.p); setLanded(w.state, w.ship, true); return { ...w, view: { level: "surface", focusId: w.p.id, selection: { kind: "field", id: w.p.id, field: 0 } } }; }],
  ["at the ship level, a planet selected", () => { const w = world(); return { ...w, view: { level: "ship", focusId: w.ship.id, selection: { kind: "planet", id: w.p.id } } }; }],
  ["flying, home selected, holding elsewhere", () => { const w = world(); holdAt(w.state, w.ship, w.state.sector.planets.find((q) => q.id !== homePlanet(w.state).id)); return { ...w, view: { pilotOn: true, selection: { kind: "home", id: homePlanet(w.state).id } } }; }],
  ["holding, own base with the extractor's cost, Furnace welded", () => { const w = world(); holdAt(w.state, w.ship, w.p); found(w.state, w.ship); knowAll(w.state); w.ship.items = { "Aluminum ingot": 4, Ceramic: 2 }; return { ...w, view: { level: "planet", focusId: w.p.id } }; }],
  ["holding with no Thruster, a planet selected", () => { const w = world(); holdAt(w.state, w.ship, w.p); noThrusters(w.ship); return { ...w, view: { level: "planet", focusId: w.p.id, selection: { kind: "planet", id: w.state.sector.planets[1].id } } }; }],
  ["on a surface with no Thruster", () => { const w = world(); holdAt(w.state, w.ship, w.p); setLanded(w.state, w.ship, true); noThrusters(w.ship); w.ship.items = { Regolith: 3 }; return { ...w, view: { level: "surface", focusId: w.p.id } }; }],
  ["holding, a moon of this planet selected", () => { const w = moonWorld(); holdAt(w.state, w.ship, w.host); return { ...w, view: { level: "planet", focusId: w.host.id, selection: { kind: "planet", id: w.moon.id } } }; }],
  ["holding elsewhere, a moon selected", () => { const w = moonWorld(); holdAt(w.state, w.ship, w.state.sector.planets.find((q) => q.id !== w.host.id)); return { ...w, view: { level: "planet", focusId: w.ship.holding, selection: { kind: "planet", id: w.moon.id } } }; }],
  ["holding, own orbital base with a pad selected", () => { const w = moonWorld(); holdAt(w.state, w.ship, w.host); found(w.state, w.ship); w.state.structures.at(-1).pieces.push(pad("p1")); return { ...w, view: { level: "planet", focusId: w.host.id, selection: { kind: "structure", id: w.state.structures.at(-1).id } } }; }],
  ["on a moon's surface", () => { const w = moonWorld(); holdAt(w.state, w.ship, w.host); act(w.state, w.ship, { type: "land", on: true, target: w.moon.id }); return { ...w, view: { level: "surface", focusId: w.moon.id } }; }],
  ["in a lane", () => { const w = world(); const to = neighboursOf(galaxyOf(w.state.seed, w.state.galaxy.count), w.ship.sectorIndex)[0]; w.ship.landed = null; w.ship.warp = { from: w.ship.sectorIndex, to, t0: 0, t1: 999 }; return { ...w, view: { level: "galaxy", selection: { kind: "sector", id: to } } }; }],
  ["at the galaxy, a neighbour selected", () => { const w = world(); const to = neighboursOf(galaxyOf(w.state.seed, w.state.galaxy.count), w.ship.sectorIndex)[0]; return { ...w, view: { level: "galaxy", selection: { kind: "sector", id: to } } }; }],
];

for (const [name, build] of situations) {
  const { state, ship, view } = build();
  const bar = barActions(state, ship, view);
  const order = bar.map((a) => a.id).join(",") === ACTION_IDS.join(",");
  const rows = [];
  for (const a of bar) {
    if (!a.msg) { rows.push(`${a.id}:${a.reason ? "grey" : "on"}(client)`); continue; }
    const copy = clone(state), me = copy.ships.find((s) => s.id === ship.id);
    const answer = act(copy, me, clone(a.msg));
    const agree = (a.reason ?? null) === (answer ?? null);
    if (!agree) { failures++; console.log(`FAIL ${name}: ${a.id} bar=${a.reason ?? "available"} server=${answer ?? "accepted"}`); }
    rows.push(`${a.id}:${a.reason ? "grey" : "on"}`);
  }
  // Greyed actions with no message (Go with nothing selected) must still give a reason.
  const silent = bar.filter((a) => !a.msg && !a.reason && (a.id === "go" || a.id === "scoop"));
  if (!order || silent.length) { failures++; console.log(`FAIL ${name}: order ${order}, silent ${silent.map((a) => a.id)}`); }
  const primary = primaryAction(state, ship, view);
  if (primary && primary.msg && !primary.reason) { const copy = clone(state); const answer = act(copy, copy.ships.find((s) => s.id === ship.id), clone(primary.msg)); if (answer) { failures++; console.log(`FAIL ${name}: large button ${primary.label} refused: ${answer}`); } }
  console.log(`ok   ${name}: ${rows.join(" ")}${primary ? ` | large: ${primary.label}` : ""}`);
}
// Arrival holds; Dock sets down; Undock returns to holding.
{
  const { state, ship, p } = world();
  holdAt(state, ship, p); found(state, ship); state.structures.at(-1).pieces.push(pad("p1"));
  const held = ship.pad === null && ship.holding === p.id;
  const docked = act(state, ship, { type: "dock" }) === null && ship.pad && ship.holding === p.id;
  const undocked = act(state, ship, { type: "undock" }) === null && ship.pad === null && ship.holding === p.id;
  if (!(held && docked && undocked)) { failures++; console.log(`FAIL dock cycle: held ${held} docked ${docked} undocked ${undocked}`); } else console.log("ok   holding with a free pad stays holding; Dock sets down; Undock holds again");
}
// Park on a surface, Dock in space (plan 60): the label, the icon and the refusals.
{
  const label = (state, ship) => barActions(state, ship, { level: "surface" }).find((a) => a.id === "dock");
  const surf = roverWorld(); found(surf.state, surf.ship); const b = surf.state.structures.at(-1);
  const bare = label(surf.state, surf.ship);
  b.pieces.push({ ...pad("p1"), x: 14, y: 10 });
  const park = label(surf.state, surf.ship), large = primaryAction(surf.state, surf.ship, { level: "surface" });
  dock(surf.state, surf.ship);
  const off = label(surf.state, surf.ship);
  const space = world(); holdAt(space.state, space.ship, space.p); found(space.state, space.ship); space.state.structures.at(-1).pieces.push(pad("p1"));
  const dk = label(space.state, space.ship); dock(space.state, space.ship); const un = label(space.state, space.ship);
  const checks = [
    ["on a surface with no pad, Park is refused with PARK", bare.label === "Park" && bare.reason === "NO BASE WITH A FREE PAD TO PARK ON"],
    ["on a surface inside the area with a free pad, Park (local_parking) is offered and is the large act", park.label === "Park" && park.icon === "local_parking" && !park.reason && large?.label === "PARK"],
    ["parked, the act reads Drive off", off.label === "Drive off" && !off.reason],
    ["in space the act reads Dock, then Undock", dk.label === "Dock" && dk.icon === "flight_land" && un.label === "Undock"],
  ];
  for (const [what, ok] of checks) { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}`); }
}
// Setting down keeps the cargo (#202): Unload all is offered docked, and is the large act until the cargo is in.
{
  const { state, ship, p } = world(); holdAt(state, ship, p); found(state, ship); const b = state.structures.at(-1); b.pieces.push(pad("p1"));
  ship.items = { ...ship.items, Regolith: 3 }; const pool = JSON.stringify(b.items);
  dock(state, ship);
  const kept = ship.items.Regolith === 3 && JSON.stringify(b.items) === pool;
  const u = barActions(state, ship, {}).find((a) => a.id === "unload"), large = primaryAction(state, ship, {});
  const sent = act(state, ship, clone(u.msg)) === null && !ship.items.Regolith && b.items.Regolith === 3;
  const after = barActions(state, ship, {}).find((a) => a.id === "unload");
  const checks = [
    ["docking keeps the cargo aboard and the pool unchanged", kept],
    ["docked with cargo, Unload all is offered and is the large act", !u.reason && u.icon === "move_to_inbox" && large?.id === "unload" && large.label === "UNLOAD ALL"],
    ["Unload all moves the cargo into the pool, then greys with CARGO EMPTY", sent && after.reason === "CARGO EMPTY" && primaryAction(state, ship, {})?.id !== "unload"],
  ];
  for (const [what, ok] of checks) { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}`); }
}
// Founding is the build window's (plan 59): no bar action sends found.
if (ACTION_IDS.includes("found")) { failures++; console.log("FAIL found is still on the bar"); } else console.log("ok   Place base is not on the bar");
console.log(failures ? `${failures} disagreement(s)` : "the bar and the server agree in every situation");
process.exitCode = failures ? 1 : 0;
