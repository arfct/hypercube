// The action bar (plan 44): the same actions at every level, in this order, each available or
// greyed with a reason, and the large button's one action (plan 43's primaryAction). Pure: it reads
// the world state, your ship, the selection and whether build mode is on, and returns what main.js
// draws and what it would send. Nothing here reads the tier or the zoom on screen (plan 59): what
// the bar offers comes from the ship's situation and the selection only. Founding a base is the
// build window's (plan 59), not the bar's.
// The reasons are the sim's validators, the strings the server refuses with, so the bar never offers
// what the server refuses (scripts/actions-path.mjs checks this).
import { itemName } from "./names.js";
import { seenBy, planetById, sampleAt, sampleWorth, homeFace, faceNumeral, tradeBase, canGo, canLand, landingFace, canLaunch, canDock, canUndock, canEnter, canBuildExtractor, canScoop, canHaul, canMode, canPilot, canEdit, haulBase, homePlanet, extractorBase, nearStructure, nearbyStructures, scoopTarget, layoutOf, fieldCentre, FIGURE_RANGE_CELLS, CELL_UNITS, galaxyOf, canUnstuck, isStuck, canUnloadAll } from "./sim/index.js";

export const ACTION_IDS = ["go", "descend", "dock", "unload", "enter", "extractor", "scoop", "haul", "edit", "mode", "pilot"];

const up = (s) => String(s).toUpperCase();
// A selection ({kind, id, field}) as a Go target for the sim's canGo.
function goTarget(sel) { return sel ? { kind: sel.kind, id: sel.id, field: sel.field ?? null, ...(sel.kind === "field" && Number.isInteger(sel.face) ? { face: sel.face } : {}) } : null; }
// The message Go sends for a selection: a warp, home, a base on the ship's surface (driven to), a planet (a base's planet), loose ore, or a
// field: the figure when it is in range on foot, else the drive there.
export function goMessage(state, ship, sel) {
  if (!sel || !ship) return null;
  if (sel.kind === "sector") return { type: "order", kind: "warp", target: String(sel.id) };
  if (sel.kind === "home") return { type: "order", kind: "return" };
  // Go to a base targets the base wherever it is: the order ends docked on a free pad, else at its
  // perimeter (sim goToBase). Where canGo refuses, Go is greyed with its reason.
  if (sel.kind === "structure") { const s = state.structures.find((q) => q.id === sel.id); return s ? { type: "order", kind: "go", target: s.id } : null; }
  if (sel.kind === "planet") return { type: "order", kind: "go", target: sel.id };
  if (sel.kind === "ore") return { type: "order", kind: "scoop", target: sel.id };
  if (sel.kind === "rock") return { type: "clear", x: sel.x, y: sel.y };
  if (sel.kind === "sample") return { type: "sample", x: sel.x, y: sel.y };
  if (sel.kind === "field") {
    const p = state.sector.planets.find((q) => q.id === sel.id) ?? state.sector.moons?.find((q) => q.id === sel.id), f = p && ship.surface === p.id && (sel.face ?? ship.face ?? homeFace(p)) === (ship.face ?? homeFace(p)) ? layoutOf(state, p, ship.face ?? undefined).fields[sel.field] : null;
    // The figure walks only to a field in range that the ship has seen (sendFigure); else the ship drives there.
    if (f && !ship.figure && seenBy(state, ship, p, ship.face ?? homeFace(p), f.x, f.y)) { const c = fieldCentre(f); if (Math.hypot(c.x - ship.x, c.y - ship.y) <= FIGURE_RANGE_CELLS * CELL_UNITS) return { type: "figure", field: sel.field }; }
    // A field on another face of the body (plan 72): the order carries the face, and the ship crosses in flight.
    return { type: "order", kind: "scoop", target: sel.id, field: sel.field, ...(Number.isInteger(sel.face) && p && ship.surface === p.id && sel.face !== (ship.face ?? homeFace(p)) ? { face: sel.face } : {}) };
  }
  return null;
}
function bodyOf(state, id) { return planetById(state, id); }
// Why the figure cannot fetch the selected sample (plan 56), or null: the sim's fetchSample checks in
// its order, so the bar greys what the server would refuse. The message names a cell on the face the
// ship stands on, so a sample on another body or face is not there for it. The walk's own refusals
// (no path within range) come back from the server. seen(x, y): the crew's seen cells as the client
// holds them (the server keeps the revealed sets and sends the crew's as fog bits); without it the
// sim's seenBy answers from the state, which on a client knows only the ship's own surroundings.
export function sampleReason(state, ship, sel, seen = null) {
  const p = ship.surface ? bodyOf(state, ship.surface) : null;
  if (!p || ship.warp) return "NOT ON A SURFACE";
  const face = ship.face ?? homeFace(p);
  if (!sel || sel.id !== p.id || (sel.face ?? face) !== face || !sampleAt(state, p, face, sel.x, sel.y)) return "NO SAMPLE THERE";
  if (Math.hypot(sel.x - Math.floor(ship.x / CELL_UNITS), sel.y - Math.floor(ship.y / CELL_UNITS)) > FIGURE_RANGE_CELLS) return "OUT OF RANGE";
  if (!(seen ? seen(sel.x, sel.y) : seenBy(state, ship, p, face, sel.x, sel.y))) return "NOT SEEN";
  if (ship.figure) return "THE FIGURE IS OUT";
  return null;
}
// What a sample on this body's face is worth in Data.
export function sampleValue(state, sel) {
  const p = sel && bodyOf(state, sel.id);
  return p ? sampleWorth(state, p, sel.face ?? homeFace(p)) : 0;
}
// The range rule a selected sample's action states: the figure walks to it from the ship.
export const SAMPLE_RULE = `FIGURE WITHIN ${FIGURE_RANGE_CELLS} CELLS`;
// What Land acts on (plan 18): the selection when it is a body or a base, else the moon the last Go
// named while the ship holds in its planet's space (a Go to a moon ends at the planet, #178), else the
// planet held at.
export function landTarget(state, ship, sel, intent = null) {
  if (sel && (sel.kind === "planet" || sel.kind === "structure")) return sel.id;
  if (intent && ship.holding && bodyOf(state, intent)?.parent === ship.holding) return intent;
  return ship.holding ?? null;
}
function bodyName(state, id) { return state.sector.planets.find((p) => p.id === id)?.name ?? state.sector.moons?.find((p) => p.id === id)?.name ?? state.structures.find((s) => s.id === id)?.name ?? ""; }
// The label names the face a landing comes down on (#178): the approach decides it, so say so before it is committed.
function landAction(state, ship, sel, intent = null) {
  const target = landTarget(state, ship, sel, intent), reason = canLand(state, ship, target), face = reason ? null : landingFace(state, ship, target);
  const name = target ? `Land on ${bodyName(state, target)}` : "Land";
  return { id: "descend", label: face === null ? name : `${name}, face ${faceNumeral(face)}`, icon: "south", reason, msg: { type: "land", on: true, ...(target ? { target } : {}) } };
}
// The body and face a Land would come down on, for the scene to light (#178), or null: the chosen body when it is a planet or moon.
export function landMark(state, ship, sel, intent = null) {
  if (!ship || ship.surface || ship.warp) return null;
  const target = landTarget(state, ship, sel, intent);
  if (!target || !bodyOf(state, target) || canLand(state, ship, target)) return null;
  const face = landingFace(state, ship, target);
  return face === null ? null : { body: target, face };
}
// Unstuck (#207): sets the ship down at the home landing site. Offered only where the sim would run it.
export function unstuckAction(state, ship) { return { id: "unstuck", label: "Unstuck", icon: "home", reason: canUnstuck(state, ship), msg: { type: "unstuck" } }; }
// The base Enter means: the selected one, else one in reach.
export function enterBase(state, ship, sel) {
  if (sel && sel.kind === "structure") return state.structures.find((s) => s.id === sel.id) ?? null;
  return nearbyStructures(state, ship)[0] ?? null;
}
function enterReason(state, ship, sel) {
  const s = enterBase(state, ship, sel);
  const why = sel && sel.kind === "structure" ? (!s ? "NO SUCH BASE" : nearStructure(state, ship, s) ? null : `${up(s.name)} IS OUT OF REACH`) : canEnter(state, ship);
  // On a surface the base's tier is the parked vehicle's (plan 60): Park first.
  if (!why && s && ship.surface && ship.pad?.structure !== s.id) return `PARK AT ${up(s.name)} TO ENTER`;
  return why;
}
// Edit (plan 59) opens build mode from any tier: on the base in reach when this ship may edit it,
// else on the ship. Greyed only where there is nothing to build on: in a lane.
function editReason(state, ship) { return ship.warp ? "IN THE LANE" : canEdit(state, ship, ship.id); }
// What Edit builds: the base in reach this ship may edit, else the ship.
export function editTarget(state, ship) {
  if (ship.warp) return null;
  // The base the ship is at, as the view's path names it: its pad's, else the first in reach.
  const pad = ship.pad ? state.structures.find((s) => s.id === ship.pad.structure) : null;
  const b = [pad, ...nearbyStructures(state, ship)].find((s) => s && nearStructure(state, ship, s));
  return b && !canEdit(state, ship, b.id) ? { kind: "structure", id: b.id, name: b.name } : { kind: "ship", id: ship.id, name: ship.name };
}

// Unload all (#202): setting down keeps the cargo aboard; docked or parked at a base, this moves
// everything but the fuel reserve into its pool, the sim's unloadall.
function unloadAction(state, ship) {
  const s = ship.pad ? state.structures.find((q) => q.id === ship.pad.structure) : null;
  if (!s) return { id: "unload", label: "Unload all", icon: "move_to_inbox", reason: ship.surface ? "NOT PARKED" : "NOT DOCKED", msg: null };
  return { id: "unload", label: `Unload all to ${s.name}`, icon: "move_to_inbox", reason: canUnloadAll(state, ship, s.id), msg: { type: "unloadall", structure: s.id } };
}
// The bar: [{ id, label, icon, reason, msg, on }] in ACTION_IDS order. view: { selection, editing, pilotOn, seen, landIntent }.
export function barActions(state, ship, view) {
  const sel = view.selection;
  if (!ship) return ACTION_IDS.map((id) => ({ id, label: id, icon: "", reason: "NO SHIP YET", msg: null, on: false }));
  const surface = !!ship.surface, pad = !!ship.pad, scoopAt = scoopTarget(state, ship), base = extractorBase(state, ship);
  return [
    sel && sel.kind === "sample"
      ? { id: "go", label: `${selName(state, sel)}, ${SAMPLE_RULE}`, icon: "near_me", reason: sampleReason(state, ship, sel, view.seen), msg: goMessage(state, ship, sel) }
      : { id: "go", label: sel ? `Go to ${selName(state, sel)}` : "Go", icon: "near_me", reason: canGo(state, ship, goTarget(sel)), msg: goMessage(state, ship, sel) },
    // Launch asks a second tap (plan 72, Decision 5a): armed by the first, it says so for LAUNCH_ARM_MS.
    surface ? { id: "descend", label: view.launchArmed ? "Launch to orbit: tap again" : "Launch", icon: "north", reason: canLaunch(state, ship), msg: { type: "land", on: false }, on: !!view.launchArmed }
      : landAction(state, ship, sel, view.landIntent),
    // On a surface Dock is Park, and leaving the pad is Drive off (plan 60).
    pad ? { id: "dock", label: surface ? "Drive off" : "Undock", icon: surface ? "directions_car" : "flight_takeoff", reason: canUndock(state, ship), msg: { type: "undock" } }
      : { id: "dock", label: surface ? "Park" : "Dock", icon: surface ? "local_parking" : "flight_land", reason: canDock(state, ship), msg: { type: "dock" } },
    unloadAction(state, ship),
    { id: "enter", label: (() => { const s = enterBase(state, ship, sel); return s ? `Enter ${s.name}` : "Enter"; })(), icon: "login", reason: enterReason(state, ship, sel), msg: null },
    { id: "extractor", label: base ? `Build extractor on ${base.name}` : "Build extractor", icon: "precision_manufacturing", reason: canBuildExtractor(state, ship), msg: { type: "extractor" } },
    { id: "scoop", label: "Collect", icon: "front_loader", reason: canScoop(state, ship, scoopAt ? scoopAt.id : null), msg: scoopAt ? { type: "order", kind: "scoop", target: scoopAt.id } : null },
    { id: "haul", label: (() => { const b = haulBase(state, ship); return b ? `Haul to ${b.name}` : "Haul to base"; })(), icon: "local_shipping", reason: canHaul(state, ship), msg: { type: "order", kind: "haul" } },
    { id: "edit", label: view.editing ? "Leave build mode" : ship.warp ? "Edit" : `Edit ${editTarget(state, ship).name}`, icon: "architecture", reason: editReason(state, ship), msg: null, on: !!view.editing },
    { id: "mode", label: ship.mode === "fly" ? "Drive" : "Fly", icon: ship.mode === "fly" ? "directions_car" : "flight", reason: canMode(ship, ship.mode === "fly" ? "drive" : "fly", state), msg: { type: "mode", mode: ship.mode === "fly" ? "drive" : "fly" } },
    { id: "pilot", label: "Pilot", icon: "rocket_launch", reason: view.pilotOn ? null : canPilot(state, ship), msg: view.pilotOn ? null : { type: "pilot", on: true, turn: 0, thrust: 0 }, on: !!view.pilotOn },
  ];
}
export function selName(state, sel) {
  if (!sel) return "";
  if (sel.kind === "sector") return galaxyOf(state.seed, state.galaxy.count).sectors[sel.id]?.name ?? "";
  if (sel.kind === "home") return homePlanet(state)?.name ?? "HOME";
  if (sel.kind === "structure") return state.structures.find((s) => s.id === sel.id)?.name ?? "";
  if (sel.kind === "ship") return state.ships.find((s) => s.id === sel.id)?.name ?? "";
  if (sel.kind === "sample") return `SAMPLE: ${sampleValue(state, sel)} DATA`;
  const n = bodyName(state, sel.id);
  if (sel.kind === "rock") return `ROCK ON ${n}`;
  return sel.kind === "field" ? fieldName(state, sel.id, sel.field, sel.face) : sel.kind === "ore" ? `ORE AT ${n}` : n;
}
// A field by its ore and number, then its body: COPPER FIELD 2 ON TERRA. face: the face it is on (the home face when not given).
export function fieldName(state, bodyId, field, face) {
  const p = state.sector.planets.find((q) => q.id === bodyId) ?? state.sector.moons?.find((q) => q.id === bodyId);
  const f = p && Number.isInteger(field) ? layoutOf(state, p, face ?? undefined).fields[field] : null;
  // The ore by the name the crew has for it (plan 71, workstream E): plain once found, else in the phonemic script.
  return `${f ? `${itemName(f.ore, { met: true })} ` : ""}FIELD ${field + 1} ON ${bodyName(state, bodyId)}`;
}

// The large button (plan 43): the one action most likely wanted now, its label and icon, or a
// reason when it cannot run. Its id is a bar action or one of warp, editShip, trade. Enter runs it.
// It reads the selection and the ship, never the tier (plan 59): a selected sector or a warp in
// flight is the galaxy's act wherever the view is.
export function primaryAction(state, ship, view) {
  if (!ship) return null;
  const sel = view.selection;
  if ((sel && sel.kind === "sector") || ship.warp) {
    const to = sel && sel.kind === "sector" ? sel.id : ship.warp.to;
    const name = up(galaxyOf(state.seed, state.galaxy.count).sectors[to]?.name ?? "");
    if (ship.warp) return { id: "warp", label: `FOLDING TO ${name}`, icon: "rocket", reason: "IN THE LANE" };
    const reason = canGo(state, ship, { kind: "sector", id: to });
    return { id: "warp", label: reason ? reason : `FOLD TO ${name}`, icon: "rocket", reason, msg: { type: "order", kind: "warp", target: String(to) } };
  }
  // In build mode the pair is Delete and Undo; there is no large act.
  if (view.editing) return null;
  // Docked at an NPC base (plan 33), the large act is the trade sheet.
  { const npc = tradeBase(state, ship); if (npc) return { id: "trade", label: `TRADE AT ${up(npc.name)}`, icon: "swap_horiz", reason: null }; }
  // Docked or parked at a base that takes the cargo, with cargo to unload: UNLOAD ALL (#202).
  { const u = unloadAction(state, ship); if (!u.reason) return { ...u, label: "UNLOAD ALL" }; }
  const near = enterBase(state, ship, null);
  // A selected destination in this space (a moon, the planet, a base's pad) is landed on first (plan 18).
  const land = ship.holding ? landAction(state, ship, sel, view.landIntent) : null;
  if (land && !land.reason && land.msg.target !== ship.holding) return { ...land, label: up(land.label) };
  if (ship.holding && !ship.pad && !canDock(state, ship)) return { id: "dock", label: "DOCK", icon: "flight_land", reason: null, msg: { type: "dock" } };
  if (ship.holding) { const here = landAction(state, ship, null, view.landIntent); return { ...here, label: up(here.label) }; }
  if (ship.pad) return { id: "editShip", label: "EDIT SHIP", icon: "build", reason: null };
  // On a surface, inside a base's area: Park when a pad is free (plan 60); the base's tier is the parked vehicle's.
  if (near && ship.surface && !canDock(state, ship)) return { id: "dock", label: "PARK", icon: "local_parking", reason: null, msg: { type: "dock" } };
  if (near && !ship.surface) return { id: "enter", label: `ENTER ${up(near.name)}`, icon: "login", reason: null };
  // On a surface with nothing near there is no large act (plan 72, Decision 5a): Launch is the bar's alone, where it
  // asks a second tap (createLaunch), so neither the large button nor Enter lifts the ship off. A ship that can
  // neither move nor launch, or is adrift in space with nothing to thrust, is offered the way home (#207).
  return isStuck(state, ship) && (!ship.surface || canLaunch(state, ship)) ? { ...unstuckAction(state, ship), label: "UNSTUCK" } : null;
}

// ---- Launch (plan 72, Decision 5a) ----
// How long the bar's Launch stays armed after its first tap, and what the first tap says.
export const LAUNCH_ARM_MS = 3000;
export const LAUNCH_ARMED = "LAUNCH TO ORBIT: TAP AGAIN";
let launchHook = null;
/**
 * The hook on a confirmed launch (the second tap), for the first launch's countdown and animation (plan 72, workstream
 * D). fn({ state, ship, msg, send }) is called in place of sending: msg is the launch message ({ type: "land",
 * on: false }) and send() sends it, once, whenever fn calls it (at the count's zero; never, when the count is
 * cancelled). fn returns true when it has taken the launch over; any other return and the message is sent at once, as
 * with no hook. Returns the hook it replaces (null for none), so a caller can wrap or restore it.
 */
export function onLaunchConfirmed(fn) { const was = launchHook; launchHook = typeof fn === "function" ? fn : null; return was; }
/**
 * The bar's Launch: the first tap arms it and sends nothing, a second within `ms` launches; after `ms`, or for another
 * ship, or off the surface, a tap arms again. now(): milliseconds on any one clock.
 *   armed(ship)                        is a second tap a launch now?
 *   press(state, ship, action, send)   action: the bar's Launch (barActions' "descend" on a surface); send(msg): the
 *                                      page's. Returns { toast } (refused, with the reason), { armed: true, toast }
 *                                      (the first tap) or { confirmed: true, taken } (the second: sent, or taken over
 *                                      by onLaunchConfirmed's hook).
 *   disarm()
 */
export function createLaunch({ now = () => performance.now(), ms = LAUNCH_ARM_MS } = {}) {
  let until = -Infinity, who = null;
  const armed = (ship) => !!ship && !!ship.surface && who === ship.id && now() < until;
  return {
    armed, disarm() { until = -Infinity; who = null; },
    press(state, ship, action, send) {
      if (!ship || !action || action.id !== "descend" || !action.msg || action.msg.on !== false) return { toast: "ONLY FROM A SURFACE" };
      if (action.reason) { until = -Infinity; return { toast: action.reason }; }
      if (!armed(ship)) { who = ship.id; until = now() + ms; return { armed: true, toast: LAUNCH_ARMED }; }
      until = -Infinity; who = null;
      let sent = false;
      const ctx = { state, ship, msg: action.msg, send: () => { if (!sent) { sent = true; send(action.msg); } } };
      const taken = !!launchHook && launchHook(ctx) === true;
      if (!taken) ctx.send();
      return { confirmed: true, taken };
    },
  };
}
