// The goals track (plan 52), headless: each step completing from the sim's state, the log line, a
// new ship on a track of its own, a crew sharing a base's track (founding copies the founder's steps, setting down on a crewmate's pad
// joins theirs), the order not mattering, and the v15 to v16 migration.
// Usage: node scripts/goals-path.mjs
import { createWorld, spawnShip, step, found, placePiece, upgradeState, goalsFor, trackOf, planetAt, blockOf, GOALS, DT, PIECE_COLORS } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
const done = (state, ship) => goalsFor(state, ship).steps.filter((s) => s.done).map((s) => s.id);
let seq = 0;
const piece = (block, x, y = 0, extra = {}) => ({ id: `g${seq++}`, x, y, z: 0, kind: block === "solar" || block === "pad" ? "flat" : "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });

check("the steps follow the climb", GOALS.map((g) => g.id).join() === "mine,smelt,found,furnace,power,refine,thruster,orbit,trade,drone,leave,lab,mk2,refinery,warp", GOALS.map((g) => g.id).join());
check("the costs in the hows are the catalog's", GOALS.find((g) => g.id === "lab").how === Object.entries(blockOf("lab").cost).map(([k, n]) => `${n} ${k}`).join(", "));
check("the leave step says arid worlds need a Heat Shield", /Heat Shield/.test(GOALS.find((g) => g.id === "leave").how));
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
  check("setting down on an NPC base's pad keeps the ship's own track", trackOf(w, c) === c.id && goalsFor(w, c).base === c.name, trackOf(w, c));
  // Crew by an invite: a ship on its own track that becomes crew at a base moves to its track.
  const d = spawnShip(w, "DELTA"), home = w.sectors[w.galaxy.home].planets[0], at = planetAt(home, w.t).pos;
  Object.assign(d, { landed: null, surface: null, holding: home.id, x: at.x, y: at.y });
  found(w, d); run(w, 1);
  const theirs = w.structures.at(-1), e = spawnShip(w, "ECHO");
  run(w, 1);
  check("a ship that only joined nothing stays on its own track", trackOf(w, e) === e.id);
  theirs.access.members[e.id] = { name: e.name, role: "crew" }; run(w, 1);
  check("joined as crew, it moves to that base's track with the crew's steps", trackOf(w, e) === theirs.id && done(w, e).includes("found"), `${trackOf(w, e)}: ${done(w, e).join()}`);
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

const home = state.sectors[state.galaxy.home].planets[0], other = state.sectors[state.galaxy.home].planets[1];
a.landed = null; a.surface = null; a.holding = home.id; const at = planetAt(home, state.t).pos; a.x = at.x; a.y = at.y;
check("founding is accepted", found(state, a) === null);
run(state, 1);
const base = state.structures.at(-1);
check("off the ground, Reach orbit completes", done(state, a).includes("orbit"));
check("the founder moves to the new base's track, which starts with the founder's own steps", trackOf(state, a) === base.id && done(state, a).join() === "mine,smelt,found,orbit", done(state, a).join());
check("another ship's own track does not gain the base", trackOf(state, b) === b.id && !done(state, b).includes("found"));

base.pieces.push(piece("furnace", 1)); run(state, 1);
check("a welded Furnace completes its step", done(state, a).includes("furnace"));
base.pieces.push(piece("solar", 2), piece("solar", 3), piece("pad", 5, 5)); run(state, 1);
check("a Solar panel completes Power it", done(state, a).includes("power"));
base.items["Clay"] = 4; run(state, 1.5);
check("the base's Furnace at work completes Refine", done(state, a).includes("refine"));

const pad = base.pieces.find((q) => q.block === "pad");
b.landed = null; b.surface = null; b.holding = home.id; b.pad = { structure: base.id, piece: pad.id }; run(state, 1);
check("setting down on a crewmate's pad joins their track", trackOf(state, b) === base.id && done(state, b).join() === done(state, a).join());

state.drones = [...(state.drones ?? []), { id: "dz", name: "TEST", base: base.id, order: null, phase: "idle", reason: null, since: state.t, at: base.id, dest: base.id, t0: state.t, t1: state.t, items: {}, trips: 0, moved: 0 }];
run(state, 1);
check("a drone at the crew's base completes Build a drone", done(state, a).includes("drone"));
state.trade ??= { standing: {} }; state.trade.standing ??= {}; state.trade.standing["npc-0"] = { BRAVO: 1 };
run(state, 1);
check("a crewmate's first trade completes Trade at the depot", done(state, a).includes("trade") && state.log.some((l) => /TRADE AT THE DEPOT \(BRAVO\)/.test(l)));
base.pieces.push(piece("lab", 6)); run(state, 1);
check("steps done out of order count: the Lab before leaving", done(state, a).includes("lab") && !done(state, a).includes("leave"));
const there = planetAt(other, state.t).pos;
b.pad = null; b.holding = other.id; b.x = there.x; b.y = there.y; run(state, 1);
check("a crewmate holding at another planet completes Leave the home planet for the crew", done(state, a).includes("leave") && state.log.some((l) => /LEAVE THE HOME PLANET \(BRAVO\)/.test(l)));

state.unlocked.push("lab");
Object.assign(base.items, { "Aluminum ingot": 6, "Copper ingot": 40, "Zinc ingot": 40 });
a.holding = home.id; a.x = at.x; a.y = at.y; a.pad = { structure: base.id, piece: pad.id };
check("placing a Computer Mk.2", placePiece(state, a, base.id, { id: "mk2", x: 8, y: 8, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block: "computer2" }) === null);
run(state, 1);
check("completes Computer Mk.2", done(state, a).includes("mk2"));
base.pieces.push(piece("refinery", 7)); run(state, 1);
check("a Refinery completes Reach the Refinery", done(state, a).includes("refinery"));
check("a Thruster is not yet welded", !done(state, a).includes("thruster"));
a.pieces.push({ ...piece("thruster", 0, 0), kind: "slope", dir: "W" }); run(state, 1);
check("a Thruster welded on the ship completes Weld a Thruster", done(state, a).includes("thruster"));
a.sectorIndex = (state.galaxy.home + 1) % state.galaxy.count; run(state, 1);
const v = goalsFor(state, a);
check("being in another sector completes Warp, and the ladder", done(state, a).includes("warp") && v.count === v.total && v.next === -1, JSON.stringify(v.steps.filter((s) => !s.done)));

// v15 to v16: the goals field arrives empty and the first ticks fill it from the state.
{
  const old = structuredClone(state); old.v = 15; delete old.goals;
  upgradeState(old);
  check("a v15 state gets an empty goals track", old.v === createWorld("v", 0).v && old.goals && Object.keys(old.goals.of).length === 0);
  upgradeState(old);
  check("the migration is idempotent", old.v === createWorld("v", 0).v && Object.keys(old.goals.tracks).length === 0);
  run(old, 1);
  check("and the first tick credits what a crew already has", done(old, old.ships[0]).includes("refinery"));
}

console.log(failures ? `${failures} failures` : "all goals checks pass");
process.exitCode = failures ? 1 : 0;
