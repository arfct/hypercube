// Runs the sim headless through v0's loop: go, build, scoop, haul, then a fast-forward.
// Usage: node scripts/sim-run.mjs [seed]
import { createWorld, spawnShip, giveOrder, step, fastForward, DT, planetAt, spaceRadius, setLanded, placePiece, weldPiece, removePiece, surfaceOf } from "../client/sim/index.js";

const seed = process.argv[2] ?? "test";
const state = createWorld(seed, Date.now());
const ship = spawnShip(state, "ALPHA");
const planet = state.sector.planets[0];
console.log(`sector ${state.sector.name} star ${state.sector.star.cls} r=${state.sector.star.radius | 0} planets=${state.sector.planets.length}`);
for (const p of state.sector.planets) console.log(`  ${p.name}: r=${p.radius | 0} orbit=${p.orbit | 0} period=${p.period | 0}s rich=${p.richness} ${p.type}`);

function runUntil(label, done, limit = 600) {
  const t0 = state.t;
  while (!done() && state.t - t0 < limit) step(state, DT);
  const ok = done();
  console.log(`${ok ? "ok " : "FAIL"} ${label}: ${(state.t - t0).toFixed(1)}s  pos=(${ship.x | 0},${ship.y | 0}) v=${Math.hypot(ship.vx, ship.vy) | 0} landed=${ship.landed} holding=${ship.holding} cargo=${ship.cargo} exe=${ship.order?.exe ?? "-"}`);
  if (!ok) process.exitCode = 1;
  return ok;
}
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) process.exitCode = 1; };
const distTo = (p) => { const at = planetAt(p, state.t).pos; return Math.hypot(ship.x - at.x, ship.y - at.y); };

// Arrival is entering the planet's space (plan 13): the ship holds there, never touching the body.
giveOrder(state, ship, { kind: "go", target: planet.id });
runUntil(`go ${planet.name}`, () => ship.order === null && ship.holding === planet.id);
check(`holds inside the planet's space (d=${distTo(planet) | 0} < ${spaceRadius(planet) | 0}) above the surface (> ${planet.radius | 0})`, distTo(planet) < spaceRadius(planet) && distTo(planet) > planet.radius);
for (let i = 0; i < 200; i++) step(state, DT);
check("rides with the planet while holding", ship.holding === planet.id && distTo(planet) < spaceRadius(planet));

// Descend, lay a frame, weld it from the pool, grind it back, lift off.
check("descend", setLanded(state, ship, true) === null && ship.landed === planet.id && ship.holding === null);
check("place refuses off the grid", placePiece(state, ship, planet.id, { id: "a", x: 12, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF" }) === "OFF THE GRID");
check("place a frame", placePiece(state, ship, planet.id, { id: "a", x: 3, y: 4, z: 0, kind: "slope", dir: "E", profile: "convex", color: "#6FE3E0" }) === null);
check("cell taken", placePiece(state, ship, planet.id, { id: "b", x: 3, y: 4, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF" }) === "CELL TAKEN");
const pool = surfaceOf(state, planet.id).pool;
check("weld from the pool", weldPiece(state, ship, planet.id, "a") === null && surfaceOf(state, planet.id).pieces[0].welded && surfaceOf(state, planet.id).pool === pool - 1);
check("grind returns the metal to cargo", removePiece(state, ship, planet.id, "a") === null && ship.cargo === 1 && surfaceOf(state, planet.id).pieces.length === 0);
ship.cargo = 0;
check("lift off", setLanded(state, ship, false) === null && ship.holding === planet.id && ship.landed === null && distTo(planet) < spaceRadius(planet));
check("place refused from space", placePiece(state, ship, planet.id, { id: "c", x: 0, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF" }) === "NOT ON THAT SURFACE");

giveOrder(state, ship, { kind: "build", target: planet.id });
runUntil("build extractor", () => ship.order === null && planet.extractor !== null, 60);
runUntil("ore spilled", () => state.ore.length >= 3, 400);
giveOrder(state, ship, { kind: "scoop", target: planet.id });
runUntil("scoop", () => ship.order === null && ship.cargo >= 3, 300);
giveOrder(state, ship, { kind: "haul" });
runUntil("haul", () => ship.order === null && ship.landed === "hub" && state.sector.hub.pile >= 3);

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
console.log("log:", state.log.slice(-6).join(" | "));
