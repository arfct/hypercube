// Plan 17's exit tests that the sim can run headless, for drones and standing haul orders as built:
// building a drone at a base's Computer, the Core tier gate (Mk.1: one drone, one-trip orders; Mk.2:
// standing orders), trips on the day clock, the away log's lines, the stalls (THRESHOLD MET, NO ROOM,
// NO SOURCE), an Extractor's loose ore as a source, and an old world's migration.
// Usage: node scripts/drones-path.mjs
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, spawnShip, step, act, upgradeState, fastForward, structureCapacity, totalOf, planetAt, DT, PIECE_COLORS, DRONE_CAP, DRONE_DOCK_SECONDS, dronePos, droneStatus, placePoint, coreTier } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
const runUntil = (state, ok, limit) => { let t = 0; while (!ok() && t < limit) { step(state, DT); t += DT; } return t; };
const piece = (id, block, x, extra = {}) => ({ id, x, y: 0, z: 0, kind: block === "extractor" || block === "solar" ? "flat" : "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, ...extra });

// A base in the space of the home sector's first planet, with a Computer, and a ship holding there.
function world(items = {}, extra = []) {
  const state = createWorld("drones", Date.now()), home = state.sectors[state.galaxy.home], p = home.planets[0];
  const base = { id: "tb", name: "TEST BASE", planet: p.id, plane: "space", x: 3000, y: 0, by: "TEST", pieces: [piece("tb-c", "computer", 6), ...extra], items: { ...items }, foundedAt: 0, lastPad: {} };
  state.structures.push(base);
  // The other end (plan 22: there is no hub): STORE, a crew's base at another planet with room for 470.
  const q = home.planets.at(-2);
  state.structures.push({ id: "hb", name: "STORE", planet: q.id, plane: "space", x: 3000, y: 0, by: "TEST", pieces: [piece("hb-c", "computer", 6), ...Array.from({ length: 9 }, (_, i) => ({ ...piece(`hb-s${i}`, "storage", i), y: 5 }))], items: {}, foundedAt: 0, lastPad: {} });
  const ship = spawnFlyer(state, "HAULER");
  ship.landed = null; ship.pad = null; ship.holding = p.id;
  return { state, base, ship, planet: p };
}
const hubStructure = (state) => state.structures.find((s) => s.id === "hb");
const found = (state, ship) => act(state, ship, { type: "drone", op: "found", structure: "tb" });
const order = (state, ship, drone, o) => act(state, ship, { type: "standing", drone, order: o });
const logHas = (state, re) => state.log.some((l) => re.test(l));

// Building: the cost from the pool, the Computer required, one drone at Mk.1.
{
  const { state, ship, base } = world();
  check("a drone with nothing in the pool is refused with the shortfall", /^NEED /.test(found(state, ship) ?? ""), found(state, ship));
  base.items = { "Aluminum ingot": 3, Ceramic: 1, Glass: 1 };
  check("a drone is built from the base's pool", found(state, ship) === null && state.drones.length === 1 && totalOf(base.items) === 0, JSON.stringify(state.drones[0]));
  check("the build is logged", logHas(state, /^DRONE KITE BUILT AT TEST BASE$/));
  base.items = { "Aluminum ingot": 3, Ceramic: 1, Glass: 1 };
  check("a second drone at a Core Mk.1 is refused", found(state, ship) === "NEEDS A CORE MK.3", String(found(state, ship)));
  check("a Computer Mk.1 reads tier 1", coreTier(base) === 1);
  const far = spawnFlyer(state, "FAR"); far.landed = null; far.pad = null; far.holding = null; far.x += 90000;
  check("ordering from away from the base is refused", order(state, far, state.drones[0].id, { from: "tb", to: "hb", threshold: 5 }) === "NOT NEAR THAT STRUCTURE");
}

// A one-trip order at Mk.1: refused standing, accepted once, runs one trip in minutes, re-armed by Run.
{
  const { state, ship, base } = world({ "Aluminum ingot": 43, Ceramic: 1, Glass: 1 });
  found(state, ship);
  const d = state.drones[0], hub = hubStructure(state), before = hub.items["Aluminum ingot"] || 0;
  check("a standing order at a Core Mk.1 is refused", order(state, ship, d.id, { from: "tb", to: "hb", item: "Aluminum ingot", threshold: 10, standing: true }) === "NEEDS A CORE MK.2");
  check("a threshold over the drone's capacity is refused", order(state, ship, d.id, { from: "tb", to: "hb", item: "Aluminum ingot", threshold: DRONE_CAP + 1 }) === `THRESHOLD 1 TO ${DRONE_CAP}`);
  check("a source in no list is refused", order(state, ship, d.id, { from: "nowhere", to: "hb", threshold: 5 }) === "NO SOURCE");
  check("the same place twice is refused", order(state, ship, d.id, { from: "tb", to: "tb", threshold: 5 }) === "NO DESTINATION" || order(state, ship, d.id, { from: "tb", to: "tb", threshold: 5 }) === "SAME PLACE");
  check("a one-trip order is accepted", order(state, ship, d.id, { from: "tb", to: "hb", item: "Aluminum ingot", threshold: 10 }) === null && d.order && !d.order.standing);
  run(state, 0.1);
  check("the threshold met is logged and the drone loads its capacity", d.phase === "loading" && d.items["Aluminum ingot"] === DRONE_CAP && logHas(state, /THRESHOLD MET, 40 ALUMINUM INGOT AT TEST BASE/), `${d.phase} ${JSON.stringify(d.items)}`);
  const a = placePoint(state, "tb"), b = placePoint(state, "hb"), leg = Math.hypot(b.x - a.x, b.y - a.y) / 400;
  check("a leg between bases at two planets takes minutes", leg > 60 && leg < 900, `${leg.toFixed(0)} s`);
  run(state, DRONE_DOCK_SECONDS + 1);
  const p0 = dronePos(state, d).pos; run(state, 5); const p1 = dronePos(state, d).pos;
  check("flying, the drone moves along its route", d.phase === "flying" && Math.hypot(p1.x - p0.x, p1.y - p0.y) > 1000, `${d.phase} ${droneStatus(state, d)}`);
  const took = runUntil(state, () => d.phase === "idle", 3600);
  check("the trip unloads at the other base", (hub.items["Aluminum ingot"] || 0) === before + DRONE_CAP && d.trips === 1, `${took.toFixed(0)} s`);
  check("the trip is logged", logHas(state, /^DRONE KITE: 10 ALUMINUM INGOT TEST BASE -> STORE$/));
  check("a one-trip order disarms after its trip", d.order && d.order.armed === false && droneStatus(state, d) === "TRIP DONE");
  run(state, 30);
  check("a disarmed order runs no second trip", d.trips === 1 && base.items["Aluminum ingot"] === 30);
  check("Run re-arms it", act(state, ship, { type: "standing", drone: d.id, run: true }) === null && d.order.armed && d.phase === "outbound");
  check("Run on an armed order is refused", act(state, ship, { type: "standing", drone: d.id, run: true }) === "ALREADY RUNNING");
  check("Cancel ends it", act(state, ship, { type: "standing", drone: d.id, cancel: true }) === null && d.order === null);
  check("a second Cancel is refused", act(state, ship, { type: "standing", drone: d.id, cancel: true }) === "NO ORDER");
}

// Mk.2: a standing order, run while away; the away log names the trips; a full destination blocks with NO ROOM.
{
  const { state, ship, base } = world({ "Aluminum ingot": 78, Ceramic: 1, Glass: 1 }, [1, 2, 3, 4].map((i) => piece(`tb-s${i}`, "solar", i)));
  base.pieces[0].block = "computer2"; // a Computer Mk.2, powered (no Power draw is ticked on a bare base here)
  found(state, ship);
  const d = state.drones[0], hub = hubStructure(state), before = hub.items["Aluminum ingot"] || 0;
  check("a standing order at a Core Mk.2 is accepted", order(state, ship, d.id, { from: "tb", to: "hb", item: "Aluminum ingot", threshold: 10, standing: true }) === null && d.order.standing);
  const lines = fastForward(state, 6 * 3600);
  check("six hours away moves every whole load", (hub.items["Aluminum ingot"] || 0) === before + 70 && base.items["Aluminum ingot"] === 5 && d.trips === 7, `${hub.items["Aluminum ingot"]} at the hub, ${base.items["Aluminum ingot"]} left`);
  check("the away log has one line for the drone's trips", lines.filter((l) => /^DRONE KITE: 7 TRIPS, TEST BASE -> STORE, 70 ALUMINUM INGOT$/.test(l)).length === 1, lines.filter((l) => /DRONE/.test(l)).join(" | "));
  check("no per-trip lines while away", !lines.some((l) => /THRESHOLD MET/.test(l)));
  check("under the threshold the drone waits at the source", d.phase === "waiting" && droneStatus(state, d) === "WAIT 5/10", droneStatus(state, d));
  // Fill the destination to capacity: the next load stalls there.
  base.items["Aluminum ingot"] = 20;
  hub.items = { Regolith: structureCapacity(hub) };
  const later = fastForward(state, 3 * 3600);
  check("a full destination blocks the drone with NO ROOM", d.phase === "blocked" && d.reason === "NO ROOM AT STORE", `${d.phase} ${d.reason}`);
  check("the away log names the stall and since when", later.some((l) => /^DRONE KITE WAITING: NO ROOM AT STORE SINCE \d+H \d+M$/.test(l)), later.join(" | "));
  hub.items = {};
  run(state, 1);
  check("room at the destination clears the stall", d.phase !== "blocked", d.phase);
  runUntil(state, () => d.phase === "waiting", 3600);
  base.pieces[0].block = "computer"; base.items["Aluminum ingot"] = 20;
  run(state, 1);
  check("a standing order stalls when the base's Core drops below Mk.2", d.phase === "blocked" && d.reason === "NEEDS A CORE MK.2", `${d.phase} ${d.reason}`);
}

// NO ROOM live, logged once; NO SOURCE when the source goes.
{
  const { state, ship } = world({ "Aluminum ingot": 30, Ceramic: 1, Glass: 1 });
  found(state, ship);
  const d = state.drones[0], hub = hubStructure(state);
  hub.items = { Regolith: structureCapacity(hub) };
  order(state, ship, d.id, { from: "tb", to: "hb", item: "Aluminum ingot", threshold: 10 });
  run(state, 2);
  check("a full destination stalls the drone before it loads", d.phase === "blocked" && d.reason === "NO ROOM AT STORE" && !totalOf(d.items));
  check("the stall is logged once", state.log.filter((l) => l === "DRONE KITE: NO ROOM AT STORE").length === 1);
  hub.items = {};
  state.structures = state.structures.filter((s) => s.id !== "tb");
  run(state, 1);
  check("a source that is gone stalls it with NO SOURCE", d.phase === "blocked" && /^NO SOURCE/.test(d.reason ?? ""), String(d.reason));
}

// An Extractor's loose ore as the source: the drone collects the chunks it spills and hauls them.
{
  const { state, ship, planet } = world({ "Aluminum ingot": 3, Ceramic: 1, Glass: 1 }, [piece("tb-x", "extractor", 2, { acc: 0 })]);
  found(state, ship);
  const d = state.drones[0], hub = hubStructure(state), ore = `ore:${planet.id}`;
  hub.items = {};
  check("an Extractor's ore is accepted as a source", order(state, ship, d.id, { from: ore, to: "hb", threshold: 5 }) === null);
  const t = runUntil(state, () => d.phase === "loading", 1200);
  check("the drone loads once the Extractor has spilled the threshold", d.phase === "loading" && totalOf(d.items) >= 5, `${t.toFixed(0)} s, ${JSON.stringify(d.items)}`);
  runUntil(state, () => d.phase === "idle", 3600);
  check("and delivers it to the other base", totalOf(hub.items) >= 5 && d.trips === 1, JSON.stringify(hub.items));
  state.structures.find((s) => s.id === "tb").pieces = state.structures.find((s) => s.id === "tb").pieces.filter((q) => q.block !== "extractor");
  act(state, ship, { type: "standing", drone: d.id, run: true });
  run(state, 600);
  check("with the Extractor gone the drone stalls with NO SOURCE", d.phase === "blocked" && /^NO SOURCE/.test(d.reason ?? ""), `${d.phase} ${d.reason}`);
}

// An old world: no drone list, upgraded once, idempotent.
{
  const state = createWorld("old", 0);
  delete state.drones; state.v = 11;
  upgradeState(state);
  check("an old world gains an empty drone list at the current version", Array.isArray(state.drones) && state.drones.length === 0 && state.v === createWorld("v", 0).v);
  state.drones.push({ id: "dx" });
  upgradeState(state);
  check("upgrading again keeps the drones", state.drones.length === 1);
}

void planetAt;
console.log(failures ? `${failures} FAILED` : "all drone checks pass");
process.exit(failures ? 1 : 0);
