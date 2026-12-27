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
import { STAGES, GUIDE_TABS, goalsView, materialsView, researchView, heldOf, dataText, actText, headText, buildOf } from "../client/guidewin.js";
import { nearestBed } from "../client/beds.js";
import { feedOf, dataLine, researchLine } from "../client/feed.js";
import * as S from "../client/sim/index.js";
import { isRevealed } from "../client/sim/fog.js";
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
eq(GUIDE_TABS.map(([id]) => id), ["goals", "materials", "research", "controls"], "the window's tabs: Goals, Materials, Research, Controls");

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

// Build on the open step: the block it builds, a base's place or a drone, and nothing once the block is welded.
{
  const place = (block, act) => ({ block, found: false, act }), bare = { pieces: [] }, has = (block) => ({ pieces: [{ block, welded: true }] });
  eq(buildOf(place("sensor", { kind: "collect", item: "Stone" }), bare), { block: "sensor" }, "a step that welds a block offers it, its materials short or not");
  eq(buildOf(place("furnace", { kind: "go", to: "s1", text: "Go to the base" }), bare), { block: "furnace" }, "and while the base is out of reach");
  eq(buildOf({ block: null, found: true, act: { kind: "place", found: true } }, bare), { found: true }, "the base step offers the base");
  eq(buildOf(place(null, { kind: "place", text: "Build a drone" }), bare), { drone: true }, "the drone step offers the drone");
  eq([buildOf(place("launchThruster", { kind: "collect", item: "Resin" }), has("launchThruster")), buildOf(place("launchThruster", { kind: "go", text: "Launch" }), bare)], [null, null], "a block already welded is not offered again");
  eq([buildOf(place(null, { kind: "collect", item: "Quartz" }), bare), buildOf(null, bare)], [null, null], "a step that builds nothing has no Build");
  const { state, ship } = world(), g = guideFor(state, ship), next = goalsView(state, ship, g, {}).stages.flatMap((s) => s.steps).find((s) => s.state === "next");
  eq(next.build, buildOf(g, ship), `the open step (${next.id}) carries it`);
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
  // The rows are itemRows': the same items in the same order with the same counts and help. The mark, Scan and Go are
  // set here (plan 72; the last block of this file).
  const bed = () => ({ why: "NO BED" }), same = (r) => [r.name, r.symbol, r.stage, r.found, r.have, r.want, r.lines, r.hint];
  for (const all of [false, true]) {
    const g = guideFor(state, ship);
    eq(materialsView(state, ship, all, g, bed).map(same), itemRows(state, ship, all, g, () => "NO BED").map(same), `Materials lists itemRows' rows${all ? " with Show all" : ""}`);
  }
  eq(materialsView(state, ship, true, null).length, ITEMS.length, "with Show all every item has a row");
  ship.items = { Stone: 1 };
  const g = { step: "sensor", title: "Add a sensor to your vehicle", how: "Weld it", block: "sensor", items: ["Stone"], act: { kind: "collect", item: "Stone", text: "Collect Stone" }, found: false, index: 0, total: 24 }, cost = BLOCKS.find((b) => b.id === "sensor").cost.Stone;
  const stone = materialsView(state, ship, false, g).find((r) => r.name === "Stone");
  eq([stone?.next, stone?.have, stone?.want], [true, 1, cost], `Stone on the Sensor step reads 1/${cost}`);
  eq(guideNeeds(g, heldOf(state, ship)), [{ item: "Stone", have: 1, want: cost }], "what the step needs, from the block's cost until the guide carries its own");
  const mine = { ...g, step: "mine", block: null, items: ["Quartz", "Clay"], act: { kind: "collect", item: "Quartz", text: "Collect Quartz or Clay" } };
  eq(guideNeeds(mine, {}).map((n) => [n.item, n.want]), [["Quartz", null], ["Clay", null]], "a step's own items name no amount");
  eq(materialsView(state, ship, false, mine).filter((r) => r.chain).map((r) => [r.name, r.want, r.next]), [["Quartz", null, true], ["Clay", null, false]], "and their rows carry what is held only, the act's one marked");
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

// Plan 72, workstream C: one marked row, the act's; Scan or Go, never both; the head while research runs.
{
  const state = createWorld(`${seed}-rover`, 0), ship = S.spawnShip(state, "ROVER");
  state.sector = state.sectors[ship.sectorIndex];
  const p = S.planetById(state, ship.surface), face = S.faceOf(ship, p), L = S.layoutOf(state, p, face), key = S.surfaceKey(p.id, face), who = S.crewOf(state, ship.id)?.id ?? ship.id;
  S.seenBy(state, ship, p, face, 0, 0); // the rover's own surroundings are seen
  const knows = { cell: (x, y) => isRevealed(state, ship, key, L.side, x, y), field: (f, i, fd) => !blind && f === face && isRevealed(state, ship, key, L.side, fd.x, fd.y) };
  let blind = false; // the fields in sight of the landing site left out, for the rows of an ore with no field seen
  const bed = (name) => nearestBed(state, ship, name, knows);
  const both = (rows) => rows.filter((r) => r.scan && r.go).map((r) => r.name), marks = (rows) => rows.filter((r) => r.next).map((r) => r.name);
  const view = (all = false, g = guideFor(state, ship)) => materialsView(state, ship, all, g, bed);
  // Every step of the ladder a new rover can be shown, as the guide words it: one mark at most, and it is the act's.
  ship.items = { Stone: 1 };
  { const g = guideFor(state, ship), rows = view(false, g);
    ok(g.act.kind === "collect" && g.items.length >= 1, `a new rover's next act is a collect (${g.act.text})`);
    eq(marks(rows), [g.act.item], "exactly one row is marked, the act's");
    ok(rows.filter((r) => r.chain).length === g.items.length && rows.filter((r) => r.chain).every((r) => "want" in r), "every row of the step's chain keeps its count");
    eq(both(view(true, g)), [], "no row has both Scan and Go"); }
  // A deep chain (Glass from Quartz for a Sensor is one level; a Furnace's ingots are two): still one mark.
  { ship.items = { Stone: 40, "Copper ore": 1, Quartz: 1, Clay: 1, Coal: 1, Carbon: 6 };
    for (const step of GOALS.slice(0, 8)) {
      const g = guideFor(state, ship); if (!g) break;
      const rows = view(false, g), m = marks(rows), want = (g.act.kind === "collect" || g.act.kind === "refine") && rows.some((r) => r.name === g.act.item) ? [g.act.item] : [];
      eq(m, want, `step ${g.step} (${g.act.text}): ${want.length ? "one row is marked, the act's" : "the act names no material, so no row is marked"}`);
      eq(both(view(true, g)), [], `step ${g.step}: no row has both Scan and Go`);
      state.goals ??= { tracks: {}, of: {} }; (state.goals.tracks[ship.id] ??= {})[g.step] = state.t;
    }
    state.goals.tracks[ship.id] = {}; }
  // Scan or Go on one found ore, Copper, through its three states.
  ship.items = { "Copper ore": 1, Stone: 1 }; blind = true;
  const copper = () => view().find((r) => r.name === "Copper ore");
  { const r = copper();
    ok(!bed("Copper ore").best && r.scan && !r.go, `no Copper field known and the face not scanned: Scan alone (${r.scan?.reason})`);
    eq(r.scan.reason, S.scanReason(state, ship, "Copper ore"), "Scan carries the sim's reason (no Material sensor yet)"); }
  { S.surfaceStateOf(state, p, face).scans = { [who]: ["Copper ore"] };
    const r = copper(), b = bed("Copper ore");
    ok(!!b.best && !r.scan && r.go && r.go.reason === null, "the face scanned and a Copper field known: Go alone, open"); }
  { const left = S.fieldsLeft(state, p, face), was = left.slice();
    L.fields.forEach((fd, i) => { if (fd.ore === "Copper ore") left[i] = 0; });
    const r = copper();
    ok(!r.scan && r.go && r.go.reason === `NO COPPER ORE KNOWN ON ${p.name.toUpperCase()}: SCAN ANOTHER FACE`, `the face scanned and its Copper worked out: Go alone, greyed with what is known (${r.go?.reason})`);
    was.forEach((n, i) => { left[i] = n; }); }
  { // A rover and a field over the range: Go, greyed with canGo's reason.
    const other = S.facesOf(p.shape).findIndex((_, i) => i !== face), Lo = S.layoutOf(state, p, other), [x, y] = Lo.clearCell(Math.round(Lo.origin[0]), Math.round(Lo.origin[1])), was = { face: ship.face, x: ship.x, y: ship.y };
    Object.assign(ship, { face: other, x: (x + 0.5) * S.CELL_UNITS, y: (y + 0.5) * S.CELL_UNITS });
    const r = copper(), why = S.canGo(state, ship, { kind: "field", id: p.id, field: L.fields.findIndex((fd) => fd.ore === "Copper ore"), face });
    ok(!r.scan && r.go && typeof why === "string" && r.go.reason === why, `from another face a rover's Go is greyed with why it cannot fly there (${r.go?.reason})`);
    Object.assign(ship, was); }
  { // The rover beside a rock: seen, so it is a bed of Stone.
    let rock = null;
    for (let y = 2; y < L.side - 2 && !rock; y++) for (let x = 2; x < L.side - 2 && !rock; x++) if (L.ground(x, y) === S.ROCK && L.ground(x - 1, y) === S.CLEAR) rock = [x, y];
    Object.assign(ship, { x: (rock[0] - 0.5) * S.CELL_UNITS, y: (rock[1] + 0.5) * S.CELL_UNITS }); S.seenBy(state, ship, p, face, rock[0], rock[1]);
    const r = view().find((q) => q.name === "Stone");
    ok(r && !r.scan && r.go && r.go.reason === null, `Stone, with rock in sight: Go alone (${JSON.stringify([r?.scan, r?.go, bed("Stone").best?.rock, bed("Stone").why])})`); }
  eq(both(view(true)), [], "with Show all, no row has both Scan and Go");
  // An ore the step needs that is not found and has no known bed carries Scan, live once a Material sensor is welded.
  { ship.items = {}; S.surfaceStateOf(state, p, face).scans = {};
    const g = { step: "x", title: "", how: "", why: "", block: null, items: ["Zinc ore"], needs: [], act: { kind: "collect", item: "Zinc ore", text: "Collect Zinc ore" }, found: false, index: 0, total: 24 };
    const r = view(false, g).find((q) => q.name === "Zinc ore");
    ok(r.next && r.scan && !r.go && /MATERIAL SENSOR/.test(r.scan.reason), `an ore not found yet, no sensor: marked, Scan greyed (${r.scan?.reason})`);
    // The Mine ore step with a sensor on the rover and nothing held: Quartz and Clay can both be scanned for.
    const riddles = () => view().filter((q) => q.state === "riddle"), none = riddles().length;
    ship.pieces.push({ ...ship.pieces[0], id: "sensor-t", block: "sensor", welded: true }); S.tickGoals(state);
    const mine = guideFor(state, ship); eq(mine.step, "mine", "a sensor and nothing held: the step is Mine ore");
    for (const n of ["Quartz", "Clay"]) { const q = view(false, mine).find((x) => x.name === n); ok(!S.researched(state, ship, n) && q?.scan?.reason === null && !q.go, `${n}, not found yet: Scan alone, live (${JSON.stringify([q?.scan, q?.go])})`); }
    // An ore of this face the crew has never heard of: its riddle with Scan, only while the sensor is on the face.
    const here = new Set(L.fields.map((fd) => fd.ore)), sensed = riddles();
    eq(none, 0, "with no sensor and All off no riddle is listed");
    ok(sensed.length > 0 && sensed.every((q) => here.has(q.name) && q.scan?.reason === null && !q.go), `with one, each unheard ore of the face is a riddle with Scan (${sensed.map((q) => q.name)})`);
    const o = sensed[0]?.name; eq(S.scanMaterial(state, ship, o), null, `${o} is scanned for`);
    const after = view().find((q) => q.name === o); ok(after?.state === "heard" && !after.scan, "and is then heard of, its Scan gone");
    ship.pieces.pop(); }

  // The head: the Data, and while the crew's research runs (plan 72, Decision 1) what is being learned and the time left.
  eq([dataLine(120, 25), dataLine(120, 0), dataLine(0)], ["DATA 120 +25", "DATA 120", "DATA 0"], "the telemetry's Data line: the count, then the unread");
  eq(headText(state, ship, 120, 25), "DATA 120 (+25 UNREAD)", "with no research under way the head reads the Data");
  const crew = S.crewOf(state, ship.id);
  // The sim's own learn (workstream B): the head counts its RESEARCH_SECONDS down, and at the end the block is known.
  { const c = structuredClone(state), sh = c.ships.find((q) => q.id === ship.id), cr = S.crewOf(c, sh.id), block = BLOCKS.find((b) => !cr.known.includes(b.id) && !b.notYet && S.priceOf(b.id) > 0);
    cr.data = S.priceOf(block.id);
    const said = S.learn(c, sh, block.id), name = block.name.toUpperCase();
    eq([said, headText(c, sh, 0, 0)], [null, `RESEARCHING ${name} 0:${S.RESEARCH_SECONDS}`], "a learn in the sim: the head reads RESEARCHING, the block and the sim's time left");
    const before = structuredClone(c);
    c.t += S.RESEARCH_SECONDS; S.finishResearch(c);
    eq([headText(c, sh, 0, 0), feedOf(before, c, sh.id).filter((e) => e.kind === "learn").map((e) => e.text)], ["DATA 0", [`LEARNED ${name}`]], "and when the sim ends it the head is the Data again and the feed writes LEARNED"); }
  crew.research = { block: "furnace", t0: state.t, t1: state.t + 42 };
  eq([headText(state, ship, 120, 25), researchLine(state, ship.id)], ["RESEARCHING FURNACE 0:42", "RESEARCHING FURNACE 0:42"], "while research runs the head reads RESEARCHING FURNACE 0:42");
  crew.research.t1 = state.t + 75;
  eq(researchLine(state, ship.id), "RESEARCHING FURNACE 1:15", "minutes and seconds");
  // The feed writes LEARNED FURNACE when it ends, and nothing while it runs or when it is replaced before its time.
  const snap = (t, research) => { const c = structuredClone(state); c.t = t; const cr = S.crewOf(c, ship.id); if (research) cr.research = research; else delete cr.research; return c; };
  const r0 = { block: "furnace", t0: 0, t1: 30 };
  eq(feedOf(snap(29, r0), snap(30, null), ship.id).filter((e) => e.kind === "learn").map((e) => e.text), ["LEARNED FURNACE"], "the feed writes LEARNED FURNACE when the research ends");
  eq(feedOf(snap(10, r0), snap(11, r0), ship.id).filter((e) => e.kind === "learn").length, 0, "nothing while it runs");
  eq(feedOf(snap(29, r0), snap(30, { block: "alembic", t0: 30, t1: 60 }), ship.id).filter((e) => e.kind === "learn").map((e) => e.text), ["LEARNED FURNACE"], "one research ending as the next starts is still learned");
  eq(feedOf(snap(10, r0), snap(11, null), ship.id).filter((e) => e.kind === "learn").length, 0, "research gone before its time is not learned");
  eq(feedOf(snap(29, r0), snap(30, null), ship.id, { type: "sync" }).length, 0, "and a resync writes nothing");
  delete crew.research;
}

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
