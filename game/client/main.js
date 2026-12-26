// The map client: draws the server's state with the Three.js renderer in render/, sends orders,
// stick input and edits. Static things (orbits, the ship model, the bench station) are built
// once; a frame moves objects, steps the camera and renders. The view is one scene under one
// perspective camera framed at a focus on the zoom path of plan 20 as plan 16 extends it:
// system, planet, surface, with the structure view as a branch, standing SKY_DOLLY system radii
// out with the lens that frames the level, overhead outside build mode (plan 59). Flying uses the
// tier on screen; there is no cockpit view.
import { labelShortcuts } from "./keys.js";
import { createPicker, hasSides, blockRowEl, itemRowEl, actButton } from "./picker.js";
import { createGamepad, BTN } from "./gamepad.js";
import { disablePageZoom } from "./nozoom.js";
import { loadSteering, saveSteering, STEERINGS, directStick } from "./steer.js";
import { discord } from "./discord.js";
import { loadAccount, createGate, putSettings, putHandle, signOut } from "./account.js";
import { createUniverses } from "./universes.js";
import { worldFromPath } from "./sim/worldname.js";
import { createAgentAccess } from "./agent-access.js";
import { createCameraControl, snapElevation, CAMCTL_CSS } from "./camctl.js";
import { attachPointers, hover, TAP_SLOP_PX } from "./pointer.js";
import { initMarkers, markersShown, stoppedByRange, RANGE_LINE } from "./markers.js";
import { walkCells } from "./cells.js";
import { createPlace } from "./place.js";
import { createUndo } from "./undo.js";
import { createBuildSide, leavesBuild } from "./buildside.js";
import { createFeed, feedOf, newLogLines, dataReadout, dataLine, UNREAD_HOW, FEED_MS } from "./feed.js";
import { introDue, introSeen, isRecordLine, wrapTo } from "./lore.js";
import { createIntro } from "./intro.js";
import { goalsFor } from "./sim/goals.js";
import { gridFrame, axisFrame, cellToWorld, worldToCell, rayToCells, gridQuarter } from "./frame.js";
import { B, figureModel, walkFigure, figureScale, FIGURE_HEIGHT_SHIP_BLOCKS } from "./figure.js";
import { createField, reachFrom, standFor, pathTo, track as pathTrack, pointAt, cellOf, shipRest } from "./figpath.js";
import { renderGoMenu, createGoLists } from "./gomenu.js";
import { createBeds, createSeenFields } from "./beds.js";
import { createView, C, compassAzimuth, nearestCompass, COMPASS_ELEVATION, TILT_ELEVATION, BELOW_ELEVATION, LOW_ELEVATION, OVERHEAD_ELEVATION, VIEW_FOV, TURN_MS, MORPH_MS, SKY_DOLLY } from "./render/index.js";
import { blockParts, contentParts } from "./render/blockmodels.js";
import { createScheduler, dealContents, contentsKey, breathe, EPOCH, halfBeat, batchShare, batchStep } from "./pulse.js";
import { facePoseOf, blendPose, faceBlend } from "./render/faceground.js";
import { zoomOf, edgeBetween, bandsAt, groundOpacity, stepMs } from "./render/zoom.js";
import * as THREE from "three";
import { connect } from "./net.js";
import { textRegion, colsFor, rowsFor, getFontScale, setFontScale, FONT_SCALES, fontLabel as sizeLabel, itemMark, markedRuns } from "./ascii.js";
import { createInventory } from "./inventory.js";
import { buildRecipePanel, recipeKey, recipesLine, pauseRowText } from "./recipes.js";
import { buildInspectPanel, inspectKey, inspectable } from "./inspect.js";
import { makeStateOf, heldOf } from "./buildmenu.js";
import { createHowTo, coarse } from "./goals.js";
import { createGuide, openAct } from "./guide.js";
import { bindNames, knowNow, upper, shortOre, veil, itemName } from "./names.js";
import { nextInDirection } from "./padnav.js";
import { hostWindow } from "./ui/host.js";
import { dressAll, BUILD_RULES, TEXT_RULES } from "./ui/dress.js";
import { modal } from "@arfct/system-ascii";
import { menuGrid } from "./ui/menus.js";
import { stackTopLeft } from "./topleft.js";
import { createWindow } from "./windows.js";
import { toggleBuildWindow, wireBar, createGuideWindow, openGuide, closeGuide, toggleGuide } from "./guidewin.js";
// Trade at NPC bases (plan 33): the sheet and the catalog entry, client/trade.js.
import { createTradeSheet, npcEntry, isNpcId } from "./trade.js";
import { tradeBase, canAbandon, canFound, canDisassemble, disassemblyYield } from "./sim/index.js";
import { buildJobs, jobsKey } from "./jobs.js";
import { createClock, createOwnShip, createSmoother, motion } from "./predict.js";
import { barActions, primaryAction, createLaunch, enterBase, editTarget as buildTarget, selName, fieldName, sampleReason, sampleValue, SAMPLE_RULE, ACTION_IDS, unstuckAction, landMark as landMarkOf } from "./actions.js";
import { liftEase, initLaunch, startLaunch, cancelLaunch, launchCount, beginLift, endLift, liftNow, isFirstLaunch, liftMs, createCountView } from "./launch.js";
import * as VS from "./view-state.js";
import { onField } from "./tap.js";
import { orderForHit, isRockSecondTap, appends, orderLegs, legPath } from "./orders.js";
import { compassLines } from "./compass.js";
import { edgeNear as faceEdgeNear, acrossEdge, OFF as OFF_FACE } from "./sim/index.js";
import { wreckRows, wreckLine, createWreckLayer } from "./wreck.js";
import { planetHazardLine, shipHazardLine, damageLine, damagedColor, damageKey, isWork, workCost, openWork, workMessage } from "./hazard.js";
import * as coop from "./coop.js";
import { createConsole } from "./console.js";
// Sound and music (plans 25, 66, 67).
import * as sound from "./sound.js";
import { sectionOf } from "./music.js";
import { hazardReport } from "./sim/index.js";
import { named, spokenName } from "./sim/index.js";
import { cuesOf, productsOf } from "./cues.js";
import { createFeedback } from "./feedback.js";
import { createDroneMarks, appendDroneSection, droneSheetKey, tickDroneSheet } from "./drones.js";
import { accessOf, poseOf, haulBase, canLaunch, canMove, planetAt, spinAt, orePos, flightEta, shipAccel, hashSeed, CELL_UNITS, SPACE_CELL_UNITS, STRUCTURE_LAYERS, SURFACE_BASE_CELLS, SHIP_CELLS, dockedStructure, shipPool, nearbyStructures, inBaseArea, baseRadius, baseCentre, gridCells, cellReach, ITEMS, blockOf, itemOf, machineOf, cargoOf, shipCap, structureCapacity, totalOf, costShortfall, reachOf, lockReason, crewOf, dataOf, sampleAt, samplesFor, gridsOf, tickGrid, FIGURE_RANGE_CELLS, FIGURE_SPEED as FIGURE_UNITS_PER_TICK, SHOT_SPEED as SHOT_UNITS_PER_TICK, SHOT_MAX_DELAY, SURFACE_TICK, TURN_RATE, TURN_BRADS, BRADS, spaceRadius, surfaceLayout, homeFace, surfaceKey, facesOf, decodeBits, ROCK, RANGE, OFF, fieldAt, fieldCentre, nearStructure, structureOrigin, canGo, canLand, seenBy, sensesFace, fieldKnown, scannedOres, scanReason, bedOf, extractorAt, galaxyOf, laneBetween, lanesFrom, neighboursOf, sectorIndexOfPlanet, sectorIndexOfStructure, warpEdge, STAR_COLORS, homePlanet, landingSite, buildReach, spendCost, isBaseCore, isShipCore, tierOfCore, builtTier, tierNeeded, weldTierReason, oreColour, CRAFT_SPEED_LIMIT, gasAt, CONDENSER_SECONDS, shipMass, METRES_PER_CELL, canZoomOut, shipBlockedAt, RECIPES, MACHINES, blockShape, wheelCount } from "./sim/index.js";
import { turnInView, canTip, orientOf, validOrient } from "./sim/orient.js";
import {
  PAD_DROP_MS, PAD_MOVE_MS, arriveFromWarp, atGalaxy, bodyRadius, buildSector, canvas, cell, draw, drawTime, drawn, editPivot,
  extent, faceEase, flights, galaxy, galaxyObjs, galaxyPos, galaxyShipPos, gridOutline, groundTop, inShownSector, isSeen, layoutOf,
  moonsOf, myShip, onShownFace, orderObjs, outsideArea, allowBox, ghostRefused, perfReport, planet, planetRing, pulseLog, pulses, renderer, sceneObjects,
  schedulePulses, sectorIndexShown, marks, unpaidFrames, seenBits, selRing, selSquare, shapeOf, shipFrame, shipWorld, shownFace, shownSurface, simNow, soundOnState,
  star, structure, structureFrame, surface, surfaceFrame, surfaceKeyOf, surfaceObjects, switchSector, track, view, zoneDim, zoneLit,
  zoomBands, zoomEdges, zoomPlanet, setEditPivot, setTrack,
  faceView, crumbsShown,
} from "./render/scene.js";

// The galaxy level (plan 41): a lane unit drawn as LANE_CELLS world cells with the current sector at
// the origin, framed at GALAXY_HALF_UNITS of half-height so the neighbours are in view; the pinch
// zooms it continuously between GALAXY_MIN_UNITS and the whole disc. Its camera stands off so the
// lens is the system level's.
export const LANE_CELLS = 2400, GALAXY_HALF_UNITS = 2.5, GALAXY_MIN_UNITS = 1.5, GALAXY_LENS_RATIO = 0.8;
export const TRAIL_LENGTH = 48;
const BOOST_FULL_PX = 80;
// Zoom runs (plan 59): wheel events closer than WHEEL_RUN_MS are one run; each moves the zoom by
// deltaY / WHEEL_SCALE of a tier (a 100 px notch is a sixth). A zoom within a tier eases over
// ZOOM_EASE_MS so the frame follows the wheel without lag; a step between tiers is the morph.
const ZOOM_EASE_MS = 120;
const STICK_SEND_MS = 50;
export const SN = SHIP_CELLS, LAYERS = STRUCTURE_LAYERS, ROOF_LIFT = 2.4;
// The tiers' framings (plan 51's table, view-state.js STOPS): each tier runs continuously from its
// wide end (zoom 0) to its close end (zoom 1), the half-height geometric between them (plan 59).
const { LEVELS } = VS;
// Flat blocks (pads, solar panels, extractors) sit on the foundation whatever the layer button says.
export const FLAT = (kind) => kind === "flat";
// The welding figure walks at Bolo's 16 units a tick, 3.125 cells a second (sources/bolo-reference.md); the pause there is 20 ticks.
const FIGURE_SPEED = (FIGURE_UNITS_PER_TICK / CELL_UNITS) / SURFACE_TICK, WELD_TIME = 0.4, FIGURE_RANGE = 10, SNAP = 1 / 3, UNDO_DEPTH = 50;
// A delete is a shot from the figure at twice its pace (plan 21); the segment drawn is SHOT_LENGTH cells long.
export const SHOT_SPEED = (SHOT_UNITS_PER_TICK / CELL_UNITS) / SURFACE_TICK, SHOT_LENGTH = 0.5, FLASH_MS = 180;
// The fixed elevations the camera control steps through and snaps to; below only in a building mode (plan 20).
const ELEVATIONS = [BELOW_ELEVATION, -LOW_ELEVATION, LOW_ELEVATION, COMPASS_ELEVATION, TILT_ELEVATION, OVERHEAD_ELEVATION];
const RECENT_GO = 5;
// Abandon ship confirmation (plan 40): the same timeout as in wreck.js.
const ABANDON_MS = 4000;
let abandonAsked = 0, disassembleAsked = 0;

const $ = (id) => document.getElementById(id);
disablePageZoom();
const ui = {
  catalog: $("catalog"), ship: $("ship"), awaylog: $("awaylog"), recent: $("recentchat"), toast: $("toast"),
  scoop: $("btnScoop"), strip: $("strip"),
  pilot: $("btnPilot"), log: $("btnLog"),
  edit: $("btnEdit"), roof: $("btnRoof"), del: $("btnDelete"), undo: $("btnUndo"), redo: $("btnRedo"), picker: $("picker"), pickctl: $("pickctl"), win: $("buildWin"),
  menuActs: $("menuActs"), go: $("btnGo"), more: $("btnMore"), goMenu: $("goMenu"), menu: $("menu"), computerMenu: $("computerMenu"), bar: $("bar"), cam: $("cam"), enter: $("btnEnter"),
  settings: $("btnSettings"), dlgHowTo: $("dlgHowTo"), dlgFontSizeDec: $("dlgFontSizeDec"), dlgFontSizeInc: $("dlgFontSizeInc"), dlgFontSizeValV: $("dlgFontSizeValV"), fullscreen: $("btnFullscreen"), install: $("btnInstall"), dialog: $("settings"), dlgDamping: $("dlgDamping"), dlgPad: $("dlgPad"), dlgClose: $("dlgClose"), dlgSignIn: $("dlgSignIn"), dlgHandle: $("dlgHandle"), dlgHandleV: $("dlgHandleV"), dlgSignOut: $("dlgSignOut"), dlgSoundVol: $("dlgSoundVol"), dlgSoundVolV: $("dlgSoundVolV"), dlgMusicVol: $("dlgMusicVol"), dlgMusicVolV: $("dlgMusicVolV"), dlgAmbience: $("dlgAmbience"), dlgAmbienceV: $("dlgAmbienceV"), dlgDistance: $("dlgDistance"), dlgDistanceV: $("dlgDistanceV"), dlgSilent: $("dlgSilent"), dlgSilentHead: $("dlgSilentHead"),
  gate: $("gate"), away: $("away"), halt: $("halt"), stick: $("dragStick"),
};
document.head.append(Object.assign(document.createElement("style"), { textContent: CAMCTL_CSS }));
// The text regions (plan 24): drawn as vector jgs cells through system-ascii (client/ascii.js), the text
// kept in the DOM, visually hidden, for screen readers. Each line is capped to its region's width
// with an ellipsis; the corners at half the width, five lines each.
const cssPx = (el, prop) => Number.parseFloat(getComputedStyle(el)[prop]) || 0;
const innerWidthOf = (el) => el.clientWidth - cssPx(el, "paddingLeft") - cssPx(el, "paddingRight");
const ascii = {
  catalog: textRegion(ui.catalog, { align: "left", cols: () => colsFor(innerWidthOf(ui.catalog)) }),
  ship: textRegion(ui.ship, { align: "right", cols: () => colsFor(innerWidthOf(ui.ship)) }),
  recent: textRegion($("recentchat"), { align: "left", wrap: false, cols: () => colsFor(cssPx($("recentchat"), "maxWidth") - 24) }),
  awaylog: textRegion(ui.awaylog, { align: "left", wrap: true, fg: "dim", cols: () => colsFor(cssPx(ui.awaylog, "maxWidth") - 24) }),
  toast: textRegion(ui.toast, { align: "right", fg: "flag", wrap: true, cols: () => colsFor(innerWidth / 2 - 24) }),
  tip: textRegion($("tip"), { frame: true, wrap: true, cols: () => colsFor(Math.min(320, innerWidth - 20)) }),
  compass: textRegion($("compass"), { align: "right", cols: () => 9 }),
};
// Collaboration (client/coop.js): the crew panel under the top-left console, and the pings.
// The top-left column (client/topleft.js): telemetry, then crew under it.
// The column is measured when one of its blocks changes size or the window does, not every frame (plan 65):
// the measuring forces a layout.
let crewTopAt = null;
const crewTop = () => (crewTopAt ??= stackTopLeft({ catalog: ui.catalog, ship: ui.ship }));
{ const stale = () => { crewTopAt = null; }, ro = new ResizeObserver(stale); for (const e of [ui.catalog, ui.ship]) if (e) ro.observe(e); addEventListener("resize", stale); }
// No world label is drawn under the top-left column or the top-right readout (render/index.js): each
// panel's drawn text (its canvas; the pre round it is wider), read a few times a second, not each frame.
let labelGuardOn = true;
{ let rects = [], at = -1e9;
  view.labelGuard = () => {
    if (!labelGuardOn) return [];
    const now = performance.now();
    if (now - at > 200) { at = now; rects = [ui.catalog, ui.ship, guideCtl.host, ui.cam].filter((e) => e && !e.hidden && !("faded" in e.dataset)).map((e) => (e.querySelector("canvas") ?? e).getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0); }
    return rects;
  }; }
// Crew and Chat are windows over the bottom left (2026-11-15, client/windows.js); the away log is Chat's Log tab.
export const crew = coop.createCrew(createWindow, { input: $("chatInput"), send: (m) => net.send(m), toast: (t) => toast(t), log: () => awayAll,
  onToggle: (w, on) => { if (on) closeOthers(w); if (w === "chat") ui.log.classList.toggle("on", on && crew.chatTab === "log"); if (on) placePanels(); renderLog(); } }), pings = coop.createPings(view);

// The How to play sheet (plan 52, client/goals.js) and the guide (client/guide.js): the next step for your ship, and
// the dots that point at it on the build window's rows, their tabs, the window button and the Edit button.
const howto = createHowTo($("howto"), { planet: () => strandedOn() });
// The introduction (client/intro.js): the first text of a universe this device has not opened. Dismissed, it is marked
// seen for this universe, and a browser's first session goes on to How to play as before.
const intro = createIntro($("intro"), { planet: () => strandedOn(), coarse,
  onClose: () => { introPending = false; introSeen(worldId, localStorage); if (!localStorage.getItem("exo.howtoSeen")) openHowTo(); } });
// The world's name for the body the crew stands on (or holds at), else the home planet's.
function strandedOn() {
  const me = myShip(), at = me && (me.surface ?? me.holding) ? planet(me.surface ?? me.holding) : null;
  return (at ?? state?.sectors?.[state.galaxy.home]?.planets.find((p) => p.home))?.name ?? "";
}
// The Guide window (plan 71, client/guidewin.js), made once the picker is; null until then.
let guideWin = null;
const guideCtl = createGuide({ state: () => state, me: () => myShip(), editing: () => editing, catalog: ui.catalog, ship: ui.ship, coarse,
  right: () => { const r = ui.cam && !ui.cam.hidden ? ui.cam.getBoundingClientRect() : null; return r && r.width ? r.left - 4 : 0; },
  // The strip (plan 71) took the place of the dot on the Edit button; the dots inside the windows stay.
  onChange: (g) => { $("btnCatalogRow").classList.toggle("guide", !!g); picker.refreshGuide(); },
  // Line one opens the step in the Guide window's Goals tab (client/guidewin.js).
  onStep: (g) => openGuide({ tab: "goals", step: g.step }), onHelp: () => openHowTo(), onAct: (g) => openAct(g, guideActs), onPlace: () => { crewTopAt = null; } });
// The screens the strip's second line opens, one per kind of act (client/guide.js openAct).
const guideActs = {
  // A learn opens the Guide window's Research tab at the block's row; Materials is that window's too (plan 71, Decision 3).
  research: (id) => openGuide({ tab: "research", block: id }),
  // Build mode on the grid the block goes on, the block picked; its tab open when there is a frame still to lay.
  build: (id, lay = true) => {
    const me = myShip(), b = blockOf(id); if (!me || !state) return;
    const onShip = b.grid === "S" || b.grid === "both", why = editing ? null : barState.get("edit")?.reason;
    if (why) { toast(why); sound.cue("refuse"); return; }
    if (!editing) go({ type: "edit", on: true, target: onShip ? { kind: "ship", id: me.id } : undefined });
    chooseBuildSide(onShip ? "ship" : "base");
    if (!blockState(id).locked) { pick.block = id; pick.kind = b.shape === "any" ? (pick.kind === "flat" ? "cube" : pick.kind) : b.shape; setTool("build"); }
    picker.refresh();
    if (lay) { toggleBuildWindow(true); picker.openTab(b.tab); } else toggleBuildWindow(false);
  },
  found: () => { const why = editing ? null : barState.get("edit")?.reason; if (why) { toast(why); sound.cue("refuse"); return; } if (!editing) go({ type: "edit", on: true }); chooseBuildSide("base"); toggleBuildWindow(true); },
  computer: () => { const me = myShip(), b = me && state ? nearbyStructures(state, me)[0] : null; if (b) openComputer(b.id); else toast("NO BASE IN REACH"); },
  goMenu: (to) => { if (to && structure(to)) setSelection({ kind: "structure", id: to, field: null }); setMenu("go"); },
  machines: (item, allow) => { closeOthers("inventory"); if (!inventory.open) inventory.toggle(true); const me = myShip(); inventory.setTab(allow || me && state && nearbyStructures(state, me).length ? "cargo" : "ship"); },
  materials: (item) => openGuide(item ? { tab: "materials", item } : "materials"),
  // The nearest sample the crew has seen on this face: selected, so its mark and its Go show.
  sample: () => {
    const me = myShip(), p = me && me.surface && !me.warp ? planet(me.surface) : null;
    if (!p) { toast("SAMPLES LIE ON THE GROUND: LAND FIRST"); return; }
    const face = me.face ?? homeFace(p), sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS;
    const near = samplesFor(state, p, face).filter((q) => q.up && seenShown(q.x, q.y)).sort((a, b) => Math.hypot(a.x - sx, a.y - sy) - Math.hypot(b.x - sx, b.y - sy))[0];
    if (!near) { toast("NO SAMPLE SEEN ON THIS FACE: DRIVE TO FIND ONE"); return; }
    if (editing) setEditing(false);
    toggleBuildWindow(false); setSelection({ kind: "sample", id: p.id, face, field: null, x: near.x, y: near.y }); sound.cue("select");
    toast(`SAMPLE ${near.x},${near.y}: ${Math.round(Math.hypot(near.x - sx, near.y - sy))} CELLS`);
  },
};
const guide = guideCtl.guide;
/** Why the Goals tab's Build button cannot act now, or null. b: client/guidewin.js buildOf's answer. */
function goalBuildReason(b) {
  const me = myShip(); if (!me || !state) return "NO SHIP YET";
  const why = b.drone || editing ? null : barState.get("edit")?.reason; if (why) return why;
  return (b.drone || (b.block && blockOf(b.block).grid === "B")) && !nearbyStructures(state, me).length ? "NO BASE IN REACH" : null;
}
// Names (plan 71, workstream E): what the crew knows and has heard of, from the newest state and the guide.
bindNames({ state: () => state, me: () => myShip(), guide: () => guide() });
function updateGuide() { crew.redraw(); guideCtl.update(); }
/** What your ship's costs are counted against (client/catalog.js heldOf), recomputed once per state message. */
let heldState = null, heldNow = null;
function held() {
  if (state !== heldState) { heldState = state; const me = myShip(); heldNow = state && me ? heldOf(state, me) : null; }
  return heldNow;
}
// A material's beds, and a Materials row's Scan and Go (client/beds.js). What the crew has seen: the state's fog for
// the face the ship is on, and for the other faces of its body the fields this browser saw there (seenFields).
const seenCell = (x, y) => { const me = myShip(), p = me?.surface ? planet(me.surface) : null; if (!p) return false; const face = me.face ?? homeFace(p), n = layoutOf(p, face).side; return isSeen(seenBits(surfaceKey(p.id, face), n), n, x, y); };
const knows = { cell: seenCell, field: (face, i, fd) => { const me = myShip(), p = me?.surface ? planet(me.surface) : null; if (!p) return false; return face === (me.face ?? homeFace(p)) ? seenCell(fd.x, fd.y) : seenFields.has(surfaceKey(p.id, face), i); } };
const beds = createBeds({
  state: () => state, ship: () => myShip(), knows,
  toast: (text) => toast(text), send: (msg) => net.send(msg), cue: (id) => sound.cue(id),
  show(best) {
    if (editing) setEditing(false);
    toggleBuildWindow(false); closeGuide(); sound.cue("select");
    // A bed on another face is not on the face shown: nothing to select or bring into view.
    if (!best.here) return;
    setSelection(best.sel);
    const f = surfaceFrame(best.p), c = focusCentre();
    pan = { x: f.ox + (best.x + 0.5) * f.k - c.x, y: f.oy + (best.y + 0.5) * f.k - c.y };
    view.rig.set(levelPose(), { ms: TURN_MS });
  },
  harvest(best) { sendOrder({ kind: "clear", x: best.x, y: best.y }, false); toast(`HARVEST ROCK ${best.x},${best.y}: ${Math.round(best.d)} CELLS`); },
  navigate: (hit) => navigateTo(hit),
});
const nearestBed = (name) => beds.nearest(name), scan = (name) => beds.scan(name), showBed = (name) => beds.show(name);
// Plan 70: /w/<title>-<code> names the world <code>; a name from before join codes (home) is itself.
const worldId = discord ? discord.world : worldFromPath((location.pathname.match(/^\/w\/([A-Za-z0-9_-]+)/) || [])[1] || "home");
// Invite links (?join=<code>) and the owner's link replies: client/coop.js.
// Universes (plan 70): Settings' Universe section and the gate's line.
// The universes this device had opened before this load: one of them has been seen (client/lore.js introDue).
const openedBefore = (() => { try { const l = JSON.parse(localStorage.getItem("exo.universes") || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } })();
let introPending = introDue(worldId, localStorage, openedBefore), firstScreenAt = 0;
const universes = createUniverses({ worldId });
const invites = coop.createInvites({ send: (m) => net.send(m), toast: (t) => toast(t), worldId });
// The debug console (issue #195, client/console.js): the back-tick key drops it from the top.
const devConsole = createConsole({ host: $("console"), send: (m) => net.send(m), state: () => state, me: () => myShip() });
let name = localStorage.getItem("exo.name") || "";
// Who this tab plays as: null until the account check returns, then "account" (the server names
// the ship from the handle); `account` is { user, handle, settings }. There are no guests.
let who = null, account = null;
export let state = null, receivedAt = 0, myShipId = null;
export const clock = createClock(), own = createOwnShip(), smoother = createSmoother();
// The selection (plan 44): what the last tap picked, {kind, id, field}, ringed in chartreuse; Go and the bar act on it.
export let selection = null;
let pilotOn = false, keys = { left: false, right: false, thrust: false, brake: false }, boost = null;
let steering = loadSteering();
let awayLines = [], awayAll = [], toastTimer = 0, logTimer = 0, logOpen = false, prevLog = [];
// The compass view (azimuth 45 + 90 k) and the elevation off the level's own: null is the level's
// default (overhead at the planet level, three-quarter elsewhere), else one of ELEVATIONS.
let compass = 0, elev = null;
// A drag on the camera control turns and tilts freely until the release snaps it.
let dragView = null;
// The focus of the zoom path: {kind: galaxy | system | planet | surface | structure | ship, id}; a structure or the ship remembers where it was entered from.
export let focus = { kind: "system", id: null, from: null };
// Where the frame sits in its tier (plan 59): 0 the wide end, 1 the close end; and build mode's return point.
let viewZoom = VS.midZoom("system"), viewBack = null;
// The galaxy level: the sector shown at the system level and below (your ship's, else home), the
// tapped sector (the label and the telemetry's selection), and the warp whose end steps the view
// into the new sector.
export let viewedIndex = -1, galaxySelected = null;
export const setViewedIndex = (v) => { viewedIndex = v; };
export let pan = { x: 0, y: 0 };
export const setPan = (v) => { pan = v; };
export const trails = new Map();

// ---- net ----

const net = connect(worldId, {
  onOpen() { if (who) net.send({ type: "hello", name: "" }); if (pilotOn) setPilot(false); },
  onPong(ms) { clock.onPong(ms); },
  onMessage(msg) {
    if (msg.type === "sync" || msg.type === "tick") {
      const grew = !state || state.log.length !== msg.state.log.length || state.log[state.log.length - 1] !== msg.state.log[msg.state.log.length - 1];
      // Old and new poses are compared at one instant, no earlier than the new state.
      const first = !state, at = state ? Math.max(drawTime(), msg.state.t) : 0, before = drawnPoses(at);
      clock.onState(msg.state.t, performance.now());
      const prevState = state;
      state = msg.state; receivedAt = performance.now();
      // The sector the view shows: your ship's, else the home sector (plan 41); the sim's state holds every visited one.
      // It is set before anything reads the new state: the sound, the demo scene and the poses all look at state.sector.
      const idx = sectorIndexShown();
      state.sector = state.sectors[idx] || state.sectors[state.galaxy.home];
      // Sound never stops a state from landing: a throw here once left state.sector unset and the HUD at SHIP: NONE.
      try { soundOnState(prevState, state, msg.type); } catch (e) { console.error("sound", e); }
      try { feedOnState(prevState, state, msg.type); } catch (e) { console.error("feed", e); }
      try { noteGo(); } catch (e) { console.error("go", e); }
      if (demo) demo(state);
      rebasePoses(before, at);
      if (grew || msg.type === "sync") showLog(state.log, msg.type === "sync");
      if (first) { viewedIndex = idx; buildSector(); view.rig.set(levelPose(), { animate: false });
        firstScreenAt = performance.now();
      }
      if (firstScreenAt) firstScreen();
      const switched = !first && idx !== viewedIndex, from = viewedIndex;
      if (switched) switchSector(idx);
      if (switched && lastSituation && lastSituation.place === "warp") { lastSituation = VS.situationOf(state, myShip()); arriveFromWarp(from); }
      afterState({ animate: !switched });
      crew.update(state, myShipId, (myShip() || { sectorIndex: state.galaxy.home }).sectorIndex);
    } else if (msg.type === "mark") pings.add(msg);
    else if (msg.type === "chat") crew.addChat(msg.line);
    else if (msg.type === "chatlog") crew.setChat(msg.lines);
    else if (msg.type === "console") devConsole.receive(msg);
    // Another player, or an agent, ran a console cheat in this world: the line is in the log too.
    else if (msg.type === "cheat") toast(msg.text);
    else if (invites.onMessage(msg)) { /* an invite reply (client/coop.js) */ }
    else if (msg.type === "you") { invites.afterHello(); myShipId = msg.ship; if (state) rebasePoses(drawnPoses(drawTime()), drawTime()); }
    else if (msg.type === "error") { toast(msg.text); sound.cue("refuse"); if (approach && approach.instant) endApproach(); }
  },
  onClose() { toast("LINK LOST, RECONNECTING"); sound.cue("linklost"); },
  onAway() { ui.away.hidden = false; if (pilotOn) setPilot(false); },
  onStop(why) { linkStopped(why); },
}, discord ? discord.ticket : null);
// The socket's three final ends (net.js, plan 64). Signed out: the gate, as the Sign out row leaves it.
// The account's fifth socket closed this one, or the world is full: a notice over the game with one
// button, which opens one new socket; nothing retries behind it.
const HALTS = { tabs: ["TOO MANY TABS OPEN", "THIS ONE WAS DISCONNECTED", "PLAY HERE"], full: ["WORLD FULL", "TRY AGAIN IN A MOMENT", "RETRY"], discord: ["DISCORD SESSION ENDED", "CLOSE THE ACTIVITY AND OPEN IT AGAIN", "RETRY"] };
function linkStopped(why) {
  if (pilotOn) dropStick();
  if (why === "signedOut") {
    account = null; steering = loadSteering(); if (settingsOpen) setSettings(false);
    who = null; myShipId = null; net.reconnect(); gate.show("email", { error: "SIGNED OUT. SIGN IN AGAIN" });
    return;
  }
  const [head, sub, button] = HALTS[why] ?? HALTS.full;
  $("haltHead").textContent = head; $("haltSub").textContent = sub; $("haltRetry").textContent = button;
  ui.halt.hidden = false; ui.away.hidden = true; $("haltRetry").focus();
}
// Your stick, stamped with the client clock, which is the server time it will be applied at, so
// the prediction replays it there.
const sendNow = net.send;
const deliver = (msg) => { if (state && (msg.type === "pilot" || msg.type === "order")) own.input(msg, simNow()); sendNow(msg); if (state) approachSent(msg); };
// A launch (`land` off) goes through startLaunch (plan 72, client/launch.js): a crew's first is counted down and
// sent at zero unless cancelled, any other is sent at once. Every sender of the message passes here.
net.send = (msg) => { if (msg && msg.type === "land" && msg.on === false) startLaunch(() => deliver(msg)); else deliver(msg); };

// Your ship's pose (docs/netcode.md): while it is under your hand the client's position is the
// ship's, sent every POSE_MS while it changes, and once more when it comes to rest.
const POSE_MS = 100;
let poseSentAt = 0, poseSentKey = "";
export function sendPose(now) {
  if (!state || !own.owned() || now - poseSentAt < POSE_MS) return;
  const pose = poseOf(own.ship()), key = [pose.x, pose.y, pose.vx, pose.vy, pose.heading, pose.face, pose.brad, pose.speed].map((v) => (typeof v === "number" ? Math.round(v * 100) : v)).join();
  if (key === poseSentKey) return;
  poseSentAt = now; poseSentKey = key;
  sendNow({ type: "pose", ...pose });
}

// Idle: with no input for CLIENT_IDLE_MS, or the tab hidden for HIDDEN_MS, the client leaves the
// world (the server would cut it at its own limit anyway) and shows a rejoin; any input rejoins.
const CLIENT_IDLE_MS = 8 * 60 * 1000, HIDDEN_MS = 2 * 60 * 1000;
let lastInput = performance.now(), hiddenSince = null;
function noteInput() { lastInput = performance.now(); if (net.isAway() && !ui.away.hidden && !net.stopped()) rejoin(); }
function rejoin() { ui.away.hidden = true; lastInput = performance.now(); net.rejoin(); }
for (const t of ["pointerdown", "keydown", "wheel", "touchstart"]) addEventListener(t, noteInput, { passive: true, capture: true });
document.addEventListener("visibilitychange", () => { hiddenSince = document.hidden ? performance.now() : null; if (!document.hidden) { noteInput(); sound.handleVisibility(); } else sound.handleVisibility(); });
// Focus counts too: another window in front wraps the music, and its return leads the music in.
window.addEventListener("blur", () => sound.handleVisibility()); window.addEventListener("focus", () => sound.handleVisibility());
// Unlock audio on first gesture (gate page or anywhere). Start music at tier 0/1 with neutral seed.
let audioUnlocked = false;
async function unlockAudioOnGesture() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  await sound.unlockAudio();
  // The music starts here, on the gate if that is what shows, and carries through sign-in into play.
  sound.setPlaying(true);
}
for (const t of ["pointerdown", "keydown", "touchend"]) addEventListener(t, unlockAudioOnGesture, { passive: true, capture: true });
setInterval(() => {
  if (net.isAway()) return;
  const now = performance.now();
  if (now - lastInput > CLIENT_IDLE_MS || (hiddenSince !== null && now - hiddenSince > HIDDEN_MS)) net.leave();
}, 5000);

// Sound state hooks (plans 25, 66): what the music reads, five times a second. sectionOf (music.js) has the table of
// which game state asks for which section; arrivals are events (render/scene.js, soundOnState).
const soundHook = { activity: 0.5, travelSince: null, leg: null, eta0: 0, grinding: false };
setInterval(() => {
  if (net.isAway() || !state) return;
  const me = myShip();
  // The view's tier is the ceiling on the layers: 0 galaxy, 1 system, 2 planet, 3 base and closer.
  const tier = Math.min(3, { galaxy: 0, system: 1, planet: 2, surface: 2, structure: 3, ship: 4 }[viewRecord().kind] ?? 1);
  if (!me) { sound.place(state, null); window.exoSound = { ...window.exoSound, tier, section: sectionOf({ tier, place: "none" }), machines: 0, crew: 0, progress: 0 }; sound.loop("thrust", false); sound.loop("drive", false); sound.loop("grind", false); return; }
  sound.place(state, me);
  const sit = VS.situationOf(state, me), now = performance.now(), idle = (now - lastInput) / 1000, order = me.order ?? null, exe = order?.exe ?? "";
  // Machines running at the base the ship is docked at or near: a welded machine block with a batch and Power.
  const base = VS.shipBase({ state, me });
  // Only machines that are processing count: a batch with time left and Power. A finished batch waiting for room is silent.
  const machines = base ? base.pieces.filter((q) => q.welded && machineOf(q.block) && q.batch && q.batch.left > 1e-9 && !q.dark).length : 0;
  // Crew: other ships in this sector.
  const crew = state.ships.filter((s) => s.id !== me.id && s.sectorIndex === me.sectorIndex).length;
  // Moving: an order under way, or thrust on the ship (the stick, or the order's own burn).
  const under = !!order && !["SELECTING", "STOPPING", "NO WAY"].includes(exe), speed = Math.max(Math.abs(me.speed ?? 0), Math.hypot(me.vx ?? 0, me.vy ?? 0)), moving = under || (me.thrust ?? 0) > 0;
  soundHook.travelSince = sit.place === "space" && moving ? soundHook.travelSince ?? now : null;
  // Activity, smoothed over 20 s: build mode, the figure out, a mining or driving order, or input in the last 20 s.
  const busy = editing || !!me.figure || ["SCOOPING", "HARVESTING", "COLLECTING", "DRIVING", "CROSSING"].includes(exe) || idle < 20;
  soundHook.activity += ((busy ? 1 : 0) - soundHook.activity) * (1 - Math.exp(-0.2 / 20));
  // Progress along the order's leg: the share of the longest time to go seen since the order was given.
  let progress = 0;
  if (under) { const eta = orderEta(me, order), key = `${order.issuedAt}|${order.kind}|${order.target}`; if (soundHook.leg !== key) { soundHook.leg = key; soundHook.eta0 = 0; } if (eta != null && Number.isFinite(eta)) { soundHook.eta0 = Math.max(soundHook.eta0, eta); progress = soundHook.eta0 > 1 ? Math.max(0, Math.min(1, 1 - eta / soundHook.eta0)) : 0; } }
  else { soundHook.leg = null; progress = Math.min(1, speed / CRAFT_SPEED_LIMIT) * 0.5; }
  // Danger (plan 40): on a hazardous surface with a piece exposed, 0.6 and up with the worst piece's damage; cold with Power left is under the line.
  const hz = hazardReport(state, me), danger = !hz || hz.shielded ? 0 : hz.hazard.kind === "cold" && hz.stored > 1e-9 ? 0.3 : 0.6 + 0.4 * hz.level;
  const section = sectionOf({ tier, place: sit.place, travelFor: soundHook.travelSince == null ? 0 : (now - soundHook.travelSince) / 1000, activity: soundHook.activity, machines, atBase: !!base, danger, idle });
  window.exoSound = { ...window.exoSound, tier, section, activity: soundHook.activity, machines, crew, progress, danger };
  // The held cues (plan 67): thrust while a thruster burns off the ground, drive while the vehicle rolls on a surface,
  // grind in its place while it drives with no Wheels (issue 187).
  const scraping = sit.place === "surface" && me.mode !== "fly" && wheelCount(me) === 0;
  sound.loop("thrust", sit.place !== "surface" && sit.place !== "pad" && sit.place !== "warp" && (me.thrust ?? 0) > 0);
  sound.loop("drive", sit.place === "surface" && speed > 1e-3 && !scraping);
  sound.loop("grind", scraping && speed > 1e-3);
  // NO WHEELS once a drive, the first time the vehicle moves without them.
  if (scraping && speed > 1e-3) { if (!soundHook.grinding) { soundHook.grinding = true; toast("NO WHEELS: DRIVING SLOW"); } }
  else if (!scraping) soundHook.grinding = false;
}, 200);
ui.away.addEventListener("click", rejoin);
$("haltRetry").addEventListener("click", () => { ui.halt.hidden = true; ascii.ship.set(["SHIP: DOCKING..."]); net.retry(); });

// New log lines and the feed of your own acts (client/feed.js, plan 71) show for six seconds at the bottom left and
// go; the history stays behind the Log button (plan 15; nothing stays on screen uninvited).
const feed = createFeed();
// The riddles owed to log lines of this state message, by line; and what the feed has written of the lore this session.
const pendingLore = new Map(), loreSeen = [];
function showLog(lines, loaded) {
  awayLines = lines.slice(-18); awayAll = lines.slice(-100);
  const fresh = loaded ? lines.slice(-4) : newLogLines(prevLog, lines);
  prevLog = lines.slice();
  // The player's own sample is worded by the feed (SAMPLE: +N DATA UNREAD, READ AT A BASE), not twice.
  // So is the crew's research ending (LEARNED FURNACE): the log's own line (<CREW> LEARNED FURNACE) stays in the history.
  const mine = myShip()?.name, crewName = state && myShipId ? crewOf(state, myShipId)?.name : null, learned = crewName ? `${crewName} learned `.toUpperCase() : null;
  const own = (l) => !loaded && ((!!mine && String(l).startsWith(`${mine} took a sample on `)) || (!!learned && String(l).toUpperCase().startsWith(learned)));
  // A riddle under your own crew's first (plan 71, Proposed 11); a Record's text is the log's own line (plan 11, step 5).
  const riddle = (l) => (loaded ? null : pendingLore.get(l) ?? null);
  for (const l of fresh) { if (riddle(l)) loreSeen.push({ kind: "first", under: l, text: riddle(l) }); else if (!loaded && isRecordLine(l)) loreSeen.push({ kind: "record", text: l }); }
  feed.log(fresh, performance.now(), own, riddle);
  pendingLore.clear();
  // On load the consoles and the log flicker together; after that each new log line flickers in.
  renderLog(loaded ? "all" : "new");
  if (loaded) { ascii.catalog.flicker(); ascii.ship.flicker(); }
}
// What the player did between two states, as feed lines. The welds are this tab's figure's (pendingWelds: the ids it
// sent), so another player's weld on a shared base is theirs to read.
function feedOnState(prev, next, type) {
  const events = feedOf(prev, next, myShipId, { type, welds: pendingWelds });
  for (const e of events) { if (e.lore && e.logged) pendingLore.set(e.text, e.lore); else if (e.lore) loreSeen.push({ kind: e.kind, under: e.text, text: e.lore }); }
  if (!events.some((e) => !e.logged)) return;
  feed.push(events, performance.now()); renderLog("new");
}
function renderLog(flicker = null) {
  const now = performance.now(), all = feed.lines(now);
  // A riddle or a Record's text is there to be read: while one shows, a narrow screen's log takes the screen's width,
  // and those lines wrap where the others are cut (plan 71, workstream G).
  const reads = (l) => !!l && (l.lore || isRecordLine(l.text));
  ui.awaylog.classList.toggle("reading", !logOpen && all.some(reads));
  const keep = logRoom(logOpen ? awayLines : all.map((l) => l.text));
  const live = logOpen ? all : all.slice(all.length - keep), shown = logOpen ? awayLines.slice(awayLines.length - keep) : live.map((l) => l.text);
  // The newest chat lines sit over the log's new lines at the bottom left for 20 s (coop.js recentRows), not while
  // Chat is open; the Log tab redraws with each new line.
  // (Their own region, #recentchat, under the log's: the log's flicker never holds them back.)
  ascii.recent.set(crew.recent(colsFor(cssPx(ui.recent, "maxWidth") - 24)), { flicker: false });
  placeRecent();
  if (crew.chatOpen) crew.redraw();
  // With the Log open its history is dim and the lines still new are bright; closed, only the new lines and the feed show.
  const from = logOpen ? shown.length - live.filter((l) => l.log).length : 0;
  const cols = Math.max(1, colsFor(cssPx(ui.awaylog, "maxWidth") - 24)), lines = [], fresh = [];
  shown.forEach((l, i) => {
    const lore = !logOpen && live[i]?.lore, role = i >= from && !lore ? "accent" : "dim", text = logText(String(l));
    for (const part of lore || isRecordLine(String(l)) ? wrapTo(text, cols) : [text]) { if (!logOpen && live[i]?.fresh) fresh.push(lines.length); lines.push([[part, role]]); }
  });
  ascii.awaylog.set(lines, { flicker: flicker === "all" ? true : flicker === "new" && fresh.length ? fresh : false });
  // The next line to go redraws the region.
  clearTimeout(logTimer); const next = feed.nextExpiry(now); if (next != null) logTimer = setTimeout(() => renderLog(), Math.max(50, next - now + 20));
}
// How many of the newest lines fit between the guide strip's foot and the log's own (plan 71): on a short screen the
// lines stop under the strip instead of running through it. Never fewer than one.
function logRoom(lines) {
  const strip = guideCtl.host.hidden ? null : guideCtl.host.getBoundingClientRect();
  if (!strip || !strip.height) return lines.length;
  const cols = Math.max(1, colsFor(cssPx(ui.awaylog, "maxWidth") - 24)), rows = rowsFor(innerHeight - (parseFloat(ui.awaylog.style.bottom) || logBottom) - strip.bottom - 20);
  let n = 0, used = 0;
  while (n < lines.length) { const r = Math.max(1, Math.ceil(String(lines[lines.length - 1 - n]).length / cols)); if (n > 0 && used + r > rows) break; used += r; n++; }
  return n;
}
// The recent chat sits on the bar's top at the bottom left; the log's new lines sit on it.
let logBottom = 104;
// It hides while a window or menu opens over the bottom left (the inventory, the build window, Crew, a menu).
function placeRecent() { let over = false; try { over = !!(inventory.open || picker.windowOpen || crew.open || menuOpen || guideWin?.isOpen); } catch { /* before they exist */ } ui.recent.hidden = over; ui.recent.style.bottom = `${logBottom}px`; const h = ui.recent.querySelector(".ui-box")?.offsetHeight ? ui.recent.offsetHeight : 0; ui.awaylog.style.bottom = `${logBottom + h}px`; }
function toast(text) { if (text) sound.cue("toast"); ascii.toast.set(text ? upper(veil(String(text))).split("\n") : [], { flicker: !!text }); clearTimeout(toastTimer); toastTimer = setTimeout(() => ascii.toast.set([]), 3000); }
const tradeSheet = createTradeSheet({ send: (m) => net.send(m), toast });

// ---- identity ----

// Signed in with a handle, the tab plays the account; else the gate asks. A sign-in, sign-out or
// handle change opens a fresh socket, which carries the session. The name a tab stored before
// accounts only prefills the handle.
// An agent's OAuth sign-in (server/oauth.ts) sends a signed-out player here with ?next=/oauth/authorize...;
// once signed in with a handle, the tab goes back to the consent page instead of into the game.
function oauthReturn() {
  const next = new URLSearchParams(location.search).get("next");
  if (!next || !next.startsWith("/oauth/authorize?")) return false;
  location.replace(next);
  return true;
}
const gate = createGate((acct) => { if (!oauthReturn()) playAs("account", acct, true); });
function playAs(kind, acct, fresh) {
  const before = who;
  who = kind; account = kind === "account" ? acct : null; myShipId = null;
  if (account) applySettings(account.settings);
  ascii.ship.set(["SHIP: DOCKING..."]);
  if (fresh || (before && before !== kind)) net.reconnect();
  else net.send({ type: "hello", name: "" });
  if (settingsOpen) refreshSettings();
}
// On sign-in the server's settings win: steering is applied here, damping by the server at hello.
function applySettings(settings) {
  if (settings && STEERINGS.includes(settings.steering)) { steering = settings.steering; if (pilotOn) sendStick(); }
}
loadAccount().then((acct) => {
  if (who && !(acct && acct.handle)) return;
  if (acct && acct.handle) { if (!oauthReturn()) playAs("account", acct, false); }
  else if (acct) { account = acct; gate.show("handle", { value: name }); }
  else gate.show("email");
});

// ---- the focus and the camera ----

// Where a ship is drawn now, in its plane's units, with its heading and thrust: your own ship from
// the prediction, the others carried along their velocity from the last state; both eased from
// where they were drawn when a new state arrives (predict.js).
const OTHERS_EXTRAPOLATE_S = 0.5;
export function modelPose(ship, t) {
  if (ship.id === myShipId) { const p = own.pose(t); if (p) return p; }
  return { ...motion(state, ship, t - state.t, OTHERS_EXTRAPOLATE_S), heading: ship.heading, thrust: ship.thrust };
}
const poseFrame = (ship) => `${ship.sectorIndex}|${ship.surface ?? ""}|${ship.warp ? "warp" : ""}`;
// Poses are taken at the frame's clock (drawTime), so everything in a frame is drawn at one instant.
export function predicted(ship, t = drawTime()) { return smoother.apply(ship.id, poseFrame(ship), modelPose(ship, t), performance.now()); }
function drawnPoses(t) { return state ? new Map(state.ships.map((s) => [s.id, predicted(s, t)])) : new Map(); }
// corrections: while the track is on, how far each server state moves your ship's model from where it was drawn, in sim units.
let corrections = null;
function rebasePoses(before, t) {
  const now = performance.now(), me = myShip();
  if (me) own.rebase(state, me, t); else own.clear();
  if (corrections && me && before.get(me.id) && before.get(me.id).frame === poseFrame(me)) { const b = before.get(me.id), m = modelPose(me, t); corrections.push(Math.hypot(b.x - m.x, b.y - m.y)); }
  for (const ship of state.ships) smoother.rebase(ship.id, poseFrame(ship), before.get(ship.id), modelPose(ship, t), now);
}
function focusCentre() {
  if (focus.kind === "structure") { const s = structure(focus.id); if (!s) return { x: 0, y: 0 }; const f = structureFrame(s); return { x: f.ox + (f.n / 2) * f.step, y: f.oy + (f.n / 2) * f.step }; }
  // The ship tier centres on the vehicle: its grid's centre in space, the vehicle's point on a surface.
  if (focus.kind === "ship") { const me = myShip(); if (!me) return { x: 0, y: 0 }; const f = shipFrame(me); return { x: f.cx, y: f.cy }; }
  if (focus.kind === "surface") {
    const me = myShip(), p = planet(focus.id);
    if (me && me.surface === p.id) { const w = shipWorld(me); return { x: w.x, y: w.y }; }
    const { pos } = planetAt(p, simNow()); return { x: cell(pos.x), y: cell(pos.y) };
  }
  // The close ends of the system and the planet lean toward your ship, where zooming in goes next
  // (plan 51): from the mid framing in, the centre moves with the zoom from the body to the ship.
  const me = myShip();
  if (focus.kind === "planet") {
    const { pos } = planetAt(planet(focus.id), simNow()), c = { x: cell(pos.x), y: cell(pos.y) };
    return me ? leanTo(c, shipWorld(me), "planet") : c;
  }
  if (focus.kind === "system" && me && !me.warp) {
    const p = VS.shipPlanet(viewCtx());
    const to = p ? (() => { const { pos } = planetAt(p, simNow()); return { x: cell(pos.x), y: cell(pos.y) }; })() : shipWorld(me);
    return leanTo({ x: 0, y: 0 }, to, "system");
  }
  // The galaxy level centres on the current sector, at the origin.
  return { x: 0, y: 0 };
}
// A centre that leans from c toward `to` as the zoom runs from the tier's mid framing to its close end.
function leanTo(c, to, kind) {
  const mid = VS.midZoom(kind), s = Math.min(1, Math.max(0, (viewZoom - mid) / (1 - mid))), e = s * s * (3 - 2 * s);
  return { x: c.x + (to.x - c.x) * e, y: c.y + (to.y - c.y) * e };
}
// The system level frames the extent: 0.8 E of half-height on wide screens, 1.2 E of half-width on narrow ones.
export function systemHalfH() { const E = extent(), aspect = view.width / view.height; return Math.max(E * 0.8, (E * 1.2) / aspect); }
function focusHalfH() { return levelHalfH(focus.kind, focus.id); }
// A tier's frame half-height at a zoom (plan 59): geometric between the wide end (0) and the close
// end (1) of plan 51's table, wide * (close / wide) ** zoom, so a notch looks the same size anywhere.
export function levelHalfH(kind, id, z = viewZoom) {
  const wide = tierEndHalfH(kind, id, 0), close = tierEndHalfH(kind, id, 2);
  return wide * (close / wide) ** Math.min(1, Math.max(0, z));
}
// A tier's framing at one of plan 51's stops (0 wide, 1 mid, 2 close).
export function tierEndHalfH(kind, id, s) {
  const aspect = view.width / view.height, narrow = Math.max(1, 1.47 / aspect), S = VS.STOPS;
  // A surface base frames its area's circle, not its whole grid (plan 60): the radius and a margin.
  if (kind === "structure") { const b = structure(id); return (b ? structureFrame(b).step : 0.05) * (b && b.plane === "surface" ? baseRadius(b) + 1.5 : 7.5) * S.structure[s] * narrow; }
  if (kind === "ship") { const me = myShip(); return (me ? shipStopHalfH(me, s) : 0.1) * narrow; }
  if (kind === "planet") return (cell(planet(id).radius) * S.planet[s] + 0.15) * narrow;
  if (kind === "surface") { const f = surfaceFrame(planet(id)); return f.k * S.surface[s] * narrow; }
  if (kind === "galaxy") return galaxyHalfUnits(s) * LANE_CELLS * narrow;
  return systemHalfH() * S.system[s];
}
// The ship tier: cells round the ship, scaled to its surface; the close end frames its small grid
// one step tighter than a structure: half the cell, SN cells and a margin in space, the vehicle itself on a surface.
function shipStopHalfH(me, s) { return s === 2 ? shipFrame(me).step * VS.shipCloseSteps(!!me.surface) : [VS.SHIP_WIDE_CELLS, VS.SHIP_MID_CELLS][s] * (shipWorld(me).k || 1); }
// The galaxy frame's half-height in lane units: GALAXY_HALF_UNITS, or more where the current sector's
// longest lane needs it so every neighbour is in view, times the stop's factor, clamped between the minimum and the whole disc.
function galaxyHalfUnits(s = 1) {
  const g = galaxy(), longest = Math.max(0, ...lanesFrom(g, viewedIndex).map((l) => l[2]));
  return Math.min(g.radius + 0.5, Math.max(GALAXY_MIN_UNITS, Math.max(GALAXY_HALF_UNITS, longest * 1.1) * VS.STOPS.galaxy[s]));
}
// The sky is full at the system and planet levels and gone on a surface, fading with the zoom
// between the planet and surface framings, the same out as in.
export function skyOpacity() {
  // The body whose ground is drawn, whatever tier the view names (plan 65).
  const sid = shownSurface() ?? (faceEase.b > 0 ? faceEase.id : null);
  if (!sid || !planet(sid)) return 1;
  const surfH = levelHalfH("surface", sid, 1), planetH = levelHalfH("planet", sid, VS.midZoom("planet")), t = Math.min(1, Math.max(0, (view.rig.shown.halfH - surfH) / (planetH - surfH)));
  return t * t * (3 - 2 * t);
}
// A level's pose (plan 39's rule for the world camera): SKY_DOLLY system radii out on the view
// axis, the lens following the level's half-height, so the system level sees about 18 degrees
// and every closer level a fraction of one.
export function levelPose() {
  const c = focusCentre(), halfH = focusHalfH();
  let x = c.x + pan.x, y = c.y + pan.y;
  // At the galaxy level the pan stays within the disc, and the camera stands off so the lens is the system level's.
  if (focus.kind === "galaxy") { const g = galaxy(), o = galaxyPos(0), gx = o.x - g.sectors[0].x * LANE_CELLS, gy = o.y - g.sectors[0].y * LANE_CELLS, R = g.radius * LANE_CELLS, d = Math.hypot(x - gx, y - gy); if (d > R) { x = gx + ((x - gx) * R) / d; y = gy + ((y - gy) * R) / d; pan.x = x - c.x; pan.y = y - c.y; } }
  if (followView()) return { centre: { x, y, z: 0 }, az: dragView ? dragView.az : compassAzimuth(compass), el: dragView ? dragView.el : levelElevationShown(), halfH, fov: VIEW_FOV };
  return { centre: { x, y, z: 0 }, az: dragView ? dragView.az : compassAzimuth(compass), el: dragView ? dragView.el : levelElevationShown(), halfH, dist: focus.kind === "galaxy" ? (SKY_DOLLY * halfH) / GALAXY_LENS_RATIO : SKY_DOLLY * extent(), span: focus.kind === "galaxy" ? undefined : 2 * extent() };
}
// The view record (plans 43, 51 and 59, client/view-state.js): the focus, build mode, the zoom
// within the tier and build mode's return point. go(event) is the one way to change it: the event's step, then the repair to the
// nearest legal view, then applyView, which writes the variables and moves the camera once.
export function viewRecord() { return { kind: focus.kind, id: focus.id ?? null, editing, zoom: viewZoom, back: viewBack }; }
// halfH is the client's framing of any tier, for the moves that keep the frame on screen (view-state.js settleZoom).
function viewCtx() { return { state, me: myShip(), view: viewRecord(), selection, halfH: levelHalfH }; }
function go(ev, opts) {
  if (!state) return false;
  // A view event of the player's (a zoom, a level, build mode, Escape) ends an approach, and a lift-off's pull-out.
  if (approach) endApproach();
  endLift();
  const r = VS.step(viewCtx(), ev);
  // Sight (plan 51): canZoomOut refuses nothing today; the Sensor gate went with plan 47.s amendment of 2026-11-15.
  const blind = r.view && r.view.kind !== focus.kind ? canZoomOut(state, myShip(), r.view.kind) : null;
  // A zoom run that meets the end of a tier stops there quietly (plan 59's detent); a press says why.
  if (r.reason || blind) { if (!(opts && opts.quiet) && !r.end) toast(r.reason || blind); return false; }
  applyView(VS.repair({ ...viewCtx(), view: r.view }), opts);
  return true;
}
// A step between tiers (or into or out of build mode) is one move whose length follows its distance
// on the zoom line (plan 65, render/zoom.js: 60 ms a doubling, 200 to 900 ms; build mode's tilt takes
// at least a turn's time, and any change of elevation at least render/camera.js's tiltMs); a zoom within a
// tier eases out over `ms` (ZOOM_EASE_MS by default, 0 or animate false to cut, as the pinch does).
// A zoom that lands while a move is in flight retargets it rather than restarting it, so a wheel
// or trackpad stream moves the frame with every event.
export function applyView(next, { animate = true, ms = ZOOM_EASE_MS } = {}) {
  const prev = viewRecord();
  if (JSON.stringify(prev) === JSON.stringify(next)) return false;
  if (prev.editing && !next.editing) setEditing(false);
  const moved = next.kind !== prev.kind || next.id !== prev.id;
  // A step between tiers is heard (plan 67): a breath rising on the way in, falling on the way out.
  { const rank = { galaxy: 0, system: 1, planet: 2, surface: 2, structure: 3, ship: 4 }, a = rank[prev.kind] ?? 1, b = rank[next.kind] ?? 1; if (animate && a !== b) sound.cue(b > a ? "zoomin" : "zoomout"); }
  if (moved && next.kind === "galaxy") galaxySelected = null;
  if (moved && next.kind !== "galaxy") { galaxySelected = null; if (selection && selection.kind === "sector") selection = null; }
  if (moved) pan = { x: 0, y: 0 };
  focus = { kind: next.kind, id: next.id };
  viewZoom = next.zoom; viewBack = next.back ?? null;
  if (next.editing && !editing) setEditing(true);
  // Undo belongs to the grid edited (plan 72): another grid, however it was reached, starts it again.
  if (editing) undoCtl.sync();
  // Entering or leaving build mode tilts to its three-quarter view or back overhead (plan 59), in the one morph.
  if (prev.editing !== next.editing) elev = null;
  setBelowRow();
  if (state) {
    const pose = levelPose();
    const step = stepMs(view.rig.shown.halfH, pose.halfH);
    if (moved || prev.editing !== next.editing) view.rig.set(pose, { animate, ms: prev.editing !== next.editing ? Math.max(TURN_MS, step) : step });
    else if (animate && ms > 0) view.rig.retarget(pose, { ms });
    else view.rig.set(pose, { animate: animate && ms > 0, ms });
  }
  return true;
}
export function setFocus(next, { animate = true, back = false } = {}) { go({ type: "focus", focus: next, back }, { animate }); }
// The view from below and the lattice exist only in build mode (plan 59).
export function buildingMode() { return editing; }
// The camera below the ground plane: a building mode at a negative elevation.
export function underground() { return buildingMode() && levelElevationShown() < 0; }
function levelOf() { return VS.levelOf(viewCtx()); }
function levelName(level) { return (LEVELS.find(([l]) => l === level) || [, level])[1]; }
// A row's target, or why it is shut: off the ship's path (view-state.js), or beyond sight (canZoomOut, today never; go()'s own check).
function levelTarget(level) {
  const t = VS.levelTarget(viewCtx(), level);
  if (t.reason || t.focus.kind === focus.kind) return t;
  const blind = canZoomOut(state, myShip(), t.focus.kind);
  return blind ? { reason: blind } : t;
}
function nextIn() { return VS.nextIn(viewCtx()); }
function nextOut() { return VS.nextOut(viewCtx()); }
// Zoom in or out along your ship's path (plans 51 and 59); the path comes from where the ship is, so
// the point zoomed at does not choose the planet. A press of a zoom button, a key or a bumper is one
// zoom: a third of a tier, stopping at its end; a press at the end steps to the next tier. A held
// key's repeats pass cross: false, so they stop at the end and a new press crosses.
function zoomIn(opts = {}) { return zoomBy("in", opts); }
function zoomOut(opts = {}) { return zoomBy("out", opts); }
function zoomBy(dir, { by = VS.ZOOM_STEP, cross = true, ms = TURN_MS, quiet = false, animate = true } = {}) {
  if (!state) return false;
  return go({ type: dir === "in" ? "zoomIn" : "zoomOut", by, cross }, { ms, quiet, animate });
}
// A zoom run (plan 59's detent): a wheel run or one pinch contact. Only a run whose first move is
// outward from the end it started at steps to the next tier; the rest of a run stays in its tier.
function zoomRun() { const c = viewCtx(); return { last: 0, fresh: true, ends: { in: VS.atEnd(c, "in"), out: VS.atEnd(c, "out") } }; }
function runZoom(run, dz, opts) {
  if (!dz) return false;
  const dir = dz > 0 ? "in" : "out", cross = run.fresh && run.ends[dir];
  run.fresh = false;
  return zoomBy(dir, { by: Math.abs(dz), cross, quiet: true, ...opts });
}
// The sector nearest a screen point at the galaxy level, else null.
function nearestSectorOnScreen(px, py) {
  let best = null, bd = Infinity;
  for (const s of galaxy().sectors) { const p = galaxyPos(s.index), q = view.project(p.x, p.y, 0), d = Math.hypot(q[0] - px, q[1] - py); if (d < bd) { bd = d; best = s.index; } }
  return best;
}
// What a warp to a sector means for your ship now: the lane and the reason it cannot go (plan 41).
// Every ship is T6-capable in v1 (thruster tiers are not in the sim) and warps cost no fuel (fuel is not in the sim).
function warpChoice(to) {
  const me = myShip(), g = galaxy();
  if (!me || to === null || to === undefined || !g.sectors[to]) return null;
  const name = g.sectors[to].name.toUpperCase();
  if (me.warp) return { to, name, ok: false, reason: "FOLDING" };
  if (to === me.sectorIndex) return { to, name, ok: false, reason: "HERE" };
  const lane = laneBetween(g, me.sectorIndex, to);
  if (!lane) return { to, name, ok: false, reason: "NO LANE" };
  return { to, name, ok: true, lane, reason: "" };
}
function warpTo(to) {
  const w = warpChoice(to);
  if (!w) return false;
  if (!w.ok) { toast(w.reason); return false; }
  galaxySelected = to;
  net.send({ type: "order", kind: "warp", target: String(to) });
  toast(`FOLD TO ${w.name}`);
  return true;
}
// The ship level: your own ship's grid, from wherever the ship is (plan 22); it remembers the level it came from.
function goToShipLevel() { go({ type: "pick", level: "ship" }); }
// The View menu's levels (plan 20): System, Planet, Surface, Base, Ship; the current one marked.
function viewLevel() { return focus.kind; }
function goToLevel(level) {
  if (!state) return;
  go({ type: "pick", level });
}
// The projection (plan 59, amending plan 20's table): every tier is seen from overhead; build mode
// is the three-quarter view (the dimetric tile); the camera control tilts at every tier.
function levelElevation() { return editing ? COMPASS_ELEVATION : followView() ? COMPASS_ELEVATION : OVERHEAD_ELEVATION; }
// The follow camera (plan 59 as amended): on a surface, at the surface and ship tiers outside build
// mode, the camera looks at your ship from COMPASS_ELEVATION (30, one tilt step below 60) through the 40 degree lens. A tilt or a
// pan leaves it; driving snaps it back (snapFollow).

function followView() { const me = myShip(); return !editing && !!me && !!me.surface && (focus.kind === "surface" || focus.kind === "ship"); }
function snapFollow() {
  if (!followView() || dragView || (elev === null && !pan.x && !pan.y)) return;
  elev = null; pan = { x: 0, y: 0 };
  view.rig.set(levelPose(), { ms: TURN_MS });
}
function levelElevationShown() { return elev ?? levelElevation(); }
// The elevations the camera may stop at here: the ladder at every tier (plan 59 as amended), with
// the view from below the ground only in build mode, where the ground planes hide for it.
function elevationStops() { return buildingMode() ? ELEVATIONS : ELEVATIONS.filter((e) => e > 0); }
// A quarter turn: the camera orbits the focus about the vertical axis over TURN_MS (plan 20, model point 1).
function rotate(quarters) {
  if (atGalaxy()) { toast("NO ROTATION AT THE GALAXY"); return; }
  compass = (((compass + quarters) % 4) + 4) % 4;
  pick.view = editQuarter(); picker.refresh();
  if (!state) return;
  view.rig.set(levelPose(), { ms: TURN_MS });
}
function setElevation(e) {
  elev = e === levelElevation() ? null : e;
  setBelowRow();
  if (state) view.rig.set(levelPose(), { ms: TURN_MS });
}
// One stop up or down the ladder of fixed elevations; down from the lowest stops at the ground
// except in a building mode, where it goes on to the view from below.
function tiltStep(dir) {
  const stops = elevationStops(), cur = levelElevationShown();
  const next = dir > 0 ? stops.find((e) => e > cur + 1e-6) : [...stops].reverse().find((e) => e < cur - 1e-6);
  if (next === undefined) return;
  setElevation(next);
}
// Why T cannot tilt the view now, or null: the camera control's drag holds the elevation until its release.
function tiltRefusal() { return !state ? "NOT CONNECTED" : dragView ? "RELEASE THE CAMERA CONTROL TO TILT" : null; }
// T toggles the level's own elevation (30 following the ship, else 90) and the 60 degree tilt, and says why when it cannot.
function toggleTilt() {
  const why = tiltRefusal();
  if (why) { toast(why); return; }
  setElevation(levelElevationShown() === TILT_ELEVATION ? levelElevation() : TILT_ELEVATION);
}
function setBelow(on) { if (on && !buildingMode()) { toast("BELOW ONLY WHILE BUILDING"); return; } setElevation(on ? BELOW_ELEVATION : levelElevation()); }
function setBelowRow() {}
// The camera control's drag: the view turns and tilts with the finger from the pose on screen,
// and the release snaps to the nearest quarter turn and the nearest stop (plan 20).
const camctl = createCameraControl(ui.cam, {
  pose: () => (state ? view.rig.shown : null),
  zoomIn: () => zoomIn(), zoomOut: () => zoomOut(),
  rotate: (q) => rotate(q),
  rotateRefused: (reason) => toast(reason),
  tilt: (d) => tiltStep(d),
  dragStart() { const s = view.rig.shown; dragView = { az0: s.az, el0: s.el, az: s.az, el: s.el }; },
  drag({ dAz, dEl }) {
    if (!dragView || !state) return;
    const stops = elevationStops(), lo = Math.min(...stops), hi = Math.max(...stops);
    dragView.az = atGalaxy() ? dragView.az0 : dragView.az0 + dAz;
    dragView.el = Math.max(lo, Math.min(hi, dragView.el0 + dEl));
    view.rig.set(levelPose(), { animate: false });
  },
  dragEnd() {
    if (!dragView) return;
    const az = dragView.az, el = dragView.el; dragView = null;
    compass = nearestCompass(az); pick.view = editQuarter(); picker.refresh();
    elev = (() => { const e = snapElevation(el, elevationStops()); return e === levelElevation() ? null : e; })();
    setBelowRow();
    if (state) view.rig.set(levelPose(), { ms: TURN_MS });
  },
});

// ---- descent, liftoff, structures (plan 16) ----

// Enter and the large button run one function, primaryAction (plan 43), so they cannot disagree.
function enter() {
  const me = myShip(); if (!me || !state) return;
  const a = primaryAction(state, me, barView());
  if (!a) { toast(barActions(state, me, barView()).find((b) => b.id === "enter").reason); return; }
  if (a.reason) { toast(a.reason); return; }
  if (a.id === "leave") { go({ type: "leave" }); return; }
  if (a.id === "warp") { warpTo(selection && selection.kind === "sector" ? selection.id : null); return; }
  if (a.id === "editShip") { go({ type: "edit", on: true, target: { kind: "ship", id: me.id } }); return; }
  if (a.id === "trade") { openTrade(); return; }
  if (a.id === "enter") { const s = enterBase(state, me, null); if (s) goToStructure(s); return; }
  // Land carries its own target (plan 18), which may differ from the bar's when the selection is elsewhere.
  if ((a.id === "descend" || a.id === "unstuck") && a.msg) { net.send(a.msg); return; }
  runAction(a.id);
}
function goToStructure(s) { setFocus({ kind: "structure", id: s.id }); }
function nearbyStructure(me) { return nearbyStructures(state, me)[0] || null; }
// Every change of the ship's situation runs reconcile (plans 43 and 51), which follows the ship's own
// acts (a landing steps the view to its target, a launch back out) and repairs any view the change
// left illegal.
let lastSituation = null, opened = false;
function afterState({ animate = true } = {}) {
  const me = myShip();
  tellRange(me);
  // The first state with your ship opens on its surface (plan 22: every ship starts on the home planet).
  if (!opened && me) { opened = true; if (focus.kind === "system") openAtOrbit(me); warmSurface(me); }
  if (menuOpen === "jobs" && jobsKey(state, me) !== jobsSheetKey) buildJobsMenu();
  if (selection && selection.kind === "structure" && !structure(selection.id)) setSelection(null);
  // A harvested rock is gone, and so is its selection (plan 63).
  if (selection && selection.kind === "rock" && planet(selection.id)) { const p = planet(selection.id), side = surfaceFrame(p).layout.side; if ((state.surfaces[surfaceKeyOf(p)]?.cleared ?? []).includes(selection.y * side + selection.x)) setSelection(null); }
  const next = VS.reconcile(viewCtx(), lastSituation, { follow: !!approach }), sit = VS.situationOf(state, me);
  const want = VS.landingFocus(sit), touched = VS.landed(lastSituation, sit) && next.id === want.id && next.kind === want.kind;
  applyView(next, { animate });
  if (touched) { approach = null; if (animate) startLanding(sit); }
  else watchApproach(me, sit);
  lastSituation = sit;
  liftOff(me, animate);
  followFounded();
}
// The lift-off (plan 72, client/launch.js): the state in which your ship has left the ground starts it, whoever sent
// the launch. The view pulls out to where reconcile put it over the lift-off's length, and the scene draws the ship's
// climb and the face's blend from the same record. Reduced motion, build mode and the galaxy cut as before.
let lastGround = null;
function liftOff(me, animate) {
  const from = lastGround, lifted = VS.liftedOff(from, me) && planet(from.planet) && me.sectorIndex === from.sector;
  lastGround = me && me.surface ? { planet: me.surface, face: me.face ?? homeFace(planet(me.surface)), x: me.x, y: me.y, sector: me.sectorIndex, first: isFirstLaunch(state, me) } : null;
  if (!lifted || !animate || editing || atGalaxy() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const pose = levelPose(), ms = liftMs(from.first), h0 = view.rig.shown.halfH;
  beginLift({ planet: from.planet, face: from.face, x: from.x, y: from.y, t0: performance.now(), ms, h0, h1: pose.halfH });
  view.rig.set(pose, { ms, ease: liftEase });
}
// The first launch's count (plan 72, Decision 5), drawn in cells over the view; a tap anywhere or Escape cancels it.
const countView = createCountView({ textRegion, cancel: () => cancelLaunch(), coarse: () => matchMedia("(pointer: coarse)").matches });
initLaunch({
  first: () => isFirstLaunch(state, myShip()),
  valid: () => { const me = myShip(); return !!state && !!me && !canLaunch(state, me); },
  show: (n) => countView.show(n),
  cancelled: () => toast("LAUNCH CANCELLED"),
});
// At load the surface your ship stands on is built, hidden, and every material in the scene is
// compiled (plan 65), so the first frame that shows the ground does not wait on its geometry or its shader.
function warmSurface(me) {
  const p = me.surface && inShownSector(me) ? planet(me.surface) : null;
  if (p && !surface) { surfaceObjects(p); surface.shown = false; surface.hide(); }
  view.compile();
}
// The first state with your ship opens at its planet's orbit, holds there OPEN_HOLD_MS, then zooms
// to where the ship is: the base whose pad it is on, else the surface it is on (reduced motion cuts there).
export const OPEN_HOLD_MS = 600, SURFACE_BASE_LIFT = 0.02;
function openAtOrbit(me) {
  const p = VS.shipPlanet(viewCtx());
  if (!p) return;
  const there = me.pad ? { kind: "structure", id: me.pad.structure } : me.surface ? { kind: "surface", id: me.surface } : null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  applyView(VS.repair({ ...viewCtx(), view: { ...VS.initialView(), kind: reduced && there ? there.kind : "planet", id: reduced && there ? there.id : p.id, zoom: VS.midZoom(reduced && there ? there.kind : "planet", !!me.surface) } }), { animate: false });
  lastSituation = VS.situationOf(state, me);
  if (!there || reduced) return;
  setTimeout(() => { if (focus.kind === "planet" && focus.id === p.id && !approach) setFocus(there); }, OPEN_HOLD_MS);
}
// The approach (plan 51): from the moment a dock or landing is committed (Dock, Land, Descend, or a
// haul or return order, which ends at a base or on the home planet), the view steps to the deepest tier on the
// path that holds the ship and its destination, the camera eases (MORPH_MS) to the box round the
// ship as drawn and the destination (the base, or the body's drawn disc) and follows it as the ship
// closes; touchdown hands over to the landing move above. A refused or cancelled order, the stick or
// a zoom ends it, and the camera returns to the view record's own pose, which is legal throughout.
// Reduced motion cuts: the view record steps, and the landing's own cut follows at touchdown.
const APPROACH_WAIT_MS = 2500;
export let approach = null, approachOrder = null;
function approachSent(msg) {
  if (msg.type !== "dock" && !(msg.type === "land" && msg.on) && !(msg.type === "order" && (msg.kind === "haul" || msg.kind === "return"))) return;
  const me = myShip(), dest = VS.destinationOf(state, me, msg);
  if (dest) startApproach(dest, { instant: msg.type !== "order" });
}
function startApproach(dest, { instant = false } = {}) {
  if (!state || !myShip() || editing || landing) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  approach = { dest, instant, still, t0: performance.now(), seen: false };
  const v = VS.approachView(viewCtx(), dest);
  applyView(v); pan = { x: 0, y: 0 };
  if (!still) view.rig.set(approachPose(), { ms: MORPH_MS });
}
function endApproach() {
  if (!approach) return;
  approach = null;
  if (state && !landing) view.rig.set(levelPose(), { ms: MORPH_MS });
}
// Each state message: start an approach for an order given elsewhere, and end one whose order is gone.
function watchApproach(me, sit) {
  const ord = me && me.order && (me.order.kind === "haul" || me.order.kind === "return") ? me.order.issuedAt : null;
  if (ord !== null && ord !== approachOrder) {
    approachOrder = ord;
    if (!approach) { const dest = VS.destinationOf(state, me); if (dest) startApproach(dest); }
  }
  if (!approach) return;
  if (!me || sit.place === "warp") { endApproach(); return; }
  if (approach.instant) return; // its end is touchdown, a refusal or the wait (stepApproach)
  if (ord !== null) approach.seen = true;
  else if (approach.seen || performance.now() - approach.t0 > APPROACH_WAIT_MS) endApproach();
}
// The destination as drawn: a base's drawn centre and half-size, or a body's drawn disc.
function approachTarget(dest) {
  if (dest.kind === "base") {
    const s = structure(dest.id); if (!s) return null;
    const b = drawn.bases && drawn.bases.get(s.id), f = structureFrame(s), step = b ? b.step : f.step;
    return { x: b ? b.cx : f.ox + (f.n / 2) * f.step, y: b ? b.cy : f.oy + (f.n / 2) * f.step, r: (s.plane === "surface" ? baseRadius(s) : f.n / 2) * step };
  }
  const p = planet(dest.id); if (!p) return null;
  const at = drawn.at.get(p.id), R = drawn.planets.get(p.id);
  if (at && R) return { x: at.cx, y: at.cy, r: R };
  const { pos } = planetAt(p, drawTime()); return { x: cell(pos.x), y: cell(pos.y), r: cell(p.radius) };
}
// The frame round the ship as drawn and the destination: centred between them, half-height holding
// both with a margin on the narrower side of the screen, never tighter than the destination's own.
function approachPose() {
  const me = myShip(), b = approachTarget(approach.dest), fl = flights.get(myShipId), w = shipWorld(me);
  const a = fl && fl.last && !me.surface ? fl.last : w;
  if (!b) return levelPose();
  // The pair's extent on screen, in world units at the centre's depth: through the camera as it is
  // (at the map levels the lens is narrow enough to read as parallel), else the distance either way.
  const aspect = view.width / view.height, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, pa = view.project(a.x, a.y, 0), pb = view.project(b.x, b.y, 0), wpp = view.worldPerPixelAt(cx, cy, 0);
  const L = Math.hypot(a.x - b.x, a.y - b.y), ok = pa && pb && Number.isFinite(wpp) && wpp > 0;
  const ex = ok ? Math.abs(pa[0] - pb[0]) * wpp : L, ey = ok ? Math.abs(pa[1] - pb[1]) * wpp : L;
  const halfH = Math.max(b.r * 2.2, 1.3 * Math.max(ey / 2 + b.r, (ex / 2 + b.r) / aspect));
  return { ...levelPose(), centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: 0 }, halfH };
}
// Each frame of an approach: follow the framing; an instant act not landed by the wait was refused.
export function stepApproach(now) {
  const me = myShip();
  if (!me || (approach.instant && now - approach.t0 > APPROACH_WAIT_MS)) { endApproach(); return false; }
  if (approach.still) return false;
  const p = approachPose(); view.rig.follow(p.centre, undefined, p.halfH);
  return true;
}
// Landing as a camera move (plan 51): first frame the ship as drawn and its target (the pad, or the
// landing point on the surface) together and follow them while the ship moves over the pad, then
// ease in to the target's stop as it sets down. The tween's pointing rule (camera.js) keeps the
// target on screen through the ease.
const LAND_SURFACE_FRAME_MS = 600, LAND_SURFACE_EASE_MS = 700;
export let landing = null, lastShipDrawn = null;
export const setLastShipDrawn = (v) => { lastShipDrawn = v; };
function startLanding(sit) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const pad = sit.place === "pad";
  landing = { pad, at: sit.at, from: lastShipDrawn, t0: performance.now(), frameMs: pad ? PAD_MOVE_MS : LAND_SURFACE_FRAME_MS, easeMs: pad ? PAD_DROP_MS : LAND_SURFACE_EASE_MS, easing: false };
  view.rig.set(landingPose(), { ms: landing.frameMs });
}
// Where the ship sets down: the pad's cell on the drawn base, or its point on the surface.
function landingTarget(me) {
  if (landing.pad && me.pad) {
    const s = structure(landing.at), q = s && s.pieces.find((p) => p.id === me.pad.piece);
    if (s && q) { const f = structureFrame(s); return { x: f.ox + (q.x + 0.5) * f.step, y: f.oy + (q.y + 0.5) * f.step }; }
  }
  const w = shipWorld(me); return { x: w.x, y: w.y };
}
// The box round the ship and its target, never tighter than the target's own wide framing.
function landingPose() {
  const me = myShip(), b = landingTarget(me), fl = flights.get(myShipId);
  const a = landing.pad && fl && fl.last ? fl.last : landing.from || b;
  const aspect = view.width / view.height, dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  const halfH = Math.max(levelHalfH(focus.kind, focus.id, 0) * 0.6, 0.75 * Math.max(dy, dx / aspect) + levelHalfH(focus.kind, focus.id, VS.midZoom(focus.kind, !!myShip()?.surface)) * 0.25);
  return { ...levelPose(), centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: 0 }, halfH };
}
// Each frame of a landing: follow the framing, then hand over to the target's stop.
export function stepLanding(now) {
  const me = myShip();
  if (!me || landing.at !== VS.situationOf(state, me).at) { landing = null; return false; }
  if (now - landing.t0 < landing.frameMs) { const p = landingPose(); view.rig.follow(p.centre, undefined, p.halfH); return true; }
  if (!landing.easing) { landing.easing = true; view.rig.set(levelPose(), { ms: landing.easeMs }); }
  if (now - landing.t0 >= landing.frameMs + landing.easeMs) landing = null;
  return false;
}

// ---- the Edit tool (plan 21 gestures, plan 14 figure), in structure view and at the ship level ----

export const pick = { kind: "cube", block: "armor", profile: "straight", dir: "E", orient: 1, color: C.LAV, layer: 0, view: 0, tool: "build" };
export let editing = false, roofOff = false, hoverInfo = null, flashUntil = 0;
// Shots in flight from the figure to blocks being deleted, in grid cells; the next fires when the last lands.
export let shots = [], shotQueueEnd = 0;
export const setShots = (v) => { shots = v; };
export const shotLines = [];
// A block in the build window is greyed when locked (unlearned, plan 56), refused on this grid, or short of its cost
// (plan 47); a block this grid can never hold is left out while editing. The Core's tier does not hide or refuse a block
// (plan 50). Outside editing no grid is asked: the window lists what the crew knows, and with All, what it does not.
function stateOfNow() {
  const t = editing ? editTarget() : null, me = myShip();
  if (!state || !me) return () => ({ reason: null, locked: false });
  const grid = t ? { kind: t.kind === "ship" ? "ship" : "base", planet: !!t.structure?.planet } : null;
  return makeStateOf(state, me, grid, t ? { tier: (id) => weldTierReason(state, me, t.id, id), shortfall: (id) => costShortfall(buildReach(me, t.kind === "ship" ? shipPool(state, me) : structure(t.id)), blockOf(id).cost) } : {});
}
const blockState = (id) => stateOfNow()(id);
// The inventory sheet (plan 32): the bottom-left button, the More row and I open it; Escape closes it.
export const inventory = createInventory($("inventory"), {
  state: () => state, ship: () => myShip(), block: () => pick.block, toast: (t) => toast(t),
  // Jettison sounds as it is sent (the scrap cue): the row is only live when the sim's own jettisonCount allows it, and a refusal answers with refuse.
  send: (msg) => { if (msg.type === "jettison") sound.cue("scrap"); net.send(msg); },
  onToggle: (on) => { const b = $("btnInv"); b.classList.toggle("on", on); b.setAttribute("aria-expanded", String(on)); if (on) closeOthers("inventory"); placeRecent(); },
  buildWindow: () => openGuide("materials"),
  // Ship status is the inventory's Ship tab (2026-11-15): redrawn when what it shows changes, never mid-rename.
  shipStatus: (pane, force) => { const me = myShip(); const k = me ? `${shipSheetKey(me)}|${dataOf(state, me)}|${me.unread || 0}|${canAbandon(state, me) ?? ""}` : "none"; if (renaming || (!force && k === shipPaneKey)) return; shipPaneKey = k; buildComputerMenu(pane); },
});
let shipPaneKey = "";
function shipSheetKey(me) { return "ship" + me.name + me.pieces.filter((q) => q.welded && machineOf(q.block)).map((q) => q.id + !!q.paused + !!q.dark + (q.recipes || []).join("+")).join(); }
// Ship status opens the inventory on its Ship tab.
function openShipStatus() { setTimeout(() => { setMenu(null); if (!inventory.open) inventory.toggle(true); inventory.setTab("ship"); }); }
// The build window (plan 58, which took in the catalog of issue 191): the window button, K, the inventory sheet's head and the
// More row open it, in or out of editing; it and the inventory never stack, and Escape closes it.
// (toggleBuildWindow and the bar's and the More menu's buttons for it and the inventory are client/guidewin.js.)
wireBar({ picker: () => picker, inventory: () => inventory, closeOthers: (keep) => closeOthers(keep), placePanels: () => placePanels() });
// The build window's target switch and build mode's on and off (client/buildside.js).
const buildSide = createBuildSide({
  editing: () => editing, setEditingFlag: (on) => { editing = on; }, state: () => state, myShip: () => myShip(), focus: () => focus, go: (ev) => go(ev),
  picker: () => picker, pick, figure: () => figure, ghost: () => ghost, ui, compass: () => compass, setEditPivot: (v) => setEditPivot(v), setActions: () => setActions(),
  setTool: (tool) => setTool(tool), clearHover: () => { hoverInfo = null; }, placePanels: () => placePanels(),
  undo: () => undoCtl, closePanels: () => closeOthers("window"),
});
const { buildSwitch, chooseBuildSide, followFounded, setEditing } = buildSide;
const picker = createPicker(ui.picker, ui.win, pick, {
  controls: ui.pickctl, blockState, bindTip: (b) => bindTip(b, true), onRefused: (reason) => toast(reason), onLearn: (block) => net.send({ type: "learn", block }),
  onTool: (tool) => setTool(tool), onModify: (what, v) => modifyPicked(what, v), selection: () => pickedPiece(),
  roof: { on: () => roofOff, toggle: () => ui.roof.click() },
  model: () => { const me = myShip(); return { editing, data: state && me ? dataOf(state, me) : null, unread: me?.unread ?? 0, held: held(), target: buildSwitch(), guide: guide() }; },
  onChange: (what) => { if (what === "window") placePanels(); },
  onTarget: (side) => chooseBuildSide(side),
  onFound: () => { const me = myShip(); const why = me && state ? canFound(state, me) : "NO SHIP YET"; if (why) { toast(why); return; } sound.cue("accept"); net.send({ type: "found" }); toast("PLACING A BASE HERE"); },
});
// The Guide window (plan 71, client/guidewin.js): Goals, Materials and Research outside build mode. Its rows are the
// build window's (client/picker.js); a block's state there is asked with no grid, so nothing is left out or greyed for
// the grid being edited.
guideWin = createGuideWindow(createWindow, {
  state: () => state, ship: () => myShip(), guide: () => guide(), stateOf: () => makeStateOf(state, myShip(), null),
  data: () => { const me = myShip(); return state && me ? dataOf(state, me) : 0; }, unread: () => myShip()?.unread ?? 0,
  all: () => picker.all, setAll: (on) => picker.setAll(on), bed: (n) => nearestBed(n), thumb: (id) => picker.thumb(id),
  rows: { blockRowEl, itemRowEl, actButton }, onLearn: (block) => net.send({ type: "learn", block }), onScan: (name) => scan(name), onBed: (name) => showBed(name),
  buildReason: (b) => goalBuildReason(b),
  onBuild: (b) => {
    const why = goalBuildReason(b); if (why) { toast(why); sound.cue("refuse"); return; }
    closeGuide();
    if (b.found) guideActs.found(); else if (b.block) guideActs.build(b.block, false); else guideActs.computer();
  },
  inventory: () => inventory.toggle(true),
  onToggle: (on) => { if (on) closeOthers("guide"); placePanels(); },
});
export const hoverLoop = view.stroke({ color: C.FLAG, max: 4, closed: true }), hoverBox = view.stroke({ shape: "cube", color: C.FLAG }), pickedBox = view.stroke({ shape: "cube", color: C.FLAG });
view.overlay(hoverLoop, true); view.overlay(hoverBox, true); view.overlay(pickedBox, true);
// The ghost: the picked piece as a dashed frame in the cell a tap would fill, so its profile and low side show before the tap.
export const ghost = view.solid();
export let ghostKey = "";
export const setGhostKey = (v) => { ghostKey = v; };
// What the sim would refuse in a cell of the grid edited, asked before the ghost is drawn (client/placeok.js); null where a tap would lay the frame.
export const placeRefusal = (cell) => { const t = editing ? editTarget() : null; return t ? place.reasonAt(t, cell) : null; };
// The figure, Bolo's builder with a jetpack (plan 14): IDLE at the ship, then trips. A trip
// plans a batch: the frames it can build now (unlocked, affordable from what is in reach after the
// batch's earlier frames and the welds sent but not yet echoed), nearest first from where it loads,
// as many as one load carries (FIGURE_CARRY units of material; a single frame dearer than a load
// still goes alone). Frames it cannot build yet are skipped, not waited on. It loads at the closest
// source that pays the batch: the ship (cargo and pool), or a block of the base whose pool alone
// covers it (its Storage blocks, else its welded blocks), closest by the path from where the figure
// is plus the way on to the batch's first frame. It welds each frame in turn, committing each weld to
// the server as it is done; with the load spent it goes straight to the closest source for the next
// batch, and home to the ship only when nothing is left. Positions in grid cells.
// Every leg is a path through the free cells (client/figpath.js): up and over or round the side of
// any piece, frame or welded, never through one, ending at the free cell closest to the piece it
// works on. A piece placed or removed mid-leg replans the leg from where the figure is.
const FIGURE_CARRY = 4;
export const figure = { x: 0, y: 0, z: 0, mode: "IDLE", target: null, queue: [], source: null, t: 0, carrying: 0, note: "", facing: 0, shown: 0, leg: null };
const pendingWelds = new Set();
const smooth = (t) => t * t * (3 - 2 * t);
function shipCell(me, f) { const w = shipWorld(me); return { x: (w.x - f.ox) / f.step - 0.5, y: (w.y - f.oy) / f.step - 0.5 }; }
// What the Edit tool works on: the focused structure, or your own ship at the ship level, as one
// shape (id, pieces, the pool beside the cargo, the grid's frame), so one editor serves both.
export function editTarget() {
  if (focus.kind === "structure") {
    const s = structure(focus.id), me = myShip(); if (!s) return null;
    return { kind: "structure", id: s.id, name: s.name, pieces: s.pieces, items: s.items, cap: structureCapacity(s), power: s.power, structure: s, frame: structureFrame(s), inSpace: s.plane === "space", near: !!me && nearStructure(state, me, s) };
  }
  if (focus.kind === "ship") {
    const me = myShip(); if (!me) return null;
    const base = shipPool(state, me);
    return { kind: "ship", id: me.id, name: me.name, pieces: me.pieces, items: me.items, cap: shipCap(me), power: me.power, structure: base, frame: shipFrame(me), inSpace: !me.surface, near: true };
  }
  return null;
}
// Where the figure rests: at the ship on a structure's grid; beside the grid at the ship level, where the ship is the grid.
function figureHome(t, f) { return t.kind === "ship" ? shipRest(t.pieces, SN) : shipCell(myShip(), f); }
const homePoint = (home) => ({ x: home.x, y: home.y, z: 0 });
// What the figure flies through on this grid: every piece is solid; the ship's rest and the figure lie inside the field.
function figureReach(s, home, from) { return reachFrom(createField(s.pieces, s.frame.n, LAYERS, { extra: [home, from] }), from, [home]); }
// A leg: the path from where the figure stands to the source it loads at, the frame it works on, or
// home; its position is the smoothstep of the time over the path's straight-walk time, so it eases
// in and out without changing how long the leg takes.
function startLeg(mode, s, home) {
  figure.mode = mode;
  const R = figureReach(s, home, figure), at = { x: figure.x, y: figure.y, z: figure.z };
  let pts = null;
  const toHome = mode === "RETURN" || (mode === "LOADING" && figure.source?.ship);
  if (toHome) {
    const hc = cellOf(homePoint(home));
    pts = R.cost.has(`${hc.x},${hc.y},${hc.z}`) ? pathTo(R, hc, { from: at, exact: homePoint(home) }) : null;
    if (!pts) { const st = standFor(R, hc); pts = st && pathTo(R, st, { from: at }); }
  } else {
    const q = mode === "LOADING" ? figure.source.piece : s.pieces.find((p) => p.id === figure.target);
    const st = q && standFor(R, q); pts = st && pathTo(R, st, { from: at });
  }
  figure.leg = { track: pathTrack(pts || [at]), t: 0, sig: s.pieces.length };
}
const costUnits = (cost) => Object.values(cost || {}).reduce((n, v) => n + v, 0);
// The trip's batch and where it loads: see the comment on the figure.
function planTrip(s, home, me, from = figure) {
  const base = s.kind === "structure" ? s.structure : null;
  // Welds sent and not yet echoed have spent their cost on the server already.
  const owed = {};
  for (const q of s.pieces) if (!q.welded && pendingWelds.has(q.id)) for (const [k, n] of Object.entries(workCost(q))) owed[k] = (owed[k] || 0) + n;
  const less = (items) => items.map((it) => ({ ...it }));
  const shipReach = less(buildReach(me, s.structure)), baseReach = base ? less([base.items]) : null;
  // The server spends from the pool first, then the cargo (buildReach); take what is owed in that order.
  const takeOwed = (reach) => { for (const [k, n] of Object.entries(owed)) { let left = n; for (const it of reach) { const t = Math.min(it[k] || 0, left); if (t) { it[k] -= t; left -= t; } } } };
  takeOwed(shipReach); if (baseReach) takeOwed(baseReach);
  // Frames first, then damaged pieces worst first (plan 40, Repair; client/hazard.js); frames above
  // the grid's Core tier wait for the Core (plan 50) rather than being sent to the server.
  const inRange = (q) => Math.hypot(q.x - home.x, q.y - home.y) <= FIGURE_RANGE, tierOk = (q) => q.welded || !weldTierReason(state, me, s.id, q.block);
  const open = openWork(s.pieces, pendingWelds, (q) => inRange(q) && tierOk(q));
  const held = s.pieces.filter((q) => !q.welded && !pendingWelds.has(q.id) && inRange(q) && !tierOk(q));
  if (!open.length && held.length) return { batch: [], note: `${held.length} WAITING: ${weldTierReason(state, me, s.id, held[0].block)}` };
  if (!open.length) return { batch: [], note: s.pieces.some((q) => isWork(q, pendingWelds)) ? "OUT OF RANGE" : "" };
  const buildable = open.filter((q) => !costShortfall(shipReach, workCost(q)));
  if (!buildable.length) return { batch: [], note: `${open.length} WAITING: ${costShortfall(shipReach, workCost(open[0]))}` };
  // A batch from a source: the nearest buildable frame to it first, the rest nearest-next while the load allows.
  const batchFrom = (start, reach) => {
    const batch = [], left = buildable.slice();
    let at = start, load = 0;
    while (left.length && load < FIGURE_CARRY) {
      left.sort((p, q) => Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) - Math.hypot(q.x - at.x, q.y - at.y, q.z - at.z));
      const i = left.findIndex((q) => { const c = workCost(q); return !costShortfall(reach, c) && (batch.length === 0 || load + costUnits(c) <= FIGURE_CARRY); });
      if (i < 0) break;
      const q = left.splice(i, 1)[0], c = workCost(q);
      spendCost(reach, c); batch.push(q); load += costUnits(c); at = q;
    }
    return { batch, load };
  };
  // The sources: the ship, and the base's Storage blocks (else its welded blocks), the eight closest.
  const R = figureReach(s, home, from), hc = cellOf(homePoint(home));
  const shipCost = R.cost.get(`${hc.x},${hc.y},${hc.z}`) ?? Math.hypot(from.x - home.x, from.y - home.y, from.z || 0) + 100;
  const options = [{ source: { ship: true }, at: homePoint(home), cost: shipCost, reach: less(shipReach) }];
  if (base) {
    const solid = s.pieces.filter((q) => q.welded && q.block !== "pad"), stores = solid.filter((q) => q.block === "storage");
    const pool = (stores.length ? stores : solid).slice().sort((p, q) => Math.hypot(p.x - from.x, p.y - from.y, p.z - (from.z || 0)) - Math.hypot(q.x - from.x, q.y - from.y, q.z - (from.z || 0))).slice(0, 8);
    for (const q of pool) { const st = standFor(R, q); if (st) options.push({ source: { piece: { x: q.x, y: q.y, z: q.z }, id: q.id }, at: st, cost: st.cost, reach: less(baseReach) }); }
  }
  let best = null;
  for (const o of options) {
    const { batch, load } = batchFrom(o.at, o.reach);
    if (!batch.length) continue;
    const score = o.cost + Math.hypot(batch[0].x - o.at.x, batch[0].y - o.at.y, batch[0].z - o.at.z);
    if (!best || score < best.score) best = { score, batch: batch.map((q) => q.id), source: o.source, load };
  }
  if (!best) return { batch: [], note: `${open.length} WAITING: ${costShortfall(shipReach, workCost(open[0]))}` };
  return { batch: best.batch, source: best.source, load: best.load, note: "" };
}
// Starts the trip a plan gives: loading at its source, or at once when the figure is already there.
function beginTrip(s, home, plan) {
  figure.queue = plan.batch.slice(); figure.source = plan.source; figure.carrying = 0; figure.load = plan.load;
  const there = plan.source.ship && Math.hypot(figure.x - home.x, figure.y - home.y, figure.z) < 1e-3;
  if (there) { figure.carrying = plan.load; figure.target = figure.queue.shift(); startLeg("GOING", s, home); }
  else startLeg("LOADING", s, home);
}
export function stepFigure(s, f, dt) {
  const me = myShip(); if (!me || !editing) { figure.mode = "IDLE"; figure.carrying = 0; figure.queue = []; return; }
  const home = figureHome(s, f);
  // Out of reach the figure starts no trip, but one under way finishes: a server state that reads
  // the ship as out of reach for a moment must not snap it home mid-trip (docs/netcode.md).
  if (figure.mode === "IDLE" && !s.near) return;
  if (figure.mode === "IDLE") {
    figure.x = home.x; figure.y = home.y; figure.z = 0;
    const plan = planTrip(s, home, me);
    figure.note = plan.note;
    tellShortfall(plan.note);
    if (!plan.batch.length) return;
    beginTrip(s, home, plan);
    return;
  }
  if (figure.mode === "WORKING") {
    figure.t -= dt;
    if (figure.t <= 0) {
      const target = s.pieces.find((q) => q.id === figure.target);
      if (target && isWork(target, pendingWelds) && s.near) { const c = costUnits(workCost(target)); net.send(workMessage(s, target, pendingWelds)); figure.carrying = Math.max(0, figure.carrying - c); }
      nextFrame(s, home, me);
    }
    return;
  }
  // A frame welded by someone else, or gone, is dropped from the trip.
  if (figure.mode === "GOING") { const t = s.pieces.find((q) => q.id === figure.target); if (!t || !isWork(t, pendingWelds)) { nextFrame(s, home, me); return; } }
  if (figure.mode === "LOADING" && figure.source.id && !s.pieces.some((q) => q.id === figure.source.id && q.welded)) { figure.mode = "IDLE"; beginTripOrHome(s, home, me); return; }
  // Home moves with the ship; a piece placed or removed changes the free cells: either replans the leg.
  if (!figure.leg || figure.leg.sig !== s.pieces.length || (figure.mode === "RETURN" && figure.leg.home && Math.hypot(figure.leg.home.x - home.x, figure.leg.home.y - home.y) > 0.5)) { startLeg(figure.mode, s, home); figure.leg.home = { ...home }; }
  if (!figure.leg.home) figure.leg.home = { ...home };
  const leg = figure.leg, T = leg.track.L / FIGURE_SPEED;
  leg.t += dt;
  const p = T > 0 ? Math.min(1, leg.t / T) : 1, at = pointAt(leg.track, leg.track.L * smooth(p));
  figure.x = at.x; figure.y = at.y; figure.z = at.z; if (at.facing != null) figure.facing = at.facing;
  if (p >= 1) {
    figure.leg = null;
    if (figure.mode === "LOADING") { figure.carrying = figure.load; figure.target = figure.queue.shift(); startLeg("GOING", s, home); }
    else if (figure.mode === "GOING") { figure.mode = "WORKING"; figure.t = WELD_TIME; }
    else figure.mode = "IDLE";
  }
}
// The next trip from where the figure stands, or the way home.
function beginTripOrHome(s, home, me) {
  const plan = s.near ? planTrip(s, home, me) : { batch: [] };
  if (plan.batch.length) { figure.note = plan.note; figure.mode = "LOADING"; beginTrip(s, home, plan); return; }
  figure.target = null; figure.carrying = 0; startLeg("RETURN", s, home);
}
// The next frame of the trip; with the batch done, the next trip straight from here, or the way home.
function nextFrame(s, home, me) {
  while (figure.queue.length) { const id = figure.queue.shift(), q = s.pieces.find((p) => p.id === id); if (q && isWork(q, pendingWelds)) { figure.target = id; startLeg("GOING", s, home); return; } }
  beginTripOrHome(s, home, me);
}
function setTool(tool) {
  pick.tool = tool; ui.del.classList.toggle("on", tool === "delete"); 
  if (tool !== "select") pickedId = null;
  hoverInfo = null; picker.refresh();
}
// The Select tool (plan 58): a tap on a placed piece picks it (a chartreuse outline); Colour then recolours it and Orientation
// turns it, through the same messages as E and the sim's recolor, both undoable. pickedId is the piece's id on the edited grid.
let pickedId = null;
export function pickedPiece() { const s = pick.tool === "select" ? editedStructure() : null; return s && pickedId ? s.pieces.find((q) => q.id === pickedId) ?? null : null; }
function modifyPicked(what, v) {
  const s = editedStructure(), q = pickedPiece(); if (!s || !q) return false;
  if (what === "color") {
    if (q.color !== v) { net.send({ type: "recolor", structure: s.id, id: q.id, color: v }); remember({ placed: [], removed: [], recolored: [{ id: q.id, color: q.color, to: v }] }); q.color = v; }
    return true;
  }
  if (what === "turn") return turnPlaced(s, q, v.axis, v.n);
  return false;
}
// The modifiers show the picked piece's colour and low side, so they follow it when the server's state changes it.
let pickedKey = "";
function refreshPickedControls() { const q = pickedPiece(), key = q ? `${q.id}|${q.color}|${q.dir}|${q.orient}` : ""; if (key !== pickedKey) { pickedKey = key; if (pick.tool === "select") picker.refresh(); } }
function selectAt(e) {
  const s = editedStructure(); if (!s) return true;
  const info = targetInfo(s, s.frame, e.clientX, e.clientY, true), q = info.hit && at(s, ...info.hit);
  pickedId = q && s.pieces.includes(q) ? q.id : null;
  hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS; picker.refresh();
  return true;
}
const editedStructure = () => (editing ? editTarget() : null);
// The compass view relative to the edited grid's own axes (client/frame.js): the compass itself on an
// axis-aligned grid; on your ship's grid on a surface, turned back by its heading. A placed piece's
// side and the picker's thumbnails follow it, so "toward the camera" stays toward the camera.
export function editQuarter() { const t = editing ? editTarget() : null; return t && t.frame.rot ? gridQuarter(t.frame, compassAzimuth(compass)) : compass; }
export function syncPickView() { const q = editQuarter(); if (pick.view !== q) { pick.view = q; picker.refresh(); } }
// Placing (client/place.js): a tap's frame, the Shift-drag's run, the pieces not yet echoed and the shortfall toast.
const place = createPlace({
  pick, figure, net, toast: (t) => toast(t), picker: () => picker, myShipId: () => myShipId, flat: FLAT, editedStructure: () => editedStructure(), editQuarter: () => editQuarter(), outsideArea, structure,
  selectAt: (e) => selectAt(e), targetInfo: (...a) => targetInfo(...a), cellOnLayer: (...a) => cellOnLayer(...a), deleteAt: (s, c) => deleteAt(s, c), remember: (entry) => remember(entry), myShip, setTool: (tool) => setTool(tool),
  openComputer: (id) => openComputer(id), openRecipes: (id, piece) => openRecipes(id, piece),
  setHover: (info, flash) => { hoverInfo = info; if (flash) flashUntil = performance.now() + FLASH_MS; }, setLastPointer: (p) => { lastEditPointer = p; },
  noGrid: () => buildSide.noGrid(),
});
const { at, placeAt, tellShortfall, pointerDown: editPointerDown, pointerMove: editPointerMove } = place;
// Where a tap lands (cells.js): the first occupied cell along the pointer's ray is the hit, the
// cell before it where a new piece attaches; nothing hit, and the tap lands on the picked layer's plane.
function cellsAlong(s, f, sx, sy) {
  return walkCells(rayToCells(f, view.rayAt(sx, sy)), [f.n, f.n, LAYERS], (x, y, z) => at(s, x, y, z));
}
function cellOnLayer(f, sx, sy, z) {
  const p = view.pickPlane(sx, sy, z * f.step);
  if (!p) return null;
  const [gx, gy] = worldToCell(f, p.x, p.y);
  const x = Math.floor(gx / SNAP) * SNAP, y = Math.floor(gy / SNAP) * SNAP;
  if (x < 0 || y < 0 || x >= f.n || y >= f.n) return null;
  return [Math.floor(x), Math.floor(y), z];
}
// What a pointer at (sx, sy) means: the block it is on (hit), the cell a placement would take
// (cell), and whether the act is a delete; for the hover outline and the tap alike.
function targetInfo(s, f, sx, sy, del = pick.tool === "delete" || pick.tool === "select") {
  const { hit, attach } = cellsAlong(s, f, sx, sy);
  if (del) return { hit, cell: hit, del: true, live: true };
  if (hit) return { hit, cell: attach && attach[2] < LAYERS ? attach : null, del: false, live: true };
  return { hit: null, cell: cellOnLayer(f, sx, sy, pick.layer), del: false, live: true };
}
function targetCell(s, f, sx, sy, del) { return targetInfo(s, f, sx, sy, del).cell; }
// Deleting is an act of the figure (plan 21): a shot leaves the figure for the block at twice its
// pace, queued behind any shot still in flight, and the server removes the block when it lands.
function deleteAt(s, [x, y, z]) {
  const existing = at(s, x, y, z); if (!existing) return null;
  if (shots.some((sh) => sh.id === existing.id)) return null;
  place.pending.delete(`${x},${y},${z}`);
  const from = [figure.x + 0.5, figure.y + 0.5, figure.z + 0.5], to = [x + 0.5, y + 0.5, z + 0.5];
  const now = performance.now(), travel = (Math.hypot(...to.map((v, k) => v - from[k])) / SHOT_SPEED) * 1000;
  const depart = Math.max(now, shotQueueEnd), arrive = depart + travel;
  shotQueueEnd = arrive;
  shots.push({ id: existing.id, from, to, depart, arrive });
  net.send({ type: "remove", structure: s.id, id: existing.id, delay: Math.min(SHOT_MAX_DELAY, (arrive - now) / 1000) });
  return existing;
}
// Undo (client/undo.js): each tap or drag is one entry of what it placed and what it removed.
const undoCtl = createUndo({
  depth: UNDO_DEPTH, send: (msg) => net.send(msg), editedStructure: () => editedStructure(), pending: place.pending, nextSeq: () => place.nextSeq(),
  onChange: (undoable, redoable) => { ui.undo.disabled = undoable === 0; ui.redo.disabled = redoable === 0; },
});
const { history, remember, undo, redo } = undoCtl;
// A delete at a screen point from a right-click or a two-finger tap, with whatever tool is on.
function deleteAtPoint(px, py) {
  const s = editedStructure(); if (!s) return false;
  if (buildSide.noGrid()) return true;
  const f = s.frame, info = targetInfo(s, f, px, py, true);
  hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS;
  if (!info.hit) return true;
  const q = deleteAt(s, info.hit); if (q) remember({ placed: [], removed: [q] });
  return true;
}
// The rotation keys in the editor (plan 42) turn the placed piece under the pointer in place (a slope or a
// corner), or, over an empty cell, the pick; the camera turns by the camera control there. Yaw is about the
// vertical (positive: clockwise on screen); pitch about the camera's right snapped to the grid's axes, the
// edit view's quarter turn of the N view's +x (positive: W, the top tips away from the camera); roll about the
// camera's forward snapped the same way (positive: D, the top tips to the screen's right). The turn
// message carries the new orientation, and undo sends the old one back.
let lastEditPointer = null;
function turnPlaced(s, q, axis, n) {
  if (!hasSides(q.kind)) { toast("THAT PIECE DOES NOT TURN"); return false; }
  if (axis !== "yaw" && !canTip(q.block, q.kind)) { toast(`A ${blockOf(q.block).name.toUpperCase()} STAYS UPRIGHT`); return false; }
  const from = orientOf(q), to = turnInView(from, axis, n, editQuarter());
  net.send({ type: "turn", structure: s.id, id: q.id, quarters: 0, orient: to });
  remember({ placed: [], removed: [], turned: [{ id: q.id, from, to }] });
  return true;
}
function turnUnderPointer(axis, n) {
  if (pick.tool === "select") { modifyPicked("turn", { axis, n }); return; }
  const s = editedStructure();
  if (s && lastEditPointer) {
    const info = targetInfo(s, s.frame, lastEditPointer.x, lastEditPointer.y, true), q = info.hit && at(s, ...info.hit);
    if (q && hasSides(q.kind) && s.pieces.includes(q)) {
      turnPlaced(s, q, axis, n);
      hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS;
      return;
    }
  }
  picker.turn(axis, n);
}

// ---- bench: ?bench=N lays N mixed pieces beside the rim point and, after a 1 s warm-up, reports fps and the render call's CPU ms over 5 s ----

const BENCH_WARMUP_MS = 1000, BENCH_MS = 5000;
export const bench = {
  n: Number(new URLSearchParams(location.search).get("bench")) || 0, frames: 0, drawMs: 0, start: 0, done: false, station: null,
  frame(now, drawMs) {
    if (!this.station || this.done) return;
    if (!this.start) { this.start = now + BENCH_WARMUP_MS; return; }
    if (now < this.start) return;
    this.frames++; this.drawMs += drawMs;
    if (now - this.start >= BENCH_MS) {
      this.done = true;
      const fps = (this.frames / ((now - this.start) / 1000)).toFixed(1), draw = (this.drawMs / this.frames).toFixed(2);
      const line = `BENCH: ${this.n} BLOCKS, ${fps} FPS, ${draw} MS DRAW/FRAME`;
      console.log(line); toast(line);
      window.__bench = { n: this.n, fps: Number(fps), drawMs: Number(draw), frames: this.frames };
    }
  },
};
export function buildBench() {
  const kinds = ["box", "slope", "corner", "inner"], profiles = ["straight", "convex", "concave"], dirs = ["N", "E", "S", "W"], corners = ["NE", "SE", "SW", "NW"], colors = [C.LAV, C.CYAN, C.PEACH, C.PINK];
  const side = Math.ceil(Math.sqrt(bench.n / 3)), pieces = [];
  for (let i = 0; i < bench.n; i++) {
    const kind = kinds[i % 4], z = Math.floor(i / (side * side)), r = i % (side * side), x = (r % side) - side / 2, y = Math.floor(r / side) - side / 2;
    pieces.push({ kind, dir: kind === "slope" ? dirs[i % 4] : kind === "box" ? "" : corners[i % 4], profile: profiles[Math.floor(i / 4) % 3], x, y, z, w: 1, d: 1, h: 1, color: colors[i % 4] });
  }
  bench.station = view.solid(); bench.station.set(pieces);
  const span = extent() * 0.3, s = span / side, gap = cell(840);
  bench.station.group.position.set(cell(state.sector.rim.x) + gap + span / 2, cell(state.sector.rim.y) + gap + span / 2, 0); bench.station.group.scale.setScalar(s);
  ascii.toast.set([`BENCH: ${bench.n} BLOCKS, MEASURING`]);
}

// ---- telemetry, Landroid's catalog format ----

// Items carry their symbol (plan 37; blocks and machines have none), drawn as a tile in the family's
// colour. A symbol rides in a line as an item mark (ascii.js) and becomes its tile when the console is written.
const ITEM_ORDER = new Map(ITEMS.map((i, k) => [i.name, k]));
// A line as runs for the system's grid: text in lavender, upper-cased, each item mark as its tile. The
// region clips each line with an ellipsis instead of running into the other corner.
const consoleLines = (lines) => lines.map((l) => markedRuns(l, "accent", true));
const fmtU = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));

function viewName() {
  if (pilotOn) return "PILOT";
  const e = levelElevationShown(), dir = "NESW"[compass] + (e === BELOW_ELEVATION ? " BELOW" : elev === null ? "" : e === TILT_ELEVATION ? " TILT" : e === OVERHEAD_ELEVATION ? " TOP" : "");
  if (focus.kind === "structure") { const s = structure(focus.id); return `STRUCTURE ${s ? s.name : focus.id} ${dir}${editing ? " EDIT" : ""}`; }
  if (focus.kind === "ship") { const me = myShip(); return `SHIP ${me ? me.name : ""} ${dir}${editing ? " EDIT" : ""}`; }
  if (focus.kind === "planet" || focus.kind === "surface") return `${focus.kind.toUpperCase()} ${planet(focus.id).name} ${dir}`;
  if (focus.kind === "galaxy") return `GALAXY ${dir}`;
  return `SYSTEM ${dir}`;
}
// Top left and top right carry at most TELEMETRY_LINES lines each (phones first): the place and
// the selection on the left, your ship on the right. Items fold into one line of symbols and counts.
const TELEMETRY_LINES = 5;
function itemsInline(items, max = 4) {
  return Object.entries(items || {}).filter(([, n]) => n > 0).sort(([a], [b]) => (ITEM_ORDER.get(a) ?? 99) - (ITEM_ORDER.get(b) ?? 99))
    .slice(0, max).map(([n, c]) => `${itemMark(n)}${c}`).join(" ");
}
const KMH_PER_UNIT_TICK = (METRES_PER_CELL / CELL_UNITS / SURFACE_TICK) * 3.6;
// Driving with no Wheels (issue 187) says why it is slow in the readout.
function speedLine(me) { return `${Math.round(Math.max(0, me.speed || 0) * KMH_PER_UNIT_TICK)} KM/H ${(shipMass(me) / 1000).toFixed(1)} T${me.mode !== "fly" && wheelCount(me) === 0 ? " NO WHEELS" : ""}`; }
// The compass (issue 192, client/compass.js): on a surface your ship is on, outside build mode, the
// face's north and east as they fall on screen at the ship, and the ship's heading from north.
function drawCompass(me) {
  const sid = shownSurface(), p = sid && planet(sid);
  if (!me || !p || me.surface !== sid || editing || atGalaxy() || !onShownFace(p, me)) { ascii.compass.set([]); return; }
  const w = shipWorld(me), d = 4 * (w.k || 1), o = view.project(w.x, w.y, 0), n = view.project(w.x, w.y - d, 0), e = view.project(w.x + d, w.y, 0);
  if (!o || !n || !e) { ascii.compass.set([]); return; }
  ascii.compass.set(compassLines([n[0] - o[0], n[1] - o[1]], [e[0] - o[0], e[1] - o[1]], predicted(me).heading));
}
export function drawTelemetry(me) {
  drawCompass(me);
  const { sector } = state, pad = (k) => k.padStart(6);
  let lines;
  const fs = editTarget();
  if (atGalaxy()) {
    const g = galaxy(), cur = g.sectors[viewedIndex];
    lines = [`${pad("SECTOR")}: ${cur.name}`, `${pad("CLASS")}: ${cur.cls}`];
    if (galaxySelected !== null && galaxySelected !== viewedIndex) {
      const t = g.sectors[galaxySelected], lane = laneBetween(g, viewedIndex, galaxySelected);
      lines.push(`${pad("TO")}: ${t.name} ${t.cls}`, `${pad("DIST")}: ${lane ? lane[2].toFixed(2) + " LANE" : "NO LANE"}`, `${pad("SEEN")}: ${state.galaxy.visited.includes(t.index) ? "YES" : "NO"}`);
    } else lines.push(`${pad("LANES")}: ${lanesFrom(g, viewedIndex).length}`, `${pad("REGION")}: ${cur.region.toUpperCase()}`);
  } else if (fs && fs.kind === "structure" && isNpcId(fs.id)) {
    lines = npcEntry(state, fs.id, me ? me.name : "");
  } else if (fs) {
    const cap = fs.kind === "ship" ? (fs.structure ? `${totalOf(fs.structure.items)}/${structureCapacity(fs.structure)}` : null) : `${totalOf(fs.items)}/${fs.cap}`;
    lines = [`${pad(fs.kind === "ship" ? "SHIP" : "BASE")}: ${fs.name}`];
    if (editing) lines.push(`${pad("PIECE")}: ${blockOf(pick.block).name}`, `${pad("TOOL")}: ${pick.tool.toUpperCase()} L${pick.layer + 1}${roofOff ? " ROOF OFF" : ""}`, ...(figure.note ? [`${pad("FIGURE")}: ${figure.note}`] : []));
    { const dl = damageLine(fs.pieces, pad); if (dl) lines.splice(1, 0, dl); }
    if (cap) lines.push(`${pad("POOL")}: ${cap} ${itemsInline(fs.kind === "ship" ? fs.structure.items : fs.items, 3)}`);
    // Power reads supply over demand, and SHORT when the demand is not met (issue 185); the store only with a Battery.
    if (fs.power) lines.push(`${pad("POWER")}: ${fmtU(fs.power.supply)}/${fmtU(fs.power.demand)}${fs.power.cap ? ` ${Math.round(fs.power.stored)}/${fs.power.cap}U` : ""}${powerShort(fs.power) ? " SHORT" : ""}`);
    const ms = fs.pieces.filter((q) => q.welded && machineOf(q.block));
    if (ms.length) lines.push(`${pad("MACH")}: ${ms.map((q) => `${machineOf(q.block).name.split(" ").pop().toUpperCase()} ${q.paused ? "PAUSED" : q.dark ? "DARK" : q.batch ? q.batch.out : "IDLE"}`).join(" ")}`);
  } else {
    const chosen = selectedPlanet(me);
    if (chosen) {
      const p = chosen;
      lines = [`${pad("BODY")}: ${p.name}`];
      if (p.explored) { const l = layoutOf(p); lines.push(`${pad("TYPE")}: ${p.type}${p.parent ? ` of ${planetName(p.parent)}` : ""}`, `${pad("ORES")}: ${l.ores.slice(0, 2).map((o) => `${itemMark(o)}${shortOre(knowNow(), o)}`).join(" ")}${extractorAt(state, p.id) ? " EXTRACTOR" : ""}`); }
      // The hazard is named before landing (plan 40).
      const hz = p.explored ? planetHazardLine(p, pad) : null;
      if (hz) lines.push(hz);
    } else lines = [`${pad("STAR")}: ${sector.name}`, `${pad("CLASS")}: ${sector.star.cls}`, `${pad("BODIES")}: ${sector.planets.filter((p) => p.explored).length} / ${sector.planets.length}`];
    if (selection && selection.kind !== "planet") lines.unshift(`${pad("SEL")}: ${selName(state, selection) || selection.kind.toUpperCase()}`);
    // A sample states the figure's range rule, or the sim's reason the figure cannot go now.
    if (selection && selection.kind === "sample" && me) lines.splice(1, 0, `${pad("FETCH")}: ${sampleReason(state, me, selection, seenShown) ?? SAMPLE_RULE}`);
  }
  ascii.catalog.set(consoleLines(lines.slice(0, TELEMETRY_LINES)));
  updateGuide();
  picker.refreshBlocks(); guideWin?.refresh(); refreshPickedControls();
  if (!me) { setQuiet(null); ascii.ship.set([who ? "SHIP: DOCKING..." : "SHIP: NONE"]); if (barChanged(null)) { setStrip(null); setEnterButton(null); } return; }
  // Your ship: where it is, what the autopilot is doing, the cargo, then flight.
  const s = [], nearest = me.surface || me.warp ? null : nearestBody(me), near = nearbyStructure(me);
  const where = me.warp ? "IN THE LANE" : me.pad ? `PAD ${structure(me.pad.structure)?.name ?? ""}` : me.surface ? `${me.mode === "fly" ? "FLYING" : "DRIVING"} ${planetName(me.surface)}` : me.holding ? `HOLD ${planetName(me.holding)}` : nearest && nearest.alt < 10000 ? `ALT ${nearest.alt | 0} ${nearest.name}` : "SPACE";
  s.push(`${me.name}: ${where}`);
  // Plan 61: on a surface, the speed in km/h at 1 m a block (3 m a cell) and the mass in tonnes, unlabelled so it fits a phone's column.
  if (me.surface && !me.warp) s.push(speedLine(me));
  { const hz = shipHazardLine(state, me); if (hz) s.push(hz); const wl = wreckLine(state, me); if (wl) s.push(wl); }
  if (me.warp) { const g = galaxy(); s.push(`TO: ${g.sectors[me.warp.to].name}`, `LEFT: ${Math.max(0, Math.ceil(me.warp.t1 - simNow()))} S`); }
  else if (me.order) { const eta = orderEta(me, me.order); s.push(`TGT: ${targetName(me.order)}`, `${me.order.exe}${me.order.exe === "MINING" ? " " + miningBar(me) : ""}${eta && Number.isFinite(eta) ? ` ${Math.ceil(eta)} S` : ""}${me.queue?.length ? ` +${me.queue.length} QUEUED` : ""}`); }
  if (me.figure) s.push(`FIGURE: ${me.figure.phase.toUpperCase()} ${me.figure.load}`);
  // The cargo and the Data (plan 72, Proposed 11: DATA 120 +25, the second number the unread): on one line where the
  // column holds both, else two; the Data line is always shown, the lines over it giving way.
  { const held = itemsInline(me.items).trim(), data = dataLine(dataOf(state, me), me.unread || 0), both = `${held}  ${data}`, cols = ascii.ship.grid?.cols ?? 0;
    const tail = !held ? [data] : [...both].length <= cols ? [both] : [held, data];
    s.splice(TELEMETRY_LINES - tail.length); s.push(...tail); }
  if (near) s.push(`NEAR: ${near.name}`);
  s.splice(TELEMETRY_LINES);
  ascii.ship.set(consoleLines(s));
  setQuiet(me);
  tradeSheet.update(state, me);
  inventory.update(); // throttled to 5 a second inside; nothing while closed
  setDampingRow(damping(me));
  if (barChanged(me)) { setStrip(me); setEnterButton(me); }
}
// The action bar (plan 44): the eleven actions in a fixed order at every level, each available or
// greyed with the validator's reason as its title; a tap on a greyed one toasts the reason.
const barButtons = new Map([...document.querySelectorAll("#bar [data-act]")].map((b) => [b.dataset.act, b]));
let barState = new Map(), barKey = "";
// The status text at the top corners fades TELEMETRY_MS after your ship is first on screen. It is back while the More
// menu is open, while there is no ship, and while the ship is in a hazard or wrecked, which must be read.
const TELEMETRY_MS = 8000;
let telemetrySince = 0, telemetryQuiet = false;
function setQuiet(me) {
  const now = performance.now();
  if (!me) telemetrySince = 0; else telemetrySince ||= now;
  const quiet = !!me && now - telemetrySince > TELEMETRY_MS && menuOpen !== "more" && !shipHazardLine(state, me) && !wreckLine(state, me);
  if (quiet === telemetryQuiet) return;
  telemetryQuiet = quiet;
  for (const e of [ui.catalog, ui.ship]) e.toggleAttribute("data-faded", quiet);
  placeUnderTelemetry();
}
// The bar shows what the crew can use: Build from the Stone the first block costs, Inventory from the first item held
// by the ship or the crew's bases, Navigate once a step is done or the ship is off the ground. A crew with a step done or a base keeps Build, so spending its Stone hides nothing.
function barGate(me) {
  if (!me || !state) return { go: false, build: false, inventory: false };
  const items = held() ?? {}, any = Object.values(items).some((n) => n > 0), begun = goalsFor(state, me).count > 0 || nearbyStructures(state, me).length > 0;
  return { go: begun || !me.surface || !!me.order || !!me.queue?.length, build: begun || editing || (items.Stone ?? 0) >= blockOf("sensor").cost.Stone, inventory: any || inventory.open };
}
// The two top blocks share the top edge at every width, half the screen each, a line too long for its half cut with an
// ellipsis. What sits under them (the strip, the crew) is placed when either changes size, not every frame (plan 65).
function placeUnderTelemetry() { crewTopAt = null; guideCtl.place(); }
{ const ro = new ResizeObserver(placeUnderTelemetry); ro.observe(ui.catalog); ro.observe(ui.ship); } addEventListener("resize", placeUnderTelemetry);
// seen: the crew's seen cells on the face shown (fog bits from the server), for the sample's reason.
const seenShown = (x, y) => !!surface && surface.shown && surface.fog.seen(x, y);
// landIntent: the moon the last Go named, which Land acts on once the ship holds in its planet's space (#178).
let landIntent = null;
export let lastShipDraw = null; // the drawn pose of your ship, for the shipDraw debug hook
export const setLastShipDraw = (v) => { lastShipDraw = v; };
// The bar's Launch asks a second tap (plan 72, Decision 5a; client/actions.js createLaunch).
const launch = createLaunch();
function barView() { if (myShip()?.surface) landIntent = null; return { selection, editing, pilotOn, seen: seenShown, landIntent, launchArmed: launch.armed(myShip()) }; }
// The bar is interface work, not frame work (plan 65): its actions, the large act and the pair are
// worked out when something they read changes (a state message, the selection, the view, build
// mode, the stick, the roof, the land intent), not every frame.
let barStamp = "", barPrimary = null;
// The body and face the Land action would come down on, lit on the body by the scene (#178).
export let landMark = null;
function barChanged(me) {
  const v = barView(), sel = selection ? `${selection.kind}:${selection.id}:${selection.field ?? ""}:${selection.x ?? ""}:${selection.y ?? ""}` : "";
  const stamp = `${receivedAt}|${me ? me.id : ""}|${sel}|${focus.kind}:${focus.id}|${editing}|${pilotOn}|${roofOff}|${v.landIntent ?? ""}|${!!surface && surface.shown}|${menuOpen}|${renaming}|${viewZoom}|${v.launchArmed}`;
  if (stamp === barStamp) return false;
  barStamp = stamp;
  return true;
}
function setStrip(me) {
  setZoomButtons();
  const acts = state ? barActions(state, me, barView()) : [];
  barPrimary = me && state ? primaryAction(state, me, barView()) : null;
  landMark = me && state ? landMarkOf(state, me, selection, landIntent) : null;
  barState = new Map(acts.map((a) => [a.id, a]));
  const gate = barGate(me);
  $("btnInv").hidden = $("btnInvRow").hidden = !gate.inventory; ui.go.hidden = !gate.go;
  document.body.toggleAttribute("data-noinv", !gate.inventory); // the Guide window's Inventory tab (buildwin.css)
  const key = JSON.stringify([gate.build, ...acts.map((a) => [a.label, a.icon, a.reason, a.on, a.hidden])]);
  if (key === barKey) return;
  barKey = key;
  for (const a of acts) {
    const b = barButtons.get(a.id);
    b.classList.toggle("grey", !!a.reason); b.setAttribute("aria-disabled", String(!!a.reason)); b.classList.toggle("on", !!a.on);
    // Only the menu row's buttons (Edit) are shown by the bar; the strip's are shown by setActions.
    if (b.closest("#menus")) b.hidden = !!a.hidden || (a.id === "edit" && !gate.build);
    b.title = a.reason ? `${a.label}: ${a.reason}` : a.label; b.setAttribute("aria-label", a.label);
    b.querySelector(".ms").textContent = a.icon; b.querySelector(".t").textContent = shortLabel(a.id, a.label);
  }
  if (editing && barState.get("edit")?.reason) go({ type: "edit", on: false });
}
// Runs a bar action, or toasts why it cannot run.
function runAction(id) {
  const me = myShip(); if (!me || !state) return;
  const a = barActions(state, me, barView()).find((b) => b.id === id) || primaryAction(state, me, barView());
  if (!a) return;
  if (a.reason) { toast(a.reason); sound.cue("refuse"); return; }
  // Launch: the first tap arms it and says so; the second sends it through net.send, the one place a launch passes,
  // where startLaunch counts a crew's first down (plan 72 D). No onLaunchConfirmed hook is set, so it is taken once.
  if (id === "descend" && me.surface && a.msg && a.msg.on === false) {
    const r = launch.press(state, me, a, (msg) => net.send(msg));
    // The second tap takes the first's line down: under a count a tap now cancels, so TAP AGAIN must not stand.
    if (r.toast) toast(r.toast); else if (r.confirmed) toast("");
    sound.cue(r.confirmed ? "accept" : "select");
    return;
  }
  sound.cue("accept");
  if (id === "enter") { const s = enterBase(state, me, selection); if (s) goToStructure(s); return; }
  if (id === "edit") { go({ type: "edit", on: !editing }); return; }
  if (id === "pilot") { setPilot(!pilotOn); return; }
  if (!a.msg) return;
  if (a.msg.type === "order" && pilotOn) dropStick();
  net.send(a.msg);
  if (id === "go" && selection?.kind !== "sample") { if (selection) rememberDestination(selection); toast(`GOING TO ${selName(state, selection)}`); }
}
function dropStick() { showStick(null); pilotOn = false; ui.pilot.classList.remove("on"); keys = { left: false, right: false, thrust: false, brake: false }; boost = null; padStick = null; }
// The large contextual button above the bar (plan 43): primaryAction's label; Enter does the same.
let enterLabel = "", enterKey = "";
function setEnterButton(me) {
  const a = me && state ? barPrimary : null;
  setActions();
  const label = a ? a.label : "", icon = a ? a.icon : "", disabled = !!(a && a.reason);
  const key = `${label}|${disabled}`;
  if (key === enterKey) return;
  enterKey = key; enterLabel = label; ui.enter.disabled = disabled;
  if (label) { ui.enter.querySelector(".t").textContent = shortLabel(a.id, label); ui.enter.querySelector(".ms").textContent = icon; ui.enter.setAttribute("aria-label", label); ui.enter.title = label; }
  setActions();
}
// The bottom right: two actions beside the overflow (…). The first is the large act of plan 43
// when it can run; the second the most relevant other action that can run here. Disabled actions
// are not shown; every available one is also in the overflow. While editing they are Delete, Undo and Redo.
const SHORT = { go: "Go", unload: "Unload", enter: "Enter", found: "Found", extractor: "Extract", scoop: "Collect", haul: "Haul", edit: "Edit", pilot: "Pilot", warp: "Fold", editShip: "Ship", trade: "Trade" };
function shortLabel(id, label) { return SHORT[id] ?? String(label).split(" ")[0]; }
// Pilot lives at the bottom of the Navigate menu, not among the actions.
// Go and Haul live in the Navigate menu (buildGoMenu), not here.
const NAV_ACTIONS = ["go", "haul"];
const RELEVANCE = ["unload", "scoop", "descend", "dock", "enter", "extractor", "mode"];
let actionsKey = "";
function actionPair() {
  const me = myShip();
  if (editing) return [ui.del, ui.undo, ui.redo];
  if (!me || !state) return [];
  const prim = barPrimary, out = [];
  if (prim && !prim.reason) out.push(barButtons.has(prim.id) && prim.id !== "edit" && barState.get(prim.id) && !barState.get(prim.id).reason ? barButtons.get(prim.id) : ui.enter);
  const order = pilotOn && me.surface ? ["scoop", ...RELEVANCE] : RELEVANCE;
  for (const id of order) {
    if (out.length >= 2) break;
    const a = barState.get(id), b = barButtons.get(id);
    if (a && !a.reason && b && !out.includes(b) && !(out[0] === ui.enter && prim && prim.id === id)) out.push(b);
  }
  return out;
}
function setActions() {
  const pair = actionPair(), key = pair.map((b) => b.id).join("|");
  for (const b of ui.strip.querySelectorAll(".ib.act")) {
    if (b === ui.more) continue;
    const i = pair.indexOf(b); b.hidden = i < 0; b.style.order = String(i); b.classList.toggle("prim", i === 0 && !editing);
  }
  ui.more.style.order = "9";
  // The bar's Navigate button is lit (filled, flag colour) while an order runs, and its label says the autopilot is on.
  { const me = myShip(), on = !!me && (!!me.order || !!me.queue?.length), label = on ? "Navigate: autopilot on" : "Navigate";
    if (ui.go.getAttribute("aria-label") !== label) { ui.go.classList.toggle("on", on); ui.go.setAttribute("aria-label", label); ui.go.title = label; ui.go.querySelector(".t").textContent = label;
      if (menuOpen === "go") buildGoMenu(); } }
  if (key !== actionsKey) { actionsKey = key; placePanels(); }
  const mk = `${barKey}|${enterKey}|${editing}|${roofOff}|${editing ? (editTarget()?.pieces || []).filter((q) => q.welded && machineOf(q.block)).map((q) => q.id + !!q.paused).join() : ""}`;
  if (menuOpen === "more" && mk !== moreKey) buildMoreMenu();
  if (menuOpen === "computer" && !renaming && computerSheetKey() !== computerKey) buildComputerMenu();
  if (menuOpen === "recipes") { const g = recipeGrid(); if (!g) setMenu(null); else if (recipeKey(state, g.owner, g.q) !== recipesKey) buildRecipeMenu(); }
  if (menuOpen === "inspect") { const g = inspectGrid(); if (!g) setMenu(null); else if (inspectKey(state, g.owner, g.q) !== inspectsKey) buildInspectMenu(); }
  moreKey = mk;
}
let moreKey = "";
// The overflow: every action that can run now, then the uncommon rows.
function buildMoreMenu() {
  const me = myShip(); ui.menuActs.innerHTML = "";
  // key: [code, letter], the shortcut drawn in the row's key column like the static rows' <kbd>, never in the label.
  const row = (icon, label, fn, key) => { const b = document.createElement("button"); b.type = "button"; b.className = "row"; b.setAttribute("role", "menuitem"); b.innerHTML = `<span class="ms">${icon}</span><span class="t"></span>`; b.querySelector(".t").textContent = label; if (key) { const k = document.createElement("kbd"); k.dataset.code = key[0]; k.textContent = key[1]; b.append(k); } b.addEventListener("click", fn); ui.menuActs.append(b); };
  if (me && state) {
    const prim = primaryAction(state, me, barView());
    if (prim && !prim.reason && !barButtons.has(prim.id)) row(prim.icon, prim.label, enter);
    for (const a of barActions(state, me, barView())) if (!a.reason && a.id !== "edit" && a.id !== "pilot" && !NAV_ACTIONS.includes(a.id)) row(a.icon, a.label, () => runAction(a.id));
    // Unstuck (#207): home to the landing site, at rest; shown only when the sim would run it (not in a lane).
    { const u = unstuckAction(state, me); if (!u.reason) row(u.icon, u.label, () => net.send(u.msg)); }
    wreckRows(row, state, me, net.send, toast); // plan 40: Recover, Salvage, Abandon (client/wreck.js)
  }
  // The base's Computer and Ship status at every zoom (plan 59): the base in reach this ship may edit, and your ship.
  { const b = me && state ? buildTarget(state, me) : null; if (b && b.kind === "structure") row("dns", "Computer", () => openComputer(b.id)); }
  if (me) row("dns", "Ship status", () => openShipStatus());
  row("groups", crew.open ? "Close crew" : "Crew", toggleCrew, ["KeyP", "P"]);
  row("forum", "Chat", () => setTimeout(() => crew.openChat()), ["Slash", "/"]);
  // Roof off is in the build window's options menu (2026-11-15), with Show all; O still toggles it.
  // The pause switch (plan 46): while editing, a Pause or Resume row per machine on the edited grid,
  // numbered when a kind repeats, since a menu row works the same on touch, mouse and pad.
  const t = editing ? editTarget() : null;
  if (t) {
    const ms = t.pieces.filter((q) => q.welded && machineOf(q.block)), seen = {};
    for (const q of ms) {
      const name = machineOf(q.block).name, n = ms.filter((p) => p.block === q.block).length > 1 ? ` ${(seen[q.block] = (seen[q.block] || 0) + 1)}` : "";
      row(q.paused ? "play_arrow" : "pause", `${q.paused ? "Resume" : "Pause"} ${name}${n}`, () => net.send({ type: "pause", structure: t.id, id: q.id, on: !q.paused }));
    }
  }
  if (ui.menuActs.childElementCount) { const hr = document.createElement("div"); hr.className = "sep"; ui.menuActs.append(hr); }
  // Jobs at the depot: only show when docked at an NPC base (the depot).
  if (me && state) { const npc = tradeBase(state, me); if (npc) row("assignment", "Jobs at the depot", () => setTimeout(() => setMenu("jobs"))); }
}
// The Computer's panel (plan 50, v1): the base's name, its owner and its machines with their pause
// switches; a switch row keeps the sheet open. Opened from the overflow at a base or by tapping
// the Computer while editing, deferred so the tap that opens it does not also close it. Your ship's
// Cockpit opens the same panel the same ways (the ship's name, its Core and its machines: the Crucible);
// access and drones are base settings, so the ship's panel has neither yet.
// The crew panel's toggle and a ping of the selection (or your ship), plan 23.
function toggleCrew() { crew.toggle(); if (state) crew.update(state, myShipId, (myShip() || {}).sectorIndex); }
function ping() { const m = coop.markOf(selection, myShipId); if (m) { net.send(m); toast(`PING SENT`); } }
let computerFor = null, computerKey = "";
// The recipe picker (plan 64, client/recipes.js): opened for one lab by tapping it while editing, or from its row in the Computer's panel.
let recipesFor = null, recipesKey = "";
function openRecipes(gridId, pieceId) { setTimeout(() => { recipesFor = { grid: gridId, piece: pieceId }; menuOpen = null; setMenu("recipes"); }); }
function recipeGrid() { if (!state || !recipesFor) return null; const owner = recipesFor.grid === myShipId ? myShip() : structure(recipesFor.grid), q = owner?.pieces.find((p) => p.id === recipesFor.piece && p.welded); return owner && q ? { owner, q } : null; }
function buildRecipeMenu() { const g = recipeGrid(); buildRecipePanel($("recipeMenu"), g?.owner, g?.q, { state, me: myShip(), send: (m) => net.send(m), toast }); recipesKey = g ? recipeKey(state, g.owner, g.q) : ""; }
// The inspect panel (issue #184, client/inspect.js): opened by tapping a welded machine outside build mode.
let inspectFor = null, inspectsKey = "";
function openInspect(gridId, pieceId) { setTimeout(() => { inspectFor = { grid: gridId, piece: pieceId }; menuOpen = null; setMenu("inspect"); }); }
function inspectGrid() { if (!state || !inspectFor) return null; const owner = inspectFor.grid === myShipId ? myShip() : structure(inspectFor.grid), q = owner?.pieces.find((p) => p.id === inspectFor.piece && p.welded); return owner && q ? { owner, q } : null; }
function buildInspectMenu() { const g = inspectGrid(); buildInspectPanel($("inspectMenu"), g?.owner, g?.q, { state, me: myShip(), send: (m) => net.send(m), toast, openRecipes }); inspectsKey = g ? inspectKey(state, g.owner, g.q) : ""; }
// The machine under a tap outside build mode: on the base or ship the view frames, else on your ship
// or a base in reach (the ship tier on a surface frames the surface).
function machineAtTap(px, py) {
  if (editing || !state) return null;
  const me = myShip(), grids = [editTarget()];
  if (me && ["ship", "structure", "surface"].includes(focus.kind)) grids.push({ id: me.id, pieces: me.pieces, frame: shipFrame(me) }, ...nearbyStructures(state, me).filter((s) => nearStructure(state, me, s)).map((s) => ({ id: s.id, pieces: s.pieces, frame: structureFrame(s) })));
  for (const t of grids) {
    if (!t?.frame) continue;
    const { hit } = cellsAlong(t, t.frame, px, py), q = hit && t.pieces.find((p) => p.x === hit[0] && p.y === hit[1] && p.z === hit[2]);
    if (q) return inspectable(q) ? { grid: t.id, q } : null;
  }
  return null;
}
function openComputer(id) { if (id === myShipId) { openShipStatus(); return; } setTimeout(() => { computerFor = id; setMenu(menuOpen === "computer" ? null : "computer"); }); }
// The grid the panel shows: a base, or your own ship when computerFor is its id.
function computerGrid() { if (!state || !computerFor) return null; if (computerFor === myShipId) { const me = myShip(); return me ? { ship: true, s: me } : null; } const s = structure(computerFor); return s ? { ship: false, s } : null; }
function computerSheetKey() { const g = computerGrid(); if (g?.ship) return "ship" + g.s.name + g.s.pieces.filter((q) => q.welded && machineOf(q.block)).map((q) => q.id + !!q.paused + !!q.dark + (q.recipes || []).join("+")).join(); const s = g?.s; return s ? s.name + s.by + coreLine(s) + s.pieces.filter((q) => q.welded && machineOf(q.block)).map((q) => q.id + !!q.paused + (q.recipes || []).join("+")).join() + coop.accessKey(s, state) + droneSheetKey(state, s.id) + JSON.stringify(s.items) + JSON.stringify(myShip()?.items ?? null) : ""; }
// The Core's tier (plan 50), and DARK while a higher Core has no Power and the base works at Mk.1.
function coreLine(s) { const c = s.pieces.find((q) => q.welded && isBaseCore(q.block)); return c ? `MK.${builtTier(s)}${c.dark ? " DARK: MACHINES ABOVE MK.1 PAUSED" : ""}` : "NONE"; }
// Short of Power: the grid asked for more than it got this tick, with nothing left in store (issue 185).
function powerShort(p) { return !!p && p.demand > p.supply + 1e-6 && p.stored <= 0; }
// The Core panel's Power row: supply over demand per second, the store with a Battery, SHORT when demand is not met.
function powerLine(s) { const p = s.power; if (!p) return "NONE"; return `${fmtU(p.supply)}/${fmtU(p.demand)} U/S${p.cap ? `, ${Math.round(p.stored)}/${p.cap} U STORED` : ""}${powerShort(p) ? ", SHORT" : ""}`; }
function buildComputerMenu(pane = null) {
  // pane: the inventory's Ship tab, which shows your ship's sheet (2026-11-15); else the Computer's floating panel.
  const panel = pane ?? ui.computerMenu, g = pane ? (myShip() ? { ship: true, s: myShip() } : null) : computerGrid(), s = g?.s; panel.innerHTML = ""; if (!pane) computerKey = computerSheetKey();
  if (!s) return;
  const kv = (label, value) => { const d = document.createElement("div"); d.className = "kv"; d.innerHTML = `<span class="t"></span><span class="v"></span>`; d.querySelector(".t").textContent = label; d.querySelector(".v").textContent = value; panel.append(d); };
  const me = myShip(), mine = g.ship ? s.id === myShipId && !!account : !!me && accessOf(s).owner?.id === me.id;
  if (mine) nameRow(panel, g.ship ? "Ship" : "Base", s.name, (name) => (g.ship ? renameShip(name) : renameStructure(s, name)));
  if (g.ship) { if (!mine) kv("Ship", s.name.toUpperCase()); { const c = s.pieces.find((q) => q.welded && isShipCore(q.block)); kv("Core", c ? `COCKPIT MK.${tierOfCore(c.block)}` : "NONE"); } }
  else { if (!mine) kv("Base", s.name.toUpperCase()); kv("Owner", s.by || "NONE"); kv("Core", coreLine(s)); kv("Power", powerLine(s)); }
  // Research (plan 56): the crew's Data, pooled across its members, and what this ship has read but not yet brought home.
  if (me) { const c = crewOf(state, me.id); if (c) kv("Crew", c.name.toUpperCase()); kv("Data", dataReadout(dataOf(state, me), g.ship ? me.unread || 0 : 0)); if (g.ship && me.unread > 0) kv("", UNREAD_HOW); }
  const hr = document.createElement("div"); hr.className = "sep"; panel.append(hr);
  const ms = s.pieces.filter((q) => q.welded && machineOf(q.block)), seen = {};
  if (!ms.length) { const e = document.createElement("div"); e.className = "empty"; e.textContent = "No machines"; panel.append(e); }
  for (const q of ms) {
    const name = machineOf(q.block).name, n = ms.filter((p) => p.block === q.block).length > 1 ? ` ${(seen[q.block] = (seen[q.block] || 0) + 1)}` : "";
    const b = document.createElement("button"); b.type = "button"; b.className = "row keep"; b.setAttribute("role", "menuitemcheckbox"); b.setAttribute("aria-checked", String(!q.paused));
    b.innerHTML = `<span class="ms">${q.paused ? "play_arrow" : "pause"}</span><span class="t"></span><span class="v"></span>`;
    b.querySelector(".t").textContent = name + n; b.querySelector(".v").textContent = pauseRowText(q);
    b.addEventListener("click", () => net.send({ type: "pause", structure: s.id, id: q.id, on: !q.paused }));
    panel.append(b);
    // A lab's recipes under it (plan 64): what is set on that machine, and the picker for it.
    if (machineOf(q.block).kind === "lab") {
      const r = document.createElement("button"); r.type = "button"; r.className = "row keep sub"; r.setAttribute("role", "menuitem"); r.dataset.recipesOf = q.id;
      r.innerHTML = `<span class="ms">science</span><span class="t"></span><span class="v"></span>`;
      r.querySelector(".t").textContent = `${name + n} recipes`; r.querySelector(".v").textContent = recipesLine(q);
      r.addEventListener("click", () => openRecipes(s.id, q.id));
      panel.append(r);
    }
  }
  if (g.ship) {
    // Abandon (plan 40) lives here, in Ship status, when it can run: a second tap within ABANDON_MS confirms.
    if (s.id !== myShipId || canAbandon(state, me)) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "row"; b.setAttribute("role", "menuitem");
    b.innerHTML = `<span class="ms">eject</span><span class="t"></span>`;
    b.querySelector(".t").textContent = me.loaner ? "Send loaner home" : "Abandon ship";
    b.addEventListener("click", () => {
      if (me.loaner || performance.now() - abandonAsked < ABANDON_MS) { abandonAsked = 0; net.send({ type: "abandon" }); return; }
      abandonAsked = performance.now(); toast("ABANDON: THE COCKPIT IS LOST. CHOOSE IT AGAIN TO WRECK THE SHIP HERE");
    });
    panel.append(b);
    return;
  }
  coop.accessRows(panel, s, myShip(), state, net.send);
  // drones (plan 17): build a drone and set its standing haul order, client/drones.js.
  appendDroneSection(panel, { state, base: s, me: myShip(), send: (m) => net.send(m), t: drawTime(), rebuild: buildComputerMenu });
  // Disassemble (#184): the crew takes the whole base apart into the cargo; a second tap within ABANDON_MS confirms.
  if (me && !canDisassemble(state, me, s)) {
    const sep = document.createElement("div"); sep.className = "sep"; panel.append(sep);
    const b = document.createElement("button"); b.type = "button"; b.className = "row"; b.setAttribute("role", "menuitem");
    b.innerHTML = `<span class="ms">construction</span><span class="t"></span><span class="v"></span>`;
    b.querySelector(".t").textContent = "Disassemble base"; b.querySelector(".v").textContent = `${totalOf(disassemblyYield(s))} ITEMS BACK`;
    b.addEventListener("click", () => {
      if (performance.now() - disassembleAsked < ABANDON_MS) { disassembleAsked = 0; net.send({ type: "disassemble", structure: s.id }); setMenu(null); return; }
      disassembleAsked = performance.now(); toast(`DISASSEMBLE: ${s.name.toUpperCase()} IS TAKEN APART. CHOOSE IT AGAIN TO CONFIRM`);
    });
    panel.append(b);
  }
}
// The name row of your ship or a base you own: a button that turns into a text field; Enter renames, Escape or leaving it cancels.
function nameRow(panel, label, name, rename) {
  const b = document.createElement("button"); b.type = "button"; b.className = "row keep"; b.setAttribute("role", "menuitem");
  b.innerHTML = `<span class="ms">edit</span><span class="t"></span><span class="v"></span>`;
  b.querySelector(".t").textContent = label; b.querySelector(".v").textContent = name.toUpperCase(); b.title = `Rename this ${label.toLowerCase()}`;
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const input = document.createElement("input"); input.className = "rename"; input.value = name; input.maxLength = 20; input.setAttribute("aria-label", `${label} name`);
    input.autocapitalize = "characters"; input.spellcheck = false;
    const done = () => { renaming = false; if (panel === ui.computerMenu) buildComputerMenu(); else { shipPaneKey = ""; inventory.update(true); } };
    input.addEventListener("keydown", (k) => {
      k.stopPropagation();
      if (k.key === "Escape") done();
      if (k.key === "Enter") { const v = input.value.trim(); if (v && v.toUpperCase() !== name.toUpperCase()) rename(v); done(); }
    });
    input.addEventListener("blur", () => { if (renaming) done(); });
    input.addEventListener("click", (k) => k.stopPropagation());
    renaming = true; b.querySelector(".v").replaceWith(input); input.focus(); input.select();
  });
  panel.append(b);
}
let renaming = false;
function renameStructure(s, name) { net.send({ type: "rename", structure: s.id, name }); }
// Your ship's name is your handle: renaming it changes the handle on the account (every world), and
// the world is told to read it again, so this world's ship takes it now and the others on their next connect.
async function renameShip(name) {
  const r = await putHandle(name).catch(() => null);
  if (!r || !r.ok) { toast(r?.data?.error || "RENAME FAILED"); return; }
  if (account) account.handle = r.data.handle;
  toast(`SHIP RENAMED ${r.data.handle}`);
  net.send({ type: "handle" });
}
function setDampingRow() {
  if (settingsOpen) refreshSettings();
}

// Progress toward the next ore while mining, from the sim's accumulator (0 to 1): MINING [###  ]. The
// sim resets it on reaching 1, so a cell lights as its fifth begins (ceil) and the bar is full for the last fifth.
const MINING_BAR_CELLS = 5;
function miningBar(me) { const n = Math.min(MINING_BAR_CELLS, Math.ceil((me.mining || 0) * MINING_BAR_CELLS)); return `[${"#".repeat(n)}${" ".repeat(MINING_BAR_CELLS - n)}]`; }
function damping(ship) { return ship.damping !== false; }
function planetName(id) { const p = planet(id); return p ? p.name : id; }
function targetName(order) { if (order.kind === "follow") return `FOLLOW ${(state.ships.find((s) => s.id === order.target)?.name ?? "").toUpperCase()}`; if (order.kind === "clear") return order.cell ? `ROCK ${order.cell[0]},${order.cell[1]}` : "ROCK"; if (order.kind === "move") return order.cell ? `${planetName(order.target)} ${order.cell[0]},${order.cell[1]}` : planetName(order.target); if (order.kind === "warp") return `FOLD ${galaxy().sectors[Number(order.target)]?.name ?? order.target}`; const s = order.kind === "haul" ? structure(order.target) : null; if (s) return s.name; return order.target ? (order.field !== null && order.field !== undefined ? fieldName(state, order.target, order.field, order.face ?? shownFace(planet(order.target))) : planetName(order.target)) : ""; }
// The target's position now: a planet (or its ore field) for go, build, scoop and return; for a
// haul, its base (on the ship's own surface) or the base's planet.
function orderTarget(me, order) {
  if (order.kind === "warp") return warpEdge(state, me, Number(order.target));
  if (order.kind === "move") return order.cell ? { x: (order.cell[0] + 0.5) * CELL_UNITS, y: (order.cell[1] + 0.5) * CELL_UNITS } : null;
  const base = order.kind === "haul" ? structure(order.target) : null;
  if (base) {
    if (base.plane === "surface" && me.surface === base.planet) return { x: (base.x + gridCells(base) / 2) * CELL_UNITS, y: (base.y + gridCells(base) / 2) * CELL_UNITS };
    const p = planet(base.planet); return p ? planetAt(p, state.t).pos : null;
  }
  if (order.target) {
    const p = planet(order.target); if (!p) return null;
    if (me.surface === p.id && order.kind === "scoop") { const f = layoutOf(p).fields[order.field ?? -1]; return f ? { x: (f.x + 0.5) * CELL_UNITS, y: (f.y + 0.5) * CELL_UNITS } : null; }
    return planetAt(p, state.t).pos;
  }
  return null;
}
function orderEta(me, order) {
  const to = orderTarget(me, order); if (!to) return null;
  const dx = to.x - me.x, dy = to.y - me.y, dist = Math.hypot(dx, dy);
  if (dist < 1) return 0;
  return flightEta(dist, (me.vx * dx + me.vy * dy) / dist, shipAccel(state, me));
}
// The one planet the label, the telemetry and the zoom menu's rows all mean (view-state.js).
export function selectedPlanet() { return state ? VS.selectedPlanet(viewCtx()) : null; }
// The one structure the map labels: the focused one, else the nearest to the ship among those
// drawn (space structures, and those on the shown surface), else none.
export function selectedStructure(me, onSurface) {
  const shown = state.structures.filter((s) => sectorIndexOfStructure(state, s) === viewedIndex && (s.plane === "space" || (onSurface && onSurface.id === s.planet && onShownFace(planet(s.planet), s))));
  if (focus.kind === "structure") { const s = shown.find((s) => s.id === focus.id); if (s) return s; }
  if (me) {
    const w = shipWorld(me);
    let best = null, bd = Infinity;
    for (const s of shown) { const f = structureFrame(s), d = Math.hypot(f.ox + (f.n / 2) * f.step - w.x, f.oy + (f.n / 2) * f.step - w.y); if (d < bd) { bd = d; best = s; } }
    if (best) return best;
  }
  return null;
}
export const ZONE_NEAR = 2;
export function nearestPlanetTo(me) {
  let best = null, bd = Infinity;
  for (const p of state.sector.planets) { const { pos } = planetAt(p, state.t); const d = Math.hypot(pos.x - me.x, pos.y - me.y) / spaceRadius(p); if (d < bd) { bd = d; best = p; } }
  return best;
}
function nearestBody(me) {
  let best = null;
  for (const p of state.sector.planets) {
    const { pos } = planetAt(p, state.t), alt = Math.hypot(pos.x - me.x, pos.y - me.y) - p.radius;
    if (!best || alt < best.alt) best = { id: p.id, name: p.name, alt };
  }
  return best;
}

// ---- input ----

// The height a ship is picked at: on the ground on a surface, where a cell is a few hundredths of a unit and the
// 0.2 that suits a ship in space put the point a third of the screen above the ship in a tilted view.
const shipPickZ = (ship) => (ship.surface ? 0 : 0.2);
function pick3(px, py) {
  if (!state) return null;
  const now = drawTime(), hits = [], sid = shownSurface();
  // A point behind the camera (a body or a station below the horizon, seen from a surface) has no
  // place on the screen: its pick radius came out in the billions of pixels and it took every tap
  // on the ground (found with plan 63's queue). Its distance is NaN, so it is never in reach.
  const screen = (x, y, z) => { const q = view.project(x, y, z); return q[2] > 1 || q[2] < -1 ? [NaN, NaN, q[2]] : q; }, wppAt = (x, y, z) => view.worldPerPixelAt(x, y, z);
  if (atGalaxy()) {
    // At the galaxy level: the sectors and the ships' marks.
    for (const ship of state.ships) { const w = galaxyShipPos(ship), q = screen(w.x, w.y, 0.2); hits.push({ kind: "ship", id: ship.id, d: Math.hypot(q[0] - px, q[1] - py), r: 14 }); }
    for (const s of galaxy().sectors) { const p = galaxyPos(s.index), q = screen(p.x, p.y, 0); hits.push({ kind: "sector", id: s.index, d: Math.hypot(q[0] - px, q[1] - py), r: 18 }); }
    const near = hits.filter((h) => h.d < h.r).sort((a, b) => a.d - b.d);
    return near[0] || null;
  }
  for (const ship of state.ships) { if (!inShownSector(ship) || (ship.surface && (ship.surface !== sid || !onShownFace(planet(sid), ship)))) continue; const w = shipWorld(ship), q = screen(w.x, w.y, shipPickZ(ship)); hits.push({ kind: "ship", id: ship.id, d: Math.hypot(q[0] - px, q[1] - py), r: 18 }); }
  for (const o of state.ore) { if (sid === o.planet || !planet(o.planet)) continue; const at = orePos(state, o, now); if (!at) continue; const q = screen(cell(at.pos.x), cell(at.pos.y), 0); hits.push({ kind: "ore", id: o.planet, d: Math.hypot(q[0] - px, q[1] - py), r: 12 }); }
  for (const p of [...state.sector.planets, ...moonsOf(state.sector)]) { if (sid === p.id) continue; const at = drawn.at.get(p.id), { pos } = planetAt(p, now), cx = at ? at.cx : cell(pos.x), cy = at ? at.cy : cell(pos.y), R = drawn.planets.get(p.id) ?? bodyRadius(p.radius, wppAt(cx, cy, 0)), q = screen(cx, cy, 0); hits.push({ kind: "planet", id: p.id, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(16, (R / wppAt(cx, cy, R)) * 0.8) }); }
  if (sid) {
    const p = planet(sid), f = surfaceFrame(p), left = (state.surfaces[surfaceKeyOf(p)] || {}).fields;
    // Rock under the pointer (plan 54): the builder clears it. It loses to anything else in reach.
    const g = view.pickPlane(px, py, 0), rock = rockCellAt(px, py);
    if (rock) hits.push({ kind: "rock", id: p.id, x: rock.x, y: rock.y, d: 13, r: 14 });
    // A field is picked only where it is drawn and tapped: with ore left, seen by the crew, and the tap on
    // the field's own disc (tap.js; #174). A field in fog or beside the tap took a double-click on empty
    // ground and sent the ship to it. A field whose ore the crew scanned this face for shows too (plan 47, 2026-11-15).
    const scanned = myShip() ? scannedOres(state, myShip(), p, shownFace(p)) : [];
    f.layout.fields.forEach((fd, i) => { if ((left && left[i] <= 0) || !(scanned.includes(fd.ore) || surface?.fog?.seen(fd.x, fd.y)) || !g || !onField(fd, (g.x - f.ox) / f.k, (g.y - f.oy) / f.k)) return; const x = f.ox + (fd.x + 0.5) * f.k, y = f.oy + (fd.y + 0.5) * f.k, q = screen(x, y, 0); hits.push({ kind: "field", id: p.id, field: i, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(14, (fd.r * f.k) / wppAt(x, y, 0)) }); });
    // Samples standing where the crew has seen (plan 56); a tap on the lozenge beats the field round it.
    const face = shownFace(p);
    for (const q of samplesFor(state, p, face)) { if (!q.up || !surface?.fog?.seen(q.x, q.y)) continue; const x = f.ox + (q.x + 0.5) * f.k, y = f.oy + (q.y + 0.5) * f.k, s = screen(x, y, 0); hits.push({ kind: "sample", id: p.id, face, x: q.x, y: q.y, d: Math.hypot(s[0] - px, s[1] - py) * 0.5, r: 7 }); }
  }
  for (const s of state.structures) {
    if ((s.plane === "surface" && (s.planet !== sid || !onShownFace(planet(sid), s))) || sectorIndexOfStructure(state, s) !== viewedIndex) continue;
    const f = structureFrame(s), cx = f.ox + (f.n / 2) * f.step, cy = f.oy + (f.n / 2) * f.step, size = (s.plane === "surface" ? 2 * baseRadius(s) : f.n) * f.step;
    const q = screen(cx, cy, size * 0.3); hits.push({ kind: "structure", id: s.id, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(18, (size / wppAt(cx, cy, size * 0.3)) * 0.6) });
  }
  const inRange = hits.filter((h) => h.d < h.r).sort((a, b) => a.d - b.d);
  return inRange[0] || null;
}

// The edge markers (plan 71, client/markers.js): the crew's bases, crewmates and the guide's target, when off screen.
// The guide's target is the nearest known bed of the first thing the next step needs that has one on this face.
let guideAimState = null, guideAim = null;
export function guideTarget() {
  if (state === guideAimState) return guideAim;
  guideAimState = state; guideAim = null;
  const g = guide(), me = myShip();
  if (!g || !me || !me.surface) return null;
  const face = me.face ?? homeFace(planet(me.surface)), a = g.act ?? {};
  // A journey to a base: the base, when it stands on this face.
  if (a.to) {
    const s = structure(a.to);
    if (s && s.plane === "surface" && s.planet === me.surface && (s.face ?? homeFace(planet(me.surface))) === face) { const c = baseCentre(s); guideAim = { sel: { kind: "structure", id: s.id, field: null }, name: s.name, id: me.surface, face, x: c[0] - 0.5, y: c[1] - 0.5 }; }
    return guideAim;
  }
  if (a.item === "Sample") {
    const sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS, far = (q) => Math.hypot(q.x - sx, q.y - sy);
    const q = samplesFor(state, planet(me.surface), face).filter((e) => e.up && seenShown(e.x, e.y)).sort((m, n) => far(m) - far(n))[0];
    if (q) guideAim = { sel: { kind: "sample", id: me.surface, face, field: null, x: q.x, y: q.y }, name: "Sample", id: me.surface, face, x: q.x, y: q.y };
    return guideAim;
  }
  // The thing the act asks for first, then the rest of what the step is short of.
  for (const k of a.kind === "collect" && a.item ? [a.item, ...g.items] : g.items) { const { best } = nearestBed(k); if (best && best.here) { guideAim = { sel: best.sel, name: itemName(bedOf(k) ?? k, { plain: true }), id: best.p.id, face: me.face ?? homeFace(best.p), x: best.x, y: best.y }; break; } }
  return guideAim;
}
initMarkers({
  state: () => state, viewedIndex: () => viewedIndex, guideTarget, selection: () => selection, editing: () => editing,
  select: (sel) => { setSelection(sel); sound.cue("select"); },
  scene: { view, myShip, planet, shownSurface, shownFace, surfaceFrame, structureFrame, shipWorld, inShownSector, onShownFace, atGalaxy },
});
// A face's range is a wall nobody explained (plans 54, 55; plan 71): the first time your vehicle is held by one,
// one line says what crosses it. Once per browser.
const RANGE_TOLD_KEY = "exo.told.range";
let rangeTold = !!localStorage.getItem(RANGE_TOLD_KEY);
function tellRange(me) {
  if (rangeTold || !me || !me.surface || me.warp) return;
  const p = planet(me.surface); if (!p) return;
  const L = layoutOf(p, me.face ?? homeFace(p));
  let stops = null;
  if (!stoppedByRange(me, (x, y) => L.ground(x, y), (x, y) => (stops ??= shipBlockedAt(state, me, p))(x, y), CELL_UNITS)) return;
  rangeTold = true; localStorage.setItem(RANGE_TOLD_KEY, "1");
  toast(RANGE_LINE);
}
// What a mouse resting at a screen point is over (plan 71, client/pointer.js): the selection a click there would
// make, and its name as the telemetry's SEL line writes it. A field is named on the face shown.
function hoverPick(px, py) {
  const hit = pick3(px, py);
  if (!hit) return null;
  const sel = selectionOf(hit), p = sel.kind === "field" ? planet(sel.id) : null;
  return { sel, name: upper(selName(state, p ? { ...sel, face: shownFace(p) } : sel) || "") };
}
// A tap selects (plan 44), at every level; empty space clears the selection.
// A second tap on the selection runs Go, or Enter for a base in reach, else steps the view in.
function selectionOf(hit) { return hit.kind === "rock" ? { kind: "rock", id: hit.id, field: null, x: hit.x, y: hit.y } : hit.kind === "sample" ? { kind: "sample", id: hit.id, face: hit.face, field: null, x: hit.x, y: hit.y } : { kind: hit.kind, id: hit.id, field: hit.field ?? null }; }
function sameSelection(a, b) { return !!a && !!b && a.kind === b.kind && a.id === b.id && (a.field ?? null) === (b.field ?? null) && a.x === b.x && a.y === b.y; }
function setSelection(sel) { selection = sel; galaxySelected = sel && sel.kind === "sector" ? sel.id : null; barKey = ""; barStamp = ""; if (sel && (sel.kind === "field" || sel.kind === "planet")) rememberRecent(sel); }
// The rock pile drawn under a screen point (plan 63): the pointer's ray marched down through the
// piles' heights, top first, so the first sample inside a pile is the pile the ray meets. Picking
// at the ground plane landed a cell behind a tall pile at an angle; the old one-cell slop on the
// second tap made up for it and ate taps on the neighbouring rock.
const ROCK_PICK_TOP = 3, ROCK_PICK_STEP = 0.125;
function rockCellAt(px, py) {
  const sid = shownSurface(), p = sid && planet(sid);
  if (!p || !state) return null;
  const f = surfaceFrame(p), cleared = new Set(state.surfaces[surfaceKeyOf(p)]?.cleared ?? []);
  for (let h = ROCK_PICK_TOP; h >= 0; h -= ROCK_PICK_STEP) {
    const g = view.pickPlane(px, py, h * f.k); if (!g) continue;
    const x = Math.floor((g.x - f.ox) / f.k), y = Math.floor((g.y - f.oy) / f.k);
    if (f.layout.ground(x, y) === ROCK && !cleared.has(y * f.layout.side + x) && groundTop(p, x, y) >= h && surface?.fog?.seen(x, y)) return { id: p.id, x, y };
  }
  return null;
}
// The surface cell under a screen point on the face shown, or null.
function groundCellAt(px, py) {
  const sid = shownSurface(), p = sid && planet(sid), g = p && view.pickPlane(px, py, 0);
  if (!g) return null;
  const f = surfaceFrame(p), fx = (g.x - f.ox) / f.k, fy = (g.y - f.oy) / f.k;
  return { id: p.id, x: Math.floor(fx), y: Math.floor(fy), fx, fy };
}
// A double-click (two taps within DOUBLE_TAP_MS and TAP_SLOP_PX) on open ground of the surface your
// ship is on drives it to that cell (the move order); on anything else the second tap does what it did.
const DOUBLE_TAP_MS = 400;
let lastTap = null;
function moveCellAt(px, py) {
  const me = myShip(), c = groundCellAt(px, py);
  if (!me || !c || me.surface !== c.id || shownFace(planet(c.id)) !== (me.face ?? homeFace(planet(c.id)))) return null;
  return c;
}
// A point past the edge of your face, where the faces across it fall away (issue 192): the cell of the
// face across the nearest edge it maps to (the crossing's own map, sim/surface.ts acrossEdge), or null.
function acrossCellAt(px, py) {
  const me = myShip(), c = groundCellAt(px, py), p = c && planet(c.id);
  if (!me || !c || me.surface !== c.id || shownFace(p) !== (me.face ?? homeFace(p))) return null;
  const L = layoutOf(p), sx = Math.floor(c.fx), sy = Math.floor(c.fy);
  if (sx >= 0 && sy >= 0 && sx < L.side && sy < L.side && L.ground(sx, sy) !== OFF_FACE) return null;
  const r = acrossEdge(state.sector.seed, p, L, faceEdgeNear(L, c.fx, c.fy).k, c.fx, c.fy, 0);
  const x = Math.max(0, Math.min(r.layout.side - 1, Math.floor(r.x))), y = Math.max(0, Math.min(r.layout.side - 1, Math.floor(r.y)));
  return { id: c.id, x, y, face: r.face };
}
// mods (plan 63): shift, the pointer's Shift; downAt, when the press began. A double-tap is two
// presses under DOUBLE_TAP_MS apart, so holding the second (HOLD_MS, the touch Shift) keeps it one.
function tap(px, py, mods = {}) {
  const now = performance.now(), at = mods.downAt ?? now, double = !!lastTap && at - lastTap.t < DOUBLE_TAP_MS && Math.hypot(px - lastTap.x, py - lastTap.y) < TAP_SLOP_PX;
  lastTap = double ? null : { t: at, x: px, y: py };
  const queue = appends({ shift: !!mods.shift || !!keys.fast, heldMs: now - at });
  if (double && !editing) {
    const hit = pick3(px, py), me = myShip();
    // The target decides the order (plan 63): a rock, another ship and, with Shift, anything orderable;
    // a plain double-click on a field, a base or a planet keeps the second tap's Go below.
    const o = hit ? orderForHit(hit.kind === "field" ? { ...hit, face: shownFace(planet(hit.id)) } : hit, myShipId) : null;
    if (o && me && (queue || o.kind === "clear" || o.kind === "follow")) { setSelection(selectionOf(hit)); sendOrder(o, queue); return; }
    if (!hit) {
      const c = moveCellAt(px, py) ?? acrossCellAt(px, py);
      if (c && me) {
        const why = queue ? null : canMove(state, me, c.x, c.y, c.face ?? null);
        if (why) { toast(why); return; }
        sendOrder({ kind: "move", x: c.x, y: c.y, ...(c.face != null ? { face: c.face } : {}) }, queue);
        return;
      }
    }
  }
  // A second tap on the selected rock harvests it (plans 54 and 63): on that cell only, so a tap
  // on the rock beside it selects that one.
  if (selection && selection.kind === "rock") {
    const c = rockCellAt(px, py);
    if (isRockSecondTap(selection, c)) { if (myShip()) sendOrder({ kind: "clear", x: c.x, y: c.y }, queue); return; }
  }
  // A second tap on the selected sample sends the figure for it (plan 56); the server refuses by
  // name (out of range, not seen, the figure out). It never falls through to a field or a move.
  if (selection && selection.kind === "sample") {
    const c = groundCellAt(px, py), me = myShip();
    if (c && c.id === selection.id && Math.abs(c.x - selection.x) <= 1 && Math.abs(c.y - selection.y) <= 1) { if (me) { net.send({ type: "sample", x: selection.x, y: selection.y }); sound.cue("accept"); } return; }
  }
  { const m = machineAtTap(px, py); if (m) { openInspect(m.grid, m.q.id); sound.cue("select"); return; } }
  const hit = pick3(px, py);
  if (!hit) { setSelection(null); return; }
  const sel = selectionOf(hit);
  if (!sameSelection(sel, selection)) { setSelection(sel); sound.cue("select"); return; }
  const me = myShip();
  const base = sel.kind === "structure" && me ? enterBase(state, me, sel) : null;
  if (base && nearStructure(state, me, base) && VS.onPath({ state, me }, { kind: "structure", id: base.id })) { goToStructure(base); return; }
  const go = me && sel.kind !== "ship" ? canGo(state, me, sel) : "SELECT A PLANET, BASE OR FIELD";
  if (!go) { runAction("go"); return; }
  if (sel.kind === "sector") { if (sel.id === viewedIndex) setFocus({ kind: "system", id: null }); else toast(go); return; }
  if (sel.kind === "ship") { if (sel.id === myShipId) zoomToShip(); return; }
  if (sel.kind === "planet" && planet(sel.id)?.parent) { const why = me ? canLand(state, me, sel.id) : "NO SHIP YET"; if (why) toast(why); else runAction("descend"); return; }
  if (sel.kind === "planet") setFocus(focus.kind === "planet" && focus.id === sel.id ? { kind: "surface", id: sel.id } : { kind: "planet", id: sel.id });
  else if (sel.kind === "structure") setFocus({ kind: "structure", id: sel.id });
  else if (sel.kind === "ore") setFocus({ kind: "planet", id: sel.id });
  else toast(go);
}
// A second tap on your ship: from the system level, to where it is; from any closer level, to the ship level.
function zoomToShip() {
  const me = myShip(); if (!me) return;
  if (focus.kind !== "system") { goToShipLevel(); return; }
  if (me.surface) setFocus({ kind: "surface", id: me.surface });
  else if (me.holding) setFocus({ kind: "planet", id: me.holding });
}
function order(hit, queue = false) {
  if (hit.kind === "sector") { warpTo(hit.id); return; }
  const q = queue ? { queue: true } : {};
  if (hit.kind === "planet") net.send({ type: "order", kind: "go", target: hit.id, ...q });
  else if (hit.kind === "ore") net.send({ type: "order", kind: "scoop", target: hit.id, ...q });
  else if (hit.kind === "field") net.send({ type: "order", kind: "scoop", target: hit.id, field: hit.field, ...(Number.isInteger(hit.face) ? { face: hit.face } : {}), ...q });
  else if (hit.kind === "home") net.send({ type: "order", kind: "return", ...q });
  else return;
  rememberDestination(hit);
}
// The Go menu's recent destinations: the last RECENT_GO fields and planets the ship was sent to or you selected,
// most recent first, kept per world in localStorage; Home (Return, to the home planet's landing site) sits above
// them. The menu lists only what the ship can reach now (canGo), and the fields detected on its face (seen, not
// worked out), nearest first (amended 2026-11-15).
const RECENT_KEY = `exo.go.${worldId}`;
// The fields the ship last entered and the bases it last visited (plan 72, Decision 6a; client/gomenu.js), and the
// fields seen on each face (client/beds.js): kept per world beside the recents, noted on every state message.
const goLists = createGoLists(localStorage, `${RECENT_KEY}.visited`, RECENT_GO), seenFields = createSeenFields(localStorage, `${RECENT_KEY}.seen`);
function noteGo() { const me = myShip(); if (!state || !me) return; seenFields.note(state, me, seenCell); if (goLists.note(state, me) && menuOpen === "go") buildGoMenu(); }
let recentGo = (() => { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY)); return Array.isArray(r) ? r : []; } catch { return []; } })();
function destinationName(hit) { return hit.kind === "home" ? `HOME, ${planetName(homePlanet(state).id)}` : hit.kind === "field" ? fieldName(state, hit.id, hit.field, hit.face ?? (planet(hit.id) ? shownFace(planet(hit.id)) : undefined)) : hit.kind === "ore" ? `ORE AT ${planetName(hit.id)}` : planetName(hit.id); }
function rememberDestination(hit) {
  landIntent = hit.kind === "planet" && planet(hit.id)?.parent ? hit.id : null;
  if (hit.kind === "home") return;
  rememberRecent(hit);
}
function rememberRecent(hit) {
  const entry = { kind: hit.kind, id: hit.id, field: hit.field ?? null, ...(Number.isInteger(hit.face) ? { face: hit.face } : {}) }, key = JSON.stringify(entry);
  recentGo = [entry, ...recentGo.filter((r) => JSON.stringify(r) !== key)].slice(0, RECENT_GO);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recentGo));
}
// The Go menu (client/gomenu.js): its rows are a pure function of the state; this hands the drawing what it reads and calls.
function buildGoMenu() {
  const me = myShip();
  renderGoMenu(ui.goMenu, {
    state, me, recents: recentGo, fields: goLists.fields, bases: goLists.bases, knows, limit: RECENT_GO, selection, pilotOn, galaxy: state ? galaxy() : null, from: me ? me.sectorIndex : viewedIndex,
    acts: me && state ? barActions(state, me, barView()) : [], navActions: NAV_ACTIONS, name: destinationName,
    send: (msg) => net.send(msg), toast, close: () => setMenu(null), run: runAction, navigate: navigateTo, warp: warpTo, dropStick, fast: () => !!keys.fast,
  });
}
// The camera control's zoom pair: greyed at the ends of the stack with the reason.
let zoomKey = "";
function setZoomButtons() {
  const zin = state ? nextIn() : { reason: "NOT CONNECTED" }, zout = state ? nextOut() : { reason: "NOT CONNECTED" };
  const inReason = zin.reason || null, outReason = zout.reason || null;
  const name = levelName(levelOf()), key = `${inReason}|${outReason}|${name}|${atGalaxy()}`;
  if (key === zoomKey) return;
  zoomKey = key;
  canvas.setAttribute("aria-label", `exo*space, the ${name.toLowerCase()} view`);
  camctl.setRotate(!atGalaxy(), "NO ROTATION AT THE GALAXY"); camctl.setZoom({ in: inReason, out: outReason });
}
// Tap to navigate: the order goes to the autopilot, the stick drops, the view stays.
function navigateTo(hit, queue = false) {
  if (hit.kind === "structure") return;
  order(hit, queue);
  if (pilotOn) dropStick();
  toast(queue ? `QUEUED: ${destinationName(hit)}` : `NAVIGATING TO ${destinationName(hit)}`);
}
// An order from a double-click or a second tap (plan 63): plain replaces the queue, queue appends.
function orderLabel(o) {
  if (o.kind === "move") return `MOVE TO ${o.x},${o.y}`;
  if (o.kind === "clear") return `HARVEST ROCK ${o.x},${o.y}`;
  if (o.kind === "follow") return `FOLLOW ${(state.ships.find((s) => s.id === o.target)?.name ?? "SHIP").toUpperCase()}`;
  if (o.kind === "scoop") return o.field !== undefined ? `HARVEST ${destinationName({ kind: "field", id: o.target, field: o.field, face: o.face })}` : `SCOOP AT ${planetName(o.target)}`;
  if (o.kind === "go") return `GO TO ${(structure(o.target)?.name ?? planetName(o.target) ?? "").toUpperCase()}`;
  return o.kind.toUpperCase();
}
function sendOrder(o, queue) {
  const me = myShip();
  if (pilotOn) dropStick();
  net.send({ type: "order", ...o, ...(queue ? { queue: true } : {}) });
  if (queue && me && (me.order || me.queue?.length)) toast(`QUEUED ${(me.order ? 1 : 0) + (me.queue?.length ?? 0) + 1}: ${orderLabel(o)}`);
  else if (o.kind === "follow") toast(orderLabel(o));
}

function touchDrives() { const l = levelOf(); return !editing && !!myShip() && (l === "surface" || l === "base" || l === "ship"); }
// The faint mark of a touch drive: a ring of the full-throttle radius round the touch start and a dot under the finger.
function showStick(p) {
  if (!p) { ui.stick.hidden = true; return; }
  const dx = p.x - p.startX, dy = p.y - p.startY, d = Math.hypot(dx, dy), k = d > BOOST_FULL_PX ? BOOST_FULL_PX / d : 1;
  ui.stick.hidden = false; ui.stick.style.transform = `translate(${p.startX}px, ${p.startY}px)`;
  ui.stick.firstElementChild.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
}
function groundPoint(px, py) { return view.unproject(px, py, 0); }
// The canvas's pointer handlers (a tap, a pan, a boost, the edit drag, the pinch and the wheel) are client/pointer.js
// (plan 71, Settled 4): main.js hands them the state they read and the acts they run.
const pointer = attachPointers(canvas, {
  get state() { return state; }, get editing() { return editing; }, get pilotOn() { return pilotOn; }, get focus() { return focus; }, get view() { return view; },
  get picker() { return picker; }, get history() { return history; }, get tool() { return pick.tool; }, pick: hoverPick,
  get drag() { return place.drag; }, set drag(v) { if (v == null) place.endDrag(); }, get hoverInfo() { return hoverInfo; }, set hoverInfo(v) { hoverInfo = v; },
  releaseGamepad: () => gamepad.release(), ZOOM_EASE_MS,
  deleteAtPoint, placePanels, editPointerDown, editPointerMove, endBoost, showStick, undo: () => undoCtl.drop(), zoomRun, runZoom, touchDrives, setPilot, sendBoost, panBy, levelHalfH, tap,
});
function panBy(from, to) {
  const a = groundPoint(from.x, from.y), b = groundPoint(to.x, to.y);
  if (!a || !b) return;
  pan.x += a.x - b.x; pan.y += a.y - b.y;
}
let lastStickSend = 0;
function sendBoost(p) {
  const a = groundPoint(p.startX, p.startY), b = groundPoint(p.x, p.y);
  if (!a || !b) return;
  const px = Math.hypot(p.x - p.startX, p.y - p.startY);
  boost = { aim: Math.atan2(b.y - a.y, b.x - a.x), thrust: Math.min(1, px / BOOST_FULL_PX) };
  const now = performance.now();
  if (now - lastStickSend > STICK_SEND_MS) { lastStickSend = now; sendStick(); }
}
function endBoost() { boost = null; sendStick(); }

for (const [id, b] of barButtons) b.addEventListener("click", () => runAction(id));

// Log opens Chat on its Log tab (2026-11-15): the away log is Chat's second view.
ui.log.addEventListener("click", () => { const on = !(crew.chatOpen && crew.chatTab === "log"); crew.toggleChat(on, "log"); ui.log.classList.toggle("on", on); });
// The recent chat lines leave the bottom left when their 20 s run out.
{ let had = 0; setInterval(() => { const n = crew.recent(80).length; if (n || had) renderLog(); had = n; }, 1000); }
ui.enter.addEventListener("click", enter);
// M (issue 183): the nearby map, the nearest map tier up from the view (the planet's orbit from its surface); M
// again, while the view is still on that map, returns to where it was. Fly and drive are the action menu's.
let mapReturn = null;
function toggleMap() {
  if (mapReturn && focus.kind === mapReturn.at.kind && (focus.id ?? null) === mapReturn.at.id) {
    const r = mapReturn; mapReturn = null;
    if (go({ type: "focus", focus: { kind: r.kind, id: r.id }, zoom: r.zoom }, { quiet: true })) return;
  }
  const t = VS.mapOut(viewCtx());
  if (t.reason) { toast(t.reason); return; }
  const from = editing && viewBack ? viewBack : { kind: focus.kind, id: focus.id ?? null, zoom: viewZoom };
  if (go({ type: "focus", focus: t.focus, zoom: t.zoom })) mapReturn = { kind: from.kind, id: from.id ?? null, zoom: from.zoom, at: { kind: t.focus.kind, id: t.focus.id ?? null } };
}
ui.roof.addEventListener("click", () => { roofOff = !roofOff; ui.roof.classList.toggle("on", roofOff); });
ui.del.addEventListener("click", () => setTool(pick.tool === "delete" ? "build" : "delete"));
ui.undo.addEventListener("click", undo);
ui.redo.addEventListener("click", redo);

// The three menus bottom left (plan 20): View (the levels), Go (recent destinations and home) and
// More (the uncommon actions); each a popover above its button that closes on a choice, a tap
// outside, or Escape; one open at a time.
// The Computer's sheet shares the overflow's button as its anchor and has no button of its own.
// The depot's job board (plan 34) is a sheet on the overflow's button too, opened from its Jobs row.
// One panel at a time: opening a menu, the inventory, the build window, the trade sheet, Settings or
// the how-to closes every other one. The goals and crew panels stay; they are part of the screen.
function closeOthers(keep) {
  // The inventory, the Guide window and the Go menu leave build mode (plan 72, Decision 3; client/buildside.js).
  if (editing && leavesBuild(keep, menuOpen)) go({ type: "edit", on: false });
  if (keep !== "menu" && menuOpen) setMenu(null);
  if (keep !== "inventory" && inventory.open) inventory.toggle(false);
  if (keep !== "window" && picker.windowOpen) { picker.setWindow(false); placePanels(); }
  if (keep !== "guide" && guideWin?.isOpen) guideWin.toggle(false);
  if (keep !== "trade" && tradeSheet.isOpen) tradeSheet.close();
  if (keep !== "settings" && settingsOpen) setSettings(false);
  if (keep !== "howto" && howto.isOpen) howto.close();
  if (keep !== "crew" && crew.open) crew.toggle(false);
  if (keep !== "chat" && crew.chatOpen) crew.toggleChat(false);
}
function openTrade() { closeOthers("trade"); tradeSheet.open(); }
function openHowTo() { closeOthers("howto"); howto.open(); }
// A line of the log as written: item names the crew has not found are in the script (client/names.js), but a Record
// is a copy in the Common Names, so its text and the line that says it was read are plain (a Record has no first, so
// its own name would never resolve: plan 71, Proposed 9).
function logText(l) { return isRecordLine(l) || /^RECORD READ: /.test(l) ? upper(l) : upper(veil(l)); }
function openIntro() { closeOthers("intro"); intro.open(); }
// The first thing on screen once the first state is in: the introduction in a universe this device has not opened,
// else How to play on a browser's first session. The introduction names the planet the ship stands on, so it waits
// up to three seconds for the ship; a ship that has already climbed a step has played here, on another device.
function firstScreen() {
  const me = myShip();
  if (introPending && !me && performance.now() - firstScreenAt < 3000) return;
  firstScreenAt = 0;
  if (introPending && me && goalsFor(state, me).count > 0) { introPending = false; introSeen(worldId, localStorage); }
  if (introPending) openIntro();
  else if (!localStorage.getItem("exo.howtoSeen")) openHowTo();
}
const MENUS = { go: [ui.go, ui.goMenu, buildGoMenu], more: [ui.more, ui.menu, buildMoreMenu], computer: [ui.more, ui.computerMenu, buildComputerMenu], recipes: [ui.more, $("recipeMenu"), buildRecipeMenu], inspect: [ui.more, $("inspectMenu"), buildInspectMenu], jobs: [ui.more, $("jobsMenu"), buildJobsMenu] };
let jobsSheetKey = "";
function buildJobsMenu() { buildJobs($("jobsMenu"), state, myShip(), net.send); jobsSheetKey = jobsKey(state, myShip()); }
$("jobsMenu").addEventListener("refused", (e) => toast(e.detail));
export let menuOpen = null;
function setMenu(which) {
  menuOpen = which && menuOpen === which ? null : which;
  if (menuOpen) closeOthers("menu");
  for (const [key, [btn, panel, build]] of Object.entries(MENUS)) {
    const on = menuOpen === key, lit = !!menuOpen && MENUS[menuOpen][0] === btn;
    if (on && build) build();
    panel.hidden = !on; btn.classList.toggle("on", lit); btn.setAttribute("aria-expanded", String(lit));
  }
}
for (const [key, [btn, panel]] of Object.entries(MENUS)) {
  if (key !== "computer" && key !== "jobs" && key !== "recipes" && key !== "inspect") btn.addEventListener("click", () => setMenu(menuOpen === "computer" || menuOpen === "jobs" || menuOpen === "recipes" || menuOpen === "inspect" ? null : key));
  panel.addEventListener("click", (e) => { if (e.target.closest(".row") && !e.target.closest(".keep")) setMenu(null); });
}
addEventListener("pointerdown", (e) => {
  if (menuOpen && !MENUS[menuOpen][1].contains(e.target) && !MENUS[menuOpen][0].contains(e.target)) setMenu(null);
  // The window's options menu hangs off the body, outside the window: a tap in it keeps the window (and the menu) open.
  if (picker.windowOpen && !ui.win.contains(e.target) && !$("bwOptMenu")?.contains(e.target) && !ui.picker.contains(e.target) && !$("btnCatalogRow").contains(e.target) && !$("btnInv").contains(e.target)) { picker.setWindow(false); placePanels(); }
});

// Taking the stick changes no view (plan 59): the ship flies from the tier and zoom on screen.
function setPilot(on) {
  // The stick ends the autopilot's orders (the server drops them); say so, or the last order's toast stays up.
  { const me = myShip(); if (on && !pilotOn && me && (me.order || me.queue?.length)) toast("ORDERS CANCELLED"); }
  pilotOn = on; ui.pilot.classList.toggle("on", on);
  keys = { left: false, right: false, thrust: false, brake: false }; boost = null; padStick = null;
  net.send({ type: "pilot", on, turn: 0, thrust: 0 });
}
function toggleDamping() {
  const me = myShip(); if (!me) return;
  const stick = steering === "direct" ? directMessage() : { turn: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), thrust: keys.thrust ? 1 : keys.brake ? -1 : 0 };
  net.send({ type: "pilot", on: pilotOn, ...stick, damping: !damping(me) });
  toast(`DAMPING ${damping(me) ? "OFF" : "ON"}`);
  if (account) putSettings({ damping: !damping(me) });
}

// Keys are physical positions (e.code), so the WASD cluster and the shortcuts sit in the same
// place on every layout; the menu's shortcut tags read the layout's own letter for each position
// through navigator.keyboard where the browser has it, QWERTY's otherwise. With the Edit tool on,
// the stick keys are off, Z is Undo and Shift+Z Redo.
// S is the down arrow, as WASD reads: a brake in Turn steering, the down direction in Direct. C (Collect) is an action, not the stick.
const KEYMAP = { KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyW: "thrust", ArrowUp: "thrust", Space: "thrust", KeyS: "brake", ArrowDown: "brake", ShiftLeft: "fast", ShiftRight: "fast" };
addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code, k = KEYMAP[c];
  // The back-tick drops the debug console (issue #195); its field keeps every key while it is open.
  // In the editor it resets the pick's orientation (plan 42); Shift with it still drops the console there.
  if (c === "Backquote") { e.preventDefault(); if (editing && !e.shiftKey) picker.resetOrient(); else devConsole.toggle(); return; }
  if (c === "F10") { e.preventDefault(); toggleFullscreen(); return; }
  if (settingsOpen) { if (c === "Escape") setSettings(false); return; }
  // Shift alone only changes the stick's speed; it never takes the stick.
  if (k === "fast") { if (!keys.fast) { keys.fast = true; sendStick(); sendShiftBoost(); } }
  else if (k && !editing) { e.preventDefault(); if (!pilotOn) setPilot(true); if (!keys[k]) { keys[k] = true; sendStick(); } }
  // C sends Collect (plan 16): the figure mines the nearest field it can reach.
  if (c === "KeyC" && !editing && !menuOpen) { e.preventDefault(); runAction("scoop"); }
  if (c === "Enter" || c === "NumpadEnter") { if (!menuOpen) enter(); }
  if (c === "Escape") escapeAct();
  if (c === "KeyZ" && editing) { if (e.shiftKey) redo(); else undo(); }
  if (c === "KeyF") { if (editing && picker.canFlip()) picker.flip(); else toggleDamping(); }
  if (c === "KeyL") ui.log.click();
  if (c === "KeyI") inventory.toggle();
  if (c === "KeyK") toggleGuide();
  if (c === "KeyH") howto.toggle();
  if (c === "KeyQ" || c === "KeyE") { if (editing) turnUnderPointer("yaw", c === "KeyE" ? 1 : -1); else rotate(c === "KeyE" ? 1 : -1); }
  if (c === "KeyR" && editing) turnUnderPointer("yaw", 1);
  if (c === "KeyT") toggleTilt();
  if (c === "KeyB" && buildingMode()) setBelow(elev !== BELOW_ELEVATION);
  if (c === "KeyV") runAction("edit");
  if (c === "KeyM") toggleMap();
  if (c === "KeyP") toggleCrew();
  if (c === "Slash") { e.preventDefault(); crew.openChat(); }
  // The miter (the profile) steps on Comma and Period while editing; [ and ] are zoom at every
  // level, the editor included, beside - and = (plan 38: one meaning per key, read by position).
  if (editing) {
    if (c === "KeyO") ui.roof.click();
    // Plan 42's keys: W and S pitch (W tips the top away from the camera), A and D roll (D tips the top to the
    // screen's right), Q and E yaw (R as E). The stick keys are off while editing, so the cluster is free.
    if (c === "KeyA" || c === "KeyD") turnUnderPointer("roll", c === "KeyD" ? 1 : -1);
    if (c === "KeyW" || c === "KeyS") { e.preventDefault(); turnUnderPointer("pitch", c === "KeyW" ? 1 : -1); }
    if (c === "Comma" || c === "Period") picker.stepProfile(c === "Period" ? 1 : -1);
    if (c === "KeyX") setTool(pick.tool === "delete" ? "build" : "delete");
    // Digits 1-3 picked the layer; the layer control is hidden until it works, so they do nothing.
  }
  if (c === "Equal" || c === "NumpadAdd" || c === "BracketRight") zoomIn({ cross: !e.repeat });
  if (c === "Minus" || c === "NumpadSubtract" || c === "BracketLeft") zoomOut({ cross: !e.repeat });
});
addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k && keys[k]) { keys[k] = false; sendStick(); if (k === "fast") sendShiftBoost(); } });
// Shift under the autopilot (issue 192): the sim raises the surface cap while the order runs, for
// PILOT_DEADMAN after each boost message, so it is repeated while held and cleared on release.
let boostSent = false;
function sendShiftBoost() {
  const me = myShip(), on = !!keys.fast && !pilotOn && !!me && !!me.order && !!me.surface;
  if (on || boostSent) net.send({ type: "boost", on });
  boostSent = on;
}
labelShortcuts();
// Escape, and the controller's B: close what is open, else step out one layer.
function escapeAct() { if (howto.isOpen) howto.close(); else if (menuOpen) setMenu(null); else if (inventory.open) inventory.toggle(false); else if (crew.open) crew.toggle(false); else if (crew.chatOpen) crew.toggleChat(false); else if (guideWin.isOpen) guideWin.toggle(false); else if (picker.windowOpen) { picker.setWindow(false); placePanels(); } else if (editing) go({ type: "edit", on: false }); else if (pilotOn) setPilot(false); else go({ type: "escape" }); }
function sendStick() {
  if (!pilotOn) return;
  // fast: Shift held, the surface speed cap raised by FAST_CAP (sim/constants.ts).
  const fast = !!keys.fast;
  const stick = steering === "direct" ? directMessage()
    : boost ? { turn: 0, thrust: boost.thrust, aim: boost.aim }
    : padStick ? { turn: padStick.turn, thrust: padStick.thrust }
    : { turn: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), thrust: keys.thrust ? 1 : keys.brake ? -1 : 0 };
  net.send({ type: "pilot", on: true, ...stick, fast });
  // Driving puts the follow camera back after a tilt or a pan (plan 59 as amended).
  if (stick.turn || stick.thrust) snapFollow();
}
setInterval(() => { if (pilotOn) sendStick(); else if (keys.fast || boostSent) sendShiftBoost(); }, 500);

// ---- Direct steering (steer.js): the input vector as a thrust direction in screen space ----
// The keys and the stick give a screen vector (up is the top of the screen whatever the compass
// view); a drag gives its ground direction already. The ship's heading moves every tick, so the
// turn is recomputed and sent each STICK_SEND_MS while a direction is held.
function screenHeading(ix, iy) {
  const cx = view.width / 2, cy = view.height / 2, a = groundPoint(cx, cy), b = groundPoint(cx + ix * 40, cy - iy * 40);
  return a && b ? Math.atan2(b.y - a.y, b.x - a.x) : null;
}
// What the pilot asks for: a heading and a strength, null when nothing points anywhere.
function directWant() {
  if (boost) return { heading: boost.aim, strength: boost.thrust };
  if (padStick && (padStick.x || padStick.y)) { const h = screenHeading(padStick.x, -padStick.y); return h === null ? null : { heading: h, strength: Math.min(1, Math.hypot(padStick.x, padStick.y)) }; }
  // In Direct steering S and the down arrow are a direction like the others (down the screen), not a brake.
  const ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), iy = (keys.thrust ? 1 : 0) - (keys.brake ? 1 : 0);
  if (!ix && !iy) return null;
  const h = screenHeading(ix, iy); return h === null ? null : { heading: h, strength: 1 };
}
// The ship's turn rate in rad/s: Bolo's brads a tick on a surface, the sim's rate in space.
function turnRateOf(me) { return me.surface ? ((TURN_BRADS / BRADS) * 2 * Math.PI) / SURFACE_TICK : TURN_RATE; }
function directMessage() {
  const me = myShip(), want = directWant();
  if (padStick && !want && padStick.thrust < 0) return { turn: 0, thrust: -1 };
  if (!want || !me) return { turn: 0, thrust: padStick && !want ? Math.max(0, padStick.thrust) : 0 };
  return directStick(predicted(me).heading, want.heading, want.strength, turnRateOf(me));
}
export function trackDirect(now) {
  if (!pilotOn || steering !== "direct" || !state || !directWant() || now - lastStickSend < STICK_SEND_MS) return;
  lastStickSend = now; sendStick();
}
function setSteering(mode) {
  if (!STEERINGS.includes(mode)) return;
  steering = mode; refreshSettings();
  if (account) putSettings({ steering: mode }); else saveSteering(mode);
  if (pilotOn) sendStick();
}

// ---- the Settings dialog: Steering, Damping, the controller, Close ----
let settingsOpen = false;
const agentAccess = createAgentAccess(); // Settings, Agent access (plan 53)
// Open, Settings is a modal (plan 68, EX-3): Tab and Shift+Tab stay inside, Escape closes, the rest
// of the page is inert, and focus goes back to the opener.
let unmodal = null;
function setSettings(on) {
  if (on && unmodal) return;
  const opener = document.activeElement;
  settingsOpen = on; ui.dialog.hidden = !on;
  agentAccess.show(on, !!(account && account.user) && !discord);
  if (on) { closeOthers("settings"); universes.refresh(); refreshSettings(); ui.dlgClose.focus(); unmodal = modal(ui.dialog, { opener, initial: ui.dlgClose, onClose: () => { unmodal = null; if (settingsOpen) setSettings(false); } }); }
  else if (unmodal) { const u = unmodal; unmodal = null; u(); }
}
function refreshSettings() {
  for (const b of ui.dialog.querySelectorAll("[data-steering]")) { const on = b.dataset.steering === steering; b.classList.toggle("on", on); b.querySelector(".ms").textContent = on ? "radio_button_checked" : "radio_button_unchecked"; b.setAttribute("aria-checked", String(on)); }
  const me = myShip(), on = me ? damping(me) : true;
  ui.dlgDamping.classList.toggle("on", on); ui.dlgDamping.querySelector(".ms").textContent = on ? "radio_button_checked" : "radio_button_unchecked"; ui.dlgDamping.setAttribute("aria-checked", String(on));
  ui.dlgPad.textContent = gamepad.pad.connected ? gamepad.pad.id : "none";
  const signedIn = !!(account && account.user);
  ui.dlgSignIn.hidden = signedIn; ui.dlgHandle.hidden = !signedIn; ui.dlgSignOut.hidden = !signedIn || !!discord;
  ui.dlgHandleV.textContent = (account && account.handle) || "";
  // Sound, Music, Ambience and Distance sliders.
  const dist = localStorage.getItem("exo.distance") ?? "0"; ui.dlgDistance.value = dist; ui.dlgDistanceV.textContent = dist;
  const soundVol = localStorage.getItem("exo.sound") ?? "50";
  const musicVol = localStorage.getItem("exo.music") ?? "50";
  ui.dlgSoundVol.value = soundVol; ui.dlgSoundVolV.textContent = soundVol;
  ui.dlgMusicVol.value = musicVol; ui.dlgMusicVolV.textContent = musicVol;
  const amb = localStorage.getItem("exo.ambience") ?? "50"; ui.dlgAmbience.value = amb; ui.dlgAmbienceV.textContent = amb;
  // iOS audio session.
  const hasAudioSession = !!navigator.audioSession;
  ui.dlgSilent.hidden = !hasAudioSession; ui.dlgSilentHead.hidden = !hasAudioSession;
  if (hasAudioSession) { const silent = localStorage.getItem("exo.silent") === "true"; ui.dlgSilent.classList.toggle("on", silent); ui.dlgSilent.querySelector(".ms").textContent = silent ? "radio_button_checked" : "radio_button_unchecked"; ui.dlgSilent.setAttribute("aria-checked", String(silent)); }
}
ui.settings.addEventListener("click", () => setSettings(true));
const feedback = createFeedback({ view });
$("btnFeedback").addEventListener("click", () => feedback.open());
// Inside Discord the channel is the universe, and Discord's proxy reaches only this Worker: no links to
// other universes and no feedback relay. Signing out and Agent access go too (setSettings, refreshSettings).
if (discord) for (const e of [$("btnFeedback"), ...document.querySelectorAll("[data-browser-only]")]) e.hidden = true;

// Sound and Music sliders.
ui.dlgSoundVol.addEventListener("input", () => { ui.dlgSoundVolV.textContent = ui.dlgSoundVol.value; localStorage.setItem("exo.sound", ui.dlgSoundVol.value); sound.setVolumes(); });
ui.dlgMusicVol.addEventListener("input", () => { ui.dlgMusicVolV.textContent = ui.dlgMusicVol.value; localStorage.setItem("exo.music", ui.dlgMusicVol.value); sound.setVolumes(); });
// Distance (plan 66): the music as if from another room. The cues stay close.
ui.dlgDistance.addEventListener("input", () => { ui.dlgDistanceV.textContent = ui.dlgDistance.value; localStorage.setItem("exo.distance", ui.dlgDistance.value); sound.setVolumes(); });
ui.dlgAmbience.addEventListener("input", () => { ui.dlgAmbienceV.textContent = ui.dlgAmbience.value; localStorage.setItem("exo.ambience", ui.dlgAmbience.value); sound.setVolumes(); });
ui.dlgSilent.addEventListener("click", () => { const on = ui.dlgSilent.classList.toggle("on"); ui.dlgSilent.querySelector(".ms").textContent = on ? "radio_button_checked" : "radio_button_unchecked"; ui.dlgSilent.setAttribute("aria-checked", String(on)); localStorage.setItem("exo.silent", String(on)); if (navigator.audioSession) navigator.audioSession.type = on ? "playback" : "ambient"; });

// Fullscreen and install (plan 38). The Fullscreen row shows where the document can go fullscreen
// and the page is not already an installed app (Android Chrome; iOS Safari has no document
// fullscreen and installs from the share sheet). The Install row shows once the browser offers
// the install prompt and sends it on; the manifest asks for the fullscreen display mode.
const installed = () => matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone === true;
function setFullscreenRow() {
  const can = !!document.fullscreenEnabled && !installed();
  ui.fullscreen.hidden = !can;
  const on = !!document.fullscreenElement;
  ui.fullscreen.querySelector(".ms").textContent = on ? "fullscreen_exit" : "fullscreen";
  ui.fullscreen.querySelector(".t").textContent = on ? "Exit fullscreen" : "Fullscreen";
}
// F10 does the same (issue 182): Escape is the browser's own way out of fullscreen and F11 is the browser's on Windows and Linux.
function toggleFullscreen() {
  if (ui.fullscreen.hidden) return;
  setMenu(null);
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
}
ui.fullscreen.addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", setFullscreenRow);
setFullscreenRow();
let installPrompt = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; ui.install.hidden = installed(); });
addEventListener("appinstalled", () => { installPrompt = null; ui.install.hidden = true; setFullscreenRow(); });
ui.install.addEventListener("click", async () => { setSettings(false); if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); installPrompt = null; ui.install.hidden = true; });
ui.dlgClose.addEventListener("click", () => setSettings(false));
ui.dialog.addEventListener("pointerdown", (e) => { if (e.target === ui.dialog) setSettings(false); });
for (const b of ui.dialog.querySelectorAll("[data-steering]")) b.addEventListener("click", () => setSteering(b.dataset.steering));
ui.dlgDamping.addEventListener("click", toggleDamping);
ui.dlgSignIn.addEventListener("click", () => { setSettings(false); gate.show("email", { cancellable: true }); });
ui.dlgHandle.addEventListener("click", () => { setSettings(false); gate.show("handle", { cancellable: true, value: account?.handle || "" }); });
ui.dlgSignOut.addEventListener("click", async () => {
  await signOut().catch(() => null);
  account = null; steering = loadSteering(); setSettings(false);
  who = null; myShipId = null; net.reconnect(); gate.show("email");
});

// How to play from Settings.
ui.dlgHowTo.addEventListener("click", () => openHowTo());
$("dlgIntro").addEventListener("click", () => openIntro());

// Font size (Settings): steps through FONT_SCALES; the row shows the current size.
const fontLabel = () => { ui.dlgFontSizeValV.textContent = sizeLabel(); };
const stepFont = (d) => { const i = FONT_SCALES.indexOf(getFontScale()); setFontScale(FONT_SCALES[Math.max(0, Math.min(FONT_SCALES.length - 1, i + d))]); fontLabel(); view.labelsChanged(); placeUnderTelemetry(); };
ui.dlgFontSizeDec.addEventListener("click", () => stepFont(-1));
ui.dlgFontSizeInc.addEventListener("click", () => stepFont(1));
fontLabel();

// ---- game controllers (plan 38): detection and the flight and drive mapping ----
// Left stick turns and thrusts, the right trigger thrusts, the left brakes, the bumpers step the
// zoom path, A is the large contextual button, B is Escape, Y, Select and Start open the View, Go
// and More menus. The first deflection takes the stick as a key would; a touch on the view hands
// the input back to touch (`release`). The rest of plan 38's mapping is next.
let padStick = null, lastPad = "";
const gamepad = createGamepad({
  onConnect(on, id) { toast(on ? `CONTROLLER: ${id}` : "CONTROLLER DISCONNECTED"); if (!on && padStick) { padStick = null; sendStick(); } if (settingsOpen) refreshSettings(); },
  onPress(i, pad) {
    if (!state) return;
    if (i in DPAD) { if (!pad.turn && !pad.thrust && !pad.rx && !pad.ry) padNavigate(i); return; }
    if (i === BTN.A) { if (padFocus && padFocus.isConnected && shown(padFocus)) padPress(padFocus); else if (settingsOpen) setSettings(false); else if (menuOpen) setMenu(null); else enter(); }
    else if (i === BTN.B) { if (settingsOpen) { setSettings(false); setPadFocus(null); } else if (tradeSheet.isOpen) { tradeSheet.close(); setPadFocus(null); } else if (menuOpen) { const opener = MENUS[menuOpen][0]; setMenu(null); setPadFocus(opener); } else if (inventory.open) { inventory.toggle(false); setPadFocus(null); } else if (picker.windowOpen) { picker.setWindow(false); placePanels(); setPadFocus(null); } else if (guideWin.isOpen) { guideWin.toggle(false); setPadFocus(null); } else if (padFocus) setPadFocus(null); else escapeAct(); }
    else if (i === BTN.RB) zoomIn();
    else if (i === BTN.LB) zoomOut();
    else if (i === BTN.Y) toggleMap();
    else if (i === BTN.SELECT) padMenu("go");
    else if (i === BTN.START) padMenu("more");
  },
});
// The controller's focus ring (plan 38, plan 44's Controller): with the sticks idle, the D-pad's
// left and right move a lit ring through the bottom row (the left buttons, then the right ones in
// their drawn order), up on a menu button opens its menu, and A presses the lit button. In an open
// menu or the Settings dialog the D-pad moves through its rows and B closes it, the ring returning
// to the button that opened it. A greyed button or row is not pressed: its tip shows the reason.
// There is no editor cursor yet, so the D-pad walks the row in edit too; a stick, a touch or the
// mouse clears the ring.
const DPAD = { [BTN.UP]: [0, -1], [BTN.DOWN]: [0, 1], [BTN.LEFT]: [-1, 0], [BTN.RIGHT]: [1, 0] };
let padFocus = null, padIndex = 0;
const shown = (b) => !b.hidden && !b.closest("[hidden]") && b.getClientRects().length > 0;
const greyed = (b) => b.disabled || b.classList.contains("grey") || b.getAttribute("aria-disabled") === "true";
function barRow() {
  const order = (b) => Number(b.style.order) || 0;
  return [...ui.bar.querySelectorAll("#menus .ib"), ...[...ui.strip.querySelectorAll(".ib")].sort((a, b) => order(a) - order(b))].filter(shown);
}
// The panel the D-pad walks: Settings, the trade sheet, an open menu (the Core and jobs sheets are
// menus), the inventory sheet; null for the bottom row. Sheets walk by where their buttons are drawn.
function padPanel() { return settingsOpen ? ui.dialog : tradeSheet.isOpen ? $("trade") : menuOpen ? MENUS[menuOpen][1] : inventory.open ? $("inventory") : picker.windowOpen ? ui.win : guideWin.isOpen ? guideWin.host : null; }
const padSheet = (panel) => panel && (panel.id === "trade" || panel.id === "inventory" || panel === ui.computerMenu || panel.id === "jobsMenu" || panel.id === "recipeMenu");
function setPadFocus(b) {
  if (padFocus) padFocus.classList.remove("padfocus");
  padFocus = b || null;
  if (!padFocus) { hideTip(); return; }
  padFocus.classList.add("padfocus");
  padFocus.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  // The bar's buttons have no captions, so the tip names them; a row names itself, and tips only its reason when greyed.
  if (padFocus.closest("#bar") || greyed(padFocus)) showTip(padFocus); else hideTip();
}
function padNavigate(i) {
  const [dx, dy] = DPAD[i], panel = padPanel();
  if (panel) {
    const items = [...panel.querySelectorAll("button")].filter(shown);
    if (!items.length) return;
    if (padSheet(panel)) {
      // With nothing lit in the sheet, its first item row lights (not the header's chips or Close).
      const at = padFocus && padFocus.isConnected ? items.indexOf(padFocus) : -1, first = items.findIndex((b) => b.closest(".irows, .rows"));
      const k = at < 0 && first >= 0 ? first : nextInDirection(items.map((b) => { const r = b.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }), at, dx, dy);
      if (k >= 0) { padIndex = k; setPadFocus(items[k]); }
      return;
    }
    let k = padFocus && padFocus.isConnected ? items.indexOf(padFocus) : Math.min(padIndex, items.length - 1);
    k = k < 0 ? 0 : Math.max(0, Math.min(items.length - 1, k + (dy || dx)));
    padIndex = k; setPadFocus(items[k]);
    return;
  }
  if (dy < 0 && padFocus && padFocus.getAttribute("aria-haspopup")) { padPress(padFocus); return; }
  if (!dx) return;
  const row = barRow(); if (!row.length) return;
  let k = padFocus ? row.indexOf(padFocus) : -1;
  k = k < 0 ? (dx > 0 ? 0 : row.length - 1) : Math.max(0, Math.min(row.length - 1, k + dx));
  setPadFocus(row[k]);
}
function padPress(b) {
  if (greyed(b)) { showTip(b); hideTip(1500); return; }
  const menu = Object.keys(MENUS).find((k) => MENUS[k][0] === b);
  if (menu) { padMenu(menu); return; }
  const opener = menuOpen ? MENUS[menuOpen][0] : null;
  b.click();
  if (settingsOpen) { padFirst(); return; }
  setPadFocus(opener && !menuOpen ? opener : b.isConnected && shown(b) ? b : null);
}
// Opens a menu from the pad with its first row lit; pressed again, closes it.
function padMenu(which) {
  setMenu(which);
  padIndex = 0;
  if (menuOpen) padFirst(); else setPadFocus(MENUS[which][0]);
}
function padFirst() { padIndex = 0; const panel = padPanel(); setPadFocus(panel ? [...panel.querySelectorAll("button")].filter(shown)[0] ?? null : null);
}
addEventListener("pointerdown", () => { if (padFocus) setPadFocus(null); }, { capture: true });

// The right stick turns and tilts the camera like a drag on the camera control: azimuth and
// elevation follow the deflection while it is held, and the release snaps as the control's drag does.
const STICK_DEG_PER_S = 120;
let stickCam = null, lastStickFrame = 0;
function stickCamera(pad, now) {
  const dt = lastStickFrame ? Math.min((now - lastStickFrame) / 1000, 0.1) : 0; lastStickFrame = now;
  const on = pad.rx !== 0 || pad.ry !== 0;
  if (on && !stickCam) { camctl.handlers.dragStart(); stickCam = { dAz: 0, dEl: 0 }; }
  if (stickCam) {
    stickCam.dAz += pad.rx * STICK_DEG_PER_S * dt; stickCam.dEl += -pad.ry * STICK_DEG_PER_S * dt;
    camctl.handlers.drag(stickCam);
    if (!on) { camctl.handlers.dragEnd(stickCam); stickCam = null; }
  }
}
export function pollGamepad() {
  const pad = gamepad.poll();
  if (!pad.connected || !state) return;
  if (pad.active && (pad.turn || pad.thrust || pad.rx || pad.ry)) { noteInput(); if (padFocus && !padPanel()) setPadFocus(null); }
  stickCamera(pad, performance.now());
  const stick = pad.turn !== 0 || pad.thrust !== 0 ? { turn: pad.turn, thrust: pad.thrust, x: pad.x, y: pad.y } : null;
  const key = stick ? `${stick.turn.toFixed(2)}|${stick.thrust.toFixed(2)}` : "";
  const now = performance.now();
  if (key === lastPad || (stick && padStick && now - lastStickSend < STICK_SEND_MS)) return;
  lastPad = key; lastStickSend = now;
  if (stick && !pilotOn && !editing) setPilot(true);
  padStick = pilotOn ? stick : null;
  sendStick();
}

// The panels stack above the bar and the camera control: the picker row, the large button, then
// the telemetry and the toast; the menus sit above the bar and float over the build toolbar (z-index 7 over its 6,
// 2026-11-15), as the inventory does.
function placePanels() {
  // The camera control is a corner cluster at the top right (plan 71) and takes no room in the bar's row.
  // Every offset is measured in the frame fixed panels are placed in: the bar sits at bottom 0, so its rect's bottom
  // is that frame's height. innerHeight is not used: Safari can report one that differs from the frame its fixed
  // panels use (its toolbars), which put the window's top off the screen (2026-11-15).
  const br = ui.bar.getBoundingClientRect(), vh = Math.round(br.bottom), top = topClear();
  const h = ui.bar.offsetHeight;
  const base = Math.min(h, Math.round(vh / 2));
  // The row sits right above the bar and the camera control; the modifiers stack above it over the current block; the window
  // takes the modifiers' place (they hide while it is open) or, outside editing, sits above the bar alone.
  ui.picker.style.bottom = `${base}px`;
  const rh = ui.picker.hidden ? 0 : ui.picker.offsetHeight;
  const first = ui.picker.querySelector(".pk");
  ui.pickctl.style.bottom = `${base + rh}px`; ui.pickctl.style.left = `${first && !first.hidden ? first.getBoundingClientRect().left : 10}px`;
  const ch = ui.pickctl.hidden ? 0 : ui.pickctl.offsetHeight;
  const ph = rh + ch;
  // The window's top stays under the top-left telemetry and inside the screen at any height: it shrinks (its list
  // scrolls) rather than run off the top.
  ui.win.style.bottom = `${base + rh + 4}px`; ui.win.style.maxHeight = `${Math.max(120, vh - base - rh - 4 - top)}px`;
  logBottom = base + ph + 4; placeRecent(); ui.toast.style.bottom = `${base + ph + 4}px`;
  // A menu stays inside the screen, the landscape phone included (plan 64): its height is what is left above the bar.
  for (const [, panel] of Object.values(MENUS)) { panel.style.bottom = `${h + 4}px`; panel.style.maxHeight = `${Math.max(120, vh - h - 12 - top)}px`; panel.style.boxSizing = "border-box"; }
  // The inventory sheet sits above the camera control and clears the five telemetry lines at the top.
  const inv = $("inventory"); inv.style.bottom = `${base + 4}px`; inv.style.maxHeight = `${Math.max(120, vh - base - 4 - top)}px`;
  // Crew and Chat sit where the inventory does (they never share the screen with it).
  for (const w of [crew.windows.crew.host, crew.windows.chat.host]) { w.style.bottom = `${base + 4}px`; w.style.maxHeight = `${Math.max(120, vh - base - 4 - top)}px`; }
  // The Guide window sits where they do, and in build mode above the build row.
  if (guideWin) { guideWin.host.style.bottom = `${base + rh + 4}px`; guideWin.host.style.maxHeight = `${Math.max(120, vh - base - rh - 4 - top)}px`; }
  fitPanels();
  // A sheet that reaches the camera control (a short phone) covers it: the control hides rather than draw through the sheet.
  const cr = ui.cam.getBoundingClientRect();
  ui.cam.style.visibility = [ui.win, inv, crew.windows.crew.host, crew.windows.chat.host, guideWin?.host].some((e) => {
    if (!e || e.hidden) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && Math.min(r.right, cr.right) - Math.max(r.left, cr.left) > 0 && Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top) > 0;
  }) ? "hidden" : "";
}
// The room a panel rising from the bottom leaves at the top: the safe area and 8 px, and on a screen tall enough the
// two-line top readout too (on a short one a panel may cover it; it is never pushed off the screen).
function topClear() {
  // #catalog sits at var(--sat) in the fixed frame, so its top is where the screen's usable top is.
  const sat = Math.max(0, ui.catalog.getBoundingClientRect().top), vh = ui.bar.getBoundingClientRect().bottom;
  return Math.round(sat + 8 + (vh > 700 ? 40 : 0));
}
// Tips: a button's name, and the reason when it cannot run, centred above it while the pointer
// hovers or a finger is down (touch has no hover), and a moment after the finger lifts. The text is
// the button's title, moved to data-tip so the browser's own tooltip never doubles it.
const tip = $("tip");
let tipFor = null, tipTimer = 0;
function tipText(b) { if (b.title) { b.dataset.tip = b.title; b.removeAttribute("title"); } return b.dataset.tip || b.getAttribute("aria-label") || ""; }
function showTip(b) {
  const text = tipText(b); if (!text || b.hidden) return hideTip();
  clearTimeout(tipTimer); tipFor = b; tip.hidden = false; ascii.tip.set([upper(text)]);
  const r = b.getBoundingClientRect(), w = tip.offsetWidth, x = Math.max(10 + w / 2, Math.min(innerWidth - 10 - w / 2, r.left + r.width / 2));
  // A tip sits above its button; under it for the camera control's, which are at the top of the screen.
  tip.style.left = `${x}px`; tip.style.top = `${b.closest("#cam") ? r.bottom + 4 : r.top - tip.offsetHeight - 8}px`;
}
function hideTip(delay = 0) { clearTimeout(tipTimer); tipTimer = setTimeout(() => { tip.hidden = true; tipFor = null; }, delay); }
function bindTip(b, popup = false) {
  b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") showTip(b); });
  b.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideTip(); });
  b.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") showTip(b); });
  b.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") hideTip(900); });
  b.addEventListener("pointercancel", () => hideTip());
  // A button of the build row or window can be replaced by its own tap, so a click ends its tip at once.
  b.addEventListener("click", () => { if (popup || b.getAttribute("aria-haspopup")) hideTip(); });
}
for (const b of ui.bar.querySelectorAll(".ib")) bindTip(b);
for (const b of ui.cam.querySelectorAll(".cc")) bindTip(b);
camctl.below(ui.ship);
placePanels();
// A panel that rises from the bottom never runs off the top or a side, whatever made its placement stale (a font
// load, the text size, Safari's toolbars): measured after layout, it shrinks so its top clears topClear() (its list
// scrolls) and moves in from a side. A shrink settles in one pass, so the observer does not loop.
function keepInView(el) {
  if (!el || el.hidden || getComputedStyle(el).display === "none") return;
  const r = el.getBoundingClientRect(), vw = ui.bar.getBoundingClientRect().right, room = topClear();
  if (!r.height) return;
  if (r.top < room - 0.5) el.style.maxHeight = `${Math.max(120, Math.floor(r.height - (room - r.top)))}px`;
  if (r.right > vw - 4) el.style.left = `${Math.max(4, r.left - (r.right - (vw - 4)))}px`;
}
function fitPanels() { for (const el of [ui.win, $("inventory"), guideWin?.host, crew.windows.crew.host, crew.windows.chat.host, ...Object.values(MENUS).map(([, p]) => p)]) keepInView(el); }
{ let queued = false; const again = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; placePanels(); }); };
  const ro = new ResizeObserver(again); for (const e of [ui.bar, ui.cam, ui.picker, ui.pickctl, ui.win, $("inventory"), guideWin?.host, crew.windows.crew.host, crew.windows.chat.host]) if (e) ro.observe(e);
  for (const [, p] of Object.values(MENUS)) ro.observe(p); }
window.visualViewport?.addEventListener("resize", () => placePanels());
addEventListener("resize", () => { placePanels(); crew.redraw(); view.resize(); if (state && !view.rig.animating) view.rig.set(levelPose(), { animate: false }); });
requestAnimationFrame(draw);

// Screen positions and camera control for the test drivers (scripts/client-live.mjs, shots); not used by the game.
// __dbg("demo", true): a local-only scene for screenshots, re-applied to every state the server
// sends: the newest player base carries a Solar panel, a Furnace, an Alembic, a Battery and a Refinery with a
// pool to work, ticked by the sim's own Power rule, the Furnace unlocked, and your cargo stocked.
let demo = null;
function demoScene(st) {
  const base = st.structures.filter((s) => !s.id.startsWith("npc-")).at(-1), me = st.ships.find((s) => s.id === myShipId);
  if (!base) return;
  const at = (block, x, y, kind = "cube", extra = {}) => ({ id: `demo-${block}`, x, y, z: 0, kind, dir: "", profile: "straight", color: C.LAV, welded: true, by: "DEMO", block, weldedAt: x + y, ...extra });
  base.pieces.push(at("solar", 0, 0, "flat"), at("furnace", 1, 0), at("alembic", 2, 0), at("battery", 3, 0, "cube", { charge: 40 }), at("refinery", 4, 0));
  base.items = { "Aluminum ore": 14, Clay: 6, "Iron ingot": 4, Carbon: 3, "Aluminum ingot": 5, Ceramic: 2 };
  st.unlocked = ["furnace"];
  if (me) me.items = { "Aluminum ore": 6, Quartz: 3, "Aluminum ingot": 4, Glass: 2 };
  const g = gridsOf(st).find((e) => e.structure === base);
  if (g) for (let k = 0; k < 4; k++) base.power = tickGrid(g.grid, 0.5);
}
window.__dbg = (what, arg) => {
  // Block status (plan 62): produce {owner, piece, item} schedules a production as a state diff would (pulse and
  // tone on the next half beat); pulseLog lists what was scheduled with the grid it landed on; contents deals a
  // grid's pool over its bins (arg: a structure id, else your ship).
  if (what === "produce") { const g = state.structures.find((x) => x.id === arg.owner) ?? state.ships.find((x) => x.id === arg.owner); const [p] = schedulePulses([{ owner: arg.owner, piece: arg.piece, item: arg.item, mine: true }], state.sector); sound.product(p.item, itemOf(p.item)?.stage ?? "material", { at: p.at }); return { at: p.at, now: Date.now() / 1000, grid: !!g }; }
  if (what === "pulseLog") return pulseLog.map((p) => { const h = halfBeat(p.tempo), e = EPOCH; return { ...p, halfBeat: h, wait: p.at - p.seen, index: (p.at - e) / h }; });
  if (what === "pulses") return pulses.pending();
  // Plan 71: the feed's lines on screen, the marks drawn this frame, the frames the pool cannot pay for, a run's state.
  if (what === "feed") return { lines: (document.getElementById("awaylog")?.textContent ?? "").split("\n").filter(Boolean), ms: FEED_MS };
  if (what === "marks") return marks.shown();
  // The material the shortfall toast last named (it is said once until the shortfall clears); true clears it.
  if (what === "told") { if (arg === true) figure.told = null; return figure.told ?? null; }
  if (what === "batches") return state.structures.flatMap((g) => g.pieces.filter((q) => q.welded && q.batch).map((q) => { const share = batchShare(q.batch.left, machineOf(q.block)?.seconds); return { structure: g.id, id: q.id, block: q.block, out: q.batch.out, left: q.batch.left, share, step: batchStep(share) }; }));
  if (what === "symbols") return pulses.symbolsAt(Date.now() / 1000).map((y) => ({ piece: y.piece, item: y.item, rise: y.rise, opacity: y.opacity }));
  if (what === "unpaid") { const t = editTarget(), u = t ? unpaidFrames(t.pieces) : null; return u ? [...u].map(([id, lacks]) => ({ id, lacks })) : []; }
  // The screen point of the middle of a cell's floor on the edited grid, a free cell of its layer 0 row by row, and
  // what a weld there draws on (summed over the pool and the cargo).
  if (what === "editCellScreen") { const t = editTarget(); if (!t) return null; const [x, y, z] = cellToWorld(t.frame, arg[0] + 0.5, arg[1] + 0.5, arg[2]); return view.project(x, y, z); }
  if (what === "reach") { const t = editTarget(), me = myShip(), out = {}; if (!t || !me) return null; for (const it of buildReach(me, t.structure)) for (const k in it) out[k] = (out[k] || 0) + it[k]; return out; }
  if (what === "tool") { if (typeof arg === "string") setTool(arg); return pick.tool; }
  if (what === "editFree") { const t = editTarget(); if (!t) return null; const [x, y] = arg; return !(t.kind === "structure" && outsideArea(t.structure, [x, y])) && !t.pieces.some((q) => Math.abs(q.x - x) <= 1 && Math.abs(q.y - y) <= 1); }
  if (what === "laid") { const t = editTarget(); return t ? t.pieces.filter((q) => !arg || !arg.includes(q.id)).map((q) => ({ id: q.id, x: q.x, y: q.y, z: q.z, block: q.block, welded: !!q.welded })) : null; }
  if (what === "contents") { const g = arg ? state.structures.find((x) => x.id === arg) : myShip(); return g ? Object.fromEntries(dealContents(g.items, g.pieces)) : null; }
  // The drawn position of your ship each frame, in sim units, for the latency probe (docs/netcode.md).
  if (what === "clock") return { t: simNow(), server: state && state.t, rtt: clock.rtt(), rate: clock.rate(), lead: clock.lead(performance.now()) };
  if (what === "track") { const out = track; setTrack(arg ? [] : null); return out; }
  if (what === "corrections") { const out = corrections; corrections = arg ? [] : null; return out; }
  if (what === "demo") { demo = arg ? demoScene : null; return !!demo; }
  if (what === "rotate") { rotate(arg); return compass; }
  if (what === "tilt") { setElevation(arg ? TILT_ELEVATION : COMPASS_ELEVATION); return elev; }
  if (what === "tiltStep") { tiltStep(arg); return levelElevationShown(); }
  if (what === "below") { setBelow(!!arg); return elev === BELOW_ELEVATION; }
  if (what === "elev") return { elev, shown: levelElevationShown(), stops: elevationStops(), building: buildingMode() };
  if (what === "level") { if (arg) goToLevel(arg); return viewLevel(); }
  if (what === "shots") return shots.map((sh) => ({ id: sh.id, p: (performance.now() - sh.depart) / (sh.arrive - sh.depart) }));
  if (what === "hover") return hoverInfo && { ...hoverInfo, flashing: performance.now() < flashUntil, loop: hoverLoop.line.visible, box: hoverBox.line.visible };
  if (what === "recent") return { go: recentGo, pieces: picker.recent };
  if (what === "trip") { const t = editTarget(), me = myShip(); if (!t || !me) return null; const f = t.frame, home = figureHome(t, f), extra = arg || []; const plan = planTrip({ ...t, pieces: [...t.pieces, ...extra] }, home, me); return { ...plan, home, mode: figure.mode, queue: figure.queue.slice(), carrying: figure.carrying }; }
  if (what === "launch") { if (arg === "cancel") cancelLaunch(); const me = myShip(), l = liftNow(performance.now()); return { count: launchCount(), text: countView.text(), shown: !countView.host.hidden, first: isFirstLaunch(state, me), lift: l && { planet: l.planet, face: l.face, u: l.u, h: l.h, rise: l.rise, h0: l.h0, h1: l.h1 }, blend: faceEase.b, halfH: view.rig.shown.halfH, surface: me ? me.surface : null, holding: me ? me.holding : null }; }
  if (what === "flight") { const f = flights.get(myShipId); return f ? { ...f.last, pad: f.pad, anim: f.anim && f.anim.kind } : null; }
  if (what === "enterLabel") return enterLabel || null;
  if (what === "camctl") { const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }; return { ...box(ui.cam), gizmo: box(camctl.svg), zoomIn: box(camctl.buttons.zoomIn), zoomOut: box(camctl.buttons.zoomOut), compass, az: view.rig.shown.az }; }
  // The sky camera on screen (plan 39): position and pointing in Three space, lens and limit; dist is |pos| in system radii.
  if (what === "sky") { const s = view.sky; return s && { ...s, fovDeg: (s.fov * 180) / Math.PI, dist: Math.hypot(...s.pos) / extent() }; }
  // Bright pixels in a patch of the canvas round a screen point, right after a render: the ship's mark over a body.
  if (what === "bright") {
    view.render(performance.now(), { x: 0, y: 0, z: 0 });
    const k = renderer.getPixelRatio(), r = (arg[2] || 16) * k, c = document.createElement("canvas"); c.width = c.height = Math.ceil(2 * r);
    c.getContext("2d").drawImage(canvas, arg[0] * k - r, arg[1] * k - r, 2 * r, 2 * r, 0, 0, 2 * r, 2 * r);
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 90 || d[i + 1] > 120 || d[i + 2] > 120) n++;
    return n / (k * k);
  }
  // The sky sampled: the bright pixels of the canvas right after a render, as a count and a list, for the sky checks.
  if (what === "stars") {
    view.render(performance.now(), { x: 0, y: 0, z: 0 });
    const k = 2, c = document.createElement("canvas"); c.width = Math.floor(canvas.width / k); c.height = Math.floor(canvas.height / k);
    const g = c.getContext("2d"); g.drawImage(canvas, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data, pts = [];
    for (let i = 0; i < d.length; i += 4) if (d[i] > 70 && d[i + 2] > 70) pts.push(((i / 4) % c.width) + "," + Math.floor(i / 4 / c.width));
    return { count: pts.length, points: pts.slice(0, 400) };
  }
  // The samples on the face shown: cell, standing, seen by the crew, screen point, cells from your ship.
  if (what === "samples") { const sid = shownSurface(), p = sid && planet(sid); if (!p) return []; const f = surfaceFrame(p), me = myShip(); return samplesFor(state, p, shownFace(p)).map((q) => ({ ...q, seen: seenShown(q.x, q.y), at: view.project(f.ox + (q.x + 0.5) * f.k, f.oy + (q.y + 0.5) * f.k, 0), d: me ? Math.hypot(q.x - Math.floor(me.x / CELL_UNITS), q.y - Math.floor(me.y / CELL_UNITS)) : null })); }
  if (what === "catalog" || what === "window") { if (arg !== undefined) { if (arg && typeof arg === "string") { toggleBuildWindow(true); picker.openTab(arg); } else toggleBuildWindow(!!arg); } return { open: picker.windowOpen, tab: picker.tab, all: picker.all, text: ui.win.textContent, rows: [...ui.win.querySelectorAll(".bw-row, .bw-grid .pk")].map((r) => r.dataset.block || r.dataset.kind || r.querySelector(".nm")?.textContent), tabs: [...ui.win.querySelectorAll(".bw-tab")].map((b) => b.dataset.tab) }; }
  // The Guide window (plan 71): arg true / false opens and closes it; a tab's id or { tab, step, block, item } opens it there.
  if (what === "guideWin") { if (arg !== undefined) { if (arg === false) guideWin.toggle(false); else openGuide(arg === true ? undefined : arg); } const h = guideWin.host; return { open: guideWin.isOpen, tab: guideWin.tab, all: guideWin.all, status: h.querySelector(".gw-status")?.textContent ?? "", text: h.textContent, rows: [...h.querySelectorAll(".bw-row")].map((r) => r.dataset.step || r.dataset.block || r.dataset.item), at: h.querySelector(".bw-row.at")?.dataset ? { ...h.querySelector(".bw-row.at").dataset } : null, stages: [...h.querySelectorAll(".gd-stage .nm")].map((e) => e.textContent) }; }
  // Names (plan 71, workstream E): each item's state for your crew, and the ores the home face's fields hold.
  if (what === "names") { const k = knowNow(); return k ? { states: Object.fromEntries(ITEMS.map((i) => [i.name, named(k, i.name).state])), spoken: Object.fromEntries(ITEMS.map((i) => [i.name, spokenName(i.name)])) } : null; }
  if (what === "windowAll") { picker.setAll(!!arg); return picker.all; }
  if (what === "inventory") { if (arg !== undefined) inventory.toggle(!!arg); return { open: inventory.open, amount: inventory.amount, text: $("inventory").textContent }; }
  if (what === "inventoryAmount") { inventory.setAmount(arg); return inventory.amount; }
  if (what === "pilot") { setPilot(!!arg); return pilotOn; }
  if (what === "focus") { if (arg) setFocus(arg); return { ...focus }; }
  if (what === "zoomIn") { zoomIn(); return { ...focus }; }
  if (what === "zoomOut") { zoomOut(); return { ...focus }; }
  if (what === "enter") { enter(); return { ...focus }; }
  if (what === "edit") { go(arg && typeof arg === "object" ? { type: "edit", on: true, target: arg } : { type: "edit", on: !!arg }); return editing; }
  if (what === "editing") return { editing, tool: pick.tool, layer: pick.layer, figure: { ...figure, leg: undefined }, history: history.length, redo: undoCtl.redone.length, picker: ui.picker.hidden ? 0 : ui.picker.querySelectorAll(".pk").length };
  if (what === "pick") { Object.assign(pick, arg); picker.refresh(); return { ...pick }; }
  if (what === "picker") { if (arg === "rotate") picker.rotate(1); if (arg === "profile") picker.stepProfile(1); return { kind: pick.kind, profile: pick.profile, dir: pick.dir, orient: pick.orient, window: ui.win.hidden ? 0 : ui.win.querySelectorAll(".bw-row, .bw-grid .pk").length, controls: [...ui.pickctl.querySelectorAll("button")].filter((b) => !b.hidden).map((b) => ({ id: b.id || b.getAttribute("aria-label"), on: b.classList.contains("on"), disabled: b.disabled })), ghost: ghostKey }; }
  if (what === "leave") { net.leave(); return true; }
  if (what === "socket") return net.socketState();
  if (what === "padFocus") { const b = padFocus; return b ? { id: b.id || b.dataset.level || b.querySelector(".t")?.textContent, grey: greyed(b), tip: tip.hidden ? null : tip.textContent, menu: menuOpen } : null; }
  if (what === "gamepad") return { connected: gamepad.pad.connected, id: gamepad.pad.id, active: gamepad.pad.active, turn: gamepad.pad.turn, thrust: gamepad.pad.thrust, line: [...ui.catalog.textContent.split("\n")].find((l) => l.includes("CONTROLLER")) || null };
  if (what === "cellAt") { const t = editTarget(); if (!t) return null; const [x, y, z] = cellToWorld(t.frame, arg[0] + 0.5, arg[1] + 0.5, arg[2] || 0); return view.project(x, y, z); }
  // The drawn ship each call: its anchor in world space, its screen point, the camera's centre, the shown face and the hover height (#179 frame sampling).
  if (what === "shipDraw") { const a = lastShipDraw, me = myShip(), q = a && view.project(a.x, a.y, a.z), c = view.rig.shown.centre; return me && a && { x: a.x, y: a.y, z: a.z, px: q[0], py: q[1], cam: [c.x, c.y], halfH: view.rig.shown.halfH, face: me.face ?? null, shown: me.surface ? shownFace(planet(me.surface)) : null, hover: sceneObjects.ships.get(myShipId)?.hover ?? null, sim: [me.x, me.y] }; }
  if (what === "landing") { const me = myShip(), fl = flights.get(myShipId), w = me && shipWorld(me), at = fl && fl.last && me && !me.surface ? fl.last : w; const px = at ? view.project(at.x, at.y, at.z || 0) : null; return { sit: VS.situationOf(state, me), order: me && me.order ? me.order.kind : null, approach: approach && { dest: approach.dest, instant: approach.instant, t: performance.now() - approach.t0 }, active: !!landing, easing: !!(landing && landing.easing), t: landing ? performance.now() - landing.t0 : null, ship: px && [Math.round(px[0]), Math.round(px[1])], inFrame: !!px && px[0] >= 0 && px[0] <= view.width && px[1] >= 0 && px[1] <= view.height, halfH: view.rig.shown.halfH, view: viewRecord() }; }
  // The zoom within the tier (plan 59), set when given: { kind, id, zoom, halfH, wide, close }.
  // The build window's target switch (plan 59): read it, or choose a side ("base" or "ship").
  if (what === "buildSide") { if (arg) chooseBuildSide(arg); return buildSwitch(); }
  // Plan 72, A: what the sim would refuse in a cell of the edited grid; the ghost as drawn (its key, its refusal, alert or not);
  // the box the Cockpit allows as drawn (its ranges and its floor's corners on screen); the pieces sent and not yet echoed.
  if (what === "placeReason") return placeRefusal(arg);
  if (what === "ghost") { let rgb = null; ghost.group.traverse((o) => { const a = o.isLineSegments && o.geometry?.attributes?.color; if (a && !rgb) rgb = [0, 1, 2].map((i) => Math.round(a.array[i] * 1000) / 1000); }); return { key: ghostKey, shown: ghost.group.visible, refused: ghostRefused, alert: !!ghostRefused && ghost.group.visible, rgb }; }
  if (what === "allowBox") { const b = allowBox?.shown; return b ? { x: b.x, y: b.y, z: b.z, limit: b.limit, corners: b.corners.map((c) => view.project(c[0], c[1], c[2]).slice(0, 2).map(Math.round)), grid: gridOutline.line.visible } : null; }
  if (what === "pending") return place.pending.size;
  if (what === "redo") { if (arg) redo(); return undoCtl.redone.length; }
  if (what === "undo") { if (arg) undo(); return history.length; }
  // Your vehicle as drawn (one object, plan 65): as the mark (flight) or on its grid (ship tier, build mode), the world point of its pieces' footprint centre, its turn and scale, how far it is between the two, and the ship's grid frame.
  if (what === "vehiclePose") { const me = myShip(); if (!me) return null; const o = sceneObjects.ships.get(myShipId), f = shipFrame(me), g = o && o.station.group.visible ? o.station.group : null, pose = g && { at: [g.position.x, g.position.y], rot: g.rotation.z, scale: g.scale.x }, k = drawn.grid ?? 0;
    return { heading: predicted(me).heading, mark: k < 1 ? pose : null, grid: k >= 1 ? pose : null, blend: k, frame: { cx: f.cx, cy: f.cy, px: f.px, py: f.py, step: f.step, rot: f.rot }, quarter: editQuarter(), compass }; }
  // The edit grid's outline on screen, as drawn and as the frame puts the grid's corners (they must agree).
  if (what === "editCells") { const t = editTarget(); return t ? t.frame.n : null; }
  if (what === "editOutline") { const t = editTarget(); if (!t) return null; const a = gridOutline.corners(), n = t.frame.n; return { drawn: a.map((c) => view.project(c[0], c[1], c[2]).slice(0, 2).map(Math.round)), frame: [[0, 0], [n, 0], [n, n], [0, n]].map(([x, y]) => view.project(...cellToWorld(t.frame, x, y, 0)).slice(0, 2).map(Math.round)) }; }
  if (what === "viewZoom") { if (arg !== undefined && arg !== null) applyView(VS.repair({ ...viewCtx(), view: { ...viewRecord(), zoom: arg } }), { animate: false }); return { kind: focus.kind, id: focus.id, zoom: viewZoom, back: viewBack, editing, halfH: view.rig.shown.halfH, target: levelHalfH(focus.kind, focus.id), wide: levelHalfH(focus.kind, focus.id, 0), close: levelHalfH(focus.kind, focus.id, 1) }; }
  // The galaxy level (plan 41): the layout, the shown sector, the selection, and the sectors' screen positions.
  if (what === "perf") return perfReport();
  // What is drawn this frame, by kind, as an opacity (0 hidden, 1 full), with the camera: the zoom capture's timeline (plan 65, scripts/zoom-capture.mjs).
  if (what === "scene") {
    const me = myShip(), pid = shownSurface() || (me && (me.surface || me.holding)) || (focus.kind === "planet" ? focus.id : null), s = view.rig.shown;
    // A handle's opacity: 0 hidden, else its fade.
    const on = (h) => { const r = h && (h.group || h.line || h.mesh); return r && r.visible ? +((r.userData.fade ?? 16) / 16).toFixed(3) : 0; };
    const bodies = [...sceneObjects.planets].map(([id, o]) => [id, on(o.body)]), most = (list) => Math.max(0, ...list.map(on));
    return { now: performance.now(), kind: focus.kind, editing, halfH: s.halfH, az: s.az, el: s.el, moving: view.rig.animating, vis: {
      body: bodies.find(([id]) => id === pid)?.[1] ?? 0, ground: surface && surface.shown ? on(surface.fog) : 0, rocks: surface && surface.shown ? on(surface.rocks) : 0,
      base: most(state.structures.filter((b) => b.plane === "surface").map((b) => sceneObjects.structures.get(b.id)?.station)),
      depot: most(state.structures.filter((b) => b.plane === "space").map((b) => sceneObjects.structures.get(b.id)?.station)),
      vehicle: on(sceneObjects.ships.get(myShipId)?.station), grid: +(drawn.grid ?? 0).toFixed(3), ring: on(planetRing),
      orbits: most(sceneObjects.orbits), moonOrbits: most(sceneObjects.moonOrbits), planets: Math.max(0, ...bodies.filter(([id]) => id !== pid).map(([, v]) => v)),
      star: on(star), galaxy: on(galaxyObjs.lanes[0]), sky: +skyOpacity().toFixed(3) } };
  }
  // The two telemetry blocks as drawn: the text, the columns the canvas has and the longest line; a line longer than the columns is cut.
  if (what === "telemetry") { const f = (r) => ({ text: r.text(), cols: r.grid?.cols ?? 0, longest: Math.max(0, ...r.text().split("\n").map((l) => [...l].length)) }); return { catalog: f(ascii.catalog), ship: f(ascii.ship) }; }
  if (what === "galaxy") { const g = galaxy(), me = myShip(); return { home: g.home, count: g.count, radius: g.radius, viewed: viewedIndex, selected: galaxySelected, visited: state.galaxy.visited, neighbours: neighboursOf(g, viewedIndex), zoom: viewZoom, halfUnits: galaxyHalfUnits(), warp: me ? me.warp : null, sectorIndex: me ? me.sectorIndex : null, sectors: g.sectors.map((s) => ({ index: s.index, name: s.name, cls: s.cls, region: s.region, at: (() => { const p = galaxyPos(s.index); return view.project(p.x, p.y, 0); })() })) }; }
  if (what === "selectSector") { galaxySelected = arg; return galaxySelected; }
  if (what === "warp") return warpTo(arg);
  // The guard that keeps world labels off the HUD's text, switched off to show what it prevents.
  // The notice of a socket's final end as net.js reports it ("tabs", "full", "signedOut"), without the socket having ended.
  if (what === "halt") { if (arg) linkStopped(arg); return { open: !ui.halt.hidden, head: $("haltHead").textContent, sub: $("haltSub").textContent, button: $("haltRetry").textContent, stopped: net.stopped() }; }
  if (what === "labelGuard") { if (arg !== undefined) labelGuardOn = !!arg; return labelGuardOn; }
  if (what === "labels") return [...document.querySelectorAll("#labels .lbl")].filter((el) => el.style.display !== "none" && el.textContent).map((el) => el.textContent);
  if (what === "shipPieces") { const me = myShip(); return me ? me.pieces.map((q) => ({ id: q.id, x: q.x, y: q.y, z: q.z, kind: q.kind, welded: q.welded })) : null; }
  if (what === "morphing") return view.rig.animating;
  // The zoom line (plan 65): the frame's place on it, the edges, each kind's opacity and the ground's.
  if (what === "zoom") return { z: zoomOf(view.rig.shown.halfH), halfH: view.rig.shown.halfH, edges: zoomEdges(), bands: zoomBands(), ground: drawn.ground ?? 0, planet: zoomPlanet, stepTo: arg ? stepMs(view.rig.shown.halfH, arg) : null };
  if (what === "arrive") { arriveFromWarp(arg); return true; }
  if (what === "cam") { const c = view.rig.camera, s = view.rig.shown; return { fov: c.fov, dist: view.rig.distance(), animating: view.rig.animating, az: s.az, el: s.el, halfH: s.halfH, centre: [s.centre.x, s.centre.y] }; }
  if (what === "tap") { tap(arg[0], arg[1], arg[2] || {}); return { ...focus }; }
  // Plan 63: the order, the queue and the legs drawn; a rock cell's screen point (the pile's top).
  if (what === "orders") { const me = myShip(); return me ? { order: me.order && { kind: me.order.kind, target: me.order.target, cell: me.order.cell ?? null, exe: me.order.exe }, queue: me.queue ?? [], legs: orderLegs(state, me).map((l) => ({ n: l.n, kind: l.kind, to: l.to.map((v) => +v.toFixed(2)), current: l.current })), drawn: orderObjs ? { cur: orderObjs.cur.line.visible, queued: orderObjs.queued.line.visible, marks: orderObjs.marks.filter((m) => m.sq.line.visible).length } : null, selection, square: !!selSquare?.line.visible, ring: !!selRing?.line.visible } : null; }
  if (what === "shipScreen") { const sh = state.ships.find((x) => x.id === arg || x.name === arg); if (!sh) return null; const w = shipWorld(sh), q = view.project(w.x, w.y, shipPickZ(sh)); return { id: sh.id, px: q[0], py: q[1], surface: sh.surface, face: sh.face, order: sh.order && sh.order.kind }; }
  if (what === "rockScreen") { const p = planet(shownSurface()); if (!p) return null; const f = surfaceFrame(p), [x, y] = arg; const q = view.project(f.ox + (x + 0.5) * f.k, f.oy + (y + 0.5) * f.k, groundTop(p, x, y) * f.k); return { px: q[0], py: q[1], pick: rockCellAt(q[0], q[1]) }; }
  if (what === "hit") return pick3(arg[0], arg[1]);
  if (what === "pickPlane") { const g = view.pickPlane(arg[0], arg[1], 0); return g && { x: g.x * CELL_UNITS, y: g.y * CELL_UNITS }; }
  if (what === "gesture") return { pointers: pointer.pointers.size, gesture: pointer.gesture && pointer.gesture.kind, boost, stick: !ui.stick.hidden, pilot: pilotOn, drives: touchDrives(), age: performance.now() - receivedAt };
  if (what === "pan") { pan = { x: arg[0], y: arg[1] }; view.rig.set(levelPose(), { animate: false }); return { ...pan }; }
  if (what === "skyFov") return view.skyFov;
  if (what === "menu") { setMenu(arg === true ? "more" : arg || null); return menuOpen; }
  if (what === "settings") { if (arg !== undefined) setSettings(!!arg); return { open: settingsOpen, steering, rows: [...ui.dialog.querySelectorAll(".row")].map((b) => ({ text: b.querySelector(".t").textContent, on: b.classList.contains("on") })), pad: ui.dlgPad.textContent }; }
  if (what === "steering") { if (arg) setSteering(arg); return { steering, want: directWant(), message: pilotOn && steering === "direct" ? directMessage() : null }; }
  if (what === "menuRows") { const [, panel] = MENUS[arg] || MENUS.more; return [...panel.querySelectorAll(".row")].filter((b) => !b.hidden).map((b) => ({ id: b.id || b.dataset.level || b.querySelector(".t").textContent, on: b.classList.contains("on"), text: b.querySelector(".t").textContent })); }
  if (what === "cursor") return canvas.style.cursor;
  if (what === "screenOf") { const s = arg?.kind === "structure" ? structure(arg.id) : null; if (!s) return null; const f = structureFrame(s), q = view.project(f.ox + (f.n / 2) * f.step, f.oy + (f.n / 2) * f.step, 0); return [q[0], q[1]]; }
  if (what === "shadow") { const o = sceneObjects.ships.get(myShipId), m = o?.shadow?.mesh; return m ? { visible: m.visible, z: m.position.z, shipZ: o.station.group.position.z, w: m.scale.x, d: m.scale.y } : null; }
  if (what === "markers") return markersShown();
  // The breadcrumbs drawn, and how far the guide's target is from the ship in cells (null without one).
  if (what === "crumbs") { const me = myShip(), t = guideTarget(); return { shown: crumbsShown, target: t && t.name, far: t && me ? Math.hypot(t.x + 0.5 - me.x / CELL_UNITS, t.y + 0.5 - me.y / CELL_UNITS) : null, order: !!me?.order }; }
  if (what === "quiet") return { faded: telemetryQuiet, gate: barGate(myShip()), shown: ["btnGo", "btnInv", "btnGuide", "btnEdit", "btnMore"].filter((id) => $(id).getClientRects().length > 0), strip: [...document.querySelectorAll("#strip > *")].filter((e) => e.getClientRects().length > 0).map((e) => e.id || e.dataset.act) };
  // The open cell nearest the ship whose next cell along the ship's heading is range (for the range line's check).
  if (what === "rangeAhead") { const me = myShip(), p = me && planet(me.surface); if (!p) return null; const L = layoutOf(p, me.face ?? homeFace(p)), hx = Math.cos(me.heading), hy = Math.sin(me.heading), sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS; let best = null;
    for (let y = 1; y < L.side - 1; y++) for (let x = 1; x < L.side - 1; x++) { if (L.ground(x, y) !== 0 || L.ground(Math.floor(x + 0.5 + hx), Math.floor(y + 0.5 + hy)) !== RANGE) continue; const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy); if (!best || d < best.d) best = { x, y, d }; }
    return best; }
  if (what === "rangeTold") { if (arg === false) { rangeTold = false; localStorage.removeItem(RANGE_TOLD_KEY); } else if (arg === true) rangeTold = true; return rangeTold; }
  if (what === "hover3" && Array.isArray(arg)) return hoverPick(arg[0], arg[1]);
  if (what === "hover3") return hover.at && { ...hover.at, labels: [...document.querySelectorAll("#labels .lbl")].filter((e) => e.style.display !== "none" && e.textContent.trim().toUpperCase() === hover.at.name).length };
  if (what === "select") { if (arg !== undefined) setSelection(arg); return selection; }
  // The bar as drawn: each action's id, label, greyed reason (null when available) and title.
  if (what === "bar") return [...barButtons].map(([id, b]) => ({ id, label: b.querySelector(".t").textContent, grey: b.classList.contains("grey"), title: b.title, reason: barState.get(id)?.reason ?? null }));
  if (what === "act") { runAction(arg); return ui.toast.textContent; }
  if (what === "trade") { if (arg === true) openTrade(); else if (arg === false) tradeSheet.close(); else if (typeof arg === "number") net.send({ type: "trade", row: arg }); return { open: tradeSheet.isOpen, head: tradeSheet.head(), rows: tradeSheet.rows() }; }
  if (what === "primary") { const me = myShip(); return me && state ? primaryAction(state, me, barView()) : null; }
  if (what === "world") { view.scene.visible = !!arg; return view.scene.visible; }
  if (what === "sizes") { const wpp = view.worldPerPixel; return { star: drawn.star / view.worldPerPixelAt(0, 0, drawn.star), planets: [...drawn.planets].map(([id, R]) => { const g = sceneObjects.planets.get(id)?.body.group.position; return [id, R / (g ? view.worldPerPixelAt(g.x, g.y, g.z) : wpp)]; }) }; }
  // Replays the load flicker on the named text regions (all when none), as on the first sync.
  if (what === "flicker") { for (const k of arg ?? ["catalog", "ship", "awaylog"]) ascii[k].flicker(); return true; }
  // The UI a guide's act opens, for an act given (the live test walks every kind) or the guide's own.
  // The strip drawn from a guide given, until null is given: the live test reads how a long line wraps.
  if (what === "guidePreview") { guideCtl.preview(arg ?? null); return { strip: guideCtl.shown(), text: guideCtl.text() }; }
  if (what === "guideAct") { const g = arg ? { act: arg } : guide(); if (g) openAct(g, guideActs); return g?.act ?? null; }
  // The face view (plan 71): the neighbouring faces' numerals as drawn, how the next stage's face is outlined, and how many the face the ship is on has.
  if (what === "faceView") { const me = myShip(), p = me?.surface ? planet(me.surface) : null, F = p ? facesOf(p.shape || "cube")[me.face ?? homeFace(p)] : null; return { list: faceView.list(), outline: faceView.list().outline ?? null, want: F ? new Set(F.across.filter((n) => n != null)).size : 0, face: p ? me.face ?? homeFace(p) : null, w: view.width, h: view.height }; }
  if (what === "guide") { const g = guide(); return { guide: g, strip: guideCtl.shown(), text: guideCtl.text(), dots: [...document.querySelectorAll(".guide, .bw-row.next")].map((e) => e.id || e.dataset.tab || e.dataset.block || e.dataset.item || e.dataset.act || e.className) }; }
  if (what === "bed") { showBed(arg); return { selection, pan: { ...pan } }; }
  if (what === "scans") { const me = myShip(), p = me?.surface && planet(me.surface); if (!p) return null; const face = me.face ?? homeFace(p); return { scanned: scannedOres(state, me, p, face), known: layoutOf(p, face).fields.map((f, i) => ({ ore: f.ore, known: fieldKnown(state, me, p, face, i) })) }; }
  if (what === "jobs") { if (arg) setMenu("jobs"); return { open: menuOpen === "jobs", jobs: state?.jobs, rows: [...$("jobsMenu").querySelectorAll(".row")].map((b) => ({ id: b.dataset.job, text: b.textContent, reason: b.dataset.reason })) }; }
  if (what === "intro") { if (arg === true) openIntro(); else if (arg === false) intro.close(); else if (arg === "next") intro.next(); return { open: intro.isOpen, text: intro.text(), all: intro.all(), page: intro.page, pages: intro.pages, planet: strandedOn(), pending: introPending, stored: localStorage.getItem(`exo.intro.${worldId}`) }; }
  // The riddles and Record texts the feed has written this session (client/lore.js), oldest first.
  if (what === "lore") return loreSeen.slice();
  if (what === "howto") { if (arg) openHowTo(); else if (arg === false) howto.close(); return { open: howto.isOpen, text: howto.text() }; }
  if (what === "strip") return [...ui.strip.querySelectorAll("button")].filter((b) => !b.hidden).map((b) => b.id);
  if (what === "structurePieces") { const s = structure(arg || focus.id); return s ? s.pieces.map((q) => ({ id: q.id, x: q.x, y: q.y, z: q.z, kind: q.kind, dir: q.dir, orient: q.orient, profile: q.profile, welded: q.welded })) : null; }
  if (what === "faceBlend") { const p = faceEase.id && planet(faceEase.id); return { id: faceEase.id, b: faceEase.b, shape: p ? shapeOf(p) : null, ground: surface && surface.shown ? surface.opacity ?? 0 : null, halfH: view.rig.shown.halfH, planets: arg === "planets" ? [...state.sector.planets, ...moonsOf(state.sector)].map((q) => [q.id, shapeOf(q), q.name, !!q.parent]) : undefined }; }
  if (what === "send") { net.send(arg); return true; }
  // The debug console: a string runs as a line; true or false opens or closes it; the output text comes back.
  if (what === "console") { if (typeof arg === "string") { devConsole.show(true); devConsole.run(arg); } else if (typeof arg === "boolean") devConsole.show(arg); return { open: devConsole.open, text: devConsole.text() }; }
  if (what === "computer") { openComputer(arg); return true; }
  if (what === "inspect") { if (arg) openInspect(arg[0], arg[1]); return { open: menuOpen === "inspect", text: $("inspectMenu").textContent, on: $("inspectMenu").querySelector("[data-toggle]")?.getAttribute("aria-checked") ?? null }; }
  if (what === "recipes") { if (arg) openRecipes(arg[0], arg[1]); return { open: menuOpen === "recipes", rows: [...$("recipeMenu").querySelectorAll(".row.recipe")].map((b) => ({ recipe: b.dataset.recipe, on: b.getAttribute("aria-checked") === "true", text: b.textContent, reason: b.classList.contains("grey") ? b.title : null })) }; }
  // Crew and Chat (2026-11-15): { crew, chat, tab } opens or closes them; returns what is open.
  if (what === "windows") { if (arg?.crew !== undefined) crew.toggle(!!arg.crew); if (arg?.chat !== undefined) crew.toggleChat(!!arg.chat, arg.tab ?? "chat"); return { crew: crew.open, chat: crew.chatOpen, tab: crew.chatTab }; }
  if (what === "coop") return { ...coop.debug(state, myShip(), arg), invite: invites.link, inviteOpen: invites.open, pings: pings.list(), crewOpen: crew.open, chat: crew.chat.map((l) => `${l.name}: ${l.text}`), panel: $("crewWin")?.textContent ?? "", chatOpen: crew.chatOpen, chatTab: crew.chatTab };
  if (what === "shipPiecesFull") { const me = myShip(); return me ? me.pieces.map((q) => ({ ...q })) : null; }
  if (what === "cellScreen") { const me = myShip(); if (!me) return null; const [x, y, z] = cellToWorld(shipFrame(me), arg[0] + 0.5, arg[1] + 0.5, arg[2] + 0.5); return view.project(x, y, z); }
  if (what === "azimuth") return Math.round(view.rig.shown.az);
  if (what === "hitAt") { const s = editedStructure(); return s ? targetInfo(s, s.frame, arg[0], arg[1], true).hit : null; }
  if (what === "bodySizes") return state.sector.planets.map((p) => { const R = drawn.planets.get(p.id); return { id: p.id, R, world: cell(p.radius) }; });
  if (what === "focusFull") return JSON.parse(JSON.stringify(focus));
  if (what === "viewRecord") return { ...viewRecord(), level: levelOf(), violations: VS.violations(viewCtx()) };
  if (what === "selectedPlanet") return selectedPlanet(myShip())?.id ?? null;
  if (what === "markKey") return sceneObjects.ships.get(myShipId)?.markKey ?? null;
  if (what === "myId") return myShipId;
  if (what === "pilotOn") return pilotOn;
  if (what === "order") { order(arg); return recentGo; }
  if (what === "nearPlanet") { const me = myShip(); const p = me && nearestPlanetTo(me); return p ? p.id : null; }
  if (what === "zone") return { dim: zoneDim.line.visible, lit: zoneLit.line.visible, holding: myShip()?.holding ?? null };
  if (what === "figureAt") { const me = myShip(); if (!me || !me.figure) return null; const f = surfaceFrame(planet(me.surface)); return view.project(f.ox + cell(me.figure.x) * f.k, f.oy + cell(me.figure.y) * f.k, 0); }
  if (!state) return null;
  if (what === "me") { const me = myShip(); if (!me) return null; const w = shipWorld(me); return view.project(w.x, w.y, 0.2); }
  if (what === "ship") { const me = myShip(); return me ? { sector: me.sectorIndex, warp: me.warp, x: me.x, y: me.y, vx: me.vx, vy: me.vy, v: Math.hypot(me.vx, me.vy), heading: me.heading, thrust: me.thrust, damping: me.damping, landed: me.landed, holding: me.holding, surface: me.surface, face: me.face, pad: me.pad, mode: me.mode, items: me.items, cargo: cargoOf(me), hold: me.items, figure: me.figure, order: me.order && me.order.kind, exe: me.order && me.order.exe, pilot: !!me.pilot, age: Math.round(performance.now() - receivedAt) } : null; }
  if (what === "ships") return state.ships.map((s) => `${s.name}:${s.landed || s.holding || s.surface || "flying"}:${s.order ? s.order.kind : "-"}:${s.pilot ? "pilot" : ""}`).join(",");
  if (what === "structures") return state.structures.map((s) => ({ id: s.id, name: s.name, plane: s.plane, planet: s.planet, x: s.x, y: s.y, items: s.items, pieces: s.pieces.length, welded: s.pieces.filter((q) => q.welded).length }));
  if (what === "frame") { const me = myShip(), p = me && planet(me.surface); if (!p) return { me: !!me, surface: me && me.surface, ids: state.sector.planets.map((q) => q.id) }; const f = surfaceFrame(p), w = shipWorld(me); return { k: f.k, half: f.half, side: f.layout.side, R: f.R, cx: f.cx, cy: f.cy, ox: f.ox, oy: f.oy, origin: f.layout.origin, ship: [w.x, w.y], built: !!surface, rocks: surface?.rocks?.count ?? null }; }
  if (what === "fog") return state && state.fog ? { key: state.fog.key, len: state.fog.bits.length, shown: myShip() && planet(myShip().surface) ? surfaceKeyOf(planet(myShip().surface)) : null } : { none: true, shown: myShip() && myShip().surface ? surfaceKeyOf(planet(myShip().surface)) : null };
  // The nearest seen, uncleared interior rock cell to your ship and where it is on screen (plan 54).
  if (what === "standing") { const me = myShip(), p = me && planet(me.surface); return p ? { onShown: onShownFace(p, me), field: fieldAt(surfaceFrame(p).layout, me.x, me.y), shown: shownSurface() } : null; }
  if (what === "rockNear") { const me = myShip(), p = me && planet(me.surface); if (!p) return null; const f = surfaceFrame(p), L = f.layout, key = surfaceKeyOf(p), cl = new Set(state.surfaces[key]?.cleared ?? []), bits = seenBits(key, L.side), sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS; let best = null;
    for (let y = 0; y < L.side; y++) for (let x = 0; x < L.side; x++) { if (L.ground(x, y) !== ROCK || cl.has(y * L.side + x) || !isSeen(bits, L.side, x, y)) continue; const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy); if (!best || d < best.d) best = { x, y, d }; }
    return best && { ...best, screen: view.project(f.ox + (best.x + 0.5) * f.k, f.oy + (best.y + 0.5) * f.k, 0), cleared: cl.size }; }
  if (what === "fields") { const p = planet(arg); return p ? { layout: layoutOf(p).fields, left: state.surfaces[surfaceKeyOf(p)]?.fields } : null; }
  if (what === "fieldAt") { const p = planet(focus.id || arg), f = surfaceFrame(p), fd = f.layout.fields[arg]; return fd ? view.project(f.ox + (fd.x + 0.5) * f.k, f.oy + (fd.y + 0.5) * f.k, 0) : null; }
  // The home landing site's screen position, while the home planet's surface is shown.
  if (what === "site") { const site = landingSite(state), f = surfaceFrame(site.planet); return view.project(f.ox + (site.x + 0.5) * f.k, f.oy + (site.y + 0.5) * f.k, 0); }
  const p = planet(what); if (!p) return null;
  const { pos } = planetAt(p, drawTime()); return view.project(cell(pos.x), cell(pos.y), shownSurface() === p.id ? 0 : drawn.planets.get(p.id) ?? bodyRadius(p.radius, view.worldPerPixel));
};

// The six menus drawn in system-ascii (plan 68, EX-2): their builders above are unchanged; the host
// reads their rows and lays them over a grid drawn by client/ui/menus.js.
hostWindow($("goMenu"), menuGrid, { title: "Navigate" });
for (const id of ["computerMenu", "jobsMenu", "recipeMenu", "inspectMenu", "menu"]) hostWindow($(id), menuGrid);
// Settings (EX-3): the same host on its box, 320 px at scale 1 as before.
hostWindow(ui.dialog.querySelector(".box"), menuGrid, { minPx: () => 320 * getFontScale() });
// Halt and away (EX-3): a framed box on the CSS scrim.
hostWindow(ui.halt.querySelector(".box"), menuGrid, { minPx: 0 });
hostWindow(ui.away.querySelector(".box"), menuGrid, { minPx: 0 });
// The invite sheet (coop.js) is made when an invite arrives: hosted and a modal while it is up.
new MutationObserver((recs) => { for (const r of recs) for (const n of r.addedNodes) if (n.classList?.contains("invite")) { hostWindow(n, menuGrid, { minPx: 0, marginPx: 40 }); const u = modal(n, { onClose: () => n.isConnected && n.querySelector("button")?.click() }); new MutationObserver((_, o) => { if (!n.isConnected) { o.disconnect(); u(); } }).observe(document.body, { childList: true }); } }).observe(document.body, { childList: true });
// The inventory and the build UI (EX-4): frames, icon buttons and chips over their HTML layout.
dressAll(BUILD_RULES);
// Text entry (EX-5): framed fields over the native inputs, the console framed.
dressAll(TEXT_RULES);
// The base bar (EX-6): each action an icon alone in a frame at the bar's button size.
// The bar's buttons are bare icons: the gradient behind the bar sets them off (2026-11-15).
dressAll([{ sel: "#bar .ib", ib: "bare" }]);
