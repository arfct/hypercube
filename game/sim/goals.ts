// The goals track (plan 52): a short first-session ladder from the first ore to the first warp,
// each step with one line of how, completed from the sim's state. It starts on the ground (plan 22,
// The ground start): a rover mines, smelts, founds, and builds its way to a Thruster and orbit.
// Progress is shared by a crew: it is kept per base, and a ship's track is the base it last set down
// on a pad at, else the newest base it founded or is crew at, else its own (keyed by its ship id),
// which every new ship starts on. A base founded or joined from a track starts with that track's
// steps, so nothing a crew has done is asked again.
// Types only from world.ts, so this module has no runtime cycle with it.
import { priceOf, isKnown } from "./research.js";
import type { WorldState, Ship, Structure, Piece } from "./world.js";
import { itemOf, blockOf, type BlockId } from "./catalog.js";
import { builtTier } from "./cores.js";
import { reachOfBlock as reach } from "./reach.js";
import { isNpcId } from "./npc.js";

// tracks: per base id, each step's id with the sim time it was done; of: per ship name, its track.
export type GoalsState = { tracks: Record<string, Record<string, number>>; of: Record<string, string> };
export type GoalCtx = { state: WorldState; ship: Ship; base: Structure | null };
// after: a step that only counts once that one is done on the track (smelting needs the ore first;
// a new ship's starting cargo is not a smelt).
export type Goal = { id: string; title: string; how: string; done: (c: GoalCtx) => boolean; after?: string };

const welded = (s: Structure | null, block: string) => !!s && s.pieces.some((q: Piece) => q.welded && q.block === block);
const own = (s: Structure | null) => !!s;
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
  // Stage 1, the landing face (plan 36).
  { id: "mine", title: "Mine ore", how: "Drive near a field and Collect: the figure carries the ore back", done: ({ ship }) => holdsStage(ship.items, "raw") || ship.pieces.some((q) => !!q.batch) },
  { id: "smelt", title: "Smelt at the Kit", how: "The Kit refines 3 raw to 1 on its own, 10 s", after: "mine", done: ({ ship }) => holdsStage(ship.items, "material") },
  { id: "found", title: "Place a base", how: "On the surface, away from rock: Place base", done: ({ base }) => own(base) },
  { id: "power", title: "Power it", how: `Weld a Generator (${costText("generator")}); it burns Coal`, done: ({ base }) => own(base) && ["solar", "generator", "reactor"].some((b) => welded(base, b)) },
  { id: "furnace", title: "Weld a Furnace", how: `Enter the base, Edit, pick Furnace (${costText("furnace")}), tap a cell`, done: ({ base }) => own(base) && welded(base, "furnace") },
  { id: "refine", title: "Refine at the base", how: "Dock or haul ore there; the Furnace runs itself", done: ({ base }) => own(base) && base!.pieces.some((q) => q.welded && (q.block === "furnace" || q.block === "refinery" || q.block === "foundry") && !!q.batch && !q.dark) },
  { id: "learn", title: "Learn the Flight engine", how: `Firsts and samples earn Data; in the picker, Learn Flight engine: ${priceOf("thruster")} Data`, done: ({ state, ship }) => isKnown(state, ship, "thruster") },
  { id: "thruster", title: "Weld a Flight engine", how: `Edit your ship, pick Flight engine (${costText("thruster")}); carry Carbon for fuel`, done: ({ ship }) => ship.pieces.some((q) => q.welded && !!blockOf(q.block).thrust) },
  { id: "lab", title: "Weld an Alembic", how: costText("alembic"), done: ({ base }) => own(base) && welded(base, "alembic") },
  { id: "mk2", title: "Computer Mk.2", how: `Place it on the base: ${costText("computer2")}`, done: ({ base }) => own(base) && builtTier(base!) >= 2 },
  // Stage 2, the home planet's faces.
  { id: "flight", title: "Weld a Flight engine Mk2", how: `Docked at a Mk.2 base: ${costText("flightThruster")}; it flies over the range`, done: ({ ship }) => ship.pieces.some((q) => q.welded && reach(q.block) >= 2) },
  { id: "cross", title: "Cross to another face", how: "Fly into the face's edge: Aluminum, Zinc and Lead lie past it", done: ({ ship }) => !!ship.crossed },
  { id: "propellant", title: "Make Propellant", how: "The Alembic makes it from Resin and Carbon; Launch thrusters burn it", done: ({ ship, base }) => (ship.items.Propellant ?? 0) > 0 || (!!base && (base.items.Propellant ?? 0) > 0) },
  { id: "mk3", title: "Computer Mk.3", how: `Place it on the base: ${costText("computer3")}`, done: ({ base }) => own(base) && builtTier(base!) >= 3 },
  // Stage 3, orbit.
  { id: "orbit", title: "Reach orbit", how: `Weld Launch thrusters (${costText("launchThruster")}); with Propellant aboard, Launch`, done: ({ ship }) => !ship.surface && !ship.warp },
  { id: "moon", title: "Land on the moon", how: "Launch thrusters fly the planet's space; Tungsten, Titanium and Silver are on the moon", done: ({ state, ship }) => !!ship.surface && !!bodyOf(state, ship.surface)?.parent },
  { id: "fabricator", title: "Weld a Fabricator", how: `${costText("fabricator")}; it makes Titanium ingot`, done: ({ base }) => own(base) && welded(base, "fabricator") },
  { id: "mk4", title: "Computer Mk.4", how: `Place it on the base: ${costText("computer4")}`, done: ({ base }) => own(base) && builtTier(base!) >= 4 },
  // Stage 4, the system.
  { id: "leave", title: "Leave the well", how: `Launch thrusters Mk2 (${costText("thrusterMk3")}) fly out of the planet's space on Propellant`, done: ({ state, ship, base }) => {
    if (!own(base) || !base!.planet) return false;
    const home = bodyOf(state, base!.planet), space = home?.parent ?? home?.id;
    const body = bodyOf(state, ship.surface ?? ship.holding);
    return !!body && (body.parent ?? body.id) !== space;
  } },
  { id: "trade", title: "Trade at the depot", how: "Dock at the Ledger's Depot by the outermost planet: Trade", done: ({ state, ship }) => { const crewId = ship.crew?.crewId ?? "unknown"; return Object.values(state.trade?.standing ?? {}).some((by) => (by[crewId] ?? 0) > 0); } },
  { id: "drone", title: "Build a drone", how: "More, Computer at the base: Build drone (3 Al ingot, Ceramic, Glass)", done: ({ state, base }) => own(base) && (state.drones ?? []).some((d) => d.base === base!.id) },
  { id: "mk5", title: "Computer Mk.5", how: `Place it on the base: ${costText("computer5")}; Lithium on exotic worlds, Isotope by trade`, done: ({ base }) => own(base) && builtTier(base!) >= 5 },
  // Stage 5, the galaxy.
  { id: "warp", title: "Warp", how: `Weld a Warp core (${costText("warpDrive")}); with Quintessence aboard, zoom out to the galaxy, tap a lane, Warp`, done: ({ state, ship }) => !!ship.warp || ship.sectorIndex !== state.galaxy.home },
];

export function emptyGoals(): GoalsState { return { tracks: {}, of: {} }; }
// The id of the base whose track a ship is on, else the ship's own track (its ship id).
export function trackOf(state: WorldState, ship: Ship): string {
  const id = state.goals?.of[ship.name];
  return id && state.structures.some((s) => s.id === id) ? id : ship.id;
}
const onOwnTrack = (state: WorldState, ship: Ship, at: string) => !state.structures.some((s) => s.id === at);
function join(g: GoalsState, ship: Ship, from: string, to: string): void {
  g.tracks[to] ??= { ...(g.tracks[from] ?? {}) };
  g.of[ship.name] = to;
}
// A ship joins the track of the base it sets down at, or of the newest base it founded while on its own.
function follow(state: WorldState, g: GoalsState, ship: Ship): string {
  const at = trackOf(state, ship);
  if (ship.pad && ship.pad.structure !== at && !isNpcId(ship.pad.structure) && state.structures.some((s) => s.id === ship.pad!.structure)) { join(g, ship, at, ship.pad.structure); return ship.pad.structure; }
  if (onOwnTrack(state, ship, at)) {
    // The newest base it founded, else the newest it is crew at (joined by an invite or added by the owner).
    const mine = state.structures.filter((s) => !isNpcId(s.id) && s.by === ship.name).sort((a, b) => b.foundedAt - a.foundedAt)[0]
      ?? state.structures.filter((s) => !isNpcId(s.id) && s.access?.members?.[ship.id]?.role === "crew").sort((a, b) => b.foundedAt - a.foundedAt)[0];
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
  return { base: base ? base.name : ship.name, count: steps.filter((s) => s.done).length, total: steps.length, steps, next: steps.findIndex((s) => !s.done) };
}
