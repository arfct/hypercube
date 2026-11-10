// Agents over MCP (plan 53): the tools an agent calls, as pure functions over the world. Every
// action is one or more of the socket's own messages through act(), so an agent is refused with
// the same validator string a human's bar greys its action with. The Worker's /mcp endpoint and
// the world's Durable Object (server/mcp.ts, server/agent-world.ts) only route calls here.
import * as K from "./constants.js";
import { blockOf, BLOCKS, isBlockId, type BlockId } from "./catalog.js";
import { neighboursOf, laneBetween, warpSeconds } from "./galaxy.js";
import { planetAt, type Planet } from "./universe.js";
import { fieldCentre } from "./surface.js";
import { basesInReach } from "./inventory.js";
import { tradeBase, canTrade, rowTakes, standingOf, npcBaseById } from "./trade.js";
import { isNpcBase } from "./npc.js";
import { dronesOf, orderPlaces, placeName, orderLine, droneStatus } from "./drones.js";
import { crewOf } from "./crew.js";
import { learn } from "./research.js";
import { goalsFor } from "./goals.js";
import { canDeliver, paysText } from "./jobs.js";
import { roleOf } from "./access.js";
import { needsRepair, hazardReport, hazardOfPlanet, hazardNote } from "./hazard.js";
import { wrecksOf, wreckById, wreckInReach, ownWrecks, canRecover, canSalvage, canAbandon } from "./wreck.js";
// Every message a tool sends crosses the same boundary as a socket's (sim/inbound.ts) on its way to act().
import { actChecked as act } from "./inbound.js";
import {
  galaxy, sectorOf, bodiesOf, planetById, structureById, nearbyStructures, structureOrigin, layoutOf, fieldsLeft, faceOf, cargoOf, cargoToUnload, shipCap, cargoRoom, sectorIndexOfStructure,
  log, canGo, canLand, canLaunch, canDock, canUndock, canScoop, canHaul, canFound, canBuildExtractor, hasComputer, thrustReason, PIECE_COLORS, type WorldState, type Ship, type ShipMessage, type Structure,
} from "./world.js";
import { homePlanet, landingSite } from "./home.js";

// cheat: the console tool ran a cheat; the line the world is told (sim/console.ts).
export type ToolResult = { ok: boolean; text: string; data?: unknown; broadcast?: boolean; cheat?: string };
// What the world gives the tools beyond the state: what the ship may see, and the chat relay
// (server/coop.ts lives outside the sim), which returns its refusal or null.
export type ToolEnv = { sees?: (other: Ship) => boolean; say?: (text: string) => string | null; ping?: (kind: string, id: string) => string | null };
type Schema = { type: "object"; properties: Record<string, unknown>; required?: string[] };
export type ToolDef = { name: string; title: string; description: string; inputSchema: Schema; readOnly: boolean };

const WORLD = { type: "string", description: "World id, as in https://exospace.fyi/w/<id>. Default home." };
const props = (p: Record<string, unknown> = {}): Record<string, unknown> => ({ world: WORLD, ...p });

// The tool list tools/list returns. The text is what an agent reads to decide; keep it plain.
export const AGENT_TOOLS: ToolDef[] = [
  { name: "look", title: "Look", readOnly: true, description: "Your agent ship's situation: where it is, its order and progress, cargo and room, the bases in reach and their pools, the bodies of this sector nearest first, ore fields in range on a surface, other ships in sight, every action with the reason it cannot run now, and the next goal. Call it first and after each action.", inputSchema: { type: "object", properties: props() } },
  { name: "map", title: "Map", readOnly: true, description: "The sector: star, planets and moons with their types, the home planet and its landing site, every base, and the warp lanes to neighbouring sectors with their travel times.", inputSchema: { type: "object", properties: props() } },
  { name: "fly_to", title: "Fly to", readOnly: false, description: "Order the autopilot to a planet or moon (id or name), 'home' (back to the home planet's landing site), a base (id or name) or a neighbouring sector (name or index, warps along the lane). Every flight needs a Thruster and Carbon; a new ship is a rover that only drives. The flight takes time; call look to follow it. Arrival holds in the planet's space; then land.", inputSchema: { type: "object", properties: props({ target: { type: "string" } }), required: ["target"] } },
  { name: "land", title: "Land", readOnly: false, description: "Descend to the surface of the planet you hold at, or land on a moon or an orbital base's pad in this space (target: id or name).", inputSchema: { type: "object", properties: props({ target: { type: "string" } }) } },
  { name: "launch", title: "Launch", readOnly: false, description: "Lift off a surface back to the planet's space.", inputSchema: { type: "object", properties: props() } },
  { name: "dock", title: "Dock", readOnly: false, description: "Set down on a free pad of an orbit base here. Setting down unloads the cargo into the base's pool.", inputSchema: { type: "object", properties: props() } },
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
  { name: "ping", title: "Ping", readOnly: false, description: "Mark a thing on every player's screen for 30 s in your colour: a planet or moon, 'home', a base, or a ship (id or name); default your own ship. One a second.", inputSchema: { type: "object", properties: props({ target: { type: "string" } }) } },
  { name: "away_log", title: "Away log", readOnly: true, description: "The world's log, newest last: who did what, discoveries, welds, arrivals.", inputSchema: { type: "object", properties: props({ lines: { type: "integer", minimum: 1, maximum: K.LOG_CAP } }) } },
];
export const TOOL_NAMES = new Set(AGENT_TOOLS.map((t) => t.name));

// The agent ship's name for a handle (plan 53): the handle with -AI.
export const agentShipName = (handle: string) => `${handle}-AI`;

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
    fly_to: ship.warp ? "IN THE LANE" : null,
    land: canLand(state, ship),
    launch: canLaunch(state, ship),
    dock: canDock(state, ship),
    undock: canUndock(state, ship),
    mine: surface ? canScoop(state, ship, surface.id) : canScoop(state, ship),
    haul: canHaul(state, ship),
    found_base: canFound(state, ship),
    build_extractor: canBuildExtractor(state, ship),
    build: nearbyStructures(state, ship).length ? null : "NO BASE IN REACH (BUILD ON YOUR SHIP WITH structure: ship)",
    repair: damagedOf(state, ship).length ? null : "NOTHING TO REPAIR",
    recover: canRecover(state, ship, wreckInReach(state, ship)),
    salvage: canSalvage(state, ship, wreckInReach(state, ship)),
    abandon: canAbandon(state, ship),
  };
}

// One line on what to do next, from the situation: the first-hour loop of mine, haul, build.
function goalOf(state: WorldState, ship: Ship, a: Record<string, string | null>): string {
  if (ship.warp) return "Wait for the warp to end, then look.";
  if (ship.order) return `Your ${ship.order.kind} order is under way (${ship.order.exe}). Look again in a few seconds.`;
  const room = cargoRoom(ship), carried = cargoToUnload(ship);
  const flies = !thrustReason(state, ship);
  if (room <= 0) return a.haul ? `Cargo full: ${a.haul === "FOUND A BASE TO HAUL TO" ? "found a base (found_base) and unload there" : a.haul.toLowerCase()}.` : "Cargo full: haul it to your base, where the crew builds from the pool.";
  if (ship.surface && !flies) return a.mine ? `${a.mine}. Your rover only drives: weld a Flight engine on your ship (build, structure: ship) and carry Carbon to fly.` : "Mine a field here (mine); the Kit smelts it. Weld a Flight engine on your ship to fly.";
  if (ship.surface) return a.mine ? `${a.mine}. Launch and fly to another planet.` : "Mine a field here (mine), then haul.";
  if (ship.holding) return a.land ? a.land : "Land to reach the ore fields, then mine.";
  if (carried > 0) return a.haul ? a.haul : "Haul to unload at your base.";
  return "Fly to the nearest planet (fly_to), land, mine, then haul to your base.";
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
  return { id: s.id, name: s.name, planet: s.planet, plane: s.plane, by: s.by, role: roleOf(s, ship), computer: hasComputer(s), welded: s.pieces.filter((q) => q.welded).length, frames: s.pieces.filter((q) => !q.welded).length, pool: itemsList(s.items) };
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

function look(state: WorldState, ship: Ship, sees: (other: Ship) => boolean = (o) => o.online): ToolResult {
  const actions = actionsOf(state, ship), g = galaxy(state);
  const data = {
    t: round(state.t),
    ship: {
      id: ship.id, name: ship.name, crew: crewOf(state, ship.id)?.name ?? null, data: crewOf(state, ship.id)?.data ?? 0, where: whereOf(state, ship), sector: { index: ship.sectorIndex, name: g.sectors[ship.sectorIndex]?.name },
      order: ship.order ? { kind: ship.order.kind, target: ship.order.target, field: ship.order.field, exe: ship.order.exe } : null,
      // carried counts the fuel too; unloadable leaves out the fuel reserve a haul keeps.
      cargo: itemsList(ship.items), carried: cargoOf(ship), unloadable: cargoToUnload(ship), capacity: shipCap(ship),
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

const NOW = new Set(["land", "dock", "undock", "found", "extractor", "place", "weld", "remove", "unloadall", "trade", "drone", "standing", "job", "repair", "recover", "salvage", "abandon"]);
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
  return why ? { ok: false, text: why, data: { data: crew.data } } : { ok: true, text: `Learned ${blockOf(block).name}; ${crew.data} Data left`, data: { data: crew.data, known: crew.known }, broadcast: true };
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
  if (t.kind === "sector") return send(state, ship, { type: "order", kind: "warp", target: String(t.index) }, `Warping to sector ${t.index}`);
  if (t.kind === "base") {
    const why = canGo(state, ship, { kind: "structure", id: t.s.id });
    if (why) return { ok: false, text: why };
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

// An agent acts as a member of the bases its player is a member of (plan 53, Proposed 2): before
// each call its role at every base mirrors its player's ship's, the owner's as crew. A base the
// agent ship founded itself is its own and is left alone.
export function mirrorAccess(state: WorldState, playerId: string, agent: Ship): void {
  for (const s of state.structures) {
    const a = s.access;
    if (!a || a.crew === agent.crew?.crewId) continue;
    const role = a.members[playerId]?.role ?? null, had = a.members[agent.id]?.role ?? null;
    if (role === had) continue;
    if (role) a.members[agent.id] = { name: agent.name, role }; else delete a.members[agent.id];
    log(state, role ? `${agent.name} joined ${s.name} as ${role}, as its player's agent` : `${agent.name} left ${s.name} with its player`);
  }
}

// One tool call on the agent's ship. Unknown tools are the caller's to refuse; here they are a failure.
export function runTool(state: WorldState, ship: Ship, tool: string, args: Record<string, unknown> = {}, env: ToolEnv = {}): ToolResult {
  switch (tool) {
    case "look": return look(state, ship, env.sees);
    case "transfer": return transfer(state, ship, args);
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
    case "fly_to": return flyTo(state, ship, args);
    case "land": return land(state, ship, args);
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
