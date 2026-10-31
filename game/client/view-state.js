// The view record and its rules (plan 43): what the client looks at, which views are legal for the
// ship's situation, the one step per view event, and the repair that moves an illegal view to the
// nearest legal one. Pure: every function takes a context { state, me, view, selection } and
// returns a value, so main.js and scripts/view-walk.mjs run the same logic.
//
// view: { kind, id, from, cockpit, editing, zoom }
//   kind: galaxy | system | planet | surface | structure | ship (the focus of the zoom path)
//   from: the view to return to from a structure or the ship level
//   cockpit: the cockpit level, over `kind` as the level leaving it returns to
//   editing: the Edit tool, only at structure and ship
//   zoom: the surface level's framing, 1, 2 or 4
import { planetAt, nearStructure, sectorIndexOfStructure } from "./sim/index.js";

export const SURFACE_ZOOMS = [1, 2, 4];
// The level stack (plan 44), outermost first; the bases are sub-levels of orbit and surface.
export const LEVELS = [["galaxy", "Galaxy"], ["system", "Solar system"], ["planet", "Planetary orbit"], ["orbitBase", "Orbit base"], ["surface", "Planetary surface"], ["surfaceBase", "Surface base"], ["ship", "Ship"]];
const MAP_KINDS = new Set(["galaxy", "system", "planet", "surface"]);
const BUILDING = new Set(["structure", "ship"]);

export const initialView = () => ({ kind: "system", id: null, from: null, cockpit: false, editing: false, zoom: 1 });
export const building = (v) => BUILDING.has(v.kind);
const structureOf = (ctx, id) => ctx.state.structures.find((s) => s.id === id) ?? null;
const planetOf = (ctx, id) => ctx.state.sector.planets.find((p) => p.id === id) ?? null;
export function following(ctx) { return !!ctx.view.cockpit && !!ctx.me; }
// The sector the view shows: your ship's, else home (plan 41).
export function shownSector(ctx) { return ctx.me ? ctx.me.sectorIndex : ctx.state.galaxy.home; }
const inShown = (ctx, s) => !!s && sectorIndexOfStructure(ctx.state, s) === shownSector(ctx);

// ---- the situation, derived from your ship each state message ----

// place: none | space | holding | surface | docked (at the hub) | pad | warp; at: the planet or structure id.
export function situationOf(state, me) {
  if (!me) return { place: "none", at: null, sector: state.galaxy.home };
  const [place, at] = me.warp ? ["warp", me.warp.to] : me.pad ? ["pad", me.pad.structure] : me.landed === "hub" ? ["docked", "hub"] : me.surface ? ["surface", me.surface] : me.holding ? ["holding", me.holding] : ["space", null];
  return { place, at, sector: me.sectorIndex };
}

// ---- which planet, which base, which level ----

// The one planet the label, the telemetry, the zoom menu's rows and leaving the cockpit all mean:
// the selection's planet, the focused planet (not while following the ship, where the focus is
// stale), the focused base's planet, the planet held at or stood on, the order's target, else the nearest.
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
// The base a base level means, on that plane at the selected planet (the hub counts in orbit): the
// focused one, the selected one, else one in reach.
export function levelBase(ctx, plane) {
  const { me, view, selection, state } = ctx, p = selectedPlanet(ctx);
  const hubChosen = (view.kind === "structure" && view.id === "hub") || (selection && selection.kind === "hub");
  const fits = (s) => !!s && inShown(ctx, s) && (plane === "surface" ? s.plane === "surface" && !!p && s.planet === p.id : s.plane === "space" && (s.planet === null ? hubChosen : !!p && s.planet === p.id));
  if (view.kind === "structure" && fits(structureOf(ctx, view.id))) return structureOf(ctx, view.id);
  const sel = selection && (selection.kind === "structure" || selection.kind === "hub") ? structureOf(ctx, selection.id) : null;
  if (fits(sel)) return sel;
  return me ? state.structures.find((s) => fits(s) && nearStructure(state, me, s)) ?? null : null;
}
// The level drawn: a stack level, or cockpit.
export function levelOf(ctx) {
  const { view } = ctx;
  if (following(ctx)) return "cockpit";
  if (view.kind === "structure") return structureOf(ctx, view.id)?.plane === "surface" ? "surfaceBase" : "orbitBase";
  return view.kind;
}
// A level's focus, or the reason it is not available now.
export function levelTarget(ctx, level) {
  const { me, selection } = ctx, p = selectedPlanet(ctx), P = p ? p.name.toUpperCase() : "";
  const selBase = selection && selection.kind === "structure" ? structureOf(ctx, selection.id) : null;
  const surfaceOk = !!p && ((me && me.surface === p.id) || (!!selBase && selBase.plane === "surface" && selBase.planet === p.id));
  if (level === "galaxy" || level === "system") return { focus: { kind: level, id: null } };
  if (level === "planet") return p ? { focus: { kind: "planet", id: p.id } } : { reason: "NO PLANET HERE" };
  if (level === "orbitBase") { const s = levelBase(ctx, "space"); return s ? { focus: { kind: "structure", id: s.id } } : { reason: p ? `SELECT OR REACH A BASE IN ${P}'S ORBIT` : "SELECT OR REACH A BASE" }; }
  if (level === "surface") return surfaceOk ? { focus: { kind: "surface", id: p.id } } : { reason: p ? `LAND ON ${P} OR SELECT A BASE ON IT` : "NO PLANET HERE" };
  if (level === "surfaceBase") { const s = surfaceOk ? levelBase(ctx, "surface") : null; return s ? { focus: { kind: "structure", id: s.id } } : { reason: surfaceOk ? `SELECT OR REACH A BASE ON ${P}` : `LAND ON ${P} OR SELECT A BASE ON IT` }; }
  if (level === "ship") return !me ? { reason: "NO SHIP YET" } : me.warp ? { reason: "IN THE LANE" } : { focus: { kind: "ship", id: me.id } };
  return { reason: "NO SUCH LEVEL" };
}
// The next level in: one step along the stack; where the next step is not available, your ship.
export function nextIn(ctx) {
  const cur = levelOf(ctx), { selection } = ctx;
  if (cur === "cockpit") return { reason: "IN THE COCKPIT (Z LEAVES IT)" };
  if (cur === "ship") return { reason: "ALREADY AT YOUR SHIP" };
  if (cur === "surface" && ctx.view.zoom > 1) return { zoom: ctx.view.zoom / 2 };
  if (cur === "galaxy") return levelTarget(ctx, "system");
  if (cur === "system" && selection && selection.kind === "hub" && inShown(ctx, structureOf(ctx, "hub"))) return { focus: { kind: "structure", id: "hub" } };
  const steps = { system: ["planet"], planet: ["surface", "orbitBase"], orbitBase: ["surface"], surface: ["surfaceBase"] }[cur] || [];
  for (const l of steps) { const t = levelTarget(ctx, l); if (t.focus) return t; }
  const ship = levelTarget(ctx, "ship");
  return ship.focus ? ship : { reason: steps.length ? levelTarget(ctx, steps[0]).reason : ship.reason };
}
// The next level out: a base returns to its parent, the ship to where it was entered from.
export function nextOut(ctx) {
  const cur = levelOf(ctx), { view } = ctx;
  if (cur === "cockpit") return { cockpit: false };
  if (cur === "surface" && view.zoom < SURFACE_ZOOMS[SURFACE_ZOOMS.length - 1]) return { zoom: view.zoom * 2 };
  if (cur === "galaxy") return { reason: "ALREADY AT THE GALAXY" };
  if (cur === "system") return { focus: { kind: "galaxy", id: null } };
  if (cur === "planet") return { focus: { kind: "system", id: null } };
  if (cur === "surface") return { focus: { kind: "planet", id: view.id } };
  if (cur === "orbitBase" || cur === "surfaceBase") { const s = structureOf(ctx, view.id); return { back: true, focus: !s || s.planet === null ? { kind: "system", id: null } : { kind: s.plane === "surface" ? "surface" : "planet", id: s.planet } }; }
  return { back: true, focus: view.from || { kind: "system", id: null } };
}

// ---- legality ----

// What makes a view illegal for the situation, as reasons; empty when legal.
export function violations(ctx) {
  const { view: v, me, state } = ctx, out = [], shown = shownSector(ctx);
  if (v.editing && !building(v)) out.push("EDITING OUTSIDE STRUCTURE AND SHIP");
  if (v.kind === "structure") {
    const s = structureOf(ctx, v.id);
    if (!s) out.push("STRUCTURE GONE");
    else if (sectorIndexOfStructure(state, s) !== shown) out.push("STRUCTURE IN ANOTHER SECTOR");
    else if (v.editing && !(me && nearStructure(state, me, s))) out.push("EDITING A BASE OUT OF REACH");
  }
  if (v.kind === "ship" && (!me || me.warp)) out.push(me ? "SHIP LEVEL IN A LANE" : "SHIP LEVEL WITHOUT A SHIP");
  if ((v.kind === "planet" || v.kind === "surface") && !planetOf(ctx, v.id)) out.push("PLANET NOT IN THE SHOWN SECTOR");
  if (v.cockpit && (!me || me.warp)) out.push(me ? "COCKPIT IN A LANE" : "COCKPIT WITHOUT A SHIP");
  if (v.cockpit && (v.kind === "galaxy" || building(v))) out.push("COCKPIT OVER THE GALAXY OR A BUILDING LEVEL");
  if (!SURFACE_ZOOMS.includes(v.zoom) || (v.kind !== "surface" && v.zoom !== 1)) out.push("SURFACE ZOOM OFF THE SURFACE");
  return out;
}

// ---- steps ----

// Moving the focus: stepping in records where you came from; stepping back restores that level with
// its own from, so LEAVE from the ship level and then from structure view walks out, never back in.
export function withFocus(v, next, back = false) {
  const f = { kind: next.kind, id: next.id ?? null, from: next.from ?? null };
  if (!back && BUILDING.has(f.kind) && f.kind !== v.kind) {
    // Entering a level already on the way back is a step back to it, so the chain never loops.
    let c = v.from;
    while (c && !(c.kind === f.kind && c.id === f.id)) c = c.from;
    f.from = c ? c.from : { kind: v.kind, id: v.id, from: v.from };
  }
  if (back && !BUILDING.has(f.kind)) f.from = null;
  const editing = v.editing && f.kind === v.kind && f.id === v.id;
  return { ...v, kind: f.kind, id: f.id, from: f.from, editing, zoom: f.kind === "surface" && v.kind === "surface" ? v.zoom : 1 };
}
// The level a building level returns to: the first map level along its from chain.
function mapLevelFrom(v) {
  let f = v.from;
  while (f && !MAP_KINDS.has(f.kind)) f = f.from;
  return f && f.kind !== "galaxy" ? { kind: f.kind, id: f.id } : { kind: "system", id: null };
}
// The cockpit sits below the map levels and never over the galaxy or a building level: entering it
// from the galaxy steps to the system; from structure or ship view, to the level they were entered
// from; in a lane there is no cockpit. Leaving it returns a planet level to the planet the label names now.
function setCockpit(ctx, on) {
  const { me } = ctx; let v = ctx.view;
  if (on) {
    if (!me) return { view: v, reason: "NO SHIP YET" };
    if (me.warp) return { view: v, reason: "IN THE LANE" };
    if (v.kind === "galaxy") v = withFocus(v, { kind: "system", id: null });
    if (building(v)) v = withFocus({ ...v, editing: false }, mapLevelFrom(v), true);
    return { view: { ...v, cockpit: true, editing: false } };
  }
  if (!v.cockpit) return { view: v };
  if ((v.kind === "planet" || v.kind === "surface") && me) {
    const p = selectedPlanet(ctx);
    if (p && p.id !== v.id) v = withFocus(v, { kind: v.kind === "surface" && me.surface !== p.id ? "planet" : v.kind, id: p.id });
  }
  return { view: { ...v, cockpit: false } };
}
// One view event to the next view, before repair: { view, reason } where reason says why nothing changed.
// Events: zoomIn, zoomOut, pick {level}, focus {focus}, cockpit {on}, edit {on}, escape.
export function step(ctx, ev) {
  const v = ctx.view;
  if (ev.type === "zoomIn") {
    const t = nextIn(ctx);
    if (t.reason) return { view: v, reason: t.reason };
    if (t.zoom) return { view: { ...v, zoom: t.zoom } };
    return { view: withFocus(v, t.focus) };
  }
  if (ev.type === "zoomOut") {
    const t = nextOut(ctx);
    if (t.reason) return { view: v, reason: t.reason };
    if (t.cockpit === false) return setCockpit(ctx, false);
    if (t.zoom) return { view: { ...v, zoom: t.zoom } };
    return { view: withFocus(v, t.focus, !!t.back) };
  }
  if (ev.type === "pick") {
    const t = levelTarget(ctx, ev.level);
    if (t.reason) return { view: v, reason: t.reason };
    return { view: withFocus(setCockpit(ctx, false).view, t.focus) };
  }
  if (ev.type === "focus") return { view: withFocus(BUILDING.has(ev.focus.kind) ? setCockpit(ctx, false).view : v, ev.focus, !!ev.back) };
  if (ev.type === "cockpit") return setCockpit(ctx, !!ev.on);
  if (ev.type === "edit") {
    if (!ev.on) return { view: { ...v, editing: false } };
    if (!building(v)) return { view: v, reason: "ENTER A BASE OR YOUR SHIP TO EDIT" };
    return { view: { ...v, editing: true } };
  }
  if (ev.type === "escape") {
    if (v.editing) return { view: { ...v, editing: false } };
    if (v.cockpit) return setCockpit(ctx, false);
    if (v.kind !== "system") return step(ctx, { type: "zoomOut" });
    return { view: v };
  }
  return { view: v, reason: "NO SUCH EVENT" };
}

// ---- repair ----

// How a change of the ship's situation moves the view (plan 43's table), then the repair of any
// illegal view to the nearest legal one. prev is the situation before the change, or null.
export function reconcile(ctx, prev) {
  const sit = situationOf(ctx.state, ctx.me);
  let v = ctx.view;
  const isPlanetView = (p) => (v.kind === "surface" && v.id === p) || (v.kind === "structure" && structureOf(ctx, v.id)?.plane === "surface" && structureOf(ctx, v.id)?.planet === p);
  if (prev && (prev.place !== sit.place || prev.at !== sit.at)) {
    if (prev.place === "surface" && (sit.place === "holding" || sit.place === "space") && isPlanetView(prev.at)) v = withFocus({ ...v, editing: false }, { kind: "planet", id: prev.at }, true);
    else if (prev.place === "holding" && sit.place === "surface" && sit.at === prev.at && v.kind === "planet" && v.id === prev.at) v = withFocus(v, { kind: "surface", id: sit.at });
    else if (sit.place === "warp" && prev.place !== "warp") v = v.kind === "galaxy" ? { ...v, cockpit: false, editing: false } : withFocus({ ...v, cockpit: false, editing: false }, { kind: "galaxy", id: null }, true);
    else if (prev.place === "warp" && sit.place !== "warp" && v.kind === "galaxy") v = withFocus(v, { kind: "system", id: null });
    else if ((prev.place === "docked" || prev.place === "pad") && (sit.place === "space" || sit.place === "holding") && (v.kind === "ship" || (v.kind === "structure" && v.id === prev.at))) v = withFocus({ ...v, editing: false }, { kind: "system", id: null }, true);
  }
  return repair({ ...ctx, view: v });
}
// The nearest legal view: each rule drops the least it can (the editor, then the cockpit, then the level).
export function repair(ctx) {
  let v = ctx.view;
  const { me, state } = ctx, shown = shownSector(ctx);
  for (let i = 0; i < 6; i++) {
    const bad = violations({ ...ctx, view: v });
    if (!bad.length) return v;
    if (v.cockpit && (!me || me.warp)) v = { ...v, cockpit: false };
    if (v.kind === "structure") {
      const s = structureOf(ctx, v.id);
      if (!s || sectorIndexOfStructure(state, s) !== shown) v = withFocus({ ...v, editing: false }, mapLevelFrom(v), true);
    }
    if (v.kind === "ship" && (!me || me.warp)) v = withFocus({ ...v, editing: false }, me && me.warp ? { kind: "galaxy", id: null } : mapLevelFrom(v), true);
    if ((v.kind === "planet" || v.kind === "surface") && !planetOf(ctx, v.id)) v = withFocus(v, { kind: "system", id: null });
    if (v.editing && !building(v)) v = { ...v, editing: false };
    if (v.editing && v.kind === "structure" && !(me && nearStructure(state, me, structureOf(ctx, v.id)))) v = { ...v, editing: false };
    if (v.cockpit && v.kind === "galaxy") v = withFocus(v, { kind: "system", id: null });
    if (v.cockpit && building(v)) v = withFocus(v, mapLevelFrom(v), true);
    if (!SURFACE_ZOOMS.includes(v.zoom) || (v.kind !== "surface" && v.zoom !== 1)) v = { ...v, zoom: 1 };
  }
  return v;
}
