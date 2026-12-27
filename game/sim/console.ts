// The debug console (the back-tick terminal, issue #195): its commands as pure functions over the
// world, so the server runs a line, the client completes one against its copy of the state, and
// scripts/console-path.mjs runs them headless. The cheats (tp, give, take, unlock, fix, unstuck,
// time) change the world outside its rules, so each one that runs, a player's or an agent's, writes
// an away-log line every player sees, naming who ran it and the command (cheatLine); the server
// also sends it to the other players as a toast and logs it. Every agent tool (sim/agent.ts) is a command too, with its arguments by
// position or as key=value, so a player can type what an agent calls.
import * as K from "./constants.js";
import { BLOCKS, ITEMS, blockOf } from "./catalog.js";
import { addItem, takeItem, roomIn, structureCapacity, totalOf } from "./economy.js";
import { planetAt, type Planet } from "./universe.js";
import { homeFace } from "./surface.js";
import { facesOf } from "./faces.js";
import { basesInReach } from "./inventory.js";
import { isNpcBase } from "./npc.js";
import { setDownHome } from "./home.js";
import { crewOf } from "./crew.js";
import { AGENT_TOOLS, runTool, type ToolDef, type ToolEnv, type ToolResult } from "./agent.js";
import {
  galaxy, visitSector, sectorOf, bodiesOf, allPlanets, planetById, spaceOf, sectorIndexOfPlanet, structureById, structureOrigin, baseDoor,
  layoutOf, blockedAt, nearestFree, faceOf, nearbyStructures, cargoRoom, addToHold, log, fastForward, type WorldState, type Ship, type Structure,
} from "./world.js";

export type ConsoleEnv = ToolEnv & { cheats?: boolean };
// cheat: the line told to the world when the command was a cheat and it ran.
export type ConsoleResult = { ok: boolean; lines: string[]; changed: boolean; cheat?: string };
/** What the world is told when a cheat runs: who ran it and the command as typed. */
export const cheatLine = (name: string, words: string[]): string => `${name} USED CHEAT: ${words.join(" ")}`.toUpperCase();
// What the completer lists for an argument.
export type ArgKind = "command" | "place" | "item" | "block" | "base" | "ship" | "literal" | "none";
export type ArgSpec = { name: string; kind: ArgKind; optional?: boolean; literals?: string[] };
// local: the client runs it without the server (help, clear). cheat: logged, and off when the world's CONSOLE_CHEATS is off.
export type ConsoleCommand = { name: string; usage: string; help: string; cheat: boolean; local?: boolean; tool?: ToolDef; args: ArgSpec[] };

export const CONSOLE_LINE_MAX = 200;
const TIME_MIN_S = 10, TIME_MAX_S = 24 * 3600, GIVE_DEFAULT = 10, PRETTY_LINES = 60;

const BUILTINS: ConsoleCommand[] = [
  { name: "help", usage: "help [command]", help: "List every command, or one command's usage.", cheat: false, local: true, args: [{ name: "command", kind: "command", optional: true }] },
  { name: "clear", usage: "clear", help: "Clear the console.", cheat: false, local: true, args: [] },
  { name: "status", usage: "status", help: "The world's seed and clock, your ship's place, and whether cheats are on.", cheat: false, args: [] },
  { name: "tp", usage: "tp <body|base|ship|sector|home> [face]  or  tp <x> <y>", help: "Teleport: on to a body's surface (a face by number), beside a base or another ship, into a sector (beside its first planet), home, or to a cell of the surface you are on.", cheat: true, args: [{ name: "place", kind: "place" }, { name: "face", kind: "none", optional: true }] },
  { name: "give", usage: "give <item> [n] [base]", help: `Add n of an item (default ${GIVE_DEFAULT}) to your cargo, or with base to the pool of the base in reach, as far as there is room.`, cheat: true, args: [{ name: "item", kind: "item" }, { name: "n", kind: "none", optional: true }, { name: "base", kind: "literal", literals: ["base"], optional: true }] },
  { name: "take", usage: "take <item|all> [n]", help: "Remove n of an item (default all of it), or everything, from your cargo.", cheat: true, args: [{ name: "item", kind: "item", literals: ["all"] }, { name: "n", kind: "none", optional: true }] },
  { name: "unlock", usage: "unlock <block|all>", help: "Unlock a block for this world as if it had been welded once, or every block.", cheat: true, args: [{ name: "block", kind: "block", literals: ["all"] }] },
  { name: "fix", usage: "fix", help: "Repair every damaged piece on your ship and the bases in reach, free, and clear the hazard clock.", cheat: true, args: [] },
  { name: "unstuck", usage: "unstuck", help: "Set your ship down at the home landing site, at rest, driving.", cheat: true, args: [] },
  { name: "time", usage: "time <seconds|Nm|Nh>", help: `Run the world ahead as if everyone had been away that long: machines, orders and drones complete. ${TIME_MIN_S} s to 24 h.`, cheat: true, args: [{ name: "span", kind: "none" }] },
];

// A tool's arguments by position: the required ones in schema order, then the optional ones.
function toolOrder(t: ToolDef): string[] {
  const props = Object.keys(t.inputSchema.properties).filter((k) => k !== "world"), required = t.inputSchema.required ?? [];
  return [...required, ...props.filter((p) => !required.includes(p))];
}
function toolArgKind(t: ToolDef, prop: string): ArgSpec {
  const schema = t.inputSchema.properties[prop] as { enum?: string[] } | undefined, optional = !(t.inputSchema.required ?? []).includes(prop);
  if (schema?.enum) return { name: prop, kind: "literal", literals: schema.enum, optional };
  if (prop === "target") return { name: prop, kind: "place", optional };
  if (prop === "structure") return { name: prop, kind: "base", literals: ["ship"], optional };
  if (prop === "base") return { name: prop, kind: "base", optional };
  if (prop === "item") return { name: prop, kind: "item", optional };
  if (prop === "block") return { name: prop, kind: "block", optional };
  return { name: prop, kind: "none", optional };
}
function toolCommand(t: ToolDef): ConsoleCommand {
  const order = toolOrder(t), required = t.inputSchema.required ?? [];
  const usage = [t.name, ...order.map((p) => (required.includes(p) ? `<${p}>` : `[${p}]`))].join(" ");
  return { name: t.name, usage, help: t.description, cheat: false, tool: t, args: order.map((p) => toolArgKind(t, p)) };
}
export const CONSOLE_COMMANDS: ConsoleCommand[] = [...BUILTINS, ...AGENT_TOOLS.map(toolCommand)];
const COMMAND_BY_NAME = new Map(CONSOLE_COMMANDS.map((c) => [c.name, c]));
export function commandOf(name: string): ConsoleCommand | undefined { return COMMAND_BY_NAME.get(name.toLowerCase()); }

// Words split on whitespace; double quotes group a name with spaces ("Iron ore").
export function tokenize(line: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"?|(\S+)/g;
  for (let m = re.exec(line); m; m = re.exec(line)) out.push(m[1] ?? m[2]);
  return out;
}

const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
const up = (s: string) => s.toUpperCase();
const ok = (lines: string[], changed = false): ConsoleResult => ({ ok: true, lines, changed });
const fail = (line: string): ConsoleResult => ({ ok: false, lines: [line], changed: false });
const isNum = (s: string) => /^-?\d+(\.\d+)?$/.test(s);

// An item by name, case-insensitively, underscores standing for spaces (iron_ore), or by a prefix only one item has.
export function itemNamed(raw: string): string | null {
  const t = raw.replace(/_/g, " ").trim();
  const exact = ITEMS.find((i) => same(i.name, t));
  if (exact) return exact.name;
  const starts = ITEMS.filter((i) => i.name.toUpperCase().startsWith(t.toUpperCase()));
  return starts.length === 1 ? starts[0].name : null;
}
function blockNamed(raw: string): string | null {
  const b = BLOCKS.find((b) => same(b.id, raw) || same(b.name, raw));
  return b ? b.id : null;
}

function whereOf(state: WorldState, ship: Ship): string {
  if (ship.warp) return `IN THE LANE TO ${galaxy(state).sectors[ship.warp.to]?.name ?? "?"}`;
  if (ship.surface) { const p = planetById(state, ship.surface); return `ON ${up(p?.name ?? "?")} FACE ${faceOf(ship, p!)} AT ${Math.floor(ship.x / K.CELL_UNITS)},${Math.floor(ship.y / K.CELL_UNITS)} (${up(ship.mode)})`; }
  if (ship.pad) return `ON A PAD AT ${up(structureById(state, ship.pad.structure)?.name ?? "?")}`;
  if (ship.holding) return `HOLDING AT ${up(planetById(state, ship.holding)?.name ?? "?")}`;
  return `IN FLIGHT AT ${Math.round(ship.x)},${Math.round(ship.y)}`;
}

// ---- the cheats ----

// Every teleport ends an order, the stick, a warp, a pad and the figure, and lands at rest.
function resetMotion(ship: Ship): void {
  ship.order = null; ship.pilot = null; ship.warp = null; ship.pad = null; ship.landed = null; ship.thrust = 0; ship.mining = 0; ship.figure = null; ship.hazard = null;
  ship.launchedAt = -1e9; ship.vx = ship.vy = 0; ship.speed = 0; ship.turnTicks = 0; ship.drive = { turn: 0, accel: 0 };
}
function holdAt(state: WorldState, ship: Ship, body: Planet, at: { x: number; y: number } | null = null): ConsoleResult {
  const space = spaceOf(state, body), { pos, vel } = planetAt(space, state.t);
  resetMotion(ship);
  ship.sectorIndex = sectorIndexOfPlanet(state, space.id); ship.holding = space.id; ship.surface = null; ship.face = null; ship.mode = "drive";
  ship.x = at ? at.x : pos.x + space.radius * K.HOLD_RADII; ship.y = at ? at.y : pos.y; ship.vx = vel.x; ship.vy = vel.y;
  space.explored = true;
  return ok([`HOLDING AT ${up(space.name)}`], true);
}
function toSurface(state: WorldState, ship: Ship, p: Planet, face: number | null, near: [number, number] | null = null): ConsoleResult {
  const f = face ?? homeFace(p);
  if (!(Number.isInteger(f) && f >= 0 && f < facesOf(p.shape).length)) return fail(`NO SUCH FACE: ${up(p.name)} HAS ${facesOf(p.shape).length}`);
  const L = layoutOf(state, p, f), blocked = blockedAt(state, p, "drive", f);
  const [x0, y0] = near ?? [Math.floor(L.origin[0]), Math.floor(L.origin[1])];
  if (x0 < 0 || y0 < 0 || x0 >= L.side || y0 >= L.side) return fail(`OFF THE FACE: CELLS RUN 0 TO ${L.side - 1}`);
  const [x, y] = blocked(x0, y0) ? nearestFree(L.side, blocked, x0, y0) : [x0, y0];
  resetMotion(ship);
  ship.sectorIndex = sectorIndexOfPlanet(state, p.id); ship.holding = null; ship.surface = p.id; ship.face = f; ship.mode = "drive";
  ship.x = (x + 0.5) * K.CELL_UNITS; ship.y = (y + 0.5) * K.CELL_UNITS;
  p.explored = true;
  return ok([`ON ${up(p.name)} FACE ${f} AT ${x},${y}`], true);
}
function findBody(state: WorldState, name: string): Planet | undefined {
  return allPlanets(state).find((p) => same(p.id, name)) ?? allPlanets(state).find((p) => same(p.name, name));
}
function findStructure(state: WorldState, name: string): Structure | undefined {
  return state.structures.find((s) => same(s.id, name)) ?? state.structures.find((s) => same(s.name, name));
}
function teleport(state: WorldState, ship: Ship, words: string[]): ConsoleResult {
  if (!words.length) return fail("USAGE: " + commandOf("tp")!.usage);
  if (words.length === 2 && isNum(words[0]) && isNum(words[1])) {
    const p = planetById(state, ship.surface);
    if (!p) return fail("NOT ON A SURFACE: TP <X> <Y> NEEDS ONE");
    return toSurface(state, ship, p, faceOf(ship, p), [Math.floor(Number(words[0])), Math.floor(Number(words[1]))]);
  }
  const name = words[0], face = words[1] !== undefined ? Number(words[1]) : null;
  if (same(name, "home")) { resetMotion(ship); const p = setDownHome(state, ship); return ok([`AT THE LANDING SITE ON ${up(p.name)}`], true); }
  const body = findBody(state, name);
  if (body) return toSurface(state, ship, body, face);
  const s = findStructure(state, name);
  if (s) {
    const p = planetById(state, s.planet);
    if (!p) return fail(`${up(s.name)} HAS NO PLANET`);
    if (s.plane === "surface") return toSurface(state, ship, p, faceOf(s, p), baseDoor(state, p, s));
    return holdAt(state, ship, p, structureOrigin(state, s));
  }
  const other = state.ships.find((o) => o !== ship && same(o.name, name));
  if (other) {
    if (other.warp) return fail(`${up(other.name)} IS IN A LANE`);
    const p = planetById(state, other.surface);
    if (p) return toSurface(state, ship, p, faceOf(other, p), [Math.floor(other.x / K.CELL_UNITS) + 2, Math.floor(other.y / K.CELL_UNITS)]);
    const held = planetById(state, other.holding ?? (other.pad ? structureById(state, other.pad.structure)?.planet ?? null : null));
    if (held) return holdAt(state, ship, held, { x: other.x + 2, y: other.y });
    resetMotion(ship); ship.sectorIndex = other.sectorIndex; ship.holding = null; ship.surface = null; ship.face = null; ship.x = other.x + 2; ship.y = other.y;
    return ok([`BESIDE ${up(other.name)}, IN FLIGHT`], true);
  }
  const g = galaxy(state), m = /^(?:sector[: ]*)?(\d+)$/i.exec(name);
  const sector = m ? g.sectors[Number(m[1])] : g.sectors.find((x) => same(x.name, name));
  if (sector) {
    const first = visitSector(state, sector.index).planets[0];
    if (!first) return fail(`${up(sector.name)} HAS NO PLANETS`);
    const r = holdAt(state, ship, first);
    return ok([`IN ${up(sector.name)}: ${r.lines[0]}`], true);
  }
  return fail(`NO SUCH PLACE: ${up(name)}`);
}

function give(state: WorldState, ship: Ship, words: string[]): ConsoleResult {
  if (!words.length) return fail("USAGE: " + commandOf("give")!.usage);
  const item = itemNamed(words[0]);
  if (!item) return fail(`NO SUCH ITEM: ${up(words[0])}`);
  const rest = words.slice(1), toBase = rest.some((w) => same(w, "base")), n = rest.find(isNum);
  const want = n === undefined ? GIVE_DEFAULT : Math.floor(Number(n));
  if (!(want > 0)) return fail("N MUST BE AT LEAST 1");
  if (toBase) {
    const base = basesInReach(state, ship).find((s) => !isNpcBase(s));
    if (!base) return fail("NO BASE IN REACH");
    const put = Math.min(want, roomIn(base.items, structureCapacity(base)));
    if (put <= 0) return fail(`NO ROOM IN ${up(base.name)}`);
    addItem(base.items, item, put);
    return ok([`GAVE ${put} ${up(item)} TO ${up(base.name)}${put < want ? ` (ROOM FOR ${put} OF ${want})` : ""}`], true);
  }
  const put = Math.min(want, cargoRoom(ship));
  if (put <= 0) return fail("NO ROOM IN THE CARGO");
  addToHold(ship, item, put);
  return ok([`GAVE ${put} ${up(item)}${put < want ? ` (ROOM FOR ${put} OF ${want})` : ""}`], true);
}
function take(state: WorldState, ship: Ship, words: string[]): ConsoleResult {
  if (!words.length) return fail("USAGE: " + commandOf("take")!.usage);
  if (same(words[0], "all")) { const n = totalOf(ship.items); ship.items = {}; return ok([`TOOK ${n} ITEMS`], n > 0); }
  const item = itemNamed(words[0]);
  if (!item) return fail(`NO SUCH ITEM: ${up(words[0])}`);
  const have = ship.items[item] || 0, want = words[1] !== undefined && isNum(words[1]) ? Math.floor(Number(words[1])) : have;
  const took = takeItem(ship.items, item, Math.min(want, have));
  return took > 0 ? ok([`TOOK ${took} ${up(item)}`], true) : fail(`NO ${up(item)} IN THE CARGO`);
}
// Research (plan 56): blocks are learned by the crew, so the cheat puts them in the crew's known set without the Data.
function unlock(state: WorldState, ship: Ship, words: string[]): ConsoleResult {
  if (!words.length) return fail("USAGE: " + commandOf("unlock")!.usage);
  const ids = same(words[0], "all") ? BLOCKS.map((b) => b.id) : (() => { const id = blockNamed(words[0]); return id ? [id as (typeof BLOCKS)[number]["id"]] : null; })();
  if (!ids) return fail(`NO SUCH BLOCK: ${up(words[0])}`);
  const crew = crewOf(state, ship.id);
  if (!crew) return fail("NO CREW");
  const added = ids.filter((id) => !crew.known.includes(id));
  crew.known.push(...added);
  return ok([added.length ? `LEARNED ${added.length === 1 ? up(blockOf(added[0]).name) : `${added.length} BLOCKS`}` : "ALREADY KNOWN"], added.length > 0);
}
function fix(state: WorldState, ship: Ship): ConsoleResult {
  let n = 0;
  for (const owner of [ship, ...nearbyStructures(state, ship)]) for (const q of owner.pieces) if (q.welded && (q.damage ?? 0) > 0) { delete q.damage; n++; }
  const hazard = !!ship.hazard; ship.hazard = null;
  return ok([`REPAIRED ${n} PIECE${n === 1 ? "" : "S"}${hazard ? ", HAZARD CLOCK CLEARED" : ""}`], n > 0 || hazard);
}
function timeAhead(state: WorldState, words: string[]): ConsoleResult {
  const m = /^(\d+(?:\.\d+)?)(s|m|h)?$/i.exec(words[0] ?? "");
  if (!m) return fail("USAGE: " + commandOf("time")!.usage);
  const secs = Number(m[1]) * ({ s: 1, m: 60, h: 3600 }[(m[2] ?? "s").toLowerCase()] ?? 1);
  if (secs < TIME_MIN_S || secs > TIME_MAX_S) return fail(`TIME TAKES ${TIME_MIN_S} S TO 24 H`);
  if (state.ships.some((s) => s.warp)) return fail("A SHIP IS IN A LANE: WAIT FOR IT");
  const lines = fastForward(state, secs);
  return ok(lines.length ? lines : [`RAN ${secs} S AHEAD`], true);
}
function status(state: WorldState, ship: Ship, env: ConsoleEnv): ConsoleResult {
  const g = galaxy(state);
  return ok([
    `WORLD ${state.seed}  T ${Math.round(state.t)} S  SHIPS ${state.ships.length}  BASES ${state.structures.length}  SECTORS ${state.galaxy.visited.length}/${g.count} VISITED`,
    `${up(ship.name)}: ${whereOf(state, ship)}, SECTOR ${up(g.sectors[ship.sectorIndex]?.name ?? "?")}, CARGO ${totalOf(ship.items)}, ${ship.order ? `ORDER ${up(ship.order.kind)} (${ship.order.exe})` : "NO ORDER"}`,
    `CHEATS ${env.cheats === false ? "OFF" : "ON"}`,
  ]);
}

function help(words: string[]): ConsoleResult {
  if (words[0]) {
    const c = commandOf(words[0]);
    return c ? ok([c.usage, c.help]) : fail(`NO SUCH COMMAND: ${up(words[0])}`);
  }
  const col = Math.max(...CONSOLE_COMMANDS.map((c) => c.name.length)) + 2;
  const row = (c: ConsoleCommand) => `  ${c.name.padEnd(col)}${c.usage.slice(c.name.length).trim()}`;
  return ok([
    "CONSOLE", ...BUILTINS.filter((c) => !c.cheat).map(row),
    "CHEATS (LOGGED FOR EVERYONE)", ...BUILTINS.filter((c) => c.cheat).map(row),
    "ACTIONS (WHAT AN AGENT CALLS; ARGUMENTS BY POSITION OR key=value)", ...CONSOLE_COMMANDS.filter((c) => c.tool).map(row),
    "TAB COMPLETES, UP AND DOWN RECALL, ESCAPE CLOSES. HELP <COMMAND> FOR MORE.",
  ]);
}

// ---- the tools as commands ----

function coerce(t: ToolDef, prop: string, raw: string): unknown {
  const schema = t.inputSchema.properties[prop] as { type?: string | string[] } | undefined, type = schema?.type;
  const types = Array.isArray(type) ? type : [type ?? "string"];
  if (types.includes("boolean") && /^(true|false)$/i.test(raw)) return raw.toLowerCase() === "true";
  if ((types.includes("integer") || types.includes("number")) && isNum(raw)) return Number(raw);
  return raw;
}
function bindArgs(c: ConsoleCommand, words: string[]): Record<string, unknown> | string {
  const t = c.tool!, order = toolOrder(t), required = t.inputSchema.required ?? [], args: Record<string, unknown> = {};
  // say takes the rest of the line.
  if (t.name === "say") return { text: words.join(" ") };
  let i = 0;
  for (const w of words) {
    const m = /^([a-z_]+)=(.*)$/i.exec(w);
    if (m && order.includes(m[1])) { args[m[1]] = coerce(t, m[1], m[2]); continue; }
    while (i < order.length && order[i] in args) i++;
    if (i >= order.length) return order.length ? `TOO MANY ARGUMENTS. USAGE: ${c.usage}` : `${up(t.name)} TAKES NO ARGUMENTS`;
    args[order[i]] = coerce(t, order[i], w); i++;
  }
  const missing = required.filter((r) => !(r in args));
  return missing.length ? `USAGE: ${c.usage}` : args;
}
function pretty(v: unknown): string[] {
  const lines = JSON.stringify(v, null, 2).split("\n");
  return lines.length > PRETTY_LINES ? [...lines.slice(0, PRETTY_LINES), `... ${lines.length - PRETTY_LINES} MORE LINES`] : lines;
}
function runToolCommand(state: WorldState, ship: Ship, c: ConsoleCommand, words: string[], env: ConsoleEnv): ConsoleResult {
  const args = bindArgs(c, words);
  if (typeof args === "string") return fail(args);
  const r = runTool(state, ship, c.tool!.name, args, env);
  const lines = r.text.startsWith("{") && r.data !== undefined ? pretty(r.data) : [r.text];
  return { ok: r.ok, lines, changed: r.ok && !c.tool!.readOnly };
}

// One line of the console. The refusal, when there is one, is the first line of a failed result.
export function runConsole(state: WorldState, ship: Ship, line: string, env: ConsoleEnv = {}): ConsoleResult {
  const words = tokenize(line.slice(0, CONSOLE_LINE_MAX));
  if (!words.length) return ok([]);
  const c = commandOf(words[0]);
  if (!c) return fail(`NO SUCH COMMAND: ${up(words[0])}. HELP LISTS THEM`);
  if (c.cheat && env.cheats === false) return fail("CHEATS ARE OFF IN THIS WORLD");
  const rest = words.slice(1);
  let r: ConsoleResult;
  switch (c.name) {
    case "help": r = help(rest); break;
    case "clear": r = ok([]); break;
    case "status": r = status(state, ship, env); break;
    case "tp": r = teleport(state, ship, rest); break;
    case "give": r = give(state, ship, rest); break;
    case "take": r = take(state, ship, rest); break;
    case "unlock": r = unlock(state, ship, rest); break;
    case "fix": r = fix(state, ship); break;
    case "unstuck": r = teleport(state, ship, ["home"]); break;
    case "time": r = timeAhead(state, rest); break;
    default: r = runToolCommand(state, ship, c, rest, env);
  }
  // Every cheat that runs is told, whether or not it found anything to change.
  if (c.cheat && r.ok) { const cheat = cheatLine(ship.name, words); log(state, cheat); r = { ...r, cheat }; }
  return r;
}

// The console as one MCP tool (plan 53, the console scope): a line run as the player's ship, the same
// as a player typing it at the back-tick terminal, cheats included unless CONSOLE_CHEATS is off.
export const CONSOLE_TOOL: ToolDef = {
  name: "console", title: "Console", readOnly: false,
  description: "Run one line of the game's debug console as your ship, as your player types it at the back-tick terminal. help lists every command; help <command> gives one's usage. Cheats change the world outside its rules and each one is logged for every player: " +
    BUILTINS.filter((c) => c.cheat).map((c) => c.usage).join("; ") + ". status prints the world's clock, your place and whether cheats are on in this world. Every other tool is a command too, with its arguments by position or as key=value. Quote names with spaces (\"Iron ore\").",
  inputSchema: { type: "object", properties: { world: { type: "string", description: "World id, as in https://hypercube.fyi/w/<id>. Default home." }, line: { type: "string", description: `One console line, at most ${CONSOLE_LINE_MAX} characters.` } }, required: ["line"] },
};
export function runConsoleTool(state: WorldState, ship: Ship, args: Record<string, unknown>, env: ConsoleEnv = {}): ToolResult {
  const line = typeof args.line === "string" ? args.line.trim() : "";
  if (!line) return { ok: false, text: "USAGE: console <line>. HELP LISTS THE COMMANDS" };
  const r = runConsole(state, ship, line, env);
  return { ok: r.ok, text: r.lines.join("\n") || "OK", broadcast: r.changed || !!r.cheat, cheat: r.cheat };
}

// ---- completion ----

const quoted = (s: string) => (/\s/.test(s) ? `"${s}"` : s);
function candidatesOf(state: WorldState, ship: Ship, spec: ArgSpec): string[] {
  const names = (list: { name: string }[]) => list.map((x) => x.name);
  switch (spec.kind) {
    case "command": return CONSOLE_COMMANDS.map((c) => c.name);
    case "place": return ["home", ...names(bodiesOf(sectorOf(state, ship))), ...names(state.structures), ...names(state.ships.filter((o) => o !== ship)), ...names(galaxy(state).sectors)];
    case "item": return [...(spec.literals ?? []), ...names(ITEMS)];
    case "block": return [...(spec.literals ?? []), ...BLOCKS.map((b) => b.id)];
    case "base": return [...(spec.literals ?? []), ...names(state.structures)];
    case "ship": return names(state.ships.filter((o) => o !== ship));
    case "literal": return spec.literals ?? [];
  }
  return [];
}
// The completions of the word being typed at the end of text: start is where that word begins in
// text, candidates the full words (quoted when they hold a space) that start with it.
export function completeConsole(state: WorldState, ship: Ship, text: string): { start: number; candidates: string[] } {
  const m = /(?:^|\s)("[^"]*|\S*)$/.exec(text);
  const start = m ? text.length - m[1].length : text.length, word = m ? m[1] : "";
  const before = tokenize(text.slice(0, start));
  const typed = word.replace(/^"/, "").replace(/_/g, " ").toUpperCase();
  let spec: ArgSpec | undefined;
  let keyPrefix = "";
  if (!before.length) spec = { name: "command", kind: "command" };
  else {
    const c = commandOf(before[0]);
    if (!c) return { start, candidates: [] };
    const kv = /^([a-z_]+)=/i.exec(word);
    if (kv && c.tool) { spec = c.args.find((a) => a.name === kv[1]); keyPrefix = kv[0]; }
    else { const i = before.length - 1; spec = c.args[i] ?? (c.tool ? undefined : c.args[c.args.length - 1]); }
  }
  if (!spec) return { start, candidates: [] };
  const value = keyPrefix ? typed.slice(keyPrefix.length) : typed;
  const seen = new Set<string>();
  const candidates = candidatesOf(state, ship, spec).filter((n) => n.toUpperCase().startsWith(value) && !seen.has(n) && seen.add(n)).map((n) => keyPrefix + quoted(n));
  return { start, candidates };
}
