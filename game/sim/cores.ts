// Core tiers (plan 50): a base's Core is its Computer, Mk.1 to Mk.4; a ship's is its Cockpit, Mk.1
// only in v1. A block's rung (plan 36) sets the Core tier its grid needs before it is welded: R0 and
// R1 need Mk.1, R2 Mk.2, R3 Mk.3, R4 and R5 Mk.4. A higher Core draws Power (plan 48); while it is
// dark the grid works at Mk.1, so the blocks above Mk.1 go dark with it (economy.ts).
import { blockOf, type BlockId } from "./catalog.js";

// The base Cores by tier, Mk.1 first.
export const BASE_CORES: BlockId[] = ["computer", "computer2", "computer3", "computer4", "computer5"];
export const TOP_TIER = BASE_CORES.length;

export function isBaseCore(block: string | undefined): boolean { return BASE_CORES.includes(block as BlockId); }
export function isCore(block: string | undefined): boolean { return block === "cockpit" || isBaseCore(block); }
// Whether a block is the Core of a grid of this kind: a Cockpit on a ship, a Computer of any tier on a base.
export function isCoreFor(block: string | undefined, onShip: boolean): boolean { return onShip ? block === "cockpit" : isBaseCore(block); }
// A Core block's tier (1 for the Cockpit and anything that is not a base Core).
export function tierOfCore(block: string | undefined): number { const i = BASE_CORES.indexOf(block as BlockId); return i < 0 ? 1 : i + 1; }
// The tier a stage needs: S1 Mk.1, S2 Mk.2, S3 Mk.3, S4 Mk.4, S5 Mk.5.
export function tierOfStage(stage: string): number { const n = Number(String(stage).replace(/^S/, "")) || 0; return Math.min(TOP_TIER, Math.max(1, n)); }
// For backward compatibility with any remaining rung references.
export function tierOfRung(rung: string): number { return tierOfStage(String(rung).replace(/^R/, "S")); }
// The Core tier a block needs on its grid before it can be welded.
export function tierNeeded(block: string | undefined): number { return tierOfStage(blockOf(block).stage); }
export function tierName(tier: number): string { return `MK.${tier}`; }

type Gridish = { pieces: { block: BlockId; welded: boolean; dark?: boolean }[] };
// The grid's welded base Core, if any.
export function baseCoreOf(s: Gridish): { block: BlockId; welded: boolean; dark?: boolean } | undefined { return s.pieces.find((q) => q.welded && isBaseCore(q.block)); }
// The tier the grid's Core is built at (0 with no Core).
export function builtTier(s: Gridish): number { const c = baseCoreOf(s); return c ? tierOfCore(c.block) : 0; }
// The tier the grid works at now: its Core's, or Mk.1 while a higher Core is dark; 1 with no Core,
// since a coreless base runs no machines anyway (plan 50). Workstream D's drones read this.
export function coreTier(s: Gridish | null | undefined): number { const c = s ? baseCoreOf(s) : undefined; return !c || c.dark ? 1 : tierOfCore(c.block); }
// Why a block cannot be welded on a grid working at `have`, or null.
export function tierReason(block: string | undefined, have: number): string | null { const need = tierNeeded(block); return need > have ? `NEEDS A CORE ${tierName(need)}` : null; }
