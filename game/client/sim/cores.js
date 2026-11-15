// Core tiers (plan 50): a base's Core is its Computer, Mk.1 to Mk.5; a ship's is its Cockpit, Mk.1
// only in v1. The tier does not gate welding (what a crew may weld is what it has learned, plan 56);
// it sets what a base runs: a machine whose stage is above the Core's tier pauses, and while a higher
// Core is dark the base works at Mk.1, so the machines above Mk.1 go dark with it (economy.ts).
import { blockOf } from "./catalog.js";
// The base Cores by tier, Mk.1 first.
export const BASE_CORES = ["computer", "computer2", "computer3", "computer4", "computer5"];
// The ship Cores by tier, Mk.1 first.
export const SHIP_CORES = ["cockpit", "cockpit2", "cockpit3", "cockpit4", "cockpit5"];
export const TOP_TIER = BASE_CORES.length;
export function isBaseCore(block) { return BASE_CORES.includes(block); }
export function isShipCore(block) { return SHIP_CORES.includes(block); }
export function isCore(block) { return isBaseCore(block) || isShipCore(block); }
// Whether a block is the Core of a grid of this kind: a Cockpit on a ship, a Computer of any tier on a base.
export function isCoreFor(block, onShip) { return onShip ? isShipCore(block) : isBaseCore(block); }
// A Core block's tier (1 for the Cockpit Mk.1 and anything that is not a base Core).
export function tierOfCore(block) { const i = BASE_CORES.indexOf(block); if (i >= 0)
    return i + 1; const j = SHIP_CORES.indexOf(block); return j < 0 ? 1 : j + 1; }
// The tier a stage needs: S1 Mk.1, S2 Mk.2, S3 Mk.3, S4 Mk.4, S5 Mk.5.
export function tierOfStage(stage) { const n = Number(String(stage).replace(/^S/, "")) || 0; return Math.min(TOP_TIER, Math.max(1, n)); }
// For backward compatibility with any remaining rung references.
export function tierOfRung(rung) { return tierOfStage(String(rung).replace(/^R/, "S")); }
// The Core tier a base needs to run a block (economy.ts); welding it needs none.
export function tierNeeded(block) { return tierOfStage(blockOf(block).stage); }
export function tierName(tier) { return `MK.${tier}`; }
// The grid's welded base Core, if any.
export function baseCoreOf(s) { return s.pieces.find((q) => q.welded && isBaseCore(q.block)); }
// The tier the grid's Core is built at (0 with no Core).
export function builtTier(s) { const c = baseCoreOf(s); return c ? tierOfCore(c.block) : 0; }
// The tier the grid works at now: its Core's, or Mk.1 while a higher Core is dark; 1 with no Core,
// since a coreless base runs no machines anyway (plan 50). Workstream D's drones read this.
export function coreTier(s) { const c = s ? baseCoreOf(s) : undefined; return !c || c.dark ? 1 : tierOfCore(c.block); }
// Why a block does not run on a base working at `have`, or null.
export function tierReason(block, have) { const need = tierNeeded(block); return need > have ? `NEEDS A CORE ${tierName(need)}` : null; }
