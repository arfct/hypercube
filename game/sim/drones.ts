// Drones and standing haul orders (plan 17, v1 as built). A drone is an entity owned by a base,
// built at the base's Computer for a cost; it runs one haul order on the day clock: wait at the
// source until it holds the threshold, load up to the drone's capacity, fly to the destination,
// unload, fly back, repeat. The source is a base's pool or the loose ore an Extractor spills at its
// planet; the destination is a base or the hub, in the same sector. The order is data on the drone,
// so it outlasts every session, and the fast-forward runs it on the economy's steps.
//
// The gate (plan 50): a Core Mk.1 base runs one drone on one-trip orders only, re-armed by hand; Mk.2
// runs standing orders and one drone; Mk.3 several. The tier is coreTier() from cores.ts: the welded
// Computer's tier, Mk.1 while it is dark.

import * as K from "./constants.js";
import { planetAt, type Vec } from "./universe.js";
import { addItem, takeItem, totalOf, roomIn, structureCapacity, costShortfall, spendCost, type Items } from "./economy.js";
import { coreTier } from "./cores.js";
import { isNpcBase } from "./npc.js";
import { log, structureById, structureOrigin, planetById, sectorIndexOfStructure, sectorIndexOfPlanet, extractorAt, hasComputer, canEdit, buildReach, formatDuration, type WorldState, type Ship, type Structure } from "./world.js";

export type DroneOrder = {
  from: string;            // a structure id, or "ore:<planet id>" for the loose ore of the Extractor there
  to: string;              // a structure id (a base or the hub)
  item: string | null;     // one kind, or null for every kind the source holds
  threshold: number;       // start a trip when the source holds this many
  standing: boolean;       // repeat (Core Mk.2); a one-trip order (Mk.1) disarms after its trip
  armed: boolean;          // a one-trip order waiting to run, or any standing order
  cancelled?: boolean;     // cancelled mid-trip: the load is delivered, then the order ends
};
export type DronePhase = "idle" | "waiting" | "outbound" | "loading" | "flying" | "unloading" | "returning" | "blocked";
export type Drone = {
  id: string; name: string; base: string;
  order: DroneOrder | null;
  phase: DronePhase; reason: string | null; since: number;
  at: string;              // where it is, or the leg's start while flying
  dest: string;            // the leg's end (equal to at when not flying)
  t0: number; t1: number;  // the current phase's start and end
  items: Items; trips: number; moved: number;
};

// Every number is a proposal until a playthrough (plan 17).
export const DRONE_CAP = 10;
export const DRONE_SPEED = 400;           // sim units a second: trips between bodies take minutes
export const DRONE_DOCK_SECONDS = 10;      // to load or to unload
export const DRONE_COST: Record<string, number> = { "Aluminum ingot": 3, Ceramic: 1, Glass: 1 };
const NAMES = ["KITE", "WREN", "TERN", "SWIFT", "MOTH", "GNAT", "HERON", "LARK", "FINCH", "ROOK", "PIPIT", "DART"];

// ---- the gate (plan 50's tiers) ----

export function droneLimit(tier: number): number { return tier >= 3 ? 4 : 1; }
export function standingAllowed(tier: number): boolean { return tier >= 2; }

// ---- reading the world ----

export function dronesOf(state: WorldState, baseId: string): Drone[] { return (state.drones ?? []).filter((d) => d.base === baseId); }
export function droneById(state: WorldState, id: string): Drone | undefined { return (state.drones ?? []).find((d) => d.id === id); }
const orePlanet = (ref: string) => (ref.startsWith("ore:") ? ref.slice(4) : null);

// A place's name for the log and the panel.
export function placeName(state: WorldState, ref: string): string {
  const p = orePlanet(ref);
  if (p) return `${planetById(state, p)?.name.toUpperCase() ?? "?"} EXTRACTOR`;
  return structureById(state, ref)?.name ?? "?";
}
function placeSector(state: WorldState, ref: string): number | null {
  const p = orePlanet(ref);
  if (p) return planetById(state, p) ? sectorIndexOfPlanet(state, p) : null;
  const s = structureById(state, ref);
  return s ? sectorIndexOfStructure(state, s) : null;
}
// A place's point in its sector's space: a base in space at its grid's centre, a surface base and an
// Extractor's ore at their planet.
export function placePoint(state: WorldState, ref: string, t = state.t): Vec | null {
  const p = orePlanet(ref);
  if (p) { const b = planetById(state, p); return b ? planetAt(b, t).pos : null; }
  const s = structureById(state, ref);
  if (!s) return null;
  if (s.plane === "surface") { const b = planetById(state, s.planet); return b ? planetAt(b, t).pos : null; }
  const o = structureOrigin(state, s, t), half = (K.STRUCTURE_CELLS / 2) * K.SPACE_CELL_UNITS;
  return { x: o.x + half, y: o.y + half };
}
// Where a drone is at a time, in its sector, and the sector's index.
export function dronePos(state: WorldState, d: Drone, t = state.t): { pos: Vec; sector: number } | null {
  const a = placePoint(state, d.at, t), sector = placeSector(state, d.at);
  if (!a || sector === null) return null;
  if (d.at === d.dest || !(d.phase === "outbound" || d.phase === "flying" || d.phase === "returning")) return { pos: a, sector };
  const b = placePoint(state, d.dest, t);
  if (!b) return { pos: a, sector };
  const k = Math.max(0, Math.min(1, (t - d.t0) / Math.max(1e-6, d.t1 - d.t0)));
  return { pos: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, sector };
}
// What the source holds of the order's items now.
export function sourceCount(state: WorldState, o: DroneOrder): number | null {
  const p = orePlanet(o.from);
  if (p) {
    if (!extractorAt(state, p)?.piece.welded) return null;
    return state.ore.filter((c) => c.planet === p && (!o.item || (c.kind ?? "Regolith") === o.item)).length;
  }
  const s = structureById(state, o.from);
  if (!s) return null;
  return o.item ? s.items[o.item] || 0 : totalOf(s.items);
}
// The places an order can name from a base: every base and Extractor in the base's sector.
export function orderPlaces(state: WorldState, baseId: string): { from: string[]; to: string[] } {
  const base = structureById(state, baseId);
  if (!base) return { from: [], to: [] };
  // NPC bases are not a crew's pool: trade with them is plan 33's, not a haul.
  const sector = sectorIndexOfStructure(state, base), ours = state.structures.filter((s) => sectorIndexOfStructure(state, s) === sector && !isNpcBase(s));
  const bases = ours.map((s) => s.id);
  const ores = ours.filter((s) => s.planet)
    .map((s) => s.planet!).filter((p, i, a) => a.indexOf(p) === i && !!extractorAt(state, p)).map((p) => `ore:${p}`);
  return { from: [...ores, ...bases], to: bases };
}
// The order's line: `HAUL HUB -> KITE BASE, 10 ALUMINUM INGOT`.
export function orderLine(state: WorldState, o: DroneOrder): string {
  return `${placeName(state, o.from)} -> ${placeName(state, o.to)}, ${o.threshold} ${(o.item ?? "any").toUpperCase()}`;
}
// What the drone is doing, for the panel: WAIT 4/10, FLYING 1M 20S, NO ROOM AT HUB.
export function droneStatus(state: WorldState, d: Drone, t = state.t): string {
  const left = Math.max(0, d.t1 - t);
  switch (d.phase) {
    case "idle": return d.order && !d.order.armed ? "TRIP DONE" : "NO ORDER";
    case "waiting": { const n = d.order ? sourceCount(state, d.order) : null; return n === null ? "NO SOURCE" : `WAIT ${n}/${d.order!.threshold}`; }
    case "blocked": return d.reason ?? "BLOCKED";
    case "loading": return `LOADING ${Math.ceil(left)}S`;
    case "unloading": return `UNLOADING ${Math.ceil(left)}S`;
    default: return `${d.phase === "flying" ? "TO" : "BACK TO"} ${placeName(state, d.dest)} ${formatDuration(left).toUpperCase()}`;
  }
}

// ---- messages ----

export type DroneMessage =
  | { type: "drone"; op: "found"; structure: string }
  | { type: "standing"; drone: string; order?: { from?: unknown; to?: unknown; item?: unknown; threshold?: unknown; standing?: unknown }; cancel?: boolean; run?: boolean };

function atBase(state: WorldState, ship: Ship, baseId: string): Structure | string {
  const s = structureById(state, baseId);
  if (!s) return "NO SUCH STRUCTURE";
  const why = canEdit(state, ship, baseId);
  if (why) return why;
  if (!hasComputer(s)) return "NO COMPUTER";
  return s;
}

export function canFoundDrone(state: WorldState, ship: Ship, baseId: string): string | null {
  const s = atBase(state, ship, baseId);
  if (typeof s === "string") return s;
  const tier = coreTier(s), n = dronesOf(state, s.id).length;
  if (n >= droneLimit(tier)) return tier < 3 ? "NEEDS A CORE MK.3" : `${n} DRONES ALREADY`;
  return costShortfall(buildReach(ship, s), DRONE_COST);
}
export function foundDrone(state: WorldState, ship: Ship, baseId: string): string | null {
  const why = canFoundDrone(state, ship, baseId);
  if (why) return why;
  const s = structureById(state, baseId)!;
  if (!spendCost(buildReach(ship, s), DRONE_COST)) return "CANNOT AFFORD";
  state.drones ??= [];
  const taken = new Set(state.drones.map((d) => d.name));
  const name = NAMES.find((n) => !taken.has(n)) ?? `DRONE ${state.drones.length + 1}`;
  const d: Drone = { id: `d${state.nextId++}`, name, base: s.id, order: null, phase: "idle", reason: null, since: state.t, at: s.id, dest: s.id, t0: state.t, t1: state.t, items: {}, trips: 0, moved: 0 };
  state.drones.push(d);
  log(state, `DRONE ${name} BUILT AT ${s.name}`);
  return null;
}

// Checks an order as sent; returns the order or the refusal.
export function checkOrder(state: WorldState, d: Drone, raw: NonNullable<Extract<DroneMessage, { type: "standing" }>["order"]>): DroneOrder | string {
  const base = structureById(state, d.base);
  if (!base) return "NO SUCH STRUCTURE";
  const from = typeof raw.from === "string" ? raw.from : "", to = typeof raw.to === "string" ? raw.to : "";
  const places = orderPlaces(state, d.base);
  if (!places.from.includes(from)) return "NO SOURCE";
  if (!places.to.includes(to)) return "NO DESTINATION";
  if (from === to) return "SAME PLACE";
  const item = typeof raw.item === "string" && raw.item ? raw.item : null;
  const threshold = Math.round(Number(raw.threshold));
  if (!Number.isFinite(threshold) || threshold < 1 || threshold > DRONE_CAP) return `THRESHOLD 1 TO ${DRONE_CAP}`;
  const standing = raw.standing === true;
  if (standing && !standingAllowed(coreTier(base))) return "NEEDS A CORE MK.2";
  return { from, to, item, threshold, standing, armed: true };
}

export function droneAct(state: WorldState, ship: Ship, msg: DroneMessage): string | null {
  if (msg.type === "drone") return msg.op === "found" ? foundDrone(state, ship, String(msg.structure)) : "UNKNOWN";
  const d = droneById(state, String(msg.drone));
  if (!d) return "NO SUCH DRONE";
  const base = atBase(state, ship, d.base);
  if (typeof base === "string") return base;
  if (msg.cancel) {
    if (!d.order || d.order.cancelled) return "NO ORDER";
    log(state, `DRONE ${d.name}: ORDER CANCELLED`);
    // A load aboard is delivered first; a drone carrying nothing stops where it is or flies home.
    if (totalOf(d.items) > 0) { d.order.cancelled = true; d.order.standing = false; d.order.armed = false; return null; }
    d.order = null;
    if (d.phase === "waiting" || d.phase === "blocked") setPhase(d, "idle", state.t, 0);
    return null;
  }
  if (msg.run) {
    if (!d.order) return "NO ORDER";
    if (d.order.armed) return "ALREADY RUNNING";
    d.order.armed = true;
    if (d.phase === "idle") startOrder(state, d, state.t);
    return null;
  }
  if (!msg.order) return "NO ORDER";
  const o = checkOrder(state, d, msg.order);
  if (typeof o === "string") return o;
  d.order = o;
  log(state, `DRONE ${d.name}: ${o.standing ? "STANDING" : "ONE TRIP"}, ${orderLine(state, o)}`);
  // A drone between trips takes the new order at once; one mid-trip finishes the trip first.
  if (d.phase === "idle" || d.phase === "waiting" || (d.phase === "blocked" && !totalOf(d.items))) startOrder(state, d, state.t);
  return null;
}

// ---- running orders ----

function setPhase(d: Drone, phase: DronePhase, t: number, seconds: number, reason: string | null = null): void {
  d.phase = phase; d.t0 = t; d.t1 = t + seconds; d.reason = reason;
  if (phase !== "blocked") d.since = t;
}
function legSeconds(state: WorldState, from: string, to: string, t: number): number {
  const a = placePoint(state, from, t), b = placePoint(state, to, t);
  if (!a || !b) return 0;
  return Math.hypot(b.x - a.x, b.y - a.y) / DRONE_SPEED;
}
function fly(state: WorldState, d: Drone, to: string, phase: DronePhase, t: number): void {
  d.dest = to; setPhase(d, phase, t, legSeconds(state, d.at, to, t));
}
function startOrder(state: WorldState, d: Drone, t: number): void {
  const o = d.order;
  if (!o || !o.armed) { d.dest = d.at; setPhase(d, "idle", t, 0); return; }
  if (d.at === o.from) { d.dest = d.at; setPhase(d, "waiting", t, 0); return; }
  fly(state, d, o.from, "outbound", t);
}
// A stall, logged once when it starts (live) or tallied (away).
function block(state: WorldState, d: Drone, reason: string, t: number): void {
  if (d.phase === "blocked" && d.reason === reason) return;
  d.phase = "blocked"; d.reason = reason; d.t0 = t; d.t1 = t; d.since = t; d.dest = d.at;
  say(state, d, `DRONE ${d.name}: ${reason}`);
}

// While fastForward runs, per drone: trips and what they moved; stalls are read at the end.
let away: Map<string, { trips: number; moved: Items; route: string }> | null = null;
function say(state: WorldState, _d: Drone, line: string): void { if (!away) log(state, line); }

function load(state: WorldState, d: Drone, o: DroneOrder): number {
  const p = orePlanet(o.from);
  let n = 0;
  if (p) {
    const chunks = state.ore.filter((c) => c.planet === p && (!o.item || (c.kind ?? "Regolith") === o.item)).slice(0, DRONE_CAP);
    const ids = new Set(chunks.map((c) => c.id));
    state.ore = state.ore.filter((c) => !ids.has(c.id));
    for (const c of chunks) addItem(d.items, c.kind ?? "Regolith");
    return chunks.length;
  }
  const s = structureById(state, o.from)!;
  for (const k of o.item ? [o.item] : Object.keys(s.items)) {
    if (n >= DRONE_CAP) break;
    const got = takeItem(s.items, k, Math.min(DRONE_CAP - n, s.items[k] || 0));
    addItem(d.items, k, got); n += got;
  }
  return n;
}
function unloadInto(d: Drone, s: Structure): number {
  let moved = 0;
  for (const k of Object.keys(d.items)) {
    const n = Math.min(d.items[k], roomIn(s.items, structureCapacity(s)));
    if (n <= 0) continue;
    takeItem(d.items, k, n); addItem(s.items, k, n); moved += n;
  }
  for (const k of Object.keys(d.items)) if (!d.items[k]) delete d.items[k];
  return moved;
}

// One drone up to time t: phases that end by t advance, waits and stalls are checked at their own
// time. A drone does at most a few things a call; a long call (the fast-forward's steps) loops.
function runDrone(state: WorldState, d: Drone, t: number): void {
  for (let guard = 0; guard < 16; guard++) {
    const o = d.order;
    switch (d.phase) {
      case "idle": return;
      case "outbound": case "returning":
        if (d.t1 > t) return;
        d.at = d.dest;
        if (!o || !o.armed) { setPhase(d, "idle", d.t1, 0); return; }
        if (d.at !== o.from) { fly(state, d, o.from, "outbound", d.t1); continue; }
        setPhase(d, "waiting", d.t1, 0); continue;
      case "waiting": case "blocked": {
        const at = Math.max(d.t0, Math.min(t, state.t));
        // Carrying a load: the stall is at the destination, try the unload again.
        if (totalOf(d.items) > 0) {
          const dest = structureById(state, d.at);
          if (!dest) { block(state, d, "NO DESTINATION", at); return; }
          if (roomIn(dest.items, structureCapacity(dest)) <= 0) { block(state, d, `NO ROOM AT ${dest.name}`, at); return; }
          setPhase(d, "unloading", at, DRONE_DOCK_SECONDS); continue;
        }
        if (!o || !o.armed) { setPhase(d, "idle", at, 0); return; }
        // A standing order needs the base's Core at Mk.2 at the start of each trip; a dark Core works at Mk.1.
        const home = structureById(state, d.base);
        if (o.standing && home && !standingAllowed(coreTier(home))) { block(state, d, "NEEDS A CORE MK.2", at); return; }
        const n = sourceCount(state, o);
        if (n === null) { const name = placeName(state, o.from); block(state, d, name.startsWith("?") ? "NO SOURCE" : `NO SOURCE AT ${name}`, at); return; }
        if (n < o.threshold) { if (d.phase === "blocked") setPhase(d, "waiting", at, 0); return; }
        const dest = structureById(state, o.to);
        if (dest && roomIn(dest.items, structureCapacity(dest)) <= 0) { block(state, d, `NO ROOM AT ${dest.name}`, at); return; }
        say(state, d, `DRONE ${d.name}: THRESHOLD MET, ${n} ${(o.item ?? "items").toUpperCase()} AT ${placeName(state, o.from)}`);
        load(state, d, o);
        setPhase(d, "loading", at, DRONE_DOCK_SECONDS); continue;
      }
      case "loading":
        if (d.t1 > t) return;
        if (!o) { block(state, d, "NO ORDER", d.t1); return; }
        fly(state, d, o.to, "flying", d.t1); continue;
      case "flying":
        if (d.t1 > t) return;
        d.at = d.dest;
        { const dest = structureById(state, d.at);
          if (!dest) { block(state, d, "NO DESTINATION", d.t1); return; }
          if (roomIn(dest.items, structureCapacity(dest)) <= 0) { block(state, d, `NO ROOM AT ${dest.name}`, d.t1); return; }
          setPhase(d, "unloading", d.t1, DRONE_DOCK_SECONDS); continue; }
      case "unloading": {
        if (d.t1 > t) return;
        const dest = structureById(state, d.at);
        if (!dest) { block(state, d, "NO DESTINATION", d.t1); return; }
        const n = unloadInto(d, dest);
        const done = totalOf(d.items) === 0;
        if (n > 0 || done) { d.moved += n; if (done) d.trips++; tallyTrip(state, d, n, dest, done); }
        if (!done) { block(state, d, `NO ROOM AT ${dest.name}`, d.t1); return; }
        if (o && !o.standing) o.armed = false;
        if (o?.cancelled) d.order = null;
        if (d.order?.armed) { fly(state, d, d.order.from, "returning", d.t1); continue; }
        setPhase(d, "idle", d.t1, 0); return;
      }
    }
  }
}
function tallyTrip(state: WorldState, d: Drone, n: number, dest: Structure, done: boolean): void {
  const kinds = d.order?.item ?? "items", route = `${placeName(state, d.order?.from ?? d.base)} -> ${dest.name}`;
  if (!away) { if (n > 0) log(state, `DRONE ${d.name}: ${n} ${kinds.toUpperCase()} ${route}`); return; }
  const a = away.get(d.id) ?? { trips: 0, moved: {}, route };
  if (done) a.trips++;
  addItem(a.moved, kinds, n); away.set(d.id, a);
}

// Every drone up to time t. Called by step() each tick and by the fast-forward each economy step.
export function runDrones(state: WorldState, t: number): void {
  for (const d of state.drones ?? []) runDrone(state, d, t);
}
// Whether the fast-forward should spill an Extractor's ore step by step, so a drone serving it sees it.
export function dronesNeedSpill(state: WorldState): boolean { return (state.drones ?? []).some((d) => !!d.order && d.order.from.startsWith("ore:")); }

// The away log's drone lines (plan 17): one per drone per wake with its trips, then each stall.
export function beginDronesAway(): void { away = new Map(); }
export function endDronesAway(state: WorldState, t1: number): string[] {
  const lines: string[] = [];
  for (const d of state.drones ?? []) {
    const a = away?.get(d.id);
    if (a) lines.push(`drone ${d.name}: ${a.trips} trip${a.trips === 1 ? "" : "s"}, ${a.route}, ${Object.entries(a.moved).map(([k, n]) => `${n} ${k}`).join(", ")}`);
    if (d.phase === "blocked" && d.reason) lines.push(`drone ${d.name} waiting: ${d.reason} since ${formatDuration(t1 - d.since)}`);
  }
  away = null;
  return lines;
}

// Worlds stored before drones get an empty list.
export function migrateDrones(state: WorldState): void { if (!Array.isArray(state.drones)) state.drones = []; }
