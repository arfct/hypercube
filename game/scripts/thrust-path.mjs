// Thrust and mass (plan 47): acceleration is usable thrust over mass against the starter's, clamped
// to half and one and a half times it; fuel thrusters burn Carbon, Ion thrusters draw Power; a ship
// with no usable thrust is refused with the reason; the autopilot brakes at the same acceleration,
// so its arrivals still work. Usage: node scripts/thrust-path.mjs [seed]
import { spawnFlyer, flyer } from "./flyer.mjs";
import { defaultHull, createWorld, spawnShip, giveOrder, step, act, upgradeState, planetAt, spaceRadius, shipAccel, shipMass, hullMass, thrustOf, canGo, canPilot, DT, MAIN_ENGINE_ACCEL, ACCEL_MIN, ACCEL_MAX } from "../client/sim/index.js";

const seed = process.argv[2] ?? "thrust";
let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };
const world = () => { const state = createWorld(seed, 0); state.sector = state.sectors[state.galaxy.home]; const ship = spawnFlyer(state, "THRUSTER"); ship.pieces = defaultHull(ship.id); return { state, ship }; }; // the plain starter, the reference for acceleration
// Pieces on the ship's grid: free cells on layer 0 to 2 past the hull, welded.
let seq = 0;
const add = (ship, block, n, kind = block === "heavy" || block === "armor" ? "cube" : "slope") => { for (let i = 0; i < n; i++) ship.pieces.push({ id: `x${seq++}`, x: 9 + (seq % 5), y: seq % 7, z: 0, kind, dir: "W", profile: "straight", color: "#B7B7FF", welded: true, by: "T", block }); };
const strip = (ship, block) => { ship.pieces = ship.pieces.filter((q) => q.block !== block); };
// Flies out into space off the rim point, at full thrust along the heading, for `seconds`.
function thrustFor(state, ship, seconds) {
  ship.landed = null; ship.holding = null; ship.launchedAt = -1e9;
  const rim = state.sector.rim; ship.x = rim.x + 4800; ship.y = rim.y; ship.vx = ship.vy = 0;
  for (let t = 0; t < seconds; t += DT) { act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 }); step(state, DT); }
}
function arrive(state, ship, label, limit = 400) {
  const p = state.sector.planets[0];
  const why = giveOrder(state, ship, { kind: "go", target: p.id });
  if (why) { check(label, false, why); return; }
  let t = 0;
  for (; t < limit && !(ship.order === null && ship.holding === p.id); t += DT) step(state, DT);
  const at = planetAt(p, state.t).pos, d = Math.hypot(ship.x - at.x, ship.y - at.y);
  check(label, ship.holding === p.id && d < spaceRadius(p), `${t.toFixed(1)} s, accel ${shipAccel(state, ship).toFixed(0)}, ${state.log.at(-1)}`);
}

// 1. Mass changes acceleration, within the clamp. Masses are plan 61's, in kg (the FIG. 03 hull 7,450 kg).
{
  const { state, ship } = world(), a0 = shipAccel(state, ship), m0 = shipMass(ship), hull = hullMass(ship.pieces);
  // Starter has 2 thrusters, so thrusterBonus = 1 + (2-1)*0.05 = 1.05; its fuel in the hold counts against it.
  check("the starter accelerates at the main engine's rate (with thruster bonus), less its cargo's share", hull === 7450 && Math.abs(a0 - MAIN_ENGINE_ACCEL * 1.05 * hull / m0) < 1e-6, `${a0.toFixed(1)}, mass ${m0} kg`);
  add(ship, "heavy", 4); const a1 = shipAccel(state, ship);
  check("Heavy armor lowers it by its mass (600 kg a cube)", a1 < a0 && Math.abs(a1 / a0 - m0 / (m0 + 2400)) < 1e-6, `${a1.toFixed(1)}`);
  add(ship, "heavy", 40); const a2 = shipAccel(state, ship);
  // Very heavy ship is clamped at half, with thruster bonus: MAIN_ENGINE_ACCEL * ACCEL_MIN * 1.05
  check("a very heavy ship is clamped at half (with thruster bonus)", Math.abs(a2 - MAIN_ENGINE_ACCEL * ACCEL_MIN * 1.05) < 1e-6, `${a2}`);
  const light = world(); add(light.ship, "thruster", 6); const a3 = shipAccel(light.state, light.ship);
  // 8 thrusters total (2 starter + 6 added), thrusterBonus = 1 + (8-1)*0.05 = 1.35, ratio clamped at ACCEL_MAX
  // accel = MAIN_ENGINE_ACCEL * ACCEL_MAX * 1.35 = 2025
  check("more Antigravity fields raise it, clamped at one and a half (with thruster bonus)", Math.abs(a3 - MAIN_ENGINE_ACCEL * ACCEL_MAX * 1.35) < 1e-6, `${a3}`);
  const mk2 = world(); strip(mk2.ship, "thruster"); add(mk2.ship, "thrusterMk3", 1); const a4 = shipAccel(mk2.state, mk2.ship);
  // One Launch thrusters Mk2 alone (thrust 2, 260 kg for the two Antigravity fields' 320): no count boost.
  check("one Launch thrusters Mk2 gives the starter's two Antigravity fields' thrust on a lighter hull", Math.abs(a4 - MAIN_ENGINE_ACCEL * hull / shipMass(mk2.ship)) < 1e-6, `${a4.toFixed(1)}`);
  const frames = world(); frames.ship.pieces.push({ ...frames.ship.pieces[0], id: "frame", x: 9, welded: false, block: "heavy" });
  check("a frame weighs nothing", shipAccel(frames.state, frames.ship) === a0);
}

// 2b. Each fuel thruster burns its own fuel: Antigravity fields Carbon, Launch thrusters Propellant.
{
  const { state, ship } = world(); add(ship, "launchThruster", 2);
  ship.items = { Carbon: 6, Propellant: 6 };
  thrustFor(state, ship, 10);
  check("a ship with both kinds burns Carbon and Propellant, each its own", ship.items.Carbon === 5 && ship.items.Propellant === 5 && ship.burn.Carbon > 0 && ship.burn.Propellant > 0, `${JSON.stringify(ship.items)} burn ${JSON.stringify(ship.burn)}`);
  const lt = world(); strip(lt.ship, "thruster"); add(lt.ship, "launchThruster", 2); lt.ship.items = { Carbon: 6 }; lt.ship.burn = {};
  check("Launch thrusters with only Carbon aboard read NO PROPELLANT", thrustOf(lt.state, lt.ship).thrust === 0 && thrustOf(lt.state, lt.ship).reason === "NO PROPELLANT", thrustOf(lt.state, lt.ship).reason);
  const mix = world(); add(mix.ship, "launchThruster", 2); mix.ship.items = { Carbon: 6 }; mix.ship.burn = {};
  check("with Carbon only, the Antigravity fields still fire and the Launch thrusters do not", thrustOf(mix.state, mix.ship).fuel === 2, `${thrustOf(mix.state, mix.ship).fuel}`);
}

// 2. Fuel thrust stops without fuel, with the reason.
{
  const { state, ship } = world();
  const carbon0 = ship.items.Carbon;
  thrustFor(state, ship, 10);
  check("the starter carries fuel and burns it under thrust", carbon0 === 6 && ship.items.Carbon === 5 && ship.burn.Carbon > 0, `Carbon ${carbon0} -> ${ship.items.Carbon}, burn ${JSON.stringify(ship.burn)}`);
  ship.items.Carbon = 0; ship.burn = { Carbon: 0.01 };
  thrustFor(state, ship, 2);
  const v = Math.hypot(ship.vx, ship.vy);
  check("out of fuel, the thrust stops and the reason names it: NO CARBON", thrustOf(state, ship).thrust === 0 && ship.thrust === 0 && thrustOf(state, ship).reason === "NO CARBON", `v ${v.toFixed(0)}`);
  check("Go and the stick are refused with NO CARBON", canGo(state, ship, { kind: "planet", id: state.sector.planets[0].id }) === "NO CARBON" && canPilot(state, ship) === "NO CARBON");
  const none = world(); strip(none.ship, "thruster");
  check("no thruster at all reads NO ANTIGRAVITY FIELD", canGo(none.state, none.ship, { kind: "planet", id: none.state.sector.planets[0].id }) === "NO ANTIGRAVITY FIELD");
}

// 3. Ion thrust stops without Power.
{
  const { state, ship } = world();
  strip(ship, "thruster"); add(ship, "ion", 2); delete ship.items.Carbon;
  check("Ion thrusters with only the Cockpit's store cannot fly: NO POWER", thrustOf(state, ship).reason === "NO POWER" && canPilot(state, ship) === "NO POWER");
  add(ship, "battery", 1, "cube"); ship.pieces.at(-1).charge = 20;
  const ready = thrustOf(state, ship);
  check("a charged Battery powers both", ready.ion === 1 && ready.fuel === 0 && Math.abs(shipAccel(state, ship) - MAIN_ENGINE_ACCEL * ACCEL_MIN * 1.05) < 1e-6, `ion ${ready.ion}`);
  thrustFor(state, ship, 2);
  const v2 = Math.hypot(ship.vx, ship.vy);
  check("thrusting on Power moves the ship and draws the Battery down", v2 > 0 && ship.pieces.at(-1).charge < 20, `v ${v2.toFixed(0)}, charge ${ship.pieces.at(-1).charge.toFixed(1)}`);
  thrustFor(state, ship, 12);
  const r = thrustOf(state, ship);
  check("with the Battery flat the Ion thrust stops: NO POWER", r.thrust === 0 && ship.thrust === 0 && r.reason === "NO POWER", `charge ${ship.pieces.at(-1).charge.toFixed(2)}`);
}

// 4. The autopilot still arrives, braking at the ship's own acceleration.
{
  const a = world(); a.ship.landed = null; arrive(a.state, a.ship, "the FIG. 03 hull flies from the rim to a planet and holds there");
  const h = world(); add(h.ship, "heavy", 40); h.ship.landed = null; arrive(h.state, h.ship, "a heavy ship (half acceleration) still arrives");
  const i = world(); strip(i.ship, "thruster"); add(i.ship, "ion", 2); add(i.ship, "solar", 4, "flat"); add(i.ship, "battery", 2, "cube"); for (const q of i.ship.pieces) if (q.block === "battery") q.charge = 50;
  i.ship.landed = null; arrive(i.state, i.ship, "an Ion ship on solar and batteries arrives");
  const dry = world(); dry.ship.landed = null; giveOrder(dry.state, dry.ship, { kind: "go", target: dry.state.sector.planets[0].id }); dry.ship.items.Carbon = 0; dry.ship.burn = {};
  for (let t = 0; t < 60 && dry.ship.order; t += DT) step(dry.state, DT);
  check("an order that runs dry ends with the reason in the log", dry.ship.order === null && dry.state.log.at(-1).includes("NO CARBON"), dry.state.log.at(-1));
}

// 5. Old worlds: ships get the starter fuel, so none is stranded.
{
  const { state, ship } = world();
  const old = structuredClone(state); old.v = 7; const s = old.ships[0]; delete s.items.Carbon; delete s.burn;
  upgradeState(old);
  check("a v7 ship loads with 6 Carbon and flies", old.ships[0].items.Carbon === 6 && Object.keys(old.ships[0].burn).length === 0 && thrustOf(old, old.ships[0]).reason === null, JSON.stringify(old.ships[0].items));
  void ship;
}

console.log(failures ? `${failures} failure(s)` : "thrust and mass hold");
process.exitCode = failures ? 1 : 0;
