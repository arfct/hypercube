// The goals track (plan 52): a short first-session ladder from the first ore to the first warp,
// each step with one line of how, completed from the sim's state. It starts on the ground (plan 22,
// The ground start): a rover mines, smelts, founds, and builds its way to a Thruster and orbit.
// Each player has one checklist (amended 2026-11-11), kept by ship id. A base step counts at any
// base the ship is at (in its area, on its pad, or in its planet's space for an orbital base) or
// belongs to (founded, or crew), so visiting a crewmate's base completes what that base has.
// Types only from world.ts, so this module has no runtime cycle with it.
import { priceOf, isKnown } from "./research.js";
import type { WorldState, Ship, Structure, Piece } from "./world.js";
import { itemOf, blockOf, ITEMS, RECIPES, ALCHEMY_ONLY, type BlockId } from "./catalog.js";
import { builtTier } from "./cores.js";
import { reachOfBlock as reach } from "./reach.js";
import { isNpcId } from "./npc.js";

// tracks: per ship id, each step's id with the sim time it was done. of: per ship name, the base
// track a ship followed before one checklist per player; read once to merge, then deleted.
export type GoalsState = { tracks: Record<string, Record<string, number>>; of: Record<string, string> };
export type GoalCtx = { state: WorldState; ship: Ship; base: Structure | null };
// after: a step that only counts once that one is done on the track (smelting needs the ore first;
// a new ship's starting cargo is not a smelt).
// The build window's guide (plan 52 as amended 2026-11-15): block, the block the step makes or learns; items, the
// materials it asks for besides the block's cost; found, the step places a base.
export type Goal = { id: string; title: string; how: string; done: (c: GoalCtx) => boolean; after?: string; block?: BlockId; items?: string[]; found?: boolean };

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
  // The first step: a Material sensor of Stone on your ship, which shows the ore fields of its face (amended 2026-11-15).
  { id: "sensor", title: "Weld a Material sensor", how: `Clear rock for Stone (double-click a rock), then Edit your ship and pick Material sensor (${costText("sensor")}): it shows this face's ore fields`, block: "sensor", done: ({ ship, base }) => ship.pieces.some((q) => q.welded && q.block === "sensor") || welded(base, "sensor") },
  // Stage 1, the landing face (plan 36).
  { id: "mine", title: "Mine ore", how: "Drive near a Quartz or Clay field and Collect: the figure carries the ore back", items: ["Quartz", "Clay"], done: ({ ship }) => holdsStage(ship.items, "raw", "Stone") || ship.pieces.some((q) => !!q.batch) },
  { id: "smelt", title: "Smelt at the Kit", how: "The Kit refines 3 raw to 1 on its own, 10 s", after: "mine", items: ["Glass", "Ceramic"], done: ({ ship }) => holdsStage(ship.items, "material") },
  { id: "found", title: "Place a base", how: "On the surface, away from rock: Place base", found: true, done: ({ base }) => own(base) },
  { id: "power", title: "Power it", how: `Weld a Generator (${costText("generator")}); it burns Coal`, block: "generator", done: ({ base }) => own(base) && ["solar", "generator", "reactor"].some((b) => welded(base, b)) },
  { id: "furnace", title: "Weld a Furnace", how: `Enter the base, Edit, pick Furnace (${costText("furnace")}), tap a cell`, block: "furnace", done: ({ base }) => own(base) && welded(base, "furnace") },
  { id: "refine", title: "Refine at the base", how: "Dock or haul ore there; the Furnace runs itself", items: ["Coal"], done: ({ base }) => own(base) && base!.pieces.some((q) => q.welded && (q.block === "furnace" || q.block === "refinery" || q.block === "foundry") && !!q.batch && !q.dark) },
  { id: "learn", title: "Learn the Flight engine", how: `Firsts and samples earn Data; in the picker, Learn Flight engine: ${priceOf("thruster")} Data`, block: "thruster", done: ({ state, ship }) => isKnown(state, ship, "thruster") },
  { id: "thruster", title: "Weld a Flight engine", how: `Edit your ship, pick Flight engine (${costText("thruster")}); carry Carbon for fuel`, block: "thruster", done: ({ ship }) => ship.pieces.some((q) => q.welded && !!blockOf(q.block).thrust) },
  { id: "lab", title: "Weld an Alembic", how: costText("alembic"), block: "alembic", done: ({ base }) => own(base) && welded(base, "alembic") },
  { id: "mk2", title: "Computer Mk.2", how: `Place it on the base: ${costText("computer2")}`, block: "computer2", done: ({ base }) => own(base) && builtTier(base!) >= 2 },
  // Stage 2, the home planet's faces.
  { id: "flight", title: "Weld a Flight engine Mk2", how: `${costText("flightThruster")}; it flies over the range`, block: "flightThruster", done: ({ ship }) => ship.pieces.some((q) => q.welded && reach(q.block) >= 2) },
  { id: "cross", title: "Cross to another face", how: "Fly into the face's edge: Aluminum, Zinc and Lead lie past it", items: ["Aluminum ore"], done: ({ ship }) => !!ship.crossed },
  { id: "propellant", title: "Make Propellant", how: "The Alembic makes it from Resin and Carbon; Launch thrusters burn it", items: ["Propellant"], done: ({ ship, base }) => (ship.items.Propellant ?? 0) > 0 || (!!base && (base.items.Propellant ?? 0) > 0) },
  { id: "mk3", title: "Computer Mk.3", how: `Place it on the base: ${costText("computer3")}`, block: "computer3", done: ({ base }) => own(base) && builtTier(base!) >= 3 },
  // Stage 3, orbit.
  { id: "orbit", title: "Reach orbit", how: `Weld Launch thrusters (${costText("launchThruster")}); with Propellant aboard, Launch`, block: "launchThruster", done: ({ ship }) => !ship.surface && !ship.warp },
  { id: "moon", title: "Land on the moon", how: "Launch thrusters fly the planet's space; Tungsten, Titanium and Silver are on the moon", items: ["Tungsten ore"], done: ({ state, ship }) => !!ship.surface && !!bodyOf(state, ship.surface)?.parent },
  { id: "fabricator", title: "Weld a Fabricator", how: `${costText("fabricator")}; it makes Titanium ingot`, block: "fabricator", done: ({ base }) => own(base) && welded(base, "fabricator") },
  { id: "mk4", title: "Computer Mk.4", how: `Place it on the base: ${costText("computer4")}`, block: "computer4", done: ({ base }) => own(base) && builtTier(base!) >= 4 },
  // Stage 4, the system.
  { id: "leave", title: "Leave the well", how: `Launch thrusters Mk2 (${costText("thrusterMk3")}) fly out of the planet's space on Propellant`, block: "thrusterMk3", done: ({ state, ship, base }) => {
    // Out of the well of the base it counts at, else of the home planet.
    const from = base?.planet ?? state.sectors[state.galaxy.home]?.planets.find((p) => p.home)?.id ?? null;
    if (!from) return false;
    const home = bodyOf(state, from), space = home?.parent ?? home?.id;
    const body = bodyOf(state, ship.surface ?? ship.holding);
    return !!body && (body.parent ?? body.id) !== space;
  } },
  { id: "trade", title: "Trade at the depot", how: "Dock at the Ledger's Depot by the outermost planet: Trade", done: ({ state, ship }) => { const crewId = ship.crew?.crewId ?? "unknown"; return Object.values(state.trade?.standing ?? {}).some((by) => (by[crewId] ?? 0) > 0); } },
  { id: "drone", title: "Build a drone", how: "More, Computer at the base: Build drone (3 Al ingot, Ceramic, Glass)", done: ({ state, base }) => own(base) && (state.drones ?? []).some((d) => d.base === base!.id) },
  { id: "mk5", title: "Computer Mk.5", how: `Place it on the base: ${costText("computer5")}; Lithium on exotic worlds, Isotope by trade`, block: "computer5", done: ({ base }) => own(base) && builtTier(base!) >= 5 },
  // Stage 5, the galaxy.
  { id: "warp", title: "Warp", how: `Weld a Warp core (${costText("warpDrive")}); with Quintessence aboard, zoom out to the galaxy, tap a lane, Warp`, block: "warpDrive", done: ({ state, ship }) => !!ship.warp || ship.sectorIndex !== state.galaxy.home },
];

export function emptyGoals(): GoalsState { return { tracks: {}, of: {} }; }
// A ship's checklist: its own, by ship id.
export function trackOf(_state: WorldState, ship: Ship): string { return ship.id; }

// The bases whose steps count for a ship: those it is at (near, as the sim decides) and those it
// founded or is crew at.
function basesOf(state: WorldState, ship: Ship, near: (ship: Ship, s: Structure) => boolean): Structure[] {
  return state.structures.filter((s) => !isNpcId(s.id) && (s.by === ship.name || s.access?.members?.[ship.id]?.role === "crew" || near(ship, s)));
}

// A ship that followed a base's track before keeps every step that track had (the earlier time wins).
function mergeOld(g: GoalsState, ship: Ship): void {
  const from = g.of?.[ship.name];
  if (from === undefined) return;
  const mine = (g.tracks[ship.id] ??= {});
  for (const [id, t] of Object.entries(g.tracks[from] ?? {})) if (mine[id] === undefined || t < mine[id]) mine[id] = t;
  delete g.of[ship.name];
}

// Checks every ship's checklist once (the server's tick calls it about once a second) and returns the
// log lines for the steps done: `GOAL 3/11: FOUND A BASE (SHOT)`. near: whether a ship is at a base
// (world.ts's nearStructure, passed in so this module needs nothing at run time from world.ts).
export function tickGoals(state: WorldState, near: (ship: Ship, s: Structure) => boolean = () => false): string[] {
  const g = (state.goals ??= emptyGoals()), lines: string[] = [];
  g.of ??= {};
  for (const ship of state.ships) {
    mergeOld(g, ship);
    const done = (g.tracks[ship.id] ??= {});
    const bases: (Structure | null)[] = basesOf(state, ship, near);
    if (!bases.length) bases.push(null);
    for (const goal of GOALS) {
      if (done[goal.id] !== undefined || (goal.after && done[goal.after] === undefined) || !bases.some((base) => goal.done({ state, ship, base }))) continue;
      done[goal.id] = state.t;
      lines.push(`GOAL ${Object.keys(done).length}/${GOALS.length}: ${goal.title.toUpperCase()} (${ship.name})`);
    }
  }
  // Base tracks from before have been merged into every ship that followed them.
  for (const id of Object.keys(g.tracks)) if (!state.ships.some((s) => s.id === id) && Object.values(g.of).every((t) => t !== id)) delete g.tracks[id];
  return lines;
}

// What a ship's goals panel shows: its name, each step with whether it is done, and the next.
export type GoalView = { base: string; count: number; total: number; steps: { id: string; title: string; how: string; done: boolean }[]; next: number };
export function goalsFor(state: WorldState, ship: Ship): GoalView {
  const done = state.goals?.tracks[ship.id] ?? {};
  const steps = GOALS.map((g) => ({ id: g.id, title: g.title, how: g.how, done: done[g.id] !== undefined }));
  return { base: ship.name, count: steps.filter((s) => s.done).length, total: steps.length, steps, next: steps.findIndex((s) => !s.done) };
}


// The build window's guide (plan 52 as amended 2026-11-15; the checklist panel went with it): the next step on the
// ship's track, the block it makes or learns, and the items to make for it, so the window can mark them with a dot
// and say plainly how to get each. items: the step's own items and the block's cost items the ship and its crew's
// bases do not hold enough of, each followed by what it is made from when that is missing too (its raw, or a
// recipe's inputs), three levels at most.
export type Guide = { step: string; title: string; how: string; block: BlockId | null; items: string[]; found: boolean; index: number; total: number };
export function guideFor(state: WorldState, ship: Ship): Guide | null {
  const done = state.goals?.tracks[ship.id] ?? {}, i = GOALS.findIndex((g) => done[g.id] === undefined);
  if (i < 0) return null;
  const g = GOALS[i], held: Record<string, number> = { ...ship.items };
  for (const s of basesOf(state, ship, () => false)) for (const [k, n] of Object.entries(s.items ?? {})) held[k] = (held[k] ?? 0) + n;
  const has = (k: string, n = 1) => (held[k] ?? 0) >= n;
  const want: string[] = [];
  const add = (k: string, depth: number) => {
    if (want.includes(k) || !itemOf(k)) return;
    want.push(k);
    if (depth >= 3 || has(k)) return;
    // What it is made from: the raw that refines to it, else a two-input recipe's inputs.
    const raw = ITEMS.find((r) => r.stage === "raw" && r.refinesTo === k && !ALCHEMY_ONLY.includes(r.name) && r.name !== "Regolith" && r.name !== "Scrap");
    if (raw) { add(raw.name, depth + 1); return; }
    const rec = RECIPES.find((r) => r.name === k);
    if (rec) for (const inp of rec.inputs) add(inp, depth + 1);
  };
  for (const k of g.items ?? []) add(k, 1);
  if (g.block) for (const [k, n] of Object.entries(blockOf(g.block).cost)) if (!has(k, n)) add(k, 1);
  return { step: g.id, title: g.title, how: g.how, block: g.block ?? null, items: want, found: !!g.found, index: i, total: GOALS.length };
}
