// Autopilot orders on the client (plan 63): the order a double-click makes from what it hit, the
// second tap on a selected rock, and the legs of the current and queued orders drawn on the ground.
// Pure: main.js draws what these return, scripts/orders-path.mjs tests them in Node.
import { CELL_UNITS, layoutOf, faceOf, planetById, structureById, haulBase, baseCentre, findPath, shipBlockedAt } from "./sim/index.js";

// The order a double-click (a double-tap) makes from the hit under it (pick3's), or null when
// the second tap keeps its old meaning (your own ship, a sector, nothing). `face` is the face a
// field is on when it is not the ship's (plan 55).
export function orderForHit(hit, myShipId) {
  if (!hit) return null;
  if (hit.kind === "rock") return { kind: "clear", x: hit.x, y: hit.y };
  if (hit.kind === "ship") return hit.id === myShipId ? null : { kind: "follow", target: hit.id };
  if (hit.kind === "field") return { kind: "scoop", target: hit.id, field: hit.field, ...(Number.isInteger(hit.face) ? { face: hit.face } : {}) };
  if (hit.kind === "structure" || hit.kind === "planet") return { kind: "go", target: hit.id };
  if (hit.kind === "ore") return { kind: "scoop", target: hit.id };
  return null;
}
// A tap is the second on a selected rock only on that very cell (the adjacent-rock fix: a tap on
// a neighbour selects the neighbour).
export function isRockSecondTap(selection, cell) {
  return !!selection && selection.kind === "rock" && !!cell && cell.id === selection.id && cell.x === selection.x && cell.y === selection.y;
}
// The gesture's modifier: Shift (the pointer's shiftKey, or the held key), or on touch the second
// tap held HOLD_MS before it lifts.
export const HOLD_MS = 450;
export function appends({ shift = false, heldMs = 0 } = {}) { return !!shift || heldMs >= HOLD_MS; }

const centre = (x, y) => [x + 0.5, y + 0.5];
// Where an order ends on the face the ship is on, in cells (float, a cell's centre), or null when
// it ends off this face (a planet, space, another face). Takes a running order (cell, field) or a
// queued one as sent (x, y, field); `prev` is where the order before it ends, for a field picked by nearness.
export function orderEnd(state, ship, o) {
  if (!ship.surface) return null;
  const p = planetById(state, ship.surface); if (!p) return null;
  const face = faceOf(ship, p);
  if (o.kind === "move" || o.kind === "clear") { const c = o.cell ?? (Number.isInteger(o.x) && Number.isInteger(o.y) ? [o.x, o.y] : null); return c && (o.face == null || o.face === face) ? centre(c[0], c[1]) : null; }
  if (o.kind === "follow") { const t = state.ships.find((s) => s.id === o.target); return t && t.surface === ship.surface && faceOf(t, p) === face && !t.warp ? [t.x / CELL_UNITS, t.y / CELL_UNITS] : null; }
  if (o.kind === "scoop") {
    if (o.target !== p.id || !Number.isInteger(o.field) || (o.face != null && o.face !== face)) return null;
    const f = layoutOf(state, p, face).fields[o.field]; return f ? centre(f.x, f.y) : null;
  }
  const base = o.kind === "go" ? structureById(state, o.target ?? null) : o.kind === "haul" ? (o.target ? structureById(state, o.target) : haulBase(state, ship)) : null;
  if (base && base.plane === "surface" && base.planet === p.id && faceOf(base, p) === face) return baseCentre(base);
  return null;
}
// The legs to draw, current first: each from where the one before ends (the first from the ship)
// to where it ends, numbered from 1; `follow` marks a leg that ends on a moving ship. A leg whose
// order ends off this face stops the chain (what comes after it starts somewhere unknown).
export function orderLegs(state, ship) {
  const orders = [...(ship.order ? [ship.order] : []), ...(ship.queue ?? [])], legs = [];
  let from = [ship.x / CELL_UNITS, ship.y / CELL_UNITS];
  for (let i = 0; i < orders.length; i++) {
    const to = orderEnd(state, ship, orders[i]);
    if (!to) break;
    legs.push({ n: i + 1, kind: orders[i].kind, target: orders[i].target ?? null, from, to, current: i === 0 && !!ship.order, follow: orders[i].kind === "follow" });
    from = to;
  }
  return legs;
}
// The current leg as the ship will drive it: the walk round rock and structures (the sim's A*),
// cell centres from the ship to the end; a straight line when there is no path (or a follow).
export function legPath(state, ship, leg) {
  if (leg.follow || !ship.surface) return [leg.from, leg.to];
  const p = planetById(state, ship.surface), face = faceOf(ship, p), side = layoutOf(state, p, face).side;
  const a = [Math.floor(leg.from[0]), Math.floor(leg.from[1])], b = [Math.floor(leg.to[0]), Math.floor(leg.to[1])];
  const path = findPath(side, shipBlockedAt(state, ship, p, face), a, b, Infinity, true);
  if (!path || path.length < 2) return [leg.from, leg.to];
  return [leg.from, ...path.slice(1, -1).map(([x, y]) => centre(x, y)), leg.to];
}
