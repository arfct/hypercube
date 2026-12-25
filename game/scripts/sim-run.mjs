// Runs the sim headless through v0's loop: go, descend, mine, found, weld, lift off, build,
// scoop, haul, then a fast-forward. Usage: node scripts/sim-run.mjs [seed]
import { flyer } from "./flyer.mjs";
import { knowAll, sizeReason } from "../client/sim/index.js";
import { homePlanet, createWorld, spawnShip, giveOrder, step, fastForward, DT, planetAt, spaceRadius, setLanded, setMode, sendFigure, found, placePiece, weldPiece, removePiece, surfaceLayout, layoutOf, fieldsLeft, blockedAt, nearStructure, setPilot, fieldCentre, choosePad, easedPace, dock, undock, buildExtractor, canBuildExtractor, canDock, extractorAt, upgradeState, extractorOre, TYPE_ORES, CELL_UNITS, FIGURE_SPEED, SHOT_MAX_DELAY, SHIP_CELLS, cargoOf, cargoToUnload, shipCap, roverHull } from "../client/sim/index.js";

const seed = process.argv[2] ?? "test";
const state = createWorld(seed, Date.now());
state.sector = state.sectors[state.galaxy.home]; // the home sector, as the client views it
const ship = spawnShip(state, "ALPHA");
const planet = state.sector.planets[0];
console.log(`sector ${state.sector.name} star ${state.sector.star.cls} r=${state.sector.star.radius | 0} planets=${state.sector.planets.length}`);
for (const p of state.sector.planets) { const l = layoutOf(state, p); console.log(`  ${p.name}: r=${p.radius | 0} orbit=${p.orbit | 0} rich=${p.richness} ${p.type} -> ${l.type} ${l.side} cells, ${l.fields.length} fields (${l.fields.map((f) => f.ore).join(", ")}), ${l.rock.reduce((a, b) => a + b, 0)} rock`); }

function runUntil(label, done, limit = 600) {
  const t0 = state.t;
  while (!done() && state.t - t0 < limit) step(state, DT);
  const ok = done();
  console.log(`${ok ? "ok " : "FAIL"} ${label}: ${(state.t - t0).toFixed(1)}s  pos=(${ship.x | 0},${ship.y | 0}) v=${Math.hypot(ship.vx, ship.vy) | 0} landed=${ship.landed} holding=${ship.holding} surface=${ship.surface} cargo=${cargoOf(ship)} exe=${ship.order?.exe ?? "-"}`);
  if (!ok) process.exitCode = 1;
  return ok;
}
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) process.exitCode = 1; };

// The ground start (plan 22): a new ship is a rover on the home planet's surface; this run then
// refits it to fly (scripts/flyer.mjs) for the v0 loop below. Pads are checked on an orbit base later.
check("the spawned ship is a rover on the home planet's surface", ship.surface === homePlanet(state).id && ship.landed === null && ship.pad === null && !ship.pieces.some((q) => q.block === "thruster"));
flyer(state, ship);
// The eased leg: the pace integrates to the straight walk's time.
const legSum = Array.from({ length: 40 }, (_, i) => easedPace(i, 40)).reduce((a, b) => a + b, 0);
check(`eased pace over a 40-tick leg sums to ${legSum.toFixed(2)} ticks of straight walking (within 5%)`, Math.abs(legSum - 40) / 40 < 0.05);
check("the pace starts slow and peaks mid-leg", easedPace(0, 40) < easedPace(20, 40) && easedPace(20, 40) > 1.4);
const distTo = (p) => { const at = planetAt(p, state.t).pos; return Math.hypot(ship.x - at.x, ship.y - at.y); };
const piece = (id, x, y, z = 0) => ({ id, x, y, z, kind: "slope", dir: "E", profile: "convex", color: "#6FE3E0" });

// Arrival is entering the planet's space (plan 13, decision 16): the ship holds there, never touching the body.
giveOrder(state, ship, { kind: "go", target: planet.id });
runUntil(`go ${planet.name}`, () => ship.order === null && ship.holding === planet.id);
check(`holds inside the planet's space (d=${distTo(planet) | 0} < ${spaceRadius(planet) | 0}) above the surface (> ${planet.radius | 0})`, distTo(planet) < spaceRadius(planet) && distTo(planet) > planet.radius);
check("the log says arrived, not landed", state.log.some((l) => l.includes("ARRIVED AT")) && !state.log.some((l) => l.includes("LANDED")));
for (let i = 0; i < 200; i++) step(state, DT);
check("rides with the planet while holding", ship.holding === planet.id && distTo(planet) < spaceRadius(planet));
check("Build extractor without a base is refused with the reason", canBuildExtractor(state, ship) === `NEED A BASE AT ${planet.name.toUpperCase()} FIRST`);

// The same seed lays out the same surface; a different seed lays out another.
let layout = layoutOf(state, planet), again = surfaceLayout(seed, { ...planet }), other = surfaceLayout(seed + "x", planet);
check("same seed, same layout", again.side === layout.side && again.fields.every((f, i) => f.x === layout.fields[i].x && f.y === layout.fields[i].y) && again.rock.every((v, i) => v === layout.rock[i]));
check("different seed, different layout", other.fields.some((f, i) => !layout.fields[i] || f.x !== layout.fields[i].x) || other.rock.some((v, i) => v !== layout.rock[i]));

// Descend (plan 16): the ship comes down at rest on a clear cell; the surface flies without gravity.
check("descend", setLanded(state, ship, true) === null && ship.surface === planet.id && ship.holding === null && ship.vx === 0);
// Plan 54: the ship is on one face of the planet, the one under its approach.
layout = layoutOf(state, planet, ship.face);
check(`down on face ${ship.face}, inside its polygon`, Number.isInteger(ship.face) && layout.onFace(Math.floor(ship.x / CELL_UNITS), Math.floor(ship.y / CELL_UNITS)));
check("down on a clear cell", !layout.rockAt(Math.floor(ship.x / CELL_UNITS), Math.floor(ship.y / CELL_UNITS)));
check("place on another base refused from the surface", placePiece(state, ship, state.structures.find((q) => q.id.startsWith("npc-")).id, piece("z", 0, 0)) === "NOT YOUR BASE");

// Mine: the scoop order flies to a field and takes one ore per 2 s.
const left0 = fieldsLeft(state, planet, ship.face).slice();
giveOrder(state, ship, { kind: "scoop", target: planet.id });
// The fuel reserves (plan 47) ride in the cargo; what was mined is the rest.
const mined0 = () => cargoOf(ship) - (ship.items.Carbon || 0) - (ship.items.Propellant || 0);
runUntil("fly to a field and mine 4", () => mined0() >= 4, 300);
// The Crucible's emergency fuel (plan 46) may have turned 3 of the ore at a time into Carbon, since burned.
{ const taken = left0.reduce((a, b) => a + b, 0) - fieldsLeft(state, planet, ship.face).reduce((a, b) => a + b, 0), aboard = cargoOf(ship) - (ship.items.Carbon || 0) - (ship.items.Propellant || 0);
  check(`the field went down by what was taken (${taken} taken, ${aboard} aboard)`, taken >= aboard && (taken - aboard) % 3 === 0); }
check("still on the surface", ship.surface === planet.id);
setPilot(state, ship, true, 0, 0, null, false); setPilot(state, ship, false, 0, 0);
const mined = Object.keys(ship.items).filter((k) => k !== "Carbon" && k !== "Propellant");
check(`the hold names the ore (${mined.join(", ")}), one of the type's table (${TYPE_ORES[layout.type].join(", ")}) or a universal deposit`, mined.length === 1 && layout.fields.some((f) => f.ore === mined[0]));

// The figure: a tap on a deposit in range sends it out and back with a load of four.
const nearField = layout.fields.map((f, i) => [i, Math.hypot(fieldCentre(f).x - ship.x, fieldCentre(f).y - ship.y) / CELL_UNITS]).filter(([, d]) => d < 24 && fieldsLeft(state, planet, ship.face)[0] >= 0).sort((a, b) => a[1] - b[1])[0];
const cargoBefore = cargoOf(ship);
check(`figure sent to field ${nearField[0]} at ${nearField[1].toFixed(1)} cells`, sendFigure(state, ship, nearField[0]) === null && ship.figure && ship.figure.phase === "going");
check("figure refused while out", sendFigure(state, ship, nearField[0]) === "THE FIGURE IS OUT");
runUntil("figure back with a load", () => ship.figure === null && cargoOf(ship) === cargoBefore + 4, 60);
check("figure refused out of range", sendFigure(state, ship, layout.fields.map((f, i) => [i, Math.hypot(fieldCentre(f).x - ship.x, fieldCentre(f).y - ship.y) / CELL_UNITS]).sort((a, b) => b[1] - a[1])[0][0]) === "OUT OF RANGE" || layout.fields.every((f) => Math.hypot(fieldCentre(f).x - ship.x, fieldCentre(f).y - ship.y) / CELL_UNITS <= 24));

// Found a structure here, lay a frame beside it, weld from the cargo, grind it back, place off the grid refused.
const before = state.structures.length;
check("found", found(state, ship) === null && state.structures.length === before + 1);
const mine = state.structures.at(-1);
check("the structure holds the ship's cell with its welded Computer", mine.plane === "surface" && mine.pieces.length === 1 && mine.pieces[0].welded && mine.pieces[0].block === "computer" && nearStructure(state, ship, mine));
check("found refused on the same spot", found(state, ship) === "A STRUCTURE IS HERE");
check("place refuses off the grid", placePiece(state, ship, mine.id, piece("a", 28, 0)) === "OFF THE GRID");
// A surface base's grid is 28 cells a side; only the cells its Computer's area touches take pieces (plan 60).
check("place refuses a corner cell outside Mk.1's area", placePiece(state, ship, mine.id, piece("a", 0, 0)) === "OUTSIDE THE BASE'S AREA");
const free = [10, 11, 12].find((y) => !mine.pieces.some((q) => q.x === 10 && q.y === y && q.z === 0));
check("place a frame", placePiece(state, ship, mine.id, piece("a", 10, free)) === null);
check("cell taken", placePiece(state, ship, mine.id, piece("b", 10, free)) === "CELL TAKEN");
delete ship.items.Stone; // the figure may have brought Stone from a field
{ const why = weldPiece(state, ship, mine.id, "a"); check(`weld refused without its cost (${why})`, why === "NEED 1 STONE, HAVE 0"); }
ship.items.Stone = 1;
const cargo = cargoOf(ship);
check("weld from the ship's cargo", weldPiece(state, ship, mine.id, "a") === null && mine.pieces.find((q) => q.id === "a").welded && cargoOf(ship) === cargo - 1);
check("grind returns the cost to cargo", removePiece(state, ship, mine.id, "a") === null && cargoOf(ship) === cargo && ship.items.Stone === 1 && !mine.pieces.some((q) => q.id === "a"));
// The delete shot (plan 21): a remove with a delay leaves the piece until the sim reaches that time.
check("place a frame to shoot", placePiece(state, ship, mine.id, piece("s", 11, free)) === null);
const tShot = state.t;
check("a delayed remove keeps the piece in place", removePiece(state, ship, mine.id, "s", 0.5) === null && mine.pieces.some((q) => q.id === "s" && q.removeAt > tShot));
for (let i = 0; i < 6; i++) step(state, DT);
check("still there before the shot lands", mine.pieces.some((q) => q.id === "s"));
for (let i = 0; i < 6; i++) step(state, DT);
check("gone once the shot has landed", !mine.pieces.some((q) => q.id === "s"));
check("place a pad on the foundation", placePiece(state, ship, mine.id, { id: "pad1", x: 12, y: free, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF" }) === null);
check("a pad off the foundation is refused", placePiece(state, ship, mine.id, { id: "pad2", x: 13, y: free, z: 1, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF" }) === "A PAD SITS ON THE FOUNDATION");
check("a delay past the cap is clamped", removePiece(state, ship, mine.id, "pad1", SHOT_MAX_DELAY * 5) === null && mine.pieces.find((q) => q.id === "pad1").removeAt <= state.t + SHOT_MAX_DELAY + 1e-6);
mine.pieces = mine.pieces.filter((q) => q.id !== "pad1");

// Bolo's driving (sources/bolo-reference.md): the key held accelerates 0.25 a tick to the flats'
// cap, 18 since plan 61 (Bolo's 12 at 150%), with the hold emptied so its mass does not slow it; a turn runs 1 brad a tick after ten at half rate; rock stops a driving ship 64 units
// ahead and not a flying one; a structure stops both; positions stay integers.
const ticks = (n) => { for (let i = 0; i < n / (DT / 0.02); i++) step(state, DT); };
const drivePress = (turn, accel, n) => { ship.drive = { turn, accel }; ticks(n); };
const blockedNow = blockedAt(state, planet, "drive");
const start = (() => { const cx = Math.floor(ship.x / CELL_UNITS), cy = Math.floor(ship.y / CELL_UNITS); for (let r = 3; r < 64; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = cx + dx, y = cy + dy; if (x > 2 && y > 2 && x < layout.side - 12 && y < layout.side - 3 && [0, 1, 2, 3, 4, 5, 6, 7, 8].every((k) => !blockedNow(x + k, y))) return [x, y]; } return [cx, cy]; })();
// On the starter rover's Wheels, unladen, so mass (plan 61) costs nothing; the hull and hold come back after.
const heldItems = ship.items, heldPieces = ship.pieces, heldMode = ship.mode; ship.items = {}; ship.pieces = roverHull(ship.id); ship.mode = "drive";
ship.x = start[0] * CELL_UNITS + 128; ship.y = start[1] * CELL_UNITS + 128; ship.speed = 0; ship.brad = 0; ship.damping = false; ship.pilot = { turn: 0, thrust: 1, aim: null, scoop: false, at: state.t + 1e6 };
ticks(80);
check(`the key held 80 ticks reaches ${ship.speed} units a tick (20 capped at 18), x,y integers`, ship.speed === 18 && Number.isInteger(ship.x) && Number.isInteger(ship.y));
ship.pilot.thrust = 0; ticks(20);
check(`coasts with no key (${ship.speed})`, ship.speed === 18);
ship.damping = true; ticks(20);
check(`damping on, no key: slows 0.25 a tick (${ship.speed} after 20 ticks)`, ship.speed === 13);
ship.pilot.thrust = -1; ticks(60);
check(`the brake stops it (${ship.speed})`, ship.speed === 0);
ship.pilot.turn = 1; ticks(10);
check(`a turn's first 10 ticks at half rate: ${ship.brad} brads`, ship.brad === 5);
ticks(10);
check(`then 1 brad a tick: ${ship.brad} brads after 20`, ship.brad === 15);
ship.pilot = null; ship.damping = false; ship.items = heldItems; ship.pieces = heldPieces; ship.mode = heldMode;
const rockCell = (() => { for (let y = 0; y < layout.side; y++) for (let x = 2; x < layout.side; x++) if (layout.rockAt(x, y) && !layout.rockAt(x - 1, y) && !layout.rockAt(x - 2, y)) return [x, y]; return null; })();
if (rockCell) {
  ship.x = (rockCell[0] - 1) * CELL_UNITS; ship.y = rockCell[1] * CELL_UNITS + 128; ship.speed = 12; ship.brad = 0; ship.mode = "drive";
  drivePress(0, 0, 50);
  check(`rock stops the driving ship (x=${(ship.x / CELL_UNITS).toFixed(2)} before cell ${rockCell[0]}, speed ${ship.speed})`, ship.x < rockCell[0] * CELL_UNITS && ship.x >= rockCell[0] * CELL_UNITS - 64 - 12 && ship.speed === 0);
  check("flight mode", setMode(ship, "fly") === null && ship.mode === "fly");
  ship.x = (rockCell[0] - 1) * CELL_UNITS; ship.y = rockCell[1] * CELL_UNITS + 128; ship.speed = 12; ship.brad = 0;
  drivePress(0, 0, 50);
  check(`flight passes over the rock (x=${(ship.x / CELL_UNITS).toFixed(2)})`, ship.x > rockCell[0] * CELL_UNITS);
  ship.damping = true; setMode(ship, "drive");
} else console.log("no rock on this surface, rock test skipped");

// Lift off: back into the planet's space.
const frameCell = [mine.x + mine.pieces[0].x, mine.y + mine.pieces[0].y];
ship.x = (frameCell[0] - 2) * CELL_UNITS; ship.y = frameCell[1] * CELL_UNITS + 128; ship.speed = 12; ship.brad = 0; ship.damping = false; setMode(ship, "fly");
drivePress(0, 0, 100);
check(`a structure stops the flying ship (x=${(ship.x / CELL_UNITS).toFixed(2)} before cell ${frameCell[0]})`, ship.x < frameCell[0] * CELL_UNITS && ship.speed === 0);
ship.damping = true;
check("lift off", setLanded(state, ship, false) === null && ship.holding === planet.id && ship.surface === null && distTo(planet) < spaceRadius(planet) && distTo(planet) > planet.radius);
check("place refused from space", placePiece(state, ship, mine.id, piece("c", 1, 1)) === "NOT NEAR THAT STRUCTURE");
// The ship's own grid (plan 22): a hull by default, a piece laid and welded from the cargo in flight, an object refused there.
check(`the ship carries its default hull (${ship.pieces.length} pieces) with a Cockpit, a Cargo and two Launch thrusters Mk2 (scripts/flyer.mjs), holding ${shipCap(ship)}`, ship.pieces.length === 39 && ship.pieces.every((q) => q.welded) && shipCap(ship) === 20 && ship.pieces.filter((q) => q.block === "thrusterMk3").length === 2);
// A free cell inside the ship's Cockpit size (2026-11-15): placing past it is refused.
const shipCell = (() => { for (let z = 1; z < 3; z++) for (let x = 0; x < SHIP_CELLS; x++) for (let y = 0; y < SHIP_CELLS; y++) if (!ship.pieces.some((q) => q.x === x && q.y === y && q.z === z) && !sizeReason(ship.pieces, { x, y, z }, "armor")) return { x, y, z }; return null; })();
check("a piece laid on the ship's grid", placePiece(state, ship, ship.id, { ...piece("sh1", shipCell.x, shipCell.y), z: shipCell.z }) === null && ship.pieces.some((q) => q.id === "sh1" && !q.welded));
check("a ship piece off the small grid refused", placePiece(state, ship, ship.id, piece("sh2", SHIP_CELLS, 0)) === "OFF THE GRID");
check("a pad refused on a ship", placePiece(state, ship, ship.id, { ...piece("sh3", 0, 0), kind: "flat", block: "pad", dir: "" }) === "NOT ON A SHIP");
{ const c = cargoOf(ship); check("the ship piece welded from the cargo", weldPiece(state, ship, ship.id, "sh1") === null && cargoOf(ship) === c - 1 && ship.pieces.find((q) => q.id === "sh1").welded); }
check("the ship piece ground back", removePiece(state, ship, ship.id, "sh1") === null && !ship.pieces.some((q) => q.id === "sh1"));

// One extractor (plan 44): a piece on your base in this orbit, which Found makes; a pad on it, then Dock holds there.
check("found a base in orbit", found(state, ship) === null);
check("a second base in the same orbit refused", found(state, ship) === `YOU ALREADY HAVE A BASE IN ${planet.name.toUpperCase()}'S ORBIT`);
const orbit = state.structures.find((s) => s.plane === "space" && s.planet === planet.id && s.by === ship.name);
check("Build extractor is locked until learned", buildExtractor(state, ship) === "LEARN EXTRACTOR: 500 DATA");
knowAll(state); ship.items = {};
check("Build extractor names its shortfall", buildExtractor(state, ship) === "NEED 4 STONE, HAVE 0");
ship.items.Stone = 4; ship.items.Ceramic = 2;
{ const c = cargoOf(ship); check("build extractor", buildExtractor(state, ship) === null && extractorAt(state, planet.id)?.structure === orbit); check("the extractor cost 4 Stone and 2 Ceramic from the cargo", cargoOf(ship) === c - 6 && !ship.items.Ceramic); }
check("a second extractor refused", buildExtractor(state, ship) === `${planet.name.toUpperCase()} HAS AN EXTRACTOR`);
check("no pad: Dock refused", canDock(state, ship) === "NO BASE WITH A FREE PAD HERE");
orbit.pieces.push({ id: "opad", x: 0, y: 0, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: ship.name });
check("Dock on the orbit base's pad, still holding", dock(state, ship) === null && ship.pad?.structure === orbit.id && ship.holding === planet.id);
check("Undock returns to holding", undock(state, ship) === null && ship.pad === null && ship.holding === planet.id);
// A stored planet-flag extractor becomes a piece on a base founded for it.
{ const other = state.sector.planets[1]; other.extractor = { by: "OLDTIMER", builtAt: 0, acc: 0.5 }; upgradeState(state); const ex = extractorAt(state, other.id); check("a stored flag extractor migrates to a piece on a founded base", !("extractor" in other) && ex && ex.structure.by === "OLDTIMER" && ex.piece.acc === 0.5); }
runUntil("ore spilled", () => state.ore.length >= 3, 400);
check(`spilled chunks are the planet's primary ore (${extractorOre(planet)})`, state.ore.every((o) => o.kind === extractorOre(planet)));
ship.items = { Carbon: 6, Propellant: 6 }; // the fuel reserves (plan 47) stay aboard
giveOrder(state, ship, { kind: "scoop", target: planet.id });
runUntil("scoop in space", () => ship.order === null && cargoOf(ship) >= 3, 300);
check("the scooped chunks keep their kind", (ship.items[extractorOre(planet)] ?? 0) >= 3);
giveOrder(state, ship, { kind: "haul" });
const hauledTo = state.structures.find((q) => q.id === ship.order?.target);
runUntil("haul", () => ship.order === null && cargoToUnload(ship) === 0);
check(`hauled to ${hauledTo?.name}, the newest base, with the cargo unloaded by kind and the fuel reserve kept`, !!hauledTo && cargoToUnload(ship) === 0 && ship.items.Propellant > 0 && (hauledTo.items[extractorOre(planet)] ?? 0) >= 3 && state.log.some((l) => l.includes("UNLOADED")));

// go to the farthest planet, then leave for three hours
const far = state.sector.planets[state.sector.planets.length - 1];
giveOrder(state, ship, { kind: "go", target: far.id });
for (let i = 0; i < 20; i++) step(state, DT);
const lines = fastForward(state, 3 * 3600);
console.log("fast-forward:", lines.join(" | "));
const at = planetAt(far, state.t).pos;
const d = Math.hypot(ship.x - at.x, ship.y - at.y);
const rides = ship.holding === far.id && d < spaceRadius(far) && d > far.radius;
console.log(`${rides ? "ok " : "FAIL"} ship holds in its planet's space after fast-forward (d=${d | 0}) ore=${state.ore.length}`);
if (!rides) process.exitCode = 1;
// Issue 205: after three hours the Extractor's chunks are all still there, resting at the hold ring, ORE_CHUNK_CAP of them
// (it stops spilling at the cap); none drifted off. Ticked on, the count holds and nothing moves.
{
  const S = await import("../client/sim/index.js"), here = state.ore.filter((o) => o.planet === planet.id), rest = S.oreRestRadius(planet, planet.radius * 1.5 + S.ORE_SPAWN_GAP);
  check(`the Extractor's chunks rest at the hold ring after 3 h (${here.length} at ${rest | 0}), none drifted off`, here.length === S.ORE_CHUNK_CAP && here.every((o) => Math.abs(S.orePos(state, o).r - rest) < 1e-6) && !lines.some((l) => /drifted off/i.test(l)));
  const before = here.map((o) => o.id).join();
  for (let i = 0; i < 200; i++) step(state, DT);
  check("ticked on, the Extractor spills no more and loses none", state.ore.filter((o) => o.planet === planet.id).map((o) => o.id).join() === before);
}

// A surface scoop order left running through an absence mines in closed form.
setLanded(state, ship, true); ship.items = { Carbon: 6, Propellant: 6 }; // the fuel reserves (plan 47) stay aboard
giveOrder(state, ship, { kind: "scoop", target: far.id });
const away = fastForward(state, 600);
check(`fast-forward mines on the surface (${away.find((l) => l.includes("MINED"))})`, cargoToUnload(ship) > 0 && cargoOf(ship) <= shipCap(ship));
console.log("log:", state.log.slice(-6).join(" | "));

// Orbits take days (plan 13): the innermost planet turns once in two days, and a v9 world stored
// with fast orbits keeps a ship holding in a planet's space at the same offset from it.
{
  const w = createWorld(seed, Date.now()), home = w.sectors[w.galaxy.home], inner = home.planets[0], outer = home.planets.at(-1);
  check(`the innermost planet's period is two days (${(inner.period / 86400).toFixed(2)} d), the outermost ${(outer.period / 86400).toFixed(1)} d`, Math.abs(inner.period - 2 * 86400) < 1 && outer.period > inner.period);
  const a0 = planetAt(inner, 0).pos, a1 = planetAt(inner, 3600).pos, turned = Math.abs(Math.atan2(a0.x * a1.y - a0.y * a1.x, a0.x * a1.x + a0.y * a1.y)) * 180 / Math.PI;
  check(`in an hour it turns ${turned.toFixed(1)} degrees`, turned > 7 && turned < 8);
  const old = structuredClone(w); old.v = 9; old.t = 5000;
  for (const p of old.sectors[old.galaxy.home].planets) { p.period /= 200; p.speed *= 200; }
  const s = flyer(old, spawnShip(old, "HOLDER")), p = old.sectors[old.galaxy.home].planets[1], before = planetAt(p, old.t).pos;
  s.landed = null; s.holding = p.id; s.x = before.x + 300; s.y = before.y - 400;
  upgradeState(old);
  const after = planetAt(p, old.t).pos;
  check(`a v9 ship holding in a planet's space keeps its offset across the slowdown (planet moved ${Math.hypot(after.x - before.x, after.y - before.y) | 0} units)`, old.v === w.v && Math.abs(s.x - after.x - 300) < 1e-6 && Math.abs(s.y - after.y + 400) < 1e-6 && s.holding === p.id && Math.abs(p.period - home.planets[1].period) < 1e-6);
}
