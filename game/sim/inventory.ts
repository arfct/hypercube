// Inventory management (plan 32, the sheet): moving items between your ship's cargo and a base in
// reach, jettisoning cargo into a planet's space as loose ore, the two shortcuts (unload all, load
// for a build), and what each machine is waiting on. Validators return the refusal the server
// sends, or null; the client's sheet greys its buttons with the same strings.
import { ALCHEMY_ONLY, itemOf, blockOf, isBlockId, machineOf, RAW_ORDER, FIXED_BATCHES, RECIPES, LAB_RESERVE, CONDENSER_SECONDS } from "./catalog.js";
import { addItem, takeItem, totalOf, roomIn, countIn, structureCapacity, planBatch, openReach, fuelShortOf, type Items, type Dest } from "./economy.js";
import { dockedStructure, nearStructure, structureById, shipCap, fuelReserve, unload, cargoToUnload, planetById, hasComputer, reachOf, allowOf, kitWants, researched, type WorldState, type Ship, type Structure, type Piece } from "./world.js";
import { crewById } from "./crew.js";
import { planetAt } from "./universe.js";
import { takeRefusal, dockRefusal, mayTake } from "./access.js";
import { isNpcBase } from "./npc.js";
import * as K from "./constants.js";

// A count to move: a whole number of at least one, or "all".
export type Amount = number | "all";
export type InventoryMessage =
  | { type: "transfer"; structure: string; item: string; n: Amount; to: "base" | "ship" }
  | { type: "jettison"; item: string; n: Amount }
  | { type: "unloadall"; structure: string }
  | { type: "loadfor"; structure: string; block: string; n?: number }
  // structure: the ship's own id for its cargo, else a base in reach.
  | { type: "process"; structure: string; item: string; on: boolean };

const up = (s: string) => s.toUpperCase();

// The bases whose pool the sheet shows beside the cargo: the one docked at first, then any in reach.
export function basesInReach(state: WorldState, ship: Ship): Structure[] {
  const docked = dockedStructure(state, ship), out: Structure[] = docked ? [docked] : [];
  for (const s of state.structures) if (s !== docked && nearStructure(state, ship, s)) out.push(s);
  return out;
}
function baseInReach(state: WorldState, ship: Ship, id: string): Structure | string {
  const s = structureById(state, id);
  if (!s) return "NO SUCH BASE";
  if (!basesInReach(state, ship).includes(s)) return `${up(s.name)} IS OUT OF REACH`;
  // An NPC base's goods move only through its trade rows (sim/trade.ts), never as a transfer.
  return isNpcBase(s) ? `USE TRADE AT ${up(s.name)}` : s;
}
// The sheet's note under a base's name: why its pool's take buttons are all grey, or null.
export function poolNote(s: Structure, ship: Ship): string | null {
  if (isNpcBase(s)) return "GOODS FOR GOODS: USE TRADE";
  return mayTake(s, ship) ? null : "VISITOR: YOU MAY GIVE, ONLY CREW TAKE";
}
// What the ship may give away of an item: its count, less the reserve a ship keeps of each fuel it burns.
export function movableFromShip(ship: Ship, item: string): number {
  return Math.max(0, (ship.items[item] || 0) - fuelReserve(ship, item));
}
function amountOf(n: unknown): number | null {
  if (n === "all") return Infinity;
  return typeof n === "number" && Number.isInteger(n) && n >= 1 ? n : null;
}

// How many of an item a transfer would move now, or the reason it moves none.
export function transferCount(state: WorldState, ship: Ship, structure: string, item: string, n: Amount, to: "base" | "ship"): number | string {
  if (ship.warp) return "IN THE LANE";
  if (!itemOf(item)) return "NO SUCH ITEM";
  const want = amountOf(n);
  if (want === null) return "BAD AMOUNT";
  const s = baseInReach(state, ship, structure);
  if (typeof s === "string") return s;
  if (to === "base") {
    // Giving to a pool is anyone's who may dock there; taking is crew's (plan 23, sim/access.ts).
    { const why = dockRefusal(s, ship); if (why) return why; }
    const have = movableFromShip(ship, item);
    if (have <= 0) return ship.items[item] ? "KEEPING THE FUEL RESERVE" : `NO ${up(item)} ABOARD`;
    const room = roomIn(s.items, structureCapacity(s));
    if (room <= 0) return `${up(s.name)} IS FULL`;
    return Math.min(want, have, room);
  }
  if (to !== "ship") return "BAD DIRECTION";
  { const why = takeRefusal(s, ship); if (why) return why; }
  const have = s.items[item] || 0;
  if (have <= 0) return `NO ${up(item)} AT ${up(s.name)}`;
  const room = roomIn(ship.items, shipCap(ship));
  if (room <= 0) return "CARGO FULL";
  return Math.min(want, have, room);
}
export function transfer(state: WorldState, ship: Ship, structure: string, item: string, n: Amount, to: "base" | "ship"): string | null {
  const k = transferCount(state, ship, structure, item, n, to);
  if (typeof k === "string") return k;
  const s = structureById(state, structure)!;
  const [from, into] = to === "base" ? [ship.items, s.items] : [s.items, ship.items];
  addItem(into, item, takeItem(from, item, k));
  return null;
}

// How far past the scoop radius jettisoned ore starts, in scoop radii from the ship.
export const JETTISON_OUT = 1.5;
// Jettison: cargo let go in a planet's space becomes loose ore there, drifting out from where the
// ship is like an Extractor's spill, which any ship can scoop. Nowhere else has loose ore. On a
// surface it is dumped and lost (plan 22): a rover that cannot fly is never stuck with a full hold.
export function jettisonCount(state: WorldState, ship: Ship, item: string, n: Amount): number | string {
  if (ship.warp) return "IN THE LANE";
  if (!itemOf(item)) return "NO SUCH ITEM";
  const want = amountOf(n);
  if (want === null) return "BAD AMOUNT";
  if (ship.pad) return ship.surface ? "DRIVE OFF TO JETTISON" : "UNDOCK TO JETTISON";
  if (ship.surface) { const have = movableFromShip(ship, item); return have > 0 ? Math.min(want, have) : ship.items[item] ? "KEEPING THE FUEL RESERVE" : `NO ${up(item)} ABOARD`; }
  if (!ship.holding || !planetById(state, ship.holding)) return "JETTISON IN A PLANET'S SPACE";
  const have = movableFromShip(ship, item);
  if (have <= 0) return ship.items[item] ? "KEEPING THE FUEL RESERVE" : `NO ${up(item)} ABOARD`;
  const loose = state.ore.filter((o) => o.planet === ship.holding).length, room = K.ORE_CHUNK_CAP - loose;
  if (room <= 0) return "TOO MUCH LOOSE ORE HERE";
  return Math.min(want, have, room);
}
export function jettison(state: WorldState, ship: Ship, item: string, n: Amount): string | null {
  const k = jettisonCount(state, ship, item, n);
  if (typeof k === "string") return k;
  if (ship.surface) { takeItem(ship.items, item, k); return null; }
  const p = planetById(state, ship.holding)!, { pos } = planetAt(p, state.t);
  const a = Math.atan2(ship.y - pos.y, ship.x - pos.x), r = Math.hypot(ship.x - pos.x, ship.y - pos.y);
  takeItem(ship.items, item, k);
  // Let go just outside the scoop radius on the far side from the planet, so the ship does not
  // scoop it straight back, and spread along the orbit a little so the chunks read as several.
  const r0 = r + K.SCOOP_RADIUS * JETTISON_OUT;
  for (let i = 0; i < k; i++) state.ore.push({ id: `o${state.nextId++}`, planet: p.id, angle: a + ((i - (k - 1) / 2) * K.SCOOP_RADIUS * 0.3) / r0, r0, born: state.t, kind: item, jettisoned: true });
  return null;
}

// Unload all: everything but the fuel reserve, up to the base's room, into a base in reach.
export function canUnloadAll(state: WorldState, ship: Ship, structure: string): string | null {
  if (ship.warp) return "IN THE LANE";
  const s = baseInReach(state, ship, structure);
  if (typeof s === "string") return s;
  { const why = dockRefusal(s, ship); if (why) return why; }
  if (cargoToUnload(ship) <= 0) return "CARGO EMPTY";
  return roomIn(s.items, structureCapacity(s)) <= 0 ? `${up(s.name)} IS FULL` : null;
}
export function unloadAll(state: WorldState, ship: Ship, structure: string): string | null {
  const why = canUnloadAll(state, ship, structure);
  if (why) return why;
  unload(ship, structureById(state, structure)!);
  return null;
}

// Load for a build: take from a base in reach what the cargo lacks of n of a block's cost, so the
// ship carries a build's materials to a frame away from any pool. All of it, or nothing.
export function loadNeeds(state: WorldState, ship: Ship, structure: string, block: string, n = 1): Items | string {
  if (ship.warp) return "IN THE LANE";
  if (!isBlockId(block)) return "NO SUCH BLOCK";
  if (!Number.isInteger(n) || n < 1 || n > 99) return "BAD AMOUNT";
  const s = baseInReach(state, ship, structure);
  if (typeof s === "string") return s;
  { const why = takeRefusal(s, ship); if (why) return why; }
  const need: Items = {};
  for (const [item, c] of Object.entries(blockOf(block).cost)) {
    const short = c * n - (ship.items[item] || 0);
    if (short <= 0) continue;
    if ((s.items[item] || 0) < short) return `NEED ${short} ${up(item)}, ${up(s.name)} HAS ${s.items[item] || 0}`;
    need[item] = short;
  }
  const total = totalOf(need);
  if (total === 0) return "ALREADY ABOARD";
  const room = roomIn(ship.items, shipCap(ship));
  return total > room ? `NEEDS ROOM FOR ${total}, CARGO HAS ${room}` : need;
}
export function loadFor(state: WorldState, ship: Ship, structure: string, block: string, n = 1): string | null {
  const need = loadNeeds(state, ship, structure, block, n);
  if (typeof need === "string") return need;
  const s = structureById(state, structure)!;
  for (const [item, k] of Object.entries(need)) addItem(ship.items, item, takeItem(s.items, item, k));
  return null;
}

// The process switch on an inventory's row (issue #274): whether a refiner may take that raw from that
// inventory. Off until someone turns it on. Only a raw some refiner takes has one; a lab makes nothing
// until a recipe is set on it, so its inputs need no second switch.
const PROCESSED = new Set(RAW_ORDER.filter((r) => itemOf(r)?.refinesTo && !ALCHEMY_ONLY.includes(r)));
export function canProcess(item: string): boolean { return PROCESSED.has(item); }
export function processOn(owner: Structure | Ship, item: string): boolean { return !!owner.process?.includes(item); }
// The inventory a switch is on, or why this ship may not set it: its own cargo, or the pool of a base it may take from.
function processOwner(state: WorldState, ship: Ship, structure: string): Structure | Ship | string {
  if (structure === ship.id) return ship;
  if (ship.warp) return "IN THE LANE";
  const s = baseInReach(state, ship, structure);
  return typeof s === "string" ? s : takeRefusal(s, ship) ?? s;
}
export function processReason(state: WorldState, ship: Ship, structure: string, item: string): string | null {
  if (!itemOf(item)) return "NO SUCH ITEM";
  if (!canProcess(item)) return `NO MACHINE REFINES ${up(item)}`;
  const o = processOwner(state, ship, structure);
  return typeof o === "string" ? o : null;
}
export function setProcess(state: WorldState, ship: Ship, structure: string, item: string, on: boolean): string | null {
  const why = processReason(state, ship, structure, item);
  if (why) return why;
  const o = processOwner(state, ship, structure) as Structure | Ship, set = (o.process ?? []).filter((k) => k !== item);
  if (on) set.push(item);
  if (set.length) o.process = set; else delete o.process;
  return null;
}

// What a machine is doing, or what it waits on (plan 46: machines take from their reach on their own).
// state: running, paused, halted (no Computer), dark (no Power), full (output has no room),
// waiting (inputs short), stocked (a lab at its reserve of every recipe set on it), unset (a lab with no recipe set),
// idle (a Crucible with nothing waiting on what it makes, plan 72 Decision 2a).
// needs: what it waits on, as items and batch sizes; a refiner's are the raws its crew has found (plan 72, Proposed 8).
// off (a refiner with a batch of a raw in reach whose process switch is off, issue #274).
// could: an idle Crucible's, the names of what it could make from its reach now.
export type MachineStatus = { state: "running" | "paused" | "halted" | "dark" | "full" | "waiting" | "stocked" | "unset" | "idle" | "off"; text: string; needs: [string, number][]; could?: string[] };
export const KIT_IDLE = "IDLE: NOTHING WAITS ON IT";
// Whether a grid's crew has found an item: a ship's crew by researched (its firsts and what it holds); a base's by
// its crew's firsts and its pool.
function foundBy(state: WorldState, owner: Structure | Ship, name: string): boolean {
  if (!("foundedAt" in owner)) return researched(state, owner as Ship, name);
  return (owner.items[name] ?? 0) > 0 || !!crewById(state, owner.access?.crew)?.firsts?.includes(name);
}
// A machine's reach and outputs: a base's pool; a ship's cargo, then the pool it is docked at.
export function machineGrid(state: WorldState, owner: Structure | Ship): { reach: Items[]; allow: string[][]; outs: Dest[]; halted: boolean } {
  if ("pieces" in owner && "foundedAt" in owner) return { reach: [owner.items], allow: [owner.process ?? []], outs: [{ items: owner.items, cap: structureCapacity(owner) }], halted: !hasComputer(owner) };
  const ship = owner as Ship, s = dockedStructure(state, ship), cargo = { items: ship.items, cap: shipCap(ship) };
  return { reach: reachOf(ship, s), allow: allowOf(ship, s), outs: s ? [cargo, { items: s.items, cap: structureCapacity(s) }] : [cargo], halted: false };
}
// A lab's recipes as its picker shows them (plan 64): each with whether it is set on this machine,
// how many are in reach, the reserve it makes up to, and which inputs are missing from reach.
export type RecipeRow = { name: string; inputs: [string, string]; on: boolean; have: number; upTo: number; missing: string[] };
export function recipeRows(state: WorldState, owner: Structure | Ship, q: Piece): RecipeRow[] {
  const m = machineOf(q.block);
  if (!m || m.kind !== "lab" || !q.welded) return [];
  const g = machineGrid(state, owner);
  return RECIPES.filter((c) => c.machines.includes(m.id)).map((c) => ({ name: c.name, inputs: c.inputs, on: !!q.recipes?.includes(c.name), have: countIn(g.reach, c.name), upTo: LAB_RESERVE, missing: c.inputs.filter((i) => countIn(g.reach, i) < 1) }));
}
export function machineStatus(state: WorldState, owner: Structure | Ship, q: Piece): MachineStatus | null {
  const m = machineOf(q.block);
  if (!m || !q.welded) return null;
  const g = machineGrid(state, owner);
  if (q.paused) return { state: "paused", text: "PAUSED", needs: [] };
  if (g.halted) return { state: "halted", text: "NO COMPUTER", needs: [] };
  if (q.batch && q.batch.left > 1e-9) return q.dark ? { state: "dark", text: "NO POWER", needs: [] } : { state: "running", text: `MAKING ${q.batch.n} ${up(q.batch.out)} ${Math.ceil(q.batch.left)}S`, needs: [] };
  if (q.batch) return { state: "full", text: `OUTPUT FULL: ${q.batch.n} ${up(q.batch.out)} WAITS`, needs: [] };
  // A ship's Crucible refines only what something waits on (plan 72, Decision 2a).
  const wants = m.id === "kit" && !("foundedAt" in owner) ? kitWants(state, owner as Ship) : null;
  if (planBatch(m, g.reach, g.outs, fuelShortOf(m, { reach: g.reach, pieces: owner.pieces }), q.recipes, wants, g.allow)) return q.dark ? { state: "dark", text: "NO POWER", needs: [] } : { state: "running", text: "STARTING", needs: [] };
  if (m.kind === "refiner") {
    const takes = RAW_ORDER.filter((raw) => itemOf(raw)!.refinesTo && (!m.takes || m.takes.includes(raw)) && !ALCHEMY_ONLY.includes(raw));
    const batch = (raw: string) => (FIXED_BATCHES[raw] ?? { in: m.batchIn }).in, held = takes.filter((raw) => countIn(g.reach, raw) >= batch(raw)), ready = held.filter((raw) => countIn(openReach(g.reach, g.allow, raw), raw) >= batch(raw));
    const offText = (raws: string[]) => ({ state: "off" as const, text: `${up(raws[0])}${raws.length > 1 ? ` AND ${raws.length - 1} MORE` : ""}: PROCESSING IS OFF`, needs: [] });
    if (wants) {
      const asked = takes.filter((raw) => (wants[itemOf(raw)!.refinesTo!] || 0) > 0);
      // Nothing it makes is waited on: idle, with what it could make from its reach, names only.
      if (!asked.length) return { state: "idle", text: KIT_IDLE, needs: [], could: [...new Set(held.map((raw) => itemOf(raw)!.refinesTo!))] };
      if (asked.some((raw) => ready.includes(raw))) return { state: "full", text: "OUTPUT FULL", needs: [] };
      const off = asked.filter((raw) => held.includes(raw));
      if (off.length) return offText(off);
      const known = asked.filter((raw) => foundBy(state, owner, raw)), first = known[0] ?? asked[0];
      return { state: "waiting", text: `WAITING ON ${up(first)} FOR ${up(itemOf(first)!.refinesTo!)}`, needs: known.map((raw) => [raw, batch(raw)] as [string, number]) };
    }
    if (ready.length) return { state: "full", text: "OUTPUT FULL", needs: [] };
    if (held.length) return offText(held);
    return { state: "waiting", text: `WAITING ON ${m.batchIn} OF ANY RAW IT TAKES`, needs: takes.filter((raw) => foundBy(state, owner, raw)).map((raw) => [raw, batch(raw)] as [string, number]) };
  }
  // A lab makes only the recipes set on it (plan 64): with none set it says so.
  const set = RECIPES.filter((c) => c.machines.includes(m.id) && q.recipes?.includes(c.name));
  if (!set.length) return { state: "unset", text: "NO RECIPE SET", needs: [] };
  const open = set.filter((c) => countIn(g.reach, c.name) < LAB_RESERVE);
  if (!open.length) return { state: "stocked", text: `STOCKED: ${LAB_RESERVE} OF ${set.length === 1 ? up(set[0].name) : "EACH"}`, needs: [] };
  const missing = open.map((c) => ({ c, miss: c.inputs.filter((i) => countIn(g.reach, i) < 1) }));
  if (missing.some((x) => !x.miss.length)) return { state: "full", text: "OUTPUT FULL", needs: [] };
  // The composite nearest to starting names what is missing: one input short before two.
  missing.sort((a, b) => a.miss.length - b.miss.length);
  const best = missing[0];
  return { state: "waiting", text: `WAITING ON ${best.miss.map(up).join(" AND ")} FOR ${up(best.c.name)}`, needs: best.miss.map((i) => [i, 1]) };
}

// How far a producing block is through its current cycle (issue #184's progress bar), 0 to 1: a
// machine's batch against its machine's seconds, a Condenser's accumulator against its 60 s; null
// with no batch under way. Read from state the sim already keeps.
export function machineProgress(q: Piece): number | null {
  if (q.block === "condenser") return q.acc == null ? null : Math.max(0, Math.min(1, q.acc / CONDENSER_SECONDS));
  const m = machineOf(q.block);
  if (!m || !q.batch || m.seconds <= 0) return null;
  return Math.max(0, Math.min(1, 1 - q.batch.left / m.seconds));
}
// What a machine makes as inputs and output (the inspect panel's icon + icon -> icon): the batch
// under way, else a lab's first set recipe; a refiner's input is the raw that refines to its output
// among those it takes. null when it is making nothing and has no recipe set.
export function machineRecipe(q: Piece): { inputs: string[]; out: string } | null {
  const m = machineOf(q.block);
  if (!m) return null;
  const out = q.batch?.out ?? (m.kind === "lab" ? q.recipes?.[0] : undefined);
  if (!out) return null;
  const lab = RECIPES.find((c) => c.name === out && c.machines.includes(m.id));
  if (lab) return { inputs: [...lab.inputs], out };
  const raw = RAW_ORDER.find((r) => itemOf(r)?.refinesTo === out && (!m.takes || m.takes.includes(r)));
  return { inputs: raw ? [raw] : [], out };
}

export function actInventory(state: WorldState, ship: Ship, msg: InventoryMessage): string | null {
  const str = (s: unknown) => (typeof s === "string" ? s : "");
  switch (msg.type) {
    case "transfer": return transfer(state, ship, str(msg.structure), str(msg.item), msg.n, msg.to);
    case "jettison": return jettison(state, ship, str(msg.item), msg.n);
    case "unloadall": return unloadAll(state, ship, str(msg.structure));
    case "loadfor": return loadFor(state, ship, str(msg.structure), str(msg.block), msg.n ?? 1);
    case "process": return setProcess(state, ship, str(msg.structure), str(msg.item), msg.on === true);
  }
  return null;
}
