// The view record and its rules (plans 43, 51 and 59): what the client looks at, which views are
// legal for the ship's situation, the one step per view event, and the repair that moves an illegal
// view to the nearest legal one. Pure: every function takes a context { state, me, view, selection }
// and returns a value, so main.js and scripts/view-walk.mjs run the same logic.
//
// The context may carry halfH(kind, id, zoom), the client's own framing of a tier in world cells
// (main.js levelHalfH): a move that lands on another tier without a zoom of its own (a tier that left
// the path, LEAVE, build mode's return point gone) uses it to keep the frame on screen, and without it
// lands where the tier opens.
//
// view: { kind, id, editing, zoom, back }
//   kind: galaxy | system | planet | surface | structure | ship (the focus of the zoom path)
//   editing: build mode (plan 59), only at a base tier (a base in reach) or the ship tier
//   zoom: where the frame sits in the tier, 0 its wide end to 1 its close end (plan 59); the
//     half-height runs geometrically between the two (main.js levelHalfH)
//   back: build mode's return point { kind, id, zoom }, null outside build mode
//
// The path (plan 51) is derived from the ship's situation only: the galaxy, the system, the planet
// whose space the ship is in, its surface when on it, the base the ship is at, the ship. Nothing off
// the path can be viewed (NOT HERE). On a surface the base is on the path only while the vehicle is
// parked on one of its pads (plan 60), so zooming in goes to the vehicle; build mode on a base frames
// the base tier from anywhere inside its area all the same (viewPath).
//
// The detent (plan 59): a zoom that reaches the end of a tier stops there; only a zoom that starts
// at an end and moves outward from it steps to the next tier. The client says which by `cross` on
// the zoom events (a wheel run, a pinch contact, a press); in build mode both ends are hard stops.
import { planetAt, nearStructure, nearbyStructures, sectorIndexOfStructure, spaceRadius, dockBases, choosePad, hasComputer, haulBase, homePlanet, goalsFor, canEdit, SHIP_CELLS, SPACE_CELL_UNITS, CELL_UNITS } from "./sim/index.js";

// The zoom menu's rows, outermost first; each jumps to its tier's mid zoom.
export const LEVELS = [["galaxy", "Galaxy"], ["system", "Solar system"], ["planet", "Planetary orbit"], ["surface", "Planetary surface"], ["base", "Base"], ["ship", "Ship"]];
const RANK = { galaxy: 0, system: 1, planet: 2, surface: 3, structure: 4, ship: 5 };
const BUILDING = new Set(["structure", "ship"]);

// The tiers' framings, wide, mid and close (plan 51's table): factors of the galaxy, system and base
// frames; planet radii; surface cells. The ship tier is SHIP_WIDE_CELLS and SHIP_MID_CELLS round the
// ship (cells of its plane) and its own grid at the close end (shipCloseCells). Plan 59 keeps the ends
// and makes the range continuous; the mid framing is where a tier opens, at its place in the range.
// The surface tier on a surface is one continuous zoom from 112 cells to the vehicle itself
// (SURFACE_CLOSE_CELLS, its 2 cell hull and a margin), and opens at the middle of that range.
export const SURFACE_WIDE_CELLS = 112, SURFACE_CLOSE_CELLS = 1.25;
// On a surface one of the ship's pieces is drawn a third of a surface cell, in flight and in build
// mode alike, so the vehicle keeps its size entering build mode (plan 59's amendment).
export const SURFACE_SHIP_STEP = 1 / 3;
export const STOPS = { galaxy: [2.5, 1, 0.6], system: [1.6, 1, 0.4], planet: [6, 3, 1.5], surface: [SURFACE_WIDE_CELLS, Math.sqrt(SURFACE_WIDE_CELLS * SURFACE_CLOSE_CELLS), SURFACE_CLOSE_CELLS], structure: [2.5, 1, 0.75] };
export const SHIP_WIDE_CELLS = 16, SHIP_MID_CELLS = 4;
// The ship's close framing in its small grid's pieces round its centre: in space its grid and a
// margin; on a surface the vehicle itself, the surface tier's close end (SURFACE_CLOSE_CELLS).
// The close view in space frames the 5 cells the ship grid had before it grew to 13 (2026-11-15), so a starter-sized
// ship looks as it did; a ship larger than that runs past the close view's edge.
const SHIP_VIEW_CELLS = 5;
export function shipCloseSteps(onSurface) { return onSurface ? SURFACE_CLOSE_CELLS / SURFACE_SHIP_STEP : SHIP_VIEW_CELLS / 2 + 2; }
// The same in cells of its plane.
export function shipCloseCells(onSurface) { return (onSurface ? SURFACE_SHIP_STEP : SPACE_CELL_UNITS / CELL_UNITS / 2) * shipCloseSteps(onSurface); }
// One press of a zoom button, key or bumper: a third of a tier, so three cross it.
export const ZOOM_STEP = 1 / 3;
export const EPS = 1e-6;
const q = (z) => Math.round(z * 1e6) / 1e6;
// A zoom clamped into [lo, 1], snapped onto an end within a ten-thousandth of it so thirds land on it.
const snap = (z, lo) => (z >= 1 - 1e-4 ? 1 : z <= lo + 1e-4 ? lo : q(z));
const placeOf = (wide, mid, close) => Math.log(mid / wide) / Math.log(close / wide);
// The old mid framing's place in a tier's range (plan 59, Proposed 1).
export function midZoom(kind, onSurface = false) {
  if (kind === "ship") return q(placeOf(SHIP_WIDE_CELLS, SHIP_MID_CELLS, shipCloseCells(onSurface)));
  const s = STOPS[kind];
  return s ? q(placeOf(...s)) : 0.5;
}
const midOf = (ctx, kind) => midZoom(kind, !!ctx.me?.surface);

// The zoom of a tier framed wide to close whose half-height is nearest h (the range is geometric,
// plan 59), held between the tier's lowest zoom and where it opens.
export function nearestZoom(wide, close, h, lo = 0, open = 1) {
  if (!(wide > 0) || !(close > 0) || !(h > 0) || wide === close) return open;
  return q(Math.min(open, Math.max(lo, Math.log(h / wide) / Math.log(close / wide))));
}
// Where a tier opens: its mid framing, or its lowest zoom when that is closer (the ship tier after a base).
export function openZoom(ctx, t) { return Math.max(t.lo ?? 0, midOf(ctx, t.kind)); }
const frameOf = (ctx, v) => { try { const h = ctx.halfH ? ctx.halfH(v.kind, v.id ?? null, v.zoom) : NaN; return Number.isFinite(h) ? h : NaN; } catch { return NaN; } };
// The zoom a view settles at on tier t when it arrives with no zoom of its own (plan 71, Proposed 1):
// the one whose frame is nearest the frame of `from` (the view on screen, or build mode's return
// point), never closer than where the tier opens, so no such move ends on a tier's close end.
export function settleZoom(ctx, t, from = ctx.view) {
  const open = openZoom(ctx, t);
  if (!ctx.halfH || !from) return open;
  return nearestZoom(frameOf(ctx, { kind: t.kind, id: t.id, zoom: 0 }), frameOf(ctx, { kind: t.kind, id: t.id, zoom: 1 }), frameOf(ctx, from), t.lo ?? 0, open);
}

export const initialView = () => ({ kind: "system", id: null, editing: false, zoom: midZoom("system"), back: null });
export const building = (v) => BUILDING.has(v.kind);
const structureOf = (ctx, id) => ctx.state.structures.find((s) => s.id === id) ?? null;
const planetOf = (ctx, id) => ctx.state.sector.planets.find((p) => p.id === id) ?? ctx.state.sector.moons?.find((p) => p.id === id) ?? null;
// The planet whose space a body is in: a moon's planet (plan 18), else the body.
const spaceOfBody = (ctx, b) => (b && b.parent ? planetOf(ctx, b.parent) : b);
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
  return nearbyStructures(state, me).find((s) => inShown(ctx, s)) ?? null;
}
// The tiers the view may show, outermost first, each with the lowest zoom it opens at: the ship
// tier starts at its mid framing after a base, whose close end is already tighter than the ship's wide one.
export function pathOf(ctx) {
  const out = [{ kind: "galaxy", id: null, lo: 0 }, { kind: "system", id: null, lo: 0 }], { me } = ctx;
  if (!me || me.warp) return out;
  const p = shipPlanet(ctx), b = shipBase(ctx);
  // Sight follows reach (plan 36): until the ship's crew has left the well (the goals' leave step) or the
  // ship has Launch thrusters Mk2 welded, the view stops at the planet's orbit.
  if (p && grounded(ctx)) out.length = 0;
  if (p) out.push({ kind: "planet", id: p.id, lo: 0 });
  // A moon has no tier of its own (plan 18): its surface sits under its planet's orbit.
  if (p && me.surface && spaceOfBody(ctx, planetOf(ctx, me.surface))?.id === p.id) out.push({ kind: "surface", id: me.surface, lo: 0 });
  const based = !!b && baseOnPath(me, b);
  if (based) out.push({ kind: "structure", id: b.id, lo: 0 });
  // On a surface the surface tier zooms all the way to the vehicle, so the ship tier is not on the
  // path there (it is build mode's, viewPath); in space it is the last tier.
  if (!onSurfaceTier(out, me)) out.push({ kind: "ship", id: me.id, lo: based ? midOf(ctx, "ship") : 0 });
  return out;
}
// The base tier is on the path in space whenever the ship is at the base (holding at its planet or on
// its pad); on a surface only while parked there (plan 60).
const onSurfaceTier = (path, me) => !!me.surface && path.some((t) => t.kind === "surface");
export function baseOnPath(me, b) { return !me.surface || me.pad?.structure === b.id; }
// The path the view is checked against: the path, plus, in build mode on a base the ship is inside
// the area of but not parked at, that base's tier before the ship's (plan 60, Proposed 5).
export function viewPath(ctx, v = ctx.view) {
  const path = pathOf(ctx);
  // Build mode on the ship on a surface frames the ship tier, which is off the zoom path there.
  if (v && v.kind === "ship" && v.editing && ctx.me && v.id === ctx.me.id && indexOn(path, v) < 0) return [...path, { kind: "ship", id: ctx.me.id, lo: 0 }];
  if (!v || v.kind !== "structure" || !v.editing || indexOn(path, v) >= 0 || !reachable(ctx, v.id)) return path;
  const out = path.slice(), i = out.findIndex((t) => t.kind === "ship");
  out.splice(i < 0 ? out.length : i, 0, { kind: "structure", id: v.id, lo: 0 });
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
// The lowest zoom of the view's tier (0, or the ship tier's mid after a base).
export function tierLo(ctx) { const path = viewPath(ctx), i = indexOn(path, ctx.view); return i < 0 ? 0 : path[i].lo; }
// The view sits at its tier's close end (in) or wide end (out).
export function atEnd(ctx, dir) { return dir === "in" ? ctx.view.zoom >= 1 - EPS : ctx.view.zoom <= tierLo(ctx) + EPS; }

// ---- which planet, which level ----

// The one planet the label and the telemetry mean: the selection's planet, the focused planet, the
// focused base's planet, the planet held at or stood on, the order's target, else the nearest.
export function selectedPlanet(ctx) {
  const { state, me, view, selection } = ctx;
  if (!state) return null;
  const sel = selection && (selection.kind === "structure" ? structureOf(ctx, selection.id)?.planet : ["planet", "ore", "field"].includes(selection.kind) ? selection.id : null);
  if (sel && planetOf(ctx, sel)) return planetOf(ctx, sel);
  if ((view.kind === "planet" || view.kind === "surface") && planetOf(ctx, view.id)) return planetOf(ctx, view.id);
  if (view.kind === "structure") { const s = structureOf(ctx, view.id); if (s && s.planet && planetOf(ctx, s.planet)) return planetOf(ctx, s.planet); }
  if (me && (me.holding || me.surface) && planetOf(ctx, me.holding || me.surface)) return planetOf(ctx, me.holding || me.surface);
  if (me && me.order && planetOf(ctx, me.order.target)) return planetOf(ctx, me.order.target);
  const from = me ? (me.surface ? planetAt(planetOf(ctx, me.surface), state.t).pos : me) : null;
  if (!from) return state.sector.planets[0] ?? null;
  let best = null, bd = Infinity;
  for (const p of state.sector.planets) { const { pos } = planetAt(p, state.t); const d = Math.hypot(pos.x - from.x, pos.y - from.y) - p.radius; if (d < bd) { bd = d; best = p; } }
  return best;
}
// The level drawn: a menu row's level.
export function levelOf(ctx) { return ctx.view.kind === "structure" ? "base" : ctx.view.kind; }
// A menu row's focus at its mid zoom, or the reason it is not on the path.
export function levelTarget(ctx, level) {
  const { me } = ctx, path = pathOf(ctx);
  const kind = level === "base" ? "structure" : level, t = path.find((x) => x.kind === kind);
  if (t) return { focus: { kind, id: t.id }, zoom: Math.max(midOf(ctx, kind), t.lo) };
  if (level === "base" && me && me.surface && shipBase(ctx)) return { reason: "PARK TO VIEW THE BASE" };
  // On a surface the ship row is the surface tier's close end, on the vehicle.
  const surf = path.find((x) => x.kind === "surface");
  if (level === "ship" && me && me.surface && surf) return { focus: { kind: "surface", id: surf.id }, zoom: 1 };
  if (level === "ship") return { reason: !me ? "NO SHIP YET" : me.warp ? "IN THE LANE" : "NO SHIP VIEW HERE" };
  if (level === "galaxy" || level === "system") return { reason: OUT_OF_REACH };
  return { reason: { planet: "NOT AT A PLANET", surface: "NOT ON A SURFACE", base: "NOT AT A BASE" }[level] ?? "NO SUCH LEVEL" };
}
// The next framing in by `by` of a tier: within the tier up to its close end; from the close end, when
// the zoom may cross (it started there), the next tier's first framing. In build mode the end is a hard stop.
export function nextIn(ctx, by = ZOOM_STEP, cross = true) {
  const { view: v, me } = ctx, path = viewPath(ctx), i = indexOn(path, v);
  if (i < 0) return { reason: "NOT HERE" };
  if (v.zoom < 1 - EPS) return { zoom: snap(v.zoom + by, path[i].lo) };
  if (v.editing) return { reason: "CLOSEST IN BUILD MODE" };
  if (!cross) return { reason: "END OF THE TIER", end: true };
  const t = path[i + 1];
  if (t) return { focus: { kind: t.kind, id: t.id }, zoom: t.lo };
  // The path ends here: at the ship, or on a surface at the vehicle (the surface tier's close end); in a lane it ends at the system.
  return { reason: !me ? "NO SHIP YET" : me.warp ? "IN THE LANE" : v.kind === "ship" || v.kind === "surface" ? "ALREADY AT YOUR SHIP" : "CLOSEST VIEW HERE" };
}
// The next framing out: within the tier down to its wide end; from the wide end, when the zoom may
// cross, the previous tier's close end. In build mode the step out is Escape.
export function nextOut(ctx, by = ZOOM_STEP, cross = true) {
  const { view: v } = ctx, path = viewPath(ctx), i = indexOn(path, v);
  if (i < 0) return { reason: "NOT HERE" };
  if (v.zoom > path[i].lo + EPS) return { zoom: snap(v.zoom - by, path[i].lo) };
  if (v.editing) return { reason: "ESCAPE LEAVES BUILD MODE" };
  if (!cross) return { reason: "END OF THE TIER", end: true };
  const t = path[i - 1];
  return t ? { focus: { kind: t.kind, id: t.id }, zoom: 1 } : { reason: path[0].kind === "galaxy" ? "ALREADY AT THE GALAXY" : OUT_OF_REACH };
}
// One tier out (Escape, LEAVE): the previous tier on the path, framed as near the view on screen as
// that tier allows and never closer than where it opens (plan 71: leaving a base parked at on a
// surface used to land on the surface tier's close end, the vehicle at full zoom).
export function tierOut(ctx) {
  const path = viewPath(ctx), i = indexOn(path, ctx.view);
  if (i <= 0) return { reason: path[0]?.kind === "galaxy" ? "ALREADY AT THE GALAXY" : OUT_OF_REACH };
  return { focus: { kind: path[i - 1].kind, id: path[i - 1].id }, zoom: settleZoom(ctx, path[i - 1]) };
}
// The nearby map (M): the nearest map tier (planet, system or galaxy) up the path from the view, at its mid zoom;
// from a surface, its planet's orbit. Build mode's tier counts from the point it was opened at.
const MAP_TIERS = new Set(["galaxy", "system", "planet"]);
export function mapOut(ctx) {
  const v = ctx.view.editing && ctx.view.back ? ctx.view.back : ctx.view, path = pathOf(ctx), i = indexOn(path, v);
  for (let j = (i < 0 ? path.length : i) - 1; j >= 0; j--) if (MAP_TIERS.has(path[j].kind)) return { focus: { kind: path[j].kind, id: path[j].id }, zoom: Math.max(path[j].lo, midOf(ctx, path[j].kind)) };
  return { reason: path[0]?.kind === "galaxy" ? "ALREADY AT THE GALAXY" : OUT_OF_REACH };
}
// What Edit builds by default (plan 59, Proposed 5): the base in reach when this ship may edit it, else the ship.
export function editTargetOf(ctx) {
  const { me, state } = ctx;
  if (!me || me.warp) return null;
  const b = shipBase(ctx);
  return b && !canEdit(state, me, b.id) ? { kind: "structure", id: b.id } : { kind: "ship", id: me.id };
}

// ---- legality ----

const reachable = (ctx, id) => { const s = structureOf(ctx, id); return !!(ctx.me && s && nearStructure(ctx.state, ctx.me, s)); };
// What makes a view illegal for the situation, as reasons; empty when legal.
export function violations(ctx) {
  const { view: v } = ctx, out = [], path = viewPath(ctx), i = indexOn(path, v);
  if (v.editing && !building(v)) out.push("EDITING AWAY FROM A BASE OR THE SHIP");
  if (v.editing && v.kind === "structure" && !reachable(ctx, v.id)) out.push("EDITING A BASE OUT OF REACH");
  if (v.editing && !v.back) out.push("BUILD MODE WITHOUT A RETURN POINT");
  if (!v.editing && v.back) out.push("A RETURN POINT OUTSIDE BUILD MODE");
  if (i < 0) out.push("NOT HERE");
  const lo = i < 0 ? 0 : path[i].lo;
  if (!Number.isFinite(v.zoom) || v.zoom < lo - EPS || v.zoom > 1 + EPS) out.push("ZOOM OUT OF RANGE");
  return out;
}

// ---- steps ----

// A move to another tier leaves build mode.
function withFocus(v, f, zoom) { return { ...v, kind: f.kind, id: f.id ?? null, zoom, editing: false, back: null }; }
// Leaving build mode: back to the tier, the focus and the zoom it was opened from.
function leaveBuild(v) { return v.back ? { ...v, kind: v.back.kind, id: v.back.id ?? null, zoom: v.back.zoom, editing: false, back: null } : { ...v, editing: false, back: null }; }
const moveTo = (v, t) => (t.focus ? withFocus(v, t.focus, t.zoom) : { ...v, zoom: t.zoom });
// One view event to the next view, before repair: { view, reason } where reason says why nothing changed.
// Events: zoomIn {by?, cross?}, zoomOut {by?, cross?}, leave, pick {level}, focus {focus, zoom?},
// edit {on, target?}, escape. `by` is the share of a tier (ZOOM_STEP by default); `cross` (true by
// default) lets a zoom at a tier's end step to the next tier: the client clears it for the rest of a
// wheel run or a pinch that did not start at that end, and for a held key's repeats.
export function step(ctx, ev) {
  const v = ctx.view;
  if (ev.type === "zoomIn" || ev.type === "zoomOut") {
    const by = ev.by ?? ZOOM_STEP, cross = ev.cross ?? true;
    const t = ev.type === "zoomIn" ? nextIn(ctx, by, cross) : nextOut(ctx, by, cross);
    if (t.reason) return { view: v, reason: t.reason, end: !!t.end };
    return { view: moveTo(v, t) };
  }
  if (ev.type === "leave") {
    if (v.editing) return { view: leaveBuild(v) };
    const t = tierOut(ctx);
    return t.reason ? { view: v, reason: t.reason } : { view: moveTo(v, t) };
  }
  if (ev.type === "pick") {
    const t = levelTarget(ctx, ev.level);
    if (t.reason) return { view: v, reason: t.reason };
    return { view: moveTo(v, t) };
  }
  if (ev.type === "focus") {
    const path = pathOf(ctx), i = indexOn(path, ev.focus);
    if (i < 0) return { view: v, reason: "NOT HERE" };
    if (ev.focus.kind === v.kind && (ev.focus.id ?? null) === v.id) return { view: v };
    return { view: withFocus(v, ev.focus, Math.max(path[i].lo, ev.zoom ?? midOf(ctx, ev.focus.kind))) };
  }
  if (ev.type === "edit") {
    if (!ev.on) return { view: v.editing ? leaveBuild(v) : v };
    const { me } = ctx;
    if (!me) return { view: v, reason: "NO SHIP YET" };
    if (me.warp) return { view: v, reason: "IN THE LANE" };
    const target = ev.target ?? editTargetOf(ctx), path = viewPath(ctx, { ...target, editing: true }), i = indexOn(path, target);
    if (i < 0) return { view: v, reason: "NOT HERE" };
    if (target.kind === "structure") { const why = canEdit(ctx.state, me, target.id); if (why) return { view: v, reason: why }; }
    if (v.editing && v.kind === target.kind && v.id === (target.id ?? null)) return { view: v };
    const back = v.editing ? v.back : { kind: v.kind, id: v.id, zoom: v.zoom };
    return { view: { ...v, kind: target.kind, id: target.id ?? null, editing: true, zoom: Math.max(path[i].lo, midOf(ctx, target.kind)), back } };
  }
  if (ev.type === "escape") {
    if (v.editing) return { view: leaveBuild(v) };
    if (RANK[v.kind] > RANK.system) return step(ctx, { type: "leave" });
    return { view: v };
  }
  return { view: v, reason: "NO SUCH EVENT" };
}

// ---- the situation's moves ----

// A landing: onto a pad or down to a surface (plan 51); the camera's two phases
// follow it in main.js.
export function landed(prev, sit) {
  if (!prev) return false;
  if (sit.place === "pad") return prev.place !== "pad" || prev.at !== sit.at;
  return sit.place === "surface" && prev.place !== "surface" && prev.place !== "pad";
}
// A lift-off: the ship was on a surface and is now in space (plan 72); the pull-out to orbit follows it in main.js.
// ground: where the ship last stood on a surface ({ planet, ... }, kept by main.js from the state before), or null.
export function liftedOff(ground, me) { return !!ground && !!me && !me.surface && !me.pad && !me.warp && me.holding != null; }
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
// else the system), at its mid zoom, out of build mode. Legal by construction: every tier it names is
// on the path, and the repair runs over it anyway.
export function approachView(ctx, dest) {
  const path = pathOf(ctx), has = (kind, id) => path.find((t) => t.kind === kind && t.id === id);
  let t = null;
  if (dest.kind === "base") {
    const s = structureOf(ctx, dest.id);
    t = has("structure", dest.id) ?? (s && s.planet ? has("planet", spaceOfBody(ctx, planetOf(ctx, s.planet))?.id ?? null) : null);
  } else t = has("planet", spaceOfBody(ctx, planetOf(ctx, dest.id))?.id ?? null);
  t = t ?? path.find((x) => x.kind === "system") ?? path[0];
  const v = { ...ctx.view, kind: t.kind, id: t.id ?? null, editing: false, back: null, zoom: Math.max(midOf(ctx, t.kind), t.lo) };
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
    const near = !v.editing && (follow || RANK[v.kind] >= RANK.planet);
    if (sit.place === "warp" && prev.place !== "warp") v = { ...v, kind: "galaxy", id: null, editing: false, back: null, zoom: midZoom("galaxy") };
    else if (prev.place === "warp" && sit.place !== "warp" && v.kind === "galaxy") v = { ...v, kind: "system", id: null, zoom: midZoom("system") };
    else if (landed(prev, sit) && near) { const f = landingFocus(sit); v = withFocus(v, f, midOf(ctx, f.kind)); }
  }
  return repair({ ...ctx, view: v });
}
// The nearest legal view: each rule drops the least it can (build mode, back to its return point;
// then the tier, which falls back to the deepest tier on the path above it, framed as near the view it
// replaces as it can be and never closer than where it opens (settleZoom); then the zoom, clamped
// into the tier). A return point off the path is replaced the same way, from its own frame.
export function repair(ctx) {
  let v = ctx.view;
  for (let n = 0; n < 6; n++) {
    if (!violations({ ...ctx, view: v }).length) return v;
    const path = viewPath({ ...ctx, view: v });
    if (v.editing && (!building(v) || !v.back || (v.kind === "structure" && !reachable(ctx, v.id)))) v = leaveBuild(v);
    if (!v.editing && v.back) v = { ...v, back: null };
    if (indexOn(path, v) < 0) {
      const top = RANK[v.kind] ?? 0;
      const t = [...path].reverse().find((x) => RANK[x.kind] <= top) ?? (path[0].kind === "galaxy" ? path[1] : path[0]);
      v = withFocus(v, t, t.kind === v.kind ? v.zoom : settleZoom(ctx, t, v));
    }
    const i = indexOn(path, v), lo = i < 0 ? 0 : path[i].lo;
    if (!Number.isFinite(v.zoom) || v.zoom < lo - EPS || v.zoom > 1 + EPS) v = { ...v, zoom: q(Math.min(1, Math.max(lo, Number.isFinite(v.zoom) ? v.zoom : midOf(ctx, v.kind)))) };
  }
  return v;
}
