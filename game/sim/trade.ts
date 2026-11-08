// Trade at an NPC base (plan 33): goods for goods at the table's rates, taken a row at a time while
// docked on one of its Pads. The base's own pool never joins the ship's: a row takes from the
// ship's cargo and gives into it. Standing is per player per base, 0 to 10; it rises by one with
// every trade there, opens the rows that need it, and lowers what a row takes by 5% a point (the
// rows' rates never move with trade otherwise). The Exotic row gives at most EXOTIC_DAILY a player
// per day of world time. State: state.trade (WorldState v12).
import * as K from "./constants.js";
import { blockOf, FUEL_ITEM, FUEL_RESERVE } from "./catalog.js";
import { totalOf, addItem, takeItem, shipCapacity } from "./economy.js";
import { galaxyOf } from "./galaxy.js";
import { npcBaseOf, isNpcId, npcSectorOfId, type NpcBase, type TradeRow } from "./npc.js";
import type { WorldState, Ship } from "./world.js";

export type TradeState = { standing: Record<string, Record<string, number>>; exotic: Record<string, { day: number; n: number }> };
export const STANDING_MAX = 10;
export const STANDING_DISCOUNT = 0.05;
export const EXOTIC_DAILY = 2;
export const DAY_SECONDS = 86400;

export function emptyTrade(): TradeState { return { standing: {}, exotic: {} }; }

// The NPC base behind a structure id, derived from the seed; null for anything else.
export function npcBaseById(state: WorldState, id: string | null | undefined): NpcBase | null {
  if (!isNpcId(id)) return null;
  const i = npcSectorOfId(id!), sector = state.sectors[i];
  return sector ? npcBaseOf(galaxyOf(state.seed, state.galaxy.count), i, sector) : null;
}
// The NPC base a ship is docked at (on one of its Pads), or null.
export function tradeBase(state: WorldState, ship: Ship): NpcBase | null { return ship.pad ? npcBaseById(state, ship.pad.structure) : null; }

export function standingOf(state: WorldState, baseId: string, crewId: string): number { return state.trade?.standing[baseId]?.[crewId] ?? 0; }
// What a row takes at a standing: 5% less a point, rounded up, never under 1.
export function rowTakes(row: TradeRow, standing: number): number { return Math.max(1, Math.ceil(row.takeN * (1 - STANDING_DISCOUNT * Math.min(standing, STANDING_MAX)) - 1e-9)); }
const dayOf = (t: number) => Math.floor(t / DAY_SECONDS);
export function exoticLeft(state: WorldState, baseId: string, crewId: string): number {
  const e = state.trade?.exotic[`${baseId}|${crewId}`];
  return EXOTIC_DAILY - (e && e.day === dayOf(state.t) ? e.n : 0);
}
// A fuel ship keeps its reserve of fuel out of a trade, as out of an unload (plan 47).
function tradable(ship: Ship, item: string): number {
  const have = ship.items[item] || 0;
  if (item !== FUEL_ITEM) return have;
  const burns = ship.pieces.some((q) => q.welded && blockOf(q.block).burns);
  return Math.max(0, have - (burns ? FUEL_RESERVE : 0));
}

// Why a ship cannot take row i of the base it is docked at now, or null.
export function canTrade(state: WorldState, ship: Ship, i: number): string | null {
  if (ship.warp) return "IN THE LANE";
  const base = tradeBase(state, ship);
  if (!base) return "DOCK AT A TRADING BASE";
  const row = base.rows[i];
  if (!row) return "NO SUCH ROW";
  const crewId = ship.crew?.crewId ?? "unknown";
  const standing = standingOf(state, base.id, crewId);
  if (standing < row.standing) return `NEEDS STANDING ${row.standing}, HAVE ${standing}`;
  if (row.shape === "Exotic" && exoticLeft(state, base.id, crewId) <= 0) return `${EXOTIC_DAILY} ${row.give.toUpperCase()} A DAY: COME BACK TOMORROW`;
  const n = rowTakes(row, standing), have = tradable(ship, row.take);
  if (have < n) return `NEED ${n} ${row.take.toUpperCase()}, HAVE ${have}`;
  if (totalOf(ship.items) - n + row.giveN > Math.max(shipCapacity(ship.pieces), totalOf(ship.items))) return "CARGO FULL";
  return null;
}

// Takes row i once: the goods leave the cargo, the row's goods arrive in it, standing rises by one.
export function trade(state: WorldState, ship: Ship, i: number): string | null {
  const why = canTrade(state, ship, i);
  if (why) return why;
  const base = tradeBase(state, ship)!, row = base.rows[i], crewId = ship.crew?.crewId ?? "unknown", standing = standingOf(state, base.id, crewId), n = rowTakes(row, standing);
  state.trade ??= emptyTrade();
  takeItem(ship.items, row.take, n);
  addItem(ship.items, row.give, row.giveN);
  (state.trade.standing[base.id] ??= {})[crewId] = Math.min(STANDING_MAX, standing + 1);
  if (row.shape === "Exotic") {
    const key = `${base.id}|${crewId}`, day = dayOf(state.t), e = state.trade.exotic[key];
    state.trade.exotic[key] = { day, n: e && e.day === day ? e.n + 1 : 1 };
  }
  state.log.push(`TRADE: ${base.name} TOOK ${n} ${row.take}, GAVE ${row.giveN} ${row.give}`.toUpperCase());
  if (state.log.length > K.LOG_CAP) state.log.splice(0, state.log.length - K.LOG_CAP);
  return null;
}
