// The inbound boundary headless (plan 64, workstream B, rule 3): a seeded run of random messages of
// every shape through the boundary check (sim/inbound.ts) and act(), the path a socket's frame
// takes on the server. Asserts that nothing throws, that no number in the state goes non-finite,
// and that another player's ship and closed base never change. Also checks the boundary's own
// rules: sizes, types, unknown fields, the world-name rule and an agent tool's arguments.
// Usage: node scripts/inbound-path.mjs [messages] [seed]
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnFlyer } from "./flyer.mjs";
import * as sim from "../client/sim/index.js";
import { runTool } from "../client/sim/agent.js";
const { createWorld, act, step, DT, planetAt, HOLD_RADII, newCrew, defaultCrew, blockOf, PIECE_COLORS, upgradeState, fastForward,
  parseInbound, checkInbound, actChecked, checkToolArgs, validWorldName, INBOUND, SHIP_MESSAGE_TYPES, MAX_MESSAGE_CHARS, BAD_MESSAGE } = sim;

const N = Number(process.argv[2] || 60000);
let seed = Number(process.argv[3] || 12345);
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (a) => a[Math.floor(rnd() * a.length)];
let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };

// A value as JSON with its keys in order, to compare two messages field by field.
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));

// ---- the boundary's own rules ----
{
  check("a frame over the size limit is refused before it is parsed", parseInbound(JSON.stringify({ type: "say", text: "y".repeat(MAX_MESSAGE_CHARS) })) === null && parseInbound("x".repeat(900_000)) === null);
  check("frames that are not an object with a known type are refused", ["null", "[]", "42", '"str"', '{"type":null}', '{"type":"nope"}', "{", "", '{"type":"__proto__"}', '{"type":"constructor"}', '{"type":"toString"}'].every((f) => parseInbound(f) === null));
  check("a frame that is not text is refused", parseInbound(new Uint8Array([1, 2, 3])) === null && parseInbound(undefined) === null);
  check("a message with no fields passes: the sim gives the reason", ["order", "place", "transfer", "drone", "standing", "learn", "crewname", "rename", "access", "console", "mark", "join", "invite"].every((type) => parseInbound(JSON.stringify({ type }))?.type === type));
  const m = parseInbound(JSON.stringify({ type: "order", kind: "go", target: "p1", junk: { a: 1 }, __proto__x: 1 }));
  check("unknown fields are dropped", m && m.kind === "go" && m.target === "p1" && !("junk" in m) && Object.keys(m).length === 3, JSON.stringify(m));
  check("an object where a string is read is refused", checkInbound({ type: "mode", mode: { toString: 1 } }) === null && checkInbound({ type: "recolor", structure: "s", id: "x", color: {} }) === null);
  check("an object or a string where a number is read is refused", checkInbound({ type: "trade", row: { valueOf: 1 } }) === null && checkInbound({ type: "pilot", on: true, thrust: [] }) === null && checkInbound({ type: "trade", row: "3" }) === null);
  check("a number that is not finite is refused", parseInbound('{"type":"clear","x":1e999,"y":0}') === null && checkInbound({ type: "clear", x: NaN, y: 0 }) === null);
  check("a string past its field's length is refused", checkInbound({ type: "rename", structure: "s", name: "n".repeat(500) }) === null && checkInbound({ type: "weld", structure: "s".repeat(41), id: "a" }) === null);
  check("a piece and a drone's order are objects of plain fields only", checkInbound({ type: "place", structure: "s", piece: [] }) === null && checkInbound({ type: "place", structure: "s", piece: { id: "a", x: {} } }) === null && checkInbound({ type: "standing", drone: "d", order: { from: { a: 1 } } }) === null
    && JSON.stringify(checkInbound({ type: "place", structure: "s", piece: { id: "a", x: 1, y: 2, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", block: "armor", extra: 1 } }).piece) === JSON.stringify({ id: "a", x: 1, y: 2, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", block: "armor" }));
  check("what the client sends passes unchanged", [
    { type: "order", kind: "scoop", target: "p1", field: 2, queue: true }, { type: "pilot", on: true, turn: -1, thrust: 1, aim: null, damping: false, fast: true },
    { type: "pose", x: 1, y: 2, vx: 0, vy: 0, heading: 1.5, sector: 0, surface: null, face: null, brad: 3, speed: 2, turnTicks: 0 }, { type: "transfer", structure: "s1", item: "Iron", n: "all", to: "base" },
    { type: "jettison", item: "Stone", n: 3 }, { type: "access", structure: "s1", member: "ship2", role: null }, { type: "standing", drone: "d1", order: { from: "a", to: "b", item: undefined, threshold: 5, standing: true } },
    { type: "remove", structure: "s1", id: "q1", delay: 0.4 }, { type: "ping", c: 12.5 }, { type: "say", text: "hello" }, { type: "invite", structure: "s1", renew: true },
  ].every((msg) => canon(checkInbound(msg)) === canon(JSON.parse(JSON.stringify(msg)))));
  check("every message type has its own check", Object.keys(INBOUND).length >= 45 && [...SHIP_MESSAGE_TYPES].every((t) => typeof INBOUND[t] === "function") && !SHIP_MESSAGE_TYPES.has("hello") && !SHIP_MESSAGE_TYPES.has("console"));
  check("a world's name: letters, digits, - and _, at most 32", ["home", "a", "A_b-9", "x".repeat(32)].every(validWorldName) && ["", "x".repeat(33), "has.dot", "x y", "../x", "%2e%2e", "a/b", null, 5, {}].every((n) => !validWorldName(n)));
  check("an agent tool's arguments are flat", checkToolArgs({ target: "home", n: 3, ok: true, none: null }) !== null && JSON.stringify(checkToolArgs(undefined)) === "{}" && checkToolArgs({ target: { a: 1 } }) === null && checkToolArgs({ n: [1] }) === null && checkToolArgs([]) === null && checkToolArgs("x") === null && checkToolArgs({ text: "x".repeat(3_000_000) }) === null && checkToolArgs({ n: Infinity }) === null && checkToolArgs(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, 1]))) === null);
}

// ---- the fuzz: ALICE attacks; BOB has a ship and a closed base ----
const s = createWorld("inbound", 0), home = s.sectors[s.galaxy.home], p = home.planets[0];
const alice = spawnFlyer(s, "ALICE"), bob = spawnFlyer(s, "BOB");
newCrew(s, "crew-2", "BOBS", { ...defaultCrew(s).home }, bob);
const holdAt = (ship) => { const { pos, vel } = planetAt(p, s.t); Object.assign(ship, { landed: null, surface: null, pad: null, holding: p.id, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y }); };
holdAt(alice); holdAt(bob);
check("the victim founds a base", act(s, bob, { type: "found" }) === null);
const base = s.structures.at(-1);
for (const [k, v] of Object.entries(blockOf("armor").cost)) base.items[k] = (base.items[k] || 0) + v * 50;
base.items.Regolith = 40;
check("and closes it", act(s, bob, { type: "open", structure: base.id, on: false }) === null);
bob.items.Regolith = 5;

const nasty = [NaN, Infinity, -Infinity, -1, 0, 1, 1e308, -1e308, 2 ** 53, 0.5, null, undefined, true, false, "", "x".repeat(5000), "__proto__", "constructor", "toString", [], {}, [1, 2], { toString: 1 }, { valueOf: 1 }, bob.id, alice.id, base.id, p.id, "hub", "home", "ship", "base", "all", "Regolith", "armor", "pad", "computer1", "crew", "visitor", "move", "follow", "go", "warp", "scoop", "haul", "return", "clear", 3, 7, 100, 255, -0];
const fields = { order: ["kind", "target", "field", "face", "x", "y", "queue"], pilot: ["on", "turn", "thrust", "aim", "scoop", "damping", "fast"], pose: ["x", "y", "vx", "vy", "heading", "sector", "surface", "face", "brad", "speed", "turnTicks"], land: ["on", "target", "face"], dock: [], undock: [], boost: ["on"], found: [], extractor: [], unstuck: [], mode: ["mode"], cross: ["edge"], figure: ["field"], clear: ["x", "y"], sample: ["x", "y"], place: ["structure", "piece"], remove: ["structure", "id", "delay"], weld: ["structure", "id"], repair: ["structure", "id"], recover: ["id"], salvage: ["id"], abandon: [], pause: ["structure", "id", "on"], disassemble: ["structure"], recipe: ["structure", "id", "recipe", "on"], turn: ["structure", "id", "quarters"], recolor: ["structure", "id", "color"], transfer: ["structure", "item", "n", "to"], jettison: ["item", "n"], unloadall: ["structure"], loadfor: ["structure", "block", "n"], process: ["structure", "item", "on"], access: ["structure", "member", "role"], open: ["structure", "on"], rename: ["structure", "name"], trade: ["row"], job: ["id"], learn: ["block"], scan: ["item"], crewname: ["text"], drone: ["op", "structure"], standing: ["drone", "order", "cancel", "run"] };
check("the fuzz covers every ship message type", [...SHIP_MESSAGE_TYPES].every((t) => t in fields) && Object.keys(fields).every((t) => SHIP_MESSAGE_TYPES.has(t)), [...SHIP_MESSAGE_TYPES].filter((t) => !(t in fields)).join(" "));
// The boundary keeps a list of its own, so a message type added to the sim or sent by the client
// without a line there is answered BAD MESSAGE on the server while every in-process test passes.
// Read both lists from the source: the ShipMessage union, and each type the client's send() names.
{
  const here = dirname(fileURLToPath(import.meta.url));
  const simTypes = [];
  for (const f of readdirSync(join(here, "..", "sim")).filter((f) => f.endsWith(".ts")))
    for (const u of readFileSync(join(here, "..", "sim", f), "utf8").matchAll(/export type (?:Ship|Inventory|Drone)Message =([\s\S]*?);\n/g))
      for (const m of u[1].matchAll(/\{ type: "([a-z]+)"/g)) simTypes.push(m[1]);
  check("every type in the sim's ShipMessage has a boundary check", simTypes.length >= 30 && simTypes.every((t) => SHIP_MESSAGE_TYPES.has(t)), `${simTypes.length} types; missing: ${simTypes.filter((t) => !SHIP_MESSAGE_TYPES.has(t)).join(" ") || "none"}`);
  const sent = new Set();
  for (const f of readdirSync(join(here, "..", "client")).filter((f) => f.endsWith(".js")))
    for (const m of readFileSync(join(here, "..", "client", f), "utf8").matchAll(/\bsend\(\{ type: "([a-z]+)"/g)) sent.add(m[1]);
  check("every message type the client sends has a boundary check", sent.size >= 25 && [...sent].every((t) => t in INBOUND), `${sent.size} types; missing: ${[...sent].filter((t) => !(t in INBOUND)).join(" ") || "none"}`);
  check("a recipe switch passes the boundary whole", canon(checkInbound({ type: "recipe", structure: "s1", id: "q1", recipe: "Steel", on: true })) === canon({ type: "recipe", structure: "s1", id: "q1", recipe: "Steel", on: true }));
}
const piece = () => ({ id: pick(["zz" + Math.floor(rnd() * 1e6), ...nasty]), x: pick(nasty), y: pick(nasty), z: pick(nasty), kind: pick(["cube", "flat", "slope", ...nasty]), dir: pick(["", "N", "E", ...nasty]), profile: pick(["straight", ...nasty]), color: pick([PIECE_COLORS[0], ...nasty]), block: pick(["armor", "pad", "cockpit", "extractor", ...nasty]) });
const random = () => {
  const type = pick(Object.keys(fields)), msg = { type };
  for (const f of fields[type]) if (rnd() < 0.85) msg[f] = f === "piece" ? (rnd() < 0.8 ? piece() : pick(nasty)) : f === "order" ? (rnd() < 0.7 ? { from: pick(nasty), to: pick(nasty), item: pick(nasty), threshold: pick(nasty), standing: pick(nasty) } : pick(nasty)) : pick(nasty);
  // half the time the structure is the victim's
  if (rnd() < 0.5 && "structure" in msg) msg.structure = pick([base.id, bob.id, alice.id]);
  return msg;
};
const nonFinite = (o, path = "", seen = new Set(), out = []) => {
  if (typeof o === "number") { if (!Number.isFinite(o)) out.push(path); return out; }
  if (!o || typeof o !== "object" || seen.has(o)) return out;
  seen.add(o);
  for (const k of Object.keys(o)) { if (out.length > 5) break; nonFinite(o[k], path + "." + k, seen, out); }
  return out;
};
const show = (msg) => JSON.stringify(msg, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : typeof v === "string" && v.length > 40 ? v.slice(0, 20) + "..." : v)).slice(0, 300);
const snap = () => JSON.stringify({ bob: { ...bob, pilot: null }, base });

const throws = [], bad = [], touched = [], unchecked = [];
let passed = 0, refused = 0, actThrows = 0;
for (let i = 0; i < N; i++) {
  const msg = random(), before = snap();
  // As the socket does it: the frame as text, the boundary, then act.
  let frame;
  try { frame = JSON.stringify(msg); } catch { continue; }
  let checked = null;
  try { checked = parseInbound(frame); } catch (e) { throws.push(`parseInbound: ${e.message} <- ${show(msg)}`); }
  if (checked) {
    passed++;
    try { act(s, alice, checked); } catch (e) { actThrows++; if (throws.length < 5) throws.push(`act: ${e.message} <- ${show(checked)}`); }
  } else refused++;
  // And the raw value straight into the guarded act, as an agent tool's message arrives.
  try { const r = actChecked(s, alice, msg); if (r !== null && typeof r !== "string") unchecked.push(show(msg)); } catch (e) { throws.push(`actChecked: ${e.message} <- ${show(msg)}`); }
  if (i % 50 === 0) { const nf = nonFinite(s); if (nf.length && bad.length < 5) bad.push(`${nf.slice(0, 3).join(" ")} <- ${show(msg)}`); }
  const after = snap();
  if (after !== before && touched.length < 5) touched.push(show(msg));
  if (i % 2000 === 0) { try { for (let k = 0; k < 5; k++) step(s, DT); } catch (e) { throws.push(`step: ${e.message} after ${msg.type}`); } }
}
console.log(`${N} random messages: ${passed} passed the boundary, ${refused} refused as ${BAD_MESSAGE}`);
check("the fuzz reaches the sim and the refusal both", passed > N / 20 && refused > N / 20, `${passed} / ${refused}`);
check("nothing throws: the boundary, act() behind it, the guarded act, the steps between", throws.length === 0 && actThrows === 0, throws.slice(0, 3).join(" | "));
check("the guarded act answers a reason or null", unchecked.length === 0, unchecked[0]);
check("no number in the state is non-finite", bad.length === 0 && nonFinite(s).length === 0, bad[0]);
check("the other player's ship and closed base never change", touched.length === 0, touched[0]);
{
  let ok = true, why = "";
  try { for (let k = 0; k < 2000; k++) step(s, DT); const copy = JSON.parse(JSON.stringify(s)); upgradeState(copy); fastForward(copy, 3600); } catch (e) { ok = false; why = e.message; }
  check("2000 steps, a reload and an hour's fast-forward after the fuzz", ok, why);
}
// An agent's tools with random flat arguments: the same boundary, through runTool.
{
  const agent = spawnFlyer(s, "ALICE-AI"); holdAt(agent);
  const tools = ["look", "map", "fly_to", "land", "launch", "dock", "undock", "mine", "haul", "found_base", "build_extractor", "build", "transfer", "trade", "drones", "build_drone", "set_order", "jobs", "learn", "repair", "recover", "salvage", "abandon", "ping", "away_log", "nope"];
  const names = ["target", "field", "structure", "x", "y", "z", "block", "dir", "base", "item", "n", "to", "row", "drone", "from", "threshold", "standing", "cancel", "id", "piece", "wreck", "confirm", "lines", "text"];
  const flat = nasty.filter((v) => v === null || typeof v !== "object");
  const before = snap(), bad = [];
  let ran = 0;
  for (let i = 0; i < Math.min(N, 20000); i++) {
    const args = {};
    for (let k = 0; k < 4; k++) args[pick(names)] = pick(flat);
    const clean = checkToolArgs(args);
    if (!clean) continue;
    ran++;
    try { const r = runTool(s, agent, pick(tools), clean, {}); if (typeof r?.text !== "string") bad.push("no text"); } catch (e) { if (bad.length < 3) bad.push(`${e.message} <- ${show(args)}`); }
  }
  check(`${ran} random tool calls: none throws`, bad.length === 0 && ran > 1000, bad[0]);
  check("and none touches the other player's ship or closed base", snap() === before);
  check("the state is still finite after them", nonFinite(s).length === 0, nonFinite(s)[0]);
}

console.log(failures ? `inbound-path: ${failures} FAILED` : "inbound-path: all passed");
process.exit(failures ? 1 : 0);
