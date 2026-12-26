// Inventory management (plan 32, the sheet) against the sim: the transfers between a ship and a
// base in reach, jettison as loose ore, unload all, load for a build, and the machine statuses,
// each sent through act() as the server would, with every refusal checked.
// Usage: node scripts/inventory-path.mjs [seed]
import { spawnFlyer, flyer } from "./flyer.mjs";
import { waitFor, allow } from "./lib/waits.mjs";
import { GOALS, newCrew, defaultCrew, createWorld, spawnShip, found, dock, act, step, planetAt, HOLD_RADII, DT, takeItem, basesInReach, machineStatus, structureCapacity, shipCap, totalOf, ORE_CHUNK_CAP, orePos, SCOOP_RADIUS } from "../client/sim/index.js";

const seed = process.argv[2] ?? "inventory";
let failures = 0;
const ok = (cond, what) => { if (!cond) { failures++; console.log(`FAIL ${what}`); } else console.log(`ok   ${what}`); };
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);

// A world with a crew's open orbit base (plan 22: there is no hub) at the second planet, KEEPER
// BASE with two pads and Storage for 520, and ALPHA, a ship that flies, set down on one of its pads.
function world() {
  const state = createWorld(seed, Date.now());
  state.sector = state.sectors[state.galaxy.home];
  const q = state.sector.planets[1], keeper = spawnFlyer(state, "KEEPER");
  holdAt(state, keeper, q); found(state, keeper);
  const hub = state.structures.at(-1), cell = (id, x, y, block, kind = "cube") => ({ id, x, y, z: 0, kind, dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "KEEPER", block });
  hub.pieces.push(cell("pad1", 0, 0, "pad", "flat"), cell("pad2", 0, 2, "pad", "flat"), ...Array.from({ length: 10 }, (_, i) => cell(`st${i}`, 2 + i, 11, "storage")));
  const ship = spawnFlyer(state, "ALPHA");
  holdAt(state, ship, q); dock(state, ship);
  return { state, ship, hub, p: state.sector.planets[0] };
}
function holdAt(state, ship, p) {
  const { pos, vel } = planetAt(p, state.t);
  ship.landed = null; ship.surface = null; ship.pad = null; ship.holding = p.id; ship.x = pos.x + p.radius * HOLD_RADII; ship.y = pos.y; ship.vx = vel.x; ship.vy = vel.y; p.explored = true;
}

// At a base: transfers both ways, capacity, the fuel reserve, bad input.
{
  const { state, ship, hub } = world();
  eq(basesInReach(state, ship).map((s) => s.id), [hub.id], "on a pad at a base, the base is in reach");
  ok(ship.items.Carbon > 0, "setting down keeps the cargo aboard");
  eq(act(state, ship, { type: "unloadall", structure: hub.id }), null, "unload all leaves only the fuel reserves");
  const cap = shipCap(ship), fuel = ship.items.Carbon || 0, propellant = ship.items.Propellant || 0;
  hub.items = { Regolith: 20, "Aluminum ingot": 5 };
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Aluminum ingot", n: 1, to: "ship" }), null, "move 1 ingot to the ship");
  eq([ship.items["Aluminum ingot"], hub.items["Aluminum ingot"]], [1, 4], "one moved");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Aluminum ingot", n: "all", to: "ship" }), null, "move all ingots to the ship");
  eq([ship.items["Aluminum ingot"], hub.items["Aluminum ingot"]], [5, undefined], "all moved, the kind gone from the pool");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Regolith", n: 10, to: "ship" }), null, "move 10 regolith, more than the room");
  eq(totalOf(ship.items), cap, `the cargo stops at its capacity ${cap}`);
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Regolith", n: 1, to: "ship" }), "CARGO FULL", "a full cargo refuses");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Carbon", n: "all", to: "base" }), fuel ? "KEEPING THE FUEL RESERVE" : "NO CARBON ABOARD", "the fuel reserve stays aboard");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Quartz", n: 1, to: "base" }), "NO QUARTZ ABOARD", "an item not aboard");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Unobtainium", n: 1, to: "base" }), "NO SUCH ITEM", "an unknown item");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Regolith", n: 0, to: "base" }), "BAD AMOUNT", "a zero amount");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Regolith", n: 2.5, to: "base" }), "BAD AMOUNT", "a fractional amount");
  eq(act(state, ship, { type: "transfer", structure: "nope", item: "Regolith", n: 1, to: "base" }), "NO SUCH BASE", "an unknown base");
  eq(act(state, ship, { type: "unloadall", structure: hub.id }), null, "unload all at the hub");
  eq(ship.items, { ...(fuel ? { Carbon: fuel } : {}), ...(propellant ? { Propellant: propellant } : {}) }, "only the fuel reserves left aboard");
  eq(act(state, ship, { type: "unloadall", structure: hub.id }), "CARGO EMPTY", "unload all with nothing to unload");
  hub.items = { Regolith: structureCapacity(hub) };
  ship.items.Quartz = 2;
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Quartz", n: 1, to: "base" }), `${hub.name} IS FULL`, "a full base refuses");
  eq(act(state, ship, { type: "jettison", item: "Quartz", n: 1 }), "UNDOCK TO JETTISON", "no jettison while docked");
}

// Load for a build: the cost less what is aboard, all or nothing.
{
  const { state, ship, hub } = world();
  hub.items = { Stone: 10, Resin: 2 };
  ship.items.Stone = 1;
  eq(act(state, ship, { type: "loadfor", structure: hub.id, block: "storage", n: 1 }), null, "load for a Storage (2 Stone, 2 Resin)");
  eq([ship.items.Stone, ship.items.Resin, hub.items.Stone, hub.items.Resin], [2, 2, 9, undefined], "1 Stone and the Resin loaded, the one aboard counted");
  eq(act(state, ship, { type: "loadfor", structure: hub.id, block: "storage", n: 1 }), "ALREADY ABOARD", "loading again finds it aboard");
  eq(act(state, ship, { type: "loadfor", structure: hub.id, block: "storage", n: 2 }), `NEED 2 RESIN, ${hub.name} HAS 0`, "a base short of the cost refuses, nothing moved");
  eq(ship.items.Stone, 2, "nothing moved on a refusal");
  hub.items.Stone = 99;
  eq(act(state, ship, { type: "loadfor", structure: hub.id, block: "armor", n: 40 }), `NEEDS ROOM FOR 38, CARGO HAS ${shipCap(ship) - totalOf(ship.items)}`, "a load bigger than the cargo refuses");
  eq(act(state, ship, { type: "loadfor", structure: hub.id, block: "rocket", n: 1 }), "NO SUCH BLOCK", "an unknown block");
}

// Holding at a planet: an orbit base in reach, jettison as loose ore that drifts and can be scooped.
{
  const { state, ship, p, hub } = world();
  holdAt(state, ship, p);
  eq(basesInReach(state, ship).map((s) => s.id), [], "holding with no base, none in reach");
  eq(act(state, ship, { type: "transfer", structure: hub.id, item: "Carbon", n: 1, to: "base" }), `${hub.name} IS OUT OF REACH`, "a base at another planet is out of reach");
  eq(act(state, ship, { type: "found" }), null, "found an orbit base");
  const base = state.structures.at(-1);
  eq(basesInReach(state, ship).map((s) => s.id), [base.id], "the new base is in reach");
  ship.items.Clay = 5;
  eq(act(state, ship, { type: "transfer", structure: base.id, item: "Clay", n: 10, to: "base" }), null, "move 10 clay to the base (5 aboard)");
  eq([ship.items.Clay, base.items.Clay], [undefined, 5], "the 5 moved");
  // Access (plan 23): another player's ship gives to the base but only crew take from it.
  // Plan 57: ships of one crew own each other's bases, so the stranger here is of another crew.
  const other = spawnFlyer(state, "BRAVO");
  newCrew(state, "crew-b", "BRAVOS", { ...defaultCrew(state).home }, other);
  holdAt(state, other, p);
  other.items.Clay = 3;
  eq(act(state, ship, { type: "open", structure: base.id, on: false }), null, "the owner closes the base");
  eq(act(state, other, { type: "transfer", structure: base.id, item: "Clay", n: 1, to: "base" }), `${base.name.toUpperCase()} IS CLOSED`, "a stranger cannot give to a closed base");
  eq(act(state, other, { type: "unloadall", structure: base.id }), `${base.name.toUpperCase()} IS CLOSED`, "nor unload into it");
  eq(act(state, ship, { type: "access", structure: base.id, member: other.id, role: "visitor" }), null, "the owner makes the other ship a visitor");
  eq(act(state, other, { type: "transfer", structure: base.id, item: "Clay", n: 1, to: "base" }), null, "a visitor gives to the base");
  eq(act(state, other, { type: "transfer", structure: base.id, item: "Clay", n: 1, to: "ship" }), `ONLY CREW TAKE FROM ${base.name.toUpperCase()}`, "a visitor cannot take from it");
  eq(act(state, other, { type: "loadfor", structure: base.id, block: "armor", n: 1 }), `ONLY CREW TAKE FROM ${base.name.toUpperCase()}`, "nor load for a build from it");
  eq(act(state, ship, { type: "transfer", structure: base.id, item: "Clay", n: 1, to: "ship" }), null, "the owner takes from it");
  takeItem(ship.items, "Clay", 1);
  ship.items.Quartz = 3;
  const before = state.ore.length;
  eq(act(state, ship, { type: "jettison", item: "Quartz", n: "all" }), null, "jettison all quartz");
  const dropped = state.ore.slice(before);
  eq([dropped.length, dropped.every((o) => o.kind === "Quartz" && o.planet === p.id), ship.items.Quartz], [3, true, undefined], "three loose Quartz chunks at the planet, none aboard");
  const at = orePos(state, dropped[1]);
  const d0 = Math.hypot(at.pos.x - ship.x, at.pos.y - ship.y);
  ok(d0 > SCOOP_RADIUS && d0 < SCOOP_RADIUS * 2, `a chunk starts just outside the scoop radius (${d0.toFixed(0)})`);
  for (let i = 0; i < 20; i++) step(state, DT);
  const later = orePos(state, dropped[1]);
  ok(later.r > at.r, "the chunk drifts outward like a spill");
  // Issue 205: an Extractor's chunks rest at the hold ring; jettisoned cargo keeps drifting and is lost past ORE_LOSE_RANGE.
  ok(dropped.every((o) => o.jettisoned) && orePos(state, dropped[1], state.t + 3600).r > p.radius * 2 + 1000, "jettisoned ore keeps drifting past the Extractor's rest ring");
  eq(state.ore.filter((o) => o.kind === "Quartz").length, 3, "the holding ship has not scooped it back");
  eq(act(state, ship, { type: "order", kind: "scoop", target: p.id }), null, "the jettisoned ore can be scooped");
  ship.items.Quartz = 99;
  state.ore = state.ore.filter((o) => o.planet !== p.id);
  eq(act(state, ship, { type: "jettison", item: "Quartz", n: "all" }), null, "jettison 99");
  eq(state.ore.filter((o) => o.planet === p.id).length, ORE_CHUNK_CAP, `loose ore stops at the planet's cap of ${ORE_CHUNK_CAP}`);
  eq(act(state, ship, { type: "jettison", item: "Quartz", n: 1 }), "TOO MUCH LOOSE ORE HERE", "past the cap, jettison refuses");
  ship.landed = null; ship.holding = null; ship.x = state.sector.rim.x * 0.5; ship.y = 0;
  eq(act(state, ship, { type: "jettison", item: "Quartz", n: 1 }), "JETTISON IN A PLANET'S SPACE", "deep space has no loose ore");
}

// Machine statuses: halted without a Computer, waiting on inputs, running, full, paused.
{
  const { state, ship, p } = world();
  holdAt(state, ship, p);
  act(state, ship, { type: "found" });
  const base = state.structures.at(-1);
  const piece = (id, block, x) => ({ id, x, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "ALPHA", block });
  const furnace = piece("f1", "furnace", 1), lab = piece("l1", "alembic", 2);
  base.pieces.push(furnace, lab);
  const core = base.pieces.find((q) => q.block === "computer");
  core.welded = false;
  eq(machineStatus(state, base, furnace).state, "halted", "a base with no welded Computer halts its machines");
  core.welded = true;
  base.pieces.push(piece("s1", "solar", 4), piece("s2", "solar", 5), piece("s3", "solar", 6), piece("s4", "solar", 7));
  base.items = {};
  const w = machineStatus(state, base, furnace);
  eq([w.state, w.text], ["waiting", "WAITING ON 2 OF ANY RAW IT TAKES"], "an empty furnace waits on a raw");
  // Plan 72, Proposed 8: only the raws the crew has found are named.
  eq(w.needs, [], "with nothing found its needs name no raw");
  defaultCrew(state).firsts.push("Clay", "Regolith");
  const found2 = machineStatus(state, base, furnace).needs;
  ok(found2.length === 2 && found2.some(([n, k]) => n === "Clay" && k === 2) && found2.some(([n, k]) => n === "Regolith" && k === 4), "its needs list the raws the crew has found with their batch, Regolith at 4");
  base.items = { "Iron ingot": 3 };
  // A lab makes nothing until a recipe is set on it (plan 64).
  const unset = machineStatus(state, base, lab);
  eq([unset.state, unset.text], ["unset", "NO RECIPE SET"], "a lab with no recipe set says so, whatever is in the pool");
  lab.recipes = ["Steel"];
  const l = machineStatus(state, base, lab);
  eq([l.state, l.text], ["waiting", "WAITING ON CARBON FOR STEEL"], "a lab with Steel set and iron in the pool waits on carbon for steel");
  base.items = { Clay: 4 };
  eq([machineStatus(state, base, furnace).state, machineStatus(state, base, furnace).text], ["off", "CLAY: PROCESSING IS OFF"], "with clay in reach and its processing off the furnace says so");
  allow(base, "Clay");
  eq(machineStatus(state, base, furnace).state, "running", "with clay in reach the furnace can start");
  for (let i = 0; i < 20; i++) step(state, DT);
  const r = machineStatus(state, base, furnace);
  ok(r.state === "running" && /^MAKING 1 CERAMIC/.test(r.text), `after a second the furnace is making ceramic (${r.text})`);
  base.items = { Stone: structureCapacity(base) };
  furnace.batch = { out: "Ceramic", n: 1, left: 0 };
  eq(machineStatus(state, base, furnace).text, "OUTPUT FULL: 1 CERAMIC WAITS", "a finished batch with no room in the pool waits");
  furnace.paused = true;
  eq(machineStatus(state, base, furnace).state, "paused", "a paused machine says so");
  const kit = ship.pieces.find((q) => q.block === "cockpit");
  ship.items = {};
  // Plan 72, Decision 2a: the Crucible refines only what something waits on, and says so.
  state.goals.tracks[ship.id] = Object.fromEntries(GOALS.map((g) => [g.id, 0])); // every step done: the guide asks for nothing
  { const st = machineStatus(state, ship, kit); eq([st.state, st.text, st.could], ["idle", "IDLE: NOTHING WAITS ON IT", []], "the ship's Crucible is idle with nothing waiting on it"); }
  ship.items = { Quartz: 3, Coal: 2 };
  eq(machineStatus(state, ship, kit).could, ["Glass"], "idle, it names what it could make from the hold");
  ship.items = {}; waitFor(ship, "battery");
  { const st = machineStatus(state, ship, kit); eq([st.state, st.text, st.needs], ["waiting", "WAITING ON REGOLITH FOR ALUMINUM INGOT", [["Regolith", 4]]], "with a frame short of Aluminum ingot it waits on a raw of it, naming in needs only the one its crew has found"); }
  ship.items = { "Aluminum ore": 1 };
  eq(machineStatus(state, ship, kit).needs, [["Aluminum ore", 3], ["Regolith", 4]], "found, the ore is in its needs with the batch");
  ship.items = { "Aluminum ore": 3 };
  eq(machineStatus(state, ship, kit).text, "ALUMINUM ORE: PROCESSING IS OFF", "aboard with its processing off, the Crucible says so");
  allow(ship, "Aluminum ore");
  eq(machineStatus(state, ship, kit).state, "running", "with the raw aboard it starts");
}

// The Crucible mining to a full hold: a batch takes its 3 raw, a scoop fills the hold to the brim while
// it runs, and the ingot still lands (it had stalled for good, found in the group playtest).
{
  const { state, ship, p } = world();
  holdAt(state, ship, p);
  const cap = shipCap(ship);
  ship.items = { Carbon: 6, "Aluminum ore": cap - 6 }; allow(ship, "Aluminum ore");
  waitFor(ship, "battery", 6); // plan 72: six frames wait on Aluminum ingot
  step(state, DT);
  const kit = ship.pieces.find((q) => q.block === "cockpit");
  ok(!!kit.batch && totalOf(ship.items) === cap - 3, `the Crucible starts a batch, taking 3 ore (${JSON.stringify(ship.items)})`);
  ship.items["Aluminum ore"] += 3;
  eq(totalOf(ship.items), cap, "the hold is filled again while the batch runs");
  for (let i = 0; i < Math.ceil(11 / DT); i++) step(state, DT);
  ok((ship.items["Aluminum ingot"] || 0) >= 1 && totalOf(ship.items) <= cap + 3, `the ingot lands anyway, at most the batch's input over (${JSON.stringify(ship.items)}, ${totalOf(ship.items)}/${cap})`);
  for (let i = 0; i < Math.ceil(60 / DT); i++) step(state, DT);
  ok((ship.items["Aluminum ingot"] || 0) >= 5 && totalOf(ship.items) <= cap, `and the Crucible keeps refining the hold down (${JSON.stringify(ship.items)})`);
}

console.log(failures ? `${failures} FAILED` : "inventory path: all passed");
process.exit(failures ? 1 : 0);
