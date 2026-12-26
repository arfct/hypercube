// The build window's model against the sim (plan 58, Exit test): every block has exactly one tab and a riddle; on a ship
// grid and a base grid the window leaves out what the grid cannot hold and hides an empty tab; with All off it lists
// exactly the blocks lockReason accepts here; an unlearned row carries no cost or does text; Systems has five Computer
// rows; the Structure tab's cube row follows the chosen material; the recolor message is validated like turn and
// undoes by sending the old colour. The window itself (DOM) is checked in the browser, see the plan's screenshots.
// Plan 71 (Decision 3): the build window keeps the block tabs only, Materials is the Guide window's
// (scripts/guidewin-path.mjs); an unlearned row still carries its price for Research; a cost is counted against what is held.
// Usage: node scripts/buildmenu-path.mjs [seed]
import { spawnFlyer } from "./flyer.mjs";
import { BLOCKS, TABS, ITEMS, createWorld, found, dock, act, lockReason, knowAll, researchNow, planetAt, HOLD_RADII, PIECE_COLORS, crewOf, RECIPES, galaxyOf, npcSectors, npcBaseOf, visitSector, surfaceType, gasAt, gasHere } from "../client/sim/index.js";
import { makeStateOf, tabRows, visibleTabs, structureView, stripPlan, neverHere, itemRows, guideTab, guideTabs, BLOCK_TABS, costParts, heldText, heldOf, dataText } from "../client/buildmenu.js";
import { guideFor } from "../client/sim/index.js";

const seed = process.argv[2] ?? "buildmenu";
let failures = 0;
const ok = (cond, what) => { if (!cond) { failures++; console.log(`FAIL ${what}`); } else console.log(`ok   ${what}`); };
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);

function world() {
  const state = createWorld(seed, Date.now());
  state.sector = state.sectors[state.galaxy.home];
  const q = state.sector.planets[1], keeper = spawnFlyer(state, "KEEPER");
  const hold = (ship) => { const { pos, vel } = planetAt(q, state.t); Object.assign(ship, { landed: null, surface: null, pad: null, holding: q.id, x: pos.x + q.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y }); q.explored = true; };
  hold(keeper); found(state, keeper);
  const base = state.structures.at(-1), ship = spawnFlyer(state, "ALPHA");
  hold(ship); dock(state, ship);
  return { state, ship, base, keeper };
}
const SHIP = { kind: "ship", planet: false }, BASE = { kind: "base", planet: false }, BASE_AT_PLANET = { kind: "base", planet: true };
const idsOf = (rows) => rows.map((r) => r.id);
const allRows = (all, stateOf) => TABS.filter((t) => t.id !== "materials").flatMap((t) => tabRows(t.id, all, stateOf));

// Every block has exactly one tab, a riddle, and the tab the owner's table gave it.
{
  const want = {
    structure: ["armor", "heavy", "titanium"], supply: ["drill", "extractor", "condenser", "cargo", "storage"], refinement: ["furnace", "alembic", "fabricator", "refinery", "foundry"],
    power: ["generator", "solar", "battery", "largeBattery", "reactor"], motion: ["wheels", "thruster", "flightThruster", "launchThruster", "ion", "thrusterMk3", "warpDrive"],
    systems: ["cockpit", "cockpit2", "cockpit3", "cockpit4", "cockpit5", "computer", "computer2", "computer3", "computer4", "computer5", "sensor", "heatShield", "pad"],
  };
  for (const [tab, ids] of Object.entries(want)) eq(BLOCKS.filter((b) => b.tab === tab).map((b) => b.id).sort(), [...ids].sort(), `${tab} holds its blocks`);
  eq(Object.values(want).flat().length, BLOCKS.length, "every block is in exactly one tab");
  ok(BLOCKS.every((b) => typeof b.hint === "string" && b.hint.length > 0), "every block has a riddle");
  eq(TABS.map((t) => t.id), ["structure", "supply", "refinement", "power", "motion", "systems", "materials"], "the tabs, in the window's order (Materials last, plan 58 as amended 2026-11-15)");
  ok(ITEMS.every((i) => i.hint && !/\d/.test(i.hint)), "every item has a riddle with no number in it");
  eq(stripPlan("a ship sets down on it (plan 44)"), "a ship sets down on it", "(plan N) is stripped from what a block provides");
}

// All off lists exactly the blocks lockReason accepts and the grid can hold; with All on it adds the unlearned.
for (const [name, grid] of [["a ship grid", SHIP], ["a base grid", BASE], ["a base at a planet", BASE_AT_PLANET]]) {
  const { state, ship } = world();
  const stateOf = makeStateOf(state, ship, grid);
  const holdable = BLOCKS.filter((b) => !neverHere(grid, b.id)).map((b) => b.id), known = holdable.filter((id) => !lockReason(state, ship, id));
  eq(idsOf(allRows(false, stateOf)).sort(), [...known].sort(), `${name}, All off: the window lists the blocks lockReason accepts here`);
  eq(idsOf(allRows(true, stateOf)).sort(), [...holdable].sort(), `${name}, All on: every block the grid can hold`);
  ok(allRows(true, stateOf).every((r) => !neverHere(grid, r.id)), `${name}: blocks it can never hold are left out even with All on`);
  const tabsOff = visibleTabs(false, stateOf).map((t) => t.id), tabsOn = visibleTabs(true, stateOf).map((t) => t.id);
  ok(TABS.filter((t) => t.id !== "materials").every((t) => tabsOff.includes(t.id) === (tabRows(t.id, false, stateOf).length > 0)), `${name}: a tab with nothing to list hides`);
  ok(!tabsOn.includes("materials") && tabsOn.includes("structure"), `${name}: the build window has no Materials tab (plan 71, Decision 3)`);
  // Unlearned rows: the name, the price and the riddle, no cost and no does.
  const learn = allRows(true, stateOf).filter((r) => r.status === "learn");
  ok(learn.length > 0 && learn.every((r) => !("cost" in r) && !("does" in r) && r.hint === BLOCKS.find((b) => b.id === r.id).hint && /^LEARN [\d,]+ DATA$/.test(r.tag)), `${name}: an unlearned row carries its price and riddle and no cost or does`);
  const knownRows = allRows(true, stateOf).filter((r) => r.status !== "learn");
  ok(knownRows.every((r) => r.cost && r.does && !r.hint && !/plan \d/.test(r.does)), `${name}: a learned row carries what it provides and what it takes`);
  eq(allRows(false, stateOf).some((r) => r.status === "learn"), false, `${name}: All off never lists an unlearned block`);
}
// A ship has no Power tab with All off at the start (its Power blocks are unlearned or base-only); a base has no Motion tab even with All on.
{
  const { state, ship } = world();
  const onShip = makeStateOf(state, ship, SHIP), onBase = makeStateOf(state, ship, BASE);
  ok(!visibleTabs(false, onShip).some((t) => t.id === "power") && visibleTabs(true, onShip).some((t) => t.id === "power"), "on a ship the Power tab shows only with All on, as its blocks are unlearned");
  ok(!visibleTabs(true, onBase).some((t) => t.id === "motion") || tabRows("motion", true, onBase).length > 0, "a base lists a Motion tab only if it can hold one of its blocks");
  eq(tabRows("motion", true, onBase).map((r) => r.id), [], "a base can hold no Motion block (they are ship-only)");
  // Systems: five Computer rows on a base with All on (one per Computer), the Cockpit left to the ship.
  const sys = tabRows("systems", true, onBase).map((r) => r.id);
  eq(sys.filter((id) => id.startsWith("computer")), ["computer", "computer2", "computer3", "computer4", "computer5"], "Systems has five Computer rows, in stage order");
  ok(!sys.includes("cockpit"), "the Cockpit is not offered on a base");
  // Rows are by stage.
  const stages = tabRows("systems", true, onBase).map((r) => Number(r.stage.slice(1)));
  eq(stages, [...stages].sort((a, b) => a - b), "rows are sorted by stage");
  // Knowing everything lists everything the grid holds, with All off.
  knowAll(state);
  eq(idsOf(allRows(false, makeStateOf(state, ship, SHIP))).sort(), BLOCKS.filter((b) => !neverHere(SHIP, b.id)).map((b) => b.id).sort(), "once every block is learned, All off lists all a ship can hold");
}
// A tier gate (none today, plan 50) shows greyed with its reason only with All on; a cost shortfall stays listed and greyed.
{
  const { state, ship } = world();
  const gated = makeStateOf(state, ship, BASE, { tier: (id) => (id === "storage" ? "NEEDS A CORE MK.3" : null), shortfall: (id) => (id === "furnace" ? "NEEDS 3 STONE" : null) });
  ok(!tabRows("supply", false, gated).some((r) => r.id === "storage") && tabRows("supply", true, gated).some((r) => r.id === "storage" && r.status === "tier" && r.tag === "NEEDS A CORE MK.3"), "a block past the grid's Core is grey with its reason, listed only with All on");
  ok(tabRows("refinement", false, gated).some((r) => r.id === "furnace" && r.status === "short"), "a block short of its cost stays listed, greyed");
}
// Structure: the switch offers the learned materials (all three with All on) and the cube row follows the chosen one.
{
  const { state, ship } = world();
  const st = makeStateOf(state, ship, SHIP);
  eq(structureView(false, st, "heavy").materials.map((r) => r.id), ["armor"], "All off: only Light armor is on the switch at the start");
  eq(structureView(false, st, "heavy").chosen.id, "armor", "a chosen material that is not listed falls back to Light");
  const v = structureView(true, st, "heavy");
  eq(v.materials.map((r) => r.id), ["armor", "heavy", "titanium"], "All on: Light, Heavy and Titanium");
  ok(v.chosen.id === "heavy" && v.chosen.status === "learn" && !("cost" in v.chosen), "the cube row of an unlearned material is its price and riddle");
  crewOf(state, ship.id).known.push("heavy");
  const k = structureView(true, st, "heavy").chosen;
  eq([k.id, k.status, k.cost], ["heavy", "known", { Steel: 1 }], "once learned the cube row shows the chosen material's cost");
}
// Materials: found items with their recipes, and with All on the rest as riddles.
{
  const { state, ship } = world();
  const off = itemRows(state, ship, false), on = itemRows(state, ship, true);
  // Plan 71, workstream E: an item the crew has heard of and not found is listed too, its name in the phonemic script.
  ok(off.every((r) => (r.found || r.state === "heard") && r.lines.length > 0), "Materials lists found and heard items with where they come from or what they are made from");
  ok(off.every((r) => r.found === (r.state === "known")) && off.filter((r) => !r.found).every((r) => r.label && r.label !== r.name.toUpperCase()), "a found item is named plain and a heard one in the script");
  eq(on.length, ITEMS.length, "with All on every item has a row");
  ok(on.filter((r) => r.state === "riddle").every((r) => r.hint && !("lines" in r) && r.label === null) && on.some((r) => r.state === "riddle"), "an item never met is its riddle alone");
}

// The recolor message: validated like turn, free, and undone by sending the old colour.
{
  const { state, ship, base, keeper } = world();
  const q = ship.pieces.find((p) => p.block === "armor") ?? ship.pieces[0], was = q.color, other = PIECE_COLORS.find((c) => c !== was);
  eq(act(state, ship, { type: "recolor", structure: ship.id, id: q.id, color: other }), null, "recolor on your own ship");
  eq(q.color, other, "the piece is the new colour");
  eq(act(state, ship, { type: "recolor", structure: ship.id, id: q.id, color: "#123456" }), "BAD COLOUR", "a colour outside the pick colours is refused");
  eq(act(state, ship, { type: "recolor", structure: ship.id, id: q.id, color: 7 }), "BAD COLOUR", "a non-string colour is refused");
  eq(q.color, other, "a refused recolor changes nothing");
  eq(act(state, ship, { type: "recolor", structure: "nope", id: q.id, color: was }), "NO SUCH STRUCTURE", "an unknown structure is refused, as turn does");
  eq(act(state, ship, { type: "recolor", structure: ship.id, id: "no-such-piece", color: was }), null, "an unknown piece id is ignored, as turn does");
  eq(act(state, ship, { type: "recolor", structure: ship.id, id: q.id, color: was }), null, "the undo is the old colour sent back");
  eq(q.color, was, "undone");
  // Another crew's base: refused like a turn.
  const stranger = spawnFlyer(state, "STRANGER");
  const bp = base.pieces[0];
  if (bp) {
    const before = bp.color, want = act(state, stranger, { type: "turn", structure: base.id, id: bp.id, quarters: 1 }), got = act(state, stranger, { type: "recolor", structure: base.id, id: bp.id, color: other });
    eq(got === null, want === null, `a ship that may not edit a base is refused the same way for recolor and turn (${got})`);
    if (got) eq(bp.color, before, "a refused recolor leaves the base piece alone");
  }
  void keeper;
}

// Not in the game yet (plan 64): Methane and Culture carry the catalog's flag. The Materials tab lists them only with
// All, labelled; no base sells one and no Condenser draws one. A block that carried the flag could be neither learned
// nor placed and would list only with All; none does, and the nine blocks the climb never buys can each be learned.
{
  const { state, ship, base } = world();
  eq(ITEMS.filter((i) => i.notYet).map((i) => i.name), ["Methane", "Culture"], "the items flagged not in the game yet");
  ok(!itemRows(state, ship, false).some((r) => r.notYet), "with All off the Materials tab lists none of them");
  const rows = itemRows(state, ship, true).filter((r) => r.notYet);
  eq(rows.map((r) => [r.name, r.stage]), [["Methane", "NOT IN THE GAME YET"], ["Culture", "NOT IN THE GAME YET"]], "with All on it lists them by name, labelled");
  ship.items.Methane = 1;
  ok(!itemRows(state, ship, false).some((r) => r.name === "Methane"), "one held from an older world still lists only with All");
  delete ship.items.Methane;
  const used = new Set([...BLOCKS.flatMap((b) => [...Object.keys(b.cost), b.fuel?.item, b.fuel?.alt, b.burns?.item, b.jump?.item]), ...RECIPES.flatMap((c) => c.inputs)]);
  eq(ITEMS.filter((i) => i.notYet && used.has(i.name)).map((i) => i.name), [], "no cost, fuel or recipe takes a flagged item");
  const unused = ITEMS.filter((i) => !i.notYet && (i.stage === "gas" || i.stage === "exotic") && !used.has(i.name) && i.name !== "Record").map((i) => i.name);
  eq(unused, [], "every other gas and exotic is taken by a cost, a fuel or a recipe (a Record is read for Data)");
  // The Archives' row for Culture keeps its place and is refused; an arid world's Condenser draws nothing.
  let archive = null, arid = null;
  for (let k = 0; k < 40 && !(archive && arid); k++) {
    const st = createWorld(`notyet-${k}`, 0), g = galaxyOf(st.seed, st.galaxy.count);
    for (const i of npcSectors(g)) { const sec = visitSector(st, i), b = npcBaseOf(g, i, sec); if (b?.kind === "Archive") archive ??= b; arid ??= sec.planets.find((p) => !p.parent && surfaceType(p) === "arid") && { st, p: sec.planets.find((p) => !p.parent && surfaceType(p) === "arid") }; }
  }
  ok(!!archive && archive.rows.some((r) => r.give === "Culture") && archive.rows.length === 6, "an Archive's table keeps its six rows, the Culture row among them");
  if (arid) {
    const s = { id: "x", name: "X", planet: arid.p.id, plane: "space", x: 0, y: 0, by: "", pieces: [], items: {}, foundedAt: 0, lastPad: {} };
    eq([gasHere(arid.st, s), gasAt(arid.st, s)], ["Methane", null], "an arid world's gas is Methane, and a Condenser there draws none");
  } else ok(false, "an arid world was found to test the Condenser on");
  // A flagged block: the flag is put on the Battery for the length of this test.
  const battery = BLOCKS.find((b) => b.id === "battery"), stateOf = makeStateOf(state, ship, BASE);
  crewOf(state, ship.id).known = crewOf(state, ship.id).known.filter((b) => b !== "battery"); crewOf(state, ship.id).data = 99999;
  battery.notYet = true;
  ok(!idsOf(allRows(false, stateOf)).includes("battery"), "a flagged block is not listed with All off");
  const row = allRows(true, stateOf).find((r) => r.id === "battery");
  eq([row?.status, row?.tag, row?.cost], ["notyet", "NOT IN THE GAME YET", undefined], "with All on it is listed, labelled, without its cost");
  eq(act(state, ship, { type: "learn", block: "battery" }), "BATTERY: NOT IN THE GAME YET", "it cannot be learned");
  crewOf(state, ship.id).known.push("battery");
  eq(act(state, ship, { type: "place", structure: base.id, piece: { id: "nb", x: 3, y: 3, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block: "battery" } }), "BATTERY: NOT IN THE GAME YET", "nor placed, even by a crew that knew it");
  delete battery.notYet;
  crewOf(state, ship.id).known = crewOf(state, ship.id).known.filter((b) => b !== "battery");
  eq(BLOCKS.filter((b) => b.notYet).map((b) => b.id), [], "no block carries the flag: each does what its row says");
  // The nine blocks the climb never buys: each is priced, costs only items in the game, and is learned for its price.
  for (const id of ["battery", "ion", "extractor", "drill", "heavy", "refinery", "heatShield", "titanium", "largeBattery"]) {
    const b = BLOCKS.find((x) => x.id === id), before = crewOf(state, ship.id).data;
    const why = act(state, ship, { type: "learn", block: id });
    researchNow(state, crewOf(state, ship.id)); // plan 72: research takes 30 s; ended here (scripts/research-path.mjs times it)
    ok(why === null && b.price > 0 && crewOf(state, ship.id).data === before - b.price && lockReason(state, ship, id) === null && Object.keys(b.cost).every((n) => ITEMS.some((i) => i.name === n && !i.notYet)), `${b.name} is learned for ${b.price} Data and costs only items in the game (${why})`);
  }
}

// The guide (plan 52 as amended 2026-11-15): the next step's block is listed with All off even unlearned, marked next
// with the step's how; the items it needs are listed in Materials, marked next with their help, found or not; the
// window opens on Materials while items are missing, else on the block's tab.
{
  const { state, ship } = world();
  const stateOf = makeStateOf(state, ship, SHIP), g = { step: "learn", title: "Learn", how: "LEARN IT", block: "thruster", items: [], found: false, index: 7, total: 24 };
  const motion = tabRows("motion", false, stateOf, g), row = motion.find((r) => r.id === "thruster");
  ok(!!row && row.next && row.help === "LEARN IT" && (row.status === "learn" || row.status === "known" || row.status === "short"), "the guide's block is listed with All off and carries the step's how");
  ok(motion.filter((r) => r.next).length === 1, "only the guide's block is marked next");
  eq(guideTab(g), "motion", "with nothing missing the window opens on the block's tab");
  const g2 = { ...g, items: ["Titanium ore"] };
  eq(guideTab(g2), "motion", "with items missing the build window still opens on the block's tab (Materials is the Guide window's)");
  eq([...guideTabs(g2)].sort(), ["motion"], "the dot: the block's tab");
  eq(guideTab({ ...g, block: null }), null, "a step with no block points at no tab");
  const rows = itemRows(state, ship, false, g2, () => "NO TITANIUM ORE KNOWN ON THIS FACE: SCAN FOR IT"), ti = rows.find((r) => r.name === "Titanium ore");
  ok(!!ti && ti.next && rows[0] === ti && ti.lines.length > 0 && !ti.lines.some((l) => /TAP/.test(l)), "a needed item is listed first with All off, marked next, its help where it is found, no tap instruction");
  ok(!!ti && ti.go && /SCAN/.test(ti.go.reason) && ti.scan && !!ti.scan.reason, "it carries Go and, though not found yet, Scan, each with why it cannot run");
  ok(!itemRows(state, ship, false, null).some((r) => r.name === "Titanium ore" && !r.found), "with no guide an undiscovered item stays hidden with All off");
  const real = guideFor(state, ship);
  ok(real && typeof real.step === "string" && Array.isArray(real.items), "guideFor answers for a docked ship");
}

// Plan 71: the tabs the build window keeps; a cost against what is held; Data with what is unread.
{
  const { state, ship, base } = world();
  eq(BLOCK_TABS.map((t) => t.id), ["structure", "supply", "refinement", "power", "motion", "systems"], "the build window keeps the six block tabs");
  knowAll(state);
  const stateOf = makeStateOf(state, ship, SHIP);
  ok(visibleTabs(true, stateOf, { step: "mine", title: "", how: "", block: null, items: ["Quartz"], found: false, index: 1, total: 24 }).every((t) => t.id !== "materials"), "a guide that needs items adds no Materials tab to it");
  eq(costParts({ Stone: 3, Glass: 2 }, { Stone: 1 }), [{ name: "Stone", have: 1, want: 3, short: true }, { name: "Glass", have: 0, want: 2, short: true }], "a cost in parts: what is held, what is wanted, whether it is short");
  eq(heldText(costParts({ Stone: 3, Glass: 2 }, { Stone: 5 })), "Stone 5/3 · Glass 0/2", "and as the row writes it");
  ship.items = { Stone: 2 }; base.items = { Stone: 4, Glass: 1 };
  const held = heldOf(state, ship);
  eq([held.Stone, held.Glass], [6, 1], "what is held: the ship's cargo plus the base it is docked at");
  const row = tabRows("systems", false, stateOf, null, held).find((r) => r.id === "sensor"), want = BLOCKS.find((b) => b.id === "sensor").cost;
  eq(row?.held, costParts(want, held), "a learned row carries its cost against what is held");
  ok(!("held" in tabRows("systems", false, stateOf).find((r) => r.id === "sensor")), "with nothing to count against (the standalone builder) a row carries the plain cost only");
  crewOf(state, ship.id).known = crewOf(state, ship.id).known.filter((b) => b !== "thruster");
  const learn = tabRows("motion", true, stateOf, null, held).find((r) => r.id === "thruster");
  ok(learn?.status === "learn" && /^LEARN [\d,]+ DATA$/.test(learn.tag) && !("held" in learn) && stateOf("thruster").learn === true, "an unlearned row keeps its price and can be researched from the build window");
  eq([dataText(120, 0), dataText(120, 25), dataText(1200)], ["DATA 120", "DATA 120 (+25 UNREAD)", "DATA 1,200"], "Data in a window's head, with what is unread");
}

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
