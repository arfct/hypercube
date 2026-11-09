// The view record and its rules (plans 43 and 51): what the client looks at, which views are legal
// for the ship's situation, the one step per view event, and the repair that moves an illegal view
// to the nearest legal one. Pure: every function takes a context { state, me, view, selection } and
// returns a value, so main.js and scripts/view-walk.mjs run the same logic.
//
// view: { kind, id, cockpit, editing, stop }
//   kind: galaxy | system | planet | surface | structure | ship (the focus of the zoom path)
//   cockpit: the cockpit level, over `kind` as the level leaving it returns to
//   editing: the Edit tool, only at a base's mid and close stops and the ship's close stop
//   stop: the framing within the tier, WIDE, MID or CLOSE (the cockpit's own while it is on)
//
// The path (plan 51) is derived from the ship's situation only: the galaxy, the system, the planet
// whose space the ship is in, its surface when on it, the base the ship is at, the ship. Nothing off
// the path can be viewed (NOT HERE).
import { planetAt, nearStructure, sectorIndexOfStructure, spaceRadius, dockBases, choosePad, hasComputer, haulBase, homePlanet, goalsFor } from "./sim/index.js";

export const WIDE = 0, MID = 1, CLOSE = 2;
export const STOP_NAMES = ["wide", "mid", "close"];
// The zoom menu's rows, outermost first; each jumps to its tier's mid stop.
export const LEVELS = [["galaxy", "Galaxy"], ["system", "Solar system"], ["planet", "Planetary orbit"], ["surface", "Planetary surface"], ["base", "Base"], ["ship", "Ship"]];
const RANK = { galaxy: 0, system: 1, planet: 2, surface: 3, structure: 4, ship: 5 };
const BUILDING = new Set(["structure", "ship"]);

export const initialView = () => ({ kind: "system", id: null, cockpit: false, editing: false, stop: MID });
export const building = (v) => BUILDING.has(v.kind);
// The stops that frame what is built: a base at mid and close, the ship at close.
export const editStop = (v) => !v.cockpit && ((v.kind === "structure" && v.stop >= MID) || (v.kind === "ship" && v.stop === CLOSE));
const structureOf = (ctx, id) => ctx.state.structures.find((s) => s.id === id) ?? null;
const planetOf = (ctx, id) => ctx.state.sector.planets.find((p) => p.id === id) ?? ctx.state.sector.moons?.find((p) => p.id === id) ?? null;
// The planet whose space a body is in: a moon's planet (plan 18), else the body.
const spaceOfBody = (ctx, b) => (b && b.parent ? planetOf(ctx, b.parent) : b);
export function following(ctx) { return !!ctx.view.cockpit && !!ctx.me; }
// The sector the view shows: your ship's, else home (plan 41).
export function shownSector(ctx) { return ctx.me ? ctx.me.sectorIndex : ctx.state.galaxy.home; }
const inShown = (ctx, s) => !!s && sectorIndexOfStructure(ctx.state, s) === shownSector(ctx);

// ---- the situation, derived from your ship each state message ----

// place: none | space | holding | surface | pad | warp; at: the planet or structure id.
export function situationOf(state, me) {
  if (!me) return { place: "none", at: null, sector: state.galaxy.home };
  const [place, at] = me.warp ? ["warp", me.warp.to] : me.pad ? ["pad", me.pad.structure] : me.surface ? ["surface", me.surface] : me.holding ? ["holding", me.holding] : ["space", null];
  return { place, at, sector: me.sectorIndex };
}

// ---- where the ship is: its planet, its base, the path ----

// The planet whose space the ship is in or whose surface it is on, else null.
export function shipPlanet(ctx) {
  const { me, state } = ctx;
  if (!me || me.warp) return null;
  const id = me.surface || me.holding || (me.pad ? structureOf(ctx, me.pad.structure)?.planet : null);
  if (id) return spaceOfBody(ctx, planetOf(ctx, id));
  for (const p of state.sector.planets) { const { pos } = planetAt(p, state.t); if (Math.hypot(pos.x - me.x, pos.y - me.y) <= spaceRadius(p)) return p; }
  return null;
}
// The base the ship is at: the one whose pad it is on, else one in reach.
export function shipBase(ctx) {
  const { me, state } = ctx;
  if (!me || me.warp) return null;
  const at = me.pad ? structureOf(ctx, me.pad.structure) : null;
  if (at && inShown(ctx, at)) return at;
  return state.structures.find((s) => inShown(ctx, s) && nearStructure(state, me, s)) ?? null;
}
// The tiers the view may show, outermost first, each with its first stop: the ship tier starts at
// mid after a base, whose close stop is already tighter than the ship's wide one.
export function pathOf(ctx) {
  const out = [{ kind: "galaxy", id: null, lo: WIDE }, { kind: "system", id: null, lo: WIDE }], { me } = ctx;
  if (!me || me.warp) return out;
  const p = shipPlanet(ctx), b = shipBase(ctx);
  // Sight follows reach (plan 36): until the ship's crew has left the well (the goals' leave step) or the
  // ship has Launch thrusters Mk2 welded, the view stops at the planet's orbit.
  if (p && grounded(ctx)) out.length = 0;
  if (p) out.push({ kind: "planet", id: p.id, lo: WIDE });
  // A moon has no tier of its own (plan 18): its surface sits under its planet's orbit.
  if (p && me.surface && spaceOfBody(ctx, planetOf(ctx, me.surface))?.id === p.id) out.push({ kind: "surface", id: me.surface, lo: WIDE });
  if (b) out.push({ kind: "structure", id: b.id, lo: WIDE });
  out.push({ kind: "ship", id: me.id, lo: b ? MID : WIDE });
  return out;
}
// A ship held by its planet's well (plan 36, Sight follows reach): no Launch thrusters Mk2 welded on it, and
// its track has not left the well (plan 52's leave step). The system and the galaxy are off its path.
export function grounded(ctx) {
  const { me, state } = ctx;
  if (!me || !state || !state.goals) return false;
  if (me.pieces?.some((q) => q.welded && q.block === "thrusterMk3")) return false;
  return !goalsFor(state, me).steps.find((s) => s.id === "leave")?.done;
}
const OUT_OF_REACH = "LAUNCH THRUSTERS MK2 SEE PAST THE WELL";
const indexOn = (path, v) => path.findIndex((t) => t.kind === v.kind && t.id === (v.id ?? null));
export function onPath(ctx, focus) { return indexOn(pathOf(ctx), focus) >= 0; }

// ---- which planet, which level ----

// The one planet the label, the telemetry and leaving the cockpit mean: the selection's planet, the
// focused planet (not while following the ship, where the focus is stale), the focused base's planet,
// the planet held at or stood on, the order's target, else the nearest.
export function selectedPlanet(ctx) {
  const { state, me, view, selection } = ctx;
  if (!state) return null;
  const sel = selection && (selection.kind === "structure" ? structureOf(ctx, selection.id)?.planet : ["planet", "ore", "field"].includes(selection.kind) ? selection.id : null);
  if (sel && planetOf(ctx, sel)) return planetOf(ctx, sel);
  if (!following(ctx)) {
    if ((view.kind === "planet" || view.kind === "surface") && planetOf(ctx, view.id)) return planetOf(ctx, view.id);
    if (view.kind === "structure") { const s = structureOf(ctx, view.id); if (s && s.planet && planetOf(ctx, s.planet)) return planetOf(ctx, s.planet); }
  }
  if (me && (me.holding || me.surface) && planetOf(ctx, me.holding || me.surface)) return planetOf(ctx, me.holding || me.surface);
  if (me && me.order && planetOf(ctx, me.order.target)) return planetOf(ctx, me.order.target);
  const from = me ? (me.surface ? planetAt(planetOf(ctx, me.surface), state.t).pos : me) : null;
  if (!from) return state.sector.planets[0] ?? null;
  let best = null, bd = Infinity;
  for (const p of state.sector.planets) { const { pos } = planetAt(p, state.t); const d = Math.hypot(pos.x - from.x, pos.y - from.y) - p.radius; if (d < bd) { bd = d; best = p; } }
  return best;
}
// The level drawn: a menu row's level, or cockpit.
export function levelOf(ctx) {
  if (following(ctx)) return "cockpit";
  return ctx.view.kind === "structure" ? "base" : ctx.view.kind;
}
// A menu row's focus at its mid stop, or the reason it is not on the path.
export function levelTarget(ctx, level) {
  const { me } = ctx, path = pathOf(ctx);
  const kind = level === "base" ? "structure" : level, t = path.find((x) => x.kind === kind);
  if (t) return { focus: { kind, id: t.id }, stop: Math.max(MID, t.lo) };
  if (level === "ship") return !me ? { reason: "NO SHIP YET" } : { reason: "IN THE LANE" };
  if (level === "galaxy" || level === "system") return { reason: OUT_OF_REACH };
  return { reason: { planet: "NOT AT A PLANET", surface: "NOT ON A SURFACE", base: "NOT AT A BASE" }[level] ?? "NO SUCH LEVEL" };
}
// The next framing in: the next stop, else the next tier's first stop.
export function nextIn(ctx) {
  const { view: v, me } = ctx;
  if (following(ctx)) return v.stop < CLOSE ? { stop: v.stop + 1 } : { reason: "CLOSEST (Z LEAVES THE COCKPIT)" };
  const path = pathOf(ctx), i = indexOn(path, v);
  if (i < 0) return { reason: "NOT HERE" };
  if (v.stop < CLOSE) return { stop: v.stop + 1 };
  const t = path[i + 1];
  if (t) return { focus: { kind: t.kind, id: t.id }, stop: t.lo };
  return { reason: v.kind === "ship" ? "ALREADY AT YOUR SHIP" : !me ? "NO SHIP YET" : "IN THE LANE" };
}
// The next framing out: the previous stop, else the previous tier's close stop; out of the
// cockpit's wide stop, the level beneath.
export function nextOut(ctx) {
  const { view: v } = ctx;
  if (following(ctx)) return v.stop > WIDE ? { stop: v.stop - 1 } : { cockpit: false };
  const path = pathOf(ctx), i = indexOn(path, v);
  if (i < 0) return { reason: "NOT HERE" };
  if (v.stop > path[i].lo) return { stop: v.stop - 1 };
  const t = path[i - 1];
  return t ? { focus: { kind: t.kind, id: t.id }, stop: CLOSE } : { reason: path[0].kind === "galaxy" ? "ALREADY AT THE GALAXY" : OUT_OF_REACH };
}
// One tier out (Escape, LEAVE): the previous tier on the path at its close stop.
export function tierOut(ctx) {
  const path = pathOf(ctx), i = indexOn(path, ctx.view);
  if (i <= 0) return { reason: path[0]?.kind === "galaxy" ? "ALREADY AT THE GALAXY" : OUT_OF_REACH };
  return { focus: { kind: path[i - 1].kind, id: path[i - 1].id }, stop: CLOSE };
}

// ---- legality ----

// What makes a view illegal for the situation, as reasons; empty when legal.
export function violations(ctx) {
  const { view: v, me, state } = ctx, out = [], path = pathOf(ctx), i = indexOn(path, v);
  if (v.editing && !editStop(v)) out.push("EDITING AWAY FROM A BASE OR THE SHIP'S GRID");
  if (v.editing && v.kind === "structure" && !(me && structureOf(ctx, v.id) && nearStructure(state, me, structureOf(ctx, v.id)))) out.push("EDITING A BASE OUT OF REACH");
  if (i < 0) out.push("NOT HERE");
  const lo = v.cockpit || i < 0 ? WIDE : path[i].lo;
  if (!Number.isInteger(v.stop) || v.stop < lo || v.stop > CLOSE) out.push("STOP OUT OF RANGE");
  if (v.cockpit && (!me || me.warp)) out.push(me ? "COCKPIT IN A LANE" : "COCKPIT WITHOUT A SHIP");
  if (v.cockpit && (v.kind === "galaxy" || building(v))) out.push("COCKPIT OVER THE GALAXY OR A BUILDING LEVEL");
  return out;
}

// ---- steps ----

function withFocus(v, f, stop) {
  const editing = v.editing && f.kind === v.kind && (f.id ?? null) === v.id;
  return { ...v, kind: f.kind, id: f.id ?? null, stop, editing };
}
// The deepest map tier on the path (system, planet, surface): where the cockpit sits.
function deepestMap(path) { return [...path].reverse().find((t) => RANK[t.kind] <= RANK.surface && t.kind !== "galaxy"); }
// The cockpit sits over a map level and never over the galaxy or a building level: entering it from
// those steps to the deepest map tier on the path; in a lane there is no cockpit. It opens at the
// wide stop; leaving it returns to the level beneath at that level's close stop.
function setCockpit(ctx, on) {
  const { me } = ctx, v = ctx.view;
  if (on) {
    if (!me) return { view: v, reason: "NO SHIP YET" };
    if (me.warp) return { view: v, reason: "IN THE LANE" };
    if (v.cockpit) return { view: v };
    const under = v.kind === "galaxy" || building(v) ? deepestMap(pathOf(ctx)) : v;
    return { view: { ...v, kind: under.kind, id: under.id ?? null, cockpit: true, editing: false, stop: WIDE } };
  }
  if (!v.cockpit) return { view: v };
  return { view: { ...v, cockpit: false, stop: CLOSE } };
}
const moveTo = (v, t) => (t.focus ? withFocus(v, t.focus, t.stop) : { ...v, stop: t.stop });
// One view event to the next view, before repair: { view, reason } where reason says why nothing changed.
// Events: zoomIn, zoomOut, leave, pick {level}, focus {focus, stop?}, cockpit {on}, edit {on}, escape.
export function step(ctx, ev) {
  const v = ctx.view;
  if (ev.type === "zoomIn" || ev.type === "zoomOut") {
    const t = ev.type === "zoomIn" ? nextIn(ctx) : nextOut(ctx);
    if (t.reason) return { view: v, reason: t.reason };
    if (t.cockpit === false) return setCockpit(ctx, false);
    return { view: moveTo(v, t) };
  }
  if (ev.type === "leave") {
    if (v.cockpit) return setCockpit(ctx, false);
    const t = tierOut(ctx);
    return t.reason ? { view: v, reason: t.reason } : { view: moveTo(v, t) };
  }
  if (ev.type === "pick") {
    const t = levelTarget(ctx, ev.level);
    if (t.reason) return { view: v, reason: t.reason };
    return { view: moveTo(setCockpit(ctx, false).view, t) };
  }
  if (ev.type === "focus") {
    const path = pathOf(ctx), i = indexOn(path, ev.focus);
    if (i < 0) return { view: v, reason: "NOT HERE" };
    if (ev.focus.kind === v.kind && (ev.focus.id ?? null) === v.id && !v.cockpit) return { view: v };
    const base = BUILDING.has(ev.focus.kind) ? setCockpit(ctx, false).view : v;
    return { view: withFocus(base, ev.focus, Math.max(path[i].lo, ev.stop ?? MID)) };
  }
  if (ev.type === "cockpit") return setCockpit(ctx, !!ev.on);
  if (ev.type === "edit") {
    if (!ev.on) return { view: { ...v, editing: false } };
    if (v.cockpit || !building(v)) return { view: v, reason: "ENTER A BASE OR YOUR SHIP TO EDIT" };
    return { view: { ...v, editing: true, stop: v.kind === "ship" ? CLOSE : Math.max(MID, v.stop) } };
  }
  if (ev.type === "escape") {
    if (v.editing) return { view: { ...v, editing: false } };
    if (v.cockpit) return setCockpit(ctx, false);
    if (RANK[v.kind] > RANK.system) return step(ctx, { type: "leave" });
    return { view: v };
  }
  return { view: v, reason: "NO SUCH EVENT" };
}

// ---- repair ----

// A landing: onto a pad or down to a surface (plan 51); the camera's two phases
// follow it in main.js.
export function landed(prev, sit) {
  if (!prev) return false;
  if (sit.place === "pad") return prev.place !== "pad" || prev.at !== sit.at;
  return sit.place === "surface" && prev.place !== "surface" && prev.place !== "pad";
}
// The tier a landing ends at: the base for a pad, the surface for a descent.
export function landingFocus(sit) { return sit.place === "pad" ? { kind: "structure", id: sit.at } : { kind: "surface", id: sit.at }; }

// ---- the approach: a dock or landing from the moment it is committed (plan 51) ----

// Where a committed dock or landing ends, as { kind: "base" | "body", id }, or null: from a message
// the client sends (dock, land, a haul or return order), or with no message from the ship's own
// order (one given elsewhere). Dock takes the base settleOnPad would: the one with the pad last
// used, else the first with a Computer and a free pad. Haul ends at haulBase's base (its body for a
// surface base), Return on the home planet (plan 22).
export function destinationOf(state, me, msg = null) {
  if (!me || me.warp) return null;
  const m = msg ?? (me.order ? { type: "order", kind: me.order.kind } : null);
  if (!m) return null;
  if (m.type === "order") {
    if (m.kind === "return") { const p = homePlanet(state); return me.sectorIndex === state.galaxy.home && me.surface !== p.id ? { kind: "body", id: p.id } : null; }
    if (m.kind !== "haul") return null;
    const s = me.order?.kind === "haul" ? structureOf({ state }, me.order.target) : haulBase(state, me);
    if (!s) return null;
    return s.plane === "surface" ? (me.surface === s.planet ? null : { kind: "body", id: s.planet }) : { kind: "base", id: s.id };
  }
  if (m.type === "dock") {
    if (me.pad || me.surface) return null;
    const bases = dockBases(state, me).filter((s) => hasComputer(s) && choosePad(state, me, s));
    const s = bases.find((b) => b.lastPad[me.name]) ?? bases[0];
    return s ? { kind: "base", id: s.id } : null;
  }
  if (m.type === "land" && m.on) {
    if (me.surface) return null;
    if (!m.target) return me.holding ? { kind: "body", id: me.holding } : null;
    const s = structureOf({ state }, m.target);
    if (s) return s.plane === "surface" ? { kind: "body", id: s.planet } : { kind: "base", id: s.id };
    return planetOf({ state }, m.target) ? { kind: "body", id: m.target } : null;
  }
  return null;
}
// The view record while the ship approaches dest: the deepest tier on the path that holds both the
// ship and the destination (the base itself when in reach, else the planet whose space it is in,
// else the system), at its mid stop, out of the cockpit and the editor. Legal by construction: every
// tier it names is on the path, and the repair runs over it anyway.
export function approachView(ctx, dest) {
  const path = pathOf(ctx), has = (kind, id) => path.find((t) => t.kind === kind && t.id === id);
  let t = null;
  if (dest.kind === "base") {
    const s = structureOf(ctx, dest.id);
    t = has("structure", dest.id) ?? (s && s.planet ? has("planet", spaceOfBody(ctx, planetOf(ctx, s.planet))?.id ?? null) : null);
  } else t = has("planet", spaceOfBody(ctx, planetOf(ctx, dest.id))?.id ?? null);
  t = t ?? path.find((x) => x.kind === "system") ?? path[0];
  const v = { ...ctx.view, kind: t.kind, id: t.id ?? null, cockpit: false, editing: false, stop: Math.max(MID, t.lo) };
  return repair({ ...ctx, view: v });
}

// How a change of the ship's situation moves the view (plan 43's table, plan 51's landing row), then
// the repair of any illegal view to the nearest legal one. prev is the situation before the change,
// or null. follow: the client is framing an approach to this landing, so the landing row applies
// from any tier (the system and the galaxy too), not only from the planet tier inward.
export function reconcile(ctx, prev, { follow = false } = {}) {
  const sit = situationOf(ctx.state, ctx.me);
  let v = ctx.view;
  if (prev && (prev.place !== sit.place || prev.at !== sit.at)) {
    const near = !v.cockpit && !v.editing && (follow || RANK[v.kind] >= RANK.planet);
    if (sit.place === "warp" && prev.place !== "warp") v = { ...v, kind: "galaxy", id: null, cockpit: false, editing: false, stop: MID };
    else if (prev.place === "warp" && sit.place !== "warp" && v.kind === "galaxy") v = { ...v, kind: "system", id: null, stop: MID };
    else if (landed(prev, sit) && near) v = withFocus(v, landingFocus(sit), MID);
  }
  return repair({ ...ctx, view: v });
}
// The nearest legal view: each rule drops the least it can (the editor, then the cockpit, then the
// tier, which falls back to the deepest tier on the path above it, at its close stop).
export function repair(ctx) {
  let v = ctx.view;
  const { me, state } = ctx;
  for (let n = 0; n < 6; n++) {
    if (!violations({ ...ctx, view: v }).length) return v;
    const path = pathOf(ctx);
    if (v.cockpit && (!me || me.warp)) v = { ...v, cockpit: false, stop: CLOSE };
    if (v.cockpit && (v.kind === "galaxy" || building(v))) { const t = deepestMap(path); v = { ...v, kind: t.kind, id: t.id }; }
    if (indexOn(path, v) < 0) {
      const top = v.cockpit ? RANK.surface : RANK[v.kind] ?? 0;
      const t = [...path].reverse().find((x) => RANK[x.kind] <= top && !(v.cockpit && x.kind === "galaxy")) ?? (path[0].kind === "galaxy" ? path[1] : path[0]);
      v = withFocus(v, t, v.cockpit || t.kind === v.kind ? v.stop : CLOSE);
    }
    const i = indexOn(path, v), lo = v.cockpit || i < 0 ? WIDE : path[i].lo;
    if (!Number.isInteger(v.stop) || v.stop < lo || v.stop > CLOSE) v = { ...v, stop: Math.min(CLOSE, Math.max(lo, Number.isInteger(v.stop) ? v.stop : MID)) };
    if (v.editing && !editStop(v)) v = { ...v, editing: false };
    const s = v.kind === "structure" ? structureOf(ctx, v.id) : null;
    if (v.editing && v.kind === "structure" && !(me && s && nearStructure(state, me, s))) v = { ...v, editing: false };
  }
  return v;
}
