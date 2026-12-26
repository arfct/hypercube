// A lab makes nothing until a recipe is set on that machine (plan 64, Proposed 4 and the owner's
// decision on it), headless: an Alembic left running beside a pool of stage 2 metals keeps them,
// with a frame placed or a ship that burns Propellant or not; a recipe set on it is made up to the
// reserve and nothing else is; the setting is one machine's, a ship message validated like pause;
// a world saved before the rule loads with every lab unset. Usage: node scripts/lab-path.mjs (after npm run build:sim)
import { allow } from "./lib/waits.mjs";
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, step, act, blockOf, knowAll, planetAt, machineStatus, recipeRows, DT, PIECE_COLORS, LAB_RESERVE, RECIPES } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
let seq = 0;
const piece = (block, x, y = 0, extra = {}) => ({ id: `p${seq++}`, x: x % 12, y: y + Math.floor(x / 12), z: 0, kind: block === "pad" ? "flat" : "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });
const frame = (block, x, y = 6) => ({ id: `f${seq++}`, x, y, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
const COMPOSITES = [...new Set(RECIPES.map((c) => c.name))];
const made = (base) => Object.fromEntries(COMPOSITES.filter((c) => base.items[c]).map((c) => [c, base.items[c]]));

// A Mk.2 base in a planet's space with Generators, Storage and a lab, and one ship of its crew
// holding beside it: a flyer on Launch thrusters Mk2 (it burns Propellant), or the same hull with
// its thrusters off, which burns nothing.
const START = { Coal: 90, Carbon: 40, Glass: 20, "Lead ingot": 20, "Iron ingot": 40, "Aluminum ingot": 20, "Copper ingot": 30, Resin: 20 };
function world({ lab = "alembic", core = "computer2", flies = true, items = START } = {}) {
  const state = createWorld("lab", 0), sec = state.sectors[state.galaxy.home];
  const p = sec.planets[0]; // not the outermost, where the depot holds
  const ship = spawnFlyer(state, "ALPHA"), { pos, vel } = planetAt(p, state.t);
  Object.assign(ship, { holding: p.id, x: pos.x + p.radius * 2, y: pos.y, vx: vel.x, vy: vel.y });
  if (!flies) ship.pieces = ship.pieces.filter((q) => !blockOf(q.block).burns);
  knowAll(state);
  const blocks = [core, "generator", "generator", "generator", lab, ...Array(8).fill("storage")];
  const base = { id: "tb", name: "TEST BASE", planet: p.id, plane: "space", x: 0, y: 0, by: "ALPHA", pieces: [...blocks.map((b, i) => piece(b, i)), piece("pad", 0, 3), piece("pad", 2, 3)], items: { ...items }, foundedAt: 0, lastPad: {}, access: { crew: ship.crew.crewId, members: {}, open: true } };
  state.structures.push(base);
  return { state, base, ship, lab: base.pieces.find((q) => q.block === lab) };
}
const kept = (base, names, from = START) => names.every((n) => (base.items[n] || 0) === (from[n] || 0));
const METALS = ["Lead ingot", "Aluminum ingot", "Copper ingot", "Iron ingot", "Glass"];

// 1. Thirty minutes untouched: nothing made, whatever stands by.
{
  const { state, base, ship, lab } = world();
  const f = frame("refinery", 3); // costs Steel
  check("a Refinery frame is laid on the base", act(state, ship, { type: "place", structure: base.id, piece: f }) === null);
  run(state, 1800);
  check("an Alembic with no recipe set, left 30 minutes beside a frame that costs Steel and a ship that burns Propellant, makes nothing", !Object.keys(made(base)).length, JSON.stringify(made(base)));
  check("the pool keeps its Lead, Aluminum, Copper, Iron, Glass, Resin and Carbon", kept(base, [...METALS, "Resin", "Carbon"]), JSON.stringify(base.items));
  const st = machineStatus(state, base, lab), rows = recipeRows(state, base, lab);
  check("its status says so, and every recipe of its reads unset", st.state === "unset" && st.text === "NO RECIPE SET" && rows.length >= 4 && rows.every((r) => !r.on), `${st.text}; ${rows.map((r) => r.name).join(", ")}`);
  check("it draws no Power while unset", base.power.demand === blockOf("computer2").draws, `${base.power.demand}`);
}

// 2. A recipe set: made up to the reserve, and nothing else.
{
  const { state, base, ship, lab } = world();
  const furnace = piece("furnace", 30); base.pieces.push(furnace);
  const send = (m) => act(state, ship, { type: "recipe", structure: base.id, ...m });
  check("setting is refused for a piece that is not there", send({ id: "nope", recipe: "Alloy", on: true }) === "NO SUCH PIECE");
  check("for a machine that is not a lab", send({ id: furnace.id, recipe: "Alloy", on: true }) === "NOT A LAB");
  check("for a recipe the machine does not make (Quintessence is the Fabricator's), or none", send({ id: lab.id, recipe: "Quintessence", on: true }) === "NOT A RECIPE OF THE ALEMBIC" && send({ id: lab.id, recipe: "Nonsense", on: true }) === "NOT A RECIPE OF THE ALEMBIC" && send({ id: lab.id, on: true }) === "NOT A RECIPE OF THE ALEMBIC");
  check("for a base that is not there", act(state, ship, { type: "recipe", structure: "zz", id: lab.id, recipe: "Alloy", on: true }) === "NO SUCH STRUCTURE");
  { const frameLab = frame("alembic", 5); act(state, ship, { type: "place", structure: base.id, piece: frameLab }); check("for a lab not welded yet", send({ id: frameLab.id, recipe: "Alloy", on: true }) === "NOT WELDED YET"); act(state, ship, { type: "remove", structure: base.id, id: frameLab.id }); }
  check("a refused setting changes nothing", lab.recipes === undefined);
  check("Alloy is set on the Alembic, once however often it is sent", send({ id: lab.id, recipe: "Alloy", on: true }) === null && send({ id: lab.id, recipe: "Alloy", on: true }) === null && JSON.stringify(lab.recipes) === '["Alloy"]');
  run(state, 1800);
  check(`set, Alloy is made up to the reserve of ${LAB_RESERVE} and nothing else is`, JSON.stringify(made(base)) === JSON.stringify({ Alloy: LAB_RESERVE }) && base.items["Aluminum ingot"] === START["Aluminum ingot"] - LAB_RESERVE && kept(base, ["Lead ingot", "Iron ingot", "Glass", "Resin"]), JSON.stringify(base.items)); // (the Furnace beside it turns Coal into Carbon)
  const row = recipeRows(state, base, lab).find((r) => r.name === "Alloy"), st = machineStatus(state, base, lab);
  check("its row reads set with 10 of 10, and its status stocked", row.on && row.have === LAB_RESERVE && row.upTo === LAB_RESERVE && st.state === "stocked", st.text);
  check("it is unset again", send({ id: lab.id, recipe: "Alloy", on: false }) === null && lab.recipes === undefined);
  base.items.Alloy = 2; run(state, 300);
  check("unset, no more is made", base.items.Alloy === 2, JSON.stringify(made(base)));
  // The setting is one machine's: a second Alembic keeps its own.
  const second = piece("alembic", 31); base.pieces.push(second);
  send({ id: second.id, recipe: "Steel", on: true });
  check("the setting is one machine's: Steel set on a second Alembic is not set on the first", !recipeRows(state, base, lab).find((r) => r.name === "Steel").on && recipeRows(state, base, second).find((r) => r.name === "Steel").on && lab.recipes === undefined);
  run(state, 600);
  check("and only the second makes it", base.items.Steel === LAB_RESERVE && base.items.Alloy === 2, JSON.stringify(made(base)));
}

// 3. A recipe that takes another: Gold alone waits on Vitriol; with both set, Gold is made.
{
  const { state, base, ship, lab } = world();
  const send = (recipe) => act(state, ship, { type: "recipe", structure: base.id, id: lab.id, recipe, on: true });
  send("Gold"); run(state, 300);
  const st = machineStatus(state, base, lab);
  check("Gold set alone makes nothing and waits on Vitriol", !Object.keys(made(base)).length && st.state === "waiting" && st.text === "WAITING ON VITRIOL FOR GOLD", st.text);
  send("Vitriol"); run(state, 1800);
  check(`with Vitriol set too: ${LAB_RESERVE} Gold, and Vitriol up to its reserve`, base.items.Gold === LAB_RESERVE && base.items.Vitriol === LAB_RESERVE && base.items["Lead ingot"] === START["Lead ingot"] - LAB_RESERVE, JSON.stringify(made(base)));
}

// 4. The Fabricator: the same rule, its Titanium refine included.
{
  const { state, base, ship, lab } = world({ lab: "fabricator", core: "computer3", items: { ...START, "Titanium ore": 6, Vitriol: 6 } });
  run(state, 600);
  check("a Fabricator with no recipe set leaves Titanium ore and Vitriol alone", base.items["Titanium ore"] === 6 && base.items.Vitriol === 6 && !base.items["Titanium ingot"], JSON.stringify(base.items));
  check("Titanium ingot is set on it", act(state, ship, { type: "recipe", structure: base.id, id: lab.id, recipe: "Titanium ingot", on: true }) === null, String(recipeRows(state, base, lab).map((r) => r.name)));
  run(state, 600);
  check("and it then refines the ore", base.items["Titanium ingot"] === 6 && !base.items["Titanium ore"], JSON.stringify(base.items));
}

// 5. A world saved before the rule holds no recipes on any piece (the field is new, and absent is
// unset: no migration, the state version stays): its labs make nothing more, and a batch under way finishes.
{
  const { state, base, lab } = world();
  lab.batch = { out: "Steel", n: 1, left: 3 };
  const loaded = JSON.parse(JSON.stringify(state)), b = loaded.structures.find((s) => s.id === base.id), l = b.pieces.find((q) => q.id === lab.id);
  check("a saved world's lab has no recipe set, at the same state version", !("recipes" in l) && loaded.v === state.v && !!l.batch);
  run(loaded, 1800);
  check("the batch it was making finishes, and it then makes nothing more", b.items.Steel === 1 && Object.keys(made(b)).length === 1 && machineStatus(loaded, b, l).state === "unset", JSON.stringify(made(b)));
}

// 6. A docked ship's Crucible draws on the base's stock (the owner's decision on issue 177): docked, it
// refines the base's raw into the ship's cargo; beside the base and not docked, it does not.
{
  const { state, base, ship } = world({ flies: false, items: { Clay: 9 } });
  allow(base, "Clay");
  ship.items = {};
  run(state, 120);
  check("a ship holding beside the base, not docked, leaves the base's Clay alone", base.items.Clay === 9 && !ship.items.Ceramic, JSON.stringify([base.items, ship.items]));
  ship.pad = { structure: base.id, piece: base.pieces.find((q) => q.block === "pad").id };
  // Plan 72, Decision 2a: the Crucible refines what something waits on, here three Antigravity field frames' Ceramic.
  for (let i = 0; i < 3; i++) ship.pieces.push({ id: `wait${i}`, x: 12, y: 12 - i, z: 2, kind: "slope", dir: "W", orient: 0, profile: "straight", color: "", welded: false, by: ship.name, block: "thruster" });
  run(state, 150);
  check("docked, it refines the base's Clay into the ship's cargo", !base.items.Clay && ship.items.Ceramic === 3, JSON.stringify([base.items, ship.items]));
}

// The Computer's panel: a lab's pause row says what the lab is doing, not only what its switch says.
{
  const { pauseRowText, recipesLine } = await import("../client/recipes.js");
  const lab = { block: "alembic", welded: true }, kit = { block: "cockpit", welded: true };
  check("an unset lab's pause row reads NO RECIPE SET, not RUNNING", pauseRowText(lab) === "NO RECIPE SET" && recipesLine(lab) === "NO RECIPE SET", pauseRowText(lab));
  check("with a recipe set it reads RUNNING; paused and dark come first", pauseRowText({ ...lab, recipes: ["Steel"] }) === "RUNNING" && pauseRowText({ ...lab, paused: true }) === "PAUSED" && pauseRowText({ ...lab, recipes: ["Steel"], dark: true }) === "DARK");
  check("a machine that is not a lab reads RUNNING with no recipe", pauseRowText(kit) === "RUNNING", pauseRowText(kit));
}

// The inspect panel and the progress bar (issue #184): progress is the batch against its machine's
// seconds, a Condenser's accumulator against 60 s; the recipe is the batch's, else a lab's first set one.
{
  const { machineProgress, machineRecipe } = await import("../client/sim/index.js");
  check("a Furnace 4 s into its 10 s batch is 0.4 through", Math.abs(machineProgress({ block: "furnace", welded: true, batch: { out: "Iron ingot", n: 1, left: 6 } }) - 0.4) < 1e-9);
  check("no batch, no progress; a Condenser at 30 s is half way", machineProgress({ block: "furnace", welded: true }) === null && machineProgress({ block: "condenser", welded: true, acc: 30 }) === 0.5);
  const lab = machineRecipe({ block: "alembic", welded: true, recipes: ["Vitriol"] }), ref = machineRecipe({ block: "furnace", welded: true, batch: { out: "Iron ingot", n: 1, left: 3 } });
  check("an Alembic set to Vitriol shows Glass + Carbon -> Vitriol", JSON.stringify(lab) === JSON.stringify({ inputs: ["Glass", "Carbon"], out: "Vitriol" }), JSON.stringify(lab));
  check("a Furnace making Iron ingot shows its raw -> Iron ingot", ref?.out === "Iron ingot" && ref.inputs.length === 1, JSON.stringify(ref));
  check("an unset lab makes nothing", machineRecipe({ block: "alembic", welded: true }) === null);
}

console.log(failures ? `\n${failures} FAILED` : "\nok   a lab makes only the recipes set on it");
process.exit(failures ? 1 : 0);
