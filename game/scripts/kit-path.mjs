// The Crucible under plan 72, Decision 2a: a ship's Crucible refines only what something waits on (a frame
// in reach short of its cost, the guide's next step, plan 46's emergency fuel), and is otherwise
// idle and says so. And a full hold said aloud (plan 72, bug 9): a machine's output, a figure's load.
// Usage: node scripts/kit-path.mjs
import * as S from "../client/sim/index.js";
import { waitFor, allow } from "./lib/waits.mjs";

let failures = 0;
const check = (label, ok, extra = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); };
const U = S.CELL_UNITS, cell = (v) => Math.floor(v / U);
const run = (state, seconds) => { for (let n = Math.round(seconds / S.DT); n > 0; n--) S.step(state, S.DT); };
// A rover on the home face with every step of the guide done, so the guide asks the Crucible for nothing.
function world(seed = "kit") {
  const state = S.createWorld(seed, 0), ship = S.spawnShip(state, "ALPHA");
  run(state, 1);
  state.goals.tracks[ship.id] = Object.fromEntries(S.GOALS.map((g) => [g.id, 0]));
  return { state, ship, kit: ship.pieces.find((q) => q.block === "cockpit") };
}

// Nothing waiting: Coal aboard is left alone for ten minutes.
{
  const { state, ship, kit } = world();
  ship.items = { Coal: 9, Carbon: 6, Quartz: 6, Clay: 6 };
  check("with nothing waiting, kitWants is empty", Object.keys(S.kitWants(state, ship)).length === 0, JSON.stringify(S.kitWants(state, ship)));
  let started = false;
  for (let n = Math.round(600 / S.DT); n > 0; n--) { S.step(state, S.DT); if (kit.batch) started = true; }
  check("with Coal aboard and nothing waiting, no batch starts in ten minutes", !started && ship.items.Coal === 9 && ship.items.Quartz === 6 && ship.items.Clay === 6 && ship.items.Carbon === 6, JSON.stringify(ship.items));
  const st = S.machineStatus(state, ship, kit);
  check("its status is IDLE: NOTHING WAITS ON IT, with what it could make from the hold, names only", st.state === "idle" && st.text === "IDLE: NOTHING WAITS ON IT" && st.text === S.KIT_IDLE && st.needs.length === 0 && [...st.could].sort().join() === "Carbon,Ceramic,Glass", JSON.stringify(st));
  // The pause switch stays.
  kit.paused = true;
  check("the pause switch stays: a paused Crucible says so", S.machineStatus(state, ship, kit).state === "paused");
}

// A frame short of Glass starts Quartz, makes what the frame is short of, and stops.
{
  const { state, ship, kit } = world();
  ship.items = { Coal: 9, Carbon: 6, Quartz: 12, Clay: 6 }; allow(ship, "Coal", "Quartz", "Clay");
  waitFor(ship, "solar"); // Solar panel: Glass among its cost
  const glass = S.blockOf("solar").cost.Glass ?? 0;
  check("a frame short of Glass is what the Crucible's wants name", glass > 0 && S.kitWants(state, ship).Glass === glass && !S.kitWants(state, ship).Carbon, JSON.stringify(S.kitWants(state, ship)));
  S.step(state, S.DT);
  check("a frame short of Glass starts Quartz", kit.batch?.out === "Glass" && ship.items.Quartz === 9 && ship.items.Coal === 9, JSON.stringify([kit.batch, ship.items]));
  run(state, 200);
  const other = Object.entries(S.blockOf("solar").cost).filter(([k]) => k !== "Glass" && S.RAW_ORDER.some((r) => S.itemOf(r).refinesTo === k)).map(([k]) => k);
  check(`it makes the ${glass} Glass the frame is short of and no more, and leaves the Coal and Clay`, ship.items.Glass === glass && ship.items.Quartz === 12 - 3 * glass && ship.items.Coal === 9 && (other.includes("Ceramic") || ship.items.Clay === 6), JSON.stringify(ship.items));
  // Welded, the frame waits on nothing.
  ship.pieces.find((q) => !q.welded).welded = true; ship.items.Quartz = 6;
  run(state, 30);
  check("the frame welded, the Crucible is idle again", !kit.batch && ship.items.Quartz === 6 && S.machineStatus(state, ship, kit).state === "idle");
}

// A composite in a frame's cost asks for what it is made from.
{
  const { state, ship } = world();
  const comp = S.RECIPES.find((r) => r.inputs.every((i) => S.RAW_ORDER.some((raw) => S.itemOf(raw).refinesTo === i && S.MACHINES.find((m) => m.id === "kit").takes.includes(raw))));
  const block = comp && S.BLOCKS.find((b) => (b.cost[comp.name] ?? 0) > 0 && b.grid !== "base");
  if (block) {
    ship.items = {}; waitFor(ship, block.id);
    const w = S.kitWants(state, ship);
    check(`a frame short of ${comp.name} asks the Crucible for its inputs (${comp.inputs.join(", ")})`, comp.inputs.every((i) => w[i] >= block.cost[comp.name]), JSON.stringify(w));
  } else console.log("ok   (no ship block costs a composite of the Crucible's products: nothing to check)");
}

// Every Cockpit tier has the Crucible: an upgraded ship refines as the Mk.1 does.
for (const block of S.SHIP_CORES) {
  const state = S.createWorld("kit", 0), ship = S.spawnShip(state, "ALPHA"), kit = ship.pieces.find((q) => q.block === "cockpit");
  run(state, 1);
  kit.block = block; ship.items = { Clay: 9, Carbon: 6 }; allow(ship, "Clay");
  run(state, 12);
  check(`${S.blockOf(block).name} has the Crucible and refines`, S.machineOf(block)?.id === "kit" && ship.items.Ceramic >= 1, JSON.stringify(ship.items));
}

// The guide's next step asks too: a new rover's Smelt at the Crucible step refines its first batch, then stops.
{
  const state = S.createWorld("kit", 0), ship = S.spawnShip(state, "ALPHA"), kit = ship.pieces.find((q) => q.block === "cockpit");
  run(state, 1);
  ship.items = { Clay: 9, Carbon: 6 }; allow(ship, "Clay");
  run(state, 12);
  check("a new rover's Crucible smelts once for the Smelt at the Crucible step", ship.items.Ceramic >= 1 && state.goals.tracks[ship.id]?.smelt !== undefined, JSON.stringify(ship.items));
}

// A dry ship still makes Carbon: plan 46's emergency fuel needs no one's asking.
{
  const { state, ship, kit } = world();
  ship.pieces.push({ id: "th", x: 12, y: 12, z: 2, kind: "slope", dir: "W", orient: 0, profile: "straight", color: "", welded: true, by: "TEST", block: "thruster", weldedAt: 0 });
  ship.items = { Coal: 9, Carbon: S.FUEL_LOW };
  run(state, 30);
  check(`with ${S.FUEL_LOW} Carbon aboard a ship with an Antigravity field is not dry: the Coal is left`, !kit.batch && ship.items.Coal === 9, JSON.stringify(ship.items));
  ship.items = { Coal: 9, Carbon: 1 };
  check("dry, with nothing waiting, kitWants is still empty", !S.kitWants(state, ship).Carbon);
  S.step(state, S.DT);
  check("a dry ship still makes Carbon", kit.batch?.out === "Carbon", JSON.stringify([kit.batch, ship.items]));
  run(state, 120);
  check("and stops once it is out of the emergency", ship.items.Carbon >= S.FUEL_LOW && ship.items.Coal > 0 && ship.items.Coal < 9, JSON.stringify(ship.items));
  // A frame also waiting: the fuel comes first (planBatch's order), then the frame's product.
  const w2 = world(), s2 = w2.ship;
  s2.pieces.push({ id: "th", x: 12, y: 11, z: 2, kind: "slope", dir: "W", orient: 0, profile: "straight", color: "", welded: true, by: "TEST", block: "thruster", weldedAt: 0 });
  waitFor(s2, "solar"); s2.items = { Coal: 9, Quartz: 9, Carbon: 0 }; allow(s2, "Quartz");
  S.step(w2.state, S.DT);
  check("dry with a frame also waiting, the fuel is made first", w2.kit.batch?.out === "Carbon", JSON.stringify(w2.kit.batch));
  run(w2.state, 200);
  check("then the frame's Glass", (s2.items.Glass || 0) >= 1, JSON.stringify(s2.items));
}

// A full hold logs one line: a ship docked at its base, its Crucible fed from the base's pool, with no room in either.
{
  const { state, ship, kit } = world("kit-full");
  const why = S.act(state, ship, { type: "found" }), base = state.structures.at(-1);
  state.goals.tracks[ship.id] = Object.fromEntries(S.GOALS.map((g) => [g.id, 0]));
  waitFor(ship, "solar");
  ship.items = { Stone: S.shipCap(ship) }; base.items = { Stone: S.structureCapacity(base) };
  kit.batch = { out: "Glass", n: 1, left: 0.2, took: 0 };
  const line = "ALPHA: CRUCIBLE OUTPUT FULL, 1 GLASS WAITS", count = () => state.log.filter((l) => l === line).length;
  run(state, 30);
  check(`a full hold logs one line: ${line}`, why === null && count() === 1 && kit.stalled === true, state.log.slice(-3).join(" | "));
  check("the status says the same", S.machineStatus(state, ship, kit).text === "OUTPUT FULL: 1 GLASS WAITS", S.machineStatus(state, ship, kit).text);
  ship.items = { Stone: 2 }; run(state, 1);
  check("room made, the Glass lands", ship.items.Glass === 1 && !kit.stalled, JSON.stringify(ship.items));
}

// A base's machines are as they were: a Furnace refines whatever its pool holds.
{
  const { state, ship } = world("kit-base");
  S.act(state, ship, { type: "found" }); const base = state.structures.at(-1);
  const piece = (id, block, x, kind = "cube") => ({ id, x, y: 0, z: 0, kind, dir: "", profile: "straight", color: S.PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: 0 });
  base.pieces.push(piece("f1", "furnace", 3), ...[4, 5, 6, 7, 8, 9].map((x) => piece(`s${x}`, "solar", x, "flat")));
  base.items = { Clay: 4 }; allow(base, "Clay"); ship.items = {};
  ship.x += 40 * S.CELL_UNITS; // away from the base: only the Furnace is in reach of the Clay
  run(state, 60);
  check("a base's Furnace still refines what its pool holds, asked or not", (base.items.Ceramic || 0) >= 1, JSON.stringify(base.items));
}

// Bug 9a: a machine with no room for its output says so once, and again only after it has delivered.
// (A batch whose own inputs came out of the inventory it delivers to always lands, so the stop is a
// machine fed from elsewhere or a pool filled to its cap since: here a base's Furnace.)
{
  const make = () => {
    const state = S.createWorld("full", 0), ship = S.spawnShip(state, "ALPHA");
    run(state, 1);
    const why = S.act(state, ship, { type: "found" }), base = state.structures.at(-1);
    const piece = (id, block, x, kind = "cube") => ({ id, x, y: 0, z: 0, kind, dir: "", profile: "straight", color: S.PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: 0 });
    base.pieces.push(piece("f1", "furnace", 3), ...[4, 5, 6, 7, 8, 9].map((x) => piece(`s${x}`, "solar", x, "flat")));
    base.items = {}; run(state, 1);
    const furnace = base.pieces.find((q) => q.id === "f1");
    base.items = { Stone: S.structureCapacity(base) };
    furnace.batch = { out: "Ceramic", n: 1, left: 0.2 };
    return { state, base, furnace, why };
  };
  const { state, base, furnace, why } = make();
  const line = `${base.name.toUpperCase()}: FURNACE OUTPUT FULL, 1 CERAMIC WAITS`, count = () => state.log.filter((l) => l === line).length;
  run(state, 2);
  check(`with no room in the pool the log says so: ${line}`, why === null && count() === 1 && furnace.stalled === true && !base.items.Ceramic, `${why} ${S.machineStatus(state, base, furnace).text} | ${state.log.slice(-3).join(" | ")}`);
  check("the inventory's status agrees", S.machineStatus(state, base, furnace).text === "OUTPUT FULL: 1 CERAMIC WAITS");
  run(state, 20);
  check("and says it once while it waits", count() === 1);
  base.items = {};
  run(state, 1);
  check("room made, the Ceramic lands and the mark is cleared", base.items.Ceramic === 1 && !furnace.stalled, JSON.stringify(base.items));
  base.items = { Stone: S.structureCapacity(base) }; furnace.batch = { out: "Ceramic", n: 1, left: 0.2 }; run(state, 2);
  check("stopped again, it says so again", count() === 2, `${count()}`);
  // Away: the closed form reports the stop in the lines of the absence.
  const away = make(), lines = S.fastForward(away.state, 3600 * 6);
  check("away six hours, the absence's lines carry it", lines.filter((l) => l.toUpperCase() === line).length === 1, lines.join(" | "));
}

// Bug 9b: a figure sent by hand to a field brings back what the hold takes; the rest stays in the
// field and the log says how much was left.
{
  const state = S.createWorld("full", 0), ship = S.spawnShip(state, "ALPHA");
  run(state, 1);
  const p = S.planetById(state, ship.surface), face = S.faceOf(ship, p), L = S.layoutOf(state, p, face), crew = S.defaultCrew(state);
  let sent = null;
  const order = L.fields.map((f, i) => [Math.hypot(f.x - cell(ship.x), f.y - cell(ship.y)), i]).sort((a, b) => a[0] - b[0]);
  for (const [, i] of order) {
    const f = L.fields[i];
    S.revealCircle(state, S.surfaceKey(p.id, face), crew.id, L.side, f.x, f.y, 2);
    // Stand the ship three cells off the field on clear ground, then send the figure.
    const blocked = S.shipBlockedAt(state, ship, p, face);
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
      const x = f.x + dx, y = f.y + dy;
      if (x < 2 || y < 2 || x >= L.side - 2 || y >= L.side - 2 || blocked(x, y)) continue;
      const was = [ship.x, ship.y]; ship.x = (x + 0.5) * U; ship.y = (y + 0.5) * U; ship.speed = 0;
      ship.items = { Stone: S.shipCap(ship) - 1 };
      if (S.act(state, ship, { type: "figure", field: i }) === null) { sent = i; break; }
      [ship.x, ship.y] = was;
    }
    if (sent !== null) break;
  }
  check("the figure is sent to a field beside the ship, the hold one short of full", sent !== null);
  if (sent !== null) {
    const f = L.fields[sent], left0 = S.surfaceStateOf(state, p, face).fields[sent];
    const t0 = state.t; while (ship.figure && state.t - t0 < 120) run(state, 0.5);
    const want = Math.min(S.FIGURE_LOAD, left0), over = want - 1, line = `ALPHA CARGO FULL: ${over} ${f.ore.toUpperCase()} LEFT`;
    check(`he brings back the 1 the hold takes and the log says the rest stayed: ${line}`, !ship.figure && want > 1 && (ship.items[f.ore] || 0) === 1 && state.log.includes(line) && S.surfaceStateOf(state, p, face).fields[sent] === left0 - 1, `${JSON.stringify(ship.items)} ${state.log.slice(-3).join(" | ")} ${left0}->${S.surfaceStateOf(state, p, face).fields[sent]}`);
    // A hold filled while he was out: the load he carries goes back to the field, with the line.
    ship.items = { Stone: S.shipCap(ship) - S.FIGURE_LOAD };
    const left1 = S.surfaceStateOf(state, p, face).fields[sent];
    if (left1 >= S.FIGURE_LOAD && S.act(state, ship, { type: "figure", field: sent }) === null) {
      const t1 = state.t; while (ship.figure && ship.figure.phase !== "return" && state.t - t1 < 120) S.step(state, S.DT);
      const load = ship.figure?.load ?? 0; ship.items = { Stone: S.shipCap(ship) };
      const t2 = state.t; while (ship.figure && state.t - t2 < 120) S.step(state, S.DT);
      check(`a hold filled while he was out: his ${load} go back to the field and the log says so`, load === S.FIGURE_LOAD && !ship.items[f.ore] && S.surfaceStateOf(state, p, face).fields[sent] === left1 && state.log.includes(`ALPHA CARGO FULL: ${load} ${f.ore.toUpperCase()} LEFT`), `${state.log.slice(-2).join(" | ")} ${left1}->${S.surfaceStateOf(state, p, face).fields[sent]}`);
    } else check("a second trip to the same field", false, `left ${left1}`);
  }
}

console.log(failures ? `\n${failures} kit checks failed` : "\nall kit checks passed");
process.exit(failures ? 1 : 0);
