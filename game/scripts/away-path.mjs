// Time away (plan 64, Proposed 5), headless: a base on Generators with a ship docked and nobody of
// its crew online keeps its Coal and Carbon over a day, and the ship its fuel reserve; a machine
// mid-batch finishes and the base then stops drawing; with a crew member online the Core draws as
// before; a Generator never takes a docked ship's fuel below the reserve trade and unload keep. And
// an away scoop takes its trip at the ship's own top speed (its mass on its Wheels) and collects at
// the live rate, Drills counted. Usage: node scripts/away-path.mjs (after npm run build:sim)
import { allow } from "./lib/waits.mjs";
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, spawnShip, step, act, fastForward, knowAll, planetAt, homePlanet, layoutOf, fieldsLeft, faceOf, surfaceMotion, cargoRoom, fuelReserve, blockOf, DT, PIECE_COLORS, FUEL_RESERVE, CELL_UNITS, CAP_FLATS, SURFACE_TICK, HAND_SCOOP_PERIOD } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
let seq = 0;
const piece = (block, x, y = 0, extra = {}) => ({ id: `p${seq++}`, x: x % 12, y: y + Math.floor(x / 12), z: 0, kind: block === "pad" ? "flat" : "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });
const DAY = 86400;

// A base in a planet's space on Generators, a ship of its crew docked at it with its fuel reserves.
function world(core, generators, extra = [], items = { Coal: 30, Carbon: 20 }, kit = false) {
  const state = createWorld("away", 0), sec = state.sectors[state.galaxy.home], p = sec.planets[0];
  const ship = spawnFlyer(state, "ALPHA"), { pos, vel } = planetAt(p, state.t);
  Object.assign(ship, { holding: p.id, x: pos.x + p.radius * 2, y: pos.y, vx: vel.x, vy: vel.y });
  knowAll(state);
  const blocks = [core, ...Array(generators).fill("generator"), "storage", "storage", ...extra];
  const base = { id: "tb", name: "TEST BASE", planet: p.id, plane: "space", x: 0, y: 0, by: "ALPHA", pieces: [...blocks.map((b, i) => piece(b, i)), piece("pad", 0, 3), piece("pad", 2, 3)], items: { ...items }, foundedAt: 0, lastPad: {}, access: { crew: ship.crew.crewId, members: {}, open: true } };
  state.structures.push(base);
  // A hull that burns both fuels, so it keeps a reserve of each: an Antigravity field beside the Launch thrusters.
  ship.pieces.push({ id: "fe", x: 0, y: 0, z: 2, kind: "slope", dir: "E", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "", block: "thruster" });
  ship.items = { Carbon: FUEL_RESERVE, Propellant: FUEL_RESERVE };
  // The Crucible is paused: a docked ship's Crucible refines the pool's Coal into Carbon at 3 to 1 on its own
  // (plan 64, Decision 2, not changed here), which is a machine's doing, not the Generators'.
  ship.pieces.find((q) => q.block === "cockpit").paused = !kit;
  const docked = act(state, ship, { type: "dock" });
  if (docked || ship.pad?.structure !== base.id) throw new Error(`the ship did not dock at the test base: ${docked ?? ship.pad?.structure}`);
  return { state, base, ship };
}

// 1. A day away at each tier: nothing burnt.
for (const [core, gens, label] of [["computer2", 1, "Mk.2 with 1 Generator"], ["computer3", 2, "Mk.3 with 2 Generators"], ["computer5", 3, "Mk.5 with 3 Generators"]]) {
  const { state, base, ship } = world(core, gens);
  run(state, 2); // the Core is lit and drawing while its crew is here
  const lit = base.power.demand;
  const before = { ...base.items };
  ship.online = false;
  const lines = fastForward(state, DAY);
  check(`${label}, a ship docked, nobody online for a day: the pool keeps its Coal and Carbon`, base.items.Coal === before.Coal && base.items.Carbon === before.Carbon && lit === blockOf(core).draws, `Coal ${before.Coal} to ${base.items.Coal ?? 0}, Carbon ${before.Carbon} to ${base.items.Carbon ?? 0}; drew ${lit} U/s while crewed`);
  check("  the ship keeps its reserve of each fuel", ship.items.Carbon === FUEL_RESERVE && ship.items.Propellant === FUEL_RESERVE, JSON.stringify(ship.items));
  check("  nothing went dark, and the base reads no demand", !lines.some((l) => /DARK/.test(l)) && base.power.demand === 0 && !base.pieces.some((q) => q.dark), lines.join(" | "));
  ship.online = true; run(state, 1);
  check("  back online, the Core draws again", base.power.demand === blockOf(core).draws && base.power.supply === base.power.demand, `${base.power.supply}/${base.power.demand}`);
}

// 2. A machine mid-batch finishes, then the base stops drawing.
{
  // Carbon is the only fuel here: a Furnace refines Coal in its pool into Carbon like any raw (plan 46), which is not a burn.
  const { state, base, ship } = world("computer2", 1, ["furnace"], { Carbon: 20, "Aluminum ore": 40 });
  allow(base, "Aluminum ore");
  run(state, 3);
  const furnace = base.pieces.find((q) => q.block === "furnace");
  check("a Furnace is mid-batch as the crew leaves", !!furnace.batch && furnace.batch.left > 0);
  ship.online = false;
  const carbon = base.items.Carbon;
  fastForward(state, DAY);
  // 20 batches of 10 s at 3 U/s (the Core's 2 and the Furnace's 1) is 600 U: 1.25 Carbon at 480 U a Carbon, and a step's slack.
  const burnt = carbon - (base.items.Carbon ?? 0);
  check("away, the Furnace finishes its ore: 40 Aluminum ore become 20 ingot", !base.items["Aluminum ore"] && base.items["Aluminum ingot"] === 20 && !furnace.batch, JSON.stringify(base.items));
  check(`and the base then stops drawing: ${burnt} Carbon burnt in the day, not the 360 a standing Core took`, burnt >= 1 && burnt <= 3 && base.power.demand === 0, `Carbon ${carbon} to ${base.items.Carbon}`);
}

// 3. With one of its crew online, here or elsewhere, the Core draws as before; another crew's ship does not count.
{
  const { state, base, ship } = world("computer2", 1);
  const coal = base.items.Coal;
  run(state, 600);
  check("with its crew online the Core draws as before: 600 s at 2 U/s burns Coal", coal - base.items.Coal >= 5 && base.power.demand === 2, `Coal ${coal} to ${base.items.Coal}`);
  const mate = spawnShip(state, "BRAVO"), stranger = spawnShip(state, "ZULU");
  stranger.crew = { ...stranger.crew, crewId: "other-crew" };
  ship.online = false; stranger.online = true; mate.online = true;
  run(state, 1);
  check("a crewmate online elsewhere keeps the Core drawing", mate.crew.crewId === ship.crew.crewId && base.power.demand === 2);
  mate.online = false; run(state, 1);
  check("another crew's ship online does not", base.power.demand === 0);
}

// 4. A Generator leaves a docked ship its reserve (live, with the crew online).
{
  const { state, base, ship } = world("computer2", 1, [], {});
  ship.items = { Carbon: FUEL_RESERVE + 4, Propellant: FUEL_RESERVE };
  run(state, 1200);
  check(`with the pool dry, the Generator burns the docked ship's Carbon down to its reserve of ${fuelReserve(ship, "Carbon")} and no further`, ship.items.Carbon === FUEL_RESERVE && ship.items.Propellant === FUEL_RESERVE, JSON.stringify(ship.items));
  check("the Core then goes dark for want of fuel", base.pieces.find((q) => q.block === "computer2").dark === true);
  base.items.Coal = 2; run(state, 1);
  check("and lights again on Coal in the pool", !base.pieces.find((q) => q.block === "computer2").dark);
}

// The Crucible, measured and not asserted (Decision 2): what a docked ship's running Crucible does to the same pool in a day away.
{
  const { state, base, ship } = world("computer2", 1, [], { Coal: 30, Carbon: 20 }, true);
  ship.online = false; fastForward(state, DAY);
  console.log(`note a docked ship's Crucible left running: pool Coal 30 to ${base.items.Coal ?? 0}, pool Carbon 20 to ${base.items.Carbon ?? 0}, ship Carbon ${FUEL_RESERVE} to ${ship.items.Carbon ?? 0} (Coal refined 3 to 1, none burnt)`);
}

// 5. The away scoop: the trip at the ship's own speed, a unit a trip at the live rate, Drills counted.
{
  const ELAPSED = 130;
  function scoop(refit) {
    const state = createWorld("away-scoop", 0), ship = spawnShip(state, "ALPHA"), p = homePlanet(state), face = faceOf(ship, p);
    const layout = layoutOf(state, p, face), left = fieldsLeft(state, p, face);
    // The farthest field, so the trip is long enough for the speed to show; ore enough that the field never caps the take.
    const dist = (f) => Math.hypot((f.x + 0.5) * CELL_UNITS - ship.x, (f.y + 0.5) * CELL_UNITS - ship.y);
    const i = layout.fields.map((f, k) => [dist(f), k]).sort((a, b) => b[0] - a[0])[0][1];
    left[i] = 500;
    for (let k = 0; k < 4; k++) ship.pieces.push({ id: `cg${k}`, x: k % 6, y: 4 + Math.floor(k / 6), z: 1, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "", block: "cargo" });
    ship.items = {};
    refit?.(ship);
    const d = dist(layout.fields[i]), speed = surfaceMotion(ship).speed, room = cargoRoom(ship);
    const why = act(state, ship, { type: "order", kind: "scoop", target: p.id, field: i });
    ship.online = false;
    fastForward(state, ELAPSED);
    return { why, d, speed, room, took: Object.values(ship.items).reduce((a, n) => a + n, 0) };
  }
  const expected = (r, bonus = 1) => Math.min(r.room, Math.max(0, Math.floor(((ELAPSED - ((r.d / ((CAP_FLATS * r.speed) / SURFACE_TICK)) * 1.3 + 5)) * bonus) / HAND_SCOOP_PERIOD)));
  const light = scoop(), heavy = scoop((s) => { for (let k = 0; k < 12; k++) s.pieces.push({ id: `ha${k}`, x: k % 6, y: 8 + Math.floor(k / 6), z: 1, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "", block: "heavy" }); });
  const drilled = scoop((s) => { for (let k = 0; k < 4; k++) s.pieces.push({ id: `cx${k}`, x: k, y: 9, z: 1, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "", block: "cargo" }); for (let k = 0; k < 1; k++) s.pieces.push({ id: `dr${k}`, x: k, y: 10, z: 1, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "", block: "drill" }); });
  check("the orders are taken", !light.why && !heavy.why && !drilled.why, [light.why, heavy.why, drilled.why].join());
  check(`a rover its Wheels carry scoops ${light.took} in ${ELAPSED} s away, the trip at full speed`, light.speed === 1 && light.took === expected(light) && light.took > 0 && light.took < light.room, `expected ${expected(light)}`);
  check(`the same rover under twelve Heavy armor drives at ${heavy.speed.toFixed(2)} of that and scoops fewer: ${heavy.took}`, heavy.speed < 1 && heavy.took === expected(heavy) && heavy.took < light.took, `expected ${expected(heavy)}`);
  check(`with a Drill it collects half again as fast once there: ${drilled.took}`, drilled.took === expected(drilled, 1.5) && drilled.took > light.took && drilled.took < drilled.room, `expected ${expected(drilled, 1.5)}, speed ${drilled.speed.toFixed(2)}, room ${drilled.room}`);
}

console.log(failures ? `\n${failures} FAILED` : "\nok   a base and a scoop left alone behave as they do live");
process.exit(failures ? 1 : 0);
