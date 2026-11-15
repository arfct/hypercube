// Planet names (2026-11-15): a system's initials, a dash and the planet's number from its star, as SO-5 for
// Sagittarius Omega's fifth; moons add a letter. A world made before keeps its seeds, and its long names are
// rewritten on load. Also the Autopilot: Off switch, the pilot message's stop, which ends the order and the queue.
// Usage: node scripts/names-path.mjs
import * as sim from "../client/sim/index.js";
const { createWorld, upgradeState, systemInitials, bodyName, act, spawnShip } = sim;

let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };

check("Sagittarius Omega's fifth planet is SO-5", bodyName("Sagittarius Omega", 5) === "SO-5");
check("a system with a number keeps the number whole", systemInitials("Gliese 581") === "G581" && bodyName("HD 40307", 2) === "H40307-2");
check("a one-word system keeps its first two letters", systemInitials("Leo") === "LE");

const state = createWorld(7);
const sector = Object.values(state.sectors)[0];
const shape = /^[A-Z0-9]+-\d+$/;
check("every planet of a new world is named in the short form", sector.planets.every((p, i) => shape.test(p.name) && p.name.endsWith(`-${i + 1}`)), sector.planets.map((p) => p.name).join(" "));
const moons = sector.moons ?? [];
check("a moon is its planet's name and a letter", moons.every((m) => /^[A-Z0-9]+-\d+[a-z]$/.test(m.name)), moons.slice(0, 4).map((m) => m.name).join(" "));

// An older world: long names on the planets and their moons, rewritten on load and left alone the second time.
const old = JSON.parse(JSON.stringify(state)), os = Object.values(old.sectors)[0];
os.planets.forEach((p, i) => { const short = p.name; p.name = `${os.name} ${i + 1}`; for (const m of os.moons ?? []) if (m.name.startsWith(short) && m.name.length === short.length + 1) m.name = p.name + m.name.slice(-1); });
upgradeState(old);
const us = Object.values(old.sectors)[0];
check("a world's long planet names are rewritten on load", us.planets.every((p, i) => p.name === sector.planets[i].name), us.planets.map((p) => p.name).join(" "));
check("its moons follow their planets", (us.moons ?? []).every((m, i) => m.name === moons[i].name));
const again = JSON.stringify(us.planets.map((p) => p.name));
upgradeState(old);
check("a second load changes nothing", JSON.stringify(Object.values(old.sectors)[0].planets.map((p) => p.name)) === again);

// Autopilot: Off. The menu's switch sends { type: "pilot", on: false, stop: true }: the order and the queue end.
const ship = spawnShip(state, "ALICE");
if (ship) {
  ship.order = { kind: "go", target: "x", exe: "DRIVING", issuedAt: 0 }; ship.queue = [{ kind: "go", target: "y" }];
  act(state, ship, { type: "pilot", on: false });
  check("the pilot message without stop keeps the order", !!ship.order && ship.queue.length === 1);
  act(state, ship, { type: "pilot", on: false, stop: true });
  check("Autopilot: Off ends the order and the queue", ship.order === null && ship.queue.length === 0);
} else check("a new world has a ship to test the autopilot with", false, "no ship in createWorld(7)");

console.log(failures ? `names-path: ${failures} FAILED` : "names-path: all passed");
process.exit(failures ? 1 : 0);
