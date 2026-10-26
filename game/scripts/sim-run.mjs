// Runs the sim headless through v0's loop: go, build, scoop, haul, then a fast-forward.
// Usage: node scripts/sim-run.mjs [seed]
import { createWorld, spawnShip, giveOrder, step, fastForward, DT, planetAt } from "../client/sim/index.js";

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
  console.log(`${ok ? "ok " : "FAIL"} ${label}: ${(state.t - t0).toFixed(1)}s  pos=(${ship.x | 0},${ship.y | 0}) v=${Math.hypot(ship.vx, ship.vy) | 0} landed=${ship.landed} cargo=${ship.cargo} exe=${ship.order?.exe ?? "-"}`);
  if (!ok) process.exitCode = 1;
  return ok;
}

giveOrder(state, ship, { kind: "go", target: planet.id });
runUntil(`go ${planet.name}`, () => ship.order === null && ship.landed === planet.id);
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
console.log(`${ship.landed === far.id && d < far.radius + 100 ? "ok " : "FAIL"} ship rides its planet after fast-forward (d=${d | 0}) ore=${state.ore.length}`);
if (!(ship.landed === far.id && d < far.radius + 100)) process.exitCode = 1;
console.log("log:", state.log.slice(-6).join(" | "));
