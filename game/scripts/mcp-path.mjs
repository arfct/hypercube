// Plan 53's exit test: an agent plays over MCP. Two modes.
//   node scripts/mcp-path.mjs
//     In process (in npm test): the tools in sim/agent.ts on a fresh world. The agent ship looks, is
//     refused with the validator's own string, flies to a planet, lands, mines a field and sees its
//     cargo rise, builds on its ship from its cargo, and reads the log. It starts a rover on the home
//     planet (plan 22) and is refitted to fly for the rest.
//   node scripts/mcp-path.mjs --url http://localhost:8816 --codes http://127.0.0.1:8916 [--world <id>, default a fresh one]
//     Against a local Worker (wrangler dev with DEV_LOG_OTP, and a code server reading its log): the
//     agent's OAuth sign-in as an MCP client does it (401 challenge, metadata, registration, authorize
//     through the sign-in redirect and the consent page, PKCE token exchange), then initialize,
//     tools/list, look, fly_to, land, mine over HTTP until the cargo rises, the console tool, a
//     play-only grant without it, refresh rotation, disconnecting in Settings and revocation (401 after).
import { roleOf, createWorld, spawnShip, step, DT, canDescend, homePlanet, depotId, cargoOf, blockOf, SHIP_CELLS, STRUCTURE_LAYERS, sizeReason } from "../client/sim/index.js";
import { flyer } from "./flyer.mjs";
import { runTool, foldAgentShip, AGENT_TOOLS } from "../client/sim/agent.js";
import { drivePlan, layoutOf, faceOf, CELL_UNITS, landingSite, cargoRoom, nearStructure, baseDistance } from "../client/sim/index.js";
import { CONSOLE_TOOL, runConsoleTool } from "../client/sim/console.js";
import { canTrade } from "../client/sim/trade.js";
import { npcSectors } from "../client/sim/npc.js";
import { galaxyOf } from "../client/sim/galaxy.js";
// A welded Folding Core (plan 36's last rung) in the ship's first free cell and Quintessence for its jumps, as a crew that built one has.
const giveDrive = (sh) => { for (let z = 0; z < 3; z++) for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if (!sh.pieces.some((q) => q.x === x && q.y === y && q.z === z)) { sh.pieces.push({ id: `wd-${sh.id}`, x, y, z, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: sh.name, block: "warpDrive" }); sh.items.Quintessence = (sh.items.Quintessence || 0) + 4; return; } };

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
let failed = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? `: ${extra}` : ""}`); if (!ok) failed++; };

const url = arg("url");
if (!url) inProcess(); else await live(url, arg("codes") ?? "http://127.0.0.1:8916", arg("world") ?? `mcp-${Date.now().toString(36)}`);
if (failed) { console.log(`${failed} failed`); process.exit(1); }

function inProcess() {
  const state = createWorld("mcp-path", Date.now());
  const ship = spawnShip(state, "ACE");
  const call = (tool, args = {}) => runTool(state, ship, tool, args);
  const runUntil = (done, limit) => { const t0 = state.t; while (!done() && state.t - t0 < limit) step(state, DT); return state.t - t0; };

  check("the agent acts on the player's own ship: no tool spawns another", ship.name === "ACE" && AGENT_TOOLS.every((t) => !/-AI\b|beside their own/.test(t.description)));
  check("goto is a tool, and fly_to stays", AGENT_TOOLS.some((t) => t.name === "goto") && AGENT_TOOLS.some((t) => t.name === "fly_to"));
  check("every tool has a name, a description and an object schema", AGENT_TOOLS.every((t) => t.name && t.description && t.inputSchema.type === "object"));
  // The ground start (plan 22): the agent ship is a rover on the home planet; it drives and cannot fly.
  let l = call("look").data;
  const homeP = homePlanet(state);
  check("look: a rover on the home planet's surface with nothing to unload and a goal", l.ship.where.startsWith(`ON THE SURFACE OF ${homeP.name}`) && l.ship.unloadable === 0 && /Mine a field|Thruster/.test(l.goal), `${l.ship.where}; ${l.goal}`);
  check("look: land is greyed with the validator's reason", l.actions.land === canDescend(state, ship), l.actions.land);
  const refused = call("land");
  check("a refused land returns the same string as the validator", !refused.ok && refused.text === canDescend(state, ship), refused.text);
  check("launch is refused: no Thruster", call("launch").text === "NO ANTIGRAVITY FIELD");
  check("fly_to an unknown place is refused", !call("fly_to", { target: "nowhere" }).ok);
  const away = l.bodies.find((p) => !p.moonOf && p.id !== homeP.id);
  check("fly_to another planet is refused: no Thruster", call("fly_to", { target: away.name }).text === "NO ANTIGRAVITY FIELD");
  gotoChecks(state, ship, call, runUntil, away);
  gotoFlightChecks();
  const m = call("map").data;
  check("map: bodies, lanes and the home landing site", m.bodies.length > 0 && m.lanes.length > 0 && m.home?.planet === homeP.id, `${m.bodies.length} bodies, ${m.lanes.length} lanes`);

  // Jobs (plan 34): the home depot posts three on its first tick; one is delivered from the cargo on its pad.
  step(state, DT); step(state, 1);
  const jl = call("jobs").data;
  check("jobs lists the depot's open jobs with each one's reason", jl.open.length > 0 && jl.open.every((j) => typeof j.bring === "string" && (j.why === null || typeof j.why === "string")), JSON.stringify(jl.open[0]));
  const job = state.jobs.open[0], jn = job.n;
  check("a job is refused away from the depot", /^DOCK AT /.test(call("jobs", { id: job.id }).text), call("jobs", { id: job.id }).text);
  const depot = state.structures.find((q) => q.id === depotId(state)), dpad = depot.pieces.find((q) => q.block === "pad");
  const saved = { surface: ship.surface, x: ship.x, y: ship.y, items: ship.items };
  Object.assign(ship, { surface: null, holding: depot.planet, pad: { structure: depot.id, piece: dpad.id }, items: { [job.item]: jn } });
  const jd = call("jobs", { id: job.id });
  check("a job delivered at the depot pays", jd.ok && !state.jobs.open.includes(job) && state.jobs.done === 1, `${jd.text}: ${JSON.stringify(job.pays)}`);
  check("an unknown job is refused", call("jobs", { id: "nope" }).text === "NO SUCH JOB");
  Object.assign(ship, { pad: null, holding: null, ...saved });

  // Build on the ship from its cargo: one Light armor in a free cell.
  const taken = new Set(ship.pieces.map((q) => `${q.x},${q.y},${q.z}`));
  let cell = null;
  for (let z = STRUCTURE_LAYERS - 1; z >= 1 && !cell; z--) for (let x = 0; x < SHIP_CELLS && !cell; x++) for (let y = 0; y < SHIP_CELLS && !cell; y++) if (!taken.has(`${x},${y},${z}`) && !sizeReason(ship.pieces, { x, y, z }, "armor")) cell = { x, y, z };
  ship.items = {};
  const before = ship.pieces.length, short = call("build", { structure: "ship", ...cell, block: "armor" });
  check("build: a weld the cargo cannot pay is refused and the frame taken back", !short.ok && short.text.startsWith("NEED 1 STONE") && ship.pieces.length === before, short.text);
  ship.items.Stone = 2;
  const b = call("build", { structure: "ship", ...cell, block: "armor" });
  check("build: a Light armor placed and welded on the ship from its cargo", b.ok && ship.pieces.length === before + 1 && ship.pieces.at(-1).welded && ship.items.Stone === 1, b.text);
  check("build: an unknown block is refused", call("build", { structure: "ship", ...cell, block: "warp drive" }).text === "NO SUCH BLOCK");
  const again = call("build", { structure: "ship", ...cell, block: "armor" });
  check("build: a taken cell is refused with the validator's string", !again.ok && again.text === "CELL TAKEN", again.text);

  // A crew that welded a Thruster and carries Carbon flies (scripts/flyer.mjs refits it, off the rim).
  flyer(state, ship);
  const target = l.bodies.find((p) => !p.moonOf);
  const f = call("fly_to", { target: target.name });
  check(`fly_to ${target.name} gives the order`, f.ok && ship.order?.kind === "go", f.text);
  const flight = runUntil(() => ship.holding === target.id && !ship.order, 600);
  check(`the ship arrives in ${target.name}'s space`, ship.holding === target.id, `${flight.toFixed(1)} s`);
  l = call("look").data;
  check("look: holding, land open", l.ship.where.startsWith("HOLDING") && l.actions.land === null, l.goal);
  const d = call("land");
  check("land descends to the surface", d.ok && ship.surface === target.id, d.text);
  l = call("look").data;
  check("look: fields in range with ore", l.fields?.length > 0, JSON.stringify(l.fields?.[0]));
  const base0 = cargoOf(ship), mi = call("mine");
  check("mine gives a scoop order on a field", mi.ok && ship.order?.kind === "scoop" && Number.isInteger(ship.order.field), mi.text);
  const mining = runUntil(() => cargoOf(ship) >= base0 + 3, 600);
  check("the cargo rises", cargoOf(ship) >= base0 + 3, `${base0} -> ${cargoOf(ship)} after ${mining.toFixed(1)} s, ${JSON.stringify(ship.items)}`);
  l = call("look").data;
  check("look reports the cargo", l.ship.carried === cargoOf(ship), JSON.stringify(l.ship.cargo));
  // Inventory (plan 32): no base in reach on the bare surface; found one and move cargo into its pool.
  check("transfer with no base in reach is refused", call("transfer", { item: "Resin", to: "base" }).text === "NO BASE IN REACH");
  const fb = call("found_base");
  const base = state.structures.at(-1);
  check("found_base founds a base the agent's crew owns", fb.ok && base.access?.crew === ship.crew?.crewId && roleOf(base, ship) === "owner", fb.text);
  const ore = Object.keys(ship.items).find((k) => k !== "Carbon" && k !== "Propellant"), had = ship.items[ore];
  const tr = call("transfer", { item: ore.toLowerCase(), n: 1, to: "base" });
  check("transfer moves one into the base's pool", tr.ok && base.items[ore] === 1 && ship.items[ore] === had - 1, tr.text);
  const ua = call("transfer", { item: "all", to: "base" });
  check("transfer all unloads all but the fuel reserve", ua.ok && !ship.items[ore], `${ua.text} ${JSON.stringify(ship.items)}`);
  l = call("look").data;
  check("look lists the base in reach with its pool and the role", l.bases.some((b) => b.id === base.id && b.role === "owner" && b.pool[ore] === had), JSON.stringify(l.bases[0]));
  check("look carries the crew's goals track", l.track && l.track.of > 0 && typeof l.track.done === "number", JSON.stringify(l.track));

  // Hazards and wrecks (plan 40): a damaged piece listed and repaired, pings, abandon and salvage.
  const hurt = ship.pieces.find((q) => q.welded && q.block !== "cockpit");
  hurt.damage = 1;
  l = call("look").data;
  check("look lists a damaged piece and repair is open", l.damaged.some((x) => x.structure === "ship" && x.piece === hurt.id) && l.actions.repair === null, JSON.stringify(l.damaged));
  check("each body carries its hazard, or null", l.bodies.every((p) => p.hazard === null || /TAKES DAMAGE WITHOUT A/.test(p.hazard)), l.bodies.map((p) => p.hazard).filter(Boolean)[0] ?? "none hazardous");
  for (const [k, v] of Object.entries(blockOf(hurt.block).cost)) ship.items[k] = (ship.items[k] || 0) + v;
  const rp = call("repair", { structure: "ship" });
  check("repair mends it, paid from the cargo", rp.ok && !hurt.damage, rp.text);
  check("with nothing damaged repair is refused", call("repair").text === "NOTHING TO REPAIR");
  let pinged = null;
  const pg = runTool(state, ship, "ping", { target: target.name }, { ping: (kind, id) => { pinged = [kind, id]; return null; } });
  check("ping marks a planet by name through the relay", pg.ok && pinged[0] === "planet" && pinged[1] === target.id, pg.text);
  runTool(state, ship, "ping", {}, { ping: (kind, id) => { pinged = [kind, id]; return null; } });
  check("ping with no target marks the agent's own ship", pinged[0] === "ship" && pinged[1] === ship.id);
  check("ping returns the relay's refusal", runTool(state, ship, "ping", {}, { ping: () => "ONE PING A SECOND" }).text === "ONE PING A SECOND");
  check("abandon without confirm is refused", call("abandon").text === "ABANDON NEEDS confirm: true");
  check("salvage with no wreck in reach is refused", call("salvage").text === "NO WRECK IN REACH");
  const other = spawnShip(state, "BEE");
  Object.assign(other, { landed: null, pad: null, holding: null, surface: ship.surface, face: ship.face, sectorIndex: ship.sectorIndex, x: ship.x, y: ship.y });
  other.items = { Glass: 2 };
  const ab = runTool(state, other, "abandon", { confirm: true });
  const wreck = state.wrecks?.at(-1);
  check("abandon leaves a wreck there and sets a loaner down at the home landing site", ab.ok && wreck?.owner === other.name && other.loaner && other.surface === homeP.id, ab.text);
  l = call("look").data;
  check("look lists the wreck in reach", l.wrecks.some((x) => x.id === wreck.id && x.inReach && x.owner === other.name), JSON.stringify(l.wrecks));
  check("recover of another's wreck is refused", call("recover").text === `THAT WRECK IS ${other.name}'S`);
  check("salvage of another's wreck waits a day", /^BEE'S FOR \d+ H MORE$/.test(call("salvage").text), call("salvage").text);
  wreck.at -= 25 * 3600;
  const had2 = cargoOf(ship), sv = call("salvage");
  check("after a day it salvages: the wreck's cargo comes aboard", sv.ok && cargoOf(ship) > had2, `${sv.text} ${had2} -> ${cargoOf(ship)}`);

  // Drones (plan 17): build one at the new base from its pool and give it an order to another base.
  const dest = { id: "kb", name: "KEEP", planet: state.sectors[state.galaxy.home].planets[0].id, plane: "space", x: 0, y: 0, by: "ACE", pieces: [{ id: "kb-c", x: 6, y: 6, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "ACE", block: "computer" }], items: {}, foundedAt: 0, lastPad: {}, access: { owner: { id: ship.id, name: ship.name }, members: {}, open: false } };
  state.structures.push(dest);
  check("build_drone short of goods is refused with the validator's string", /^NEED /.test(call("build_drone").text), call("build_drone").text);
  Object.assign(base.items, { "Aluminum ingot": 3, Ceramic: 1, Glass: 1 });
  const bd = call("build_drone");
  const drone = state.drones.at(-1);
  check("build_drone builds a drone at the base", bd.ok && drone?.base === base.id, bd.text);
  const dl = call("drones").data.bases.find((b) => b.base === base.id);
  check("drones lists it with the places an order can name", dl.drones[0].id === drone.id && dl.to.some((p) => p.id === "kb"), JSON.stringify(dl.to));
  const so = call("set_order", { drone: drone.name, from: base.name, to: "KEEP", item: ore, threshold: 3 });
  check("set_order gives it a one-trip order by names", so.ok && drone.order?.from === base.id && drone.order.to === "kb" && drone.order.item === ore, so.text);
  check("a standing order on a Mk.1 Core is refused", call("set_order", { drone: drone.id, from: base.id, to: "kb", threshold: 3, standing: true }).text === "NEEDS A CORE MK.2");

  // Chat goes through the world's relay, with its refusals.
  let said = null;
  const sayOk = runTool(state, ship, "say", { text: "mining here" }, { say: (x) => { said = x; return null; } });
  check("say hands the line to the world's chat", sayOk.ok && said === "mining here");
  check("say returns the relay's refusal", runTool(state, ship, "say", { text: "x" }, { say: () => "SLOW DOWN: FIVE LINES IN TEN SECONDS" }).text.startsWith("SLOW DOWN"));

  // The roles are the player's own: the agent acts as the ship, so the base it founded is the player's.
  check("the base the agent founded is the player's, owner role", roleOf(base, ship) === "owner" && base.by === "ACE");
  foldChecks();

  // Trade (plan 33): warp to the NPC base a lane from home, land on its pad, read the rows, take one or be refused.
  const g = galaxyOf(state.seed, state.galaxy.count), npc = [...npcSectors(g)];
  const lane = call("map").data.lanes.find((x) => npc.includes(x.index));
  check("a lane from home leads to a sector with an NPC base", !!lane, lane?.name);
  call("launch");
  const nod = call("fly_to", { target: lane.name });
  check("fly_to another sector without a Folding Core is refused", !nod.ok && /NO FOLDING CORE/.test(nod.text), nod.text);
  giveDrive(ship);
  const w = call("fly_to", { target: lane.name });
  check("fly_to a sector by name orders the warp", w.ok && ship.order?.kind === "warp", w.text);
  runUntil(() => ship.sectorIndex === lane.index && !ship.warp && !ship.order, 1200);
  check(`the warp ends in ${lane.name}`, ship.sectorIndex === lane.index && !ship.warp, call("look").data.ship.where);
  const nb = call("map").data.bases.find((b) => b.trades);
  check("map marks the NPC base as trading", !!nb, nb?.name);
  check("trade before docking is refused", call("trade").text.startsWith("DOCK AT A TRADING BASE"));
  const go = call("fly_to", { target: nb.name });
  runUntil(() => !ship.order, 1200);
  const ln = call("land", { target: nb.id });
  check(`land on ${nb.name}'s pad`, ln.ok && ship.pad?.structure === nb.id, ln.text + " / " + go.text);
  ship.items.Ceramic = 5; // the goods a Depot's first row takes, carried in for the test
  const rows = call("trade").data;
  check("trade lists the rows with each one's reason", rows.rows.length > 0 && rows.rows.every((r, i) => r.why === canTrade(state, ship, i)), `${rows.base}: ${rows.rows.map((r) => `${r.takes} ${r.take} -> ${r.gives} ${r.give} (${r.why ?? "ok"})`).join("; ")}`);
  const open = rows.rows.find((r) => r.why === null), shut = rows.rows.find((r) => r.why !== null);
  check("with the goods aboard a row is open", !!open);
  if (open) { const tk = call("trade", { row: open.row }); check("a row taken once: the goods change hands", tk.ok && (ship.items[open.give] || 0) >= open.gives, `${tk.text} ${JSON.stringify(ship.items)}`); }
  if (shut) check("a row that cannot be taken is refused with canTrade's string", call("trade", { row: shut.row }).text === shut.why, shut.why);

  const log = call("away_log", { lines: 5 });
  check("away_log returns the newest lines", log.ok && log.data.lines.length > 0 && log.data.lines.length <= 5, log.data.lines.at(-1));

  // The console tool (the console scope): a line run as the agent ship, cheats logged for the world.
  check("the console tool takes one required line", CONSOLE_TOOL.name === "console" && CONSOLE_TOOL.inputSchema.required?.includes("line") && /tp <body/.test(CONSOLE_TOOL.description));
  const ch = runConsoleTool(state, ship, { line: "help" });
  check("console help lists the commands", ch.ok && /give/.test(ch.text) && /look/.test(ch.text), ch.text.split("\n")[0]);
  const tk = runConsoleTool(state, ship, { line: "take all" }, { cheats: true });
  check("console take all empties the cargo", tk.ok && cargoOf(ship) === 0, tk.text);
  const stone = ship.items.Stone || 0, logged = state.log.length;
  const gv = runConsoleTool(state, ship, { line: "give stone 3" }, { cheats: true });
  check("console give adds to the ship's cargo and logs the cheat", gv.ok && gv.broadcast && (ship.items.Stone || 0) === stone + 3 && state.log.slice(logged).some((l) => l === "ACE USED CHEAT: GIVE STONE 3") && gv.cheat === "ACE USED CHEAT: GIVE STONE 3", `${gv.text} / ${state.log.at(-1)}`);
  const off = runConsoleTool(state, ship, { line: "give stone 3" }, { cheats: false });
  check("with CONSOLE_CHEATS off a cheat is refused", !off.ok && off.text === "CHEATS ARE OFF IN THIS WORLD", off.text);
  const st = runConsoleTool(state, ship, { line: "status" }, { cheats: false });
  check("status still answers with cheats off", st.ok && /CHEATS OFF/.test(st.text), st.text.split("\n").at(-1));
  check("an empty line is refused with its usage", !runConsoleTool(state, ship, { line: " " }).ok);
  const lk = runConsoleTool(state, ship, { line: "look" });
  check("a tool runs through the console too", lk.ok && /"ship"/.test(lk.text), lk.text.split("\n")[1]);
}

// goto (plan 53): a drive on this face to a base without an antigravity field, and the refusals, each with its reason.
function gotoChecks(state, ship, call, runUntil, away) {
  const body = state.sectors[state.galaxy.home].planets.find((p) => p.id === ship.surface), face = faceOf(ship, body), side = layoutOf(state, body, face).side;
  const at = () => [Math.floor(ship.x / CELL_UNITS), Math.floor(ship.y / CELL_UNITS)];
  check("look: goto is open for a rover on a surface", call("look").data.actions.goto === null, call("look").data.actions.goto);
  // A base a short drive away on this face, on a cell the ship can reach.
  let spot = null;
  for (let r = 10; r <= 30 && !spot; r += 4) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]]) { const c = [at()[0] + dx, at()[1] + dy]; if (typeof drivePlan(state, ship, c) !== "string") { spot = c; break; } }
  check("a reachable cell on this face", !!spot);
  const owner = { owner: { id: "s-bee", name: "BEE" }, members: {}, open: true };
  const fb = { id: "goto-base", name: "OUTPOST", planet: body.id, face, plane: "surface", x: spot[0], y: spot[1], by: "BEE", pieces: [{ id: "gb-c", x: 0, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "BEE", block: "computer" }], items: {}, foundedAt: 0, lastPad: {}, access: owner };
  state.structures.push(fb);
  const fl = call("fly_to", { target: "OUTPOST" });
  check("fly_to a base on this surface drives to it, not ALREADY AT the planet", fl.ok && ship.order?.kind === "go" && ship.order.target === fb.id, fl.text);
  ship.order = null;
  const g = call("goto", { target: "outpost" });
  check("goto a base on this surface without an antigravity field: one drive leg and an ETA", g.ok && g.data.route.length === 1 && g.data.route[0].leg === "drive" && g.data.eta_s > 0 && ship.order?.kind === "go", g.text);
  check("look follows the goto as the ship's order", call("look").data.ship.order?.kind === "go");
  const took = runUntil(() => !ship.order, 600);
  check("it arrives beside the base, inside its area", !ship.order && nearStructure(state, ship, fb) && ship.surface === body.id, `${baseDistance(ship, fb).toFixed(1)} cells from its centre after ${took.toFixed(1)} s (ETA ${g.data.eta_s} s)`);
  const again = call("goto", { target: "OUTPOST" });
  check("goto it again: ALREADY AT", again.text === "ALREADY AT OUTPOST", again.text);
  state.structures = state.structures.filter((x) => x !== fb);
  // A cell walled off by a ring of structure pieces: NO PATH, naming the structure.
  // The pen goes round a cell the ship could reach in the open.
  let tgt = null;
  for (let r = 8; r <= 30 && !tgt; r += 2) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const c = [at()[0] + dx, at()[1] + dy]; if (typeof drivePlan(state, ship, c) !== "string") { tgt = c; break; } }
  const pieces = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) pieces.push({ id: `w${dx}${dy}`, x: dx + 2, y: dy + 2, z: 0, kind: "cube", dir: "", profile: "straight", color: "#999", welded: true, by: "BEE", block: "armor" });
  const ring = { id: "ring", name: "PEN", planet: body.id, face, plane: "surface", x: tgt[0] - 2, y: tgt[1] - 2, by: "BEE", pieces, items: {}, foundedAt: 0, lastPad: {}, access: owner };
  state.structures.push(ring);
  const np = call("goto", { x: tgt[0], y: tgt[1] });
  check("goto a walled-off cell is refused: NO PATH and the blocker", !np.ok && /^NO PATH: STRUCTURES CUT IT OFF \(.*PEN/.test(np.text) && ship.order === null, np.text);
  check("goto off the surface is refused", call("goto", { x: side + 5, y: 1 }).text === "OFF THE SURFACE");
  state.structures = state.structures.filter((x) => x !== ring);
  // Another planet without an antigravity field; a sector with no lane; a sector a lane away without a Folding Core.
  const ap = call("goto", { target: away.name });
  check("goto another planet without an antigravity field is refused", ap.text === "NO ANTIGRAVITY FIELD", ap.text);
  const m = call("map").data, lanes = new Set(m.lanes.map((x) => x.index));
  let far = -1;
  for (let i = 0; i < state.galaxy.count && far < 0; i++) if (i !== ship.sectorIndex && !lanes.has(i)) far = i;
  if (far >= 0) { const r = call("goto", { target: String(far) }); check("goto a sector with no lane from here is refused: NO LANE TO <SECTOR>", !r.ok && /^NO LANE TO /.test(r.text), r.text); }
  else check("a sector with no lane from home exists to test", false, `${state.galaxy.count} sectors`);
  const nw = call("goto", { target: m.lanes[0].name });
  check("goto a sector a lane away without a Folding Core is refused: NO FOLDING CORE", !nw.ok && nw.text === "NO FOLDING CORE", nw.text);
  check("goto nowhere is refused", /^NO SUCH PLACE/.test(call("goto", { target: "nowhere" }).text));
  check("goto with nothing is refused", call("goto").text === "GOTO NEEDS A target, A field OR x AND y");
  ship.order = null;
}

// The migration (plan 53, amended): an agent ship of before folds into its player's ship and is gone.
function foldChecks() {
  const st = createWorld("mcp-fold", 7);
  const player = spawnShip(st, "ALCOR"), agent = spawnShip(st, "ALCOR-AI");
  const site = landingSite(st);
  const base = { id: "fb", name: "HOLD", planet: site.planet.id, plane: "surface", x: site.x + 8, y: site.y, by: "ALCOR-AI", pieces: [{ id: "fb-c", x: 0, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "ALCOR-AI", block: "computer" }], items: {}, foundedAt: 1, lastPad: {}, access: { owner: { id: agent.id, name: agent.name }, crew: player.crew?.crewId, members: { [agent.id]: { name: agent.name, role: "crew" } }, open: false } };
  st.structures.push(base);
  agent.items = { Stone: 3, Carbon: 4, "Iron ore": 2 };
  agent.pieces.push({ id: "ag-a", x: 0, y: 0, z: 2, kind: "cube", dir: "", profile: "straight", color: "#999", welded: true, by: agent.name, block: "armor" });
  player.items = {};
  const sum = (o) => Object.values(o).reduce((a, n) => a + n, 0);
  const total = 3 + 4 + 2 + sum(blockOf("armor").cost), room = cargoRoom(player);
  const line = foldAgentShip(st, agent, player);
  check("fold: the agent ship is gone from the world", !st.ships.some((s) => s.id === agent.id || /-AI$/.test(s.name)), line);
  check("fold: nothing lost: its cargo and its fitted blocks' cost are on the player's ship or base", sum(player.items) + sum(base.items) === total, `${JSON.stringify(player.items)} + ${JSON.stringify(base.items)} of ${total}, room ${room}`);
  check("fold: its base is the player's, its role gone", base.by === "ALCOR" && base.pieces[0].by === "ALCOR" && !base.access.members[agent.id]);
  check("fold: it leaves its crew", !st.crews.some((c) => c.members.includes(agent.id)));
  const l = runTool(st, player, "look").data;
  check("after the fold look returns the player's ship", l.ship.name === "ALCOR");
  const lone = spawnShip(st, "SOLO-AI");
  foldAgentShip(st, lone, null);
  check("fold with no player ship keeps the agent ship for the player to take", st.ships.includes(lone));
}

// goto another body with an antigravity field and Carbon: one order that launches, flies and lands.
function gotoFlightChecks() {
  const st = createWorld("mcp-goto", 11), sh = spawnShip(st, "ACE");
  const call = (tool, args = {}) => runTool(st, sh, tool, args);
  flyer(st, sh);
  const homeP = homePlanet(st);
  const to = call("look").data.bodies.find((p) => !p.moonOf && p.id !== homeP.id && !p.hazard) ?? call("look").data.bodies.find((p) => !p.moonOf && p.id !== homeP.id);
  const g = call("goto", { target: to.name, risk: true });
  check(`goto ${to.name} with an antigravity field: the route's legs end in a landing`, g.ok && g.data.route.at(-1).leg === "land" && g.data.route.some((l) => l.leg === "fly"), g.text);
  const t0 = st.t;
  while (sh.surface !== to.id && st.t - t0 < 900) step(st, DT);
  check(`it lands on ${to.name} in one order`, sh.surface === to.id && !sh.order, `${(st.t - t0).toFixed(1)} s, ETA ${g.data?.eta_s} s; ${st.log.at(-1)}`);
  const back = call("goto", { target: "home" });
  check("goto home plans the flight back and the landing", back.ok && back.data.route.at(-1).leg === "land", back.text);
}

async function live(origin, codes, world) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let cookie = "";
  const http = async (method, path, body, headers = {}) => {
    const res = await fetch(origin + path, { method, redirect: "manual", headers: { origin, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch {}
    return { status: res.status, data, text, headers: res.headers };
  };
  const form = async (path, fields, headers = {}) => {
    const res = await fetch(origin + path, { method: "POST", redirect: "manual", headers: { origin, "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}), ...headers }, body: new URLSearchParams(fields).toString() });
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch {}
    return { status: res.status, data, headers: res.headers };
  };
  let id = 0;
  const rpc = async (method, params, token) => {
    const res = await fetch(`${origin}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}), "mcp-protocol-version": "2025-06-18" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) });
    let data = null; try { data = await res.json(); } catch {}
    return { status: res.status, data, headers: res.headers };
  };
  const b64url = (buf) => Buffer.from(buf).toString("base64url");
  const pkce = async () => { const verifier = b64url(crypto.getRandomValues(new Uint8Array(32))); return { verifier, challenge: b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))) }; };

  // 1. What an MCP client sees first: a 401 whose challenge points at the protected-resource metadata.
  const bare = await rpc("tools/list", {});
  const challenge = bare.headers.get("www-authenticate") ?? "";
  check("no token is refused with 401 and a resource_metadata challenge", bare.status === 401 && challenge.includes(`resource_metadata="${origin}/.well-known/oauth-protected-resource"`), challenge);
  check("a GET is refused with 405", (await fetch(`${origin}/mcp`)).status === 405);
  const prm = await http("GET", "/.well-known/oauth-protected-resource/mcp");
  check("protected-resource metadata names the resource and this server", prm.data?.resource === `${origin}/mcp` && prm.data?.authorization_servers?.[0] === origin, JSON.stringify(prm.data));
  const asm = (await http("GET", "/.well-known/oauth-authorization-server")).data;
  check("authorization-server metadata: S256, public clients, registration, both scopes", asm?.code_challenge_methods_supported?.includes("S256") && asm.token_endpoint_auth_methods_supported?.includes("none") && asm.registration_endpoint && asm.scopes_supported?.includes("console"), JSON.stringify(asm?.scopes_supported));

  // 2. Registration (RFC 7591), as Claude Code does it, with a loopback redirect.
  const redirect = "http://127.0.0.1:33418/callback";
  const reg = await http("POST", "/oauth/register", { client_name: "mcp-path", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], token_endpoint_auth_method: "none" });
  check("dynamic registration returns a public client", reg.status === 201 && reg.data?.client_id?.startsWith("dyn_") && reg.data.token_endpoint_auth_method === "none", reg.data?.client_id);
  const clientId = reg.data.client_id;
  check("an https-less non-loopback redirect is refused", (await http("POST", "/oauth/register", { redirect_uris: ["http://evil.example/cb"] })).status === 400);

  const authorize = async (scope) => {
    const { verifier, challenge } = await pkce();
    const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state: "st-1", resource: `${origin}/mcp`, ...(scope ? { scope } : {}) });
    return { verifier, path: `/oauth/authorize?${q}` };
  };
  const consent = async (path) => {
    const page = await http("GET", path);
    const csrf = /name="csrf" value="([^"]+)"/.exec(page.text ?? "")?.[1]?.replace(/&amp;/g, "&");
    return { page, csrf };
  };

  // A Client ID Metadata Document client (Claude Code's own id): the server fetches the document and accepts its loopback redirect.
  const cimd = "https://claude.ai/oauth/claude-code-client-metadata";
  const cq = new URLSearchParams({ response_type: "code", client_id: cimd, redirect_uri: "http://127.0.0.1:41234/callback", code_challenge: "x".repeat(43), code_challenge_method: "S256", resource: `${origin}/mcp` });
  const cr = await http("GET", `/oauth/authorize?${cq}`);
  check("a Client ID Metadata Document client is fetched and sent on to sign-in", cr.status === 302 && (cr.headers.get("location") ?? "").startsWith("/w/home?next="), `${cr.status} ${cr.headers.get("location") ?? cr.text?.slice(0, 160)}`);

  // 3. Authorize while signed out: sent to the game's gate with next=, then signed in by code.
  const a1 = await authorize();
  const out = await http("GET", a1.path);
  check("authorize signed out redirects to the sign-in gate with next", out.status === 302 && out.headers.get("location") === `/w/home?next=${encodeURIComponent(a1.path)}`, out.headers.get("location"));
  const email = "mcp-path@example.com";
  await http("POST", "/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
  await sleep(1500);
  // The newest code for this address: the live tier's code server narrows by ?email=, and one that does not reads the newest of any.
  const codeUrl = new URL(codes); codeUrl.searchParams.set("email", email);
  const code = (await (await fetch(codeUrl)).text()).trim();
  const s = await http("POST", "/api/auth/sign-in/email-otp", { email, otp: code });
  check("signed in by code", s.status === 200 && cookie.includes("better-auth"), `code ${code}`);
  await http("PUT", "/api/me/handle", { handle: "MCPPATH" });

  // 4. Consent, then the code for tokens with the PKCE verifier.
  const c1 = await consent(a1.path);
  check("the consent page names the agent, its ship and both scopes", c1.page.status === 200 && /Connect mcp-path/.test(c1.page.text) && /MCPPATH/.test(c1.page.text) && !/MCPPATH-AI/.test(c1.page.text) && /<code>console<\/code>/.test(c1.page.text) && !!c1.csrf);
  const allowed = await form("/oauth/authorize", { csrf: c1.csrf, decision: "allow" });
  const back = new URL(allowed.headers.get("location") ?? "http://x/");
  check("Allow redirects to the agent with a code and its state", allowed.status === 302 && back.origin + back.pathname === redirect && back.searchParams.get("state") === "st-1" && !!back.searchParams.get("code"), back.toString().slice(0, 60));
  const wrongPkce = await form("/oauth/token", { grant_type: "authorization_code", code: back.searchParams.get("code"), code_verifier: "x".repeat(43), client_id: clientId, redirect_uri: redirect });
  check("a wrong code_verifier is refused", wrongPkce.status === 400 && wrongPkce.data?.error === "invalid_grant", wrongPkce.data?.error_description);
  const c1b = await consent(a1.path);
  const back2 = new URL((await form("/oauth/authorize", { csrf: c1b.csrf, decision: "allow" })).headers.get("location"));
  const tok = await form("/oauth/token", { grant_type: "authorization_code", code: back2.searchParams.get("code"), code_verifier: a1.verifier, client_id: clientId, redirect_uri: redirect, resource: `${origin}/mcp` });
  check("the code is exchanged for tokens scoped play console", tok.status === 200 && tok.data?.access_token?.startsWith("exo_at_") && tok.data.refresh_token?.startsWith("exo_rt_") && tok.data.scope === "play console", tok.data?.scope);
  const replay = await form("/oauth/token", { grant_type: "authorization_code", code: back2.searchParams.get("code"), code_verifier: a1.verifier, client_id: clientId });
  check("a used code is refused", replay.status === 400 && replay.data?.error === "invalid_grant");
  let key = tok.data.access_token;

  // 5. Play over MCP with the access token.
  const tool = async (name, args = {}, k = key) => { const r = await rpc("tools/call", { name, arguments: { world, ...args } }, k); return r.data?.result ?? r.data; };
  const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "mcp-path", version: "1" } }, key);
  check("initialize", init.data?.result?.serverInfo?.name === "hypercube" && init.data.result.capabilities.tools && /console tool/.test(init.data.result.instructions), init.data?.result?.protocolVersion);
  const note = await fetch(`${origin}/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) });
  check("a notification is accepted with 202", note.status === 202);
  const tools = await rpc("tools/list", {}, key);
  const names = tools.data?.result?.tools?.map((t) => t.name) ?? [];
  check("tools/list, with the console", ["look", "map", "goto", "fly_to", "land", "mine", "haul", "build", "transfer", "trade", "drones", "set_order", "jobs", "say", "ping", "repair", "recover", "salvage", "abandon", "console"].every((n) => names.includes(n)), names.join(", "));

  let l = (await tool("look")).structuredContent;
  check("look: the player's own ship, MCPPATH", l?.ship?.name === "MCPPATH", l?.ship?.where);
  // A new agent ship is a rover on the home planet (plan 22): it mines where it stands. One left in
  // space by an earlier run flies to the nearest planet and lands.
  const target = l.bodies.find((p) => !p.moonOf);
  const grounded = l.ship.where.startsWith("ON THE SURFACE");
  if (!grounded && !l.ship.where.startsWith(`HOLDING IN ${target.name}`)) {
    const f = await tool("fly_to", { target: target.id });
    check(`fly_to ${target.name}`, !f.isError, f.content[0].text);
    const t0 = Date.now();
    while (Date.now() - t0 < 180_000) { await sleep(2000); l = (await tool("look")).structuredContent; if (!l.ship.order && l.ship.where.startsWith("HOLDING")) break; }
    check(`arrived in ${target.name}'s space`, l.ship.where.startsWith("HOLDING"), `${((Date.now() - t0) / 1000).toFixed(0)} s wall, ${l.ship.where}`);
  }
  if (!grounded) { const d = await tool("land"); check("land", !d.isError, d.content[0].text); }
  const before = (await tool("look")).structuredContent.ship.carried;
  const mi = await tool("mine");
  check("mine", !mi.isError, mi.content[0].text);
  const t1 = Date.now();
  // A field behind rock can take a few minutes of driving on some seeds.
  while (Date.now() - t1 < 300_000) { await sleep(2000); l = (await tool("look")).structuredContent; if (l.ship.carried > before) break; }
  check("the cargo rises", l.ship.carried > before, `${before} -> ${l.ship.carried} ${JSON.stringify(l.ship.cargo)} in ${((Date.now() - t1) / 1000).toFixed(0)} s, ${l.ship.order?.exe ?? "no order"}, ${l.ship.where}`);
  const said = await tool("say", { text: "mcp-path: mining" });
  check("say reaches the world chat", !said.isError, said.content[0].text);
  const nothing = await tool("repair", {});
  check("repair with nothing damaged is refused with the reason", nothing.isError && nothing.content[0].text === "NOTHING TO REPAIR", nothing.content[0].text);

  // 6. The console tool over MCP: a cheat as the agent ship, logged for the world.
  const had = (await tool("look")).structuredContent.ship.carried;
  const cg = await tool("console", { line: "give stone 2" });
  const after = (await tool("look")).structuredContent;
  check("console give over MCP", !cg.isError && after.ship.carried >= had + 1, `${cg.content?.[0]?.text} (${had} -> ${after.ship.carried})`);
  const lg = await tool("away_log", { lines: 10 });
  check("the cheat is in the world's log", /MCPPATH USED CHEAT: GIVE STONE 2/.test(lg.content[0].text), lg.structuredContent?.lines?.at(-1));
  const cs = await tool("console", { line: "status" });
  check("console status over MCP", !cs.isError && /CHEATS (ON|OFF)/.test(cs.content[0].text), cs.content?.[0]?.text.split("\n").at(-1));

  const burst = await Promise.all(Array.from({ length: 35 }, () => tool("map")));
  const limited = burst.filter((r) => r?.isError && r.content[0].text.startsWith("RATE LIMITED"));
  check("a burst past the rate is refused with RATE LIMITED", limited.length > 0, `${limited.length} of 35: ${limited[0]?.content[0].text}`);

  // 7. A play-only grant: no console tool, and calling it names the scope it needs.
  const a2 = await authorize("play");
  const c2 = await consent(a2.path);
  check("a play-only consent lists play alone", /<code>play<\/code>/.test(c2.page.text) && !/<code>console<\/code>/.test(c2.page.text));
  const back3 = new URL((await form("/oauth/authorize", { csrf: c2.csrf, decision: "allow" })).headers.get("location"));
  const tok2 = await form("/oauth/token", { grant_type: "authorization_code", code: back3.searchParams.get("code"), code_verifier: a2.verifier, client_id: clientId });
  const playOnly = tok2.data.access_token;
  const names2 = (await rpc("tools/list", {}, playOnly)).data?.result?.tools?.map((t) => t.name) ?? [];
  check("a play-only grant lists no console", names2.includes("look") && !names2.includes("console"), `${names2.length} tools`);
  const denied = await rpc("tools/call", { name: "console", arguments: { world, line: "status" } }, playOnly);
  check("a play-only grant calling console gets 403 insufficient_scope", denied.status === 403 && /insufficient_scope/.test(denied.headers.get("www-authenticate") ?? ""), denied.data?.error?.message);
  const declined = await form("/oauth/authorize", { csrf: (await consent(a2.path)).csrf, decision: "deny" });
  check("Cancel returns access_denied to the agent", new URL(declined.headers.get("location")).searchParams.get("error") === "access_denied");

  // 8. Refresh rotation: a new pair; the old access and refresh tokens stop working.
  const ref = await form("/oauth/token", { grant_type: "refresh_token", refresh_token: tok.data.refresh_token, client_id: clientId });
  check("refresh returns a new pair", ref.status === 200 && ref.data.access_token !== key && ref.data.refresh_token !== tok.data.refresh_token, ref.data?.scope);
  check("the old access token is refused after refresh", (await rpc("tools/list", {}, key)).status === 401);
  key = ref.data.access_token;
  check("the new access token plays", (await rpc("tools/list", {}, key)).status === 200);
  // A rotated refresh token presented again means two parties hold the grant: all of it is revoked (plan 64, rule 6).
  check("the old refresh token is refused after rotation", (await form("/oauth/token", { grant_type: "refresh_token", refresh_token: tok.data.refresh_token, client_id: clientId })).status === 400);
  check("and the replay revokes the grant: the new pair is dead too", (await rpc("tools/list", {}, key)).status === 401 && (await form("/oauth/token", { grant_type: "refresh_token", refresh_token: ref.data.refresh_token, client_id: clientId })).status === 400);
  // The agent connects again for the steps below.
  const a9 = await authorize(), c9 = await consent(a9.path);
  const back9 = new URL((await form("/oauth/authorize", { csrf: c9.csrf, decision: "allow" })).headers.get("location"));
  const tok9 = await form("/oauth/token", { grant_type: "authorization_code", code: back9.searchParams.get("code"), code_verifier: a9.verifier, client_id: clientId, redirect_uri: redirect, resource: `${origin}/mcp` });
  key = tok9.data?.access_token;
  check("the agent connects again and plays", tok9.status === 200 && (await rpc("tools/list", {}, key)).status === 200);

  // 9. Settings lists the agent; disconnecting revokes every token it holds. Then RFC 7009 on the play-only one.
  const listed = await http("GET", "/api/me/agents");
  const row = listed.data?.agents?.find((a) => a.id === clientId);
  check("Settings lists the connected agent by name with its scopes", row?.name === "mcp-path" && row.scopes.includes("play"), JSON.stringify(row));
  check("a bearer token cannot read the Settings list", (await fetch(`${origin}/api/me/agents`, { headers: { authorization: `Bearer ${key}` } })).status === 401);
  const del = await http("DELETE", `/api/me/agents/${encodeURIComponent(clientId)}`);
  check("disconnect in Settings", del.status === 200);
  check("a disconnected agent's token is refused with 401", (await rpc("tools/list", {}, key)).status === 401);
  check("so is its play-only token", (await rpc("tools/list", {}, playOnly)).status === 401);
  check("revoke answers 200 for any token (RFC 7009)", (await form("/oauth/revoke", { token: "exo_at_unknown" })).status === 200);
}
