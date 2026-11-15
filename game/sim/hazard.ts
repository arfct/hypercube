// Damage, repair and hazards (plan 40). Every welded piece has hit points; damage is a count on the
// piece, and a piece at its hit points falls back to a frame. Hazards are a planet surface's damage,
// one per type, each answered by a block the ship carries. The welding figure repairs a damaged piece
// for a share of its cost. Never player-versus-player: nothing here lets one player damage another.
import { blockOf } from "./catalog.js";
import { isShipCore } from "./cores.js";
import { addItem, costShortfall, spendCost } from "./economy.js";
import { surfaceType, type SurfaceType } from "./surface.js";
import { wreckShip } from "./wreck.js";
import { log, planetById, editable, buildReach, cargoRoom, type WorldState, type Ship, type Piece, type Structure } from "./world.js";

// ---- hit points (plan 40, Hit points) ----

export const HIT_POINTS = 10;
const HIT_POINTS_BY_BLOCK: Record<string, number> = { heavy: 40, titanium: 20 };
export function hitPoints(block: string): number { return HIT_POINTS_BY_BLOCK[block] ?? HIT_POINTS; }
export function damageOf(q: Piece): number { return q.welded ? q.damage ?? 0 : 0; }
// A welded piece with damage on it, which the figure repairs.
export function needsRepair(q: Piece): boolean { return damageOf(q) > 0; }
// The share of its hit points a piece has lost, 0 to 1.
export function damageShare(q: Piece): number { return damageOf(q) / hitPoints(q.block); }
// What a repair costs: the block's cost times the damage over its hit points, each material rounded up.
export function repairCost(q: Piece): Record<string, number> {
  const share = damageShare(q), out: Record<string, number> = {};
  if (share <= 0) return out;
  for (const [k, n] of Object.entries(blockOf(q.block).cost)) { const c = Math.ceil(n * share - 1e-9); if (c > 0) out[k] = c; }
  return out;
}

// Deals n damage to a welded piece of a ship or a structure. At its hit points the piece falls back
// to a frame: half its cost, each material rounded down, goes to the ship's cargo where it fits (a
// stand-in for the loose drop of plan 32, which surfaces do not have yet), the rest is lost, and a
// weld restores it for its whole cost; a loaner's lent piece drops nothing. A ship whose last Cockpit
// falls is wrecked by the caller (sim/wreck.ts). Returns true if it fell.
export function damagePiece(state: WorldState, owner: { ship?: Ship; structure?: Structure }, q: Piece, n: number): boolean {
  if (!q.welded || n <= 0) return false;
  const hp = hitPoints(q.block), d = (q.damage ?? 0) + n;
  if (d < hp) { q.damage = d; return false; }
  const ship = owner.ship;
  q.welded = false; delete q.damage; q.batch = null; delete q.charge; delete q.fuelLeft; delete q.dark;
  if (ship && !q.lent) for (const [k, c] of Object.entries(blockOf(q.block).cost)) { const half = Math.floor(c / 2), fit = Math.min(half, cargoRoom(ship)); if (fit > 0) addItem(ship.items, k, fit); }
  return true;
}

// The repair message: the figure has reached a damaged piece on a grid the ship may edit, and the
// repair is paid from the same reach a weld draws on. A piece with no damage costs and refuses nothing.
export function repairPiece(state: WorldState, ship: Ship, id: string, pieceId: string): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const q = t.pieces.find((p) => p.id === pieceId);
  if (!q || !needsRepair(q)) return null;
  const cost = repairCost(q), reach = buildReach(ship, t.structure);
  const short = costShortfall(reach, cost);
  if (short) return short;
  spendCost(reach, cost);
  delete q.damage;
  return null;
}

// ---- hazards (plan 40, Hazards) ----

export type HazardKind = "heat" | "cold" | "burn";
// label: the telemetry's word; answer: the block that answers it; period: seconds per point of damage;
// strikes: which pieces it damages, said the way the log and the tips say it.
export type Hazard = { kind: HazardKind; label: string; answer: string; period: number; strikes: string };
export const HAZARDS: Record<HazardKind, Hazard> = {
  heat: { kind: "heat", label: "HEAT", answer: "Heat Shield", period: 60, strikes: "roof" },
  cold: { kind: "cold", label: "COLD", answer: "charged Battery", period: 60, strikes: "Cockpit" },
  burn: { kind: "burn", label: "BURN", answer: "Titanium armor", period: 30, strikes: "foundation" },
};
const BY_TYPE: Partial<Record<SurfaceType, HazardKind>> = { arid: "heat", tundra: "cold", exotic: "burn" };
// Cold draws this much from the ship's stores (U/s); when they are empty the Cockpit takes the cold.
export const COLD_DRAW = 0.25;
// The share of hit points lost at which the log warns once that a struck piece is near falling.
const WARN_AT = 0.8;

export function hazardOfType(type: SurfaceType): Hazard | null { const k = BY_TYPE[type]; return k ? HAZARDS[k] : null; }
export function hazardOfPlanet(state: WorldState, planetId: string | null): Hazard | null {
  const p = planetById(state, planetId);
  return p ? hazardOfType(surfaceType(p)) : null;
}
// What the planet's tips and telemetry say about it before anyone lands: the hazard, what it strikes and the answer.
export function hazardNote(h: Hazard): string { return `${h.label}: ${h.strikes.toUpperCase()} TAKES DAMAGE WITHOUT A ${h.answer.toUpperCase()}`; }

const stores = (ship: Ship) => ship.pieces.filter((q) => q.welded && blockOf(q.block).store);
const storedU = (ship: Ship) => stores(ship).reduce((a, q) => a + (q.charge ?? 0), 0);
// Whether the ship carries the answer: a welded Heat Shield; a welded Battery with charge in it; burn
// is answered piece by piece (Titanium armor), so a ship is never wholly shielded from it.
export function shielded(ship: Ship, h: Hazard): boolean {
  if (h.kind === "heat") return ship.pieces.some((q) => q.welded && q.block === "heatShield");
  if (h.kind === "cold") return ship.pieces.some((q) => q.welded && q.block === "battery" && (q.charge ?? 0) > 1e-9);
  return false;
}
// The top (or bottom) welded piece of each column of the ship's grid: heat strikes what faces the
// sky, burn what touches the ground, so a roof shelters what is under it until it falls (plan 40, roof first).
function columnEnds(ship: Ship, top: boolean): Piece[] {
  const ends = new Map<string, Piece>();
  for (const q of ship.pieces) {
    if (!q.welded) continue;
    const k = `${q.x},${q.y}`, e = ends.get(k);
    if (!e || (top ? q.z > e.z : q.z < e.z)) ends.set(k, q);
  }
  return [...ends.values()];
}
// The pieces the hazard strikes now.
export function exposedPieces(ship: Ship, h: Hazard): Piece[] {
  if (h.kind === "heat") return shielded(ship, h) ? [] : columnEnds(ship, true);
  if (h.kind === "burn") return columnEnds(ship, false).filter((q) => q.block !== "titanium");
  return storedU(ship) > 1e-9 ? [] : ship.pieces.filter((q) => q.welded && isShipCore(q.block));
}
// For the telemetry: the hazard where the ship is, whether it is answered, and how near the worst
// struck piece is to falling (0 to 1); stored is the ship's stored Power, which cold draws down.
export type HazardReport = { hazard: Hazard; planet: string; shielded: boolean; level: number; exposed: number; stored: number };
export function hazardReport(state: WorldState, ship: Ship): HazardReport | null {
  if (!ship.surface || ship.warp) return null;
  const h = hazardOfPlanet(state, ship.surface);
  if (!h) return null;
  const struck = h.kind === "cold" ? ship.pieces.filter((q) => q.welded && isShipCore(q.block)) : h.kind === "heat" ? columnEnds(ship, true) : exposedPieces(ship, h);
  const exposed = exposedPieces(ship, h);
  return { hazard: h, planet: ship.surface, shielded: exposed.length === 0, level: struck.reduce((m, q) => Math.max(m, damageShare(q)), 0), exposed: exposed.length, stored: storedU(ship) };
}

// One tick of the hazards. A hazard acts on a ship on a hazardous surface while its owner is online
// (never while they are away, so nobody comes back to a broken ship); the first tick on a surface logs
// the warning; each period every struck piece takes one point; pieces that fall are logged once a period.
export function tickHazards(state: WorldState, dt: number): void {
  for (const ship of state.ships) {
    const h = ship.warp ? null : hazardOfPlanet(state, ship.surface);
    if (!h || !ship.surface) { if (ship.hazard) ship.hazard = null; continue; }
    if (!ship.online) continue;
    const p = planetById(state, ship.surface)!;
    if (!ship.hazard || ship.hazard.planet !== ship.surface) {
      ship.hazard = { planet: ship.surface, acc: 0 };
      log(state, shielded(ship, h) ? `${h.label} on ${p.name}: ${ship.name} carries a ${h.answer}` : `${h.label} on ${p.name}: ${ship.name}'s ${h.strikes} takes damage without a ${h.answer}`);
    }
    if (h.kind === "cold") drawCold(ship, dt);
    ship.hazard.acc += dt;
    while (ship.hazard.acc >= h.period) {
      ship.hazard.acc -= h.period;
      let fell = 0;
      const struck = exposedPieces(ship, h), before = struck.reduce((m, q) => Math.max(m, damageShare(q)), 0);
      for (const q of struck) if (damagePiece(state, { ship }, q, 1)) fell++;
      const after = struck.reduce((m, q) => Math.max(m, damageShare(q)), 0);
      if (before < WARN_AT && after >= WARN_AT) log(state, `${h.label} ${Math.round(after * 100)}%: ${ship.name}'s ${h.strikes} is near falling; launch or weld`);
      if (fell) log(state, `${h.label}: ${ship.name} lost ${fell} ${h.strikes} piece${fell === 1 ? "" : "s"} on ${p.name}`);
      if (!ship.pieces.some((q) => q.welded && isShipCore(q.block))) { wreckShip(state, ship, h.label.toLowerCase()); break; }
    }
  }
}
// Cold draws COLD_DRAW from the ship's stores, Batteries first, then the Cockpit's own.
function drawCold(ship: Ship, dt: number): void {
  let need = COLD_DRAW * dt;
  const order = stores(ship).sort((a, b) => (a.block === "battery" ? 0 : 1) - (b.block === "battery" ? 0 : 1));
  for (const q of order) { if (need <= 0) break; const take = Math.min(need, q.charge ?? 0); q.charge = (q.charge ?? 0) - take; need -= take; }
}
