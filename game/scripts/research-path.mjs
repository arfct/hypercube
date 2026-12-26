// Research (plan 56): Data per crew from firsts (credited once), samples a figure fetches and the
// ship reads on setting down at a base with a Computer (regrown a day later), and Records a base's
// Computer reads from the pool; learning spends Data and is refused by name; a crewmate welds what
// the founder learned, a visitor from another crew is refused; the migration runs twice.
// Usage: node scripts/research-path.mjs
import * as S from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); };
const run = (state, seconds) => { for (let n = Math.round(seconds / S.DT); n > 0; n--) S.step(state, S.DT); };
let seq = 0;
const piece = (block, x, y = 0) => ({ id: `r${seq++}`, x, y, z: 0, kind: block === "solar" || block === "pad" ? "flat" : "cube", dir: "", profile: "straight", color: S.PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: 0 });

const s = S.createWorld("research", 0), home = S.homePlanet(s), crew = S.defaultCrew(s);
const a = S.spawnShip(s, "ALPHA"), b = S.spawnShip(s, "BRAVO");
run(s, 1);
check("a new crew starts with no Data and no firsts", crew.data === 0 && crew.firsts.length === 0);

// Firsts: the first time the crew holds an item, once.
a.items["Copper ore"] = 3; run(s, 1);
check(`the first Copper ore is worth ${S.firstWorth("Copper ore")} Data and is logged`, crew.data === 50 && crew.firsts.includes("Copper ore") && s.log.some((l) => l === "FIRST COPPER ORE: +50 DATA"));
b.items["Copper ore"] = 3; run(s, 1);
check("a crewmate holding the same raw adds nothing", crew.data === 50 && crew.firsts.length === 1);
a.items["Copper ingot"] = 1; run(s, 1);
check("a Copper ingot is a first at the material's worth", crew.firsts.includes("Copper ingot") && crew.data === 150, `${crew.data} ${crew.firsts}`);
check("a Record is no first", (a.items.Record = 1, run(s, 1), crew.data === 150 && !crew.firsts.includes("Record")));
delete a.items.Record;

// Learning: refused by name, then spent.
check("an unknown block is refused", S.learn(s, a, "nope") === "UNKNOWN BLOCK");
check("a starter block is already known", S.learn(s, a, "furnace") === "ALREADY KNOWN");
check(`the Antigravity field needs ${S.priceOf("thruster")}`, S.learn(s, a, "computer2") === "NEEDS 400 DATA" && S.lockReason(s, a, "thruster") === "LEARN ANTIGRAVITY FIELD: 150 DATA");
// Research takes time (plan 72, Decision 1): the Data is spent at once, the block is known RESEARCH_SECONDS later, one at a time.
const tLearn = s.t;
check("learning the Thruster spends the Data and starts its research", S.act(s, a, { type: "learn", block: "thruster" }) === null && crew.data === 0 && !crew.known.includes("thruster") && crew.research?.block === "thruster" && crew.research.t0 === tLearn && crew.research.t1 === tLearn + S.RESEARCH_SECONDS && S.RESEARCH_SECONDS === 30);
check("the log says so", s.log.some((l) => l === "ALPHA IS RESEARCHING ANTIGRAVITY FIELD: 30 S"), s.log.at(-1));
check("under research it is not yet welded: RESEARCHING ANTIGRAVITY FIELD", S.lockReason(s, a, "thruster") === "RESEARCHING ANTIGRAVITY FIELD" && S.researchOf(s, b)?.block === "thruster" && Math.abs(S.researchLeft(s, a) - 30) < 1e-6);
crew.data = 1000;
check("a second learn is refused while one runs, by a crewmate too, and spends nothing", S.learn(s, b, "computer2") === "RESEARCHING ANTIGRAVITY FIELD" && S.learn(s, a, "thruster") === "RESEARCHING ANTIGRAVITY FIELD" && crew.data === 1000);
crew.data = 0;
run(s, S.RESEARCH_SECONDS - 0.5);
check("half a second short it is still unknown", !crew.known.includes("thruster") && S.researchLeft(s, a) > 0.4);
run(s, 0.6);
check("at 30 s it is known, the research cleared and logged", crew.known.includes("thruster") && !crew.research && S.lockReason(s, a, "thruster") === null && s.log.some((l) => l === `${crew.name.toUpperCase()} LEARNED ANTIGRAVITY FIELD`), s.log.at(-1));
// Counted while away: a world that sleeps across t1 wakes with the block known, by the closed form and by ticks.
for (const gap of [20, 3600 * 5]) {
  const w = S.createWorld("research-away", 0), sh = S.spawnShip(w, "AWAY"), c = S.defaultCrew(w);
  run(w, 1); c.data = 150;
  const ok = S.learn(w, sh, "thruster") === null, saved = JSON.parse(JSON.stringify(w));
  S.upgradeState(saved);
  const short = S.fastForward(saved, gap);
  const c2 = S.defaultCrew(saved), want = gap >= S.RESEARCH_SECONDS;
  check(`away ${gap} s through a save: the Antigravity field is ${want ? "known on waking, with its line" : "still under research"}`, ok && c2.known.includes("thruster") === want && !!c2.research === !want && (!want || [...saved.log, ...(Array.isArray(short) ? short : short?.lines ?? [])].some((l) => /LEARNED ANTIGRAVITY FIELD/i.test(l))), JSON.stringify(c2.research));
}
check("a crewmate may weld it", S.lockReason(s, b, "thruster") === null, S.lockReason(s, b, "thruster"));
const visitor = S.spawnShip(s, "VISITOR");
S.newCrew(s, "crew-v", "VISITORS", { ...crew.home }, visitor);
check("a ship of another crew may not", S.lockReason(s, visitor, "thruster") === "LEARN ANTIGRAVITY FIELD: 150 DATA");
check("the goals ladder has a Learn step before the Thruster, naming the price", S.GOALS.findIndex((g) => g.id === "learn") === S.GOALS.findIndex((g) => g.id === "thruster") - 1 && /150 Data/.test(S.GOALS.find((g) => g.id === "learn").how));

// Samples: laid by the seed, fetched by the figure, read on setting down at a base with a Computer.
const face = a.face, cells = S.sampleCells(s, home, face), layout = S.layoutOf(s, home, face), side = layout.side;
check(`the home face has ${S.SAMPLES_HOME} samples on clear ground, apart from each other`, cells.length === S.SAMPLES_HOME && cells.every((i) => layout.ground(i % side, Math.floor(i / side)) === S.CLEAR));
check("the same seed lays the same samples", S.sampleCells(S.createWorld("research", 0), home, face).join() === cells.join());
check("the landing face's samples are worth 25, the moon's 100", S.sampleWorth(s, home, face) === 25 && S.sampleWorth(s, home, (face + 1) % 6) === 50);
const cell = cells[0], sx = cell % side, sy = Math.floor(cell / side);
S.act(s, a, { type: "found" }); const base = s.structures.at(-1); base.pieces.push(piece("pad", 14, 10));
a.x = (sx + 2.5) * S.CELL_UNITS; a.y = (sy + 0.5) * S.CELL_UNITS; S.surfaceStateOf(s, home, face); S.revealCircle(s, S.surfaceKey(home.id, face), crew.id, side, sx, sy, 2);
check("the figure is sent to a sample in sight", S.act(s, a, { type: "sample", x: sx, y: sy }) === null && a.figure?.task === "sample", s.log.at(-1));
run(s, 60);
check(`he brings back its worth unread (${a.unread})`, !a.figure && a.unread === 25 && crew.data === 0, `${crew.data} ${crew.firsts}`);
check("the sample is gone from the cell", !S.sampleAt(s, home, face, sx, sy) && S.samplesFor(s, home, face).find((q) => q.x === sx && q.y === sy)?.up === false);
check("the figure is refused an empty cell", S.act(s, a, { type: "sample", x: sx, y: sy }) === "NO SAMPLE THERE");
a.items = {}; a.x = (base.x + 14) * S.CELL_UNITS; a.y = (base.y + 18) * S.CELL_UNITS; a.speed = 0;
check(`the ship docks at its base (${S.canDock(s, a)})`, S.dock(s, a) === null && a.pad?.structure === base.id);
check("setting down at a base with a Computer reads it into the crew's Data", a.unread === 0 && crew.data === 25 && s.log.some((l) => l === "SAMPLES READ: +25 DATA"));
s.t += S.SAMPLE_DAY_SECONDS;
check("a day later the sample has regrown", S.sampleAt(s, home, face, sx, sy));

// Records: a wreck carries one; a base's Computer reads one every 10 s from the pool.
base.items.Record = 2; crew.data = 0;
run(s, S.RECORD_READ_SECONDS + 1.1);
check(`the Computer reads a Record for ${S.RECORD_WORTH} Data`, base.items.Record === 1 && crew.data === 500 && s.log.some((l) => l === "RECORD READ: +500 DATA"), `${base.items.Record} ${crew.data}`);
run(s, S.RECORD_READ_SECONDS);
check("and the next ten seconds later", !base.items.Record && crew.data === 1000);
check("the Record is an exotic with its glyph", S.itemOf("Record")?.symbol === "🝮");
{
  const w = S.createWorld("wreck", 0), v = S.spawnShip(w, "V");
  v.pieces = S.defaultHull(v.id, "thruster");
  const wreck = S.wreckShip(w, v, "test");
  check("a wreck carries a Record", wreck?.items.Record === 1 && v.unread === 0);
}
{
  const archive = s.structures.find((q) => S.isNpcBase(q) && q.npc?.kind === "Archive") ?? null;
  check("an Archive sells Records on a sixth row", !archive || archive.npc.rows.some((r) => r.give === "Record"), archive ? archive.npc.rows.map((r) => r.give).join() : "no Archive in the home sector");
}

// The migration: the welded-once set is what the crew knows; twice without change.
{
  const w = S.createWorld("old", 0); S.spawnShip(w, "P");
  const old = structuredClone(w); old.v = 20; delete old.crews; delete old.defaultCrew; for (const sh of old.ships) delete sh.crew; old.unlocked = ["alembic"];
  S.upgradeState(old);
  check("a v20 world's welded-once blocks are known to its crew", S.defaultCrew(old).known.includes("alembic") && old.unlocked === undefined);
  const once = JSON.stringify(old); S.upgradeState(old);
  check("a second load changes nothing", JSON.stringify(old) === once);
}

// The Material sensor (plan 47 as amended 2026-11-15): it opens no view and shows nothing by itself; a Scan for a
// material shows that material's fields on the face it is on, to its crew, and only that face.
{
  const w = S.createWorld("sight", 0), sh = S.spawnShip(w, "EYE");
  run(w, 1);
  check("every view is open without a Sensor", ["planet", "system", "galaxy", "surface", "structure", "ship"].every((t) => S.canZoomOut(w, sh, t) === null));
  const p = S.planetById(w, sh.surface), face = S.faceOf(sh, p), fields = S.layoutOf(w, p, face).fields;
  const hidden = fields.findIndex((f, i) => !S.fieldKnown(w, sh, p, face, i)), ore = hidden >= 0 ? fields[hidden].ore : null;
  check("on a new face some field is in fog", !!p && hidden >= 0, { surface: sh.surface, fields: fields.length });
  check("without a Sensor a scan is refused", S.scanReason(w, sh, ore) === "NEEDS A MATERIAL SENSOR ON THIS FACE", S.scanReason(w, sh, ore));
  sh.pieces.push({ ...piece("sensor", 9, 9), welded: false });
  check("a Sensor frame not yet welded senses nothing", !S.sensesFace(w, sh, p, face));
  sh.pieces.pop(); sh.pieces.push(piece("sensor", 9, 9));
  check("a welded Material sensor shows nothing by itself", S.sensesFace(w, sh, p, face) && !S.fieldKnown(w, sh, p, face, hidden));
  check("a material the crew has not found can be scanned for", !S.researched(w, sh, ore) && S.scanMaterial(w, sh, ore) === null, S.scanReason(w, sh, ore));
  check("the scan does not count as finding it", !S.researched(w, sh, ore));
  check("what has no field cannot be scanned for", S.scanMaterial(w, sh, "Scrap") === "NOTHING TO SCAN FOR");
  check("the scan shows every field of that ore on the face, and no other ore's", fields.every((f, i) => f.ore !== ore || S.fieldKnown(w, sh, p, face, i)) && fields.some((f, i) => f.ore !== ore && !S.fieldKnown(w, sh, p, face, i)));
  const other = face === 0 ? 1 : face - 1;
  check("and nothing on another face", S.scannedOres(w, sh, p, other).length === 0);
  check("a raw scans for itself, a refined item for its raw, a gas or composite for nothing", S.bedOf("Stone") === "Stone" && S.bedOf("Glass") === "Quartz" && S.bedOf("Titanium ingot") === "Titanium ore" && S.bedOf("Scrap") === null);
  const mate = S.spawnShip(w, "MATE"); run(w, 0.2);
  check("a crewmate on the same face shares the scan", S.crewOf(w, sh.id) === S.crewOf(w, mate.id) && S.scannedOres(w, mate, p, face).includes(ore));
  check("a Material sensor is a stage 1 starter block of Stone (the first goal)", S.blockOf("sensor").stage === "S1" && S.priceOf("sensor") === 0 && S.STARTER_KNOWN.includes("sensor") && Object.keys(S.blockOf("sensor").cost).join() === "Stone");
}

// Plan 50, amended: learning is per crew, and a learned block welds on any base of the crew, whatever its Core.
{
  check("the Core's tier refuses no weld", S.weldTierReason(s, a, "any", "warpDrive") === null);
}

// v21 to v22: the Graphite raw is Coal, everywhere, and its first is not paid twice.
{
  const w = S.createWorld("coal", 0), sh = S.spawnShip(w, "MINER");
  run(w, 1);
  const old = structuredClone(w); old.v = 21;
  old.ships[0].items.Graphite = 4; old.ships[0].items.Coal = 1; S.defaultCrew(old).firsts.push("Graphite");
  S.upgradeState(old);
  check("a v21 world's Graphite is Coal", old.v >= 22 && old.ships[0].items.Coal === 5 && !("Graphite" in old.ships[0].items) && S.defaultCrew(old).firsts.includes("Coal") && !S.defaultCrew(old).firsts.includes("Graphite"));
  check("Coal is a raw that refines to Carbon and burns in the Generator", S.itemOf("Coal")?.refinesTo === "Carbon" && S.blockOf("generator").fuel.item === "Coal" && !S.itemOf("Graphite"));
}

// v22 to v23: the Orbital thruster is Launch thrusters, on ships, bases and in what a crew knows; a
// ship with them gets the Propellant reserve once; a ship's burn is kept per fuel; twice without change.
{
  const w = S.createWorld("fold", 0), sh = S.spawnShip(w, "FOLD");
  run(w, 1);
  const old = structuredClone(w); old.v = 22;
  const os = old.ships[0];
  os.pieces.push(piece("orbitalThruster", 9, 9)); os.burn = 0.5; S.defaultCrew(old).known.push("orbitalThruster", "launchThruster");
  S.upgradeState(old);
  const crew = S.defaultCrew(old);
  check("a v22 Orbital thruster loads as Launch thrusters", old.v === S.STATE_VERSION && !os.pieces.some((q) => q.block === "orbitalThruster") && os.pieces.some((q) => q.block === "launchThruster" && q.welded));
  check("the crew that knew it knows Launch thrusters, once", !crew.known.includes("orbitalThruster") && crew.known.filter((b) => b === "launchThruster").length === 1);
  check("the ship gets the Propellant reserve and keeps its Carbon burn", os.items.Propellant === S.FUEL_RESERVE && os.burn.Carbon === 0.5, JSON.stringify({ items: os.items, burn: os.burn }));
  const once = JSON.stringify(old); S.upgradeState(old);
  check("a second load changes nothing", JSON.stringify(old) === once);
  check("Launch thrusters reach the moon (the Orbital thruster's reach)", S.reachOfBlock("launchThruster") === S.REACH.launch && !("orbital" in S.REACH));
  void sh;
}

if (failures) { console.log(`${failures} research check(s) failed`); process.exit(1); }
console.log("all research checks passed");
