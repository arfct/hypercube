// The debug console headless (issue #195): every cheat against a fresh world, a tool run as a
// command, the refusals, the cheats-off gate, the away-log line a cheat leaves, and completion.
// Usage: node scripts/console-path.mjs [seed]
import { createWorld, spawnShip, homePlanet, bodiesOf, galaxyOf, neighboursOf, CELL_UNITS, totalOf, BLOCKS, crewOf } from "../client/sim/index.js";
import { runConsole, completeConsole, tokenize, itemNamed, CONSOLE_COMMANDS } from "../client/sim/console.js";

const seed = process.argv[2] ?? "console";
let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };

function world() {
  const state = createWorld(seed, Date.now());
  const ship = spawnShip(state, "ALPHA");
  spawnShip(state, "BETA");
  return { state, ship, home: homePlanet(state) };
}
const run = (state, ship, line, env) => runConsole(state, ship, line, env);

{
  const { state, ship } = world();
  check("tokenize quotes", JSON.stringify(tokenize('give "Iron ore" 5 base')) === JSON.stringify(["give", "Iron ore", "5", "base"]));
  check("itemNamed by underscore and prefix", itemNamed("iron_ore") === "Iron ore" && itemNamed("vitr") === "Vitriol" && itemNamed("iron") === null);
  const h = run(state, ship, "help");
  check("help lists every command", h.ok && CONSOLE_COMMANDS.every((c) => h.lines.some((l) => l.includes(` ${c.name} `) || l.trim().startsWith(c.name))));
  check("help for one command", run(state, ship, "help tp").lines[0].startsWith("tp "));
  check("unknown command refused", !run(state, ship, "xyzzy").ok);
  check("empty line is nothing", run(state, ship, "   ").lines.length === 0);
  check("status names the ship", run(state, ship, "status").lines[1].startsWith("ALPHA:"));
}

{
  const { state, ship } = world();
  const before = state.log.length;
  const g = run(state, ship, "give iron_ore 5");
  check("give adds to the cargo", g.ok && g.changed && ship.items["Iron ore"] === 5, JSON.stringify(g.lines));
  check("give is told to everyone: who ran it and the command", state.log.length === before + 1 && state.log[state.log.length - 1] === "ALPHA USED CHEAT: GIVE IRON_ORE 5" && g.cheat === "ALPHA USED CHEAT: GIVE IRON_ORE 5", state.log[state.log.length - 1]);
  const g2 = run(state, ship, "give Carbon 1000");
  check("give caps at the cargo room", g2.ok && g2.lines[0].includes("ROOM FOR") && totalOf(ship.items) <= 20, JSON.stringify(g2.lines));
  check("give a full cargo refused", !run(state, ship, "give Carbon 1").ok);
  check("give an unknown item refused", !run(state, ship, "give unobtainium").ok);
  const t = run(state, ship, "take Carbon 3");
  check("take removes some", t.ok && t.lines[0] === "TOOK 3 CARBON", JSON.stringify(t.lines));
  check("take all empties the cargo", run(state, ship, "take all").ok && totalOf(ship.items) === 0);
  check("take from nothing refused", !run(state, ship, "take Carbon").ok);
}

{
  const { state, ship } = world();
  // Plan 56: unlock puts the block in the crew's known set (the Furnace is a starter block, so a learned one is used).
  const known = () => crewOf(state, ship.id).known;
  check("unlock one block", run(state, ship, "unlock alembic").ok && known().includes("alembic"));
  check("unlock again is unchanged", !run(state, ship, "unlock alembic").changed);
  check("unlock all", run(state, ship, "unlock all").ok && BLOCKS.every((b) => known().includes(b.id)));
  check("unlock unknown refused", !run(state, ship, "unlock nosuchblock").ok);
}

{
  const { state, ship, home } = world();
  const other = bodiesOf(state.sectors[state.galaxy.home]).find((p) => p.id !== home.id && !p.parent);
  const tp = run(state, ship, `tp "${other.name}"`);
  check("tp to a body lands on its surface", tp.ok && ship.surface === other.id && ship.order === null && ship.pilot === null, JSON.stringify(tp.lines));
  check("tp marks it explored", other.explored === true);
  const cell = run(state, ship, "tp 3 4");
  check("tp x y moves on the surface", cell.ok && cell.lines[0].includes("AT ") && ship.surface === other.id, JSON.stringify(cell.lines));
  check("tp off the face refused", !run(state, ship, "tp 9999 0").ok);
  check("tp a bad face refused", !run(state, ship, `tp "${other.name}" 99`).ok);
  check("tp beside another ship", run(state, ship, "tp BETA").ok && ship.surface === home.id && Math.abs(ship.x - state.ships[1].x) < 4 * CELL_UNITS);
  check("tp home", run(state, ship, "tp home").ok && ship.surface === home.id);
  check("tp nowhere refused", !run(state, ship, "tp nowhere").ok);
  const g = galaxyOf(state.seed, state.galaxy.count), next = neighboursOf(g, state.galaxy.home)[0];
  const sec = run(state, ship, `tp "${g.sectors[next].name}"`);
  check("tp a sector visits it and holds at its first planet", sec.ok && ship.sectorIndex === next && !!state.sectors[next] && ship.holding === state.sectors[next].planets[0].id, JSON.stringify(sec.lines));
  check("tp a sector by index", run(state, ship, `tp ${state.galaxy.home}`).ok && ship.sectorIndex === state.galaxy.home);
  ship.x = 12345; ship.y = 0; ship.surface = null; ship.holding = null;
  check("unstuck sets down at home", run(state, ship, "unstuck").ok && ship.surface === home.id && ship.vx === 0);
}

{
  const { state, ship } = world();
  ship.pieces[0].damage = 3; ship.hazard = { planet: "x", acc: 1 };
  const f = run(state, ship, "fix");
  check("fix mends and clears the hazard", f.ok && ship.pieces[0].damage === undefined && ship.hazard === null && f.lines[0] === "REPAIRED 1 PIECE, HAZARD CLOCK CLEARED", JSON.stringify(f.lines));
  check("fix with nothing to do is unchanged", !run(state, ship, "fix").changed);
}

{
  const { state, ship } = world();
  check("time under the floor refused", !run(state, ship, "time 5").ok);
  check("time over the cap refused", !run(state, ship, "time 48h").ok);
  check("time with no span shows usage", run(state, ship, "time").lines[0].startsWith("USAGE"));
  const t0 = state.t, t = run(state, ship, "time 1m");
  check("time runs the world ahead", t.ok && Math.abs(state.t - t0 - 60) < 1e-6, `t ${t0} -> ${state.t}`);
  check("time 90s", run(state, ship, "time 90s").ok && Math.abs(state.t - t0 - 150) < 1e-6);
}

{
  const { state, ship } = world();
  const look = run(state, ship, "look");
  check("a tool runs as a command", look.ok && look.lines.length > 1 && look.lines[0] === "{", JSON.stringify(look.lines.slice(0, 2)));
  check("a read-only tool changes nothing", !look.changed);
  const fly = run(state, ship, "fly_to home");
  check("a refused tool fails with its reason", !fly.ok && fly.lines[0] === fly.lines[0].toUpperCase(), JSON.stringify(fly.lines));
  check("a tool's missing argument shows usage", run(state, ship, "fly_to").lines[0].startsWith("USAGE: fly_to <target>"));
  check("too many arguments refused", !run(state, ship, "launch now").ok);
  check("key=value binds", run(state, ship, "build x=1 y=1 z=0 block=armor structure=ship").lines[0] !== undefined);
  check("say without a chat refused", run(state, ship, "say hello there").lines[0] === "NO CHAT HERE");
  let said = null;
  check("say joins the line", run(state, ship, "say hello there crew", { say: (t) => { said = t; return null; } }).ok && said === "hello there crew");
}

{
  const { state, ship } = world();
  const off = { cheats: false };
  check("cheats off refuses a cheat", !run(state, ship, "give Carbon", off).ok && run(state, ship, "give Carbon", off).lines[0] === "CHEATS ARE OFF IN THIS WORLD");
  check("cheats off still answers help and tools", run(state, ship, "help", off).ok && run(state, ship, "look", off).ok);
  check("status says cheats off", run(state, ship, "status", off).lines[2] === "CHEATS OFF");
}

{
  const { state, ship, home } = world();
  const c = (text) => completeConsole(state, ship, text);
  check("completes a command", JSON.stringify(c("gi").candidates) === JSON.stringify(["give"]) && c("gi").start === 0);
  check("completes every command on nothing", c("").candidates.length === CONSOLE_COMMANDS.length);
  const items = c("give ir").candidates;
  check("completes an item, quoted", items.includes('"Iron ore"') && items.includes('"Iron ingot"') && c("give ir").start === 5, JSON.stringify(items));
  const q = (n) => (/\s/.test(n) ? `"${n}"` : n);
  check("completes a place for tp", c("tp ").candidates.includes(q(home.name)) && c("tp ").candidates.includes("BETA") && c("tp ").candidates.includes("home"), JSON.stringify(c("tp ").candidates.slice(0, 4)));
  check("completes a typed quote", c('tp "' + home.name.slice(0, 2)).candidates.includes(q(home.name)));
  check("completes a block for unlock", c("unlock comp").candidates.includes("computer") && c("unlock a").candidates.includes("all"));
  check("completes a literal", JSON.stringify(c("give Carbon 5 b").candidates) === JSON.stringify(["base"]));
  check("completes a tool's target", c("fly_to ho").candidates.includes("home"));
  check("completes a tool's enum", JSON.stringify(c("transfer Carbon to=b").candidates) === JSON.stringify(["to=base"]));
  check("completes ship for structure", c("build 1 1 0 armor sh").candidates.includes("ship"));
  check("nothing past a tool's last argument", c("launch ").candidates.length === 0);
  check("nothing for a number", c("tp 3 ").candidates.length === 0);
}

// Every cheat that runs is told (plan 64, decision 1): the result carries the line and the log has it.
{
  const { state, ship } = world();
  const told = (line, env) => { const n = state.log.length, r = run(state, ship, line, env); return { r, lines: state.log.slice(n).filter((l) => l.includes("USED CHEAT")) }; };
  for (const [line, text] of [["give Stone 10", "ALPHA USED CHEAT: GIVE STONE 10"], ['give "Iron ore" 2', "ALPHA USED CHEAT: GIVE IRON ORE 2"], ["take all", "ALPHA USED CHEAT: TAKE ALL"], ["unlock alembic", "ALPHA USED CHEAT: UNLOCK ALEMBIC"], ["fix", "ALPHA USED CHEAT: FIX"], ["unstuck", "ALPHA USED CHEAT: UNSTUCK"], ["tp home", "ALPHA USED CHEAT: TP HOME"], ["time 1m", "ALPHA USED CHEAT: TIME 1M"]]) {
    const { r, lines } = told(line);
    check(`${line.split(" ")[0]} is told as ${text}`, r.ok && r.cheat === text && lines.length === 1 && lines[0] === text, `${r.cheat} / ${lines.join(" | ")}`);
  }
  const again = told("unlock alembic");
  check("a cheat that ran and found nothing to change is told too", again.r.ok && !again.r.changed && again.r.cheat === "ALPHA USED CHEAT: UNLOCK ALEMBIC" && again.lines.length === 1);
  for (const [name, line, env] of [["a refused cheat", "give unobtainium"], ["a cheat with cheats off", "give Stone 1", { cheats: false }], ["status", "status"], ["help", "help"], ["a tool", "look"], ["an unknown command", "xyzzy"]]) {
    const { r, lines } = told(line, env);
    check(`${name} is not told`, r.cheat === undefined && lines.length === 0, lines.join(" | "));
  }
  ship.name = "Nova";
  check("the line is in capitals whatever was typed", told("Give stone 10").r.cheat === "NOVA USED CHEAT: GIVE STONE 10");
}

console.log(failures ? `console-path: ${failures} FAILED` : "console-path: all passed");
process.exit(failures ? 1 : 0);
