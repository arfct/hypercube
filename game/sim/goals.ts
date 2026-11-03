// The goals track (plan 52): a short first-session ladder from the first ore to the first warp,
// each step with one line of how, completed from the sim's state. Progress is shared by a crew:
// it is kept per base, and a ship's track is the base it last set down on a pad at, else the newest
// base it founded, else the hub's, which every new ship starts on. A base founded or joined from a
// track starts with that track's steps, so nothing a crew has done is asked again.
// Types only from world.ts, so this module has no runtime cycle with it.
import type { WorldState, Ship, Structure, Piece } from "./world.js";
import { itemOf, blockOf, FUEL_ITEM, FUEL_RESERVE, type BlockId } from "./catalog.js";
import { builtTier } from "./cores.js";
import { isNpcId } from "./npc.js";

// tracks: per base id, each step's id with the sim time it was done; of: per ship name, its track.
export type GoalsState = { tracks: Record<string, Record<string, number>>; of: Record<string, string> };
export type GoalCtx = { state: WorldState; ship: Ship; base: Structure | null };
// after: a step that only counts once that one is done on the track (smelting needs the ore first;
// a new ship's starting cargo is not a smelt).
export type Goal = { id: string; title: string; how: string; done: (c: GoalCtx) => boolean; after?: string };

const HUB = "hub";
const welded = (s: Structure | null, block: string) => !!s && s.pieces.some((q: Piece) => q.welded && q.block === block);
const own = (s: Structure | null) => !!s && s.id !== HUB;
const holdsStage = (items: Record<string, number>, stage: string, except?: string) => Object.keys(items).some((k) => k !== except && items[k] > 0 && itemOf(k)?.stage === stage);
// The body a base stands at, and the planet whose space that is (a moon's planet).
function bodyOf(state: WorldState, id: string | null): { id: string; parent?: string } | undefined {
  for (const s of Object.values(state.sectors)) { const p = s.planets.find((q) => q.id === id) ?? s.moons?.find((q) => q.id === id); if (p) return p; }
  return undefined;
}

// A block's cost as the panel says it, read from the catalog so a retuned cost reads right.
const costText = (id: BlockId) => Object.entries(blockOf(id).cost).map(([k, n]) => `${n} ${k}`).join(", ");

// The ladder, in order. A step done out of order (a crewmate's Furnace) still counts.
export const GOALS: Goal[] = [
  { id: "mine", title: "Mine ore", how: "Go to a planet, Descend, Scoop over a field", done: ({ ship }) => holdsStage(ship.items, "raw") },
  { id: "smelt", title: "Smelt at the Kit", how: "The Kit refines 3 raw to 1 on its own, 10 s", after: "mine", done: ({ ship }) => holdsStage(ship.items, "material", FUEL_ITEM) || (ship.items[FUEL_ITEM] || 0) > FUEL_RESERVE },
  { id: "found", title: "Found a base", how: "Land on a surface or hold in orbit: Found base", done: ({ base }) => own(base) },
  { id: "furnace", title: "Weld a Furnace", how: "Enter the base, Edit, pick Furnace, tap a cell", done: ({ base }) => own(base) && welded(base, "furnace") },
  { id: "power", title: "Power it", how: `Weld a Solar panel: ${costText("solar")}`, done: ({ base }) => own(base) && ["solar", "generator", "reactor"].some((b) => welded(base, b)) },
  { id: "refine", title: "Refine at the base", how: "Dock or haul ore there; the Furnace runs itself", done: ({ base }) => own(base) && base!.pieces.some((q) => q.welded && (q.block === "furnace" || q.block === "refinery") && !!q.batch && !q.dark) },
  { id: "drone", title: "Build a drone", how: "More, Computer at the base: Build drone (3 Al ingot, Ceramic, Glass)", done: ({ state, base }) => own(base) && (state.drones ?? []).some((d) => d.base === base!.id) },
  { id: "leave", title: "Leave the home planet", how: "Tungsten is on moons and arid worlds; arid heat needs a Heat Shield", done: ({ state, ship, base }) => {
    if (!own(base) || !base!.planet) return false;
    const home = bodyOf(state, base!.planet), space = home?.parent ?? home?.id;
    return (!!ship.surface && ship.surface !== base!.planet) || (!!ship.holding && ship.holding !== space);
  } },
  { id: "trade", title: "Trade at the depot", how: "Dock at the NPC base by the outermost planet: Trade", done: ({ state, ship }) => Object.values(state.trade?.standing ?? {}).some((by) => (by[ship.name] ?? 0) > 0) },
  { id: "lab", title: "Weld a Chemistry Lab", how: costText("lab"), done: ({ base }) => own(base) && welded(base, "lab") },
  { id: "mk2", title: "Computer Mk.2", how: `Place it on the base: ${costText("computer2")}`, done: ({ base }) => own(base) && builtTier(base!) >= 2 },
  { id: "refinery", title: "Reach the Refinery", how: `${costText("refinery")}; Steel: Lab, Iron ingot + Carbon`, done: ({ base }) => own(base) && welded(base, "refinery") },
  { id: "warp", title: "Warp", how: "Weld a Warp drive (after the Foundry); zoom out to the galaxy, tap a lane, Warp", done: ({ state, ship }) => !!ship.warp || ship.sectorIndex !== state.galaxy.home },
];

export function emptyGoals(): GoalsState { return { tracks: { [HUB]: {} }, of: {} }; }
// The id of the base whose track a ship is on.
export function trackOf(state: WorldState, ship: Ship): string {
  const id = state.goals?.of[ship.name];
  return id && state.structures.some((s) => s.id === id) ? id : HUB;
}
function join(g: GoalsState, ship: Ship, from: string, to: string): void {
  g.tracks[to] ??= { ...(g.tracks[from] ?? {}) };
  g.of[ship.name] = to;
}
// A ship joins the track of the base it sets down at, or of the newest base it founded while on the hub's.
function follow(state: WorldState, g: GoalsState, ship: Ship): string {
  const at = trackOf(state, ship);
  if (ship.pad && ship.pad.structure !== HUB && ship.pad.structure !== at && !isNpcId(ship.pad.structure) && state.structures.some((s) => s.id === ship.pad!.structure)) { join(g, ship, at, ship.pad.structure); return ship.pad.structure; }
  if (at === HUB) {
    // The newest base it founded, else the newest it is crew at (joined by an invite or added by the owner).
    const mine = state.structures.filter((s) => s.id !== HUB && s.by === ship.name).sort((a, b) => b.foundedAt - a.foundedAt)[0]
      ?? state.structures.filter((s) => s.id !== HUB && s.access?.members?.[ship.id]?.role === "crew").sort((a, b) => b.foundedAt - a.foundedAt)[0];
    if (mine) { join(g, ship, at, mine.id); return mine.id; }
  }
  return at;
}

// Checks every ship's track once (the server's tick calls it about once a second) and returns the
// log lines for the steps done: `GOAL 3/11: FOUND A BASE (SHOT)`.
export function tickGoals(state: WorldState): string[] {
  const g = (state.goals ??= emptyGoals()), lines: string[] = [];
  for (const ship of state.ships) {
    const id = follow(state, g, ship), done = (g.tracks[id] ??= {}), base = state.structures.find((s) => s.id === id) ?? null;
    for (const goal of GOALS) {
      if (done[goal.id] !== undefined || (goal.after && done[goal.after] === undefined) || !goal.done({ state, ship, base })) continue;
      done[goal.id] = state.t;
      lines.push(`GOAL ${Object.keys(done).length}/${GOALS.length}: ${goal.title.toUpperCase()} (${ship.name})`);
    }
  }
  return lines;
}

// What a ship's goals panel shows: its track's base, each step with whether it is done, and the next.
export type GoalView = { base: string; count: number; total: number; steps: { id: string; title: string; how: string; done: boolean }[]; next: number };
export function goalsFor(state: WorldState, ship: Ship): GoalView {
  const id = trackOf(state, ship), done = state.goals?.tracks[id] ?? {}, base = state.structures.find((s) => s.id === id);
  const steps = GOALS.map((g) => ({ id: g.id, title: g.title, how: g.how, done: done[g.id] !== undefined }));
  return { base: base ? base.name : "HUB", count: steps.filter((s) => s.done).length, total: steps.length, steps, next: steps.findIndex((s) => !s.done) };
}
