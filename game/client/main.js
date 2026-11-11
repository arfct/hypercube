// The map client: draws the server's state with the Three.js renderer in render/, sends orders,
// stick input and edits. Static things (orbits, the ship model, the bench station) are built
// once; a frame moves objects, steps the camera and renders. The view is one scene under one
// perspective camera framed at a focus on the zoom path of plan 20 as plan 16 extends it:
// system, planet, surface, with the structure view as a branch, standing SKY_DOLLY system radii
// out with the lens that frames the level, overhead outside build mode (plan 59). Flying uses the
// tier on screen; there is no cockpit view.
import { labelShortcuts } from "./keys.js";
import { createPicker, placedDir, hasSides } from "./picker.js";
import { createGamepad, BTN } from "./gamepad.js";
import { disablePageZoom } from "./nozoom.js";
import { loadSteering, saveSteering, STEERINGS, directStick } from "./steer.js";
import { loadAccount, createGate, putSettings, putHandle, signOut } from "./account.js";
import { createAgentAccess } from "./agent-access.js";
import { createCameraControl, snapElevation, CAMCTL_CSS } from "./camctl.js";
import { walkCells } from "./cells.js";
import { gridFrame, axisFrame, cellToWorld, worldToCell, rayToCells, gridQuarter } from "./frame.js";
import { B, figureModel, walkFigure, figureScale, FIGURE_HEIGHT_SHIP_BLOCKS } from "./figure.js";
import { createField, reachFrom, standFor, pathTo, track as pathTrack, pointAt, cellOf } from "./figpath.js";
import { createView, C, compassAzimuth, nearestCompass, COMPASS_ELEVATION, TILT_ELEVATION, BELOW_ELEVATION, LOW_ELEVATION, OVERHEAD_ELEVATION, VIEW_FOV, TURN_MS, MORPH_MS, SKY_DOLLY } from "./render/index.js";
import { blockParts, contentParts } from "./render/blockmodels.js";
import { createScheduler, dealContents, contentsKey, breathe, dayEpoch, halfBeat } from "./pulse.js";
import { piece as scorePiece } from "./score.js";
import { facePoseOf, blendPose, faceBlend } from "./render/faceground.js";
import { zoomOf, edgeBetween, bandsAt, groundOpacity, stepMs } from "./render/zoom.js";
import * as THREE from "three";
import { connect } from "./net.js";
import { textRegion, colsFor, rowsFor, getFontScale, setFontScale, FONT_SCALES, itemMark, markedRuns } from "./ascii.js";
import { createInventory } from "./inventory.js";
import { buildRecipePanel, recipeKey, recipesLine, pauseRowText } from "./recipes.js";
import { itemRows } from "./catalog.js";
import { makeStateOf } from "./buildmenu.js";
import { createGoals, createHowTo } from "./goals.js";
import { nextInDirection } from "./padnav.js";
import { stackTopLeft } from "./topleft.js";
// Trade at NPC bases (plan 33): the sheet and the catalog entry, client/trade.js.
import { createTradeSheet, npcEntry, isNpcId } from "./trade.js";
import { tradeBase, canAbandon, canFound } from "./sim/index.js";
import { buildJobs, jobsKey } from "./jobs.js";
import { createClock, createOwnShip, createSmoother, motion } from "./predict.js";
import { barActions, primaryAction, enterBase, editTarget as buildTarget, selName, fieldName, sampleReason, sampleValue, SAMPLE_RULE, ACTION_IDS } from "./actions.js";
import * as VS from "./view-state.js";
import { onField } from "./tap.js";
import { orderForHit, isRockSecondTap, appends, orderLegs, legPath } from "./orders.js";
import { wreckRows, wreckLine, createWreckLayer } from "./wreck.js";
import { planetHazardLine, shipHazardLine, damageLine, damagedColor, damageKey, isWork, workCost, openWork, workMessage } from "./hazard.js";
import * as coop from "./coop.js";
import { createConsole } from "./console.js";
// Sound and music (plan 25).
import * as sound from "./sound.js";
import { cuesOf, productsOf } from "./cues.js";
import { createDroneMarks, appendDroneSection, droneSheetKey, tickDroneSheet } from "./drones.js";
import { accessOf, poseOf, haulBase, canMove, planetAt, spinAt, orePos, flightEta, shipAccel, hashSeed, CELL_UNITS, SPACE_CELL_UNITS, STRUCTURE_LAYERS, SURFACE_BASE_CELLS, SHIP_CELLS, dockedStructure, shipPool, nearbyStructures, inBaseArea, baseRadius, baseCentre, gridCells, cellReach, ITEMS, RECIPES, MACHINES, blockOf, itemOf, machineOf, cargoOf, shipCap, structureCapacity, totalOf, costShortfall, reachOf, lockReason, crewOf, dataOf, sampleAt, samplesFor, blockShape, gridsOf, tickGrid, FIGURE_RANGE_CELLS, FIGURE_SPEED as FIGURE_UNITS_PER_TICK, SHOT_SPEED as SHOT_UNITS_PER_TICK, SHOT_MAX_DELAY, SURFACE_TICK, TURN_RATE, TURN_BRADS, BRADS, spaceRadius, surfaceLayout, homeFace, surfaceKey, facesOf, decodeBits, ROCK, RANGE, OFF, fieldAt, fieldCentre, nearStructure, structureOrigin, canGo, canLand, extractorAt, galaxyOf, laneBetween, lanesFrom, neighboursOf, sectorIndexOfPlanet, sectorIndexOfStructure, warpEdge, STAR_COLORS, homePlanet, landingSite, buildReach, spendCost, isBaseCore, builtTier, tierNeeded, weldTierReason, oreColour, CRAFT_SPEED_LIMIT, gasAt, CONDENSER_SECONDS, shipMass, METRES_PER_CELL } from "./sim/index.js";
import { canZoomOut } from "./sim/index.js";

// The galaxy level (plan 41): a lane unit drawn as LANE_CELLS world cells with the current sector at
// the origin, framed at GALAXY_HALF_UNITS of half-height so the neighbours are in view; the pinch
// zooms it continuously between GALAXY_MIN_UNITS and the whole disc. Its camera stands off so the
// lens is the system level's.
const LANE_CELLS = 2400, GALAXY_HALF_UNITS = 2.5, GALAXY_MIN_UNITS = 1.5, GALAXY_LENS_RATIO = 0.8;
const TRAIL_LENGTH = 48;
const TAP_SLOP_PX = 8;
const BOOST_FULL_PX = 80;
// Zoom runs (plan 59): wheel events closer than WHEEL_RUN_MS are one run; each moves the zoom by
// deltaY / WHEEL_SCALE of a tier (a 100 px notch is a sixth). A zoom within a tier eases over
// ZOOM_EASE_MS so the frame follows the wheel without lag; a step between tiers is the morph.
const WHEEL_RUN_MS = 250, WHEEL_SCALE = 600, ZOOM_EASE_MS = 120;
const STICK_SEND_MS = 50;
const SN = SHIP_CELLS, LAYERS = STRUCTURE_LAYERS, ROOF_LIFT = 2.4;
// The tiers' framings (plan 51's table, view-state.js STOPS): each tier runs continuously from its
// wide end (zoom 0) to its close end (zoom 1), the half-height geometric between them (plan 59).
const { LEVELS } = VS;
// Flat blocks (pads, solar panels, extractors) sit on the foundation whatever the layer button says.
const FLAT = (kind) => kind === "flat";
// The welding figure walks at Bolo's 16 units a tick, 3.125 cells a second (sources/bolo-reference.md); the pause there is 20 ticks.
const FIGURE_SPEED = (FIGURE_UNITS_PER_TICK / CELL_UNITS) / SURFACE_TICK, WELD_TIME = 0.4, FIGURE_RANGE = 10, SNAP = 1 / 3, UNDO_DEPTH = 50;
// A delete is a shot from the figure at twice its pace (plan 21); the segment drawn is SHOT_LENGTH cells long.
const SHOT_SPEED = (SHOT_UNITS_PER_TICK / CELL_UNITS) / SURFACE_TICK, SHOT_LENGTH = 0.5, FLASH_MS = 180;
// The fixed elevations the camera control steps through and snaps to; below only in a building mode (plan 20).
const ELEVATIONS = [BELOW_ELEVATION, -LOW_ELEVATION, LOW_ELEVATION, COMPASS_ELEVATION, TILT_ELEVATION, OVERHEAD_ELEVATION];
const RECENT_GO = 5;
// Abandon ship confirmation (plan 40): the same timeout as in wreck.js.
const ABANDON_MS = 4000;
let abandonAsked = 0;

const canvas = document.getElementById("map");
const view = createView(canvas, document.getElementById("labels"));
const renderer = view.renderer;
const $ = (id) => document.getElementById(id);
disablePageZoom();
const ui = {
  catalog: $("catalog"), ship: $("ship"), awaylog: $("awaylog"), toast: $("toast"),
  scoop: $("btnScoop"), strip: $("strip"),
  pilot: $("btnPilot"), log: $("btnLog"),
  edit: $("btnEdit"), roof: $("btnRoof"), del: $("btnDelete"), undo: $("btnUndo"), picker: $("picker"), pickctl: $("pickctl"), win: $("buildWin"),
  view: $("btnView"), zoomIn: $("btnZoomIn"), zoomOut: $("btnZoomOut"), viewLevels: $("viewLevels"), menuActs: $("menuActs"), go: $("btnGo"), more: $("btnMore"), viewMenu: $("viewMenu"), goMenu: $("goMenu"), menu: $("menu"), computerMenu: $("computerMenu"), bar: $("bar"), cam: $("cam"), enter: $("btnEnter"),
  settings: $("btnSettings"), dlgHowTo: $("dlgHowTo"), dlgFontSizeDec: $("dlgFontSizeDec"), dlgFontSizeInc: $("dlgFontSizeInc"), dlgFontSizeValV: $("dlgFontSizeValV"), fullscreen: $("btnFullscreen"), install: $("btnInstall"), dialog: $("settings"), dlgDamping: $("dlgDamping"), dlgPad: $("dlgPad"), dlgClose: $("dlgClose"), dlgSignIn: $("dlgSignIn"), dlgHandle: $("dlgHandle"), dlgHandleV: $("dlgHandleV"), dlgSignOut: $("dlgSignOut"), dlgSoundVol: $("dlgSoundVol"), dlgSoundVolV: $("dlgSoundVolV"), dlgMusicVol: $("dlgMusicVol"), dlgMusicVolV: $("dlgMusicVolV"), dlgAmbience: $("dlgAmbience"), dlgAmbienceV: $("dlgAmbienceV"), dlgSilent: $("dlgSilent"), dlgSilentHead: $("dlgSilentHead"),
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
  awaylog: textRegion(ui.awaylog, { align: "left", wrap: true, fg: "dim", cols: () => colsFor(cssPx(ui.awaylog, "maxWidth") - 24) }),
  toast: textRegion(ui.toast, { align: "right", fg: "flag", wrap: true, cols: () => colsFor(innerWidth / 2 - 24) }),
  tip: textRegion($("tip"), { frame: true, wrap: true, cols: () => colsFor(Math.min(320, innerWidth - 20)) }),
};
// Collaboration (client/coop.js): the crew panel under the top-left console, and the pings.
// Under the top-left console, and under the goals panel while it shows.
// The top-left column (client/topleft.js): telemetry, goals, crew, each under the one above.
// The column is measured when one of its blocks changes size or the window does, not every frame (plan 65):
// the measuring forces a layout.
let crewTopAt = null;
const crewTop = () => (crewTopAt ??= stackTopLeft({ catalog: ui.catalog, ship: ui.ship, goals: $("goals") }));
{ const stale = () => { crewTopAt = null; }, ro = new ResizeObserver(stale); for (const e of [ui.catalog, ui.ship, $("goals")]) if (e) ro.observe(e); addEventListener("resize", stale); }
// No world label is drawn under the top-left column or the top-right readout (render/index.js): each
// panel's drawn text (its canvas; the pre round it is wider), read a few times a second, not each frame.
let labelGuardOn = true;
{ let rects = [], at = -1e9;
  view.labelGuard = () => {
    if (!labelGuardOn) return [];
    const now = performance.now();
    if (now - at > 200) { at = now; rects = [ui.catalog, ui.ship, $("goalsText"), $("crew")].filter((e) => e && !e.hidden).map((e) => (e.querySelector("canvas") ?? e).getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0); }
    return rects;
  }; }
const crew = coop.createCrew($("crew"), crewTop, textRegion, colsFor, { input: $("chatInput"), send: (m) => net.send(m), toast: (t) => toast(t), rowsFor }), pings = coop.createPings(view);

// The goals panel and the How to play sheet (plan 52, client/goals.js).
const goals = createGoals($("goals"), $("goalsText"), $("goalsClose"), () => crew.redraw()), howto = createHowTo($("howto"));
// Under the top-left telemetry, and under the top-right one too where the two meet on a phone.
function updateGoals() { goals.update(state, myShip()); crew.redraw(); }
const worldId = (location.pathname.match(/^\/w\/([A-Za-z0-9_-]+)/) || [])[1] || "home";
// Invite links (?join=<code>) and the owner's link replies: client/coop.js.
const invites = coop.createInvites({ send: (m) => net.send(m), toast: (t) => toast(t), worldId });
// The debug console (issue #195, client/console.js): the back-tick key drops it from the top.
const devConsole = createConsole({ host: $("console"), send: (m) => net.send(m), state: () => state, me: () => myShip() });
let name = localStorage.getItem("exo.name") || "";
// Who this tab plays as: null until the account check returns, then "account" (the server names
// the ship from the handle); `account` is { user, handle, settings }. There are no guests.
let who = null, account = null;
let state = null, receivedAt = 0, myShipId = null;
const clock = createClock(), own = createOwnShip(), smoother = createSmoother();
// The selection (plan 44): what the last tap picked, {kind, id, field}, ringed in chartreuse; Go and the bar act on it.
let selection = null;
let pilotOn = false, keys = { left: false, right: false, thrust: false, brake: false }, boost = null;
let steering = loadSteering();
let awayLines = [], toastTimer = 0, logTimer = 0, logOpen = false, prevLog = [];
// The compass view (azimuth 45 + 90 k) and the elevation off the level's own: null is the level's
// default (overhead at the planet level, three-quarter elsewhere), else one of ELEVATIONS.
let compass = 0, elev = null;
// A drag on the camera control turns and tilts freely until the release snaps it.
let dragView = null;
// The focus of the zoom path: {kind: galaxy | system | planet | surface | structure | ship, id}; a structure or the ship remembers where it was entered from.
let focus = { kind: "system", id: null, from: null };
// Where the frame sits in its tier (plan 59): 0 the wide end, 1 the close end; and build mode's return point.
let viewZoom = VS.midZoom("system"), viewBack = null;
// The galaxy level: the sector shown at the system level and below (your ship's, else home), the
// tapped sector (the label and the telemetry's selection), and the warp whose end steps the view
// into the new sector.
let viewedIndex = -1, galaxySelected = null;
let pan = { x: 0, y: 0 };
const trails = new Map();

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
      if (demo) demo(state);
      rebasePoses(before, at);
      if (grew || msg.type === "sync") showLog(state.log, msg.type === "sync");
      if (first) { viewedIndex = idx; buildSector(); view.rig.set(levelPose(), { animate: false });
        // Show How to play on first load (first-time user).
        if (!localStorage.getItem("exo.howtoSeen")) openHowTo();
      }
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
  onClose() { toast("LINK LOST, RECONNECTING"); },
  onAway() { ui.away.hidden = false; if (pilotOn) setPilot(false); },
  onStop(why) { linkStopped(why); },
});
// The socket's three final ends (net.js, plan 64). Signed out: the gate, as the Sign out row leaves it.
// The account's fifth socket closed this one, or the world is full: a notice over the game with one
// button, which opens one new socket; nothing retries behind it.
const HALTS = { tabs: ["TOO MANY TABS OPEN", "THIS ONE WAS DISCONNECTED", "PLAY HERE"], full: ["WORLD FULL", "TRY AGAIN IN A MOMENT", "RETRY"] };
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
net.send = (msg) => { if (state && (msg.type === "pilot" || msg.type === "order")) own.input(msg, simNow()); sendNow(msg); if (state) approachSent(msg); };

// Your ship's pose (docs/netcode.md): while it is under your hand the client's position is the
// ship's, sent every POSE_MS while it changes, and once more when it comes to rest.
const POSE_MS = 100;
let poseSentAt = 0, poseSentKey = "";
function sendPose(now) {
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

// Sound state hooks: tier, activity, machines, crew, distance.
setInterval(() => {
  if (net.isAway() || !state) return;
  const me = myShip();
  if (!me) return;
  // The demo's tiers: 0 galaxy, 1 system, 2 planet, 3 base, 4 ship (plan 25, Music).
  const tier = { galaxy: 0, system: 1, planet: 2, surface: 2, structure: 3, ship: 4 }[viewRecord().kind] ?? 1;
  const activity = 1; // not derived yet
  // Machines running at the base the ship is docked at or near: a welded machine block with a batch and Power.
  const base = VS.shipBase({ state, me });
  // Only machines that are processing count: a batch with time left and Power. A finished batch waiting for room is silent.
  const machines = base ? base.pieces.filter((q) => q.welded && machineOf(q.block) && q.batch && q.batch.left > 1e-9 && !q.dark).length : 0;
  // Crew: other ships in this sector.
  const crew = state.ships.filter((s) => s.id !== me.id && s.sectorIndex === me.sectorIndex).length;
  // Distance to the base: 1 on its pad, 0.6 within reach of it, else 0 (machinery fades with distance^1.5).
  const distance = !base ? 0 : me.pad ? 1 : nearStructure(state, me, base) ? 0.6 : 0;
  // The drone follows the ship's speed (0..1 of the craft limit) and its thruster kind: ion, fuel, or none.
  const speed = Math.min(1, Math.max(Math.abs(me.speed ?? 0), Math.hypot(me.vx ?? 0, me.vy ?? 0)) / CRAFT_SPEED_LIMIT), thruster = me.pieces.some((q) => q.welded && q.block === "ion") ? "ion" : me.pieces.some((q) => q.welded && blockOf(q.block)?.burns && blockOf(q.block)?.thrust) ? "fuel" : "none";
  window.exoSound = { ...window.exoSound, speed, thruster, tier, activity, machines, crew, distance, seed: state.sector.seed, starClass: state.sector.star?.cls ?? state.sector.cls ?? "G" };
}, 200);
ui.away.addEventListener("click", rejoin);
$("haltRetry").addEventListener("click", () => { ui.halt.hidden = true; ascii.ship.set(["SHIP: DOCKING..."]); net.retry(); });

// New log lines show for 3 s and go; the history stays behind the Log button (plan 15; nothing
// stays on screen uninvited).
const LOG_SHOW_MS = 3000;
function showLog(lines, loaded) {
  awayLines = lines.slice(-18);
  const fresh = loaded ? lines.slice(-4) : lines.length > prevLog.length ? lines.slice(prevLog.length) : lines.slice(-1);
  prevLog = lines.slice();
  // On load the consoles and the log flicker together; after that each new log line flickers in.
  renderLog(fresh, loaded ? "all" : "new");
  clearTimeout(logTimer); logTimer = setTimeout(() => renderLog([]), LOG_SHOW_MS);
  if (loaded) { ascii.catalog.flicker(); ascii.ship.flicker(); }
}
function renderLog(fresh, flicker = null) {
  const shown = logOpen ? awayLines : fresh, from = shown.length - fresh.length;
  const lines = shown.map((l, i) => [[String(l).toUpperCase(), i >= from ? "accent" : "dim"]]);
  ascii.awaylog.set(lines, { flicker: flicker === "all" ? true : flicker === "new" && fresh.length ? fresh.map((_, i) => from + i) : false });
}
function toast(text) { ascii.toast.set(text ? String(text).toUpperCase().split("\n") : [], { flicker: !!text }); clearTimeout(toastTimer); toastTimer = setTimeout(() => ascii.toast.set([]), 3000); }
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

// ---- the scene ----

function myShip() { return state && state.ships.find((s) => s.id === myShipId); }
function cell(v) { return v / CELL_UNITS; }
function extent() { return cell(Math.abs(state.sector.rim.x)) * 1.04; }
// The client clock (predict.js, docs/netcode.md): the server time your input lands at, advancing
// every frame and eased toward the server's, never backward. Planets, spins, ore and warps are
// functions of it; your ship is predicted to it; other ships are carried to it along their velocity.
function simNow() { return clock.now(performance.now()) ?? state.t; }
// The sim time the last frame was drawn at: picking between frames uses it, so a tap lands where
// the camera showed the moving surface, not where the surface has slid to since.
let drawnAt = 0;
function drawTime() { return drawnAt || simNow(); }
function planet(id) { return state.sector.planets.find((p) => p.id === id) ?? state.sector.moons?.find((p) => p.id === id); }
function moonsOf(sector) { return sector.moons ?? []; }
function sectorIndexShown() { const me = state && state.ships.find((s) => s.id === myShipId); return me ? me.sectorIndex : state.galaxy.home; }
function galaxy() { return galaxyOf(state.seed, state.galaxy.count); }
function curSector() { return galaxy().sectors[viewedIndex]; }
// A sector's place at the galaxy level, in world cells: lane units from the current sector, which sits at the origin.
function galaxyPos(index) { const g = galaxy(), s = g.sectors[index], c = curSector(); return { x: (s.x - c.x) * LANE_CELLS, y: (s.y - c.y) * LANE_CELLS }; }
function atGalaxy() { return focus.kind === "galaxy"; }
function inShownSector(ship) { return ship.sectorIndex === viewedIndex; }
function structure(id) { return state.structures.find((s) => s.id === id); }
// The face of a body that is shown as its surface (plan 54): the one the focused base or your ship
// is on, else the body's home face.
function shownFace(p) {
  const s = focus.kind === "structure" ? structure(focus.id) : null;
  if (s && s.plane === "surface" && s.planet === p.id) return s.face ?? homeFace(p);
  const me = myShip();
  if (me && me.surface === p.id && me.face != null) return me.face;
  return homeFace(p);
}
function layoutOf(p, face = shownFace(p)) { return surfaceLayout(state.sector.seed, p, face); }
const surfaceKeyOf = (p) => surfaceKey(p.id, shownFace(p));
// Is a thing on a body's surface on the face shown?
const onShownFace = (p, thing) => (thing.face ?? homeFace(p)) === shownFace(p);
function faceHalf(p) { return cell(p.radius) * 1.2; }

// The surface plane of a planet is drawn under the planet and moves with it (plans 16, 54): the face
// shown, its square of cells faceHalf in half-width, the face's area centroid at the planet's
// centre; k world cells per surface cell, (ox, oy) the world point of cell (0, 0)'s corner; R the
// solid's circumradius in world cells at that scale.
function surfaceFrame(p, t = drawTime()) {
  const layout = layoutOf(p), { pos } = planetAt(p, t), half = faceHalf(p), k = (2 * half) / layout.side, cx = cell(pos.x), cy = cell(pos.y);
  return { layout, k, half, cx, cy, ox: cx - layout.origin[0] * k, oy: cy - layout.origin[1] * k, R: layout.scale * k };
}
// A structure's grid in world cells: origin and the size of one of its cells.
function structureFrame(s, t = drawTime()) {
  if (s.plane === "surface") { const f = surfaceFrame(planet(s.planet), t); return axisFrame(f.ox + s.x * f.k, f.oy + s.y * f.k, f.k, gridCells(s), { surface: f }); }
  const o = structureOrigin(state, s, t);
  return axisFrame(cell(o.x), cell(o.y), cell(SPACE_CELL_UNITS), gridCells(s), { surface: null });
}
// The ship's own grid (plan 22), SN cells with the nose along +x (client/frame.js). In space it is
// half a structure's cell, centred on the ship and axis-aligned. On a surface (plan 59's amendment)
// it is the vehicle as drawn in flight: a piece SURFACE_SHIP_STEP of a surface cell, the pieces'
// footprint centred on the ship's point, turned to its heading, so build mode neither turns nor
// moves nor resizes the vehicle in the world.
function shipFrame(ship) {
  const w = shipWorld(ship);
  if (!ship.surface || w.k == null) return gridFrame({ cx: w.x, cy: w.y, px: SN / 2, py: SN / 2, step: cell(SPACE_CELL_UNITS) / 2, n: SN, surface: null });
  const [px, py] = shipPivot(ship);
  return gridFrame({ cx: w.x, cy: w.y, px, py, step: w.k * VS.SURFACE_SHIP_STEP, rot: predicted(ship).heading, n: SN, surface: null });
}
// The grid point a ship's mark turns about: the centre of its pieces' footprint (setShipMark), the
// grid's centre with none. Held while build mode is on, so a piece laid at the edge does not slide
// the vehicle under the pointer; the mark takes up the new footprint when build mode ends.
let editPivot = null;
function footprintCentre(pieces) {
  if (!pieces || !pieces.length) return [SN / 2, SN / 2];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of pieces) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x + 1); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y + 1); }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}
function shipPivot(ship) {
  if (!(editing && focus.kind === "ship" && ship.id === myShipId)) return footprintCentre(ship.pieces);
  if (!editPivot || editPivot.id !== ship.id) editPivot = { id: ship.id, at: footprintCentre(ship.pieces) };
  return editPivot.at;
}
// Where a ship is drawn: on its surface's plane, or at its place in space.
function shipWorld(ship, asGalaxy = atGalaxy()) {
  const p = predicted(ship);
  if (asGalaxy) return { ...galaxyShipPos(ship), k: null };
  if (ship.surface) { const f = surfaceFrame(planet(ship.surface)); return { x: f.ox + cell(p.x) * f.k, y: f.oy + cell(p.y) * f.k, k: f.k }; }
  return { x: cell(p.x), y: cell(p.y), k: null };
}
// A ship's mark at the galaxy level: at its sector, or along the lane by the warp's progress.
function galaxyShipPos(ship) {
  if (!ship.warp) return galaxyPos(ship.sectorIndex);
  const a = galaxyPos(ship.warp.from), b = galaxyPos(ship.warp.to), t = Math.min(1, Math.max(0, (simNow() - ship.warp.t0) / Math.max(ship.warp.t1 - ship.warp.t0, 1e-6)));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
// Which surface plane is shown: the focused planet's, or the one a focused structure stands on.
function shownSurface() {
  if (focus.kind === "surface") return focus.id;
  if (focus.kind === "structure") { const s = structure(focus.id); return s && s.plane === "surface" ? s.planet : null; }
  if (focus.kind === "ship") { const me = myShip(); return me ? me.surface : null; }
  return null;
}

const wreckLayer = createWreckLayer(view, C);
const sceneObjects = { orbits: [], moonOrbits: [], planets: new Map(), ore: new Map(), ships: new Map(), structures: new Map() };
const droneMarks = createDroneMarks(view, C); // drones (plan 17): marks and routes, client/drones.js
const shapeOf = (b) => b.shape || "cube";
let ground = null, star = null, shipPieces = null, stars = null, surface = null;
let selRing = null, selSquare = null;
let figureBody = null, figureLoad = null, layerOutline = null, gridSub = null, gridOutline = null, planetRing = null, zoneDim = null, zoneLit = null, perimeter = null, perimeterBase = null;

function buildSector() {
  buildSectorStatic();
  shipPieces = shipModel();
  figureBody = view.solid(); figureLoad = view.solid();
  figureBody.set(figureModel()); figureLoad.set([{ kind: "box", x: -B * 1.5, y: B * 1.5, z: B, w: B * 3, d: B, h: B * 2, color: C.PEACH }]);
  layerOutline = view.stroke({ shape: "square", color: C.GRID, dash: true }); gridSub = view.stroke({ shape: "subcell" }); gridOutline = view.stroke({ shape: "square", color: C.DIM });
  // A surface base's buildable cells in build mode (plan 60): the outline of the cells its area touches.
  planetRing = view.stroke({ shape: "circle", color: C.LAV, opacity: 0.4 });
  // A planet's space (plan 13): dim when your ship is near it, lit chartreuse while the ship holds there.
  zoneDim = view.stroke({ shape: "circle", color: C.LAV, opacity: 0.18, segments: 128 }); zoneLit = view.stroke({ shape: "circle", color: C.FLAG, opacity: 0.85, segments: 128 });
  // The selection's ring (plan 44), chartreuse, over the bodies.
  selRing = view.stroke({ shape: "circle", color: C.FLAG, opacity: 0.95, segments: 64 }); view.overlay(selRing, true);
  // A selected rock is its cell's square at the pile's top (plan 63), not a ring over its neighbours.
  selSquare = view.stroke({ shape: "square", color: C.FLAG }); view.overlay(selSquare, true);
  buildOrderMarks();
  // A surface base's area (plan 60): a dashed lavender circle on the ground while the vehicle is inside it.
  perimeter = view.stroke({ shape: "circle", color: C.LAV, segments: 160, dash: true });
  buildGalaxy();
  if (bench.n) buildBench();
}
// What is built per sector: the orbits, the world grid at its extent, the sky from the sector's seed, the star.
function buildSectorStatic() {
  const { sector } = state, E = extent();
  for (const p of sector.planets) { const ring = view.stroke({ shape: "trail", color: C.LAV, opacity: 0.4 }); ring.place(0, 0, 0, cell(p.orbit)); sceneObjects.orbits.push(ring); }
  for (const m of moonsOf(sector)) sceneObjects.moonOrbits.push(view.stroke({ shape: "trail", color: C.LAV, opacity: 0.4 }));
  // Landroid's world grid: Eigengrau2 lines per cell, every tenth heavier, under the flashlight fade.
  ground = view.stroke({ grid: { cx: 0, cy: 0, n: Math.ceil(E), step: 1, color: C.EIGENGRAU2, opacity: 1, major: 10 } });
  ground.line.userData.radius = E * 4;
  stars = view.starfield(hashSeed(sector.seed + ":stars"));
  star = view.solid({ body: shapeOf(sector.star), color: C.FLAG });
}
// The view moves to another sector (your ship warped): the per-sector objects are torn down and
// rebuilt from the new sector; a focus inside the old sector returns to the system level, and a
// warp the view waited for at the galaxy level steps into the new system.
function switchSector(idx) {
  viewedIndex = idx; state.sector = state.sectors[idx];
  for (const r of sceneObjects.orbits) r.remove(); sceneObjects.orbits = [];
  for (const r of sceneObjects.moonOrbits) r.remove(); sceneObjects.moonOrbits = [];
  for (const o of sceneObjects.planets.values()) { o.body.remove(); o.label.remove(); o.marker.remove(); } sceneObjects.planets.clear();
  for (const o of sceneObjects.ore.values()) o.remove(); sceneObjects.ore.clear();
  if (surface) { surface.remove(); surface = null; }
  ground.remove(); star.remove(); trails.clear(); drawn.planets.clear();
  buildSectorStatic();
  galaxyObjs.laneKey = -1; galaxyObjs.hotKey = "";
  // A focus left in the old sector is repaired by afterState's reconcile (plan 43); the pose jumps to the new sector here.
  view.rig.set(levelPose(), { animate: false });
}
// Arrival from a warp (plan 41) is one fast transition of about WARP_ARRIVAL_MS: the galaxy view,
// framed where the ship left (the old sector, now off the origin), runs along the lane to the new
// sector, then the standard morph steps in to its system level. Reduced motion cuts straight there
// (the rig cuts every tween then).
const WARP_ARRIVAL_MS = 1200, WARP_LANE_MS = WARP_ARRIVAL_MS - MORPH_MS;
let warpArrival = 0;
// Sound from the state diff (plan 25, Where cues come from): the first state and a resync are a
// baseline and play nothing; situation changes play their cue and, for a base, planet or system,
// its arrival signature; the rest of cuesOf's cues are quantized to the next eighth.
function soundOnState(prev, next, type) {
  if (!prev || type === "sync" || !myShipId) return;
  const me = next.ships.find((s) => s.id === myShipId), was = prev.ships.find((s) => s.id === myShipId);
  const sit = VS.situationOf(next, me), old = VS.situationOf(prev, was);
  for (const c of cuesOf(prev, next, myShipId)) {
    if (c.source === "other") { const s = next.ships.find((x) => x.id === c.ship); sound.cue(c.cue, sound.nextEighth(), { level: 0.6, pan: panTo(me, s) }); }
    else sound.cue(c.cue, c.source === "situation" ? null : sound.nextEighth());
  }
  // Products made in this sector (plan 62): one scheduler stamps each with the next half beat, where its block pulses
  // and its tone pair sounds; another player's base is softer and panned.
  const made = productsOf(prev, next, myShipId, (s) => sectorIndexOfStructure(next, s) === me?.sectorIndex, (g) => (next.structures.includes(g) ? gasAt(next, g) : null));
  // The sector is read from the state given, never from the module's variable: this runs while a new state lands.
  const sectorOf = (i) => next.sectors[i] ?? next.sector ?? next.sectors[next.galaxy.home];
  if (made.length) for (const p of schedulePulses(made, sectorOf(me?.sectorIndex))) {
    const g = next.structures.find((x) => x.id === p.owner) ?? next.ships.find((x) => x.id === p.owner);
    sound.product(p.item, itemOf(p.item)?.stage ?? "material", p.mine ? { at: p.at } : { at: p.at, level: 0.6, pan: panTo(me, g) });
  }
  if (sit.place === old.place && sit.at === old.at && sit.sector === old.sector) return;
  if (sit.place === "pad") { const s = next.structures.find((x) => x.id === sit.at); sound.arrive("base", s?.name ?? String(sit.at), s?.tune ?? null); }
  else if (sit.place === "surface" && old.place !== "surface") { const sec = sectorOf(sit.sector), body = sec?.planets.find((p) => p.id === sit.at) ?? sec?.moons?.find((p) => p.id === sit.at); sound.arrive("planet", body?.name ?? String(sit.at)); }
  else if (old.place === "warp" && sit.place !== "warp") sound.arrive("system", next.sectors[sit.sector]?.name ?? String(sit.sector));
}
// Left or right of the player, for another grid's sounds: -1..1 from the sign and size of the x difference.
function panTo(me, g) { if (!me || !g || me.x == null || g.x == null) return 0; return Math.max(-1, Math.min(1, (g.x - me.x) / 20000)); }
function arriveFromWarp(from) {
  clearTimeout(warpArrival);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { applyView({ ...VS.initialView() }, { animate: false }); return; }
  applyView({ ...VS.initialView(), kind: "galaxy", zoom: VS.midZoom("galaxy") }, { animate: false });
  pan = galaxyPos(from); view.rig.set(levelPose(), { animate: false });
  pan = { x: 0, y: 0 }; view.rig.set(levelPose(), { ms: WARP_LANE_MS });
  warpArrival = setTimeout(() => { if (focus.kind === "galaxy") setFocus({ kind: "system", id: null }); }, WARP_LANE_MS);
}
// The galaxy's objects (plan 41): a dot per sector in its class colour (a small body once visited, an
// outline until then), the lanes faded with the current sector's at full, the current sector's ring,
// the home sector's chartreuse dashed square (a flag is edge-on from overhead), a station mark
// beside a sector that holds one of the crew's structures, one label.
const galaxyObjs = { dots: [], lanes: [], hot: [], bases: [], ring: null, flag: null, label: null, laneKey: -1 };
function buildGalaxy() {
  const g = galaxy();
  for (const s of g.sectors) galaxyObjs.dots.push({ body: view.solid({ body: "cube", color: STAR_COLORS[s.cls] }), circle: view.stroke({ shape: "circle", color: STAR_COLORS[s.cls], segments: 24 }) });
  for (const l of g.lanes) galaxyObjs.lanes.push(view.stroke({ color: C.LAV, max: 2, opacity: 0.28 }));
  for (let i = 0; i < 8; i++) galaxyObjs.hot.push(view.stroke({ color: C.LAV, max: 2 }));
  galaxyObjs.ring = view.stroke({ shape: "circle", color: C.FLAG, segments: 48 });
  galaxyObjs.flag = view.stroke({ shape: "square", color: C.FLAG, dash: true });
  galaxyObjs.label = view.label(C.LAV, 3);
  galaxyObjs.key = "";
}
function drawGalaxy(on, minPx, a = 1) {
  const g = galaxy(), cur = viewedIndex, sel = galaxySelected ?? cur, hotLanes = on ? lanesFrom(g, cur) : [];
  if (on && galaxyObjs.laneKey !== cur) {
    galaxyObjs.laneKey = cur;
    g.lanes.forEach((l, i) => { const a = galaxyPos(l[0]), b = galaxyPos(l[1]); galaxyObjs.lanes[i].set([[a.x, a.y, 0], [b.x, b.y, 0]]); });
  }
  galaxyObjs.lanes.forEach((l) => showAt(l, on, a));
  const hotKey = on ? `${cur}|${hotLanes.length}` : galaxyObjs.hotKey;
  galaxyObjs.hot.forEach((l, i) => { const h = hotLanes[i]; showAt(l, on && !!h, a); if (h && hotKey !== galaxyObjs.hotKey) { const a = galaxyPos(h[0]), b = galaxyPos(h[1]); l.set([[a.x, a.y, 0.01], [b.x, b.y, 0.01]]); } });
  galaxyObjs.hotKey = hotKey;
  const withBases = new Set(on ? state.structures.filter((s) => !isNpcId(s.id)).map((s) => sectorIndexOfStructure(state, s)) : []);
  // NPC bases, once their sector is known, as pink marks on the other side (plan 49).
  const withNpc = new Set(on ? state.structures.filter((s) => isNpcId(s.id)).map((s) => sectorIndexOfStructure(state, s)) : []);
  galaxyObjs.npc ??= [];
  let bases = 0, npcs = 0;
  for (const s of g.sectors) {
    const d = galaxyObjs.dots[s.index], p = galaxyPos(s.index), visited = state.galaxy.visited.includes(s.index), r = on ? minPx(6, p.x, p.y) : 1;
    showAt(d.body, on && visited, a); showAt(d.circle, on && !visited, a);
    if (!on) continue;
    if (visited) d.body.place(p.x, p.y, 0, r); else d.circle.place(p.x, p.y, 0, r);
    if (withBases.has(s.index)) {
      let b = galaxyObjs.bases[bases]; if (!b) { b = view.solid(); b.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.LAV }]); galaxyObjs.bases.push(b); }
      const bs = minPx(5, p.x, p.y); showAt(b, true, a); b.group.position.set(p.x + r * 2.2, p.y + r * 2.2, 0); b.group.scale.setScalar(bs); bases++;
    }
    if (withNpc.has(s.index)) {
      let b = galaxyObjs.npc[npcs]; if (!b) { b = view.solid(); b.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.PINK }]); galaxyObjs.npc.push(b); }
      const bs = minPx(5, p.x, p.y); showAt(b, true, a); b.group.position.set(p.x - r * 2.2, p.y + r * 2.2, 0); b.group.scale.setScalar(bs); npcs++;
    }
  }
  for (let i = bases; i < galaxyObjs.bases.length; i++) galaxyObjs.bases[i].group.visible = false;
  for (let i = npcs; i < galaxyObjs.npc.length; i++) galaxyObjs.npc[i].group.visible = false;
  showAt(galaxyObjs.ring, on, a); showAt(galaxyObjs.flag, on, a); galaxyObjs.label.show(on && a >= 0.5);
  if (!on) return;
  const c = galaxyPos(cur), h = galaxyPos(g.home), l = galaxyPos(sel);
  galaxyObjs.ring.place(c.x, c.y, 0.02, minPx(12, c.x, c.y));
  galaxyObjs.flag.place(h.x, h.y, 0.02, minPx(9, h.x, h.y));
  galaxyObjs.label.place(l.x, l.y, minPx(14, l.x, l.y), `${g.sectors[sel].name.toUpperCase()}  ${g.sectors[sel].cls}`);
}

// The figure turns to face where it walks, easing over about 0.15 s (three time constants).
const FIGURE_TURN_TAU = 0.05;
function turnToward(angle, goal, dt) { return angle + Math.atan2(Math.sin(goal - angle), Math.cos(goal - angle)) * (1 - Math.exp(-dt / FIGURE_TURN_TAU)); }
// A second figure model for the trips the sim steps (mining), one per ship.
const shipFigures = new Map();
function shipFigureObjects(id) {
  let o = shipFigures.get(id);
  if (!o) { o = { body: view.solid(), load: view.solid() }; o.body.set(figureModel()); o.load.set([{ kind: "box", x: -B * 1.5, y: B * 1.5, z: B, w: B * 3, d: B, h: B * 2, color: C.PEACH }]); shipFigures.set(id, o); }
  return o;
}

// The page's ship: three full-height cube layers, foundation with two thruster slopes, interior,
// roof with the cockpit and gun in cyan, a convex nose. Centred on the origin, nose along +x.
function shipModel() {
  const L = C.LAV, cells = [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [2, 0], [3, 0], [2, 2], [3, 2], [1, 0], [1, 2], [4, 0]];
  const pieces = [], at = (i, j, z, p) => pieces.push({ x: i - 3, y: j - 1.5, z, w: 1, d: 1, h: 1, ...p });
  for (const [i, j] of cells) for (const z of [0, 1, 2]) {
    const roofColor = z === 2 && ((i === 2 && j === 1) || (i === 4 && j === 0)) ? C.CYAN : L;
    if (i === 1 && (j === 0 || j === 2)) at(i, j, z, z === 0 ? { kind: "slope", dir: "W", color: C.PEACH } : { kind: "slope", dir: "W", color: L });
    else at(i, j, z, { kind: "box", color: roofColor });
  }
  for (const z of [0, 1, 2]) at(5, 1, z, z === 1 ? { kind: "box", color: L } : { kind: "slope", dir: "E", profile: "convex", color: L });
  return pieces;
}

function shipObjects(ship) {
  let o = sceneObjects.ships.get(ship.id);
  const mine = ship.id === myShipId;
  if (o && o.mine !== mine) { for (const h of Object.values(o)) h?.remove?.(); o = null; }
  if (o) { setShipMark(o, ship); return o; }
  o = { station: view.solid(), heading: view.stroke({ color: mine ? C.CYAN : C.LAV, max: 2 }), thrust: view.stroke({ color: C.PEACH, max: 2 }), trail: view.stroke({ color: mine ? C.CYAN : C.GRID, max: TRAIL_LENGTH, dash: true }), marker: view.stroke({ shape: "square", color: C.FLAG, dash: true }), label: view.label(mine ? C.CYAN : C.LAV, mine ? 3 : 1), mine };
  setShipMark(o, ship);
  sceneObjects.ships.set(ship.id, o);
  return o;
}
// A ship's mark at the map levels is drawn from its own pieces (plan 22), centred on the pieces'
// footprint with the nose along +x as on its grid, so an edit shows everywhere the ship is drawn;
// the page's model stands in only for a ship with no pieces.
// One object at every zoom (plan 65): at the ship tier the same pieces stand on the ship's grid, your
// own with the roof lifted when it is off.
function setShipMark(o, ship) {
  const pieces = ship.pieces || [], lifted = roofOff && focus.kind === "ship" && ship.id === myShipId, key = pieces.length ? piecesKey(pieces, lifted, ship.items) : "model";
  if (o.markKey === key) return;
  o.markKey = key;
  if (!pieces.length) { o.station.set(shipPieces); return; }
  const [cx, cy] = footprintCentre(pieces);
  o.markOffset = { ox: cx, oy: cy };
  o.station.set(pieceModels(pieces, lifted, ship.items).map((m) => ({ ...m, x: m.x - cx, y: m.y - cy })));
}
function planetObjects(p) {
  let o = sceneObjects.planets.get(p.id);
  if (o && o.explored === p.explored) return o;
  if (o) { o.body.remove(); o.label.remove(); } else o = { marker: view.stroke({ shape: "square", color: C.FLAG, dash: true }) };
  o.explored = p.explored;
  o.body = view.solid({ body: shapeOf(p), color: p.explored ? C.LAV : C.PINK, ring: p.ring });
  o.label = view.label(p.explored ? C.LAV : C.PINK, 2);
  sceneObjects.planets.set(p.id, o);
  return o;
}
function oreObjects(id) {
  let o = sceneObjects.ore.get(id);
  if (!o) { o = view.solid(); o.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.PEACH }]); view.overlay(o, true); sceneObjects.ore.set(id, o); }
  o.seen = true;
  return o;
}
// The surface plane (plan 16), built once per planet shown: the ground lattice, the wall at the
// edge, rock as low dark blocks, ore fields as peach rings with what is left, all in surface cells
// under one scale. The body stays drawn under it, posed so its top face is the ground (faceground.js).
// The surface's drawn things, rebuilt when the face, its cleared cells or (at most every
// FOG_REBUILD_MS) the crew's seen cells change.
let fogBuiltAt = 0;
function surfaceObjects(p) {
  const key = surfaceKeyOf(p), n = layoutOf(p).side, bits = seenBits(key, n), now = performance.now();
  const base = `${key}|${state.surfaces[key]?.cleared?.length ?? 0}`;
  if (surface && surface.key === base && (surface.bits === bits || now - fogBuiltAt < FOG_REBUILD_MS)) return surface;
  fogBuiltAt = now;
  if (surface) surface.remove();
  const { layout } = surfaceFrame(p), rock = [], cleared = new Set(state.surfaces[key]?.cleared ?? []);
  // Interior rock low and dark, the border range (plan 54) higher and in the body's line colour,
  // each only where the crew has seen.
  for (let y = 0; y < layout.side; y++) for (let x = 0; x < layout.side; x++) {
    if (!isSeen(bits, n, x, y)) continue;
    const g = layout.ground(x, y);
    // A rock pile stacks one ROCK_LEVEL box a level (rock clusters, 2 to 5 levels).
    if (g === ROCK && !cleared.has(y * layout.side + x)) for (let l = 0; l < Math.max(1, layout.height[y * layout.side + x]); l++) rock.push({ kind: "box", x, y, z: l * ROCK_LEVEL, w: 1, d: 1, h: ROCK_LEVEL, color: C.EIGENGRAU3 });
    else if (g === RANGE) rock.push({ kind: "box", x, y, z: 0, w: 1, d: 1, h: RANGE_HEIGHT, color: C.DIM });
  }
  // The lattice is drawn every 16 cells (a Bolo map is 256 a side).
  const grid = view.stroke({ grid: { cx: layout.side / 2, cy: layout.side / 2, n: layout.side / 32, step: 16, opacity: 0.9 } });
  grid.line.userData.radius = layout.side * 4;
  // Rock is one box drawn once per level (plan 65), not every box's corners.
  const rocks = view.solid({ instanced: true }); rocks.set(rock);
  // A field is its ore symbol (plan 54); its ground is tinted only while your ship stands in it.
  // Labels are created without colour here; drawSurface colours each label by ore type.
  const fields = layout.fields.map(() => ({ label: view.label(C.PEACH, 1) }));
  // Samples (plan 56): a cyan lozenge on each sample cell, keyed by cell, shown while it stands and is seen.
  const samples = new Map(samplesFor(state, p, shownFace(p)).map((q) => { const label = view.label(C.CYAN, 1); label.el.classList.add("smp"); return [`${q.x},${q.y}`, label]; }));
  // The ground's outline is the body's top face (render/faceground.js), in the body's line colour;
  // the sim's square map sits inside it, its wall a dim hairline.
  const edge = view.stroke({ color: p.explored ? C.LAV : C.PINK, max: 8, closed: true }), fog = makeFog(layout, key);
  edge.set(layout.polygon, 0);
  const hide = () => { grid.show(false); rocks.group.visible = false; edge.show(false); fog.mesh.visible = false; for (const f of fields) f.label.show(false); for (const l of samples.values()) l.show(false); };
  surface = { id: p.id, key: base, bits, layout, grid, rocks, fields, samples, edge, fog, shown: true, hide, remove() { grid.remove(); rocks.remove(); edge.remove(); fog.remove(); for (const f of fields) f.label.remove(); for (const l of samples.values()) l.remove(); } };
  return surface;
}
// Fog of war (plan 54): the ground your crew has seen is lit, a texture of one texel per surface
// cell in the ground colour; ground nobody has seen stays the background,
// and its rock, range and fields are not drawn (surfaceObjects). The server sends the crew's seen
// cells for the surface your ship is on (state.fog); any other face shown is unseen.
// The texture lies FOG_DEPTH_CELLS under the plane, between it and the body's face (FACE_DEPTH_CELLS
// under), so the lines and flat pieces on the plane draw over it.
const ROCK_LEVEL = 0.5, FOG_DEPTH_CELLS = 0.025, RANGE_HEIGHT = 1.5, HOVER_TAU = 0.12, CROSS_HOVER_TAU = 0.4, CROSS_EASE_MS = 900;
// The ground's top at a surface cell, in cells: a rock pile's levels (none once cleared), the range's crest, else 0.
function groundTop(p, x, y) {
  const layout = layoutOf(p), g = layout.ground(Math.floor(x), Math.floor(y)), i = Math.floor(y) * layout.side + Math.floor(x);
  // Past the face's edge (OFF) the ship is mid-crossing: it keeps the range's crest height, so the edge is not a step down (#179).
  if (g === RANGE || g === OFF) return RANGE_HEIGHT;
  if (g !== ROCK || (state.surfaces[surfaceKeyOf(p)]?.cleared ?? []).includes(i)) return 0;
  return Math.max(1, layout.height[i]) * ROCK_LEVEL;
}
const SEEN_RGB = new THREE.Color(C.TOP), FIELD_RGB = new THREE.Color(C.PEACH), FOG_REBUILD_MS = 400;
// Seen ground is square tiles, each a little brighter or darker than the ground colour (plan 54):
// TILE_SHADE either way, hashed from the cell so it never changes. The field the ship stands in is
// tinted FIELD_TINT toward the ore colour; the others show only as their ore's symbol.
const TILE_SHADE = 0.06, FIELD_TINT = 0.16;
const tileShade = (x, y) => { let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1; };
// The crew's seen cells of a surface, decoded, or null when none have come.
let fogCache = { raw: null, key: null, n: 0, bits: null };
function seenBits(key, n) {
  const raw = state.fog && state.fog.key === key ? state.fog.bits : null;
  if (raw !== fogCache.raw || key !== fogCache.key || n !== fogCache.n) fogCache = { raw, key, n, bits: raw ? decodeBits(raw, Math.ceil((n * n) / 8)) : null };
  return fogCache.bits;
}
const isSeen = (bits, n, x, y) => !!bits && x >= 0 && y >= 0 && x < n && y < n && !!(bits[(y * n + x) >> 3] & (1 << ((y * n + x) & 7)));
function makeFog(layout, key) {
  const n = layout.side, data = new Uint8Array(n * n * 4), tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -1; view.scene.add(mesh);
  let last, lastField, hidden = false;
  const seen = (x, y) => isSeen(seenBits(key, n), n, x, y);
  const inField = (fd, x, y) => Math.hypot(x - fd.x, y - fd.y) <= fd.r;
  // Each cell's field (or -1), and each field's ore colour: every field is tinted toward its ore's colour, the one you stand in more.
  const owner = new Int16Array(n * n).fill(-1), oreRgb = layout.fields.map((fd) => new THREE.Color(oreColour(fd.ore)));
  layout.fields.forEach((fd, i) => { for (let y = Math.max(0, Math.floor(fd.y - fd.r)); y <= Math.min(n - 1, Math.ceil(fd.y + fd.r)); y++) for (let x = Math.max(0, Math.floor(fd.x - fd.r)); x <= Math.min(n - 1, Math.ceil(fd.x + fd.r)); x++) if (inField(fd, x, y)) owner[y * n + x] = i; });
  // field: the index of the field the ship stands in on this face, or -1.
  function draw(f, a, field = -1) {
    const bits = seenBits(key, n);
    if (bits !== last || field !== lastField) {
      last = bits; lastField = field;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = (y * n + x) * 4, lit = layout.onFace(x, y) && isSeen(bits, n, x, y), s = 1 + TILE_SHADE * tileShade(x, y), k = owner[y * n + x];
        const c = k >= 0 ? oreRgb[k] : FIELD_RGB, t = k < 0 ? 0 : k === field ? FIELD_TINT * 2 : FIELD_TINT;
        data[o] = Math.min(255, Math.round(255 * s * (SEEN_RGB.r + (c.r - SEEN_RGB.r) * t)));
        data[o + 1] = Math.min(255, Math.round(255 * s * (SEEN_RGB.g + (c.g - SEEN_RGB.g) * t)));
        data[o + 2] = Math.min(255, Math.round(255 * s * (SEEN_RGB.b + (c.b - SEEN_RGB.b) * t)));
        data[o + 3] = lit ? 255 : 0;
      }
      tex.needsUpdate = true;
    }
    mesh.visible = view.fade({ mesh }, a) && !hidden;
    mesh.position.set(f.ox + (n * f.k) / 2, f.oy + (n * f.k) / 2, -FOG_DEPTH_CELLS * f.k); mesh.scale.set(n * f.k, n * f.k, 1);
  }
  return { mesh, draw, seen, hide(on) { hidden = on; if (on) mesh.visible = false; }, remove() { view.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); tex.dispose(); } };
}
// ---- block status (plan 62) ----
// One scheduler for a production's pulse and its tone: both at the next half beat of the sector's piece (plan 25's
// tempo, read from the seed and star class as sound.js does, so the grid holds with sound off).
const pulses = createScheduler(), pulseLog = [];
let tempoOf = { key: "", tempo: 52 };
function musicTempo(sector = state?.sector) {
  const seed = sector?.seed ?? "LIBRA", cls = sector?.star?.cls ?? sector?.cls ?? "G", key = seed + "|" + cls;
  if (key !== tempoOf.key) tempoOf = { key, tempo: scorePiece(seed, cls).tempo };
  return tempoOf.tempo;
}
function schedulePulses(events, sector) {
  const now = Date.now() / 1000, tempo = musicTempo(sector), out = pulses.schedule(events, now, tempo);
  for (const p of out) { pulseLog.push({ seen: now, at: p.at, tempo, item: p.item, owner: p.owner, piece: p.piece }); if (pulseLog.length > 64) pulseLog.shift(); }
  return out;
}
const itemColour = (name) => itemOf(name)?.colour ?? C.DIM;
const flashColour = new THREE.Color(), flashTo = new THREE.Color();
const isProducer = (q) => !!machineOf(q.block) || q.block === "condenser";
// Running: a batch with time left, or a lit Condenser with room; neither dark nor paused (plan 48).
function runningItem(q, grid) {
  if (!q.welded || q.dark || q.paused) return null;
  if (q.block === "condenser") return q.acc != null && q.acc < CONDENSER_SECONDS - 1e-6 && state.structures.includes(grid) ? gasAt(state, grid) : null;
  return q.batch && q.batch.left > 1e-9 ? q.batch.out : null;
}
// The overlays on a grid's producers this frame: a pulse (scaled copy, lines flashing the product's colour), else a
// running machine's breathing lines in the colour of what it makes. (ox, oy) is the station's offset of the pieces.
function blockStatus(station, grid, { ox = 0, oy = 0, lifted = false } = {}) {
  const now = Date.now() / 1000, reduced = REDUCED_MOTION.matches, list = [];
  for (const q of grid.pieces ?? []) {
    if (!q.welded || !isProducer(q) || (lifted && q.z === LAYERS - 1)) continue;
    const key = `${q.id}|${q.block}|${q.x},${q.y},${q.z}|${q.dir}|${ox},${oy}`, models = () => pieceParts(q).map((m) => ({ ...m, x: m.x - ox, y: m.y - oy }));
    const at = { px: q.x + 0.5 - ox, py: q.y + 0.5 - oy, pz: q.z };
    const p = pulses.pulseOf(grid.id, q.id, now, reduced);
    // The scaled copy hides the block under it, so its lines run at full opacity from the product's colour back to
    // the block's own; under reduced motion the flash is lines over the block, fading.
    if (p && p.k > 0.004) { list.push({ key: "p|" + key, models, faces: !reduced, color: reduced ? itemColour(p.item) : "#" + flashColour.set(pieceModel(q).color).lerp(flashTo.set(itemColour(p.item)), p.k).getHexString(), opacity: reduced ? p.k : 1, scale: p.scale, ...at }); continue; }
    const item = runningItem(q, grid);
    if (item) list.push({ key: "r|" + key, models, faces: false, color: itemColour(item), opacity: breathe(now, musicTempo(), dayEpoch(now), reduced), scale: 1, ...at });
  }
  station.fx(list);
}
// A structure's pieces as one station, rebuilt when a piece changes (or the roof lifts on the
// focused one); frames are dashed chartreuse until welded.
function structureObjects(s) {
  let o = sceneObjects.structures.get(s.id);
  if (!o) { o = { station: view.solid(), label: view.label(C.LAV, 1), key: "" }; sceneObjects.structures.set(s.id, o); }
  const lifted = roofOff && focus.kind === "structure" && focus.id === s.id;
  // At the ship level the structure the ship is docked at is drawn as dashed frames, so its block does not wall off the small grid.
  const me = myShip(), ghosted = focus.kind === "ship" && !!me && dockedStructure(state, me) === s;
  const key = piecesKey(s.pieces, lifted, s.items) + (ghosted ? "|ghost" : "");
  if (key !== o.key) {
    o.key = key;
    o.station.set(pieceModels(s.pieces, lifted, ghosted ? null : s.items).map((m) => (ghosted ? { ...m, frame: true, color: m.frame ? m.color : C.DIM } : m)));
    // Space structures are orbiters: drawn in front of the planet whose space they are in.
    view.overlay(o.station, s.plane === "space");
  }
  return o;
}
// A list of pieces as the station renderer's models: frames dashed chartreuse until welded, the
// roof lifted when asked; a flat block is the pad's outline, an extractor's cyan; a dark machine is dimmed (plan 48).
// Frames (pieces laid but not welded) draw only while editing; outside it a base or ship shows what is built (plan 21).
// items: the grid's pool, dealt over its bins as trays of item cubes (plan 62), so a change in the pool redraws.
// Worked out once per state: the pieces are a new array with each state message, the same one between them.
const pieceKeys = new WeakMap();
function piecesKey(pieces, lifted, items = null) {
  const tag = `${lifted ? 1 : 0}${editing ? 1 : 0}${pieces.length}`, c = pieceKeys.get(pieces);
  if (c && c.tag === tag && c.items === items) return c.key;
  const key = pieces.map((q) => q.id + (q.welded ? "w" : "f") + (q.dark || q.paused ? "d" : "") + q.dir + q.color + damageKey(q)).join() + (lifted ? "|roof" : "") + (editing && pieces.some((q) => !q.welded) ? "|edit" : "") + (items ? "|" + contentsKey(dealContents(items, pieces)) : "");
  pieceKeys.set(pieces, { tag, items, key });
  return key;
}
// A piece's models: its block's simple model (render/blockmodels.js) in its cell.
function pieceParts(q, z = q.z, frame = !q.welded) { return blockParts(q.block, pieceModel(q, z, frame)); }
function pieceModel(q, z = q.z, frame = !q.welded) {
  const color = frame ? C.FLAG : q.dark || q.paused ? C.DIM : damagedColor(q.block === "extractor" ? C.CYAN : q.color, q);
  return { kind: q.kind === "cube" ? "box" : q.kind === "flat" ? "pad" : q.kind, dir: q.dir, profile: q.profile, x: q.x, y: q.y, z, w: 1, d: 1, h: 1, color, frame };
}
function pieceModels(pieces, lifted, items = null) {
  const dealt = items ? dealContents(items, pieces) : null;
  return pieces.filter((q) => q.welded || editing).flatMap((q) => {
    const top = lifted && q.z === LAYERS - 1, parts = pieceParts(q, top ? q.z + ROOF_LIFT : q.z, !q.welded || top);
    // What a welded bin holds (plan 62): a tray of item cubes inside it.
    if (dealt?.has(q.id) && !top) parts.push(...contentParts(q.block, pieceModel(q, q.z, false), dealt.get(q.id), itemColour));
    return parts;
  });
}
// ---- the focus and the camera ----

// Where a ship is drawn now, in its plane's units, with its heading and thrust: your own ship from
// the prediction, the others carried along their velocity from the last state; both eased from
// where they were drawn when a new state arrives (predict.js).
const OTHERS_EXTRAPOLATE_S = 0.5;
function modelPose(ship, t) {
  if (ship.id === myShipId) { const p = own.pose(t); if (p) return p; }
  return { ...motion(state, ship, t - state.t, OTHERS_EXTRAPOLATE_S), heading: ship.heading, thrust: ship.thrust };
}
const poseFrame = (ship) => `${ship.sectorIndex}|${ship.surface ?? ""}|${ship.warp ? "warp" : ""}`;
// Poses are taken at the frame's clock (drawTime), so everything in a frame is drawn at one instant.
function predicted(ship, t = drawTime()) { return smoother.apply(ship.id, poseFrame(ship), modelPose(ship, t), performance.now()); }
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
function systemHalfH() { const E = extent(), aspect = view.width / view.height; return Math.max(E * 0.8, (E * 1.2) / aspect); }
function focusHalfH() { return levelHalfH(focus.kind, focus.id); }
// A tier's frame half-height at a zoom (plan 59): geometric between the wide end (0) and the close
// end (1) of plan 51's table, wide * (close / wide) ** zoom, so a notch looks the same size anywhere.
function levelHalfH(kind, id, z = viewZoom) {
  const wide = tierEndHalfH(kind, id, 0), close = tierEndHalfH(kind, id, 2);
  return wide * (close / wide) ** Math.min(1, Math.max(0, z));
}
// A tier's framing at one of plan 51's stops (0 wide, 1 mid, 2 close).
function tierEndHalfH(kind, id, s) {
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
function skyOpacity() {
  // The body whose ground is drawn, whatever tier the view names (plan 65).
  const sid = shownSurface() ?? (faceEase.b > 0 ? faceEase.id : null);
  if (!sid || !planet(sid)) return 1;
  const surfH = levelHalfH("surface", sid, 1), planetH = levelHalfH("planet", sid, VS.midZoom("planet")), t = Math.min(1, Math.max(0, (view.rig.shown.halfH - surfH) / (planetH - surfH)));
  return t * t * (3 - 2 * t);
}
// A level's pose (plan 39's rule for the world camera): SKY_DOLLY system radii out on the view
// axis, the lens following the level's half-height, so the system level sees about 18 degrees
// and every closer level a fraction of one.
function levelPose() {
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
function viewRecord() { return { kind: focus.kind, id: focus.id ?? null, editing, zoom: viewZoom, back: viewBack }; }
function viewCtx() { return { state, me: myShip(), view: viewRecord(), selection }; }
function go(ev, opts) {
  if (!state) return false;
  // A view event of the player's (a zoom, a level, build mode, Escape) ends an approach.
  if (approach) endApproach();
  const r = VS.step(viewCtx(), ev);
  // Sight (plan 47's Sensor): the orbit, system and galaxy views open only once the crew has a Sensor.
  const blind = r.view && r.view.kind !== focus.kind ? canZoomOut(state, myShip(), r.view.kind) : null;
  // A zoom run that meets the end of a tier stops there quietly (plan 59's detent); a press says why.
  if (r.reason || blind) { if (!(opts && opts.quiet) && !r.end) toast(r.reason || blind); return false; }
  applyView(VS.repair({ ...viewCtx(), view: r.view }), opts);
  return true;
}
// A step between tiers (or into or out of build mode) is one move whose length follows its distance
// on the zoom line (plan 65, render/zoom.js: 60 ms a doubling, 200 to 900 ms; build mode's tilt takes
// at least a turn's time); a zoom within a
// tier eases out over `ms` (ZOOM_EASE_MS by default, 0 or animate false to cut, as the pinch does).
// A zoom that lands while a move is in flight retargets it rather than restarting it, so a wheel
// or trackpad stream moves the frame with every event.
function applyView(next, { animate = true, ms = ZOOM_EASE_MS } = {}) {
  const prev = viewRecord();
  if (JSON.stringify(prev) === JSON.stringify(next)) return false;
  if (prev.editing && !next.editing) setEditing(false);
  const moved = next.kind !== prev.kind || next.id !== prev.id;
  if (moved && next.kind === "galaxy") galaxySelected = null;
  if (moved && next.kind !== "galaxy") { galaxySelected = null; if (selection && selection.kind === "sector") selection = null; }
  if (moved) pan = { x: 0, y: 0 };
  focus = { kind: next.kind, id: next.id };
  viewZoom = next.zoom; viewBack = next.back ?? null;
  if (next.editing && !editing) setEditing(true);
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
function setFocus(next, { animate = true, back = false } = {}) { go({ type: "focus", focus: next, back }, { animate }); }
// The view from below and the lattice exist only in build mode (plan 59).
function buildingMode() { return editing; }
// The camera below the ground plane: a building mode at a negative elevation.
function underground() { return buildingMode() && levelElevationShown() < 0; }
function levelOf() { return VS.levelOf(viewCtx()); }
// The zoom button's caption: the level in a word or two.
const SHORT_LEVEL = { galaxy: "Galaxy", system: "System", planet: "Orbit", surface: "Surface", base: "Base", ship: "Ship" };
function levelName(level) { return (LEVELS.find(([l]) => l === level) || [, level])[1]; }
// A row's target, or why it is shut: off the ship's path (view-state.js), or beyond sight without a Sensor (go()'s own check).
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
  if (me.warp) return { to, name, ok: false, reason: "WARPING" };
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
  toast(`WARP TO ${w.name}`);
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
  if (a.id === "descend" && a.msg) { net.send(a.msg); return; }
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
  followFounded();
}
// At load the surface your ship stands on is built, hidden, and every material in the scene is
// compiled (plan 65), so the first frame that shows the ground does not wait on its geometry or its shader.
function warmSurface(me) {
  const p = me.surface && inShownSector(me) ? planet(me.surface) : null;
  if (p && !surface) { surfaceObjects(p); surface.shown = false; surface.hide(); }
  view.compile();
}
// The first state with your ship opens at its planet's orbit, holds there OPEN_HOLD_MS, then zooms
// to where the ship is: the base whose pad it is on, else the surface it is on (reduced motion cuts there).
const OPEN_HOLD_MS = 600, SURFACE_BASE_LIFT = 0.02;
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
let approach = null, approachOrder = null;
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
function stepApproach(now) {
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
let landing = null, lastShipDrawn = null;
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
function stepLanding(now) {
  const me = myShip();
  if (!me || landing.at !== VS.situationOf(state, me).at) { landing = null; return false; }
  if (now - landing.t0 < landing.frameMs) { const p = landingPose(); view.rig.follow(p.centre, undefined, p.halfH); return true; }
  if (!landing.easing) { landing.easing = true; view.rig.set(levelPose(), { ms: landing.easeMs }); }
  if (now - landing.t0 >= landing.frameMs + landing.easeMs) landing = null;
  return false;
}

// ---- drawing ----

let last = performance.now(), track = null;
// __dbg("perf") (plan 64): the intervals between the last PERF_FRAMES frames, and the renderer's counts for one
// whole frame (the renderer draws three passes a frame, so its counters are reset here, not per pass).
const PERF_FRAMES = 120, perf = { ms: new Float32Array(PERF_FRAMES), n: 0, last: 0 };
view.renderer.info.autoReset = false;
function perfReport() {
  const n = Math.min(perf.n, PERF_FRAMES), ms = [...perf.ms.slice(0, n)].sort((a, b) => a - b), r = view.renderer.info;
  const at = (q) => (n ? +ms[Math.min(n - 1, Math.floor(q * n))].toFixed(2) : null), mean = n ? ms.reduce((a, b) => a + b, 0) / n : null;
  return { frames: n, ms: { mean: n ? +mean.toFixed(2) : null, p50: at(0.5), p95: at(0.95), max: n ? +ms[n - 1].toFixed(2) : null }, fps: n ? +(1000 / mean).toFixed(1) : null,
    calls: r.render.calls, triangles: r.render.triangles, lines: r.render.lines, points: r.render.points, geometries: r.memory.geometries, textures: r.memory.textures, pixelRatio: view.renderer.getPixelRatio() };
}
// The frame's place on the zoom line and each kind's opacity there (render/zoom.js). The edges are
// where the tiers on the ship's path meet: the system and the galaxy; the system and the tier under
// it (the planet the view is at or was last at, else the ship in open space). Reduced motion cuts:
// an opacity is whole or nothing.
// The close edge: where the ship tier in space (or build mode on a base in space) meets the tier above
// it. Under it your ship's mark has become its grid and, in a planet's space, the body its outline
// ring, over the same fade, so the two arrive together (Settled 3). It is kept while the view steps
// back out, until the frame has left it.
let zoomPlanet = null, closeEdge = null;
function zoomEdges() {
  const me = myShip(), s = focus.kind === "structure" ? structure(focus.id) : null;
  const at = focus.kind === "planet" || focus.kind === "surface" ? focus.id : s ? s.planet : focus.kind === "ship" && me ? me.surface || me.holding : null;
  if (at) zoomPlanet = at;
  if (zoomPlanet && !planet(zoomPlanet)) zoomPlanet = null;
  const under = zoomPlanet ? tierEndHalfH("planet", zoomPlanet, 0) : me ? tierEndHalfH("ship", null, 0) : null;
  const above = (pid) => (pid && planet(pid) ? tierEndHalfH("planet", pid, 2) : tierEndHalfH("system", null, 2));
  if (focus.kind === "ship" && me && !me.surface) closeEdge = { ship: true, planet: me.holding || null, edge: edgeBetween(tierEndHalfH("ship", null, 0), above(me.holding)) };
  else if (s && s.plane === "space") closeEdge = { ship: false, planet: s.planet, edge: edgeBetween(tierEndHalfH("structure", s.id, 0), above(s.planet)) };
  else if (closeEdge && (zoomOf(view.rig.shown.halfH) >= closeEdge.edge.at + closeEdge.edge.fade / 2 || (closeEdge.planet && !planet(closeEdge.planet)) || !me || me.surface)) closeEdge = null;
  return { gs: edgeBetween(tierEndHalfH("system", null, 0), tierEndHalfH("galaxy", null, 2)), sp: under ? edgeBetween(under, tierEndHalfH("system", null, 2)) : null, ring: closeEdge ? closeEdge.edge : null };
}
function zoomBands() {
  const b = bandsAt(zoomOf(view.rig.shown.halfH), zoomEdges());
  if (REDUCED_MOTION.matches) for (const k in b) b[k] = b[k] >= 0.5 ? 1 : 0;
  return b;
}
const cut = (a) => (REDUCED_MOTION.matches ? (a >= 0.5 ? 1 : 0) : a);
// Shows a handle at an opacity: hidden at none.
function showAt(h, on, a = 1) { const root = h.group || h.line || h.mesh; root.visible = !!on && view.fade(h, a); return root.visible; }
function draw(now) {
  requestAnimationFrame(draw);
  if (perf.last) perf.ms[perf.n++ % PERF_FRAMES] = now - perf.last;
  perf.last = now; view.renderer.info.reset();
  pollGamepad();
  trackDirect(now);
  if (!state || !ground) return;
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  const { sector } = state, me = myShip(), sim = clock.now(now) ?? state.t;
  drawnAt = sim;
  if (!(landing && stepLanding(now)) && !(approach && stepApproach(now))) view.rig.follow(levelPose().centre);
  // The camera is stepped before anything is placed, so what is drawn is a function of the frame shown (plan 65).
  view.rig.update(now);
  if (me && !atGalaxy()) {
    // At the ship tier your ship is drawn as its grid, not through flightPose; keep its flight's last
    // pose there so a pad landing starts from where the ship was seen, not from an old mark.
    const w = shipWorld(me);
    if (focus.kind === "ship" && !me.surface) { const fl = flights.get(myShipId) || { pad: me.pad ? `${me.pad.structure}:${me.pad.piece}` : null, last: null, anim: null }; fl.last = { x: w.x, y: w.y, z: 0 }; flights.set(myShipId, fl); }
    const fl = flights.get(myShipId); lastShipDrawn = fl && fl.last ? { x: fl.last.x, y: fl.last.y } : { x: w.x, y: w.y };
  }
  // Pixel sizes are taken at the point's own depth: under the lens a near thing gets fewer world units a pixel than a far one.
  const wpp = view.worldPerPixel, wppAt = (x, y, z = 0) => view.worldPerPixelAt(x, y, z), minPx = (px, x, y, z = 0) => px * wppAt(x, y, z), shown = view.rig.shown;
  // The sky's pinned camera (plan 39) sits SKY_DOLLY system radii out, as the world camera does; the extent is the system's radius.
  stars.frame(systemHalfH(), extent()); stars.fade(skyOpacity());
  const caps = screenCaps(sector, shown.az, shown.el);
  // What is drawn comes from where the frame is on the zoom line (plan 65, render/zoom.js), not from
  // the tier the view names: the galaxy's objects and the system's cross-fade between the system's
  // wide end and the galaxy's close end, the same out as in. Marks that change place between the two
  // (ships, their labels) are drawn the system's way below the middle of the fade and the galaxy's above it.
  const bands = zoomBands(), galaxyOn = bands.galaxy > 0.5, systemOff = bands.system <= 0, sysA = bands.system;
  // A mark that is placed one way in the system and another in the galaxy fades out to the middle and in from it.
  const markA = galaxyOn ? 2 * bands.galaxy - 1 : 1 - 2 * bands.galaxy;
  drawn.bands = bands;
  drawGalaxy(bands.galaxy > 0, minPx, bands.galaxy);
  // Each orbit fades out over one turn behind its planet (plan 20); the planets' orbits are drawn from
  // the system out, the moons' from the planet in, crossing between the two tiers.
  sceneObjects.orbits.forEach((r, i) => { const p = sector.planets[i]; showAt(r, true, bands.orbits); if (!p) return; const { pos } = planetAt(p, sim); r.aim(Math.atan2(pos.y, pos.x), Math.sign(p.speed || 1)); });
  drawn.star = bodyRadius(sector.star.radius, wppAt(0, 0, 0), caps.star);
  showAt(star, true, sysA);
  star.place(0, 0, -drawn.star, drawn.star); star.spin(spinAt(sector.star, sim));
  const targetId = me && me.order && me.order.target;
  // One planet label on the map: the selected planet (focused, or the order's target) or else the nearest to the ship.
  const labelled = selectedPlanet(me)?.id ?? null;
  // The ground belongs to the body's face (plan 65): it is drawn, at the cells the crew has seen, for
  // as long as the body is turned into its face at all, fading with the blend; so it is there through
  // the whole descent and the whole ascent, whatever tier the view names.
  const sid = shownSurface(), face = stepFaceBlend(galaxyOn ? null : sid || (me && me.surface) || null, now);
  const gid = systemOff ? null : sid ?? (face.b > 0 ? face.id : null), groundA = gid ? (face.id === gid ? cut(groundOpacity(face.b)) : 1) * sysA : 0;
  const onSurface = gid && (groundA > 0 || sid) ? surfaceObjects(planet(gid)) : null;
  // The surface last shown is kept, hidden, so the way back builds and uploads nothing (plan 65).
  if (surface) { surface.shown = !!onSurface; if (!onSurface) surface.hide(); }
  drawn.ground = groundA;
  const focusedStructure = focus.kind === "structure" ? structure(focus.id) : null;
  // At the ship tier in a planet's space, and in build mode on a base there, the body gives way to its
  // outline ring: the two cross over the close edge's fade, with the ship's grid (Settled 3).
  const hiddenBody = closeEdge && closeEdge.planet && bands.close > 0 ? closeEdge.planet : null, bodyOut = hiddenBody ? bands.close : 0;
  // One label per kind on the map (plan 20): the selected structure and your own ship.
  const labelledStructure = selectedStructure(me, sid ? onSurface : null)?.id ?? null;
  const anchors = new Map();
  drawn.at.clear();
  perimeter.show(false); perimeterBase = null;
  for (const p of [...sector.planets, ...moonsOf(sector)]) {
    const o = planetObjects(p), { cx, cy, R } = bodyPlace(p, sim, wppAt, caps), side = R * 1.15;
    drawn.planets.set(p.id, R); drawn.at.set(p.id, { cx, cy });
    if (sid !== p.id && !(hiddenBody === p.id && bodyOut >= 0.5) && !systemOff) anchors.set(`planet:${p.id}`, { x: cx, y: cy, z: 0, r: R * 1.4 });
    const asSurface = onSurface && onSurface.id === p.id;
    // Below ground in a building mode, the ground's body is hidden with the other ground planes.
    showAt(o.body, !(underground() && face.id === p.id && face.b > 0), sysA * (hiddenBody === p.id ? 1 - bodyOut : 1));
    // While the body turns into its face it draws under the world, so the ground is never behind the turning solid.
    view.under(o.body, face.id === p.id && face.b > 0 && face.b < 1);
    // Bodies sit centred on the orbital plane (z 0), so moons and their orbits circle the middle.
    o.body.place(cx, cy, -R, R); o.body.spin(spinAt(p, sim));
    const fb = face.id === p.id ? face.b : 0;
    poseIntoFace(o, p, cx, cy, R, spinAt(p, sim), fb);
    if (asSurface) drawSurface(onSurface, p, groundA);
    showAt(o.marker, p.id === targetId && sid !== p.id, sysA); if (p.id === targetId) o.marker.place(cx, cy, 0, R + minPx(6, cx, cy));
    o.label.show(p.id === labelled && sysA >= 0.5); if (p.id === labelled && sysA >= 0.5) o.label.place(cx, cy, sid === p.id ? 0 : R * 1.6, p.name.toUpperCase());
  }
  // Each moon's orbit round its planet, at the planet's drawn scale, fading behind the moon (plan 18).
  moonsOf(sector).forEach((m, i) => {
    const r = sceneObjects.moonOrbits[i], host = drawn.at.get(m.parent), scale = moonScale(m);
    showAt(r, !!host, bands.near * (1 - (gid ? groundA / Math.max(sysA, 1e-6) : 0))); if (!host) return;
    const a = planetAt(m, sim).pos, b = planetAt(planet(m.parent), sim).pos;
    r.place(host.cx, host.cy, 0, cell(m.orbit) * scale); r.aim(Math.atan2(a.y - b.y, a.x - b.x), Math.sign(m.speed || 1));
  });
  // The zone shows within ZONE_NEAR of the planet's space, dimly, and lights while holding there.
  {
    const me2 = myShip(), at = me2 && !me2.surface && !me2.warp && inShownSector(me2) && !galaxyOn ? (me2.holding ? planet(me2.holding) : nearestPlanetTo(me2)) : null;
    const zp = at ? planetAt(at, sim).pos : null, R = at ? spaceRadius(at) : 0, w = me2 ? shipWorld(me2) : null;
    const near = !!at && (me2.holding === at.id || Math.hypot(w.x - cell(zp.x), w.y - cell(zp.y)) <= cell(R) * ZONE_NEAR);
    showAt(zoneDim, near && !me2.holding, sysA); showAt(zoneLit, near && !!me2.holding, sysA);
    if (near) (me2.holding ? zoneLit : zoneDim).place(cell(zp.x), cell(zp.y), 0, cell(R));
  }
  showAt(planetRing, !!hiddenBody, sysA * bodyOut);
  if (hiddenBody) { const p = planet(hiddenBody), { pos } = planetAt(p, sim); planetRing.place(cell(pos.x), cell(pos.y), 0, cell(p.radius)); }
  hideLabelsOverBodies(sector, wppAt);
  for (const o of sceneObjects.ore.values()) o.seen = false;
  for (const ore of state.ore) {
    if (!planet(ore.planet)) continue; // ore in another sector
    const at = orePos(state, ore, sim); if (!at) continue;
    const o = oreObjects(ore.id), ox = cell(at.pos.x), oy = cell(at.pos.y), s = Math.max(minPx(6, ox, oy), 0.035);
    if (!anchors.has(`ore:${ore.planet}`)) anchors.set(`ore:${ore.planet}`, { x: ox, y: oy, z: 0, r: s * 3 });
    showAt(o, ore.planet !== sid, sysA);
    o.group.position.set(ox, oy, 0); o.group.scale.setScalar(s);
  }
  for (const [id, o] of sceneObjects.ore) if (!o.seen) { o.remove(); sceneObjects.ore.delete(id); }
  // Structures: every base, at its anchor; a space structure keeps a pixel floor as a mark.
  const live = new Set(), drawnBases = new Map();
  for (const s of state.structures) {
    if (sectorIndexOfStructure(state, s) !== viewedIndex) continue; // in another sector: drawn at the galaxy level as a mark
    live.add(s.id);
    const o = structureObjects(s), f = structureFrame(s, sim);
    const onShownSurface = s.plane === "surface" && onSurface && onSurface.id === s.planet && onShownFace(planet(s.planet), s);
    showAt(o.station, s.plane === "space" || !!onShownSurface, s.plane === "space" ? sysA : groundA);
    let step = f.step;
    const cx = f.ox + (f.n / 2) * f.step, cy = f.oy + (f.n / 2) * f.step;
    if (s.plane === "space") step = Math.max(f.step, minPx(10, cx, cy) / 4);
    if (s.plane === "space") drawnBases.set(s.id, { s, cx, cy, step });
    drawn.bases = drawnBases;
    // A surface base sits a fiftieth of a cell above the ground (and the fog's lit layer at 0.002 of
    // one), so its floor edges do not fight the body's face for depth.
    o.station.group.position.set(cx - (f.n / 2) * step, cy - (f.n / 2) * step, s.plane === "surface" ? SURFACE_BASE_LIFT * step : 0); o.station.group.scale.setScalar(step);
    if (o.station.group.visible) anchors.set(`structure:${s.id}`, { x: cx, y: cy, z: 0, r: (s.plane === "surface" ? baseRadius(s) * 1.2 : f.n * 0.6) * step });
    o.label.show(o.station.group.visible && s.id === labelledStructure && (s.plane === "space" ? sysA : groundA) >= 0.5); if (o.label.on) o.label.place(cx, cy, step * LAYERS, s.name.toUpperCase());
    blockStatus(o.station, s, { lifted: roofOff && focus.kind === "structure" && focus.id === s.id });
  }
  for (const [id, o] of sceneObjects.structures) if (!live.has(id)) { o.station.remove(); o.label.remove(); sceneObjects.structures.delete(id); }
  // drones (plan 17): in space at the map levels, and the Computer sheet's countdowns.
  droneMarks.draw({ state, t: sim, cell, minPx, sector: viewedIndex, on: !galaxyOn && !sid && !buildingMode() });
  if (menuOpen === "computer") tickDroneSheet(state, sim);
  // The world and surface lattices show only in build mode (plan 59); every other view reads the
  // orbits, the bodies and the sky instead.
  // With the camera below ground (a building mode's negative stops) every ground plane hides: the
  // lattices, the surface fog fill and the body posed into the face (above), so the build reads from under.
  const under = underground();
  ground.show(buildingMode() && !under); if (surface && surface.shown) { surface.grid.show(buildingMode() && groundA >= 1 && !under); surface.fog.hide(under); }
  const target = editTarget();
  if (editing) syncPickView();
  if (target) drawEditView(target, dt); else { layerOutline.show(false); gridSub.show(false); gridOutline.show(false); hoverLoop.show(false); hoverBox.show(false); pickedBox.show(false); for (const l of shotLines) l.show(false); figureBody.group.visible = figureLoad.group.visible = false; }
  // Your ship is one object at every zoom (plan 65): its mark far off, its pieces on its grid at the
  // ship tier, and between the two the one pose blended by how far under the close edge the frame is.
  // On a surface the mark is already the vehicle on its grid.
  const gridK = !me || galaxyOn ? 0 : me.surface ? (focus.kind === "ship" ? 1 : 0) : closeEdge && closeEdge.ship ? bands.close : 0;
  drawn.grid = gridK;
  const liveShips = new Set();
  for (const ship of state.ships) {
    liveShips.add(ship.id);
    const o = shipObjects(ship), w = shipWorld(ship, galaxyOn); let cx = w.x, cy = w.y;
    // At the galaxy level every ship shows as a mark at its sector; below it, only the ships in the shown sector.
    const visible = galaxyOn ? true : inShownSector(ship) && (ship.surface ? !!(onSurface && onSurface.id === ship.surface && onShownFace(planet(ship.surface), ship)) : true);
    // In space a ship is an orbiter, drawn over the bodies; on a surface it sits among the structures.
    const orbiter = !ship.surface;
    if (o.orbiter !== orbiter) { o.orbiter = orbiter; for (const h of [o.station, o.trail, o.marker]) view.overlay(h, orbiter); }
    // The heading and thrust lines are not drawn (owner's call, 2026-11-08).
    // On the ground a ship fades with it; in space, and as a mark in the galaxy, with the system or the galaxy.
    const shipA = ship.surface && !galaxyOn ? groundA : markA;
    const seen = showAt(o.station, visible, shipA); showAt(o.trail, visible, shipA * (1 - (ship.id === myShipId ? gridK : 0)));
    o.heading.show(false); o.thrust.show(false);
    o.label.show(seen && shipA >= 0.5 && ship.id === myShipId && !galaxyOn && gridK < 0.5); if (!visible) { o.marker.show(false); continue; }
    const s = ship.surface && !galaxyOn ? w.k * VS.SURFACE_SHIP_STEP : shipScale(wppAt(cx, cy), galaxyOn, bands.orbits);
    const mineK = ship.id === myShipId ? gridK : 0;
    rememberTrail(ship, cx, cy);
    const tr = trails.get(ship.id);
    // On a surface the trail is off: it is kept in world cells and the planet moves under it.
    // The line is rewritten only when the trail has a new point (tr.rev), not every frame.
    const trailOn = !!tr && tr.length > 1 && !ship.surface && !galaxyOn, trailKey = trailOn ? `${tr.plane}|${tr.rev}` : "";
    if (trailKey !== o.trailKey) { o.trailKey = trailKey; o.trail.set(trailOn ? tr.map(([x, y]) => [x, y, 0.02]) : []); }
    // The heading is drawn as it is, on a surface too: Bolo's 16 facings were its sprite sheet, not a rule.
    const pose = predicted(ship), facing = pose.heading, thrust = pose.thrust;
    // On a surface a flying ship off a pad floats one rock level above the ground under it (a pile's
    // top, the range's crest), easing between heights; a driving or padded ship sits on the ground.
    if (ship.surface && !galaxyOn) { const want = ship.mode === "fly" && !ship.pad ? (groundTop(planet(ship.surface), cell(pose.x), cell(pose.y)) + ROCK_LEVEL) * w.k : 0; const face = ship.face ?? null; if (o.hoverFace !== undefined && o.hoverFace !== face) o.hoverEase = now + CROSS_EASE_MS; o.hoverFace = face;
      // A face crossing eases the hover height slowly, so the ship is carried over the edge, not dropped a step (#179).
      o.hover = o.hover === undefined ? want : o.hover + (want - o.hover) * (1 - Math.exp(-dt / (now < (o.hoverEase ?? 0) ? CROSS_HOVER_TAU : HOVER_TAU))); }
    const fly = galaxyOn ? { x: cx, y: cy, z: 0 } : flightPose(ship, cx, cy, drawnBases, now, !!ship.surface);
    cx = fly.x; cy = fly.y; const z = fly.z + (ship.surface && !galaxyOn ? o.hover : 0);
    o.station.group.position.set(cx, cy, z); o.station.group.scale.setScalar(s); o.station.group.rotation.z = facing;
    if (mineK > 0) {
      // The grid's pose: the pieces' footprint centre where the ship's frame puts it, the frame's turn and step.
      const f = shipFrame(ship), off = o.markOffset ?? { ox: SN / 2, oy: SN / 2 }, [gx, gy] = cellToWorld(f, off.ox, off.oy), k = mineK, g = o.station.group;
      const turn = Math.atan2(Math.sin(f.rot - facing), Math.cos(f.rot - facing));
      g.position.set(cx + (gx - cx) * k, cy + (gy - cy) * k, z * (1 - k)); g.scale.setScalar(s * (f.step / s) ** k); g.rotation.z = facing + turn * k;
    }
    if (ship.pieces?.length && !galaxyOn) blockStatus(o.station, ship, { ...o.markOffset, lifted: roofOff && focus.kind === "ship" && ship.id === myShipId });
    const len = s * 6, hx = Math.cos(facing) * len * 0.9, hy = Math.sin(facing) * len * 0.9;
    o.marker.show(false);
    if (!galaxyOn && mineK < 0.5) anchors.set(`ship:${ship.id}`, { x: cx, y: cy, z, r: len * 0.8 });
    if (ship.id === myShipId) lastShipDraw = { x: cx, y: cy, z };
    if (!galaxyOn && mineK < 0.5) o.label.place(cx, cy, z + s * 3.5, ship.name.toUpperCase() + (ship.online ? "" : " (AWAY)"));
    drawShipFigure(ship, seen && shipA >= 0.5 && !galaxyOn && !!ship.figure && !!ship.surface, dt);
  }
  // Wrecks (plan 40, client/wreck.js): on their surface, as dim dashed pieces at a ship's scale.
  wreckLayer.draw(state.wrecks || [], (w) => { if (galaxyOn || groundA < 0.5 || !onSurface || onSurface.id !== w.surface || !onShownFace(planet(w.surface), w)) return null; const f = surfaceFrame(planet(w.surface)); return { x: f.ox + cell(w.x) * f.k, y: f.oy + cell(w.y) * f.k, s: f.k / 3 }; }, (pieces) => pieces.flatMap((q) => pieceParts(q, q.z, true)));
  for (const [id, o] of sceneObjects.ships) if (!liveShips.has(id)) { for (const h of Object.values(o)) h?.remove?.(); sceneObjects.ships.delete(id); const f = shipFigures.get(id); if (f) { f.body.remove(); f.load.remove(); shipFigures.delete(id); } }
  const lightAt = { ...levelPose().centre };
  const ring = selectionAnchor(anchors, minPx, galaxyOn, sid ? onSurface : null);
  selRing.show(!!ring && !ring.half); if (ring && !ring.half) selRing.place(ring.x, ring.y, ring.z, Math.max(ring.r, minPx(12, ring.x, ring.y)));
  selSquare.show(!!ring?.half); if (ring?.half) selSquare.place(ring.x, ring.y, ring.z, ring.half);
  drawOrders(me, onSurface, anchors, galaxyOn, minPx);
  pings.draw(anchors, minPx, now);
  if (track && me) { const w = shipWorld(me), m = modelPose(me, sim); track.push([now, w.x * CELL_UNITS, w.y * CELL_UNITS, sim, state.t, m.x, m.y]); }
  sendPose(now);
  const drawMs = view.render(now, lightAt);
  drawTelemetry(me);
  inventory.update();
  bench.frame(now, drawMs);
}
// A ship in space flies at level 4 over a base (plan 12): a cell above its three layers, so it
// passes over the base, never into it, as it passes in front of a planet. Near a base it rises to
// that height and away from one it settles to the plane. Setting down on a pad it first moves to
// hover over the pad, then descends onto it; lifting off it rises first.
const HOVER_LEVEL = LAYERS + 1, PAD_MOVE_MS = 700, PAD_DROP_MS = 600, LIFT_MS = 500;
const flights = new Map();
const ease01 = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
function hoverZ(x, y, bases) {
  let z = 0;
  for (const { s, cx, cy, step } of bases.values()) {
    const half = (gridCells(s) / 2) * step, d = Math.max(Math.abs(x - cx), Math.abs(y - cy)), inner = half * 1.15, outer = half * 1.8;
    z = Math.max(z, ease01((outer - d) / (outer - inner)) * HOVER_LEVEL * step);
  }
  return z;
}
// On a surface (ground) there is no base hover: the ship is drawn where it is (draw adds the fly
// height over the ground), and a dock slides it along the ground from where it was seen onto the
// pad, which the server put it on at once.
function flightPose(ship, x, y, bases, now, ground = false) {
  const f = flights.get(ship.id) || { pad: null, last: null, anim: null };
  const padKey = ship.pad ? `${ship.pad.structure}:${ship.pad.piece}` : null;
  let goal = { x, y, z: ground ? 0 : hoverZ(x, y, bases) }, hover = ground && ship.pad ? 0 : null;
  if (ship.pad && !ground) {
    const b = bases.get(ship.pad.structure), q = b && b.s.pieces.find((p) => p.id === ship.pad.piece);
    if (b && q) { goal = { x: b.cx + (q.x + 0.5 - gridCells(b.s) / 2) * b.step, y: b.cy + (q.y + 0.5 - gridCells(b.s) / 2) * b.step, z: 0.2 * b.step }; hover = HOVER_LEVEL * b.step; }
  }
  // A move between planes (space and a surface, or two surfaces) starts afresh: the last pose was in another frame.
  const plane = ship.surface ?? "";
  if (f.plane !== plane) { f.plane = plane; f.last = null; f.anim = null; }
  if (padKey !== f.pad && f.last) f.anim = padKey ? { kind: "land", from: f.last, t0: now } : { kind: "lift", from: f.last, t0: now };
  f.pad = padKey;
  let pose = goal;
  if (f.anim) {
    const t = now - f.anim.t0, a = f.anim.from;
    if (f.anim.kind === "land" && hover !== null && t < PAD_MOVE_MS + PAD_DROP_MS) {
      if (t < PAD_MOVE_MS) { const k = ease01(t / PAD_MOVE_MS); pose = { x: a.x + (goal.x - a.x) * k, y: a.y + (goal.y - a.y) * k, z: a.z + (hover - a.z) * k }; }
      else pose = { x: goal.x, y: goal.y, z: hover + (goal.z - hover) * ease01((t - PAD_MOVE_MS) / PAD_DROP_MS) };
    } else if (f.anim.kind === "lift" && t < LIFT_MS) { const k = ease01(t / LIFT_MS); pose = { x: a.x + (goal.x - a.x) * k, y: a.y + (goal.y - a.y) * k, z: a.z + (goal.z - a.z) * k }; }
    else f.anim = null;
  }
  f.last = pose; flights.set(ship.id, f);
  return pose;
}
function asSurfaceOf(onSurface, p) { return !!onSurface && onSurface.id === p.id; }
// Where the selection's ring goes this frame, or null when the selection is not drawn.
function selectionAnchor(anchors, minPx, galaxyOn, onSurface) {
  if (!selection) return null;
  if (selection.kind === "sector") { if (!galaxyOn) return null; const p = galaxyPos(selection.id); return { x: p.x, y: p.y, z: 0, r: minPx(14, p.x, p.y) }; }
  if (galaxyOn) return null;
  if (selection.kind === "field") {
    if (!onSurface || onSurface.id !== selection.id) return null;
    const f = surfaceFrame(planet(selection.id)), fd = f.layout.fields[selection.field];
    return fd ? { x: f.ox + (fd.x + 0.5) * f.k, y: f.oy + (fd.y + 0.5) * f.k, z: 0, r: fd.r * f.k } : null;
  }
  if (selection.kind === "rock" || selection.kind === "sample") {
    if (!onSurface || onSurface.id !== selection.id) return null;
    const p = planet(selection.id), f = surfaceFrame(p), x = f.ox + (selection.x + 0.5) * f.k, y = f.oy + (selection.y + 0.5) * f.k;
    // A rock: its cell's outline at the pile's top (plan 63); a sample keeps the ring.
    if (selection.kind === "rock") return { x, y, z: groundTop(p, selection.x, selection.y) * f.k + 0.01 * f.k, r: f.k / 2, half: f.k / 2 };
    return { x, y, z: 0, r: f.k };
  }
  return anchors.get(`${selection.kind}:${selection.id}`) ?? null;
}
// The figure out mining (sim-stepped): drawn at its surface point, the load on its back on the way
// home. The sim moves it 10 times a second, so the drawn point follows the state's with a short
// ease (FIGURE_FOLLOW_TAU) and the figure faces the way the drawn point moves.
const FIGURE_FOLLOW_TAU = 0.1;
function drawShipFigure(ship, on, dt) {
  const o = shipFigureObjects(ship.id);
  o.body.group.visible = on; o.load.group.visible = on && ship.figure.phase === "return" && ship.figure.load > 0;
  if (!on) { o.at = null; return; }
  const fig = ship.figure, k = 1 - Math.exp(-dt / FIGURE_FOLLOW_TAU);
  if (!o.at) o.at = { x: fig.x, y: fig.y, facing: null, shown: 0 };
  const dx = (fig.x - o.at.x) * k, dy = (fig.y - o.at.y) * k;
  o.at.x += dx; o.at.y += dy;
  if (Math.hypot(dx, dy) > 0.5) o.at.facing = Math.atan2(dy, dx);
  if (!o.walk) o.walk = { phase: 0, pose: 0 };
  // The walk counts figure heights: a surface cell is 1 / SURFACE_SHIP_STEP ship blocks.
  walkFigure(o.body, o.walk, Math.hypot(dx, dy) / CELL_UNITS / VS.SURFACE_SHIP_STEP / FIGURE_HEIGHT_SHIP_BLOCKS, dt);
  // A walk to a cell (clearing rock, fetching a sample) faces the cell; a mining trip faces its field.
  if (o.at.facing === null) { const L = layoutOf(planet(ship.surface)), c = fig.cell !== undefined && fig.field < 0 ? { x: ((fig.cell % L.side) + 0.5) * CELL_UNITS, y: (Math.floor(fig.cell / L.side) + 0.5) * CELL_UNITS } : fieldCentre(L.fields[fig.field]); o.at.facing = o.at.shown = Math.atan2(c.y - fig.y, c.x - fig.x); }
  o.at.shown = turnToward(o.at.shown, o.at.facing, dt);
  const f = surfaceFrame(planet(ship.surface)), x = f.ox + cell(o.at.x) * f.k, y = f.oy + cell(o.at.y) * f.k;
  // One ship block tall at every zoom, as the builder is (figure.js's figureScale).
  const sc = figureScale(f.k * VS.SURFACE_SHIP_STEP);
  o.body.group.position.set(x, y, 0); o.body.group.scale.setScalar(sc); o.body.group.rotation.z = o.at.shown;
  o.load.group.position.copy(o.body.group.position); o.load.group.scale.setScalar(sc); o.load.group.rotation.z = o.at.shown;
}
// The ground at opacity a (plan 65): its fill, edge and rock fade with the body's turn into its face;
// what is written on it (the fields' symbols, the samples, the perimeter, the orders) shows from half.
function drawSurface(o, p, a = 1) {
  const f = surfaceFrame(p), left = (state.surfaces[surfaceKeyOf(p)] || {}).fields, written = a >= 0.5;
  o.opacity = a;
  o.grid.line.position.set(f.ox, f.oy, 0); o.grid.line.scale.setScalar(f.k); o.grid.line.userData.center.set(f.cx, -f.cy, 0); o.grid.line.userData.radius = o.layout.side * 4 * f.k;
  o.rocks.group.position.set(f.ox, f.oy, 0); o.rocks.group.scale.setScalar(f.k); showAt(o.rocks, true, a);
  o.edge.line.position.set(f.ox, f.oy, 0); o.edge.line.scale.set(f.k, f.k, 1); showAt(o.edge, true, a);
  const me = myShip(), standing = me && me.surface === p.id && onShownFace(p, me) ? fieldAt(o.layout, me.x, me.y) : -1;
  o.fog.draw(f, a, standing >= 0 && (left ? left[standing] : 1) > 0 ? standing : -1);
  o.layout.fields.forEach((fd, i) => {
    const x = f.ox + (fd.x + 0.5) * f.k, y = f.oy + (fd.y + 0.5) * f.k, ore = left ? left[i] : fd.amount;
    const visible = written && ore > 0 && o.fog.seen(fd.x, fd.y), symbol = itemOf(fd.ore)?.symbol || fd.ore[0];
    const colour = oreColour(fd.ore);
    // The symbol is centred on the field; the field you stand in also reads its ore and amount, below the centre.
    if (i === standing) o.fields[i].label.place(x, y, 0, `${fd.ore.toUpperCase()} ${ore}`, 0, symbol, true); else o.fields[i].label.place(x, y, 0, "", 0, symbol, true);
    o.fields[i].label.show(visible);
    o.fields[i].label.el.style.color = colour;
  });
  drawSamples(o, p, f, written, me);
  drawPerimeter(p, f, written, me);
}
// The perimeter of the base whose area the vehicle is inside (plan 60): a true circle round its
// footprint's centre at its Computer's radius, on the ground, at the surface, base and ship tiers and
// in build mode on the base; hidden when the vehicle is outside every area.
function drawPerimeter(p, f, written, me) {
  const v = viewRecord(), editingBase = v.editing && v.kind === "structure" ? state.structures.find((s) => s.id === v.id) : null;
  const inside = me && me.surface === p.id && onShownFace(p, me) ? nearbyStructures(state, me).find((s) => s.plane === "surface" && s.planet === p.id) : null;
  const b = editingBase && editingBase.plane === "surface" && editingBase.planet === p.id ? editingBase : inside;
  const on = !!b && written && (v.kind === "surface" || v.kind === "structure" || v.kind === "ship");
  perimeter.show(on); perimeterBase = on ? b.id : null;
  if (!on) return;
  const [cx, cy] = baseCentre(b);
  perimeter.place(f.ox + cx * f.k, f.oy + cy * f.k, 0.02 * f.k, baseRadius(b) * f.k);
}
// Autopilot orders on the ground (plan 63): the current leg solid along the path the ship will drive,
// the queued legs dashed from one order's end to the next, a numbered square at each end; Follow
// is a line to the ship followed, in space too. In the ship's cyan, over the ground.
const ORDER_MARKS = 8;
let orderObjs = null, orderPathKey = "", orderPathCells = null;
function buildOrderMarks() {
  orderObjs = { cur: view.stroke({ color: C.CYAN, max: 1024 }), queued: view.stroke({ color: C.CYAN, max: ORDER_MARKS + 1, dash: true }), marks: [] };
  view.overlay(orderObjs.cur, true); view.overlay(orderObjs.queued, true);
  for (let i = 0; i < ORDER_MARKS; i++) { const sq = view.stroke({ shape: "square", color: C.CYAN }); view.overlay(sq, true); orderObjs.marks.push({ sq, label: view.label(C.CYAN, 2) }); }
}
function drawOrders(me, onSurface, anchors, galaxyOn, minPx) {
  const o = orderObjs; if (!o) return;
  o.cur.show(false); o.queued.show(false); for (const m of o.marks) { m.sq.show(false); m.label.show(false); }
  if (!me || galaxyOn || !state || (!me.order && !me.queue?.length)) return;
  const meAt = anchors.get(`ship:${me.id}`), shipAt = (id) => anchors.get(`ship:${id}`);
  if (!me.surface) {
    const t = me.order?.kind === "follow" ? shipAt(me.order.target) : null;
    if (meAt && t) { o.cur.set([[meAt.x, meAt.y, meAt.z], [t.x, t.y, t.z]]); o.cur.show(true); }
    return;
  }
  const p = planet(me.surface);
  if (!p || !onSurface || onSurface.id !== p.id || !onShownFace(p, me) || !(onSurface.opacity >= 0.5)) return;
  const legs = orderLegs(state, me); if (!legs.length) return;
  const f = surfaceFrame(p), z = 0.03 * f.k, w = (c) => [f.ox + c[0] * f.k, f.oy + c[1] * f.k, z];
  const ends = legs.map((l) => { const t = l.follow ? shipAt(l.target) : null; return t ? [t.x, t.y, z] : w(l.to); });
  const start = meAt ? [meAt.x, meAt.y, z] : w(legs[0].from);
  if (legs[0].current) {
    const key = `${legs[0].kind}|${legs[0].from.map(Math.floor)}|${legs[0].to.map(Math.floor)}|${(state.surfaces[surfaceKeyOf(p)]?.cleared ?? []).length}`;
    if (key !== orderPathKey) { orderPathKey = key; orderPathCells = legPath(state, me, legs[0]); }
    const pts = orderPathCells.map(w); pts[0] = start; pts[pts.length - 1] = ends[0];
    o.cur.set(pts); o.cur.show(true);
  }
  const chain = legs[0].current ? ends : [start, ...ends];
  if (chain.length > 1) { o.queued.set(chain); o.queued.show(true); }
  legs.slice(0, ORDER_MARKS).forEach((l, i) => { const [x, y] = ends[i], m = o.marks[i]; m.sq.place(x, y, z, Math.max(0.3 * f.k, minPx(5, x, y))); m.sq.show(true); m.label.place(x, y, z, String(l.n), -4); m.label.show(true); });
}
// Samples (plan 56): each one standing on the face shown, where the crew has seen, as a lozenge; in
// the figure's range of your ship it also reads its worth in Data, so what a tap would fetch shows.
const SAMPLE_GLYPH = "\u25CA";
function drawSamples(o, p, f, written, me) {
  const face = shownFace(p), here = !!me && me.surface === p.id && onShownFace(p, me);
  const worth = here ? sampleValue(state, { id: p.id, face }) : 0, mx = here ? Math.floor(me.x / CELL_UNITS) : 0, my = here ? Math.floor(me.y / CELL_UNITS) : 0;
  // Which samples stand and are seen changes with the state, not the frame.
  const upKey = `${receivedAt}|${written}|${face}`;
  if (o.upKey !== upKey) { o.upKey = upKey; o.up = new Set(written ? samplesFor(state, p, face).filter((q) => q.up && o.fog.seen(q.x, q.y)).map((q) => `${q.x},${q.y}`) : []); }
  const up = o.up;
  for (const [k, label] of o.samples) {
    if (!up.has(k)) { label.show(false); continue; }
    const [sx, sy] = k.split(",").map(Number), near = here && Math.hypot(sx - mx, sy - my) <= FIGURE_RANGE_CELLS;
    label.place(f.ox + (sx + 0.5) * f.k, f.oy + (sy + 0.5) * f.k, 0, near ? `${SAMPLE_GLYPH} ${worth}` : SAMPLE_GLYPH, 0, "", true);
    label.show(true);
  }
}
// The body whose face is the ground (plans 16 and 20): the planet whose surface is shown or your
// ship stands on. Its blend into the face is a function of the frame alone (plan 65): 0 at the planet
// tier's mid stop, 1 at its close stop, so nothing moves once the camera has stopped. Only a change
// of body (a descent, a launch) eases, over FACE_EASE_S; reduced motion cuts.
const FACE_EASE_S = 0.15, FACE_DEPTH_CELLS = 0.05, REDUCED_MOTION = matchMedia("(prefers-reduced-motion: reduce)");
const faceEase = { id: null, b: 0, t: 0, easing: false };
function stepFaceBlend(faceId, now) {
  const dt = Math.min(0.1, Math.max(0, (now - (faceEase.t || now)) / 1000)); faceEase.t = now;
  if (faceEase.id !== faceId) { if (faceEase.b === 0 || REDUCED_MOTION.matches) faceEase.id = faceId; faceEase.easing = true; }
  const body = faceEase.id && planet(faceEase.id);
  const target = body && faceEase.id === faceId ? faceBlend(view.rig.shown.halfH, levelHalfH("planet", body.id, 1), levelHalfH("planet", body.id, VS.midZoom("planet"))) : 0;
  if (faceEase.easing && !REDUCED_MOTION.matches) {
    faceEase.b += (target - faceEase.b) * (1 - Math.exp(-dt / FACE_EASE_S));
    if (Math.abs(faceEase.b - target) < 0.02) { faceEase.b = target; faceEase.easing = faceEase.id !== faceId; }
  } else { faceEase.b = target; faceEase.easing = false; }
  if (!body) faceEase.b = 0;
  return faceEase;
}
// Poses a body's solid into its face by b (faceground.js); orbits, moons and the other bodies keep their scale.
function poseIntoFace(o, p, cx, cy, R, spin, b) {
  o.body.showRing(cut(1 - Math.min(1, b * 4)));
  if (b === 0) return;
  const f = surfaceFrame(p);
  o.body.pose(blendPose({ x: cx, y: cy, z: 0, r: R, a: spin }, facePoseOf(facesOf(shapeOf(p))[f.layout.face], f.cx, f.cy, f.R, f.k * FACE_DEPTH_CELLS), b));
}
// The edit view, structure view and the ship level alike (plan 21): in build mode (plan 59) the grid
// outline, the picked layer's outline and the subcell lattice under the pointer; at every zoom the figure's trip.
let editOverlay = null;
function drawEditView(t, dt) {
  const f = t.frame, n = f.n;
  // In space the edit furniture and the figure join the orbiter pass, so a base's block does not hide them.
  const inSpace = t.inSpace;
  if (editOverlay !== inSpace) { editOverlay = inSpace; for (const h of [gridOutline, layerOutline, gridSub, figureBody, figureLoad, ghost]) view.overlay(h, inSpace); }
  // On a surface base the grid shown is the cells its area touches (plan 60): their outline, and the
  // layer's square round them; the cells beyond take no pieces until the Computer is upgraded.
  const area = t.kind === "structure" && t.structure && t.structure.plane === "surface" ? t.structure : null, span = area ? Math.min(n / 2, Math.ceil(baseRadius(area))) : n / 2;
  // Everything here is placed through the frame (client/frame.js): a ship's grid on a surface turns with its heading.
  const [mx, my] = cellToWorld(f, n / 2, n / 2);
  gridOutline.show(editing && !area); gridOutline.place(mx, my, 0, (n / 2) * f.step, f.rot);
  layerOutline.show(editing && pick.layer > 0); layerOutline.place(mx, my, pick.layer * f.step, span * f.step, f.rot);
  const hover = hoverInfo && (hoverInfo.live || performance.now() < flashUntil) ? hoverInfo : null;
  const sub = editing && !!hover && !hover.hit && !!hover.cell;
  gridSub.show(sub); if (sub) gridSub.place(...cellToWorld(f, ...hover.cell), f.step, f.rot);
  drawHover(hover, f);
  // The piece the Select tool holds: a chartreuse outline round its cell, kept while the tool is on.
  { const q = editing ? pickedPiece() : null; pickedBox.show(!!q); if (q) pickedBox.place(...cellToWorld(f, q.x, q.y, q.z), f.step, f.rot); }
  drawGhost(editing && hover && !hover.del && hover.cell ? hover.cell : null, f, t.kind === "structure" ? t.structure : null);
  drawShots(f);
  stepFigure(t, f, dt);
  // A figure that just came out faces its way at once; after that it turns toward each new leg.
  figure.shown = figureBody.group.visible ? turnToward(figure.shown, figure.facing, dt) : figure.facing;
  // The legs and arms pump with the distance walked, so the pace of the steps follows the eased speed.
  const walked = figure.walk ? Math.hypot(figure.x - figure.walk.x, figure.y - figure.walk.y, figure.z - figure.walk.z) : 0;
  if (!figure.walk) figure.walk = { phase: 0, pose: 0 };
  const block = shipBlockOf(t);
  walkFigure(figureBody, figure.walk, walked < 1 ? (walked * f.step) / (block * FIGURE_HEIGHT_SHIP_BLOCKS) : 0, dt); figure.walk.x = figure.x; figure.walk.y = figure.y; figure.walk.z = figure.z;
  figureBody.group.visible = figure.mode !== "IDLE"; figureLoad.group.visible = figureBody.group.visible && !!figure.carrying;
  figureBody.group.position.set(...cellToWorld(f, figure.x + 0.5, figure.y + 0.5, figure.z)); figureBody.group.scale.setScalar(figureScale(block)); figureBody.group.rotation.z = f.rot + figure.shown;
  figureLoad.group.position.copy(figureBody.group.position); figureLoad.group.scale.setScalar(figureScale(block)); figureLoad.group.rotation.z = f.rot + figure.shown;
}


// The ship block of an edit target's plane in world units: the ship's own grid step, or on a base's
// grid the step the ship's grid has on that plane (half a structure's cell in space, SURFACE_SHIP_STEP
// of a surface cell on a surface). The figure is sized by it (figure.js's figureScale).
function shipBlockOf(t) { return t.kind === "ship" ? t.frame.step : t.frame.step * (t.inSpace ? 0.5 : VS.SURFACE_SHIP_STEP); }
// The lit outline under the pointer (plan 21): the face a placement would attach to, as a chartreuse
// loop on that face of the block it was found on; the whole block when the delete tool is on or a
// right-click would remove it; a square on the layer plane when the tap would land on nothing.
function drawHover(hover, f) {
  const at = (c) => cellToWorld(f, c[0], c[1], c[2]);
  if (!editing || !hover) { hoverLoop.show(false); hoverBox.show(false); return; }
  if (hover.del) {
    hoverLoop.show(false); hoverBox.show(!!hover.hit); if (hover.hit) { const [x, y, z] = at(hover.hit); hoverBox.place(x, y, z, f.step, f.rot); }
    return;
  }
  hoverBox.show(false);
  if (hover.hit && hover.cell) {
    const a = [0, 1, 2].find((k) => hover.hit[k] !== hover.cell[k]);
    if (a === undefined) { hoverLoop.show(false); return; }
    const [b, c] = [0, 1, 2].filter((k) => k !== a), base = hover.hit.slice();
    base[a] += hover.cell[a] > hover.hit[a] ? 1 : 0;
    const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const q = base.slice(); q[b] += u; q[c] += v; return at(q); });
    hoverLoop.set(pts); hoverLoop.show(true);
  } else if (hover.cell) {
    const [x, y, z] = hover.cell;
    hoverLoop.set([at([x, y, z]), at([x + 1, y, z]), at([x + 1, y + 1, z]), at([x, y + 1, z])]); hoverLoop.show(true);
  } else hoverLoop.show(false);
}
// A cell of the edit target's grid outside its area (plan 60): the ghost dims and a tap is refused.
function outsideArea(s, cell) { return !!s && s.plane === "surface" && !!cell && !inBaseArea(s, cell[0], cell[1]); }
function drawGhost(cell, f, s = null) {
  const out = outsideArea(s, cell);
  const quarter = editQuarter(), key = cell ? `${cell.join(",")}|${pick.kind}|${pick.block}|${pick.profile}|${pick.dir}|${quarter}|${pick.color}|${out}` : "";
  if (key !== ghostKey) {
    ghostKey = key;
    const z = cell && FLAT(pick.kind) ? 0 : cell && cell[2];
    ghost.set(cell ? pieceParts({ kind: pick.kind, block: pick.block, dir: placedDir(pick.kind, pick.dir, quarter), profile: pick.profile, x: cell[0], y: cell[1], z, color: out ? C.EIGENGRAU3 : pick.color, welded: false }) : []);
  }
  ghost.group.visible = !!cell;
  if (cell) { ghost.group.position.set(f.ox, f.oy, 0); ghost.group.scale.setScalar(f.step); ghost.group.rotation.z = f.rot; }
}
// Shots in flight: a chartreuse segment SHOT_LENGTH cells long running from the figure to the block.
function drawShots(f) {
  const now = performance.now();
  shots = shots.filter((sh) => now < sh.arrive);
  while (shotLines.length < shots.length) { const l = view.stroke({ color: C.FLAG, max: 2 }); view.overlay(l, true); shotLines.push(l); }
  shotLines.forEach((l, i) => {
    const sh = shots[i];
    if (!sh || now < sh.depart) { l.show(false); return; }
    const p = (now - sh.depart) / (sh.arrive - sh.depart), d = Math.hypot(...sh.to.map((v, k) => v - sh.from[k]));
    const q = Math.max(0, p - SHOT_LENGTH / Math.max(d, 1e-6)), lerp = (t) => sh.from.map((v, k) => v + (sh.to[k] - v) * t);
    const a = lerp(q), b = lerp(p);
    l.set([cellToWorld(f, ...a), cellToWorld(f, ...b)]); l.show(true);
  });
}

// Body sizes on screen. A body is drawn at its world circumradius with a pixel floor so it stays a
// mark at the system level, capped so that no two bodies can meet on screen at any orbit phase:
// the gap between adjacent orbits, in screen pixels along the ground's depth axis (foreshortened
// by sin of the elevation, the tightest direction), is shared out, each planet taking GAP_SHARE
// of the smallest gap it touches and the star STAR_SHARE of the innermost orbit (the outermost's
// outer gap runs to the rim point). When the cap bites, the floor drops to BODY_MIN_PX.
// The pixel scale is taken at the far edge of the system, where the lens makes a cell smallest.
const BODY_FLOOR_PX = 22, BODY_MIN_PX = 6;
const GAP_SHARE = 0.4, STAR_SHARE = 0.5, MIN_FORESHORTENING = 0.2;
const drawn = { star: 0, planets: new Map(), at: new Map() };
// Where a body is drawn: a planet at its place, raised to its pixel floor and held under its cap; a
// moon (plan 18) offset from its drawn planet by its true offset times the planet's scale, so it
// stays outside a planet drawn larger than life at the system tier, and at least MOON_MIN_PX.
const MOON_MIN_PX = 3;
function moonScale(m) { const p = planet(m.parent), R = p && drawn.planets.get(p.id); return R ? R / cell(p.radius) : 1; }
function bodyPlace(p, t, wppAt, caps) {
  const { pos } = planetAt(p, t);
  if (!p.parent) { const cx = cell(pos.x), cy = cell(pos.y); return { cx, cy, R: bodyRadius(p.radius, wppAt(cx, cy, 0), caps ? caps.planets.get(p.id) : Infinity) }; }
  const host = planet(p.parent), at = drawn.at.get(p.parent), hp = planetAt(host, t).pos, k = moonScale(p);
  const hx = at ? at.cx : cell(hp.x), hy = at ? at.cy : cell(hp.y), cx = hx + cell(pos.x - hp.x) * k, cy = hy + cell(pos.y - hp.y) * k;
  return { cx, cy, R: Math.max(cell(p.radius) * k, MOON_MIN_PX * wppAt(cx, cy, 0)) };
}
function screenCaps(sector, azimuthDeg, elevationDeg) {
  // In world cells, not pixels: no two bodies may meet at any orbit phase, which is a fact about the
  // orbits; the elevation shortens the gaps on screen. Taken from the camera's depth, as before,
  // the caps swung with the cockpit's distance and lens and a planet could fill the screen (plan 43).
  const k = Math.max(Math.abs(Math.sin((elevationDeg * Math.PI) / 180)), MIN_FORESHORTENING);
  const orbits = sector.planets.map((p) => cell(p.orbit));
  const rimDist = Math.hypot(cell(sector.rim.x), cell(sector.rim.y));
  const gaps = [orbits[0], ...orbits.slice(1).map((r, i) => r - orbits[i]), rimDist - orbits[orbits.length - 1]].map((g) => g * k);
  const planets = new Map(sector.planets.map((p, i) => [p.id, GAP_SHARE * Math.min(gaps[i], gaps[i + 1])]));
  return { star: STAR_SHARE * gaps[0], planets, world: true };
}
// A planet's label hides when its box would sit on another body (the star or a planet), so a
// label is only ever read against its own body.
const LABEL_LIFT_PX = 6;
function hideLabelsOverBodies(sector, wppAt) {
  const discs = [{ id: null, q: view.project(0, 0, drawn.star), r: drawn.star / wppAt(0, 0, drawn.star) }];
  const bodies = [...sector.planets, ...moonsOf(sector)];
  for (const p of bodies) { const o = sceneObjects.planets.get(p.id); if (o && o.body.group.visible) { const g = o.body.group.position; discs.push({ id: p.id, q: view.project(g.x, g.y, g.z), r: drawn.planets.get(p.id) / wppAt(g.x, g.y, g.z) }); } }
  for (const p of bodies) {
    const l = sceneObjects.planets.get(p.id)?.label; if (!l || !l.on) continue;
    const w = l.el.offsetWidth, h = l.el.offsetHeight, x0 = l.px - w / 2, y1 = l.py - LABEL_LIFT_PX, y0 = y1 - h;
    for (const d of discs) {
      if (d.id === p.id) continue;
      const nx = Math.max(x0, Math.min(d.q[0], x0 + w)), ny = Math.max(y0, Math.min(d.q[1], y1));
      if (Math.hypot(nx - d.q[0], ny - d.q[1]) < d.r) { l.show(false); break; }
    }
  }
}
// The body's drawn radius: its world radius, raised to a pixel floor, held under its world cap (screenCaps), never under BODY_MIN_PX.
function bodyRadius(radius, wpp, capWorld = Infinity) { return Math.min(Math.max(cell(radius), BODY_FLOOR_PX * wpp), Math.max(capWorld, BODY_MIN_PX * wpp)); }
// The ship mark in space by level: a pixel floor as a mark.
function shipScale(wpp, asGalaxy = atGalaxy(), wide = focus.kind === "system" ? 1 : 0) {
  // At the galaxy, where a sector is a dot, the mark is sized in pixels (the hull is six cells long, so about 13 px).
  // Below it the floor runs from 6 px a cell near a planet to 4 at the system's framings, with the zoom (plan 65).
  return asGalaxy ? 2.2 * wpp : Math.min(0.45, (6 - 2 * wide) * wpp);
}

function rememberTrail(ship, cx, cy) {
  let tr = trails.get(ship.id);
  const plane = atGalaxy() ? "galaxy" : `${ship.surface || "space"}:${ship.sectorIndex}`;
  if (!tr || tr.plane !== plane) { trails.set(ship.id, (tr = [])); tr.plane = plane; } // a plane change: the trail starts over
  const last = tr[tr.length - 1];
  if (!last || Math.hypot(last[0] - cx, last[1] - cy) > 0.05) { tr.push([cx, cy]); if (tr.length > TRAIL_LENGTH) tr.shift(); tr.rev = (tr.rev ?? 0) + 1; }
}

// ---- the Edit tool (plan 21 gestures, plan 14 figure), in structure view and at the ship level ----

const pick = { kind: "cube", block: "armor", profile: "straight", dir: "E", color: C.LAV, layer: 0, view: 0, tool: "build" };
let editing = false, roofOff = false, hoverInfo = null, flashUntil = 0;
// Shots in flight from the figure to blocks being deleted, in grid cells; the next fires when the last lands.
let shots = [], shotQueueEnd = 0; const shotLines = [];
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
const inventory = createInventory($("inventory"), {
  state: () => state, ship: () => myShip(), block: () => pick.block, send: (msg) => net.send(msg), toast: (t) => toast(t),
  onToggle: (on) => { const b = $("btnInv"); b.classList.toggle("on", on); b.setAttribute("aria-expanded", String(on)); if (on) closeOthers("inventory"); },
  buildWindow: () => toggleBuildWindow(true),
});
// The build window (plan 58, which took in the catalog of issue 191): the window button, K, the inventory sheet's head and the
// More row open it, in or out of editing; it and the inventory never stack, and Escape closes it.
function toggleBuildWindow(on = !picker.windowOpen) {
  if (on) closeOthers("window");
  picker.setWindow(on); placePanels();
}
$("btnCatalogRow").addEventListener("click", () => toggleBuildWindow(true));
$("btnInv").addEventListener("click", () => inventory.toggle());
$("btnInvRow").addEventListener("click", () => inventory.toggle(true));
const picker = createPicker(ui.picker, ui.win, pick, {
  controls: ui.pickctl, blockState, bindTip: (b) => bindTip(b, true), onRefused: (reason) => toast(reason), onLearn: (block) => net.send({ type: "learn", block }),
  onTool: (tool) => setTool(tool), onModify: (what, v) => modifyPicked(what, v), selection: () => pickedPiece(),
  model: () => { const me = myShip(); return { editing, data: state && me ? dataOf(state, me) : null, items: state && me ? (all) => itemRows(state, me, all) : null, target: buildSwitch() }; },
  onChange: (what) => { if (what === "window") placePanels(); },
  onTarget: (side) => chooseBuildSide(side),
  onFound: () => { const me = myShip(); const why = me && state ? canFound(state, me) : "NO SHIP YET"; if (why) { toast(why); return; } sound.cue("accept"); net.send({ type: "found" }); toast("PLACING A BASE HERE"); },
});
// The build window's target switch (plan 59): Base and Ship while in build mode out of a lane. The
// Base side builds the base in reach this ship may edit; with none, it lists Place base here
// (foundSide), and the base founded becomes the target once it is in the state (afterState).
let foundSide = false;
function buildSwitch() {
  const me = myShip(); if (!editing || !state || !me || me.warp) return null;
  const b = buildTarget(state, me), base = b && b.kind === "structure" ? b : null;
  const side = focus.kind === "structure" || foundSide ? "base" : "ship";
  return { side, baseName: base ? base.name : null, shipName: me.name, found: side === "base" && !base ? { reason: canFound(state, me) } : null };
}
function chooseBuildSide(side) {
  const me = myShip(); if (!me || !state) return;
  const b = buildTarget(state, me);
  if (side === "ship") { foundSide = false; go({ type: "edit", on: true, target: { kind: "ship", id: me.id } }); }
  else if (b && b.kind === "structure") { foundSide = false; go({ type: "edit", on: true, target: { kind: "structure", id: b.id } }); }
  else { foundSide = true; }
  picker.refresh();
}
// A base founded from the Base side becomes the build target when it appears in the state.
function followFounded() {
  if (!foundSide || !editing || !state) return;
  const me = myShip(), b = me ? buildTarget(state, me) : null;
  if (b && b.kind === "structure") { foundSide = false; go({ type: "edit", on: true, target: { kind: "structure", id: b.id } }); picker.refresh(); }
}
const hoverLoop = view.stroke({ color: C.FLAG, max: 4, closed: true }), hoverBox = view.stroke({ shape: "cube", color: C.FLAG }), pickedBox = view.stroke({ shape: "cube", color: C.FLAG });
view.overlay(hoverLoop, true); view.overlay(hoverBox, true); view.overlay(pickedBox, true);
// The ghost: the picked piece as a dashed frame in the cell a tap would fill, so its profile and low side show before the tap.
const ghost = view.solid(); let ghostKey = "";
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
const figure = { x: 0, y: 0, z: 0, mode: "IDLE", target: null, queue: [], source: null, t: 0, carrying: 0, note: "", facing: 0, shown: 0, leg: null };
const pendingWelds = new Set();
const smooth = (t) => t * t * (3 - 2 * t);
function shipCell(me, f) { const w = shipWorld(me); return { x: (w.x - f.ox) / f.step - 0.5, y: (w.y - f.oy) / f.step - 0.5 }; }
// What the Edit tool works on: the focused structure, or your own ship at the ship level, as one
// shape (id, pieces, the pool beside the cargo, the grid's frame), so one editor serves both.
function editTarget() {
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
function figureHome(t, f) { return t.kind === "ship" ? { x: -1.5, y: SN / 2 - 0.5 } : shipCell(myShip(), f); }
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
// A frame the pool cannot pay for (plan 64): the figure's note says what is short; the toast says it once per
// material, with where that material comes from, and again only after the shortfall has cleared.
function sourceOf(name) {
  const it = ITEMS.find((i) => i.name.toUpperCase() === name);
  if (!it) return "";
  if (it.stage === "raw") return `${name} COMES FROM ${it.where.toUpperCase()}`;
  if (it.stage === "gas") return `${name}: A CONDENSER ON ${it.where.toUpperCase()}`;
  const raws = ITEMS.filter((i) => i.refinesTo === it.name).map((i) => i.name.toUpperCase());
  if (raws.length) return `${name}: REFINE ${raws.slice(0, 2).join(" OR ")}`;
  const r = RECIPES.find((x) => x.name === it.name);
  return r ? `${name}: ${r.inputs.join(" + ").toUpperCase()} IN THE ${(MACHINES.find((m) => m.id === r.machines[0])?.name ?? "LAB").toUpperCase()}` : "";
}
function tellShortfall(note) {
  const m = /NEED \d+ (.+), HAVE \d+$/.exec(note || "");
  if (!m) { figure.told = null; return; }
  if (figure.told === m[1]) return;
  figure.told = m[1];
  const from = sourceOf(m[1]);
  toast(from ? `${m[0]}\n${from}` : m[0]);
}
// Starts the trip a plan gives: loading at its source, or at once when the figure is already there.
function beginTrip(s, home, plan) {
  figure.queue = plan.batch.slice(); figure.source = plan.source; figure.carrying = 0; figure.load = plan.load;
  const there = plan.source.ship && Math.hypot(figure.x - home.x, figure.y - home.y, figure.z) < 1e-3;
  if (there) { figure.carrying = plan.load; figure.target = figure.queue.shift(); startLeg("GOING", s, home); }
  else startLeg("LOADING", s, home);
}
function stepFigure(s, f, dt) {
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
function setEditing(on) {
  editing = on; editPivot = null; ui.edit.classList.toggle("on", on); ui.picker.hidden = !on; ui.pickctl.hidden = !on;
  setActions();
  if (!on) { foundSide = false; setTool("build"); hoverInfo = null; figure.mode = "IDLE"; figure.carrying = 0; ghost.group.visible = false; pick.view = compass; }
  picker.setWindow(false); picker.refresh(); placePanels();
}
function setTool(tool) {
  pick.tool = tool; ui.del.classList.toggle("on", tool === "delete"); canvas.style.cursor = tool === "delete" ? "not-allowed" : tool === "select" ? "pointer" : "";
  if (tool !== "select") pickedId = null;
  hoverInfo = null; picker.refresh();
}
// The Select tool (plan 58): a tap on a placed piece picks it (a chartreuse outline); Colour then recolours it and Orientation
// turns it, through the same messages as E and the sim's recolor, both undoable. pickedId is the piece's id on the edited grid.
let pickedId = null;
function pickedPiece() { const s = pick.tool === "select" ? editedStructure() : null; return s && pickedId ? s.pieces.find((q) => q.id === pickedId) ?? null : null; }
function modifyPicked(what, v) {
  const s = editedStructure(), q = pickedPiece(); if (!s || !q) return false;
  if (what === "color") {
    if (q.color !== v) { net.send({ type: "recolor", structure: s.id, id: q.id, color: v }); remember({ placed: [], removed: [], recolored: [{ id: q.id, color: q.color }] }); q.color = v; }
    return true;
  }
  if (what === "turn") {
    if (!hasSides(q.kind)) { toast("THAT PIECE DOES NOT TURN"); return false; }
    net.send({ type: "turn", structure: s.id, id: q.id, quarters: v }); remember({ placed: [], removed: [], turned: [{ id: q.id, quarters: v }] });
    return true;
  }
  return false;
}
// The modifiers show the picked piece's colour and low side, so they follow it when the server's state changes it.
let pickedKey = "";
function refreshPickedControls() { const q = pickedPiece(), key = q ? `${q.id}|${q.color}|${q.dir}` : ""; if (key !== pickedKey) { pickedKey = key; if (pick.tool === "select") picker.refresh(); } }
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
function editQuarter() { const t = editing ? editTarget() : null; return t && t.frame.rot ? gridQuarter(t.frame, compassAzimuth(compass)) : compass; }
function syncPickView() { const q = editQuarter(); if (pick.view !== q) { pick.view = q; picker.refresh(); } }
// Pieces placed in this tab that the server has not yet echoed, so a drag's cells read as taken.
const pending = new Map();
let pieceSeq = 0;
function at(s, x, y, z) { return s.pieces.find((q) => q.x === x && q.y === y && q.z === z) || pending.get(`${x},${y},${z}`) || null; }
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
// A pad or an extractor sits on the foundation: a pick of one lands on layer 1 whatever the layer button says.
function placeAt(s, [x, y, z]) {
  if (FLAT(pick.kind)) z = 0;
  if (at(s, x, y, z)) return null;
  // The server refuses a cell the base's area does not touch (plan 60); say so at once.
  if (s.kind === "structure" && outsideArea(s.structure, [x, y])) { toast("OUTSIDE THE BASE'S AREA"); return null; }
  const kind = blockShape(pick.block, pick.kind);
  const piece = { id: `${myShipId}-${Date.now().toString(36)}-${pieceSeq++}`, x, y, z, kind, block: pick.block, dir: placedDir(kind, pick.dir, editQuarter()), profile: pick.profile, color: pick.color };
  pending.set(`${x},${y},${z}`, { ...piece, welded: false, pendingUntil: performance.now() + 2000 });
  net.send({ type: "place", structure: s.id, piece });
  return piece.id;
}
// Deleting is an act of the figure (plan 21): a shot leaves the figure for the block at twice its
// pace, queued behind any shot still in flight, and the server removes the block when it lands.
function deleteAt(s, [x, y, z]) {
  const existing = at(s, x, y, z); if (!existing) return null;
  if (shots.some((sh) => sh.id === existing.id)) return null;
  pending.delete(`${x},${y},${z}`);
  const from = [figure.x + 0.5, figure.y + 0.5, figure.z + 0.5], to = [x + 0.5, y + 0.5, z + 0.5];
  const now = performance.now(), travel = (Math.hypot(...to.map((v, k) => v - from[k])) / SHOT_SPEED) * 1000;
  const depart = Math.max(now, shotQueueEnd), arrive = depart + travel;
  shotQueueEnd = arrive;
  shots.push({ id: existing.id, from, to, depart, arrive });
  net.send({ type: "remove", structure: s.id, id: existing.id, delay: Math.min(SHOT_MAX_DELAY, (arrive - now) / 1000) });
  return existing;
}
function lineCells(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dy)), out = [];
  for (let i = 0; i <= n; i++) out.push([a[0] + Math.round((dx * i) / n || 0), a[1] + Math.round((dy * i) / n || 0), a[2]]);
  return out;
}
// Undo: each tap or drag is one entry of what it placed (ids, undone by removing them) and what it
// removed (pieces, undone by placing them again as frames).
const history = [];
function remember(entry) { history.push(entry); if (history.length > UNDO_DEPTH) history.shift(); ui.undo.disabled = false; }
function undo() {
  const s = editedStructure(), e = history.pop(); if (!s || !e) { ui.undo.disabled = history.length === 0; return; }
  for (const id of e.placed) { net.send({ type: "remove", structure: s.id, id }); for (const [k, v] of pending) if (v.id === id) pending.delete(k); }
  for (const q of e.removed) net.send({ type: "place", structure: s.id, piece: { id: `${q.id}-u${pieceSeq++}`, x: q.x, y: q.y, z: q.z, kind: q.kind, block: q.block, dir: q.dir, profile: q.profile, color: q.color } });
  for (const t of e.turned || []) net.send({ type: "turn", structure: s.id, id: t.id, quarters: -t.quarters });
  for (const r of e.recolored || []) net.send({ type: "recolor", structure: s.id, id: r.id, color: r.color });
  ui.undo.disabled = history.length === 0;
}
let drag = null;
// A tap (or a right-click, which deletes with any tool) acts on the cell under it and flashes the
// outline there; with Shift held, a drag then lays or removes a run (a plain drag pans, issue 175).
function editPointerDown(e, del = pick.tool === "delete") {
  const s = editedStructure(); if (!s) return false;
  if (pick.tool === "select" && !del) return selectAt(e);
  const f = s.frame, info = targetInfo(s, f, e.clientX, e.clientY, del), c = info.cell;
  hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS;
  const tapped = !del && info.hit && at(s, ...info.hit);
  // The grid's Core opens its panel: a base's Computer, or your ship's Cockpit (plan 50).
  if (tapped && tapped.welded && (s.kind === "ship" ? tapped.block === "cockpit" : isBaseCore(tapped.block) && structure(s.id))) { openComputer(s.id); return true; }
  // A lab opens its recipe picker (plan 64): it makes nothing until a recipe is set on it.
  if (tapped && tapped.welded && machineOf(tapped.block)?.kind === "lab") { openRecipes(s.id, tapped.id); return true; }
  if (!c) return true;
  const entry = { placed: [], removed: [] };
  const act = (cell) => { if (del) { const q = deleteAt(s, cell); if (q) entry.removed.push(q); } else { const id = placeAt(s, cell); if (id) entry.placed.push(id); } };
  act(c);
  if (!del && entry.placed.length) picker.remember();
  drag = { s, f, start: c, last: c.join(","), done: new Map([[c.join(","), true]]), entry, del };
  remember(entry);
  return true;
}
// A delete at a screen point from a right-click or a two-finger tap, with whatever tool is on.
function deleteAtPoint(px, py) {
  const s = editedStructure(); if (!s) return false;
  const f = s.frame, info = targetInfo(s, f, px, py, true);
  hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS;
  if (!info.hit) return true;
  const q = deleteAt(s, info.hit); if (q) remember({ placed: [], removed: [q] });
  return true;
}
// Q and E in the editor turn the placed piece under the pointer in place (a slope or a corner),
// or, over an empty cell, the pick; the camera turns by the camera control there.
let lastEditPointer = null;
function turnUnderPointer(quarters) {
  if (pick.tool === "select") { modifyPicked("turn", quarters); return; }
  const s = editedStructure();
  if (s && lastEditPointer) {
    const info = targetInfo(s, s.frame, lastEditPointer.x, lastEditPointer.y, true), q = info.hit && at(s, ...info.hit);
    if (q && hasSides(q.kind) && s.pieces.includes(q)) {
      net.send({ type: "turn", structure: s.id, id: q.id, quarters });
      remember({ placed: [], removed: [], turned: [{ id: q.id, quarters }] });
      hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS;
      return;
    }
  }
  picker.rotate(quarters);
}
function editPointerMove(e) {
  const s = editedStructure(); if (!s) return;
  lastEditPointer = { x: e.clientX, y: e.clientY };
  const f = s.frame;
  hoverInfo = targetInfo(s, f, e.clientX, e.clientY, drag ? drag.del : undefined);
  if (!drag) return;
  const end = cellOnLayer(f, e.clientX, e.clientY, drag.start[2]); if (!end) return;
  const key = end.join(","); if (key === drag.last) return; drag.last = key;
  for (const c of lineCells(drag.start, end)) {
    const k = c.join(","); if (drag.done.has(k)) continue; drag.done.set(k, true);
    if (drag.del) { const q = deleteAt(s, c); if (q) drag.entry.removed.push(q); } else { const id = placeAt(s, c); if (id) drag.entry.placed.push(id); }
  }
}
function sweepPending() { const now = performance.now(); for (const [k, v] of pending) if (v.pendingUntil < now) pending.delete(k); }
setInterval(sweepPending, 1000);

// ---- bench: ?bench=N lays N mixed pieces beside the rim point and, after a 1 s warm-up, reports fps and the render call's CPU ms over 5 s ----

const BENCH_WARMUP_MS = 1000, BENCH_MS = 5000;
const bench = {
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
function buildBench() {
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
function speedLine(me) { return `${Math.round(Math.max(0, me.speed || 0) * KMH_PER_UNIT_TICK)} KM/H ${(shipMass(me) / 1000).toFixed(1)} T`; }
function drawTelemetry(me) {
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
      if (p.explored) { const l = layoutOf(p); lines.push(`${pad("TYPE")}: ${p.type}${p.parent ? ` of ${planetName(p.parent)}` : ""}`, `${pad("ORES")}: ${l.ores.slice(0, 2).map((o) => `${itemMark(o)}${o.replace(/ ore$/, "")}`).join(" ")}${extractorAt(state, p.id) ? " EXTRACTOR" : ""}`); }
      // The hazard is named before landing (plan 40).
      const hz = p.explored ? planetHazardLine(p, pad) : null;
      if (hz) lines.push(hz);
    } else lines = [`${pad("STAR")}: ${sector.name}`, `${pad("CLASS")}: ${sector.star.cls}`, `${pad("BODIES")}: ${sector.planets.filter((p) => p.explored).length} / ${sector.planets.length}`];
    if (selection && selection.kind !== "planet") lines.unshift(`${pad("SEL")}: ${selName(state, selection) || selection.kind.toUpperCase()}`);
    // A sample states the figure's range rule, or the sim's reason the figure cannot go now.
    if (selection && selection.kind === "sample" && me) lines.splice(1, 0, `${pad("FETCH")}: ${sampleReason(state, me, selection, seenShown) ?? SAMPLE_RULE}`);
  }
  ascii.catalog.set(consoleLines(lines.slice(0, TELEMETRY_LINES)));
  // Under 480 px the ship's block sits under this one instead of beside it (plan 64; the widths are in index.html).
  // (placeShipBlock, on the block's resize: nothing is read here, a read forces a layout every frame.)
  updateGoals();
  picker.refreshBlocks(); refreshPickedControls();
  if (!me) { ascii.ship.set([who ? "SHIP: DOCKING..." : "SHIP: NONE"]); if (barChanged(null)) { setStrip(null); setEnterButton(null); } return; }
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
  { const held = itemsInline(me.items).trim(); if (held) s.push(held); }
  if (near) s.push(`NEAR: ${near.name}`);
  s.splice(TELEMETRY_LINES);
  ascii.ship.set(consoleLines(s));
  tradeSheet.update(state, me);
  setDampingRow(damping(me));
  if (barChanged(me)) { setStrip(me); setEnterButton(me); }
}
// The action bar (plan 44): the eleven actions in a fixed order at every level, each available or
// greyed with the validator's reason as its title; a tap on a greyed one toasts the reason.
const barButtons = new Map([...document.querySelectorAll("#bar [data-act]")].map((b) => [b.dataset.act, b]));
let barState = new Map(), barKey = "";
// Under 480 px the ship's block sits under the catalog block: placed when either changes size, not every frame (plan 65).
function placeShipBlock() { ui.ship.style.top = innerWidth <= 480 ? `${Math.round(ui.catalog.getBoundingClientRect().bottom)}px` : ""; }
new ResizeObserver(placeShipBlock).observe(ui.catalog); addEventListener("resize", placeShipBlock);
// seen: the crew's seen cells on the face shown (fog bits from the server), for the sample's reason.
const seenShown = (x, y) => !!surface && surface.shown && surface.fog.seen(x, y);
// landIntent: the moon the last Go named, which Land acts on once the ship holds in its planet's space (#178).
let landIntent = null;
let lastShipDraw = null; // the drawn pose of your ship, for the shipDraw debug hook
function barView() { if (myShip()?.surface) landIntent = null; return { selection, editing, pilotOn, seen: seenShown, landIntent }; }
// The bar is interface work, not frame work (plan 65): its actions, the large act and the pair are
// worked out when something they read changes (a state message, the selection, the view, build
// mode, the stick, the roof, the land intent), not every frame.
let barStamp = "", barPrimary = null;
function barChanged(me) {
  const v = barView(), sel = selection ? `${selection.kind}:${selection.id}:${selection.field ?? ""}:${selection.x ?? ""}:${selection.y ?? ""}` : "";
  const stamp = `${receivedAt}|${me ? me.id : ""}|${sel}|${focus.kind}:${focus.id}|${editing}|${pilotOn}|${roofOff}|${v.landIntent ?? ""}|${!!surface && surface.shown}|${menuOpen}|${renaming}|${viewZoom}`;
  if (stamp === barStamp) return false;
  barStamp = stamp;
  return true;
}
function setStrip(me) {
  setZoomButtons();
  const acts = state ? barActions(state, me, barView()) : [];
  barPrimary = me && state ? primaryAction(state, me, barView()) : null;
  barState = new Map(acts.map((a) => [a.id, a]));
  const key = JSON.stringify(acts.map((a) => [a.label, a.icon, a.reason, a.on, a.hidden]));
  if (key === barKey) return;
  barKey = key;
  for (const a of acts) {
    const b = barButtons.get(a.id);
    b.classList.toggle("grey", !!a.reason); b.setAttribute("aria-disabled", String(!!a.reason)); b.classList.toggle("on", !!a.on);
    // Only the menu row's buttons (Edit) are shown by the bar; the strip's are shown by setActions.
    if (b.closest("#menus")) b.hidden = !!a.hidden;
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
// are not shown; every available one is also in the overflow. While editing the pair is Delete and Undo.
const SHORT = { go: "Go", enter: "Enter", found: "Found", extractor: "Extract", scoop: "Collect", haul: "Haul", edit: "Edit", pilot: "Pilot", warp: "Warp", editShip: "Ship", trade: "Trade" };
function shortLabel(id, label) { return SHORT[id] ?? String(label).split(" ")[0]; }
// Pilot lives at the bottom of the Autopilot menu, not among the actions.
// Go and Haul live in the Navigate menu (buildGoMenu), not here.
const NAV_ACTIONS = ["go", "haul"];
const RELEVANCE = ["scoop", "descend", "dock", "enter", "extractor", "mode"];
let actionsKey = "";
function actionPair() {
  const me = myShip();
  if (editing) return [ui.del, ui.undo];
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
  if (key !== actionsKey) { actionsKey = key; placePanels(); }
  const mk = `${barKey}|${enterKey}|${editing}|${roofOff}|${editing ? (editTarget()?.pieces || []).filter((q) => q.welded && machineOf(q.block)).map((q) => q.id + !!q.paused).join() : ""}`;
  if (menuOpen === "more" && mk !== moreKey) buildMoreMenu();
  if (menuOpen === "computer" && !renaming && computerSheetKey() !== computerKey) buildComputerMenu();
  if (menuOpen === "recipes") { const g = recipeGrid(); if (!g) setMenu(null); else if (recipeKey(state, g.owner, g.q) !== recipesKey) buildRecipeMenu(); }
  moreKey = mk;
}
let moreKey = "";
// The overflow: every action that can run now, then the uncommon rows.
function buildMoreMenu() {
  const me = myShip(); ui.menuActs.innerHTML = "";
  const row = (icon, label, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "row"; b.setAttribute("role", "menuitem"); b.innerHTML = `<span class="ms">${icon}</span><span class="t"></span>`; b.querySelector(".t").textContent = label; b.addEventListener("click", fn); ui.menuActs.append(b); };
  if (me && state) {
    const prim = primaryAction(state, me, barView());
    if (prim && !prim.reason && !barButtons.has(prim.id)) row(prim.icon, prim.label, enter);
    for (const a of barActions(state, me, barView())) if (!a.reason && a.id !== "edit" && a.id !== "pilot" && !NAV_ACTIONS.includes(a.id)) row(a.icon, a.label, () => runAction(a.id));
    wreckRows(row, state, me, net.send, toast); // plan 40: Recover, Salvage, Abandon (client/wreck.js)
  }
  // The base's Computer and Ship status at every zoom (plan 59): the base in reach this ship may edit, and your ship.
  { const b = me && state ? buildTarget(state, me) : null; if (b && b.kind === "structure") row("dns", "Computer", () => openComputer(b.id)); }
  if (me) row("dns", "Ship status", () => openComputer(myShipId));
  row("groups", crew.open ? "Hide crew (P)" : "Crew (P)", toggleCrew);
  row("forum", "Chat (/)", () => setTimeout(() => crew.openChat()));
  if (editing) row("roofing", roofOff ? "Roof on" : "Roof off", () => ui.roof.click());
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
// Cockpit opens the same panel the same ways (the ship's name, its Core and its machines: the Kit);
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
function openComputer(id) { setTimeout(() => { computerFor = id; setMenu(menuOpen === "computer" ? null : "computer"); }); }
// The grid the panel shows: a base, or your own ship when computerFor is its id.
function computerGrid() { if (!state || !computerFor) return null; if (computerFor === myShipId) { const me = myShip(); return me ? { ship: true, s: me } : null; } const s = structure(computerFor); return s ? { ship: false, s } : null; }
function computerSheetKey() { const g = computerGrid(); if (g?.ship) return "ship" + g.s.name + g.s.pieces.filter((q) => q.welded && machineOf(q.block)).map((q) => q.id + !!q.paused + !!q.dark + (q.recipes || []).join("+")).join(); const s = g?.s; return s ? s.name + s.by + coreLine(s) + s.pieces.filter((q) => q.welded && machineOf(q.block)).map((q) => q.id + !!q.paused + (q.recipes || []).join("+")).join() + coop.accessKey(s, state) + droneSheetKey(state, s.id) + JSON.stringify(s.items) + JSON.stringify(myShip()?.items ?? null) : ""; }
// The Core's tier (plan 50), and DARK while a higher Core has no Power and the base works at Mk.1.
function coreLine(s) { const c = s.pieces.find((q) => q.welded && isBaseCore(q.block)); return c ? `MK.${builtTier(s)}${c.dark ? " DARK: MACHINES ABOVE MK.1 PAUSED" : ""}` : "NONE"; }
// Short of Power: the grid asked for more than it got this tick, with nothing left in store (issue 185).
function powerShort(p) { return !!p && p.demand > p.supply + 1e-6 && p.stored <= 0; }
// The Core panel's Power row: supply over demand per second, the store with a Battery, SHORT when demand is not met.
function powerLine(s) { const p = s.power; if (!p) return "NONE"; return `${fmtU(p.supply)}/${fmtU(p.demand)} U/S${p.cap ? `, ${Math.round(p.stored)}/${p.cap} U STORED` : ""}${powerShort(p) ? ", SHORT" : ""}`; }
function buildComputerMenu() {
  const panel = ui.computerMenu, g = computerGrid(), s = g?.s; panel.innerHTML = ""; computerKey = computerSheetKey();
  if (!s) return;
  const kv = (label, value) => { const d = document.createElement("div"); d.className = "kv"; d.innerHTML = `<span class="t"></span><span class="v"></span>`; d.querySelector(".t").textContent = label; d.querySelector(".v").textContent = value; panel.append(d); };
  const me = myShip(), mine = g.ship ? s.id === myShipId && !!account : !!me && accessOf(s).owner?.id === me.id;
  if (mine) nameRow(panel, g.ship ? "Ship" : "Base", s.name, (name) => (g.ship ? renameShip(name) : renameStructure(s, name)));
  if (g.ship) { if (!mine) kv("Ship", s.name.toUpperCase()); kv("Core", s.pieces.some((q) => q.welded && q.block === "cockpit") ? "COCKPIT MK.1" : "NONE"); }
  else { if (!mine) kv("Base", s.name.toUpperCase()); kv("Owner", s.by || "NONE"); kv("Core", coreLine(s)); kv("Power", powerLine(s)); }
  // Research (plan 56): the crew's Data, pooled across its members, and what this ship has read but not yet brought home.
  if (me) { const c = crewOf(state, me.id); if (c) kv("Crew", c.name.toUpperCase()); kv("Data", `${dataOf(state, me)}${g.ship && me.unread ? ` (+${me.unread} UNREAD)` : ""}`); }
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
    const done = () => { renaming = false; buildComputerMenu(); };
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
function targetName(order) { if (order.kind === "follow") return `FOLLOW ${(state.ships.find((s) => s.id === order.target)?.name ?? "").toUpperCase()}`; if (order.kind === "clear") return order.cell ? `ROCK ${order.cell[0]},${order.cell[1]}` : "ROCK"; if (order.kind === "move") return order.cell ? `${planetName(order.target)} ${order.cell[0]},${order.cell[1]}` : planetName(order.target); if (order.kind === "warp") return `WARP ${galaxy().sectors[Number(order.target)]?.name ?? order.target}`; const s = order.kind === "haul" ? structure(order.target) : null; if (s) return s.name; return order.target ? (order.field !== null && order.field !== undefined ? fieldName(state, order.target, order.field, order.face ?? shownFace(planet(order.target))) : planetName(order.target)) : ""; }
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
function selectedPlanet() { return state ? VS.selectedPlanet(viewCtx()) : null; }
// The one structure the map labels: the focused one, else the nearest to the ship among those
// drawn (space structures, and those on the shown surface), else none.
function selectedStructure(me, onSurface) {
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
const ZONE_NEAR = 2;
function nearestPlanetTo(me) {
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
  for (const ship of state.ships) { if (!inShownSector(ship) || (ship.surface && (ship.surface !== sid || !onShownFace(planet(sid), ship)))) continue; const w = shipWorld(ship), q = screen(w.x, w.y, 0.2); hits.push({ kind: "ship", id: ship.id, d: Math.hypot(q[0] - px, q[1] - py), r: 18 }); }
  for (const o of state.ore) { if (sid === o.planet || !planet(o.planet)) continue; const at = orePos(state, o, now); if (!at) continue; const q = screen(cell(at.pos.x), cell(at.pos.y), 0); hits.push({ kind: "ore", id: o.planet, d: Math.hypot(q[0] - px, q[1] - py), r: 12 }); }
  for (const p of [...state.sector.planets, ...moonsOf(state.sector)]) { if (sid === p.id) continue; const at = drawn.at.get(p.id), { pos } = planetAt(p, now), cx = at ? at.cx : cell(pos.x), cy = at ? at.cy : cell(pos.y), R = drawn.planets.get(p.id) ?? bodyRadius(p.radius, wppAt(cx, cy, 0)), q = screen(cx, cy, 0); hits.push({ kind: "planet", id: p.id, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(16, (R / wppAt(cx, cy, R)) * 0.8) }); }
  if (sid) {
    const p = planet(sid), f = surfaceFrame(p), left = (state.surfaces[surfaceKeyOf(p)] || {}).fields;
    // Rock under the pointer (plan 54): the builder clears it. It loses to anything else in reach.
    const g = view.pickPlane(px, py, 0), rock = rockCellAt(px, py);
    if (rock) hits.push({ kind: "rock", id: p.id, x: rock.x, y: rock.y, d: 13, r: 14 });
    // A field is picked only where it is drawn and tapped: with ore left, seen by the crew, and the tap on
    // the field's own disc (tap.js; #174). A field in fog or beside the tap took a double-click on empty
    // ground and sent the ship to it.
    f.layout.fields.forEach((fd, i) => { if ((left && left[i] <= 0) || !surface?.fog?.seen(fd.x, fd.y) || !g || !onField(fd, (g.x - f.ox) / f.k, (g.y - f.oy) / f.k)) return; const x = f.ox + (fd.x + 0.5) * f.k, y = f.oy + (fd.y + 0.5) * f.k, q = screen(x, y, 0); hits.push({ kind: "field", id: p.id, field: i, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(14, (fd.r * f.k) / wppAt(x, y, 0)) }); });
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

// A tap selects (plan 44), at every level; empty space clears the selection.
// A second tap on the selection runs Go, or Enter for a base in reach, else steps the view in.
function selectionOf(hit) { return hit.kind === "rock" ? { kind: "rock", id: hit.id, field: null, x: hit.x, y: hit.y } : hit.kind === "sample" ? { kind: "sample", id: hit.id, face: hit.face, field: null, x: hit.x, y: hit.y } : { kind: hit.kind, id: hit.id, field: hit.field ?? null }; }
function sameSelection(a, b) { return !!a && !!b && a.kind === b.kind && a.id === b.id && (a.field ?? null) === (b.field ?? null) && a.x === b.x && a.y === b.y; }
function setSelection(sel) { selection = sel; galaxySelected = sel && sel.kind === "sector" ? sel.id : null; barKey = ""; barStamp = ""; }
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
  const f = surfaceFrame(p);
  return { id: p.id, x: Math.floor((g.x - f.ox) / f.k), y: Math.floor((g.y - f.oy) / f.k) };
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
      const c = moveCellAt(px, py);
      if (c && me) {
        const why = queue ? null : canMove(state, me, c.x, c.y);
        if (why) { toast(why); return; }
        sendOrder({ kind: "move", x: c.x, y: c.y }, queue);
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
  const hit = pick3(px, py);
  if (!hit) { setSelection(null); return; }
  const sel = selectionOf(hit);
  if (!sameSelection(sel, selection)) { setSelection(sel); return; }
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
  else if (hit.kind === "field") net.send({ type: "order", kind: "scoop", target: hit.id, field: hit.field, ...q });
  else if (hit.kind === "home") net.send({ type: "order", kind: "return", ...q });
  else return;
  rememberDestination(hit);
}
// The Go menu's recent destinations: the last RECENT_GO targets the ship was sent to, most recent
// first, kept per world in localStorage; Home (Return, to the home planet's landing site) sits above them.
const RECENT_KEY = `exo.go.${worldId}`;
let recentGo = (() => { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY)); return Array.isArray(r) ? r : []; } catch { return []; } })();
function destinationName(hit) { return hit.kind === "home" ? `HOME, ${planetName(homePlanet(state).id)}` : hit.kind === "field" ? fieldName(state, hit.id, hit.field, hit.face ?? (planet(hit.id) ? shownFace(planet(hit.id)) : undefined)) : hit.kind === "ore" ? `ORE AT ${planetName(hit.id)}` : planetName(hit.id); }
function rememberDestination(hit) {
  landIntent = hit.kind === "planet" && planet(hit.id)?.parent ? hit.id : null;
  if (hit.kind === "home") return;
  const entry = { kind: hit.kind, id: hit.id, field: hit.field ?? null }, key = JSON.stringify(entry);
  recentGo = [entry, ...recentGo.filter((r) => JSON.stringify(r) !== key)].slice(0, RECENT_GO);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recentGo));
}
function buildGoMenu() {
  const rows = [{ kind: "home", home: true }, ...recentGo];
  ui.goMenu.innerHTML = "";
  // Go to the selection and Haul to base (plan 44's bar actions), first: each when it has a target, greyed with its reason when refused.
  { const me = myShip(), acts = me && state ? barActions(state, me, barView()) : [];
    for (const a of acts.filter((x) => NAV_ACTIONS.includes(x.id) && (x.id === "go" ? !!selection : !!haulBase(state, me)))) {
      const b = document.createElement("button"); b.type = "button"; b.className = "row" + (a.reason ? " grey" : ""); b.setAttribute("role", "menuitem"); b.dataset.act = a.id;
      b.setAttribute("aria-disabled", String(!!a.reason)); b.title = a.reason ? `${a.label}: ${a.reason}` : a.label;
      b.innerHTML = `<span class="ms">${a.icon}</span><span class="t"></span>`;
      b.querySelector(".t").textContent = a.reason ? `${a.label}: ${a.reason}` : a.label;
      b.addEventListener("click", () => { setMenu(null); runAction(a.id); });
      ui.goMenu.append(b);
    }
    if (ui.goMenu.children.length) { const sep = document.createElement("div"); sep.className = "sep"; ui.goMenu.append(sep); } }
  for (const r of rows) {
    const b = document.createElement("button"); b.type = "button"; b.className = "row"; b.setAttribute("role", "menuitem");
    b.innerHTML = `<span class="ms">${r.home ? "home" : r.kind === "field" || r.kind === "ore" ? "front_loader" : "navigation"}</span><span class="t"></span>`;
    b.querySelector(".t").textContent = r.home ? "Home" : destinationName(r);
    b.addEventListener("click", (e) => { const me = myShip(); if (!me) return; navigateTo({ kind: r.kind, id: r.id, field: r.field }, e.shiftKey || !!keys.fast); });
    ui.goMenu.append(b);
  }
  // The Warp section (plan 41): the lane neighbours of your ship's sector, each a warp order.
  // Only show neighbours whose sector has been visited (state.galaxy.visited).
  const me = myShip(), g = galaxy(), from = me ? me.sectorIndex : viewedIndex;
  const visitedNeighbours = neighboursOf(g, from).filter((i) => state.galaxy.visited.includes(i));
  if (visitedNeighbours.length) {
    const head = document.createElement("div"); head.className = "empty"; head.textContent = "Warp"; ui.goMenu.append(head);
    for (const to of visitedNeighbours) {
      const b = document.createElement("button"); b.type = "button"; b.className = "row"; b.setAttribute("role", "menuitem"); b.dataset.warp = String(to);
      b.innerHTML = `<span class="ms">rocket</span><span class="t"></span>`;
      b.querySelector(".t").textContent = `Warp to ${g.sectors[to].name}`;
      b.addEventListener("click", () => { if (warpTo(to) && pilotOn) dropStick(); });
      ui.goMenu.append(b);
    }
  }
  // Last, Pilot: take the stick yourself, or hand it back to the autopilot.
  const a = me && state ? barActions(state, me, barView()).find((x) => x.id === "pilot") : null;
  const sep = document.createElement("div"); sep.className = "sep"; ui.goMenu.append(sep);
  const p = document.createElement("button"); p.type = "button"; p.className = "row" + (pilotOn ? " on" : "") + (a && a.reason ? " grey" : ""); p.setAttribute("role", "menuitem");
  p.innerHTML = `<span class="ms">rocket_launch</span><span class="t"></span>`;
  p.querySelector(".t").textContent = pilotOn ? "Pilot: on (hand back to the autopilot)" : a && a.reason ? `Pilot: ${a.reason}` : "Pilot: take the stick";
  p.addEventListener("click", () => runAction("pilot"));
  ui.goMenu.append(p);
}
// The View menu (plans 44 and 51): the tiers in order, each greyed with its reason when it is not on your ship's path.
const LEVEL_ICONS = { galaxy: "scatter_plot", system: "public", planet: "explore", surface: "landscape", base: "home_work", ship: "rocket_launch" };
function buildViewMenu() {
  const cur = levelOf();
  ui.viewLevels.innerHTML = "";
  for (const [level, label] of LEVELS) {
    const t = levelTarget(level), b = document.createElement("button");
    b.type = "button"; b.className = "row" + (level === "surface" ? " sub" : "") + (t.reason ? " grey" : ""); b.setAttribute("role", "menuitem"); b.dataset.level = level;
    b.setAttribute("aria-disabled", String(!!t.reason)); b.title = t.reason || label;
    b.innerHTML = `<span class="ms">${LEVEL_ICONS[level]}</span><span class="t"></span>`;
    b.querySelector(".t").textContent = label;
    // A shut row carries its reason, so it reads without a hover (touch has none).
    if (t.reason) { const why = document.createElement("span"); why.className = "why"; why.textContent = t.reason; b.querySelector(".t").append(why); }
    b.classList.toggle("on", level === cur);
    b.addEventListener("click", () => goToLevel(level));
    ui.viewLevels.append(b);
  }
}
// The zoom pair beside the camera control (plan 44): greyed at the ends of the stack with the reason; the View button names the level.
let zoomKey = "";
function setZoomButtons() {
  const zin = state ? nextIn() : { reason: "NOT CONNECTED" }, zout = state ? nextOut() : { reason: "NOT CONNECTED" };
  const inReason = zin.reason || null, outReason = zout.reason || null;
  const name = levelName(levelOf()), key = `${inReason}|${outReason}|${name}|${atGalaxy()}`;
  if (key === zoomKey) return;
  zoomKey = key;
  for (const [b, reason, label] of [[ui.zoomIn, inReason, "Zoom in (= or ])"], [ui.zoomOut, outReason, "Zoom out (- or [)"]]) { b.classList.toggle("grey", !!reason); b.setAttribute("aria-disabled", String(!!reason)); b.title = reason ? `${label}: ${reason}` : label; }
  ui.view.querySelector(".t").textContent = SHORT_LEVEL[levelOf()] ?? name; ui.view.title = `Zoom: ${name}`;
  canvas.setAttribute("aria-label", `exo*space, the ${name.toLowerCase()} view`);
  if (menuOpen === "view") buildViewMenu();
  camctl.setRotate(!atGalaxy(), "NO ROTATION AT THE GALAXY");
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

// Pointer Events, each pointer by id. One pointer: a tap, a pan, or in the pilot's hands a boost
// along the drag; with the Edit tool, a tap lays or removes, a drag pans and Shift-drag lays a run. Two pointers:
// a pan by the midpoint and a pinch that zooms with the fingers' spread, one zoom run a contact (plan 59).
// A finger (plan 64): at the surface, base and ship levels, outside build mode, a one-finger drag from
// anywhere on the view drives. It takes the stick as a key does (the orders end, with the toast), the
// drag's direction on the ground is the heading and its length the throttle, full at BOOST_FULL_PX,
// and lifting the finger stops. The pan there is the two-finger drag, with the pinch. At the galaxy,
// system and orbit levels and in build mode a finger pans as before, with or without the stick. A tap,
// a double-tap and the held second tap never move TAP_SLOP_PX, so they stay what they were; a second
// finger ends the drive and starts the pinch. A mouse is unchanged: a drag pans, or boosts once the stick is taken.
const pointers = new Map();
let gesture = null;
function touchDrives() { const l = levelOf(); return !editing && !!myShip() && (l === "surface" || l === "base" || l === "ship"); }
// The faint mark of a touch drive: a ring of the full-throttle radius round the touch start and a dot under the finger.
function showStick(p) {
  if (!p) { ui.stick.hidden = true; return; }
  const dx = p.x - p.startX, dy = p.y - p.startY, d = Math.hypot(dx, dy), k = d > BOOST_FULL_PX ? BOOST_FULL_PX / d : 1;
  ui.stick.hidden = false; ui.stick.style.transform = `translate(${p.startX}px, ${p.startY}px)`;
  ui.stick.firstElementChild.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
}
function groundPoint(px, py) { return view.unproject(px, py, 0); }
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  gamepad.release();
  // A right-click deletes the piece under the pointer with any tool (plan 21).
  if (e.button === 2) { if (editing && state) deleteAtPoint(e.clientX, e.clientY); return; }
  // A tap on the world closes the build window and does nothing else (plan 58).
  if (picker.windowOpen) { picker.setWindow(false); placePanels(); return; }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
  if (pointers.size === 1) {
    // Issue 175: a plain drag pans, a tap lays on release; Shift held down lays or removes a run along the drag.
    if (editing && state && e.shiftKey && editPointerDown(e)) { gesture = { kind: "edit", id: e.pointerId }; return; }
    if (editing && state) { gesture = { kind: "etap", id: e.pointerId }; return; }
    gesture = { kind: "tap", id: e.pointerId, t: performance.now() };
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    if (gesture && gesture.kind === "boost") { endBoost(); showStick(null); }
    // A placement begun by the first finger is taken back when a second lands: the two-finger tap deletes instead.
    if (gesture && gesture.kind === "edit" && drag && editing) { const e0 = history[history.length - 1]; if (e0 === drag.entry && !drag.del) { undo(); } }
    drag = null;
    gesture = { kind: "pinch", base: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, t: performance.now(), first: { x: a.startX, y: a.startY }, moved: false, run: zoomRun() };
  }
});
canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId);
  if (editing && state && (!p || gesture?.kind === "edit")) editPointerMove(e);
  if (!p || !state) return;
  const prev = { x: p.x, y: p.y };
  p.x = e.clientX; p.y = e.clientY;
  if (!gesture || gesture.kind === "edit") return;
  if (gesture.kind === "tap" || gesture.kind === "etap") {
    if (Math.hypot(p.x - p.startX, p.y - p.startY) < TAP_SLOP_PX) return;
    const finger = e.pointerType === "touch";
    gesture = { kind: gesture.kind === "etap" ? "pan" : (finger ? touchDrives() : pilotOn) ? "boost" : "pan", id: e.pointerId, finger };
    if (gesture.kind === "boost" && !pilotOn) setPilot(true);
  }
  if (gesture.kind === "boost") { sendBoost(p); if (gesture.finger) showStick(p); return; }
  if (gesture.kind === "pan") { panBy(prev, p); return; }
  if (gesture.kind === "pinch" && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (Math.hypot(mid.x - gesture.mid.x, mid.y - gesture.mid.y) > TAP_SLOP_PX || Math.abs(dist - gesture.base) > TAP_SLOP_PX) gesture.moved = true;
    if (editing && !gesture.moved) return;
    panBy(gesture.mid, mid); gesture.mid = mid;
    // The frame follows the fingers' spread one to one (plan 59): the zoom moves by the log of the
    // spread's change over the log of the tier's range; one contact is one zoom run.
    if (gesture.moved && Math.abs(Math.log(dist / gesture.base)) > 1e-3) {
      const range = Math.log(levelHalfH(focus.kind, focus.id, 0) / levelHalfH(focus.kind, focus.id, 1));
      if (range > 0) runZoom(gesture.run, Math.log(dist / gesture.base) / range, { animate: false, ms: 0 });
      gesture.base = dist;
    }
  }
});
canvas.addEventListener("pointerleave", () => { if (hoverInfo) hoverInfo = { ...hoverInfo, live: false }; });
const TWO_FINGER_TAP_MS = 350;
function endPointer(e) {
  const p = pointers.get(e.pointerId); if (!p) return;
  pointers.delete(e.pointerId);
  if (gesture && gesture.kind === "tap" && gesture.id === e.pointerId && e.type === "pointerup") tap(p.x, p.y, { shift: e.shiftKey, downAt: gesture.t });
  if (gesture && gesture.kind === "etap" && gesture.id === e.pointerId && e.type === "pointerup" && editing && state) { editPointerDown(e); drag = null; }
  // A two-finger tap with the Edit tool on deletes the piece under the first finger (plan 21).
  if (gesture && gesture.kind === "pinch" && editing && state && !gesture.moved && performance.now() - gesture.t < TWO_FINGER_TAP_MS && e.type === "pointerup") { deleteAtPoint(gesture.first.x, gesture.first.y); gesture.moved = true; }
  if (gesture && gesture.kind === "boost" && gesture.id === e.pointerId) { endBoost(); showStick(null); }
  if (gesture && gesture.kind === "edit") drag = null;
  if (e.pointerType !== "mouse" && hoverInfo) hoverInfo = { ...hoverInfo, live: false };
  // The finger left after a pinch pans on, except where a finger drives: there it does nothing until it lifts.
  gesture = pointers.size === 1 ? { kind: "pan", id: [...pointers.keys()][0] } : null;
  if (gesture && (pilotOn || (e.pointerType === "touch" && touchDrives()))) gesture = null;
}
canvas.addEventListener("pointerup", endPointer); canvas.addEventListener("pointercancel", endPointer);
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
// The wheel: events closer than WHEEL_RUN_MS are one zoom run; each moves the zoom by its deltaY over
// WHEEL_SCALE of a tier (lines and pages are turned into pixels first).
let wheelRun = null;
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (!state) return;
  const now = performance.now(), dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? view.height : 1);
  if (!wheelRun || now - wheelRun.last > WHEEL_RUN_MS) wheelRun = zoomRun();
  wheelRun.last = now;
  runZoom(wheelRun, -dy / WHEEL_SCALE, { ms: ZOOM_EASE_MS });
}, { passive: false });

for (const [id, b] of barButtons) b.addEventListener("click", () => runAction(id));
$("btnGoals").addEventListener("click", () => goals.show(true));

ui.log.addEventListener("click", () => { logOpen = !logOpen; ui.log.classList.toggle("on", logOpen); renderLog([]); });
ui.enter.addEventListener("click", enter);
ui.zoomIn.addEventListener("click", () => zoomIn());
ui.zoomOut.addEventListener("click", () => zoomOut());
function toggleMode() { runAction("mode"); }
ui.roof.addEventListener("click", () => { roofOff = !roofOff; ui.roof.classList.toggle("on", roofOff); });
ui.del.addEventListener("click", () => setTool(pick.tool === "delete" ? "build" : "delete"));
ui.undo.addEventListener("click", undo);

// The three menus bottom left (plan 20): View (the levels), Go (recent destinations and home) and
// More (the uncommon actions); each a popover above its button that closes on a choice, a tap
// outside, or Escape; one open at a time.
// The Computer's sheet shares the overflow's button as its anchor and has no button of its own.
// The depot's job board (plan 34) is a sheet on the overflow's button too, opened from its Jobs row.
// One panel at a time: opening a menu, the inventory, the build window, the trade sheet, Settings or
// the how-to closes every other one. The goals and crew panels stay; they are part of the screen.
function closeOthers(keep) {
  if (keep !== "menu" && menuOpen) setMenu(null);
  if (keep !== "inventory" && inventory.open) inventory.toggle(false);
  if (keep !== "window" && picker.windowOpen) { picker.setWindow(false); placePanels(); }
  if (keep !== "trade" && tradeSheet.isOpen) tradeSheet.close();
  if (keep !== "settings" && settingsOpen) setSettings(false);
  if (keep !== "howto" && howto.isOpen) howto.close();
}
function openTrade() { closeOthers("trade"); tradeSheet.open(); }
function openHowTo() { closeOthers("howto"); howto.open(); }
const MENUS = { view: [ui.view, ui.viewMenu, buildViewMenu], go: [ui.go, ui.goMenu, buildGoMenu], more: [ui.more, ui.menu, buildMoreMenu], computer: [ui.more, ui.computerMenu, buildComputerMenu], recipes: [ui.more, $("recipeMenu"), buildRecipeMenu], jobs: [ui.more, $("jobsMenu"), buildJobsMenu] };
let jobsSheetKey = "";
function buildJobsMenu() { buildJobs($("jobsMenu"), state, myShip(), net.send); jobsSheetKey = jobsKey(state, myShip()); }
$("jobsMenu").addEventListener("refused", (e) => toast(e.detail));
let menuOpen = null;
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
  if (key !== "computer" && key !== "jobs" && key !== "recipes") btn.addEventListener("click", () => setMenu(menuOpen === "computer" || menuOpen === "jobs" || menuOpen === "recipes" ? null : key));
  panel.addEventListener("click", (e) => { if (e.target.closest(".row") && !e.target.closest(".keep")) setMenu(null); });
}
addEventListener("pointerdown", (e) => {
  if (menuOpen && !MENUS[menuOpen][1].contains(e.target) && !MENUS[menuOpen][0].contains(e.target)) setMenu(null);
  if (picker.windowOpen && !ui.win.contains(e.target) && !ui.picker.contains(e.target) && !$("btnCatalogRow").contains(e.target) && !$("btnInv").contains(e.target)) { picker.setWindow(false); placePanels(); }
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
// the stick keys are off and Z is Undo.
// S is the down arrow, as WASD reads: a brake in Turn steering, the down direction in Direct. C (Collect) is an action, not the stick.
const KEYMAP = { KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyW: "thrust", ArrowUp: "thrust", Space: "thrust", KeyS: "brake", ArrowDown: "brake", ShiftLeft: "fast", ShiftRight: "fast" };
addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code, k = KEYMAP[c];
  // The back-tick drops the debug console (issue #195); its field keeps every key while it is open.
  if (c === "Backquote") { e.preventDefault(); devConsole.toggle(); return; }
  if (c === "F10") { e.preventDefault(); toggleFullscreen(); return; }
  if (settingsOpen) { if (c === "Escape") setSettings(false); return; }
  // Shift alone only changes the stick's speed; it never takes the stick.
  if (k === "fast") { if (!keys.fast) { keys.fast = true; sendStick(); } }
  else if (k && !editing) { e.preventDefault(); if (!pilotOn) setPilot(true); if (!keys[k]) { keys[k] = true; sendStick(); } }
  // C sends Collect (plan 16): the figure mines the nearest field it can reach.
  if (c === "KeyC" && !editing && !menuOpen) { e.preventDefault(); runAction("scoop"); }
  if (c === "Enter" || c === "NumpadEnter") { if (!menuOpen) enter(); }
  if (c === "Escape") escapeAct();
  if (c === "KeyZ" && editing) undo();
  if (c === "KeyF") { if (editing && picker.canFlip()) picker.flip(); else toggleDamping(); }
  if (c === "KeyL") ui.log.click();
  if (c === "KeyI") inventory.toggle();
  if (c === "KeyK") toggleBuildWindow();
  if (c === "KeyJ") goals.toggle();
  if (c === "KeyH") howto.toggle();
  if (c === "KeyQ" || c === "KeyE") { if (editing) turnUnderPointer(c === "KeyE" ? 1 : -1); else rotate(c === "KeyE" ? 1 : -1); }
  if (c === "KeyT") toggleTilt();
  if (c === "KeyB" && buildingMode()) setBelow(elev !== BELOW_ELEVATION);
  if (c === "KeyV") runAction("edit");
  if (c === "KeyM") toggleMode();
  if (c === "KeyP") toggleCrew();
  if (c === "Slash") { e.preventDefault(); crew.openChat(); }
  // The miter (the profile) steps on Comma and Period while editing; [ and ] are zoom at every
  // level, the editor included, beside - and = (plan 38: one meaning per key, read by position).
  if (editing) {
    if (c === "KeyO") ui.roof.click();
    if (c === "KeyR") picker.rotate(1);
    if (c === "Comma" || c === "Period") picker.stepProfile(c === "Period" ? 1 : -1);
    if (c === "KeyX") setTool(pick.tool === "delete" ? "build" : "delete");
    // Digits 1-3 picked the layer; the layer control is hidden until it works, so they do nothing.
  }
  if (c === "Equal" || c === "NumpadAdd" || c === "BracketRight") zoomIn({ cross: !e.repeat });
  if (c === "Minus" || c === "NumpadSubtract" || c === "BracketLeft") zoomOut({ cross: !e.repeat });
});
addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k && keys[k]) { keys[k] = false; sendStick(); } });
labelShortcuts();
// Escape, and the controller's B: close what is open, else step out one layer.
function escapeAct() { if (howto.isOpen) howto.close(); else if (menuOpen) setMenu(null); else if (inventory.open) inventory.toggle(false); else if (picker.windowOpen) { picker.setWindow(false); placePanels(); } else if (editing) go({ type: "edit", on: false }); else if (pilotOn) setPilot(false); else go({ type: "escape" }); }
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
setInterval(() => { if (pilotOn) sendStick(); }, 500);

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
function trackDirect(now) {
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
function setSettings(on) {
  settingsOpen = on; ui.dialog.hidden = !on;
  agentAccess.show(on, !!(account && account.user));
  if (on) { closeOthers("settings"); refreshSettings(); ui.dlgClose.focus(); }
}
function refreshSettings() {
  for (const b of ui.dialog.querySelectorAll("[data-steering]")) { const on = b.dataset.steering === steering; b.classList.toggle("on", on); b.querySelector(".ms").textContent = on ? "radio_button_checked" : "radio_button_unchecked"; b.setAttribute("aria-checked", String(on)); }
  const me = myShip(), on = me ? damping(me) : true;
  ui.dlgDamping.classList.toggle("on", on); ui.dlgDamping.querySelector(".ms").textContent = on ? "radio_button_checked" : "radio_button_unchecked"; ui.dlgDamping.setAttribute("aria-checked", String(on));
  ui.dlgPad.textContent = gamepad.pad.connected ? gamepad.pad.id : "none";
  const signedIn = !!(account && account.user);
  ui.dlgSignIn.hidden = signedIn; ui.dlgHandle.hidden = !signedIn; ui.dlgSignOut.hidden = !signedIn;
  ui.dlgHandleV.textContent = (account && account.handle) || "";
  // Sound and Music sliders.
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

// Sound and Music sliders.
ui.dlgSoundVol.addEventListener("input", () => { ui.dlgSoundVolV.textContent = ui.dlgSoundVol.value; localStorage.setItem("exo.sound", ui.dlgSoundVol.value); sound.setVolumes(); });
ui.dlgMusicVol.addEventListener("input", () => { ui.dlgMusicVolV.textContent = ui.dlgMusicVol.value; localStorage.setItem("exo.music", ui.dlgMusicVol.value); sound.setVolumes(); });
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

// Font size (Settings): steps through FONT_SCALES; the row shows the current size.
const fontLabel = () => { ui.dlgFontSizeValV.textContent = `${Math.round(getFontScale() * 100)}%`; };
const stepFont = (d) => { const i = FONT_SCALES.indexOf(getFontScale()); setFontScale(FONT_SCALES[Math.max(0, Math.min(FONT_SCALES.length - 1, i + d))]); fontLabel(); view.labelsChanged(); placeShipBlock(); };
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
    else if (i === BTN.B) { if (settingsOpen) { setSettings(false); setPadFocus(null); } else if (tradeSheet.isOpen) { tradeSheet.close(); setPadFocus(null); } else if (menuOpen) { const opener = MENUS[menuOpen][0]; setMenu(null); setPadFocus(opener); } else if (inventory.open) { inventory.toggle(false); setPadFocus(null); } else if (picker.windowOpen) { picker.setWindow(false); placePanels(); setPadFocus(null); } else if (padFocus) setPadFocus(null); else escapeAct(); }
    else if (i === BTN.RB) zoomIn();
    else if (i === BTN.LB) zoomOut();
    else if (i === BTN.Y) padMenu("view");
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
function padPanel() { return settingsOpen ? ui.dialog : tradeSheet.isOpen ? $("trade") : menuOpen ? MENUS[menuOpen][1] : inventory.open ? $("inventory") : picker.windowOpen ? ui.win : null; }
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
function pollGamepad() {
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
// the telemetry and the toast; the menus sit above the bar.
function placePanels() {
  // The camera control shares the row, 1.4 buttons tall; the panels above clear whichever is taller.
  const h = ui.bar.offsetHeight, camTop = ui.cam.getBoundingClientRect().top;
  const base = Math.max(h, innerHeight - camTop + 4);
  // The row sits right above the bar and the camera control; the modifiers stack above it over the current block; the window
  // takes the modifiers' place (they hide while it is open) or, outside editing, sits above the bar alone.
  ui.picker.style.bottom = `${base}px`;
  const rh = ui.picker.hidden ? 0 : ui.picker.offsetHeight;
  const first = ui.picker.querySelector(".pk");
  ui.pickctl.style.bottom = `${base + rh}px`; ui.pickctl.style.left = `${first && !first.hidden ? first.getBoundingClientRect().left : 10}px`;
  const ch = ui.pickctl.hidden ? 0 : ui.pickctl.offsetHeight;
  const ph = rh + ch;
  ui.win.style.bottom = `${base + rh + 4}px`; ui.win.style.maxHeight = `${Math.max(200, innerHeight - base - rh - 92)}px`;
  ui.awaylog.style.bottom = `${base + ph + 4}px`; ui.toast.style.bottom = `${base + ph + 4}px`;
  // A menu stays inside the screen, the landscape phone included (plan 64): its height is what is left above the bar.
  for (const [, panel] of Object.values(MENUS)) { panel.style.bottom = `${h + 4}px`; panel.style.maxHeight = `calc(100dvh - ${h + 12}px - var(--sat))`; panel.style.boxSizing = "border-box"; }
  // The inventory sheet sits above the camera control and clears the five telemetry lines at the top.
  const inv = $("inventory"); inv.style.bottom = `${base + 4}px`; inv.style.maxHeight = `${Math.max(200, innerHeight - base - 92)}px`;
}
// Tips: a button's name, and the reason when it cannot run, centred above it while the pointer
// hovers or a finger is down (touch has no hover), and a moment after the finger lifts. The text is
// the button's title, moved to data-tip so the browser's own tooltip never doubles it.
const tip = $("tip");
let tipFor = null, tipTimer = 0;
function tipText(b) { if (b.title) { b.dataset.tip = b.title; b.removeAttribute("title"); } return b.dataset.tip || b.getAttribute("aria-label") || ""; }
function showTip(b) {
  const text = tipText(b); if (!text || b.hidden) return hideTip();
  clearTimeout(tipTimer); tipFor = b; tip.hidden = false; ascii.tip.set([text.toUpperCase()]);
  const r = b.getBoundingClientRect(), w = tip.offsetWidth, x = Math.max(10 + w / 2, Math.min(innerWidth - 10 - w / 2, r.left + r.width / 2));
  tip.style.left = `${x}px`; tip.style.top = `${r.top - tip.offsetHeight - 8}px`;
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
placePanels();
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
  if (what === "pulseLog") return pulseLog.map((p) => { const h = halfBeat(p.tempo), e = dayEpoch(p.seen); return { ...p, halfBeat: h, wait: p.at - p.seen, index: (p.at - e) / h }; });
  if (what === "pulses") return pulses.pending();
  if (what === "contents") { const g = arg ? state.structures.find((x) => x.id === arg) : myShip(); return g ? Object.fromEntries(dealContents(g.items, g.pieces)) : null; }
  // The drawn position of your ship each frame, in sim units, for the latency probe (docs/netcode.md).
  if (what === "clock") return { t: simNow(), server: state && state.t, rtt: clock.rtt(), rate: clock.rate(), lead: clock.lead(performance.now()) };
  if (what === "track") { const out = track; track = arg ? [] : null; return out; }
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
  if (what === "flight") { const f = flights.get(myShipId); return f ? { ...f.last, pad: f.pad, anim: f.anim && f.anim.kind } : null; }
  if (what === "enterLabel") return enterLabel || null;
  if (what === "camctl") { const r = ui.cam.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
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
  if (what === "windowAll") { picker.setAll(!!arg); return picker.all; }
  if (what === "inventory") { if (arg !== undefined) inventory.toggle(!!arg); return { open: inventory.open, amount: inventory.amount, text: $("inventory").textContent }; }
  if (what === "inventoryAmount") { inventory.setAmount(arg); return inventory.amount; }
  if (what === "pilot") { setPilot(!!arg); return pilotOn; }
  if (what === "focus") { if (arg) setFocus(arg); return { ...focus }; }
  if (what === "zoomIn") { zoomIn(); return { ...focus }; }
  if (what === "zoomOut") { zoomOut(); return { ...focus }; }
  if (what === "enter") { enter(); return { ...focus }; }
  if (what === "edit") { go({ type: "edit", on: !!arg }); return editing; }
  if (what === "editing") return { editing, tool: pick.tool, layer: pick.layer, figure: { ...figure, leg: undefined }, history: history.length, picker: ui.picker.hidden ? 0 : ui.picker.querySelectorAll(".pk").length };
  if (what === "pick") { Object.assign(pick, arg); picker.refresh(); return { ...pick }; }
  if (what === "picker") { if (arg === "rotate") picker.rotate(1); if (arg === "profile") picker.stepProfile(1); return { kind: pick.kind, profile: pick.profile, dir: pick.dir, window: ui.win.hidden ? 0 : ui.win.querySelectorAll(".bw-row, .bw-grid .pk").length, controls: [...ui.pickctl.querySelectorAll("button")].filter((b) => !b.hidden).map((b) => ({ id: b.id || b.getAttribute("aria-label"), on: b.classList.contains("on"), disabled: b.disabled })), ghost: ghostKey }; }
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
  // Your vehicle as drawn (one object, plan 65): as the mark (flight) or on its grid (ship tier, build mode), the world point of its pieces' footprint centre, its turn and scale, how far it is between the two, and the ship's grid frame.
  if (what === "vehiclePose") { const me = myShip(); if (!me) return null; const o = sceneObjects.ships.get(myShipId), f = shipFrame(me), g = o && o.station.group.visible ? o.station.group : null, pose = g && { at: [g.position.x, g.position.y], rot: g.rotation.z, scale: g.scale.x }, k = drawn.grid ?? 0;
    return { heading: predicted(me).heading, mark: k < 1 ? pose : null, grid: k >= 1 ? pose : null, blend: k, frame: { cx: f.cx, cy: f.cy, px: f.px, py: f.py, step: f.step, rot: f.rot }, quarter: editQuarter(), compass }; }
  // The edit grid's outline on screen, as drawn and as the frame puts the grid's corners (they must agree).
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
  if (what === "shipScreen") { const sh = state.ships.find((x) => x.id === arg || x.name === arg); if (!sh) return null; const w = shipWorld(sh), q = view.project(w.x, w.y, 0.2); return { id: sh.id, px: q[0], py: q[1], surface: sh.surface, face: sh.face, order: sh.order && sh.order.kind }; }
  if (what === "rockScreen") { const p = planet(shownSurface()); if (!p) return null; const f = surfaceFrame(p), [x, y] = arg; const q = view.project(f.ox + (x + 0.5) * f.k, f.oy + (y + 0.5) * f.k, groundTop(p, x, y) * f.k); return { px: q[0], py: q[1], pick: rockCellAt(q[0], q[1]) }; }
  if (what === "hit") return pick3(arg[0], arg[1]);
  if (what === "pickPlane") { const g = view.pickPlane(arg[0], arg[1], 0); return g && { x: g.x * CELL_UNITS, y: g.y * CELL_UNITS }; }
  if (what === "gesture") return { pointers: pointers.size, gesture: gesture && gesture.kind, boost, stick: !ui.stick.hidden, pilot: pilotOn, drives: touchDrives(), age: performance.now() - receivedAt };
  if (what === "pan") { pan = { x: arg[0], y: arg[1] }; view.rig.set(levelPose(), { animate: false }); return { ...pan }; }
  if (what === "skyFov") return view.skyFov;
  if (what === "menu") { setMenu(arg === true ? "more" : arg || null); return menuOpen; }
  if (what === "settings") { if (arg !== undefined) setSettings(!!arg); return { open: settingsOpen, steering, rows: [...ui.dialog.querySelectorAll(".row")].map((b) => ({ text: b.querySelector(".t").textContent, on: b.classList.contains("on") })), pad: ui.dlgPad.textContent }; }
  if (what === "steering") { if (arg) setSteering(arg); return { steering, want: directWant(), message: pilotOn && steering === "direct" ? directMessage() : null }; }
  if (what === "menuRows") { const [, panel] = MENUS[arg] || MENUS.more; return [...panel.querySelectorAll(".row")].filter((b) => !b.hidden).map((b) => ({ id: b.id || b.dataset.level || b.querySelector(".t").textContent, on: b.classList.contains("on"), text: b.querySelector(".t").textContent })); }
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
  if (what === "goals") { if (arg === "full") goals.show(true); else if (arg !== undefined) goals.toggle(); return { mode: goals.mode, text: $("goalsText").textContent, hidden: $("goals").hidden }; }
  if (what === "jobs") { if (arg) setMenu("jobs"); return { open: menuOpen === "jobs", jobs: state?.jobs, rows: [...$("jobsMenu").querySelectorAll(".row")].map((b) => ({ id: b.dataset.job, text: b.textContent, reason: b.dataset.reason })) }; }
  if (what === "howto") { if (arg) openHowTo(); else if (arg === false) howto.close(); return { open: howto.isOpen, text: howto.text() }; }
  if (what === "strip") return [...ui.strip.querySelectorAll("button")].filter((b) => !b.hidden).map((b) => b.id);
  if (what === "structurePieces") { const s = structure(arg || focus.id); return s ? s.pieces.map((q) => ({ id: q.id, x: q.x, y: q.y, z: q.z, kind: q.kind, dir: q.dir, profile: q.profile, welded: q.welded })) : null; }
  if (what === "faceBlend") { const p = faceEase.id && planet(faceEase.id); return { id: faceEase.id, b: faceEase.b, shape: p ? shapeOf(p) : null, ground: surface && surface.shown ? surface.opacity ?? 0 : null, halfH: view.rig.shown.halfH, planets: arg === "planets" ? [...state.sector.planets, ...moonsOf(state.sector)].map((q) => [q.id, shapeOf(q), q.name, !!q.parent]) : undefined }; }
  if (what === "send") { net.send(arg); return true; }
  // The debug console: a string runs as a line; true or false opens or closes it; the output text comes back.
  if (what === "console") { if (typeof arg === "string") { devConsole.show(true); devConsole.run(arg); } else if (typeof arg === "boolean") devConsole.show(arg); return { open: devConsole.open, text: devConsole.text() }; }
  if (what === "computer") { openComputer(arg); return true; }
  if (what === "recipes") { if (arg) openRecipes(arg[0], arg[1]); return { open: menuOpen === "recipes", rows: [...$("recipeMenu").querySelectorAll(".row.recipe")].map((b) => ({ recipe: b.dataset.recipe, on: b.getAttribute("aria-checked") === "true", text: b.textContent, reason: b.classList.contains("grey") ? b.title : null })) }; }
  if (what === "coop") return { ...coop.debug(state, myShip(), arg), invite: invites.link, inviteOpen: invites.open, pings: pings.list(), crewOpen: crew.open, chat: crew.chat.map((l) => `${l.name}: ${l.text}`), panel: $("crew").textContent };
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
