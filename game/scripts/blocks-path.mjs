// The exit tests of plans 46, 47 and 48 that the sim can run headless: refining yields and times,
// the Lab's reserve, Power's dispatch, batteries and fuel, costs, unlocks, grinding, the Cockpit
// and Thruster rules, capacity, and an old world's migration. Usage: node scripts/blocks-path.mjs
import { createWorld, spawnShip, step, act, placePiece, weldPiece, removePiece, upgradeState, fastForward, tickGrid, dock, canDock, found, hubStructure, shipCap, structureCapacity, cargoOf, totalOf, planetAt, DT, PIECE_COLORS } from "../client/sim/index.js";
const CURRENT_V = createWorld("v", 0).v;

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
let seq = 0;
const piece = (block, x, kind = "cube", extra = {}) => ({ id: `t${seq++}`, x, y: 0, z: 0, kind, dir: kind === "slope" ? "W" : "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });
// A base at the hub's distance from the star (light 1), holding what it is given.
function world(blocks, items = {}) {
  const state = createWorld("blocks", Date.now()), hub = state.sectors[state.galaxy.home].hub;
  const base = { id: "tb", name: "TEST BASE", planet: null, plane: "space", x: hub.x, y: hub.y, by: "TEST", pieces: [...blocks.map((b, i) => (typeof b === "string" ? piece(b, i, b === "solar" ? "flat" : "cube") : b)), piece("computer", 11)], items: { ...items }, foundedAt: 0, lastPad: {} };
  state.structures.push(base);
  return { state, base };
}
const machine = (base, block) => base.pieces.find((q) => q.block === block);

// Plan 46, the pause switch: a paused machine starts no batch and draws no Power; the message is
// validated (a machine, welded, on a grid the ship may edit) and Resume runs it again.
{
  const { state, base } = world(["solar", "furnace"], { "Aluminum ore": 20 });
  const ship = spawnShip(state, "PAUSER"), furnace = machine(base, "furnace"), solar = machine(base, "solar");
  ship.landed = null; ship.x = base.x + 6 * 210; ship.y = base.y + 6 * 210;
  check("pausing armor is refused", act(state, ship, { type: "pause", structure: "tb", id: solar.id, on: true }) === "NOT A MACHINE");
  const far = spawnShip(state, "FAR"); far.landed = null; far.x += 50000;
  check("pausing a machine out of reach is refused", act(state, far, { type: "pause", structure: "tb", id: furnace.id, on: true }) === "NOT NEAR THAT STRUCTURE");
  check("pausing the Furnace is accepted", act(state, ship, { type: "pause", structure: "tb", id: furnace.id, on: true }) === null && furnace.paused === true);
  run(state, 10);
  check("a paused Furnace starts no batch and draws no Power", !base.items["Aluminum ingot"] && !furnace.batch && base.power.demand === 0 && !furnace.dark, JSON.stringify(base.power));
  check("resuming it is accepted", act(state, ship, { type: "pause", structure: "tb", id: furnace.id, on: false }) === null && !furnace.paused);
  run(state, 20.1);
  check("a resumed Furnace refines again", base.items["Aluminum ingot"] === 2 && base.power.demand === 1, JSON.stringify(base.items));
  const kit = ship.pieces.find((q) => q.block === "cockpit");
  check("the Kit on the ship's own grid can be paused", act(state, ship, { type: "pause", structure: ship.id, id: kit.id, on: true }) === null && kit.paused === true);
}

// Plan 46: yields and times.
{
  const { state, base } = world(["solar", "furnace"], { "Aluminum ore": 20 });
  run(state, 99.9);
  const early = base.items["Aluminum ingot"] ?? 0;
  run(state, 0.15);
  check("a Furnace with Power turns 20 Aluminum ore into 10 Aluminum ingot in 100 s", base.items["Aluminum ingot"] === 10 && !base.items["Aluminum ore"] && early === 9, `${early} at 99.9 s`);
}
{
  // A Refinery is R2, so its base needs a Computer Mk.2 (plan 50), which draws 2 U/s beside the Refinery's 4.
  const { state, base } = world(["solar", "solar", "solar", "solar", "solar", "solar", "storage", "refinery"], { "Aluminum ore": 21 });
  machine(base, "computer").block = "computer2";
  run(state, 41.9);
  const early = base.items["Aluminum ingot"] ?? 0;
  run(state, 0.15);
  check("a Refinery makes 14 Aluminum ingot from 21 Aluminum ore in 42 s", base.items["Aluminum ingot"] === 14 && !base.items["Aluminum ore"] && early === 12, `${early} at 41.9 s`);
}
{
  const { state } = world([]);
  const ship = spawnShip(state, "KIT");
  ship.landed = null; ship.x = state.sectors[state.galaxy.home].hub.x + 20000; ship.items = { "Aluminum ore": 3, Carbon: 6 };
  run(state, 9.9);
  const early = ship.items["Aluminum ingot"] ?? 0;
  run(state, 0.15);
  check("the Kit makes 1 Aluminum ingot from 3 Aluminum ore in 10 s with no Power", ship.items["Aluminum ingot"] === 1 && !ship.items["Aluminum ore"] && early === 0 && !ship.pieces.some((q) => q.block === "solar"));
}
{
  const { state } = world([]);
  const ship = spawnShip(state, "REGO");
  ship.landed = null; ship.x = state.sectors[state.galaxy.home].hub.x + 20000; ship.items = { Regolith: 8, Scrap: 1, Carbon: 6 };
  run(state, 30.1);
  check("Regolith refines 4 to 1 and Scrap 1 to 1 in the Kit", ship.items["Aluminum ingot"] === 3 && !ship.items.Regolith && !ship.items.Scrap, JSON.stringify(ship.items));
}
// Emergency fuel (plan 46, The Kit): a ship nearly dry makes Carbon from the raw it holds most of.
{
  const { state } = world([]);
  const ship = spawnShip(state, "DRY");
  ship.landed = null; ship.x = state.sectors[state.galaxy.home].hub.x + 20000; ship.items = { "Zinc ore": 9, Clay: 1 };
  run(state, 20.1);
  check("a Kit whose ship is out of fuel makes Carbon from 3 of its commonest raw at a time, up to 2", ship.items.Carbon === 2 && ship.items["Zinc ore"] === 3 && ship.items.Clay === 1, JSON.stringify(ship.items));
  const fed = spawnShip(state, "FED");
  fed.landed = null; fed.x = ship.x; fed.items = { "Zinc ore": 6, Carbon: 6 };
  run(state, 10.1);
  check("with its fuel reserve aboard the Kit leaves ore it does not refine alone", fed.items["Zinc ore"] === 6 && fed.items.Carbon === 6, JSON.stringify(fed.items));
}
{
  const { state, base } = world(["solar", "solar", "storage", "lab"], { "Iron ingot": 12, Carbon: 12 });
  run(state, 200);
  check("a Chemistry Lab with 12 Iron ingot and 12 Carbon stops at 10 Steel", base.items.Steel === 10 && base.items["Iron ingot"] === 2 && base.items.Carbon === 2, JSON.stringify(base.items));
}
{
  const { state, base } = world(["solar", "furnace"], { "Aluminum ore": 4 });
  const solar = machine(base, "solar"), furnace = machine(base, "furnace");
  run(state, 2);
  const left = furnace.batch.left;
  solar.welded = false; run(state, 3);
  check("losing Power mid-batch pauses the batch, nothing lost", furnace.dark && Math.abs(furnace.batch.left - left) < 1e-9 && base.items["Aluminum ore"] === 2 && !base.items["Aluminum ingot"]);
  solar.welded = true; run(state, 8.05);
  check("the batch finishes after Power returns", !furnace.dark && base.items["Aluminum ingot"] === 1, JSON.stringify(base.items));
}

// Plan 48: dispatch, darkness, batteries, fuel.
{
  const { state, base } = world(["solar", "storage", "furnace", "lab"], { "Aluminum ore": 40, "Iron ingot": 5, Carbon: 5 });
  run(state, 22);
  const furnace = machine(base, "furnace"), lab = machine(base, "lab");
  check("Solar 1 runs the Furnace; the Lab, welded last, is dark", !furnace.dark && lab.dark && base.items["Aluminum ingot"] === 2 && !base.items.Steel, `POWER ${base.power.supply}/${base.power.demand}`);
  base.pieces.push(piece("battery", 9, "cube", { charge: 50 }));
  run(state, 24.5);
  check("with a Battery at 50 U both run for 25 s", !furnace.dark && !lab.dark, `stored ${base.power.stored.toFixed(1)}`);
  run(state, 1);
  check("then the Lab goes dark", lab.dark && !furnace.dark && base.power.stored < 0.5);
}
{
  const fuel = { Carbon: 10 }, gen = piece("generator", 0), drills = [piece("drill", 1), piece("drill", 2)];
  const grid = { light: 0, members: [{ pieces: [gen, ...drills], reach: [], outs: [], mining: true, name: "G" }], fuel: [fuel] };
  let minute = null, lastLit = 0;
  for (let t = 1; t <= 620; t++) { tickGrid(grid, 1); if (t === 61) minute = fuel.Carbon ?? 0; if (!drills[0].dark) lastLit = t; }
  check("a Generator supplying 2 U/s burns one Carbon a minute and runs dry in 10 minutes", minute === 8 && lastLit === 600 && !fuel.Carbon, `carbon ${minute} at 61 s, last lit at ${lastLit} s`);
}
{
  const { state, base } = world(["solar"]);
  base.pieces.push(piece("pad", 5, "flat"));
  const ship = spawnShip(state, "DOCKED");
  ship.landed = null; ship.pad = { structure: base.id, piece: base.pieces.at(-1).id };
  ship.pieces.push({ ...piece("furnace", 5), y: 5, z: 2 });
  ship.items = { "Aluminum ore": 2, Carbon: 6 };
  run(state, 10.1);
  check("a ship docked at a base with a Solar panel runs its own Furnace on the base's Power", ship.items["Aluminum ingot"] === 1 && !ship.items["Aluminum ore"], JSON.stringify(ship.items));
}

// Plan 47: costs, unlocks, grinding, capacity, the Cockpit and Thruster rules.
{
  const state = createWorld("blocks", Date.now()), ship = spawnShip(state, "BUILDER");
  const cube = (id, x, block) => ({ id, x, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
  check("a ship holds 20: a Cockpit and a Cargo", shipCap(ship) === 20);
  check("the hub holds 500", structureCapacity(state.structures[0]) === 500);
  check("a Battery is locked until a Furnace is welded", placePiece(state, ship, "hub", cube("b1", 0, "battery")) === "WELD A FURNACE FIRST");
  check("a Furnace frame is placed for free", placePiece(state, ship, "hub", cube("f1", 0, "furnace")) === null);
  ship.items = { "Aluminum ingot": 3 };
  check("the weld names the first missing material", weldPiece(state, ship, "hub", "f1") === "NEED 2 CERAMIC, HAVE 0");
  ship.items = { "Aluminum ingot": 3, Ceramic: 2 };
  check("the weld spends the Furnace's cost from the cargo", weldPiece(state, ship, "hub", "f1") === null && cargoOf(ship) === 0 && state.unlocked.includes("furnace"));
  check("the Battery unlocks once a Furnace is welded", placePiece(state, ship, "hub", cube("b1", 1, "battery")) === null);
  check("grinding the Furnace returns 3 Aluminum ingot and 2 Ceramic", removePiece(state, ship, "hub", "f1") === null && ship.items["Aluminum ingot"] === 3 && ship.items.Ceramic === 2);
  check("a Cockpit is refused on a base", placePiece(state, ship, "hub", cube("c1", 2, "cockpit")) === "ONLY ON A SHIP");
  check("a Storage is refused on a ship", placePiece(state, ship, ship.id, { ...cube("s1", 0, "storage"), y: 0, z: 2 }) === "NOT ON A SHIP");
  check("a Thruster must be a slope", placePiece(state, ship, ship.id, { ...cube("t1", 0, "thruster"), z: 2 }) === "BAD PIECE");
  const cockpit = ship.pieces.find((q) => q.block === "cockpit");
  check("the ship's last Cockpit cannot be ground", removePiece(state, ship, ship.id, cockpit.id) === "THE COCKPIT STAYS" && ship.pieces.includes(cockpit));
  for (const q of ship.pieces.filter((q) => q.block === "thruster")) removePiece(state, ship, ship.id, q.id);
  const p = state.sectors[state.galaxy.home].planets[0];
  check("a ship whose Thrusters are all ground is refused Go with NO THRUSTER", act(state, ship, { type: "order", kind: "go", target: p.id }) === "NO THRUSTER");
  check("and the stick", act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 }) === "NO THRUSTER");
  ship.items = {};
  const base = { id: "tb2", name: "STORE", planet: null, plane: "space", x: 0, y: 0, by: "", pieces: [piece("storage", 0)], items: {}, foundedAt: 0, lastPad: {} };
  check("a Storage raises a base's capacity by 50", structureCapacity(base) === 70);
}

// Plan 47, Moving old worlds: a v4 state loads with its ships flying and inventories intact.
{
  const state = createWorld("old", Date.now()), ship = spawnShip(state, "OLDTIMER"), p = state.sectors[state.galaxy.home].planets[1];
  act(state, ship, { type: "order", kind: "go", target: p.id });
  run(state, 5);
  const v4 = structuredClone(state);
  v4.v = 4; delete v4.unlocked;
  const hub = v4.structures[0];
  hub.pool = 30; delete hub.items;
  for (const q of hub.pieces) { if (q.block === "pad") q.kind = "pad"; delete q.block; }
  const old = v4.ships[0];
  old.cargo = 6; old.hold = { Ore: 3, Lithium: 2, Scrap: 1 }; delete old.items;
  for (const q of old.pieces) delete q.block;
  old.pieces = old.pieces.filter((q) => q.color !== PIECE_COLORS[1]);
  v4.structures.push({ id: "t99", name: "OLD ORBIT", planet: p.id, plane: "space", x: 0, y: 0, by: "OLDTIMER", pool: 4, foundedAt: 0, lastPad: {}, pieces: [{ id: "x1", x: 1, y: 1, z: 0, kind: "extractor", dir: "", profile: "straight", color: PIECE_COLORS[1], welded: true, by: "OLDTIMER", acc: 0.9 }] });
  v4.ore.push({ id: "o1", planet: p.id, angle: 0, r0: p.radius * 1.5, born: v4.t });
  upgradeState(v4);
  const s = v4.ships[0], before = { x: s.x, y: s.y };
  check("the state is current with nothing unlocked by the hub", v4.v === CURRENT_V && Array.isArray(v4.unlocked) && !v4.unlocked.includes("furnace"));
  check("cargo by kind: Ore is Regolith, Lithium the ore, Scrap stays, and the starter fuel added", s.items.Regolith === 3 && s.items["Lithium ore"] === 2 && s.items.Scrap === 1 && s.items.Carbon === 6 && totalOf(s.items) === 12);
  check("the hub's pool is Regolith; a base's too", v4.structures[0].items.Regolith === 30 && v4.structures.at(-1).items.Regolith === 4);
  check("a ship without a cyan cube gets a Cockpit; its peach slopes are Thrusters", s.pieces.filter((q) => q.block === "cockpit").length === 1 && s.pieces.filter((q) => q.block === "thruster").length === 2);
  check("pads and extractors keep working as blocks", v4.structures[0].pieces.filter((q) => q.block === "pad" && q.kind === "flat").length === 2 && v4.structures.at(-1).pieces[0].block === "extractor");
  run(v4, 5);
  check("the ship keeps flying its order", s.order && Math.hypot(s.x - before.x, s.y - before.y) > 100, s.order?.exe);
  check("the old loose chunk is Regolith", v4.ore.find((o) => o.id === "o1")?.kind === "Regolith");
  run(v4, 30);
  check("the old Extractor spills the planet's primary ore", v4.ore.some((o) => o.id !== "o1" && o.planet === p.id && o.kind && o.kind !== "Regolith"));
}

// Away time: machines and fuel over an hour, and the log names the machine that went dark.
{
  const { state, base } = world(["generator", "storage", "storage", "furnace"], { Carbon: 2, "Aluminum ore": 100 });
  const lines = fastForward(state, 3600);
  const dark = lines.find((l) => l.includes("WENT DARK"));
  check("an hour away burns the Carbon and names the Furnace that went dark", !base.items.Carbon && base.items["Aluminum ingot"] === 24 && !!dark, dark);
}

{
  // v5 to v6: the metals' old ore and material names become "<metal> ore" and "<metal> ingot".
  const state = createWorld("names", Date.now()), ship = spawnShip(state, "RENAMED");
  const v5 = JSON.parse(JSON.stringify(state)); v5.v = 5;
  v5.ships[0].items = { Laterite: 2, Iron: 3, "Lithium ore": 1, Lithium: 4, Clay: 1 };
  v5.structures[0].items = { Hematite: 5, Steel: 1 };
  upgradeState(v5);
  const it = v5.ships[0].items, hub = v5.structures[0].items;
  check("v6 renames the metals by kind", v5.v === CURRENT_V && it["Aluminum ore"] === 2 && it["Iron ingot"] === 3 && it["Lithium ore"] === 1 && it["Lithium ingot"] === 4 && it.Clay === 1 && !it.Laterite && hub["Iron ore"] === 5 && hub.Steel === 1, JSON.stringify([it, hub]));
}

// Plan 50: one core per grid, the core stays, every base has one, no core no automation.
{
  const state = createWorld("core", Date.now()), hub = hubStructure(state), ship = spawnShip(state, "CORE");
  const cores = (pieces, block) => pieces.filter((q) => q.welded && q.block === block);
  check("a new world's hub has one welded Computer", cores(hub.pieces, "computer").length === 1);
  const cube = (id, x, y, block) => ({ id, x, y, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
  ship.items = {}; const pool = JSON.stringify(hub.items), old = cores(hub.pieces, "computer")[0];
  check("placing a second Computer deletes the first and welds the new from its resources", placePiece(state, ship, "hub", cube("c2", 0, 0, "computer")) === null && hub.pieces.find((q) => q.id === "c2").welded && cores(hub.pieces, "computer").length === 1 && cores(hub.pieces, "computer")[0].id === "c2" && !hub.pieces.includes(old) && JSON.stringify(hub.items) === pool && !Object.keys(ship.items).length);
  check("grinding the last Computer is refused", removePiece(state, ship, "hub", "c2") === "THE COMPUTER STAYS" && hub.pieces.some((q) => q.id === "c2"));
  check("a Computer is refused on a ship", placePiece(state, ship, ship.id, { ...cube("c3", 0, 0, "computer"), z: 2 }) === "NOT ON A SHIP");
  const cockpit = cores(ship.pieces, "cockpit")[0], free = [0, 1, 2, 3, 4, 5].flatMap((x) => [0, 1, 2, 3, 4, 5].map((y) => [x, y])).find(([x, y]) => !ship.pieces.some((q) => q.x === x && q.y === y && q.z === 0));
  check("placing a second Cockpit deletes the first and welds the new from its resources", placePiece(state, ship, ship.id, cube("k2", free[0], free[1], "cockpit")) === null && ship.pieces.find((q) => q.id === "k2").welded && cores(ship.pieces, "cockpit").length === 1 && !ship.pieces.includes(cockpit) && !Object.keys(ship.items).length);
  check("grinding the last Cockpit is refused", removePiece(state, ship, ship.id, "k2") === "THE COCKPIT STAYS");
  const p = state.sectors[state.galaxy.home].planets[0], { pos } = planetAt(p, state.t);
  ship.landed = null; ship.holding = p.id; ship.x = pos.x; ship.y = pos.y;
  check("a founded base has one welded Computer, free", found(state, ship) === null && cores(state.structures.at(-1).pieces, "computer").length === 1 && !Object.keys(ship.items).length);
}
{
  const state = createWorld("old core", Date.now()), ship = spawnShip(state, "OLDCORE");
  state.structures.push({ id: "t50", name: "OLDCORE BASE", planet: null, plane: "space", x: 0, y: 0, by: "OLDCORE", items: {}, foundedAt: 0, lastPad: {}, pieces: [piece("storage", 3), piece("furnace", 4)] });
  state.structures.push({ id: "t51", name: "EMPTY", planet: null, plane: "space", x: 0, y: 0, by: "OLDCORE", items: {}, foundedAt: 0, lastPad: {}, pieces: [] });
  const v8 = structuredClone(state); v8.v = 8;
  for (const s of v8.structures) s.pieces = s.pieces.filter((q) => q.block !== "computer");
  const counts = v8.structures.map((s) => s.pieces.length);
  upgradeState(v8);
  check("a v8 state migrates with one welded Computer on every base, nothing taken away", v8.v === CURRENT_V && v8.structures.every((s, i) => s.pieces.filter((q) => q.welded && q.block === "computer").length === 1 && s.pieces.length === counts[i] + 1), JSON.stringify(v8.structures.map((s) => s.pieces.find((q) => q.block === "computer")).map((q) => [q.x, q.y, q.z])));
  const t50 = v8.structures.find((s) => s.id === "t50").pieces.find((q) => q.block === "computer");
  check("on the first welded piece's column, the next free layer", t50.x === 3 && t50.z === 1);
}
{
  const { state, base } = world(["solar", "furnace", "pad"], { "Aluminum ore": 20 });
  const pad = machine(base, "pad"); pad.kind = "flat"; pad.x = 8;
  base.pieces = base.pieces.filter((q) => q.block !== "computer");
  run(state, 10.1);
  check("a base with no Computer runs no machine", !base.items["Aluminum ingot"] && !machine(base, "furnace").batch, JSON.stringify(base.items));
  const ship = spawnShip(state, "NOCORE"), hub = hubStructure(state);
  ship.landed = null; ship.x = state.sectors[state.galaxy.home].hub.x; ship.y = state.sectors[state.galaxy.home].hub.y;
  hub.pieces = hub.pieces.filter((q) => q.block !== "computer");
  check("and refuses a dock with NO COMPUTER", canDock(state, ship) === "NO COMPUTER" && dock(state, ship) === "NO COMPUTER" && !ship.pad);
}

console.log(failures ? `${failures} failure(s)` : "every materials, blocks and power test passes");
process.exitCode = failures ? 1 : 0;
