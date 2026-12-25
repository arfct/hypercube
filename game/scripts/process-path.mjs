// The process switch on an inventory's row (issue #274): off by default, set per raw and per inventory
// through act(), and what refiners, labs, the emergency fuel, the status line and the guide make of it.
// Usage: node scripts/process-path.mjs
import * as S from "../client/sim/index.js";
import { waitFor } from "./lib/waits.mjs";

let failures = 0;
const check = (label, ok, extra = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); };
const run = (state, seconds) => { for (let n = Math.round(seconds / S.DT); n > 0; n--) S.step(state, S.DT); };
const piece = (id, block, x, kind = "cube") => ({ id, x, y: 0, z: 0, kind, dir: "", profile: "straight", color: S.PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: 0 });
// A rover with its goals done, at a base of its own with a Furnace on six Solar panels.
function world() {
  const state = S.createWorld("process", 0), ship = S.spawnShip(state, "ALPHA");
  run(state, 1);
  const why = S.act(state, ship, { type: "found" }), base = state.structures.at(-1);
  if (why) throw new Error(why);
  state.goals.tracks[ship.id] = Object.fromEntries(S.GOALS.map((g) => [g.id, 0]));
  base.pieces.push(piece("f1", "furnace", 3), ...[4, 5, 6, 7, 8, 9].map((x) => piece(`s${x}`, "solar", x, "flat")));
  ship.items = {}; base.items = {};
  return { state, ship, base, furnace: base.pieces.find((q) => q.id === "f1"), kit: ship.pieces.find((q) => q.block === "cockpit") };
}
const set = (w, structure, item, on) => S.act(w.state, w.ship, { type: "process", structure, item, on });

{
  const w = world(), { state, ship, base, furnace } = w;
  base.items = { Clay: 6, Quartz: 6 };
  run(state, 60);
  check("off by default: a Furnace leaves the pool's raws alone", base.items.Clay === 6 && base.items.Quartz === 6 && !furnace.batch, JSON.stringify(base.items));
  check("and draws no Power for it", !furnace.dark && S.machineStatus(state, base, furnace).state === "off", S.machineStatus(state, base, furnace).text);
  check("turning Clay on is accepted", set(w, base.id, "Clay", true) === null && S.processOn(base, "Clay") && !S.processOn(ship, "Clay"));
  run(state, 60);
  check("Clay refines and Quartz does not", base.items.Ceramic === 3 && !base.items.Clay && base.items.Quartz === 6, JSON.stringify(base.items));
  set(w, base.id, "Quartz", true); run(state, 1);
  check("a batch of Quartz starts", furnace.batch?.out === "Glass");
  set(w, base.id, "Quartz", false); run(state, 60);
  check("turned off mid-batch, that batch finishes and no other starts", base.items.Glass === 1 && base.items.Quartz === 4 && !furnace.batch, JSON.stringify(base.items));
  const away = JSON.stringify(base.items); ship.online = false; S.fastForward(state, 6 * 3600);
  check("away, an off raw is still left alone", JSON.stringify(base.items) === away, JSON.stringify(base.items));
}
{
  const w = world(), { state, ship, base } = w;
  check("an item nothing refines has no switch", set(w, ship.id, "Stone", true) === "NO MACHINE REFINES STONE" && !S.canProcess("Glass"), set(w, ship.id, "Stone", true));
  check("nor one that is not an item", set(w, ship.id, "__proto__", true) === "NO SUCH ITEM");
  check("a base that is not there is refused", typeof set(w, "nope", "Clay", true) === "string", set(w, "nope", "Clay", true));
  const other = S.spawnShip(state, "BRAVO");
  check("another ship's cargo is refused", typeof set(w, other.id, "Clay", true) === "string", set(w, other.id, "Clay", true));
  ship.x += 400000;
  check("a base out of reach is refused", typeof set(w, base.id, "Clay", true) === "string" && !base.process, set(w, base.id, "Clay", true));
}
{
  // Docked, the Crucible reaches cargo and pool, and takes only from the one switched on.
  const w = world(), { state, ship, base, furnace, kit } = w;
  furnace.paused = true; base.pieces.push(piece("pd", "pad", 1, "flat")); ship.pad = { structure: base.id, piece: "pd" };
  waitFor(ship, "solar"); ship.items = { Quartz: 3 }; base.items = { Quartz: 3 };
  set(w, ship.id, "Quartz", true); S.step(state, S.DT);
  check("docked with the cargo's Quartz on and the pool's off, the batch comes out of the cargo", kit.batch?.out === "Glass" && !ship.items.Quartz && base.items.Quartz === 3, JSON.stringify([ship.items, base.items]));
}
{
  const w = world(), { state, ship } = w;
  ship.pieces.push({ id: "th", x: 12, y: 12, z: 2, kind: "slope", dir: "W", orient: 0, profile: "straight", color: "", welded: true, by: "TEST", block: "thruster", weldedAt: 0 });
  ship.x += 400000; ship.items = { Coal: 3 }; run(state, 11);
  check("a dry ship makes its emergency Carbon with every switch off", ship.items.Carbon >= 1, JSON.stringify(ship.items));
}
{
  const w = world(), { state, ship } = w;
  set(w, ship.id, "Clay", true);
  const back = JSON.parse(JSON.stringify(state)); S.upgradeState(back);
  check("the switch is stored with the world", S.processOn(back.ships.find((s) => s.id === ship.id), "Clay"));
}
{
  const state = S.createWorld("process", 0), ship = S.spawnShip(state, "ALPHA");
  run(state, 1); Object.assign(state.goals.tracks[ship.id] ??= {}, { sensor: 0, mine: 0 });
  ship.items = { Clay: 3 };
  const g = S.guideFor(state, ship);
  check("the guide's smelt step says which switch to turn on", g.step === "smelt" && g.act.allow === "Clay" && g.act.text === "Turn on Clay processing", JSON.stringify(g.act));
  S.act(state, ship, { type: "process", structure: ship.id, item: "Clay", on: true });
  check("then waits for the Crucible", S.guideFor(state, ship).act.text === "Wait for the Crucible", S.guideFor(state, ship).act.text);
  run(state, 12);
  check("and the step completes", state.goals.tracks[ship.id].smelt !== undefined && ship.items.Ceramic === 1, JSON.stringify(ship.items));
}
console.log(failures ? `\n${failures} process checks failed` : "\nall process checks passed");
process.exit(failures ? 1 : 0);
