import { itemOf, blockOf } from "./catalog.js";
import { builtTier } from "./cores.js";
import { isNpcId } from "./npc.js";
const welded = (s, block) => !!s && s.pieces.some((q) => q.welded && q.block === block);
const own = (s) => !!s;
const holdsStage = (items, stage, except) => Object.keys(items).some((k) => k !== except && items[k] > 0 && itemOf(k)?.stage === stage);
// The body a base stands at, and the planet whose space that is (a moon's planet).
function bodyOf(state, id) {
    for (const s of Object.values(state.sectors)) {
        const p = s.planets.find((q) => q.id === id) ?? s.moons?.find((q) => q.id === id);
        if (p)
            return p;
    }
    return undefined;
}
// A block's cost as the panel says it, read from the catalog so a retuned cost reads right.
const costText = (id) => Object.entries(blockOf(id).cost).map(([k, n]) => `${n} ${k}`).join(", ");
// The ladder, in order. A step done out of order (a crewmate's Furnace) still counts.
export const GOALS = [
    { id: "mine", title: "Mine ore", how: "Drive onto a field and Scoop, or tap a deposit to send the figure", done: ({ ship }) => holdsStage(ship.items, "raw") || ship.pieces.some((q) => !!q.batch) },
    { id: "smelt", title: "Smelt at the Kit", how: "The Kit refines 3 raw to 1 on its own, 10 s", after: "mine", done: ({ ship }) => holdsStage(ship.items, "material") },
    { id: "found", title: "Found a base", how: "On the surface, away from rock: Found base", done: ({ base }) => own(base) },
    { id: "furnace", title: "Weld a Furnace", how: "Enter the base, Edit, pick Furnace, tap a cell", done: ({ base }) => own(base) && welded(base, "furnace") },
    { id: "power", title: "Power it", how: `Weld a Solar panel: ${costText("solar")}`, done: ({ base }) => own(base) && ["solar", "generator", "reactor"].some((b) => welded(base, b)) },
    { id: "refine", title: "Refine at the base", how: "Dock or haul ore there; the Furnace runs itself", done: ({ base }) => own(base) && base.pieces.some((q) => q.welded && (q.block === "furnace" || q.block === "refinery") && !!q.batch && !q.dark) },
    { id: "thruster", title: "Weld a Thruster", how: `Edit your ship, pick Thruster (${costText("thruster")}); carry Carbon for fuel`, done: ({ ship }) => ship.pieces.some((q) => q.welded && !!blockOf(q.block).thrust) },
    { id: "orbit", title: "Reach orbit", how: "With Carbon aboard: Launch from the surface", done: ({ ship }) => !ship.surface && !ship.warp },
    { id: "trade", title: "Trade at the depot", how: "Dock at the NPC base by the outermost planet: Trade", done: ({ state, ship }) => Object.values(state.trade?.standing ?? {}).some((by) => (by[ship.name] ?? 0) > 0) },
    { id: "drone", title: "Build a drone", how: "More, Computer at the base: Build drone (3 Al ingot, Ceramic, Glass)", done: ({ state, base }) => own(base) && (state.drones ?? []).some((d) => d.base === base.id) },
    { id: "leave", title: "Leave the home planet", how: "Tungsten is on moons and arid worlds; arid heat needs a Heat Shield", done: ({ state, ship, base }) => {
            if (!own(base) || !base.planet)
                return false;
            const home = bodyOf(state, base.planet), space = home?.parent ?? home?.id;
            return (!!ship.surface && ship.surface !== base.planet) || (!!ship.holding && ship.holding !== space);
        } },
    { id: "lab", title: "Weld an Alembic", how: costText("alembic"), done: ({ base }) => own(base) && welded(base, "alembic") },
    { id: "mk2", title: "Computer Mk.2", how: `Place it on the base: ${costText("computer2")}`, done: ({ base }) => own(base) && builtTier(base) >= 2 },
    { id: "refinery", title: "Reach the Refinery", how: `${costText("refinery")}; Steel: Lab, Iron ingot + Carbon`, done: ({ base }) => own(base) && welded(base, "refinery") },
    { id: "warp", title: "Warp", how: "Weld a Warp drive (after the Foundry); zoom out to the galaxy, tap a lane, Warp", done: ({ state, ship }) => !!ship.warp || ship.sectorIndex !== state.galaxy.home },
];
export function emptyGoals() { return { tracks: {}, of: {} }; }
// The id of the base whose track a ship is on, else the ship's own track (its ship id).
export function trackOf(state, ship) {
    const id = state.goals?.of[ship.name];
    return id && state.structures.some((s) => s.id === id) ? id : ship.id;
}
const onOwnTrack = (state, ship, at) => !state.structures.some((s) => s.id === at);
function join(g, ship, from, to) {
    g.tracks[to] ??= { ...(g.tracks[from] ?? {}) };
    g.of[ship.name] = to;
}
// A ship joins the track of the base it sets down at, or of the newest base it founded while on its own.
function follow(state, g, ship) {
    const at = trackOf(state, ship);
    if (ship.pad && ship.pad.structure !== at && !isNpcId(ship.pad.structure) && state.structures.some((s) => s.id === ship.pad.structure)) {
        join(g, ship, at, ship.pad.structure);
        return ship.pad.structure;
    }
    if (onOwnTrack(state, ship, at)) {
        // The newest base it founded, else the newest it is crew at (joined by an invite or added by the owner).
        const mine = state.structures.filter((s) => !isNpcId(s.id) && s.by === ship.name).sort((a, b) => b.foundedAt - a.foundedAt)[0]
            ?? state.structures.filter((s) => !isNpcId(s.id) && s.access?.members?.[ship.id]?.role === "crew").sort((a, b) => b.foundedAt - a.foundedAt)[0];
        if (mine) {
            join(g, ship, at, mine.id);
            return mine.id;
        }
    }
    return at;
}
// Checks every ship's track once (the server's tick calls it about once a second) and returns the
// log lines for the steps done: `GOAL 3/11: FOUND A BASE (SHOT)`.
export function tickGoals(state) {
    const g = (state.goals ??= emptyGoals()), lines = [];
    for (const ship of state.ships) {
        const id = follow(state, g, ship), done = (g.tracks[id] ??= {}), base = state.structures.find((s) => s.id === id) ?? null;
        for (const goal of GOALS) {
            if (done[goal.id] !== undefined || (goal.after && done[goal.after] === undefined) || !goal.done({ state, ship, base }))
                continue;
            done[goal.id] = state.t;
            lines.push(`GOAL ${Object.keys(done).length}/${GOALS.length}: ${goal.title.toUpperCase()} (${ship.name})`);
        }
    }
    return lines;
}
export function goalsFor(state, ship) {
    const id = trackOf(state, ship), done = state.goals?.tracks[id] ?? {}, base = state.structures.find((s) => s.id === id);
    const steps = GOALS.map((g) => ({ id: g.id, title: g.title, how: g.how, done: done[g.id] !== undefined }));
    return { base: base ? base.name : ship.name, count: steps.filter((s) => s.done).length, total: steps.length, steps, next: steps.findIndex((s) => !s.done) };
}
