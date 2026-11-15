// The goals track (plan 52), headless: each step completing from the sim's state, the log line, one
// checklist per ship whatever base it is at, a base's steps counting for a ship at it or crew at it,
// the order not mattering, base tracks from before merged in, and the v15 to v16 migration.
// Usage: node scripts/goals-path.mjs
import { knowAll } from "../client/sim/index.js";
import { defaultHull, descend, createWorld, spawnShip, step, found, placePiece, upgradeState, goalsFor, guideFor, trackOf, planetAt, blockOf, GOALS, DT, PIECE_COLORS } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
const done = (state, ship) => goalsFor(state, ship).steps.filter((s) => s.done).map((s) => s.id);
let seq = 0;
const piece = (block, x, y = 0, extra = {}) => ({ id: `g${seq++}`, x, y, z: 0, kind: block === "solar" || block === "pad" ? "flat" : "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });

check("the steps follow the climb", GOALS.map((g) => g.id).join() === "sensor,mine,smelt,found,power,furnace,refine,learn,thruster,lab,mk2,flight,cross,propellant,mk3,orbit,moon,fabricator,mk4,leave,trade,drone,mk5,warp", GOALS.map((g) => g.id).join());
// A how is one line on a phone (32 cells; 2026-11-15); the block's cost is on its row, not in the how.
check("every how is one line, 32 characters or fewer", GOALS.every((g) => g.how.length <= 32), GOALS.filter((g) => g.how.length > 32).map((g) => g.id));
{ const C = await import("../client/sim/catalog.js"), long = [...C.BLOCKS, ...C.ITEMS].filter((x) => x.hint && x.hint.length > 32).map((x) => x.id ?? x.name);
  check("every riddle is one line, 32 characters or fewer", long.length === 0, long); }
check("the leave step's block is Launch thrusters Mk2", blockOf(GOALS.find((g) => g.id === "leave").block).name === "Launch thrusters Mk2");
check("the orbit step names Propellant and the warp step Quintessence", /Propellant/.test(GOALS.find((g) => g.id === "orbit").how) && /Quintessence/.test(GOALS.find((g) => g.id === "warp").how));
{
  // A new ship's starting cargo is not a smelt: smelting counts only after the ore.
  const w = createWorld("goals smelt", 0), c = spawnShip(w, "CHARLIE");
  c.items = { "Aluminum ingot": 2, Carbon: 5 }; run(w, 1.1);
  check("an ingot aboard before any ore does not complete Smelt", !done(w, c).includes("smelt"), done(w, c).join());
  c.items["Aluminum ore"] = 3; run(w, 1);
  check("the ore then completes Mine, and Smelt with it", done(w, c).join() === "mine,smelt", done(w, c).join());
  // Docking at an NPC base keeps the ship on its own track.
  const npc = w.structures.find((q) => q.id.startsWith("npc-")), npad = npc.pieces.find((q) => q.block === "pad");
  c.landed = null; c.pad = { structure: npc.id, piece: npad.id }; run(w, 1);
  check("setting down on an NPC base's pad keeps the ship's own checklist", trackOf(w, c) === c.id && goalsFor(w, c).base === c.name, trackOf(w, c));
  // Crew by an invite: the base's steps count for the crew member, on its own checklist.
  const d = spawnShip(w, "DELTA"), home = w.sectors[w.galaxy.home].planets[0], at = planetAt(home, w.t).pos;
  Object.assign(d, { landed: null, surface: null, holding: home.id, x: at.x, y: at.y });
  found(w, d); run(w, 1);
  const theirs = w.structures.at(-1), e = spawnShip(w, "ECHO");
  run(w, 1);
  check("a ship away from every base has no base step", !done(w, e).includes("found"), done(w, e).join());
  theirs.access.members[e.id] = { name: e.name, role: "crew" }; run(w, 1);
  check("joined as crew, the base's steps count on its own checklist", trackOf(w, e) === e.id && done(w, e).includes("found"), `${trackOf(w, e)}: ${done(w, e).join()}`);
}

const state = createWorld("goals", Date.now());
const a = spawnShip(state, "ALPHA"), b = spawnShip(state, "BRAVO");
run(state, 1.1);
check("a new world starts every ship on a track of its own with nothing done", trackOf(state, a) === a.id && trackOf(state, b) === b.id && done(state, a).length === 0 && goalsFor(state, a).next === 0 && goalsFor(state, a).total === GOALS.length);

a.items["Aluminum ore"] = 3; run(state, 1);
check("ore in the hold completes Mine ore", done(state, a).includes("mine") && state.log.some((l) => l === `GOAL 1/${GOALS.length}: MINE ORE (ALPHA)`), state.log.at(-1));
run(state, 10.5);
check("the Kit's ingot completes Smelt at the Kit", done(state, a).includes("smelt"), JSON.stringify(a.items));
check("another new ship's track is its own: nothing done", done(state, b).length === 0);
check("the rover on the ground has not reached orbit", !done(state, a).includes("orbit"));

const home = state.sectors[state.galaxy.home].planets[0], other = state.sectors[state.galaxy.home].planets.find((p) => p.id !== home.id && !p.home);
a.landed = null; a.surface = null; a.holding = home.id; const at = planetAt(home, state.t).pos; a.x = at.x; a.y = at.y;
check("founding is accepted", found(state, a) === null);
run(state, 1);
const base = state.structures.at(-1);
check("off the ground, Reach orbit completes", done(state, a).includes("orbit"));
check("the founder keeps one checklist, with the base's step on it", trackOf(state, a) === a.id && done(state, a).join() === "mine,smelt,found,orbit", done(state, a).join());
check("a ship away from the base does not gain it", trackOf(state, b) === b.id && !done(state, b).includes("found"));

base.pieces.push(piece("furnace", 1)); run(state, 1);
check("a welded Furnace completes its step", done(state, a).includes("furnace"));
base.pieces.push(piece("solar", 2), piece("solar", 3), piece("pad", 5, 5)); run(state, 1);
check("a Solar panel completes Power it", done(state, a).includes("power"));
base.items["Clay"] = 4; run(state, 1.5);
check("the base's Furnace at work completes Refine", done(state, a).includes("refine"));

const pad = base.pieces.find((q) => q.block === "pad");
b.landed = null; b.surface = null; b.holding = home.id; b.pad = { structure: base.id, piece: pad.id }; run(state, 1);
check("visiting a crewmate's base completes its base steps on the visitor's own checklist", trackOf(state, b) === b.id && ["found", "power", "furnace", "refine"].every((id) => done(state, b).includes(id)), done(state, b).join());

state.drones = [...(state.drones ?? []), { id: "dz", name: "TEST", base: base.id, order: null, phase: "idle", reason: null, since: state.t, at: base.id, dest: base.id, t0: state.t, t1: state.t, items: {}, trips: 0, moved: 0 }];
run(state, 1);
check("a drone at the crew's base completes Build a drone", done(state, a).includes("drone"));
state.trade ??= { standing: {} }; state.trade.standing ??= {}; state.trade.standing["npc-0"] = { [b.crew.crewId]: 1 };
run(state, 1);
check("a crewmate's first trade completes Trade at the depot", done(state, a).includes("trade") && state.log.some((l) => /TRADE AT THE DEPOT \((ALPHA|BRAVO)\)/.test(l)));
base.pieces.push(piece("alembic", 6)); run(state, 1);
check("steps done out of order count: the Alembic before leaving", done(state, a).includes("lab") && !done(state, a).includes("leave"));
const there = planetAt(other, state.t).pos;
b.pad = null; b.holding = other.id; b.x = there.x; b.y = there.y; run(state, 1);
check("holding at another planet completes Leave the well for that ship only", done(state, b).includes("leave") && !done(state, a).includes("leave") && state.log.some((l) => /LEAVE THE WELL \(BRAVO\)/.test(l)));

knowAll(state);
Object.assign(base.items, { Stone: 6, Glass: 4, "Copper ingot": 20, "Iron ingot": 20 });
a.holding = home.id; a.x = at.x; a.y = at.y; a.pad = { structure: base.id, piece: pad.id };
check("placing a Computer Mk.2", placePiece(state, a, base.id, { id: "mk2", x: 8, y: 8, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block: "computer2" }) === null);
run(state, 1);
check("completes Computer Mk.2", done(state, a).includes("mk2"));
// The later steps, read from the state as they would be set by the climb.
a.pieces.push({ ...piece("flightThruster", 1, 0), kind: "slope", dir: "W" }); a.crossed = true; a.items.Propellant = 1;
base.pieces.push(piece("fabricator", 7)); base.pieces.find((q) => q.block === "computer2").block = "computer5";
run(state, 1);
check("a Flight engine Mk2, a crossing, Propellant, a Fabricator and a Core Mk.5 complete their steps", ["flight", "cross", "propellant", "mk3", "fabricator", "mk4", "mk5"].every((id) => done(state, a).includes(id)), done(state, a).join());
const moon = state.sectors[state.galaxy.home].moons.find((m) => m.parent === home.id);
if (moon) {
  b.pieces = defaultHull(b.id, "launchThruster"); b.items = { Carbon: 6, Propellant: 6 }; b.pad = null; b.holding = home.id;
  const pos = planetAt(home, state.t).pos; b.x = pos.x; b.y = pos.y;
  const why = descend(state, b, moon.id); if (why) console.log("     descend:", why);
  run(state, 1);
}
check("landing on the home planet's moon completes Land on the moon for that ship", !moon || (done(state, b).includes("moon") && !done(state, a).includes("moon")), moon?.name ?? "no moon");
check("a Flight engine welded on the ship completes Weld a Flight engine", done(state, a).includes("thruster"));
a.sectorIndex = (state.galaxy.home + 1) % state.galaxy.count; run(state, 1);
const v = goalsFor(state, a);
check("being in another sector completes Warp, and every step but the two this ship did not fly", done(state, a).includes("warp") && v.steps.filter((s) => !s.done).map((s) => s.id).sort().join() === (moon ? "leave,moon,sensor" : "leave,sensor"), JSON.stringify(v.steps.filter((s) => !s.done).map((s) => s.id)));

// A world saved with base tracks: a ship that followed one keeps every step it had, on its own checklist.
{
  const w = createWorld("goals merge", 0), f = spawnShip(w, "FOXTROT");
  run(w, 1.1);
  w.goals.tracks["old-base"] = { mine: 5, smelt: 6, power: 7 }; w.goals.tracks[f.id] = { mine: 9 }; w.goals.of[f.name] = "old-base";
  run(w, 1);
  check("a base track from before merges into its follower's checklist, the earlier time kept", ["mine", "smelt", "power"].every((id) => done(w, f).includes(id)) && w.goals.tracks[f.id].mine === 5 && w.goals.of[f.name] === undefined && !w.goals.tracks["old-base"], JSON.stringify(w.goals));
}

// v15 to v16: the goals field arrives empty and the first ticks fill it from the state.
{
  const old = structuredClone(state); old.v = 15; delete old.goals;
  upgradeState(old);
  check("a v15 state gets an empty goals track", old.v === createWorld("v", 0).v && old.goals && Object.keys(old.goals.of).length === 0);
  upgradeState(old);
  check("the migration is idempotent", old.v === createWorld("v", 0).v && Object.keys(old.goals.tracks).length === 0);
  run(old, 1);
  check("and the first tick credits what a crew already has", done(old, old.ships[0]).includes("fabricator"));
}

// The build window's guide (plan 52 as amended 2026-11-15): the next step's block and what it still needs.
{
  const w = createWorld("guide", 0), g = spawnShip(w, "GOLF");
  run(w, 1.1);
  const first = guideFor(w, g);
  check("a new ship's guide is the Sensor, needing Stone", first && first.step === "sensor" && first.block === "sensor" && first.items.join() === "Stone" && first.index === 0, JSON.stringify(first));
  g.items.Stone = 3;
  check("with 3 Stone aboard the Sensor needs nothing more", guideFor(w, g).items.length === 0, JSON.stringify(guideFor(w, g)));
  run(w, 1);
  check("Stone alone does not complete Mine ore", !done(w, g).includes("mine"), done(w, g).join());
  g.items = {}; g.pieces.push(piece("sensor", 9, 9)); run(w, 1);
  const next = guideFor(w, g);
  check("a welded Sensor completes the step and the guide moves on to Quartz and Clay", done(w, g).includes("sensor") && next.step === "mine" && next.items.join() === "Quartz,Clay", JSON.stringify(next));
  w.goals.tracks[g.id] = Object.fromEntries(GOALS.slice(0, GOALS.findIndex((x) => x.id === "power")).map((x) => [x.id, 0]));
  const power = guideFor(w, g);
  check("a block step lists the cost items missing and what each is made from", power.step === "power" && power.block === "generator" && ["Stone", "Glass", "Quartz", "Ceramic", "Clay"].every((k) => power.items.includes(k)), JSON.stringify(power));
  w.goals.tracks[g.id] = Object.fromEntries(GOALS.map((x) => [x.id, 0]));
  check("with every step done there is no guide", guideFor(w, g) === null);
}

console.log(failures ? `${failures} failures` : "all goals checks pass");
process.exitCode = failures ? 1 : 0;
