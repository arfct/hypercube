// Agents over MCP (plan 53): the tools an agent calls, as pure functions over the world. Every
// action is one or more of the socket's own messages through act(), so an agent is refused with
// the same validator string a human's bar greys its action with. The Worker's /mcp endpoint and
// the world's Durable Object (server/mcp.ts, server/agent-world.ts) only route calls here.
import * as K from "./constants.js";
import { blockOf, BLOCKS, RAW_ORDER, isBlockId, type BlockId } from "./catalog.js";
import { neighboursOf, laneBetween, warpSeconds } from "./galaxy.js";
import { planetAt, type Planet } from "./universe.js";
import { fieldCentre, homeFace } from "./surface.js";
import { basesInReach, canUnloadAll } from "./inventory.js";
import { tradeBase, canTrade, rowTakes, standingOf, npcBaseById } from "./trade.js";
import { isNpcBase } from "./npc.js";
import { dronesOf, orderPlaces, placeName, orderLine, droneStatus } from "./drones.js";
import { crewOf } from "./crew.js";
import { learn } from "./research.js";
import { goalsFor } from "./goals.js";
import { canDeliver, paysText } from "./jobs.js";
import { roleOf } from "./access.js";
import { needsRepair, hazardReport, hazardOfPlanet, hazardNote, exposedPieces } from "./hazard.js";
import { wrecksOf, wreckById, wreckInReach, ownWrecks, canRecover, canSalvage, canAbandon } from "./wreck.js";
// Every message a tool sends crosses the same boundary as a socket's (sim/inbound.ts) on its way to act().
import { actChecked as act } from "./inbound.js";
import {
  galaxy, sectorOf, bodiesOf, planetById, structureById, nearbyStructures, structureOrigin, layoutOf, fieldsLeft, faceOf, cargoOf, cargoToUnload, shipCap, cargoRoom, sectorIndexOfStructure,
  log, canGo, canLand, canUnstuck, canLaunch, canDock, canUndock, canScoop, canHaul, canFound, canBuildExtractor, hasComputer, thrustReason, PIECE_COLORS, type WorldState, type Ship, type ShipMessage, type Structure,
  drivePlan, flightSeconds, baseDoor, atPerimeter, reachWhy, spaceOf, laneEdgePoint, sectorIndexOfPlanet, type DrivePlan,
} from "./world.js";
import { addItem } from "./economy.js";
import { REACH } from "./reach.js";
import { homePlanet, landingSite, driveReason, roverHull } from "./home.js";

// cheat: the console tool ran a cheat; the line the world is told (sim/console.ts).
export type ToolResult = { ok: boolean; text: string; data?: unknown; broadcast?: boolean; cheat?: string };
// What the world gives the tools beyond the state: what the ship may see, and the chat relay
// (server/coop.ts lives outside the sim), which returns its refusal or null.
export type ToolEnv = { sees?: (other: Ship) => boolean; say?: (text: string) => string | null; ping?: (kind: string, id: string) => string | null };
type Schema = { type: "object"; properties: Record<string, unknown>; required?: string[] };
export type ToolDef = { name: string; title: string; description: string; inputSchema: Schema; readOnly: boolean };

const WORLD = { type: "string", description: "World id, as in https://hypercube.fyi/w/<id>. Default home." };
const props = (p: Record<string, unknown> = {}): Record<string, unknown> => ({ world: WORLD, ...p });

// The tool list tools/list returns. The text is what an agent reads to decide; keep it plain.
export const AGENT_TOOLS: ToolDef[] = [
  { name: "look", title: "Look", readOnly: true, description: "Your ship's situation (the player's own ship, the one they fly in the game): where it is, its order and progress, cargo and room, the bases in reach and their pools, the bodies of this sector nearest first, ore fields in range on a surface, other ships in sight, every action with null when it can run now or the reason it cannot, the next goal and the crew's goals track. Call it first and after each action.", inputSchema: { type: "object", properties: props() } },
  { name: "map", title: "Map", readOnly: true, description: "The sector: star, planets and moons with their types, the home planet and its landing site, every base, and the fold lanes to neighbouring sectors with their travel times.", inputSchema: { type: "object", properties: props() } },
  { name: "goto", title: "Go to", readOnly: false, description: "Go to a place in one order: a base (id or name), a ship (name), a wreck (id), an ore field on this face (field: index from look), a cell on this face (x and y, cells from look's where), a planet or moon (id or name: flies there and lands), 'home' (the home planet's landing site) or a neighbouring sector (name or index: folds along the lane). Checked before it is given: it refuses with the game's reason when the place cannot be reached (NO PATH and what cuts it off on a surface; NO ANTIGRAVITY FIELD or NO CARBON for another body; NO FOLDING CORE or NO LANE for a sector; a surface hazard the ship does not answer, naming the block that would, unless risk is true). On success it returns the route as legs (undock, drive, launch, cross, fly, land, dock, warp) with seconds each and the ETA, null where unknown; the ship then runs it and look follows the order. Like a click in the game, it replaces the ship's current order and queue, including one your player gave; a click or the stick in the game replaces it in turn.", inputSchema: { type: "object", properties: props({ target: { type: "string" }, x: { type: "integer", minimum: 0 }, y: { type: "integer", minimum: 0 }, field: { type: "integer", minimum: 0 }, risk: { type: "boolean", description: "Land on a hazardous surface the ship does not answer anyway." } }) } },
  { name: "fly_to", title: "Fly to", readOnly: false, description: "Order the autopilot to a planet or moon (id or name), 'home' (back to the home planet's landing site), a base (id or name; on your surface it drives there) or a neighbouring sector (name or index, folds along the lane). Every flight needs an Antigravity field and Carbon; a new ship is a rover that only drives. The flight takes time; call look to follow it. Arrival holds in the planet's space; then land. goto does the same with the route checked first and the landing included. Replaces the ship's current order, as a click in the game does.", inputSchema: { type: "object", properties: props({ target: { type: "string" } }), required: ["target"] } },
  { name: "land", title: "Land", readOnly: false, description: "Descend to the surface of the planet you hold at, or land on a moon or an orbital base's pad in this space (target: id or name).", inputSchema: { type: "object", properties: props({ target: { type: "string" } }) } },
  { name: "set_down_home", title: "Unstuck", readOnly: false, description: "Stuck (no fuel, no thrust, no wheels): set the ship down at the home landing site at rest, driving. Not a cheat and costs nothing; refused in a warp lane. The away log notes it.", inputSchema: { type: "object", properties: props() } },
  { name: "launch", title: "Launch", readOnly: false, description: "Lift off a surface back to the planet's space.", inputSchema: { type: "object", properties: props() } },
  { name: "dock", title: "Dock", readOnly: false, description: "Set down on a free pad of an orbit base here. The cargo stays aboard: transfer item 'all' to 'base' unloads it into the pool.", inputSchema: { type: "object", properties: props() } },
  { name: "undock", title: "Undock", readOnly: false, description: "Lift off the pad you are on.", inputSchema: { type: "object", properties: props() } },
  { name: "mine", title: "Mine", readOnly: false, description: "On a surface: drive near an ore field (field index from look, default the nearest with ore) and send the builder back and forth to collect it until the cargo is full. Holding at a planet: scoop its loose ore. Land first to reach the fields.", inputSchema: { type: "object", properties: props({ field: { type: "integer", minimum: 0 } }) } },
  { name: "haul", title: "Haul", readOnly: false, description: "Take the cargo to your newest base (one you own or are crew at, with a Computer) and unload it into its pool, where the crew builds from it: a flight and a pad for an orbit base, a drive or a flight and a set-down beside a surface base.", inputSchema: { type: "object", properties: props() } },
  { name: "found_base", title: "Place a base here", readOnly: false, description: "Found a base where you are: on a surface, or in the space of the planet you hold at.", inputSchema: { type: "object", properties: props() } },
  { name: "build_extractor", title: "Build an extractor", readOnly: false, description: "Lay an Extractor on your base at this planet; it spills the planet's ore for scooping.", inputSchema: { type: "object", properties: props() } },
  {
    name: "build", title: "Build", readOnly: false,
    description: "Place one block on a base in reach (structure: its id, default the nearest) or on your own ship (structure: 'ship') and weld it, paid from the base's pool, then your cargo. x and y are cells 0 to 11 on an orbital base, 0 to 27 on a surface base where its Computer's area reaches (0 to 5 on the ship), z the layer 0 to 2. Blocks: " + BLOCKS.map((b) => `${b.id} (${b.name})`).join(", ") + ". A weld that cannot be paid takes the frame back.",
    inputSchema: { type: "object", properties: props({ structure: { type: "string" }, x: { type: "integer" }, y: { type: "integer" }, z: { type: "integer" }, block: { type: "string" }, dir: { type: "string", description: "Low side of a slope: N, E, S or W; default E." } }), required: ["x", "y", "z", "block"] },
  },
  { name: "process", title: "Process a raw", readOnly: false, description: "Turn refining of one raw on or off in one inventory. Off until turned on: a Crucible, Furnace, Refinery or Foundry takes only raws that are on where they are held (look's processing lists them). base: 'ship' for your cargo (default), else a base in reach by id or name.", inputSchema: { type: "object", properties: props({ base: { type: "string" }, item: { type: "string" }, on: { type: "boolean" } }), required: ["item", "on"] } },
  { name: "transfer", title: "Transfer", readOnly: false, description: "Move items between your cargo and the pool of a base in reach (base: id or name, default the nearest). to: 'base' or 'ship'. item: a name from look's cargo or the base's pool, or 'all' with to 'base' to unload everything but the fuel reserve. n: a count or 'all' (default all).", inputSchema: { type: "object", properties: props({ base: { type: "string" }, item: { type: "string" }, n: { type: ["integer", "string"] }, to: { type: "string", enum: ["base", "ship"] } }), required: ["item", "to"] } },
  { name: "trade", title: "Trade", readOnly: false, description: "At a Depot, Works or Archive you are docked at: with no row, list its rows (what it takes, what it gives, the standing each needs, and why a row cannot be taken now); with row, take that row once. Goods for goods; each trade raises your standing there.", inputSchema: { type: "object", properties: props({ row: { type: "integer", minimum: 0 } }) } },
  { name: "drones", title: "Drones", readOnly: true, description: "The drones of the bases in reach: each one's order and status, and the places an order can name from its base (sources and destinations).", inputSchema: { type: "object", properties: props() } },
  { name: "build_drone", title: "Build a drone", readOnly: false, description: "Build a drone at a base in reach with a Computer (base: id or name, default the nearest), paid from its pool, then your cargo.", inputSchema: { type: "object", properties: props({ base: { type: "string" } }) } },
  { name: "set_order", title: "Set a drone's order", readOnly: false, description: "Give a drone (id from drones) a haul order: from a source to a destination (ids or names from drones), item (default any), a threshold 1 to 10 the source must hold to start a trip, standing true to repeat (needs a Core Mk.2). cancel true cancels its order.", inputSchema: { type: "object", properties: props({ drone: { type: "string" }, from: { type: "string" }, to: { type: "string" }, item: { type: "string" }, threshold: { type: "integer", minimum: 1, maximum: 10 }, standing: { type: "boolean" }, cancel: { type: "boolean" } }), required: ["drone"] } },
  { name: "jobs", title: "Jobs", readOnly: false, description: "The home depot's carry jobs: with no id, list the open jobs (bring N of an item, paid in goods) and why each cannot be delivered now; with id, deliver it from your cargo while on a pad at the depot (the Quiet Ledger's base in the home system). Pay goes to your cargo, which needs room for it.", inputSchema: { type: "object", properties: props({ id: { type: "string" } }) } },
  { name: "learn", title: "Learn a block", readOnly: false, description: "Spend the crew's Data to learn a block (id or name) so the crew can weld it (plan 56); with no block, list what the crew knows, its Data, and every block it could learn with the price.", inputSchema: { type: "object", properties: props({ block: { type: "string" } }) } },
  { name: "say", title: "Say", readOnly: false, description: "Say one line (at most 120 characters) in the world chat, which every player online reads. Use it to tell the crew what you are doing or to answer them.", inputSchema: { type: "object", properties: props({ text: { type: "string" } }), required: ["text"] } },
  { name: "repair", title: "Repair", readOnly: false, description: "Repair damaged pieces (look's damaged lists them): on your ship (structure: ship) or a base in reach (id or name); piece: one piece id, default every damaged one. Paid like a weld, from the base's pool then your cargo; each costs its block's cost times its share of damage.", inputSchema: { type: "object", properties: props({ structure: { type: "string" }, piece: { type: "string" } }) } },
  { name: "recover", title: "Recover a wreck", readOnly: false, description: "Beside your own wreck on a surface (look's wrecks): weld its Cockpit frame from your cargo (a Cockpit's cost) and fly it again, with its cargo; the loaner you were given goes home.", inputSchema: { type: "object", properties: props({ wreck: { type: "string" } }) } },
  { name: "salvage", title: "Salvage a wreck", readOnly: false, description: "Beside a wreck on a surface: take its cargo, then grind its welded pieces for their cost, as far as your cargo has room. Another player's wreck is theirs for a day first.", inputSchema: { type: "object", properties: props({ wreck: { type: "string" } }) } },
  { name: "abandon", title: "Abandon ship", readOnly: false, description: "Stranded on a surface: your Cockpit is ground to nothing, the ship is left as a wreck where it stands and you fly a loaner from the home landing site. Costs a Cockpit to recover. Needs confirm: true.", inputSchema: { type: "object", properties: props({ confirm: { type: "boolean" } }), required: ["confirm"] } },
  { name: "disassemble", title: "Disassemble a base", readOnly: false, description: "Take a base in reach apart (base: id or name, default the nearest; its owner or crew only, never an NPC base): every piece is ground for its cost, the Computer last, then its pool follows, all into your cargo; what does not fit is left loose at the site (a cache to salvage on a surface, loose ore to scoop in space) and the base is gone. Needs confirm: true.", inputSchema: { type: "object", properties: props({ base: { type: "string" }, confirm: { type: "boolean" } }), required: ["confirm"] } },
  { name: "ping", title: "Ping", readOnly: false, description: "Mark a thing on every player's screen for 30 s in your colour: a planet or moon, 'home', a base, or a ship (id or name); default your own ship. One a second.", inputSchema: { type: "object", properties: props({ target: { type: "string" } }) } },
  { name: "away_log", title: "Away log", readOnly: true, description: "The world's log, newest last: who did what, discoveries, welds, arrivals.", inputSchema: { type: "object", properties: props({ lines: { type: "integer", minimum: 1, maximum: K.LOG_CAP } }) } },
];
export const TOOL_NAMES = new Set(AGENT_TOOLS.map((t) => t.name));


const round = (n: number) => Math.round(n);
const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
const posOf = (state: WorldState, p: Planet) => planetAt(p, state.t).pos;

function whereOf(state: WorldState, ship: Ship): string {
  if (ship.warp) return `IN THE LANE TO ${galaxy(state).sectors[ship.warp.to]?.name ?? "?"}, ${Math.max(0, round(ship.warp.t1 - state.t))} S LEFT`;
  if (ship.surface) { const p = planetById(state, ship.surface); return `ON THE SURFACE OF ${p?.name ?? "?"} AT CELL ${Math.floor(ship.x / K.CELL_UNITS)},${Math.floor(ship.y / K.CELL_UNITS)} (${ship.mode.toUpperCase()})`; }
  if (ship.pad) { const s = structureById(state, ship.pad.structure); return `ON A PAD AT ${s?.name ?? "?"}`; }
  if (ship.holding) { const p = planetById(state, ship.holding); return `HOLDING IN ${p?.name ?? "?"}'S SPACE`; }
  return "IN FLIGHT";
}

function itemsList(items: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(items)) if (v > 0) out[k] = v;
  return out;
}

// Each action with null when it can run now, else the validator's reason.
function actionsOf(state: WorldState, ship: Ship): Record<string, string | null> {
  const surface = planetById(state, ship.surface);
  return {
    goto: gotoReason(state, ship),
    fly_to: ship.warp ? "IN THE LANE" : null,
    land: canLand(state, ship),
    launch: canLaunch(state, ship),
    dock: canDock(state, ship),
    undock: canUndock(state, ship),
    unload: ship.pad ? canUnloadAll(state, ship, ship.pad.structure) : "NOT DOCKED",
    mine: surface ? canScoop(state, ship, surface.id) : canScoop(state, ship),
    haul: canHaul(state, ship),
    found_base: canFound(state, ship),
    build_extractor: canBuildExtractor(state, ship),
    build: nearbyStructures(state, ship).length ? null : "NO BASE IN REACH (BUILD ON YOUR SHIP WITH structure: ship)",
    repair: damagedOf(state, ship).length ? null : "NOTHING TO REPAIR",
    recover: canRecover(state, ship, wreckInReach(state, ship)),
    salvage: canSalvage(state, ship, wreckInReach(state, ship)),
    abandon: canAbandon(state, ship),
    set_down_home: canUnstuck(state, ship),
  };
}

// One line on what to do next, from the situation: the first-hour loop of mine, haul, build.
function goalOf(state: WorldState, ship: Ship, a: Record<string, string | null>): string {
  if (ship.warp) return "Wait for the fold to end, then look.";
  if (ship.order) return `Your ${ship.order.kind} order is under way (${ship.order.exe}). Look again in a few seconds.`;
  const room = cargoRoom(ship), carried = cargoToUnload(ship);
  const flies = !thrustReason(state, ship);
  // Setting down keeps the cargo aboard (#202): docked at a base that takes it, unload is the step.
  if (ship.pad && carried > 0 && !a.unload) return "Docked with cargo: unload it into the pool (transfer, item all, to base).";
  if (room <= 0) return a.haul ? `Cargo full: ${a.haul === "FOUND A BASE TO HAUL TO" ? "found a base (found_base) and unload there" : a.haul.toLowerCase()}.` : "Cargo full: haul it to your base, where the crew builds from the pool.";
  if (ship.surface && !flies) return a.mine ? `${a.mine}. Your rover only drives: weld an Antigravity field on your ship (build, structure: ship) and carry Carbon to fly.` : "Mine a field here (mine); the Crucible smelts it. Weld an Antigravity field on your ship to fly.";
  if (ship.surface) return a.mine ? `${a.mine}. Go to another planet (goto).` : "Mine a field here (mine), then haul.";
  if (ship.holding) return a.land ? a.land : "Land to reach the ore fields, then mine.";
  if (carried > 0) return a.haul ? a.haul : "Haul to unload at your base.";
  return "Go to the nearest planet (goto), mine, then haul to your base.";
}

// The crew's goals track (plan 52): how far along it is and the next step with its how.
function trackSummary(state: WorldState, ship: Ship) {
  const g = goalsFor(state, ship), next = g.steps[g.next];
  return { base: g.base, done: g.count, of: g.total, next: next ? { title: next.title, how: next.how } : null };
}

function bodiesNear(state: WorldState, ship: Ship) {
  const sector = sectorOf(state, ship);
  const here = ship.surface ? planetById(state, ship.surface) : null;
  const at = here ? posOf(state, here) : { x: ship.x, y: ship.y };
  return bodiesOf(sector).map((p) => {
    const pos = posOf(state, p);
    const h = hazardOfPlanet(state, p.id);
    return { id: p.id, name: p.name, type: p.type, moonOf: p.parent ?? null, explored: p.explored, distance: round(Math.hypot(pos.x - at.x, pos.y - at.y)), hazard: h ? hazardNote(h) : null };
  }).sort((a, b) => a.distance - b.distance);
}

function fieldsNear(state: WorldState, ship: Ship) {
  const p = planetById(state, ship.surface);
  if (!p) return null;
  const face = faceOf(ship, p), layout = layoutOf(state, p, face), left = fieldsLeft(state, p, face);
  return layout.fields.map((f, index) => { const c = fieldCentre(f); return { index, ore: f.ore, left: left[index], cells: round(Math.hypot(c.x - ship.x, c.y - ship.y) / K.CELL_UNITS) }; })
    .filter((f) => f.left > 0).sort((a, b) => a.cells - b.cells).slice(0, 8);
}

function baseInfo(s: Structure, ship: Ship) {
  return { id: s.id, name: s.name, planet: s.planet, plane: s.plane, by: s.by, role: roleOf(s, ship), computer: hasComputer(s), welded: s.pieces.filter((q) => q.welded).length, frames: s.pieces.filter((q) => !q.welded).length, pool: itemsList(s.items), processing: s.process ?? [] };
}

// ---- hazards, repair and wrecks (plan 40) ----

function hazardInfo(state: WorldState, ship: Ship) {
  const r = hazardReport(state, ship);
  return r ? { note: hazardNote(r.hazard), answered: r.shielded, worst: Math.round(r.level * 100) / 100, exposed: r.exposed } : null;
}
// The damaged pieces on the ship and the bases in reach, as [structure, piece id, block, share of hit points lost].
function damagedOf(state: WorldState, ship: Ship) {
  const out: { structure: string; piece: string; block: string }[] = [];
  for (const q of ship.pieces) if (needsRepair(q)) out.push({ structure: "ship", piece: q.id, block: blockOf(q.block).name });
  for (const s of basesInReach(state, ship)) for (const q of s.pieces) if (needsRepair(q)) out.push({ structure: s.id, piece: q.id, block: blockOf(q.block).name });
  return out;
}
function wrecksInfo(state: WorldState, ship: Ship) {
  const near = wreckInReach(state, ship);
  const list = [...new Set([...(near ? [near] : []), ...ownWrecks(state, ship)])];
  return list.map((w) => ({ id: w.id, owner: w.owner, surface: w.surface, inReach: w === near, cargo: itemsList(w.items) }));
}
function repairTool(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const raw = typeof args.structure === "string" ? args.structure.trim() : "", one = typeof args.piece === "string" ? args.piece.trim() : "";
  let list = damagedOf(state, ship);
  if (raw) {
    const id = same(raw, "ship") || raw === ship.id ? "ship" : (() => { const b = baseArg(state, ship, raw); return typeof b === "string" ? b : b.id; })();
    if (id !== "ship" && !structureById(state, id)) return { ok: false, text: id };
    list = list.filter((d) => d.structure === id);
  }
  if (one) list = list.filter((d) => d.piece === one);
  if (!list.length) return { ok: false, text: "NOTHING TO REPAIR" };
  let n = 0, why: string | null = null;
  for (const d of list) {
    const r = act(state, ship, { type: "repair", structure: d.structure === "ship" ? ship.id : d.structure, id: d.piece });
    if (r) { why ??= r; } else n++;
  }
  return n ? { ok: true, text: `Repaired ${n} of ${list.length}${why ? `; the rest: ${why}` : ""}`, broadcast: true } : { ok: false, text: why ?? "NOTHING TO REPAIR" };
}
function wreckArg(state: WorldState, ship: Ship, raw: unknown): string {
  const t = typeof raw === "string" ? raw.trim() : "";
  return t ? (wrecksOf(state).find((w) => same(w.id, t))?.id ?? t) : (wreckInReach(state, ship)?.id ?? "");
}
// A ping's target as the socket's mark message: a body (home is the home planet), a base or a ship; default your own ship.
function pingTool(state: WorldState, ship: Ship, args: Record<string, unknown>, env: ToolEnv): ToolResult {
  if (!env.ping) return { ok: false, text: "NO PINGS HERE" };
  const raw = typeof args.target === "string" ? args.target.trim() : "";
  let kind = "ship", id = ship.id, label = ship.name;
  if (raw) {
    const other = state.ships.find((o) => same(o.name, raw) || o.id === raw), t = other ? null : resolve(state, ship, raw);
    if (other) { id = other.id; label = other.name; }
    else if (t?.kind === "home") { kind = "planet"; id = homePlanet(state).id; label = homePlanet(state).name; }
    else if (t?.kind === "base") { kind = "structure"; id = t.s.id; label = t.s.name; }
    else if (t?.kind === "body") { kind = "planet"; id = t.id; label = planetById(state, t.id)?.name ?? t.id; }
    else return { ok: false, text: "NOTHING TO PING: USE AN ID OR NAME FROM look OR map" };
  }
  const why = env.ping(kind, id);
  return why ? { ok: false, text: why } : { ok: true, text: `Pinged ${label}` };
}

// The process switch on an inventory's row (issue #274): the agent's way to start and stop refining a raw.
function processTool(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const own = args.base === undefined || (typeof args.base === "string" && same(args.base, "ship")), b = own ? ship : baseArg(state, ship, args.base);
  if (typeof b === "string") return { ok: false, text: b };
  if (typeof args.on !== "boolean") return { ok: false, text: "ON: TRUE OR FALSE" };
  const item = itemName(args.item, [b.items, Object.fromEntries(RAW_ORDER.map((r) => [r, 1]))]);
  const r = send(state, ship, { type: "process", structure: b.id, item, on: args.on }, `${item} processing ${args.on ? "on" : "off"} in ${own ? "your cargo" : b.name}`);
  r.broadcast = true;
  return r;
}

function look(state: WorldState, ship: Ship, sees: (other: Ship) => boolean = (o) => o.online): ToolResult {
  const actions = actionsOf(state, ship), g = galaxy(state);
  const data = {
    t: round(state.t),
    ship: {
      id: ship.id, name: ship.name, crew: crewOf(state, ship.id)?.name ?? null, data: crewOf(state, ship.id)?.data ?? 0, where: whereOf(state, ship), sector: { index: ship.sectorIndex, name: g.sectors[ship.sectorIndex]?.name },
      order: ship.order ? { kind: ship.order.kind, target: ship.order.target, field: ship.order.field, exe: ship.order.exe } : null,
      // carried counts the fuel too; unloadable leaves out the fuel reserve a haul keeps.
      cargo: itemsList(ship.items), processing: ship.process ?? [], carried: cargoOf(ship), unloadable: cargoToUnload(ship), capacity: shipCap(ship),
    },
    bases: basesInReach(state, ship).map((s) => baseInfo(s, ship)),
    bodies: bodiesNear(state, ship).slice(0, 8),
    fields: fieldsNear(state, ship),
    ships: state.ships.filter((o) => o.id !== ship.id && o.sectorIndex === ship.sectorIndex && sees(o)).map((o) => ({ name: o.name, where: whereOf(state, o), order: o.order?.kind ?? null })),
    // Plan 40: the hazard where the ship stands, the damaged pieces in reach and the wrecks.
    hazard: hazardInfo(state, ship),
    damaged: damagedOf(state, ship),
    wrecks: wrecksInfo(state, ship),
    actions,
    goal: goalOf(state, ship, actions),
    track: trackSummary(state, ship),
    log: state.log.slice(-5),
  };
  return { ok: true, text: JSON.stringify(data), data };
}

function map(state: WorldState, ship: Ship): ToolResult {
  const sector = sectorOf(state, ship), g = galaxy(state);
  const data = {
    sector: { index: ship.sectorIndex, name: sector.name, star: sector.star.cls, home: ship.sectorIndex === state.galaxy.home },
    home: ship.sectorIndex === state.galaxy.home ? (() => { const site = landingSite(state); return { planet: site.planet.id, name: site.planet.name, cell: [site.x, site.y] }; })() : null,
    bodies: bodiesOf(sector).map((p) => ({ id: p.id, name: p.name, type: p.type, moonOf: p.parent ?? null, orbit: round(p.orbit), explored: p.explored, ring: p.ring })),
    bases: state.structures.filter((s) => sectorIndexOfStructure(state, s) === ship.sectorIndex).map((s) => ({ id: s.id, name: s.name, planet: s.planet, plane: s.plane, by: s.by, ...(isNpcBase(s) ? { trades: npcBaseById(state, s.id)?.kind ?? true } : {}) })),
    lanes: neighboursOf(g, ship.sectorIndex).map((i) => ({ index: i, name: g.sectors[i].name, star: g.sectors[i].cls, seconds: round(warpSeconds(laneBetween(g, ship.sectorIndex, i)!)), visited: state.galaxy.visited.includes(i) })),
  };
  return { ok: true, text: JSON.stringify(data), data };
}

// A target as typed: a body, a base, home (the home planet's landing site) or a neighbouring sector, by id or name.
type Target = { kind: "body"; id: string } | { kind: "base"; s: Structure } | { kind: "home" } | { kind: "sector"; index: number };
function resolve(state: WorldState, ship: Ship, raw: unknown): Target | null {
  const t = typeof raw === "string" ? raw.trim() : typeof raw === "number" ? String(raw) : "";
  if (!t) return null;
  if (same(t, "home")) return { kind: "home" };
  const body = bodiesOf(sectorOf(state, ship)).find((p) => same(p.id, t) || same(p.name, t)) ?? planetById(state, t);
  if (body) return { kind: "body", id: body.id };
  const s = state.structures.find((x) => same(x.id, t) || same(x.name, t));
  if (s) return { kind: "base", s };
  const g = galaxy(state), m = /^(?:sector[: ]*)?(\d+)$/i.exec(t);
  const sector = m ? g.sectors[Number(m[1])] : g.sectors.find((x) => same(x.name, t));
  return sector ? { kind: "sector", index: sector.index } : null;
}

const NOW = new Set(["land", "dock", "undock", "found", "extractor", "place", "weld", "remove", "unloadall", "trade", "drone", "standing", "job", "repair", "recover", "salvage", "abandon", "unstuck", "disassemble"]);
// learn {block}: the crew's research (plan 56): the same validator the picker's Learn uses.
function learnTool(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const crew = crewOf(state, ship.id), raw = typeof args.block === "string" ? args.block.trim() : "";
  if (!crew) return { ok: false, text: "No crew" };
  if (!raw) {
    const known = crew.known.map((id) => blockOf(id).name), open = BLOCKS.filter((b) => !crew.known.includes(b.id)).map((b) => ({ id: b.id, name: b.name, price: b.price ?? 0, stage: b.stage }));
    return { ok: true, text: `Crew ${crew.name}: ${crew.data} Data. Known: ${known.join(", ")}. To learn: ${open.map((b) => `${b.name} ${b.price}`).join(", ")}`, data: { crew: crew.name, data: crew.data, known: crew.known, open } };
  }
  const block = BLOCKS.find((b) => b.id === raw || b.name.toLowerCase() === raw.toLowerCase())?.id ?? raw;
  const why = learn(state, ship, block);
  // Research takes time (plan 72, Decision 1): the block is known when the sim reaches crew.research.t1.
  return why ? { ok: false, text: why, data: { data: crew.data, research: crew.research ?? null } } : { ok: true, text: `Researching ${blockOf(block).name}: known in ${Math.ceil((crew.research?.t1 ?? state.t) - state.t)} s; ${crew.data} Data left`, data: { data: crew.data, known: crew.known, research: crew.research ?? null }, broadcast: true };
}
function send(state: WorldState, ship: Ship, msg: ShipMessage, done: string): ToolResult {
  const why = act(state, ship, msg);
  const after = { where: whereOf(state, ship), order: ship.order ? { kind: ship.order.kind, target: ship.order.target, exe: ship.order.exe } : null, cargo: itemsList(ship.items) };
  return why ? { ok: false, text: why, data: after } : { ok: true, text: `${done}. ${after.where}`, data: after, broadcast: NOW.has(msg.type) };
}

function flyTo(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const t = resolve(state, ship, args.target);
  if (!t) return { ok: false, text: "NO SUCH PLACE: USE AN ID OR NAME FROM look OR map" };
  if (t.kind === "home") return send(state, ship, { type: "order", kind: "return" }, "Returning home");
  if (t.kind === "sector") return send(state, ship, { type: "order", kind: "warp", target: String(t.index) }, `Folding to sector ${t.index}`);
  if (t.kind === "base") {
    const why = canGo(state, ship, { kind: "structure", id: t.s.id });
    if (why) return { ok: false, text: why };
    // On the ship's surface the order names the base itself, so it drives there (goToBase) instead of
    // refusing ALREADY AT the planet; anywhere else it flies to the base's body as it always has.
    if (t.s.plane === "surface" && ship.surface === t.s.planet) return send(state, ship, { type: "order", kind: "go", target: t.s.id }, `Going to ${t.s.name}`);
    return send(state, ship, { type: "order", kind: "go", target: t.s.planet ?? undefined }, `Flying to ${t.s.name}`);
  }
  return send(state, ship, { type: "order", kind: "go", target: t.id }, `Flying to ${planetById(state, t.id)?.name}`);
}

function land(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  if (args.target === undefined || args.target === "") return send(state, ship, { type: "land", on: true }, "Descended");
  const t = resolve(state, ship, args.target);
  if (!t || t.kind === "sector") return { ok: false, text: "NO SUCH BODY OR BASE HERE" };
  if (t.kind === "home") return send(state, ship, { type: "land", on: true, target: homePlanet(state).id }, "Landed");
  return send(state, ship, { type: "land", on: true, target: t.kind === "base" ? t.s.id : t.id }, "Landed");
}

function mine(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const p = planetById(state, ship.surface);
  if (p) {
    let field = Number.isInteger(args.field) ? (args.field as number) : -1;
    if (field < 0) { const near = fieldsNear(state, ship); if (!near?.length) return { ok: false, text: `NO ORE LEFT ON ${p.name.toUpperCase()}` }; field = near[0].index; }
    return send(state, ship, { type: "order", kind: "scoop", target: p.id, field }, `Mining field ${field}`);
  }
  const why = canScoop(state, ship);
  if (why) return { ok: false, text: ship.holding && why.startsWith("NO LOOSE ORE") ? `${why}: LAND TO MINE THE SURFACE FIELDS` : why };
  return send(state, ship, { type: "order", kind: "scoop", target: ship.holding ?? undefined }, "Scooping loose ore");
}

function blockFrom(raw: unknown): BlockId | null {
  if (isBlockId(raw)) return raw;
  const b = typeof raw === "string" ? BLOCKS.find((x) => same(x.name, raw)) : undefined;
  return b ? b.id : null;
}

function build(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const block = blockFrom(args.block);
  if (!block) return { ok: false, text: "NO SUCH BLOCK" };
  const raw = typeof args.structure === "string" ? args.structure.trim() : "";
  let id: string;
  if (same(raw, "ship") || raw === ship.id) id = ship.id;
  else if (raw) { const t = resolve(state, ship, raw); id = t?.kind === "base" ? t.s.id : raw; }
  else {
    const near = nearbyStructures(state, ship);
    if (!near.length) return { ok: false, text: "NO BASE IN REACH" };
    const at = { x: ship.x, y: ship.y };
    id = near.map((s) => ({ s, d: Math.hypot(structureOrigin(state, s).x - at.x, structureOrigin(state, s).y - at.y) })).sort((a, b) => a.d - b.d)[0].s.id;
  }
  const b = blockOf(block), kind = b.shape === "any" ? "cube" : b.shape;
  const dir = kind === "slope" ? (typeof args.dir === "string" && ["N", "E", "S", "W"].includes(args.dir.toUpperCase()) ? args.dir.toUpperCase() : "E") : "";
  const pieceId = `ai${state.nextId++}`;
  const piece = { id: pieceId, x: Number(args.x), y: Number(args.y), z: Number(args.z), kind, dir, profile: "straight", color: PIECE_COLORS[0], block };
  const placed = act(state, ship, { type: "place", structure: id, piece });
  if (placed) return { ok: false, text: placed };
  const t = id === ship.id ? ship.pieces : structureById(state, id)?.pieces;
  if (t?.find((q) => q.id === pieceId)?.welded) return { ok: true, text: `${b.name} placed and welded`, broadcast: true };
  const welded = act(state, ship, { type: "weld", structure: id, id: pieceId });
  if (welded) { act(state, ship, { type: "remove", structure: id, id: pieceId }); return { ok: false, text: `${welded}: THE FRAME WAS TAKEN BACK`, broadcast: true }; }
  return { ok: true, text: `${b.name} welded at ${piece.x},${piece.y},${piece.z} on ${id === ship.id ? "your ship" : structureById(state, id)?.name}`, broadcast: true };
}

// A base in reach by id or name, or the nearest (the docked one first) when none is named.
function baseArg(state: WorldState, ship: Ship, raw: unknown): Structure | string {
  const near = basesInReach(state, ship);
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!t) return near[0] ?? "NO BASE IN REACH";
  const s = state.structures.find((x) => same(x.id, t) || same(x.name, t));
  if (!s) return "NO SUCH BASE";
  return near.includes(s) ? s : `${s.name.toUpperCase()} IS OUT OF REACH`;
}
const itemName = (raw: unknown, pools: Record<string, number>[]) => {
  const t = typeof raw === "string" ? raw.trim() : "";
  for (const p of pools) for (const k of Object.keys(p)) if (same(k, t)) return k;
  return t;
};

function transfer(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const b = baseArg(state, ship, args.base);
  if (typeof b === "string") return { ok: false, text: b };
  const to = args.to === "ship" ? "ship" : args.to === "base" ? "base" : null;
  if (!to) return { ok: false, text: "TO: BASE OR SHIP" };
  if (typeof args.item === "string" && same(args.item, "all")) {
    if (to !== "base") return { ok: false, text: "ALL ONLY UNLOADS: NAME AN ITEM TO LOAD" };
    return send(state, ship, { type: "unloadall", structure: b.id }, `Unloaded into ${b.name}`);
  }
  const item = itemName(args.item, to === "base" ? [ship.items, b.items] : [b.items, ship.items]);
  const n = args.n === undefined || args.n === "all" ? "all" : Number(args.n);
  const before = (ship.items[item] || 0);
  const r = send(state, ship, { type: "transfer", structure: b.id, item, n: n as number | "all", to }, "Moved");
  if (r.ok) r.text = `Moved ${Math.abs((ship.items[item] || 0) - before)} ${item} to ${to === "base" ? b.name : "your cargo"}`;
  r.broadcast = true;
  return r;
}

function tradeTool(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const base = tradeBase(state, ship);
  if (args.row === undefined) {
    if (!base) return { ok: false, text: "DOCK AT A TRADING BASE: map marks them with trades" };
    const standing = standingOf(state, base.id, ship.name);
    const data = { base: base.name, kind: base.kind, sells: base.sells, wants: base.wants, standing, rows: base.rows.map((r, row) => ({ row, take: r.take, takes: rowTakes(r, standing), give: r.give, gives: r.giveN, needs: r.standing, why: canTrade(state, ship, row) })) };
    return { ok: true, text: JSON.stringify(data), data };
  }
  return send(state, ship, { type: "trade", row: Number(args.row) }, "Traded");
}

function dronesTool(state: WorldState, ship: Ship): ToolResult {
  const data = basesInReach(state, ship).map((s) => {
    const places = orderPlaces(state, s.id), name = (ref: string) => ({ id: ref, name: placeName(state, ref) });
    return { base: s.id, name: s.name, drones: dronesOf(state, s.id).map((d) => ({ id: d.id, name: d.name, order: d.order ? orderLine(state, d.order) : null, standing: !!d.order?.standing, status: droneStatus(state, d), carrying: itemsList(d.items) })), from: places.from.map(name), to: places.to.map(name) };
  });
  return { ok: true, text: JSON.stringify({ bases: data }), data: { bases: data } };
}

// A place an order names: an id from drones, a base's name, or a planet's name for its Extractor's ore.
function placeArg(state: WorldState, baseId: string, raw: unknown, sources: boolean): string {
  const t = typeof raw === "string" ? raw.trim() : "";
  const places = orderPlaces(state, baseId), list = sources ? places.from : places.to;
  return list.find((ref) => same(ref, t) || same(placeName(state, ref), t) || (ref.startsWith("ore:") && same(planetById(state, ref.slice(4))?.name ?? "", t))) ?? t;
}
function setOrder(state: WorldState, ship: Ship, args: Record<string, unknown>): ToolResult {
  const id = typeof args.drone === "string" ? args.drone.trim() : "";
  const d = (state.drones ?? []).find((x) => same(x.id, id) || same(x.name, id));
  if (!d) return { ok: false, text: "NO SUCH DRONE" };
  if (args.cancel === true) return send(state, ship, { type: "standing", drone: d.id, cancel: true }, `Order of ${d.name} cancelled`);
  const order = { from: placeArg(state, d.base, args.from, true), to: placeArg(state, d.base, args.to, false), item: typeof args.item === "string" && args.item && !same(args.item, "any") ? args.item : undefined, threshold: args.threshold ?? 10, standing: args.standing === true };
  return send(state, ship, { type: "standing", drone: d.id, order }, `${d.name}: ${order.standing ? "standing" : "one trip"} order set`);
}

function awayLog(state: WorldState, args: Record<string, unknown>): ToolResult {
  const n = Number.isInteger(args.lines) ? Math.min(K.LOG_CAP, Math.max(1, args.lines as number)) : 20;
  const lines = state.log.slice(-n);
  return { ok: true, text: lines.join("\n") || "(empty)", data: { lines } };
}

// ---- goto (plan 53): one entry point for driving, flying, landing and warping, checked first ----

// A leg of the route goto plans, with its seconds (null where the game cannot say ahead of time).
type Leg = { leg: "undock" | "drive" | "launch" | "cross" | "fly" | "land" | "dock" | "warp"; to: string; seconds: number | null };
type GotoPlan = { msg: ShipMessage; legs: Leg[]; label: string; undock?: boolean };
const cellOf = (v: number) => Math.floor(v / K.CELL_UNITS);
const upper = (t: string) => t.toUpperCase();

// What look's actions say for goto: null while the ship can move at all.
function gotoReason(state: WorldState, ship: Ship): string | null {
  if (ship.warp) return "IN THE LANE";
  if (ship.surface) return driveReason(ship) && thrustReason(state, ship) ? driveReason(ship) : null;
  return thrustReason(state, ship);
}

// A surface hazard on `bodyId` the ship does not answer: the refusal naming the block that would.
function hazardBlock(state: WorldState, ship: Ship, bodyId: string, risk: boolean): string | null {
  const h = hazardOfPlanet(state, bodyId), body = planetById(state, bodyId);
  if (!h || !body || risk) return null;
  if (exposedPieces(ship, h).length === 0) return null;
  return `${upper(body.name)} IS ${h.label}: WELD A ${upper(h.answer)} (OR risk: true)`;
}

// A drive on this face to `to`, or the nearest cell beside it the ship can reach (a ship, a wreck,
// an ore field, a door), as the refusal for the cell itself when none is.
function driveNear(state: WorldState, ship: Ship, to: [number, number], ring: number): DrivePlan | string {
  const exact = drivePlan(state, ship, to);
  if (typeof exact !== "string" || ring === 0) return exact;
  const from: [number, number] = [cellOf(ship.x), cellOf(ship.y)];
  if (Math.max(Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])) <= ring) return "ALREADY THERE";
  const around: [number, number][] = [];
  for (let r = 1; r <= ring; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) around.push([to[0] + dx, to[1] + dy]);
  around.sort((a, c) => Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(c[0] - from[0], c[1] - from[1]));
  let why: string | null = null;
  for (const c of around) { const plan = drivePlan(state, ship, c); if (typeof plan !== "string") return plan; if (plan === "ALREADY THERE") return plan; if (plan.startsWith("NO PATH")) why ??= plan; }
  return why ?? exact;
}
function driveTo(state: WorldState, ship: Ship, to: [number, number], ring: number, label: string): GotoPlan | string {
  const plan = driveNear(state, ship, to, ring);
  if (typeof plan === "string") return plan;
  const [x, y] = plan.path[plan.path.length - 1];
  return { msg: { type: "order", kind: "move", x, y }, legs: [{ leg: "drive", to: `${label} (cell ${x},${y}, ${Math.round(plan.cells)} cells)`, seconds: plan.seconds }], label, undock: !!ship.pad };
}

// The legs of a flight from where the ship is into `space` (and down onto `land`): launch off a surface, fly.
function flightLegs(state: WorldState, ship: Ship, spaceId: string, spaceName: string): Leg[] {
  const legs: Leg[] = [];
  if (ship.pad && !ship.surface) legs.push({ leg: "undock", to: structureById(state, ship.pad.structure)?.name ?? "the pad", seconds: 0 });
  if (ship.surface) legs.push({ leg: "launch", to: `${planetById(state, ship.surface)?.name ?? "?"}'s space`, seconds: null });
  const space = planetById(state, spaceId);
  legs.push({ leg: "fly", to: spaceName, seconds: space ? flightSeconds(state, ship, posOf(state, space)) : null });
  return legs;
}

function planGoto(state: WorldState, ship: Ship, args: Record<string, unknown>, env: ToolEnv): GotoPlan | string {
  if (ship.warp) return "IN THE LANE";
  const risk = args.risk === true;
  const here = planetById(state, ship.surface);
  // A cell or an ore field on the face the ship is on.
  if (Number.isInteger(args.x) || Number.isInteger(args.y)) {
    if (!here) return "A CELL IS ON A SURFACE: LAND FIRST";
    if (!Number.isInteger(args.x) || !Number.isInteger(args.y)) return "A CELL NEEDS x AND y";
    return driveTo(state, ship, [args.x as number, args.y as number], 0, `cell ${args.x},${args.y}`);
  }
  if (Number.isInteger(args.field)) {
    if (!here) return "AN ORE FIELD IS ON A SURFACE: LAND FIRST";
    const f = layoutOf(state, here, faceOf(ship, here)).fields[args.field as number];
    if (!f) return "NO SUCH FIELD ON THIS FACE (look lists them)";
    const c = fieldCentre(f);
    return driveTo(state, ship, [cellOf(c.x), cellOf(c.y)], 2, `field ${args.field} (${f.ore})`);
  }
  const raw = typeof args.target === "string" ? args.target.trim() : typeof args.target === "number" ? String(args.target) : "";
  if (!raw) return "GOTO NEEDS A target, A field OR x AND y";
  { const m = /^(\d+)\s*,\s*(\d+)$/.exec(raw); if (m) return planGoto(state, ship, { ...args, target: undefined, x: Number(m[1]), y: Number(m[2]) }, env); }
  const sees = env.sees ?? (() => true);
  // A ship by name or id, then a wreck by id, before the places resolve() knows.
  const other = state.ships.find((o) => (same(o.name, raw) || o.id === raw) && (o.id === ship.id || sees(o)));
  if (other) return gotoShip(state, ship, other);
  const wreck = wrecksOf(state).find((w) => same(w.id, raw));
  if (wreck) {
    const body = planetById(state, wreck.surface);
    if (wreck.sectorIndex !== ship.sectorIndex) return `THE WRECK IS IN ${upper(galaxy(state).sectors[wreck.sectorIndex]?.name ?? "ANOTHER SECTOR")}`;
    if (!here || here.id !== wreck.surface) return `THE WRECK IS ON ${upper(body?.name ?? "?")}: GOTO ${upper(body?.name ?? "IT")} FIRST`;
    if ((wreck.face ?? faceOf(ship, here)) !== faceOf(ship, here)) return `THE WRECK IS ON ANOTHER FACE OF ${upper(here.name)}`;
    return driveTo(state, ship, [cellOf(wreck.x), cellOf(wreck.y)], 2, `wreck ${wreck.id}`);
  }
  const t = resolve(state, ship, raw);
  if (!t) return "NO SUCH PLACE: USE AN ID OR NAME FROM look OR map, A FIELD, OR x AND y";
  if (t.kind === "sector") {
    // The place first, then the ship: a sector with no lane from here, then the Folding Core, then the rest of canGo.
    const gx = galaxy(state);
    if (t.index !== ship.sectorIndex && gx.sectors[t.index] && !laneBetween(gx, ship.sectorIndex, t.index)) return `NO LANE TO ${upper(gx.sectors[t.index].name)}`;
    if (t.index !== ship.sectorIndex && !ship.pieces.some((q) => q.welded && q.block === "warpDrive")) return "NO FOLDING CORE";
    const why = canGo(state, ship, { kind: "sector", id: t.index });
    if (why) return why;
    const g = galaxy(state), lane = laneBetween(g, ship.sectorIndex, t.index)!, edge = laneEdgePoint(g, sectorOf(state, ship), ship.sectorIndex, t.index);
    const legs: Leg[] = [];
    if (ship.surface) legs.push({ leg: "launch", to: "space", seconds: null });
    legs.push({ leg: "fly", to: "the lane's edge", seconds: flightSeconds(state, ship, edge) }, { leg: "warp", to: g.sectors[t.index].name, seconds: round(warpSeconds(lane)) });
    return { msg: { type: "order", kind: "warp", target: String(t.index) }, legs, label: g.sectors[t.index].name };
  }
  if (t.kind === "home") {
    const site = landingSite(state);
    if (ship.sectorIndex !== state.galaxy.home) return canGo(state, ship, { kind: "home", id: site.planet.id }) ?? "HOME IS IN ANOTHER SECTOR";
    // On the home planet already: drive to the landing site when it is on this face.
    if (here?.id === site.planet.id) {
      if (faceOf(ship, here) !== homeFace(here)) return `ON ANOTHER FACE OF ${upper(here.name)}: GOTO A BASE OR FLY TO CROSS`;
      return driveTo(state, ship, [site.x, site.y], 1, "the home landing site");
    }
    const why = canGo(state, ship, { kind: "home", id: site.planet.id }) ?? hazardBlock(state, ship, site.planet.id, risk);
    if (why) return why;
    return { msg: { type: "order", kind: "return" }, legs: [...flightLegs(state, ship, site.planet.id, `${site.planet.name}'s space`), { leg: "land", to: "the home landing site", seconds: 0 }], label: "home" };
  }
  if (t.kind === "base") return gotoBase(state, ship, t.s, risk);
  // A planet or moon: fly to its space and land on it.
  const body = planetById(state, t.id)!;
  if (ship.surface === body.id) return `ALREADY ON ${upper(body.name)}`;
  if (sectorIndexOfPlanet(state, body.id) !== ship.sectorIndex) return `${upper(body.name)} IS IN ${upper(galaxy(state).sectors[sectorIndexOfPlanet(state, body.id)]?.name ?? "ANOTHER SECTOR")}: GOTO THE SECTOR FIRST`;
  const space = spaceOf(state, body);
  const hz = hazardBlock(state, ship, body.id, risk);
  if (!ship.surface && ship.holding === space.id) {
    const why = canLand(state, ship, body.id) ?? hz;
    if (why) return why;
    return { msg: { type: "land", on: true, target: body.id }, legs: [{ leg: "land", to: body.name, seconds: 0 }], label: body.name };
  }
  const why = canGo(state, ship, { kind: "planet", id: body.id }) ?? (body.parent ? reachWhy(state, ship, REACH.launch) : null) ?? hz;
  if (why) return why;
  return { msg: { type: "order", kind: "go", target: body.id, land: body.id }, legs: [...flightLegs(state, ship, space.id, `${space.name}'s space`), { leg: "land", to: body.name, seconds: 0 }], label: body.name };
}

function gotoBase(state: WorldState, ship: Ship, s: Structure, risk: boolean): GotoPlan | string {
  const body = planetById(state, s.planet);
  if (!body) return "NO SUCH BASE";
  if (sectorIndexOfStructure(state, s) !== ship.sectorIndex) return `${upper(s.name)} IS IN ${upper(galaxy(state).sectors[sectorIndexOfStructure(state, s)]?.name ?? "ANOTHER SECTOR")}: GOTO THE SECTOR FIRST`;
  const msg: ShipMessage = { type: "order", kind: "go", target: s.id };
  const why = canGo(state, ship, { kind: "structure", id: s.id });
  // On its face: the drive to its door, checked on the grid. canGo's "ALREADY AT" stands.
  if (s.plane === "surface" && ship.surface === body.id && faceOf(ship, body) === faceOf(s, body)) {
    if (why) return why;
    if (atPerimeter(state, ship, s)) return `ALREADY AT ${upper(s.name)}`;
    const plan = driveNear(state, ship, baseDoor(state, body, s), 0);
    if (typeof plan === "string") return plan === "ALREADY THERE" ? `ALREADY AT ${upper(s.name)}` : plan;
    return { msg, legs: [...(ship.pad ? [{ leg: "undock" as const, to: structureById(state, ship.pad.structure)?.name ?? "the pad", seconds: 0 }] : []), { leg: "drive", to: `${s.name} (${Math.round(plan.cells)} cells)`, seconds: plan.seconds }], label: s.name };
  }
  if (why) return why;
  if (s.plane === "surface" && ship.surface === body.id) return { msg, legs: [{ leg: "cross", to: `the face of ${body.name} ${s.name} stands on`, seconds: null }, { leg: "drive", to: s.name, seconds: null }], label: s.name };
  if (s.plane === "surface") { const hz = hazardBlock(state, ship, body.id, risk); if (hz) return hz; }
  const space = s.plane === "space" ? body : spaceOf(state, body);
  const legs = ship.holding === space.id && !ship.surface ? [] : flightLegs(state, ship, space.id, `${space.name}'s space`);
  legs.push(s.plane === "space" ? { leg: "dock", to: s.name, seconds: 0 } : { leg: "land", to: `beside ${s.name}`, seconds: 0 });
  return { msg, legs, label: s.name };
}

function gotoShip(state: WorldState, ship: Ship, other: Ship): GotoPlan | string {
  if (other.id === ship.id) return "THAT IS YOU";
  if (other.warp || other.sectorIndex !== ship.sectorIndex) return `${upper(other.name)} IS NOT IN THIS SECTOR`;
  if (other.surface) {
    const body = planetById(state, other.surface)!;
    if (ship.surface !== body.id) return `${upper(other.name)} IS ON ${upper(body.name)}: GOTO ${upper(body.name)} FIRST`;
    if (faceOf(other, body) !== faceOf(ship, body)) return `${upper(other.name)} IS ON ANOTHER FACE OF ${upper(body.name)}`;
    return driveTo(state, ship, [cellOf(other.x), cellOf(other.y)], 2, other.name);
  }
  const at = planetById(state, other.holding);
  if (!at) return `${upper(other.name)} IS IN FLIGHT: GOTO IT WHEN IT HOLDS AT A PLANET`;
  if (ship.holding === at.id && !ship.surface) return `ALREADY WITH ${upper(other.name)} IN ${upper(at.name)}'S SPACE`;
  const why = canGo(state, ship, { kind: "planet", id: at.id });
  if (why) return why;
  return { msg: { type: "order", kind: "go", target: at.id }, legs: flightLegs(state, ship, at.id, `${at.name}'s space, where ${other.name} holds`), label: other.name };
}

function gotoTool(state: WorldState, ship: Ship, args: Record<string, unknown>, env: ToolEnv): ToolResult {
  const plan = planGoto(state, ship, args, env);
  if (typeof plan === "string") return { ok: false, text: plan };
  // A ship parked on a surface pad drives off it first (the move order refuses on a pad).
  if (plan.undock && ship.pad && ship.surface) { const why = act(state, ship, { type: "undock" }); if (why) return { ok: false, text: why }; }
  const why = act(state, ship, plan.msg);
  if (why) return { ok: false, text: why };
  const eta = plan.legs.every((l) => l.seconds !== null) ? plan.legs.reduce((n, l) => n + (l.seconds ?? 0), 0) : null;
  const data = { to: plan.label, route: plan.legs, eta_s: eta, where: whereOf(state, ship), order: ship.order ? { kind: ship.order.kind, target: ship.order.target, exe: ship.order.exe } : null };
  const route = plan.legs.map((l) => `${l.leg} to ${l.to}${l.seconds !== null ? ` (${l.seconds} s)` : ""}`).join(", then ");
  return { ok: true, text: `Going to ${plan.label}: ${route}. ETA ${eta === null ? "unknown" : `${eta} s`}; follow it with look.`, data, broadcast: true };
}

// ---- the agent ships from before (plan 53, amended 2026-11-10): folded into their players' ships ----

// An agent ship (<HANDLE>-AI) folded into its player's ship: its cargo, and the cost of every welded
// piece the rover hull did not come with, go to the player's ship as room allows, then to the
// player's newest base with a Computer, then to a base the agent founded, and only then over the
// ship's capacity, so nothing is lost. Its bases, wrecks and roles pass to the player, it leaves its
// crew, and the ship is removed. With no player ship in this world the agent ship becomes the
// player's (renamed to the handle by the caller). Returns the log line.
export function foldAgentShip(state: WorldState, agent: Ship, player: Ship | null): string {
  if (!player) {
    for (const s of state.structures) if (s.access) delete s.access.members[agent.id];
    log(state, `${agent.name} is now its player's own ship`);
    return state.log[state.log.length - 1];
  }
  const items: Record<string, number> = {};
  const add = (k: string, n: number) => { if (n > 0) items[k] = (items[k] ?? 0) + n; };
  for (const [k, n] of Object.entries(agent.items)) add(k, n);
  const hull = roverHull(agent.id);
  for (const q of agent.pieces) {
    if (!q.welded || q.lent || hull.some((h) => h.x === q.x && h.y === q.y && h.z === q.z && h.block === q.block)) continue;
    for (const [k, n] of Object.entries(blockOf(q.block).cost)) add(k, n);
  }
  const bases = state.structures.filter((s) => !isNpcBase(s) && hasComputer(s));
  const theirs = bases.filter((s) => s.by === player.name || (s.access?.crew && s.access.crew === player.crew?.crewId)).sort((a, c) => c.foundedAt - a.foundedAt);
  const agents = bases.filter((s) => s.by === agent.name).sort((a, c) => c.foundedAt - a.foundedAt);
  const sink = theirs[0] ?? agents[0] ?? null;
  const moved: Record<string, number> = { ship: 0, base: 0, over: 0 };
  for (const [k, n] of Object.entries(items)) {
    const fit = Math.max(0, Math.min(n, cargoRoom(player)));
    if (fit) { addItem(player.items, k, fit); moved.ship += fit; }
    const rest = n - fit;
    if (rest > 0 && sink) { addItem(sink.items, k, rest); moved.base += rest; }
    else if (rest > 0) { addItem(player.items, k, rest); moved.over += rest; }
  }
  // Its bases and wrecks are the player's; its mirrored roles go; it leaves its crew.
  for (const s of state.structures) {
    if (s.by === agent.name) s.by = player.name;
    for (const q of s.pieces) if (q.by === agent.name) q.by = player.name;
    if (s.access) delete s.access.members[agent.id];
  }
  for (const w of wrecksOf(state)) if (w.owner === agent.name) w.owner = player.name;
  for (const c of state.crews) { c.members = c.members.filter((id) => id !== agent.id); if (c.founder === agent.id) c.founder = player.id; }
  for (const o of state.ships) if (o.order?.kind === "follow" && o.order.target === agent.id) o.order = null;
  state.ships = state.ships.filter((o) => o.id !== agent.id);
  log(state, `${agent.name} folded into ${player.name}: ${moved.ship} to its cargo${moved.base ? `, ${moved.base} to ${sink!.name}` : ""}${moved.over ? `, ${moved.over} over its capacity` : ""}`);
  return state.log[state.log.length - 1];
}

// One tool call on the player's ship (the agent acts as its player). Unknown tools are the caller's to refuse; here they are a failure.
export function runTool(state: WorldState, ship: Ship, tool: string, args: Record<string, unknown> = {}, env: ToolEnv = {}): ToolResult {
  switch (tool) {
    case "look": return look(state, ship, env.sees);
    case "transfer": return transfer(state, ship, args);
    case "process": return processTool(state, ship, args);
    case "trade": return tradeTool(state, ship, args);
    case "drones": return dronesTool(state, ship);
    case "jobs": {
      if (typeof args.id === "string" && args.id) return send(state, ship, { type: "job", id: args.id }, "Job delivered");
      const data = { done: state.jobs?.done ?? 0, open: (state.jobs?.open ?? []).map((j) => ({ id: j.id, bring: `${j.n} ${j.item}`, pays: paysText(j.pays), why: canDeliver(state, ship, j.id) })) };
      return { ok: true, text: JSON.stringify(data), data };
    }
    case "repair": return repairTool(state, ship, args);
    case "recover": return send(state, ship, { type: "recover", id: wreckArg(state, ship, args.wreck) }, "Recovered: your ship again");
    case "salvage": return send(state, ship, { type: "salvage", id: wreckArg(state, ship, args.wreck) }, "Salvaged");
    case "abandon": return args.confirm === true ? send(state, ship, { type: "abandon" }, "Abandoned: a loaner waits at the home landing site") : { ok: false, text: "ABANDON NEEDS confirm: true" };
    case "disassemble": { if (args.confirm !== true) return { ok: false, text: "DISASSEMBLE NEEDS confirm: true" }; const b = baseArg(state, ship, args.base); return typeof b === "string" ? { ok: false, text: b } : send(state, ship, { type: "disassemble", structure: b.id }, `${b.name} taken apart`); }
    case "ping": return pingTool(state, ship, args, env);
    case "build_drone": { const b = baseArg(state, ship, args.base); return typeof b === "string" ? { ok: false, text: b } : send(state, ship, { type: "drone", op: "found", structure: b.id }, `Drone built at ${b.name}`); }
    case "set_order": return setOrder(state, ship, args);
    case "say": {
      const text = typeof args.text === "string" ? args.text : "";
      if (!env.say) return { ok: false, text: "NO CHAT HERE" };
      const why = env.say(text);
      return why ? { ok: false, text: why } : { ok: true, text: "Said" };
    }
    case "map": return map(state, ship);
    case "goto": return gotoTool(state, ship, args, env);
    case "fly_to": return flyTo(state, ship, args);
    case "land": return land(state, ship, args);
    case "set_down_home": return send(state, ship, { type: "unstuck" }, "Set down at the home landing site");
    case "launch": return send(state, ship, { type: "land", on: false }, "Lifted off");
    case "dock": return send(state, ship, { type: "dock" }, "Docked");
    case "undock": return send(state, ship, { type: "undock" }, "Undocked");
    case "mine": return mine(state, ship, args);
    case "haul": return send(state, ship, { type: "order", kind: "haul" }, "Hauling to your base");
    case "found_base": return send(state, ship, { type: "found" }, "Base founded");
    case "learn": return learnTool(state, ship, args);
    case "build_extractor": return send(state, ship, { type: "extractor" }, "Extractor built");
    case "build": return build(state, ship, args);
    case "away_log": return awayLog(state, args);
  }
  return { ok: false, text: `NO SUCH TOOL: ${tool}` };
}
