// Reach (plan 36): how far a ship's thrusters carry it. A ship's reach is its best welded thruster
// that can fire now (a fuel thruster while the ship holds its fuel, an Ion thruster while its grid
// can light one). Each class opens one more step of the climb; the validators in world.ts ask this module.
import { blockOf } from "./catalog.js";

export const REACH = { none: 0, face: 1, flight: 2, launch: 3, system: 4 } as const;
export type Reach = (typeof REACH)[keyof typeof REACH];

// The class each thruster block gives (plan 36, Reach): the Antigravity field its face, the Flight
// engine Mk2 the planet, Launch thrusters (and the Ion thruster) the planet's space with its moons,
// Launch thrusters Mk2 the system.
const CLASS: Record<string, Reach> = {
  thruster: REACH.face,
  flightThruster: REACH.flight,
  launchThruster: REACH.launch,
  ion: REACH.launch,
  thrusterMk3: REACH.system,
};
export function reachOfBlock(block: string): Reach { return CLASS[block] ?? REACH.none; }

// The refusal when a ship's reach is short of what a move needs.
export const REACH_REFUSAL: Record<number, string> = {
  [REACH.face]: "NO ANTIGRAVITY FIELD",
  [REACH.flight]: "NEEDS A FLIGHT ENGINE",
  [REACH.launch]: "NEEDS LAUNCH THRUSTERS",
  [REACH.system]: "HELD BY THE WELL: WELD LAUNCH THRUSTERS MK2 TO LEAVE",
};

// A ship's reach from its welded pieces: `fueled(item)` when it holds that fuel or has its burn left,
// `ionLit` when its grid can light an Ion thruster now.
export function reachOfPieces(pieces: { block: string; welded: boolean }[], fueled: (item: string) => boolean, ionLit: boolean): Reach {
  let best: Reach = REACH.none;
  for (const q of pieces) {
    if (!q.welded) continue;
    const r = reachOfBlock(q.block);
    if (r <= best) continue;
    const b = blockOf(q.block);
    if (b.burns ? fueled(b.burns.item) : ionLit) best = r;
  }
  return best;
}
// Null when `have` reaches `need`, else the refusal naming the thruster class that would.
export function reachRefusal(have: Reach, need: Reach): string | null { return have >= need ? null : REACH_REFUSAL[need]; }
// The fuel a ship's thrusters of at least `need` would burn but it lacks: the ship has the thruster
// and is dry, so the refusal names the fuel (`NO PROPELLANT`) rather than the thruster.
export function dryFuelFor(pieces: { block: string; welded: boolean }[], need: Reach, fueled: (item: string) => boolean): string | null {
  for (const q of pieces) {
    if (!q.welded || reachOfBlock(q.block) < need) continue;
    const b = blockOf(q.block);
    if (b.burns && !fueled(b.burns.item)) return b.burns.item;
  }
  return null;
}
