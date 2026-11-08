// Reach (plan 36): how far a ship's thrusters carry it. A ship's reach is its best welded thruster
// that can fire now (a fuel thruster while it holds fuel, an Ion thruster while its grid can light
// one). Each class opens one more step of the climb; the validators in world.ts ask this module.
import { blockOf } from "./catalog.js";
export const REACH = { none: 0, face: 1, flight: 2, launch: 3, orbital: 4, system: 5 };
// The class each thruster block gives (plan 36, Reach).
const CLASS = {
    thruster: REACH.face,
    flightThruster: REACH.flight,
    launchThruster: REACH.launch,
    orbitalThruster: REACH.orbital,
    ion: REACH.orbital,
    thrusterMk3: REACH.system,
};
export function reachOfBlock(block) { return CLASS[block] ?? REACH.none; }
// The refusal when a ship's reach is short of what a move needs.
export const REACH_REFUSAL = {
    [REACH.face]: "NO THRUSTER",
    [REACH.flight]: "NEEDS A FLIGHT THRUSTER",
    [REACH.launch]: "NEEDS A LAUNCH THRUSTER",
    [REACH.orbital]: "NEEDS AN ORBITAL THRUSTER",
    [REACH.system]: "HELD BY THE WELL",
};
// A ship's reach from its welded pieces: `fueled` when it holds fuel or has burn left, `ionLit` when its
// grid can light an Ion thruster now.
export function reachOfPieces(pieces, fueled, ionLit) {
    let best = REACH.none;
    for (const q of pieces) {
        if (!q.welded)
            continue;
        const r = reachOfBlock(q.block);
        if (r <= best)
            continue;
        const b = blockOf(q.block);
        if (b.burns ? fueled : ionLit)
            best = r;
    }
    return best;
}
// Null when `have` reaches `need`, else the refusal naming the thruster class that would.
export function reachRefusal(have, need) { return have >= need ? null : REACH_REFUSAL[need]; }
