// The exit tests of plans 46, 47 and 48 that the sim can run headless: refining yields and times,
// the Lab's reserve, Power's dispatch, batteries and fuel, costs, unlocks, grinding, the Cockpit
// and Thruster rules, capacity, and an old world's migration. Usage: node scripts/blocks-path.mjs
import { spawnFlyer } from "./flyer.mjs";
import { waitFor, allow } from "./lib/waits.mjs";
import { researchNow, learn, defaultHull, knowAll, sizeReason, SHIP_CELLS } from "../client/sim/index.js";
import { createWorld, spawnShip, step, act, placePiece, weldPiece, removePiece, upgradeState, fastForward, tickGrid, dock, canDock, found, shipCap, structureCapacity, cargoOf, totalOf, planetAt, DT, PIECE_COLORS } from "../client/sim/index.js";
const CURRENT_V = createWorld("v", 0).v;

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
let seq = 0;
const piece = (block, x, kind = "cube", extra = {}) => ({ id: `t${seq++}`, x, y: 0, z: 0, kind, dir: kind === "slope" ? "W" : "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });
// A base at the rim point's distance from the star (light 1), holding what it is given; with
// atPlanet, in the second outermost planet's space instead (light over 1; the outermost holds the depot), where a ship holding
// there is in reach of it.
function world(blocks, items = {}, atPlanet = false) {
  const state = createWorld("blocks", Date.now()), rim = state.sectors[state.galaxy.home].rim, p = state.sectors[state.galaxy.home].planets.at(-2);
  const base = { id: "tb", name: "TEST BASE", planet: atPlanet ? p.id : null, plane: "space", x: atPlanet ? 0 : rim.x, y: atPlanet ? 0 : rim.y, by: "TEST", pieces: [...blocks.map((b, i) => (typeof b === "string" ? piece(b, i, b === "solar" ? "flat" : "cube") : b)), piece("computer", 11)], items: { ...items }, foundedAt: 0, lastPad: {} };
  state.structures.push(base);
  return { state, base, p };
}
// A ship that flies, holding in a planet's space.
function holdAt(state, ship, p) { const { pos } = planetAt(p, state.t); Object.assign(ship, { holding: p.id, surface: null, x: pos.x + p.radius * 2, y: pos.y }); return ship; }
const machine = (base, block) => base.pieces.find((q) => q.block === block);

// A ship's size is set by its Cockpit's tier (2026-11-15): width (y) x length (x) x height (z), Mk.1 3x4x2 to Mk.5
// 9x12x3. The starter rover (Cockpit, Cargo behind it, four Wheels beside them) is 3 wide, 2 long and 1 high.
{
  const state = createWorld("size", 0), ship = spawnShip(state, "SIZE");
  knowAll(state);
  const c = Math.floor(SHIP_CELLS / 2), f = Math.max(...ship.pieces.map((q) => q.x)), span = (k) => Math.max(...ship.pieces.map((q) => q[k])) - Math.min(...ship.pieces.map((q) => q[k])) + 1;
  check("the starter rover is a Cockpit at the front centre, a Cargo behind it and four Wheels beside them", ship.pieces.length === 6 && ship.pieces.find((q) => q.block === "cockpit").x === f && ship.pieces.find((q) => q.block === "cockpit").y === c && ship.pieces.find((q) => q.block === "cargo").x === f - 1 && ship.pieces.filter((q) => q.block === "wheels").every((q) => q.y !== c && q.x >= f - 1));
  check("it is 3 wide, 2 long and 1 high, inside the Cockpit Mk.1's 3x4x2", span("y") === 3 && span("x") === 2 && span("z") === 1, `${span("y")}x${span("x")}x${span("z")}`);
  ship.items = { Stone: 40, Glass: 10, "Copper ingot": 20, "Iron ingot": 20 };
  const arm = (id, x, y, z) => ({ id, x, y, z, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block: "armor" });
  check("a frame two cells behind the Cargo makes it 4 long: placed", placePiece(state, ship, ship.id, arm("a1", f - 3, c, 0)) === null && span("x") === 4);
  check("one more behind is 5 long: refused with the Cockpit's size", placePiece(state, ship, ship.id, arm("a2", f - 4, c, 0)) === "COCKPIT: 3x4x2 MAX");
  check("a fourth cell across is refused", placePiece(state, ship, ship.id, arm("a3", f, c + 2, 0)) === "COCKPIT: 3x4x2 MAX");
  check("a second layer is placed and a third refused", placePiece(state, ship, ship.id, arm("a4", f - 1, c, 1)) === null && placePiece(state, ship, ship.id, arm("a5", f - 1, c, 2)) === "COCKPIT: 3x4x2 MAX");
  const mk2 = { ...arm("k2", f - 2, c, 1), block: "cockpit2" };
  check("a Cockpit Mk.2 takes the old one's place and is paid for", placePiece(state, ship, ship.id, mk2) === null && ship.pieces.filter((q) => q.welded && q.block.startsWith("cockpit")).length === 1 && ship.pieces.find((q) => q.id === "k2").welded, JSON.stringify(ship.items));
  check("under a Cockpit Mk.2 the ship grows to 5 long and 5 wide", placePiece(state, ship, ship.id, arm("a6", f - 4, c, 0)) === null && placePiece(state, ship, ship.id, arm("a7", f - 4, c + 2, 0)) === null && placePiece(state, ship, ship.id, arm("a9", f - 4, c - 2, 0)) === null && span("x") === 5 && span("y") === 5);
  check("and still not to a third layer", placePiece(state, ship, ship.id, arm("a8", f - 1, c, 2)) === "COCKPIT MK.2: 5x5x2 MAX");
  // The 13-cell grid (2026-11-15): a Cockpit Mk.5's ship, 9 wide, 12 long and 3 high, fits on it, and no more.
  {
    const ps = [{ ...arm("m5", 12, 6, 0), block: "cockpit5", welded: true }];
    check("the ship grid is 13 cells a side", SHIP_CELLS === 13);
    check("under a Cockpit Mk.5 a ship reaches 12 long, 9 wide and 3 high", [[1, 6, 0], [12, 2, 0], [12, 10, 0], [12, 6, 2]].every(([x, y, z]) => { const why = sizeReason(ps, { x, y, z }, "armor"); if (!why) ps.push(arm(`m${x}${y}${z}`, x, y, z)); return !why; }));
    check("and no further: a 13th cell long or a 10th wide is refused", sizeReason(ps, { x: 0, y: 6, z: 0 }, "armor") === "COCKPIT MK.5: 9x12x3 MAX" && sizeReason(ps, { x: 12, y: 1, z: 0 }, "armor") === "COCKPIT MK.5: 9x12x3 MAX");
  }
  // A v25 world: its ships and wrecks sat on the 5-cell grid; each moves 4 cells to stay centred, once.
  {
    const w = createWorld("grid", 0), s = spawnShip(w, "GRID"), now = JSON.stringify(s.pieces.map((q) => [q.x, q.y, q.z]));
    const old = structuredClone(w); old.v = 25;
    for (const q of old.ships[0].pieces) { q.x -= 4; q.y -= 4; }
    old.wrecks = [{ id: "w1", owner: "GRID", pieces: [{ ...old.ships[0].pieces[0] }], items: {} }];
    const at = [old.wrecks[0].pieces[0].x, old.wrecks[0].pieces[0].y];
    upgradeState(old);
    check("a v25 ship moves 4 cells onto the 13-cell grid and looks as it did", old.v === createWorld("v", 0).v && JSON.stringify(old.ships[0].pieces.map((q) => [q.x, q.y, q.z])) === now);
    check("a v25 wreck moves with it", old.wrecks[0].pieces[0].x === at[0] + 4 && old.wrecks[0].pieces[0].y === at[1] + 4);
    upgradeState(old);
    check("a second load moves nothing", JSON.stringify(old.ships[0].pieces.map((q) => [q.x, q.y, q.z])) === now);
  }
  const big = { pieces: defaultHull("old") }, x0 = Math.min(...big.pieces.map((q) => q.x)), y0 = Math.min(...big.pieces.map((q) => q.y));
  check("a ship already past its size keeps it: a cell inside its bounds is not refused", sizeReason(big.pieces, { x: x0, y: y0 + 1, z: 1 }, "armor") === null && sizeReason(big.pieces, { x: x0, y: y0 - 1, z: 1 }, "armor") === "COCKPIT: 3x4x2 MAX");
  // Deleting is never refused for size: an old ship past its Cockpit's size sheds pieces, and keeps what is left.
  {
    const old = spawnShip(state, "OLDHULL"); old.pieces = defaultHull(old.id); old.landed = ship.landed; old.surface = ship.surface; old.x = ship.x; old.y = ship.y; old.face = ship.face; old.holding = ship.holding; old.pad = ship.pad;
    const tail = old.pieces.filter((q) => q.block === "armor").sort((a, b) => a.x - b.x)[0];
    const why = removePiece(state, old, old.id, tail.id);
    check("a piece of a ship past its Cockpit's size can be deleted", why === null && !old.pieces.some((q) => q.id === tail.id && q.welded && !q.removing), String(why));
  }
}

// Plan 46, the pause switch: a paused machine starts no batch and draws no Power; the message is
// validated (a machine, welded, on a grid the ship may edit) and Resume runs it again.
{
  const { state, base, p } = world(["solar", "furnace"], { "Aluminum ore": 20 }, true);
  allow(base, "Aluminum ore");
  const ship = holdAt(state, spawnFlyer(state, "PAUSER"), p), furnace = machine(base, "furnace"), solar = machine(base, "solar");
  check("pausing armor is refused", act(state, ship, { type: "pause", structure: "tb", id: solar.id, on: true }) === "NOT A MACHINE");
  const far = spawnFlyer(state, "FAR"); far.x += 50000;
  check("pausing a machine out of reach is refused", act(state, far, { type: "pause", structure: "tb", id: furnace.id, on: true }) === "NOT NEAR THAT STRUCTURE");
  check("pausing the Furnace is accepted", act(state, ship, { type: "pause", structure: "tb", id: furnace.id, on: true }) === null && furnace.paused === true);
  run(state, 10);
  check("a paused Furnace starts no batch and draws no Power", !base.items["Aluminum ingot"] && !furnace.batch && base.power.demand === 0 && !furnace.dark, JSON.stringify(base.power));
  check("resuming it is accepted", act(state, ship, { type: "pause", structure: "tb", id: furnace.id, on: false }) === null && !furnace.paused);
  run(state, 20.1);
  check("a resumed Furnace refines again", base.items["Aluminum ingot"] === 2 && base.power.demand === 1, JSON.stringify(base.items));
  const kit = ship.pieces.find((q) => q.block === "cockpit");
  check("the Crucible on the ship's own grid can be paused", act(state, ship, { type: "pause", structure: ship.id, id: kit.id, on: true }) === null && kit.paused === true);
}

// Plan 46: yields and times.
{
  const { state, base } = world(["solar", "furnace"], { "Aluminum ore": 20 });
  allow(base, "Aluminum ore");
  run(state, 99.9);
  const early = base.items["Aluminum ingot"] ?? 0;
  run(state, 0.15);
  check("a Furnace with Power turns 20 Aluminum ore into 10 Aluminum ingot in 100 s", base.items["Aluminum ingot"] === 10 && !base.items["Aluminum ore"] && early === 9, `${early} at 99.9 s`);
}
{
  // A Refinery is stage 4, so its base needs a Computer Mk.4 (plan 36), which draws 8 U/s beside the Refinery's 4.
  const { state, base } = world(["solar", "solar", "solar", "solar", "solar", "solar", "solar", "solar", "solar", "solar", "solar", "solar", "storage", "refinery"], { "Aluminum ore": 21 });
  allow(base, "Aluminum ore");
  machine(base, "computer").block = "computer4";
  run(state, 41.9);
  const early = base.items["Aluminum ingot"] ?? 0;
  run(state, 0.15);
  check("a Refinery makes 14 Aluminum ingot from 21 Aluminum ore in 42 s", base.items["Aluminum ingot"] === 14 && !base.items["Aluminum ore"] && early === 12, `${early} at 41.9 s`);
}
{
  const { state } = world([]);
  const ship = spawnFlyer(state, "CRUCIBLE");
  ship.x += 20000; ship.items = { "Aluminum ore": 3, Carbon: 6 }; allow(ship, "Aluminum ore");
  waitFor(ship, "battery"); // plan 72: the Crucible refines only what something waits on, here a frame's Aluminum ingot
  run(state, 9.9);
  const early = ship.items["Aluminum ingot"] ?? 0;
  run(state, 0.15);
  check("the Crucible makes 1 Aluminum ingot from 3 Aluminum ore in 10 s with no Power", ship.items["Aluminum ingot"] === 1 && !ship.items["Aluminum ore"] && early === 0 && !ship.pieces.some((q) => q.block === "solar"));
}
{
  const { state } = world([]);
  const ship = spawnFlyer(state, "REGO");
  ship.x += 20000; ship.items = { Regolith: 8, Scrap: 1, Carbon: 6 }; allow(ship, "Regolith", "Scrap");
  waitFor(ship, "battery", 3);
  run(state, 30.1);
  check("Regolith refines 4 to 1 and Scrap 1 to 1 in the Crucible", ship.items["Aluminum ingot"] === 3 && !ship.items.Regolith && !ship.items.Scrap, JSON.stringify(ship.items));
}
// Emergency fuel (plan 46, The Crucible): a ship nearly dry makes Carbon from the raw it holds most of.
{
  const { state } = world([]);
  const ship = spawnFlyer(state, "DRY");
  // Antigravity fields, which burn Carbon: the Crucible makes no Propellant, so a Launch-thruster ship would wait.
  ship.pieces = defaultHull(ship.id, "flightThruster");
  ship.x += 20000; ship.items = { "Zinc ore": 9, Clay: 1 };
  run(state, 20.1);
  check("a Crucible whose ship is out of fuel makes Carbon from 3 of its commonest raw at a time, up to 2", ship.items.Carbon === 2 && ship.items["Zinc ore"] === 3 && ship.items.Clay === 1, JSON.stringify(ship.items));
  const fed = spawnFlyer(state, "FED");
  fed.x = ship.x; fed.items = { "Zinc ore": 6, Carbon: 6 };
  run(state, 10.1);
  check("with its fuel reserve aboard the Crucible leaves ore it does not refine alone", fed.items["Zinc ore"] === 6 && fed.items.Carbon === 6, JSON.stringify(fed.items));
}
{
  // The Alembic is stage 2, so its base runs a Computer Mk.2 (plan 50), which draws 2 U/s beside the Alembic's 2.
  const { state, base } = world(["solar", "solar", "solar", "solar", "storage", "alembic"], { "Iron ingot": 12, Carbon: 12 });
  machine(base, "computer").block = "computer2";
  // A lab makes nothing until a recipe is set on it (plan 64): Steel is set on this Alembic.
  machine(base, "alembic").recipes = ["Steel"];
  run(state, 200);
  check("an Alembic with Steel set, 12 Iron ingot and 12 Carbon stops at 10 Steel", base.items.Steel === 10 && base.items["Iron ingot"] === 2 && base.items.Carbon === 2, JSON.stringify(base.items));
}
{
  const { state, base } = world(["solar", "furnace"], { "Aluminum ore": 4 });
  allow(base, "Aluminum ore");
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
  // A Computer Mk.2 (2 U/s) for the stage 2 Alembic, on two more panels, so the Furnace and Alembic still share one.
  const { state, base } = world(["solar", "solar", "solar", "storage", "furnace", "alembic"], { "Aluminum ore": 40, "Iron ingot": 5, Carbon: 5 });
  allow(base, "Aluminum ore");
  machine(base, "computer").block = "computer2";
  machine(base, "alembic").recipes = ["Steel"];
  run(state, 22);
  const furnace = machine(base, "furnace"), lab = machine(base, "alembic");
  check("Solar 1 runs the Furnace; the Alembic, welded last, is dark", !furnace.dark && lab.dark && base.items["Aluminum ingot"] === 2 && !base.items.Steel, `POWER ${base.power.supply}/${base.power.demand}`);
  base.pieces.push(piece("battery", 9, "cube", { charge: 50 }));
  run(state, 24.5);
  check("with a Battery at 50 U both run for 25 s", !furnace.dark && !lab.dark, `stored ${base.power.stored.toFixed(1)}`);
  run(state, 1);
  check("then the Alembic goes dark", lab.dark && !furnace.dark && base.power.stored < 0.5);
}
{
  const fuel = { Coal: 10 }, gen = piece("generator", 0), drills = [piece("drill", 1), piece("drill", 2)];
  const grid = { light: 0, members: [{ pieces: [gen, ...drills], reach: [], outs: [], mining: true, name: "G" }], fuel: [fuel] };
  let minute = null, lastLit = 0;
  for (let t = 1; t <= 1220; t++) { tickGrid(grid, 1); if (t === 121) minute = fuel.Coal ?? 0; if (!drills[0].dark) lastLit = t; }
  check("a Generator supplying 2 U/s burns one Coal every two minutes and runs dry in 20 minutes", minute === 8 && lastLit === 1200 && !fuel.Coal, `coal ${minute} at 121 s, last lit at ${lastLit} s`);
}
{
  // Plan 46, Coal: the Generator takes Coal before Carbon, and a Carbon lasts twice a Coal.
  const fuel = { Coal: 1, Carbon: 1 }, gen = piece("generator", 0), drills = [piece("drill", 1), piece("drill", 2)];
  const grid = { light: 0, members: [{ pieces: [gen, ...drills], reach: [], outs: [], mining: true, name: "G" }], fuel: [fuel] };
  let first = null, lastLit = 0;
  for (let t = 1; t <= 400; t++) { tickGrid(grid, 1); if (t === 1) first = { ...fuel }; if (!drills[0].dark) lastLit = t; }
  check("a Generator burns its Coal first, then its Carbon for twice as long", !first.Coal && first.Carbon === 1 && lastLit === 360 && !fuel.Carbon, `${JSON.stringify(first)} last lit at ${lastLit} s`);
}
{
  const { state, base } = world(["solar"]);
  base.pieces.push(piece("pad", 5, "flat"));
  const ship = spawnFlyer(state, "DOCKED");
  ship.pad = { structure: base.id, piece: base.pieces.at(-1).id };
  ship.pieces.push({ ...piece("furnace", 5), y: 5, z: 2 });
  ship.items = { "Aluminum ore": 2, Carbon: 6 }; allow(ship, "Aluminum ore");
  run(state, 10.1);
  check("a ship docked at a base with a Solar panel runs its own Furnace on the base's Power", ship.items["Aluminum ingot"] === 1 && !ship.items["Aluminum ore"], JSON.stringify(ship.items));
}

// Building the ship beside a base (not docked) draws on the base's pool after the cargo.
{
  const state = createWorld("beside", Date.now()), ship = spawnFlyer(state, "BESIDE");
  const cube = (id, x, y, block) => ({ id, x, y, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
  const [p, q] = state.sectors[state.galaxy.home].planets;
  holdAt(state, ship, p); ship.items = {};
  check("a base is founded where the ship holds", found(state, ship) === null);
  const base = state.structures.at(-1); base.items = { Stone: 1 };
  const free = [0, 1, 2, 3, 4, 5].flatMap((x) => [0, 1, 2, 3, 4, 5].map((y) => [x, y])).filter(([x, y]) => !ship.pieces.some((r) => r.x === x && r.y === y && r.z === 0) && ship.pieces.some((r) => Math.abs(r.x - x) + Math.abs(r.y - y) === 1 && r.z === 0));
  check("the ship is not docked", !ship.pad);
  check("a Light armor frame goes on the ship", placePiece(state, ship, ship.id, cube("bf1", free[0][0], free[0][1], "armor")) === null);
  check("its weld is paid from the base beside it", weldPiece(state, ship, ship.id, "bf1") === null && !totalOf(base.items) && ship.pieces.find((r) => r.id === "bf1").welded, JSON.stringify(base.items));
  check("grinding it refunds the cargo first", removePiece(state, ship, ship.id, "bf1") === null && ship.items.Stone === 1, JSON.stringify(ship.items));
  ship.items = {}; base.items = { Stone: 1 };
  holdAt(state, ship, q);
  check("away from the base, a Light armor frame still goes on", placePiece(state, ship, ship.id, cube("bf2", free[0][0], free[0][1], "armor")) === null);
  check("away from the base, its weld is refused for want of materials", weldPiece(state, ship, ship.id, "bf2")?.startsWith("NEED") && base.items.Stone === 1);
}

// Plan 47: costs, unlocks, grinding, capacity, the Cockpit and Thruster rules.
{
  const state = createWorld("blocks", Date.now()), ship = spawnShip(state, "BUILDER");
  const cube = (id, x, block) => ({ id, x, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
  check("a rover holds 20: a Cockpit and a Cargo", shipCap(ship) === 20);
  holdAt(state, ship, state.sectors[state.galaxy.home].planets[0]); ship.items = {};
  const b = found(state, ship) === null ? state.structures.at(-1) : null, id = b?.id;
  check("a new base holds 20", !!b && structureCapacity(b) === 20);
  check("a Battery is locked until learned", placePiece(state, ship, id, cube("b1", 0, "battery")) === "LEARN BATTERY: 300 DATA");
  check("a Furnace frame is placed for free", placePiece(state, ship, id, cube("f1", 0, "furnace")) === null);
  ship.items = { Stone: 3 };
  check("the weld names the first missing material", weldPiece(state, ship, id, "f1") === "NEED 2 CERAMIC, HAVE 0");
  ship.items = { Stone: 3, Ceramic: 2 };
  check("the weld spends the Furnace's cost from the cargo", weldPiece(state, ship, id, "f1") === null && cargoOf(ship) === 0);
  state.crews[0].data = 300;
  check("learning the Battery spends 300 Data and opens it", learn(state, ship, "battery") === null && state.crews[0].data === 0 && (researchNow(state, state.crews[0]), placePiece(state, ship, id, cube("b1", 1, "battery")) === null));
  check("learning it again is refused", learn(state, ship, "battery") === "ALREADY KNOWN" && learn(state, ship, "alembic") === "NEEDS 300 DATA" && learn(state, ship, "nope") === "UNKNOWN BLOCK");
  check("grinding the Furnace returns 3 Stone and 2 Ceramic", removePiece(state, ship, id, "f1") === null && ship.items.Stone === 3 && ship.items.Ceramic === 2);
  check("a Cockpit is refused on a base", placePiece(state, ship, id, cube("c1", 2, "cockpit")) === "ONLY ON A SHIP");
  ship.pieces = (await import("../client/sim/index.js")).defaultHull(ship.id);
  check("a Storage is refused on a ship", placePiece(state, ship, ship.id, { ...cube("s1", 0, "storage"), y: 0, z: 2 }) === "NOT ON A SHIP");
  check("a Thruster must be a slope", placePiece(state, ship, ship.id, { ...cube("t1", 0, "thruster"), z: 2 }) === "BAD PIECE");
  const cockpit = ship.pieces.find((q) => q.block === "cockpit");
  check("the ship's last Cockpit cannot be ground", removePiece(state, ship, ship.id, cockpit.id) === "THE COCKPIT STAYS" && ship.pieces.includes(cockpit));
  for (const q of ship.pieces.filter((q) => q.block === "thruster")) removePiece(state, ship, ship.id, q.id);
  const p = state.sectors[state.galaxy.home].planets[0];
  check("a ship whose Thrusters are all ground is refused Go with NO ANTIGRAVITY FIELD", act(state, ship, { type: "order", kind: "go", target: p.id }) === "NO ANTIGRAVITY FIELD");
  check("and the stick", act(state, ship, { type: "pilot", on: true, turn: 0, thrust: 1 }) === "NO ANTIGRAVITY FIELD");
  ship.items = {};
  const base = { id: "tb2", name: "STORE", planet: null, plane: "space", x: 0, y: 0, by: "", pieces: [piece("storage", 0)], items: {}, foundedAt: 0, lastPad: {} };
  check("a Storage raises a base's capacity by 50", structureCapacity(base) === 70);
}

// Plan 47, Moving old worlds: a v4 state loads with its ships flying and inventories intact.
{
  const state = createWorld("old", Date.now()), ship = spawnFlyer(state, "OLDTIMER"), p = state.sectors[state.galaxy.home].planets[1];
  act(state, ship, { type: "order", kind: "go", target: p.id });
  run(state, 5);
  const v4 = structuredClone(state);
  v4.v = 4; delete v4.unlocked; delete v4.crews; delete v4.defaultCrew; for (const q of v4.ships) delete q.crew;
  const old = v4.ships[0];
  old.cargo = 6; old.hold = { Ore: 3, Lithium: 2, Scrap: 1 }; delete old.items;
  for (const q of old.pieces) delete q.block;
  old.pieces = old.pieces.filter((q) => q.color !== PIECE_COLORS[1]);
  v4.structures.push({ id: "t99", name: "OLD ORBIT", planet: p.id, plane: "space", x: 0, y: 0, by: "OLDTIMER", pool: 4, foundedAt: 0, lastPad: {}, pieces: [{ id: "x1", x: 1, y: 1, z: 0, kind: "extractor", dir: "", profile: "straight", color: PIECE_COLORS[1], welded: true, by: "OLDTIMER", acc: 0.9 }, { id: "x2", x: 3, y: 1, z: 0, kind: "pad", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "OLDTIMER" }] });
  v4.ore.push({ id: "o1", planet: p.id, angle: 0, r0: p.radius * 1.5, born: v4.t });
  upgradeState(v4);
  const s = v4.ships[0], before = { x: s.x, y: s.y };
  check("the state is current with the default crew knowing the starter set only", v4.v === CURRENT_V && v4.unlocked === undefined && v4.crews.length === 1 && !v4.crews[0].known.includes("battery"), `${v4.unlocked} ${v4.crews?.length}`);
  check("cargo by kind: Ore is Regolith, Lithium the ore, Scrap stays, and the starter fuel added", s.items.Regolith === 3 && s.items["Lithium ore"] === 2 && s.items.Scrap === 1 && s.items.Carbon === 6 && totalOf(s.items) === 12);
  check("a base's pool is Regolith", v4.structures.find((q) => q.id === "t99").items.Regolith === 4);
  check("a ship without a cyan cube gets a Cockpit; its peach slopes are Thrusters", s.pieces.filter((q) => q.block === "cockpit").length === 1 && s.pieces.filter((q) => q.block === "thruster").length === 2);
  { const t99 = v4.structures.find((q) => q.id === "t99"); check("pads and extractors keep working as blocks", t99.pieces.filter((q) => q.block === "pad" && q.kind === "flat").length === 1 && t99.pieces.some((q) => q.block === "extractor")); }
  run(v4, 5);
  check("the ship keeps flying its order", s.order && Math.hypot(s.x - before.x, s.y - before.y) > 100, s.order?.exe);
  check("the old loose chunk is Regolith", v4.ore.find((o) => o.id === "o1")?.kind === "Regolith");
  run(v4, 30);
  check("the old Extractor spills the planet's primary ore", v4.ore.some((o) => o.id !== "o1" && o.planet === p.id && o.kind && o.kind !== "Regolith"));
}

// Away time: machines and fuel over an hour, and the log names the machine that went dark.
{
  const { state, base } = world(["generator", "storage", "storage", "furnace"], { Coal: 1, "Aluminum ore": 100 });
  allow(base, "Aluminum ore");
  const lines = fastForward(state, 3600);
  const dark = lines.find((l) => l.includes("WENT DARK"));
  check("an hour away burns the Coal and names the Furnace that went dark", !base.items.Coal && base.items["Aluminum ingot"] === 24 && !!dark, dark);
}

{
  // v5 to v6: the metals' old ore and material names become "<metal> ore" and "<metal> ingot".
  const state = createWorld("names", Date.now()), ship = spawnShip(state, "RENAMED");
  const v5 = JSON.parse(JSON.stringify(state)); v5.v = 5;
  v5.ships[0].items = { Laterite: 2, Iron: 3, "Lithium ore": 1, Lithium: 4, Clay: 1 };
  v5.structures[0].items = { Hematite: 5, Steel: 1 };
  upgradeState(v5);
  const it = v5.ships[0].items, pool = v5.structures[0].items;
  check("v6 renames the metals by kind", v5.v === CURRENT_V && it["Aluminum ore"] === 2 && it["Iron ingot"] === 3 && it["Lithium ore"] === 1 && it["Lithium ingot"] === 4 && it.Clay === 1 && !it.Laterite && pool["Iron ore"] === 5 && pool.Steel === 1, JSON.stringify([it, pool]));
}

// Plan 50: one core per grid, the core stays, every base has one, no core no automation.
{
  const state = createWorld("core", Date.now()), ship = spawnFlyer(state, "CORE");
  const cores = (pieces, block) => pieces.filter((q) => q.welded && q.block === block);
  check("a new world has no Computer of its own: only its NPC bases'", state.structures.every((s) => s.id.startsWith("npc-")));
  const cube = (id, x, y, block) => ({ id, x, y, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
  ship.items = {};
  const p = state.sectors[state.galaxy.home].planets[0];
  holdAt(state, ship, p);
  check("a founded base has one welded Computer, free", found(state, ship) === null && cores(state.structures.at(-1).pieces, "computer").length === 1 && !Object.keys(ship.items).length);
  const hub = state.structures.at(-1), id = hub.id;
  const pool = JSON.stringify(hub.items), old = cores(hub.pieces, "computer")[0];
  check("placing a second Computer deletes the first and welds the new from its resources", placePiece(state, ship, id, cube("c2", 0, 0, "computer")) === null && hub.pieces.find((q) => q.id === "c2").welded && cores(hub.pieces, "computer").length === 1 && cores(hub.pieces, "computer")[0].id === "c2" && !hub.pieces.includes(old) && JSON.stringify(hub.items) === pool && !Object.keys(ship.items).length);
  check("grinding the last Computer is refused", removePiece(state, ship, id, "c2") === "THE COMPUTER STAYS" && hub.pieces.some((q) => q.id === "c2"));
  check("a Computer is refused on a ship", placePiece(state, ship, ship.id, { ...cube("c3", 0, 0, "computer"), z: 2 }) === "NOT ON A SHIP");
  const cockpit = cores(ship.pieces, "cockpit")[0], free = [0, 1, 2, 3, 4, 5].flatMap((x) => [0, 1, 2, 3, 4, 5].map((y) => [x, y])).find(([x, y]) => !ship.pieces.some((q) => q.x === x && q.y === y && q.z === 0) && !sizeReason(ship.pieces, { x, y, z: 0 }, "cockpit"));
  check("placing a second Cockpit deletes the first and welds the new from its resources", placePiece(state, ship, ship.id, cube("k2", free[0], free[1], "cockpit")) === null && ship.pieces.find((q) => q.id === "k2").welded && cores(ship.pieces, "cockpit").length === 1 && !ship.pieces.includes(cockpit) && !Object.keys(ship.items).length);
  check("grinding the last Cockpit is refused", removePiece(state, ship, ship.id, "k2") === "THE COCKPIT STAYS");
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
  const { state, base, p } = world(["solar", "furnace", "pad"], { "Aluminum ore": 20 }, true);
  allow(base, "Aluminum ore");
  const pad = machine(base, "pad"); pad.kind = "flat"; pad.x = 8;
  base.pieces = base.pieces.filter((q) => q.block !== "computer");
  run(state, 10.1);
  check("a base with no Computer runs no machine", !base.items["Aluminum ingot"] && !machine(base, "furnace").batch, JSON.stringify(base.items));
  const ship = holdAt(state, spawnFlyer(state, "NOCORE"), p);
  check("and refuses a dock with NO COMPUTER", canDock(state, ship) === "NO COMPUTER" && dock(state, ship) === "NO COMPUTER" && !ship.pad);
}

console.log(failures ? `${failures} failure(s)` : "every materials, blocks and power test passes");
process.exitCode = failures ? 1 : 0;
