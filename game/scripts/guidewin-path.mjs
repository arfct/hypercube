// The Guide window's model against the sim (plan 71, workstream D): Goals lists every step of the ladder once under
// five stage headings and opens on the next; Materials is the build window's item rows (itemRows) with what is held
// on every row and the amount on a row the next step needs; Research is tabRows over every block tab, Show all
// applied; a row's held count is the ship's cargo plus the crew's bases in reach (the bases the ship may take from). The fields workstream C adds to the
// guide (why, needs, act) are read when they are there. The window itself (DOM) is checked in the browser
// (scripts/client-live.mjs --guide).
// Usage: node scripts/guidewin-path.mjs [seed]
import { spawnFlyer } from "./flyer.mjs";
import { BLOCKS, ITEMS, createWorld, found, dock, planetAt, HOLD_RADII, crewOf, guideFor, GOALS, goalsFor, tickGoals, basesInReach, nearStructure } from "../client/sim/index.js";
import { makeStateOf, tabRows, itemRows, costParts, BLOCK_TABS } from "../client/buildmenu.js";
import { STAGES, GUIDE_TABS, goalsView, materialsView, researchView, heldOf, dataText, actText } from "../client/guidewin.js";
import { guideNeeds } from "../client/catalog.js";

const seed = process.argv[2] ?? "guidewin";
let failures = 0;
const ok = (cond, what) => { if (!cond) { failures++; console.log(`FAIL ${what}`); } else console.log(`ok   ${what}`); };
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);

// A crew's base at a planet with ALPHA docked at it, a second base of the same crew far away, and a stranger's base.
function world() {
  const state = createWorld(seed, Date.now());
  state.sector = state.sectors[state.galaxy.home];
  const q = state.sector.planets[1], far = state.sector.planets.find((p) => p !== q && !p.parent) ?? state.sector.planets[0];
  const hold = (ship, p) => { const { pos, vel } = planetAt(p, state.t); Object.assign(ship, { landed: null, surface: null, pad: null, holding: p.id, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y }); p.explored = true; };
  const ship = spawnFlyer(state, "ALPHA");
  hold(ship, q); found(state, ship); const base = state.structures.at(-1);
  hold(ship, far); found(state, ship); const away = state.structures.at(-1);
  // A world's ships share its default crew; the stranger is put in a crew of its own, and so is its base.
  const stranger = spawnFlyer(state, "STRANGER"); stranger.crew = { crewId: "crew-stranger" }; hold(stranger, q); found(state, stranger); const theirs = state.structures.at(-1);
  theirs.access = { crew: "crew-stranger", members: {}, open: true };
  hold(ship, q); dock(state, ship);
  return { state, ship, base, away, theirs, stranger };
}

// The tabs.
eq(GUIDE_TABS.map(([id]) => id), ["goals", "materials", "research"], "the window's tabs: Goals, Materials, Research");

// Goals: every step once, under five headings, in the ladder's order; done steps ticked; it opens on the next.
{
  const { state, ship } = world();
  const g = guideFor(state, ship), v = goalsView(state, ship, g, heldOf(state, ship));
  eq(v.stages.map((s) => s.name), ["The landing face", "The planet", "Orbit and the moon", "The system", "The galaxy"], "Goals has the five stage headings, in order");
  eq(STAGES.length, 5, "five stages");
  ok(STAGES.every((s) => GOALS.some((x) => x.id === s.from)), "every stage starts at a step of the ladder");
  const ids = v.stages.flatMap((s) => s.steps.map((x) => x.id));
  eq(ids, GOALS.map((x) => x.id), "every step of the ladder is listed once, in the ladder's order");
  eq(v.stages.map((s) => s.steps[0].id), STAGES.map((s) => s.from), "each heading sits over the step its stage starts at");
  eq(v.stages.map((s) => s.total).reduce((a, b) => a + b, 0), GOALS.length, "the stages' totals add up to the ladder");
  eq(v.stages.flatMap((s) => s.steps.map((x) => x.n)), GOALS.map((_, i) => i + 1), "the steps are numbered from 1");
  const next = v.stages.flatMap((s) => s.steps).filter((x) => x.state === "next");
  eq([next.length, next[0]?.id, v.next], [1, g.step, g.step], "one step is open, the guide's next");
  ok(typeof next[0].how === "string" && next[0].how.length > 0 && Array.isArray(next[0].needs) && "why" in next[0] && "act" in next[0], "the open step carries its how, what it needs, and a place for its why and its next act");
  ok(v.stages.flatMap((s) => s.steps).filter((x) => x.state !== "next").every((x) => !("how" in x) && !("needs" in x) && Object.keys(x).join() === "id,n,title,state"), "every other step is its title only");
  // Steps done move the opening and tick.
  tickGoals(state, (sh, s) => nearStructure(state, sh, s));
  const done = Object.keys(state.goals.tracks[ship.id] ?? {}), v2 = goalsView(state, ship, guideFor(state, ship), heldOf(state, ship)), steps2 = v2.stages.flatMap((s) => s.steps);
  ok(done.length > 0 && steps2.filter((x) => x.state === "done").map((x) => x.id).sort().join() === [...done].sort().join(), `done steps are ticked (${done.join(", ")})`);
  eq(v2.next, goalsFor(state, ship).steps.find((x) => !x.done)?.id ?? null, "and it opens on the first step not done");
  eq(v2.stages.map((s) => s.done).reduce((a, b) => a + b, 0), done.length, "each heading counts its done steps");
  // The whole ladder done: nothing is open.
  for (const x of GOALS) state.goals.tracks[ship.id][x.id] = 1;
  const v3 = goalsView(state, ship, guideFor(state, ship), {});
  eq([v3.next, v3.stages.flatMap((s) => s.steps).every((x) => x.state === "done"), v3.count, v3.total], [null, true, GOALS.length, GOALS.length], "with the ladder done every step is ticked and none is open");
}

// What is held: the ship's cargo plus the crew's bases in reach, and nothing else.
{
  const { state, ship, base, away, theirs } = world();
  ship.items = { Stone: 2, Quartz: 1 }; base.items = { Stone: 4, Glass: 1 }; away.items = { Stone: 100 }; theirs.items = { Stone: 1000, Coal: 9 };
  ok(basesInReach(state, ship).includes(base) && !basesInReach(state, ship).includes(away), "the base docked at is in reach, the crew's far base is not");
  // A base is open to all when founded (plans 23, 57), and the sim lets a ship pay from an open base's stock (mayTake):
  // held counts what a cost can be paid from, so an open base beside the ship counts and a closed one does not.
  eq(heldOf(state, ship), { Stone: 1006, Quartz: 1, Glass: 1, Coal: 9 }, "an open base in reach counts, as the sim's mayTake has it");
  theirs.access.open = false;
  const held = heldOf(state, ship);
  eq(held, { Stone: 6, Quartz: 1, Glass: 1 }, "held is the cargo plus the crew's base in reach: not the crew's far base, not a closed base of another crew beside it");
  // Research rows: a learned row's cost in parts against that.
  crewOf(state, ship.id).known.push("furnace");
  const stateOf = makeStateOf(state, ship, null), rv = researchView(false, stateOf, null, held);
  const rows = rv.flatMap((s) => s.rows), known = rows.filter((r) => r.status !== "learn");
  ok(known.length > 0 && known.every((r) => JSON.stringify(r.held) === JSON.stringify(costParts(r.cost, held))), "every learned row's held counts are the ship's cargo plus the crew's bases in reach");
  const sensor = rows.find((r) => r.id === "sensor");
  eq(sensor?.held.find((p) => p.name === "Stone"), { name: "Stone", have: 6, want: BLOCKS.find((b) => b.id === "sensor").cost.Stone, short: 6 < BLOCKS.find((b) => b.id === "sensor").cost.Stone }, "the Sensor's Stone reads held / wanted");
  // Materials rows: every row has a held count.
  const mats = materialsView(state, ship, false, null);
  ok(mats.length > 0 && mats.every((r) => r.have === (held[r.name] ?? 0)), "every Materials row carries what is held of it");
  eq(mats.find((r) => r.name === "Stone")?.have, 6, "Stone: 6 held");
  // Undocked and away from every base, held is the cargo alone.
  Object.assign(ship, { pad: null, holding: null, x: ship.x + 1e7, y: ship.y + 1e7 });
  eq(heldOf(state, ship), { Stone: 2, Quartz: 1 }, "away from every base, held is the cargo alone");
}

// Materials equals itemRows; a row the next step needs carries the amount.
{
  const { state, ship } = world();
  const goReason = () => "NO BED";
  for (const all of [false, true]) {
    const g = guideFor(state, ship);
    eq(materialsView(state, ship, all, g, goReason), itemRows(state, ship, all, g, goReason), `Materials equals itemRows${all ? " with Show all" : ""}`);
  }
  eq(materialsView(state, ship, true, null).length, ITEMS.length, "with Show all every item has a row");
  ship.items = { Stone: 1 };
  const g = { step: "sensor", title: "Weld a Material sensor", how: "Weld it", block: "sensor", items: ["Stone"], found: false, index: 0, total: 24 }, cost = BLOCKS.find((b) => b.id === "sensor").cost.Stone;
  const stone = materialsView(state, ship, false, g).find((r) => r.name === "Stone");
  eq([stone?.next, stone?.have, stone?.want], [true, 1, cost], `Stone on the Sensor step reads 1/${cost}`);
  eq(guideNeeds(g, heldOf(state, ship)), [{ item: "Stone", have: 1, want: cost }], "what the step needs, from the block's cost until the guide carries its own");
  const mine = { ...g, step: "mine", block: null, items: ["Quartz", "Clay"] };
  eq(guideNeeds(mine, {}).map((n) => [n.item, n.want]), [["Quartz", null], ["Clay", null]], "a step's own items name no amount");
  eq(materialsView(state, ship, false, mine).filter((r) => r.next).map((r) => [r.name, r.want]), [["Quartz", null], ["Clay", null]], "and their rows carry what is held only");
  // Workstream C's fields are used when the guide carries them.
  const withC = { ...g, why: "to find the ore fields", needs: [{ item: "Stone", have: 2, want: 3 }], act: { kind: "collect", item: "Stone", have: 2, want: 3 } };
  eq(guideNeeds(withC, { Stone: 99 }), [{ item: "Stone", have: 2, want: 3 }], "the guide's own needs win over the block's cost");
  eq(materialsView(state, ship, false, withC).find((r) => r.name === "Stone")?.have, 2, "and the Materials row reads them");
  state.goals = { tracks: { [ship.id]: {} }, of: {} };
  const open = goalsView(state, ship, { ...withC, step: GOALS[0].id }, {}).stages[0].steps[0];
  eq([open.why, open.act, open.needs], ["to find the ore fields", "COLLECT STONE 2/3", [{ item: "Stone", have: 2, want: 3, short: true }]], "the open step shows the guide's why, next act and needs");
  eq([actText("COLLECT STONE 1/3"), actText({ text: "Go to the base" }), actText(null)], ["COLLECT STONE 1/3", "Go to the base", null], "a next act is written as given");
}

// Research equals tabRows over every block tab, Show all applied.
{
  const { state, ship } = world();
  const stateOf = makeStateOf(state, ship, null), held = heldOf(state, ship), g = guideFor(state, ship);
  for (const all of [false, true]) {
    const v = researchView(all, stateOf, g, held);
    eq(v.flatMap((s) => s.rows), BLOCK_TABS.flatMap((t) => tabRows(t.id, all, stateOf, g, held)), `Research equals tabRows over every tab${all ? " with Show all" : ""}`);
    ok(v.every((s) => s.rows.length > 0 && s.rows.every((r) => r.tab === s.tab)), `each section holds its tab's rows and none is empty${all ? " (Show all)" : ""}`);
  }
  const allRows = researchView(true, stateOf, null, held).flatMap((s) => s.rows);
  eq(allRows.map((r) => r.id).sort(), BLOCKS.map((b) => b.id).sort(), "with Show all, outside any grid, every block is listed once");
  ok(allRows.filter((r) => r.status === "learn").every((r) => /^LEARN [\d,]+ DATA$/.test(r.tag) && stateOf(r.id).learn), "an unlearned row carries its price and can be researched");
  ok(researchView(false, stateOf, null, held).flatMap((s) => s.rows).every((r) => r.status !== "learn"), "with Show all off only what is learned is listed");
  eq([dataText(120, 25), dataText(0, 0)], ["DATA 120 (+25 UNREAD)", "DATA 0"], "the head: Data, and unread Data when there is any");
}

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
