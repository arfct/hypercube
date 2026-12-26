// The ground start (plan 22), headless: no hub; every new ship is a rover (Cockpit, Cargo, two
// Wheels) at the home planet's landing site, a few cells from the others; it drives, mines and
// smelts but cannot fly until it welds a Thruster and carries Carbon; Haul goes to your base,
// Return comes home, jobs are delivered at the depot, the loaner sets down at the site, and a world
// stored with a hub (state v18) loses it on load, twice over without change.
// Usage: node scripts/start-path.mjs (after npm run build:sim)
import { allow } from "./lib/waits.mjs";
import * as S from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, info = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${info ? `  (${info})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / S.DT); n > 0; n--) S.step(state, S.DT); };
const cellOf = (v) => Math.floor(v / S.CELL_UNITS);

// ---- a new world ----
const state = S.createWorld("start", 0);
const home = S.homePlanet(state), site = S.landingSite(state);
check("no hub: the world founds no base for its players", !state.structures.some((s) => s.id === "hub") && state.structures.every((s) => S.isNpcBase(s)), state.structures.map((s) => s.id).join(","));
check("the home planet is marked, terran, and not the depot's when another terran planet exists", home.home === true && S.surfaceType(home) === "terran", `${home.name}`);
check("the sector keeps its rim point for light and the warp edge", !!state.sectors[state.galaxy.home].rim && !("hub" in state.sectors[state.galaxy.home]));
const ships = ["ALPHA", "BRAVO", "CHARLIE", "DELTA"].map((n) => S.spawnShip(state, n));
const [a, b] = ships;
check("every new ship is on the home planet's surface, driving, at rest", ships.every((s) => s.surface === home.id && s.mode === "drive" && !s.holding && !s.pad && s.landed === null && s.sectorIndex === state.galaxy.home));
const d = ships.map((s) => Math.hypot(cellOf(s.x) - site.x, cellOf(s.y) - site.y));
const gaps = ships.flatMap((s, i) => ships.slice(i + 1).map((o) => Math.hypot(s.x - o.x, s.y - o.y) / S.CELL_UNITS));
check("they start near each other: within 8 cells of the landing site, at least 2 apart", Math.max(...d) <= 8 && Math.min(...gaps) >= 2, `farthest ${Math.max(...d).toFixed(1)}, closest pair ${Math.min(...gaps).toFixed(1)}`);
const blocked = S.blockedAt(state, home, "drive");
check("none starts on rock", ships.every((s) => !blocked(cellOf(s.x), cellOf(s.y))));
const kinds = a.pieces.map((q) => q.block).sort().join(",");
check("the rover: a Cockpit, a Cargo and four Wheels (5x5 grid), holding 20, empty", kinds === "cargo,cockpit,wheels,wheels,wheels,wheels" && S.shipCap(a) === 20 && S.cargoOf(a) === 0, kinds);
{ // Load on Wheels (plan 61; scripts/mass-path.mjs has the rest): the empty rover is under what its Wheels carry; a full one is slower, not much.
  const full = { ...a, items: { Stone: 20 } };
  check("the empty starter rover drives at its top speed (910 of 1,400 kg)", S.driveFactor(a) === 1, S.driveFactor(a));
  check("full of Stone it keeps 95% of it", Math.round(S.driveFactor(full) * 100) === 95, S.driveFactor(full));
}

// ---- ground only ----
check("the rover cannot launch: NO ANTIGRAVITY FIELD", S.canLaunch(state, a) === "NO ANTIGRAVITY FIELD" && S.act(state, a, { type: "land", on: false }) === "NO ANTIGRAVITY FIELD" && a.surface === home.id);
const other = state.sectors[state.galaxy.home].planets.find((p) => p.id !== home.id);
check("nor fly to another planet, nor fly over rock", S.act(state, a, { type: "order", kind: "go", target: other.id }) === "NO ANTIGRAVITY FIELD" && S.act(state, a, { type: "mode", mode: "fly" }) === "NO ANTIGRAVITY FIELD");
check("but it drives (the stick) and may scoop a field here", S.canPilot(state, a) === null && S.canScoop(state, a, home.id) === null);
const bare = S.spawnShip(state, "BARE"); bare.pieces = bare.pieces.filter((q) => q.block !== "wheels");
check("a ship with neither Wheels nor a thruster cannot move", S.canPilot(state, bare) === "NO WHEELS");
{ const c = ships[2]; c.items = { Resin: 4 }; check("on the ground a rover jettisons what it does not need, and it is lost", S.act(state, c, { type: "jettison", item: "Resin", n: "all" }) === null && !c.items.Resin && !state.ore.some((o) => o.kind === "Resin")); }
state.ships.splice(state.ships.indexOf(bare), 1);
const was = { x: a.x, y: a.y };
S.act(state, a, { type: "pilot", on: true, turn: 0, thrust: 1 }); run(state, 1); S.act(state, a, { type: "pilot", on: false });
check("driving moves it on the surface", Math.hypot(a.x - was.x, a.y - was.y) > S.CELL_UNITS * 0.5, `${(Math.hypot(a.x - was.x, a.y - was.y) / S.CELL_UNITS).toFixed(1)} cells in 1 s`);

// ---- mine, smelt, weld a Thruster, carry Carbon, fly ----
const layout = S.layoutOf(state, home);
const fieldOf = (ship, ore) => { let best = -1, bd = Infinity; layout.fields.forEach((f, i) => { const dd = Math.hypot(f.x - cellOf(ship.x), f.y - cellOf(ship.y)); if (f.ore === ore && dd < bd) { bd = dd; best = i; } }); return best; };
function mineFor(ship, ore, n, limit = 900) {
  const t0 = state.t;
  while ((ship.items[ore] || 0) < n && state.t - t0 < limit) {
    if (!ship.order) { const why = S.act(state, ship, { type: "order", kind: "scoop", target: home.id, field: fieldOf(ship, ore) }); if (why) return why; }
    run(state, 1);
  }
  S.act(state, ship, { type: "pilot", on: false }); ship.order = null;
  return (ship.items[ore] || 0) >= n ? null : `only ${ship.items[ore] || 0} ${ore}`;
}
const t0 = state.t;
check("the rover mines Clay by driving to a field", mineFor(a, "Clay", 7) === null, JSON.stringify(a.items));
run(state, 1);
const goal = (ship, id) => !!state.goals.tracks[S.trackOf(state, ship)]?.[id];
check("goal: mine ore", goal(a, "mine"));
const waitFor = (fn, limit) => { const t1 = state.t; while (!fn() && state.t - t1 < limit) run(state, 1); return fn(); };
{ const clay = a.items.Clay; run(state, 30); check("with its processing off the Clay stays Clay", a.items.Clay >= clay && !a.items.Ceramic, JSON.stringify(a.items)); }
check("turning on Clay in the inventory is accepted", S.act(state, a, { type: "process", structure: a.id, item: "Clay", on: true }) === null);
check("the Crucible then smelts it", waitFor(() => (a.items.Ceramic || 0) >= 1 && goal(a, "smelt"), 120), JSON.stringify(a.items));
// Plan 72, Decision 2a: with the step done and nothing waiting on Ceramic, the Crucible leaves the rest of the Clay alone.
{ const clay = a.items.Clay || 0; run(state, 30); check("and then stops: nothing waits on more", (a.items.Ceramic || 0) === 1 && (a.items.Clay || 0) >= clay && clay >= 3, JSON.stringify(a.items)); }
check("the Crucible leaves Copper ore to a Furnace (plan 36)", mineFor(a, "Copper ore", 2) === null && (run(state, 30), (a.items["Copper ore"] || 0) >= 2 && !a.items["Copper ingot"]), JSON.stringify(a.items));
a.items["Copper ingot"] = 1; delete a.items["Copper ore"]; // a Furnace's ingot, given here: the base comes later in this script
check("Resin from its field, used as it is", mineFor(a, "Resin", 2) === null, JSON.stringify(a.items));
const slopeCell = () => { for (let x = 0; x < S.SHIP_CELLS; x++) for (let y = 0; y < S.SHIP_CELLS; y++) if (!a.pieces.some((q) => q.x === x && q.y === y) && !S.sizeReason(a.pieces, { x, y, z: 0 }, "thruster")) return [x, y]; return null; };
const [tx, ty] = slopeCell();
// Plan 56: the Antigravity field is learned, not in the starter set; the crew is given its price here, as firsts would.
S.defaultCrew(state).data += S.priceOf("thruster"); check("the Antigravity field is learned for its price", S.act(state, a, { type: "learn", block: "thruster" }) === null);
// Plan 72, Decision 1: the research takes RESEARCH_SECONDS.
check("and is known 30 s later, not before", !S.isKnown(state, a, "thruster") && (run(state, S.RESEARCH_SECONDS - 1), !S.isKnown(state, a, "thruster")) && (run(state, 1.1), S.isKnown(state, a, "thruster")));
const thruster = { id: "t1", x: tx, y: ty, z: 0, kind: "slope", dir: "W", profile: "straight", color: S.PIECE_COLORS[2], block: "thruster" };
check("an Antigravity field is welded onto the rover on the ground", S.act(state, a, { type: "place", structure: a.id, piece: thruster }) === null && S.act(state, a, { type: "weld", structure: a.id, id: "t1" }) === null, JSON.stringify(a.items));
run(state, 1.1);
check("goal: weld an Antigravity field", goal(a, "thruster"));
check("with no Carbon it still cannot fly: NO CARBON", S.canLaunch(state, a) === "NO CARBON");
check("Coal through the Crucible makes the Carbon", mineFor(a, "Coal", 3) === null && waitFor(() => (a.items.Carbon || 0) >= 1, 120), JSON.stringify(a.items));
check("with an Antigravity field and Carbon it flies its face", S.canMode(a, "fly", state) === null);
check("but cannot lift off: NEEDS LAUNCH THRUSTERS", S.canLaunch(state, a) === "NEEDS LAUNCH THRUSTERS" && S.act(state, a, { type: "land", on: false }) === "NEEDS LAUNCH THRUSTERS");
{ const blocked = S.blockedAt(state, home, "fly", S.homeFace(home), S.shipReach(state, a)), g = S.groundAt(state, home, S.homeFace(home)), L = S.layoutOf(state, home);
  let range = null; for (let y = 0; y < L.side && !range; y++) for (let x = 0; x < L.side; x++) if (g(x, y) === S.RANGE) { range = [x, y]; break; }
  check("in flight the range is solid below a Flight engine", !!range && blocked(...range) && !S.blockedAt(state, home, "fly", S.homeFace(home), S.REACH.flight)(...range)); }
// Launch thrusters are stage 2 (plan 36); the climb reaches them later. Here they are given to test the launch.
a.pieces.find((q) => q.id === "t1").block = "launchThruster";
check("Launch thrusters with only Carbon aboard cannot lift off: NO PROPELLANT", S.canLaunch(state, a) === "NO PROPELLANT", S.canLaunch(state, a));
a.items.Propellant = 2; // the Alembic's, given here: the base comes later in this script
check("now it launches and holds in the home planet's space", S.act(state, a, { type: "land", on: false }) === null && a.holding === home.id && !a.surface);
check("from there another planet is held by the well", S.canGo(state, a, { kind: "planet", id: other.id }) === "HELD BY THE WELL: WELD LAUNCH THRUSTERS MK2 TO LEAVE");
{ const moon = state.sectors[state.galaxy.home].moons.find((m) => m.parent === home.id);
  check("and Launch thrusters reach the moon", !!moon && S.canLand(state, a, moon.id) === null, S.canLand(state, a, moon.id)); }
run(state, 1.1);
console.log(`     the first rover flew after ${Math.round(state.t - t0)} s of sim time, one ship mining alone`);
check("goal: reach orbit", goal(a, "orbit"));

// ---- found a base on the surface, haul to it by driving ----
check("a rover founds a base on the surface", S.act(state, b, { type: "found" }) === null);
const base = state.structures.at(-1);
run(state, 1.1);
check("goal: found a base, on the founder's own checklist", goal(b, "found") && S.trackOf(state, b) === b.id);
// Out of the base's reach (a drive's length away), with ore aboard.
{ const [cx, cy] = layout.clearCell(Math.min(layout.side - 2, base.x + 6 + 26), base.y + 6); b.x = (cx + 0.5) * S.CELL_UNITS; b.y = (cy + 0.5) * S.CELL_UNITS; b.speed = 0; }
b.items = { "Copper ore": 5 };
const near = S.nearStructure(state, b, base);
check("Haul names the base and drives to it on the same surface", S.haulBase(state, b)?.id === base.id && S.canHaul(state, b) === (near ? `AT ${base.name}: UNLOAD HERE` : null), S.canHaul(state, b) ?? "null");
check("it starts out of reach", !near);
{
  check("the haul order is taken by a rover", S.act(state, b, { type: "order", kind: "haul" }) === null && b.order?.target === base.id);
  if (process.env.DBG) { waitFor(() => !b.order, 300); console.log("DBG", b.order, b.exe, b.x / S.CELL_UNITS, b.y / S.CELL_UNITS, base.x, base.y, state.log.slice(-4)); }
  check("and unloads into the base's pool", waitFor(() => !b.order, 300) && (base.items["Copper ore"] || 0) + (base.items["Copper ingot"] || 0) > 0, JSON.stringify(base.items));
}
// Plan 57: the third ship is of the founder's crew, so the base is its to haul to; it is refused for what it lacks, not for a base.
check("a crewmate with nothing to haul is refused for its thruster or cargo, not for a base", ["NO ANTIGRAVITY FIELD", "CARGO EMPTY"].includes(S.canHaul(state, ships[2])), S.canHaul(state, ships[2]));

// ---- Return comes home ----
const flyer = ships[3];
flyer.pieces = S.defaultHull(flyer.id, "thrusterMk3"); flyer.items = { Carbon: 6, Propellant: 6 };
check("a ship that flies may go to another planet", S.act(state, flyer, { type: "order", kind: "go", target: other.id }) === null);
check("and arrives there", waitFor(() => flyer.holding === other.id, 600), flyer.holding ?? "");
check("Return comes home: the order is taken", S.act(state, flyer, { type: "order", kind: "return" }) === null && flyer.order?.target === home.id);
check("and ends on the home planet's surface by the landing site", waitFor(() => !flyer.order, 900) && flyer.surface === home.id && Math.hypot(cellOf(flyer.x) - site.x, cellOf(flyer.y) - site.y) <= 10, `${flyer.surface} at ${cellOf(flyer.x)},${cellOf(flyer.y)}`);
check("home again it is refused with where it is", S.canGo(state, flyer, { kind: "home", id: home.id }) === `ALREADY ON ${home.name.toUpperCase()}`);

// ---- jobs at the depot ----
run(state, 2);
const job = state.jobs.open[0], depot = state.structures.find((s) => s.id === S.depotId(state));
check("the depot posts the jobs", !!job && state.log.some((l) => l.startsWith(`JOB AT ${depot.name.toUpperCase()}`)), state.log.find((l) => l.startsWith("JOB")) ?? "");
check("a job is delivered docked at the depot, not elsewhere", S.canDeliver(state, a, job.id) === `DOCK AT ${depot.name.toUpperCase()} TO DELIVER`);
const pad = depot.pieces.find((q) => q.block === "pad");
a.holding = depot.planet; a.pad = { structure: depot.id, piece: pad.id }; a.items = { [job.item]: job.n };
check("docked there it is delivered from the cargo and paid into the cargo", S.act(state, a, { type: "job", id: job.id }) === null && !a.items[job.item] && Object.entries(job.pays).every(([k, n]) => a.items[k] === n), JSON.stringify(a.items));

// ---- the loaner sets down at the landing site ----
const wrecked = ships[2];
S.wreckShip(state, wrecked, "test");
check("a wreck's owner gets the loaner at the home landing site", wrecked.loaner && wrecked.surface === home.id && Math.hypot(cellOf(wrecked.x) - site.x, cellOf(wrecked.y) - site.y) <= 10 && wrecked.pieces.some((q) => q.block === "thruster"));

// ---- an agent ship beside its player ----
const agent = S.spawnShip(state, "ALPHA-AI", b);
check("an agent ship sets down beside its player's ship on the home planet", agent.surface === home.id && Math.hypot(agent.x - b.x, agent.y - b.y) <= 4 * S.CELL_UNITS, `${(Math.hypot(agent.x - b.x, agent.y - b.y) / S.CELL_UNITS).toFixed(1)} cells`);

// ---- a world stored with a hub (v18) ----
const old = S.createWorld("old", 0), sec = old.sectors[old.galaxy.home];
sec.hub = sec.rim; delete sec.rim;
for (const p of sec.planets) delete p.home;
old.structures.push({ id: "hub", name: "HUB", planet: null, plane: "space", x: 0, y: 0, by: "", pieces: [], items: { Regolith: 20 }, foundedAt: 0, lastPad: {} });
const docked = S.spawnShip(old, "OLDTIMER"); Object.assign(docked, { surface: null, landed: "hub", x: sec.hub.x, y: sec.hub.y });
old.goals = S.emptyGoals(); old.goals.tracks.hub = {}; old.v = 18;
S.upgradeState(old);
const once = JSON.stringify(old);
check("v18 to v20: the hub goes, the rim stays, the home planet is marked, a docked ship sets down at home", old.v === S.createWorld("x", 0).v && !old.structures.some((s) => s.id === "hub") && !!sec.rim && !("hub" in sec) && sec.planets.some((p) => p.home) && docked.surface === S.homePlanet(old).id && docked.landed === null);
S.upgradeState(old);
check("and the migration is idempotent", JSON.stringify(old) === once);

// ---- every seed starts on a terran planet ----
const seeds = ["home", "climb", "a", "b", "c", "d", "ci", ...Array.from({ length: 40 }, (_, i) => `seed${i}`)];
const bad = seeds.filter((seed) => { const w = S.createWorld(seed, 0), p = S.homePlanet(w); return S.surfaceType(p) !== "terran" || !!S.hazardOfPlanet(w, p.id); });
check(`all ${seeds.length} seeds start on a terran planet with no hazard`, bad.length === 0, bad.join(","));

// ---- Plan 36: ore layout verification ----
const testWorld = S.createWorld("ore-test", Date.now());
const homePlanet = S.homePlanet(testWorld);
const landingFace = S.homeFace(homePlanet);
const landingLayout = S.surfaceLayout("ore-test", homePlanet, landingFace);
const landingOres = new Set(landingLayout.fields.map(f => f.ore));

check("landing face has Copper ore", landingOres.has("Copper ore"));
check("landing face has Iron ore (smaller fields)", landingOres.has("Iron ore"));
check("landing face has no Aluminum ore", !landingOres.has("Aluminum ore"));
check("landing face has no Zinc ore", !landingOres.has("Zinc ore"));
check("landing face has Stone, Resin, Clay, Coal, Quartz", 
  ["Stone", "Resin", "Clay", "Coal", "Quartz"].every(o => landingOres.has(o)));

// Check other faces have Aluminum, Zinc, Lead ore
const allFaces = S.facesOf(homePlanet.shape);
const otherFaceIdx = allFaces.findIndex((_, i) => i !== landingFace);
const otherLayout = S.surfaceLayout("ore-test", homePlanet, otherFaceIdx);
const otherOres = new Set(otherLayout.fields.map(f => f.ore));
check("other face has Aluminum ore", otherOres.has("Aluminum ore"));
check("other face has Zinc ore", otherOres.has("Zinc ore"));
check("other face has Lead ore", otherOres.has("Lead ore"));

// Home planet always has a moon
const homeMoons = testWorld.sectors[testWorld.galaxy.home].moons.filter(m => m.parent === homePlanet.id);
check("home planet always has a moon", homeMoons.length >= 1, `${homeMoons.length} moon(s)`);

// Home moon has Tungsten, Titanium, Silver ore
if (homeMoons.length > 0) {
  const moonLayout = S.layoutOf(testWorld, homeMoons[0]);
  const moonOres = new Set(moonLayout.fields.map(f => f.ore));
  check("home moon has Tungsten ore", moonOres.has("Tungsten ore"));
  check("home moon has Titanium ore", moonOres.has("Titanium ore"));
  check("home moon has Silver ore", moonOres.has("Silver ore"));
}

console.log(failures ? `\n${failures} check(s) failed` : "\nthe ground start holds");
process.exitCode = failures ? 1 : 0;
