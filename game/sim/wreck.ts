// Wrecks, the loaner and salvage (plan 40, Wrecks and the loaner; plan 22). A ship whose last
// Cockpit falls is a wreck where it is: its pieces and cargo stay there and its owner flies a loaner
// set down at the home landing site (plan 22: there is no hub). The owner lands beside the wreck and recovers it by welding the Cockpit back from
// the loaner's cargo, or salvages it into their hold; after WRECK_OWNED_SECONDS anyone may salvage.
// Abandon makes a wreck on purpose, the way out of a stranded ship. Never player-versus-player:
// nothing here damages another player's ship, and another's wreck is theirs for a day.
import * as K from "./constants.js";
import { blockOf } from "./catalog.js";
import { addItem, totalOf, costShortfall, spendCost, type Items } from "./economy.js";
import { log, planetById, layoutOf, cargoRoom, fuelReserve, type WorldState, type Ship, type Piece, type PieceKind, type Profile } from "./world.js";
import { setDownHome } from "./home.js";
import type { Vec } from "./universe.js";
import { PIECE_COLORS } from "./world.js";
import { fuelsOf } from "./catalog.js";
import { isShipCore } from "./cores.js";
import { orientOfDir } from "./orient.js";

// A wreck: where it lies (a surface in v1, since only surfaces have hazards), whose it is, the pieces
// as they fell (its Cockpit a frame) and the cargo it held; at is the sim time it was wrecked.
export type Wreck = { id: string; owner: string; sectorIndex: number; surface: string; face?: number; x: number; y: number; pieces: Piece[]; items: Items; at: number };
// A wreck is its owner's for a day of world time, then anyone's to salvage (plan 40, point 4).
export const WRECK_OWNED_SECONDS = 24 * 3600;
// How near the ship must be to recover or salvage: the welding figure's reach on a surface.
export const WRECK_REACH = K.FIGURE_RANGE_CELLS * K.CELL_UNITS;

export function wrecksOf(state: WorldState): Wreck[] { return (state.wrecks ??= []); }
export function ownWrecks(state: WorldState, ship: Ship): Wreck[] { return wrecksOf(state).filter((w) => w.owner === ship.name); }
export function wreckById(state: WorldState, id: string | null | undefined): Wreck | undefined { return wrecksOf(state).find((w) => w.id === id); }
export function wreckNear(state: WorldState, ship: Ship, w: Wreck): boolean {
  return !ship.warp && ship.surface === w.surface && (ship.face ?? null) === (w.face ?? ship.face ?? null) && Math.hypot(ship.x - w.x, ship.y - w.y) <= WRECK_REACH;
}
// The wreck a ship would act on: its own in reach first, else the nearest in reach.
export function wreckInReach(state: WorldState, ship: Ship): Wreck | null {
  const near = wrecksOf(state).filter((w) => wreckNear(state, ship, w));
  near.sort((a, b) => (a.owner === ship.name ? 0 : 1) - (b.owner === ship.name ? 0 : 1) || Math.hypot(ship.x - a.x, ship.y - a.y) - Math.hypot(ship.x - b.x, ship.y - b.y));
  return near[0] ?? null;
}

// The loaner (plan 22, proposal 1): a Cockpit, one Thruster and one Cargo. Its pieces are lent: they
// return nothing when ground or salvaged and drop nothing when they fall, so a loaner is never a source of material.
export function loanerHull(shipId: string): Piece[] {
  const y = Math.floor(K.SHIP_CELLS / 2), at = (x: number, z: number, block: Piece["block"], kind: PieceKind, dir: string, color: string): Piece =>
    ({ id: `${shipId}-l${x}${z}`, x, y, z, kind, dir, orient: orientOfDir(kind, dir), profile: "straight" as Profile, color, welded: true, by: "", block, lent: true });
  return [at(1, 0, "thruster", "slope", "W", PIECE_COLORS[2]), at(2, 0, "cargo", "cube", "", PIECE_COLORS[0]), at(2, 1, "cockpit", "cube", "", PIECE_COLORS[1])];
}

// The ship becomes a wreck where it is, and its owner is given the loaner at the landing site. A
// loaner is never left as a wreck: it is flown home as it is. The loaner carries the Cockpit's cost
// (to weld the wreck's back) only when a ship of the owner's own was wrecked.
export function wreckShip(state: WorldState, ship: Ship, why: string): Wreck | null {
  const p = planetById(state, ship.surface);
  if (ship.loaner || !p) { sendHome(state, ship); log(state, `${ship.name}'s loaner was flown home (${why})`); return null; }
  // The Cockpit the wreck needs back, whatever its tier: recovery asks its own cost (canRecover).
  const core = ship.pieces.find((q) => isShipCore(q.block))?.block ?? "cockpit";
  // A wreck carries a Record (plan 56): the ship's own log, read for Data at a base's Computer.
  const w: Wreck = { id: `w${state.nextId++}`, owner: ship.name, sectorIndex: ship.sectorIndex, surface: p.id, face: ship.face ?? undefined, x: ship.x, y: ship.y, pieces: ship.pieces, items: ship.items, at: state.t };
  addItem(w.items, "Record", 1);
  wrecksOf(state).push(w);
  ship.pieces = loanerHull(ship.id); ship.items = {}; ship.loaner = true; ship.unread = 0;
  for (const f of fuelsOf(ship.pieces)) addItem(ship.items, f, fuelReserve(ship, f));
  for (const [k, n] of Object.entries(blockOf(core).cost)) addItem(ship.items, k, n);
  sendHome(state, ship);
  log(state, `WRECK: ${ship.name} on ${p.name} (${why}). Loaner at the landing site`);
  return w;
}
// Sets a ship down at the home landing site at rest, as a new ship is.
function sendHome(state: WorldState, ship: Ship): void { setDownHome(state, ship); }

// Where a ship sets down on a surface that holds its own wreck: beside it (plan 40: the Autopilot flies the loaner to the wreck).
export function wreckLanding(state: WorldState, ship: Ship, planetId: string): (Vec & { face?: number }) | null {
  const w = ownWrecks(state, ship).find((q) => q.surface === planetId);
  const p = w && planetById(state, planetId);
  if (!w || !p) return null;
  const layout = layoutOf(state, p, w.face), cx = Math.floor(w.x / K.CELL_UNITS) + 3, cy = Math.floor(w.y / K.CELL_UNITS);
  const [x, y] = layout.clearCell(Math.min(layout.side - 1, Math.max(0, cx)), Math.min(layout.side - 1, Math.max(0, cy)));
  return { x: (x + 0.5) * K.CELL_UNITS, y: (y + 0.5) * K.CELL_UNITS, face: layout.face };
}

// ---- the three messages: recover, salvage, abandon ----

export function canRecover(state: WorldState, ship: Ship, w: Wreck | null | undefined): string | null {
  if (!w) return "NO WRECK IN REACH";
  if (w.owner !== ship.name) return `THAT WRECK IS ${w.owner.toUpperCase()}'S`;
  if (!wreckNear(state, ship, w)) return "LAND BESIDE THE WRECK";
  const cp = w.pieces.find((q) => !q.welded && isShipCore(q.block));
  if (!cp) return "THE WRECK HAS NO COCKPIT FRAME";
  return costShortfall([ship.items], blockOf(cp.block).cost);
}
// Recovering: the Cockpit's frame is welded from the cargo, the wreck is the owner's ship again
// where it lies, with the loaner's cargo and its own, and the loaner is gone (flown home).
export function recoverWreck(state: WorldState, ship: Ship, id: string): string | null {
  const w = wreckById(state, id), why = canRecover(state, ship, w);
  if (why) return why;
  const cp = w!.pieces.find((q) => !q.welded && isShipCore(q.block))!;
  spendCost([ship.items], blockOf(cp.block).cost);
  cp.welded = true; delete cp.damage; cp.weldedAt = state.t;
  const carried = ship.items;
  ship.pieces = w!.pieces; ship.items = w!.items; ship.loaner = false;
  for (const [k, n] of Object.entries(carried)) addItem(ship.items, k, n);
  ship.x = w!.x; ship.y = w!.y; ship.hazard = null;
  state.wrecks = wrecksOf(state).filter((q) => q !== w);
  log(state, `RECOVERED: ${ship.name}. Loaner home`);
  return null;
}
export function canSalvage(state: WorldState, ship: Ship, w: Wreck | null | undefined): string | null {
  if (!w) return "NO WRECK IN REACH";
  if (!wreckNear(state, ship, w)) return "LAND BESIDE THE WRECK";
  if (w.owner !== ship.name && state.t - w.at < WRECK_OWNED_SECONDS) return `${w.owner.toUpperCase()}'S FOR ${Math.ceil((WRECK_OWNED_SECONDS - (state.t - w.at)) / 3600)} H MORE`;
  if (cargoRoom(ship) <= 0) return "CARGO FULL";
  return null;
}
// Salvaging: the wreck's cargo comes aboard as far as there is room, then its welded pieces are
// ground one by one for their whole cost (plan 47), lent pieces for nothing. A wreck with nothing
// left is gone. Returns the count taken through takeSalvage; the message answers only a refusal.
export function salvageWreck(state: WorldState, ship: Ship, id: string): string | null {
  const w = wreckById(state, id), why = canSalvage(state, ship, w);
  if (why) return why;
  const n = takeSalvage(state, ship, w!);
  log(state, `SALVAGED: ${ship.name} took ${n} from ${w!.owner}'s wreck${wreckById(state, w!.id) ? "" : ", now gone"}`);
  return null;
}
function takeSalvage(state: WorldState, ship: Ship, w: Wreck): number {
  let n = 0;
  for (const k of Object.keys(w.items)) {
    const c = Math.min(w.items[k], cargoRoom(ship));
    if (c <= 0) continue;
    addItem(ship.items, k, c); w.items[k] -= c; n += c;
    if (w.items[k] <= 0) delete w.items[k];
  }
  for (const q of w.pieces.filter((p) => p.welded)) {
    const cost = q.lent ? {} : blockOf(q.block).cost, units = Object.values(cost).reduce((a, b) => a + b, 0);
    if (units > cargoRoom(ship)) break;
    for (const [k, c] of Object.entries(cost)) addItem(ship.items, k, c);
    n += units; w.pieces.splice(w.pieces.indexOf(q), 1);
  }
  if (!totalOf(w.items) && !w.pieces.some((p) => p.welded)) state.wrecks = wrecksOf(state).filter((q) => q !== w);
  return n;
}
export function canAbandon(state: WorldState, ship: Ship): string | null {
  if (ship.warp) return "IN THE LANE";
  if (!ship.surface) return "ONLY ON A SURFACE";
  return null;
}
// Abandoning: the Cockpit is ground to a frame for nothing and the ship is wrecked where it stands
// (a loaner is flown home instead), so the way out of a stranded ship costs one Cockpit.
export function abandonShip(state: WorldState, ship: Ship): string | null {
  const why = canAbandon(state, ship);
  if (why) return why;
  if (!ship.loaner) for (const q of ship.pieces) if (q.welded && isShipCore(q.block)) { q.welded = false; delete q.damage; q.batch = null; delete q.charge; }
  wreckShip(state, ship, "abandoned");
  return null;
}
