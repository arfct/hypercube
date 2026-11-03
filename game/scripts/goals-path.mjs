// The goals track (plan 52), headless: each step completing from the sim's state, the log line, a
// crew sharing a base's track (founding copies the hub's steps, setting down on a crewmate's pad
// joins theirs), the order not mattering, and the v15 to v16 migration.
// Usage: node scripts/goals-path.mjs
import { createWorld, spawnShip, step, found, placePiece, upgradeState, goalsFor, trackOf, planetAt, GOALS, DT, PIECE_COLORS } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
const done = (state, ship) => goalsFor(state, ship).steps.filter((s) => s.done).map((s) => s.id);
let seq = 0;
const piece = (block, x, y = 0, extra = {}) => ({ id: `g${seq++}`, x, y, z: 0, kind: block === "solar" || block === "pad" ? "flat" : "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });

const state = createWorld("goals", Date.now());
const a = spawnShip(state, "ALPHA"), b = spawnShip(state, "BRAVO");
run(state, 1.1);
check("a new world starts every ship on the hub's track with nothing done", trackOf(state, a) === "hub" && done(state, a).length === 0 && goalsFor(state, a).next === 0 && goalsFor(state, a).total === GOALS.length);

a.items["Aluminum ore"] = 3; run(state, 1);
check("ore in the hold completes Mine ore", done(state, a).includes("mine") && state.log.some((l) => l === "GOAL 1/11: MINE ORE (ALPHA)"), state.log.at(-1));
run(state, 10.5);
check("the Kit's ingot completes Smelt at the Kit", done(state, a).includes("smelt"), JSON.stringify(a.items));
check("a crewmate on the hub's track shares both", done(state, b).join() === "mine,smelt");

const home = state.sectors[state.galaxy.home].planets[0], other = state.sectors[state.galaxy.home].planets[1];
a.landed = null; a.holding = home.id; const at = planetAt(home, state.t).pos; a.x = at.x; a.y = at.y;
check("founding is accepted", found(state, a) === null);
run(state, 1);
const base = state.structures.at(-1);
check("the founder moves to the new base's track, which starts with the hub's steps", trackOf(state, a) === base.id && done(state, a).join() === "mine,smelt,found");
check("the hub's track does not gain the base", trackOf(state, b) === "hub" && !done(state, b).includes("found"));

base.pieces.push(piece("furnace", 1)); run(state, 1);
check("a welded Furnace completes its step", done(state, a).includes("furnace"));
base.pieces.push(piece("solar", 2), piece("solar", 3), piece("pad", 5, 5)); run(state, 1);
check("a Solar panel completes Power it", done(state, a).includes("power"));
base.items["Clay"] = 4; run(state, 1.5);
check("the base's Furnace at work completes Refine", done(state, a).includes("refine"));

const pad = base.pieces.find((q) => q.block === "pad");
b.landed = null; b.holding = home.id; b.pad = { structure: base.id, piece: pad.id }; run(state, 1);
check("setting down on a crewmate's pad joins their track", trackOf(state, b) === base.id && done(state, b).join() === done(state, a).join());

base.pieces.push(piece("lab", 6)); run(state, 1);
check("steps done out of order count: the Lab before leaving", done(state, a).includes("lab") && !done(state, a).includes("leave"));
const there = planetAt(other, state.t).pos;
b.pad = null; b.holding = other.id; b.x = there.x; b.y = there.y; run(state, 1);
check("a crewmate holding at another planet completes Leave the home planet for the crew", done(state, a).includes("leave") && state.log.some((l) => /LEAVE THE HOME PLANET \(BRAVO\)/.test(l)));

state.unlocked.push("lab");
Object.assign(base.items, { "Aluminum ingot": 4, "Copper ingot": 2, Glass: 2 });
a.holding = home.id; a.x = at.x; a.y = at.y; a.pad = { structure: base.id, piece: pad.id };
check("placing a Computer Mk.2", placePiece(state, a, base.id, { id: "mk2", x: 8, y: 8, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block: "computer2" }) === null);
run(state, 1);
check("completes Computer Mk.2", done(state, a).includes("mk2"));
base.pieces.push(piece("refinery", 7)); run(state, 1);
check("a Refinery completes Reach the Refinery", done(state, a).includes("refinery"));
a.sectorIndex = (state.galaxy.home + 1) % state.galaxy.count; run(state, 1);
const v = goalsFor(state, a);
check("being in another sector completes Warp, and the ladder", done(state, a).includes("warp") && v.count === v.total && v.next === -1, JSON.stringify(v.steps.filter((s) => !s.done)));

// v15 to v16: the goals field arrives empty and the first ticks fill it from the state.
{
  const old = structuredClone(state); old.v = 15; delete old.goals;
  upgradeState(old);
  check("a v15 state gets an empty goals track", old.v === createWorld("v", 0).v && old.goals && Object.keys(old.goals.of).length === 0);
  upgradeState(old);
  check("the migration is idempotent", old.v === createWorld("v", 0).v && old.goals.tracks.hub && Object.keys(old.goals.tracks).length === 1);
  run(old, 1);
  check("and the first tick credits what a crew already has", done(old, old.ships[0]).includes("refinery"));
}

console.log(failures ? `${failures} failures` : "all goals checks pass");
process.exitCode = failures ? 1 : 0;
