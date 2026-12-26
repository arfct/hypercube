// The scene (plan 65): what the map draws and how. The view and its canvas; the objects for the
// sector shown, its bodies, surfaces, bases, ships and the galaxy; block status; the zoom line's
// edges and bands as the app's focus gives them; and draw(), the frame: it places every object for
// the sim time, sets what is shown from the zoom line, and renders. The app (main.js) owns the state
// received, the focus, the selection, input and the edit tool; this module reads them through its
// imports of main.js and main.js calls in here, so the two import each other. Nothing at this
// module's top level may read a main.js binding: it is evaluated first.
import { placedOrient, pickOrient, orientModel } from "../picker.js";
import { orientOf } from "../sim/orient.js";
import { gridFrame, axisFrame, cellToWorld } from "../frame.js";
import { B, figureModel, walkFigure, figureScale, FIGURE_HEIGHT_SHIP_BLOCKS } from "../figure.js";
import { createView, C, MORPH_MS, SKY_DOLLY } from "./index.js";
import { blockParts, contentParts, batchLine, unpaidParts, exhaustOf, isThruster } from "./blockmodels.js";
import { createScheduler, dealContents, contentsKey, breathe, EPOCH, batchShare, batchStep, BATCH_STEPS } from "../pulse.js";
import { createMarks } from "./marks.js";
import { frameDues, duesKey } from "../place.js";
import { tempoOf as scoreTempo } from "../music.js";
import { facePoseOf, blendPose, faceBlend, liftBlend, posePoint } from "./faceground.js";
import { liftNow, liftFace, liftShare, RISE_BLOCKS } from "../launch.js";
import { createFaceView, faceViewAlpha, nextStageFace } from "./faceview.js";
import { zoomOf, edgeBetween, bandsAt, groundOpacity } from "./zoom.js";
import * as THREE from "three";
import { isNpcId } from "../trade.js";
import { motion } from "../predict.js";
import { sampleValue } from "../actions.js";
import { hover, HOVER_NAMED } from "../pointer.js";
import { itemName } from "../names.js";
import { drawMarkers } from "../markers.js";
import * as VS from "../view-state.js";
import { orderLegs, legPath } from "../orders.js";
import { createWreckLayer } from "../wreck.js";
import { damagedColor, damageKey } from "../hazard.js";
import * as sound from "../sound.js";
import { cuesOf, productsOf, gatheredOf } from "../cues.js";
import { createDroneMarks, tickDroneSheet } from "../drones.js";
import { allowedBox } from "../placeok.js";
import { STRUCTURE_LAYERS, scannedOres, planetAt, spinAt, orePos, hashSeed, CELL_UNITS, SPACE_CELL_UNITS, dockedStructure, nearbyStructures, inBaseArea, baseRadius, baseCentre, gridCells, itemOf, machineOf, samplesFor, FIGURE_RANGE_CELLS, spaceRadius, surfaceLayout, homeFace, surfaceKey, facesOf, decodeBits, ROCK, RANGE, OFF, fieldAt, fieldCentre, structureOrigin, galaxyOf, lanesFrom, sectorIndexOfStructure, STAR_COLORS, oreColour, gasAt, CONDENSER_SECONDS, buildReach, machineProgress } from "../sim/index.js";
// The app: the state last received, the focus, the selection, the edit tool and the frame's other
// steps live in main.js; the scene reads them each frame.
import {
  FLAT, LANE_CELLS, LAYERS, ROOF_LIFT, SHOT_LENGTH, SN, SURFACE_BASE_LIFT, TRAIL_LENGTH, ZONE_NEAR, applyView, approach, bench,
  buildBench, buildingMode, clock, drawTelemetry, editQuarter, editTarget, editing, figure, flashUntil, focus, galaxySelected, ghost,
  ghostKey, placeRefusal, hoverBox, hoverInfo, hoverLoop, inventory, landing, lastShipDraw, lastShipDrawn, levelHalfH, levelPose, menuOpen, modelPose,
  guideTarget, myShipId, nearestPlanetTo, pan, pick, pickedBox, pickedPiece, pings, pollGamepad, predicted, receivedAt, roofOff, selectedPlanet,
  selectedStructure, selection, landMark, sendPose, setFocus, shotLines, shots, skyOpacity, state, stepApproach, stepFigure, stepLanding, syncPickView,
  systemHalfH, tierEndHalfH, trackDirect, trails, underground, viewRecord, viewedIndex, setViewedIndex, setPan, setLastShipDrawn, setLastShipDraw, setGhostKey, setShots,
} from "../main.js";

export const canvas = document.getElementById("map");
export const view = createView(canvas, document.getElementById("labels"));
export const renderer = view.renderer;

// ---- the scene ----

export function myShip() { return state && state.ships.find((s) => s.id === myShipId); }
export function cell(v) { return v / CELL_UNITS; }
export function extent() { return cell(Math.abs(state.sector.rim.x)) * 1.04; }
// The client clock (predict.js, docs/netcode.md): the server time your input lands at, advancing
// every frame and eased toward the server's, never backward. Planets, spins, ore and warps are
// functions of it; your ship is predicted to it; other ships are carried to it along their velocity.
export function simNow() { return clock.now(performance.now()) ?? state.t; }
// The sim time the last frame was drawn at: picking between frames uses it, so a tap lands where
// the camera showed the moving surface, not where the surface has slid to since.
let drawnAt = 0;
export function drawTime() { return drawnAt || simNow(); }
export function planet(id) { return state.sector.planets.find((p) => p.id === id) ?? state.sector.moons?.find((p) => p.id === id); }
export function moonsOf(sector) { return sector.moons ?? []; }
export function sectorIndexShown() { const me = state && state.ships.find((s) => s.id === myShipId); return me ? me.sectorIndex : state.galaxy.home; }
export function galaxy() { return galaxyOf(state.seed, state.galaxy.count); }
function curSector() { return galaxy().sectors[viewedIndex]; }
// A sector's place at the galaxy level, in world cells: lane units from the current sector, which sits at the origin.
export function galaxyPos(index) { const g = galaxy(), s = g.sectors[index], c = curSector(); return { x: (s.x - c.x) * LANE_CELLS, y: (s.y - c.y) * LANE_CELLS }; }
export function atGalaxy() { return focus.kind === "galaxy"; }
export function inShownSector(ship) { return ship.sectorIndex === viewedIndex; }
export function structure(id) { return state.structures.find((s) => s.id === id); }
// The face of a body that is shown as its surface (plan 54): the one the focused base or your ship
// is on, else the body's home face.
export function shownFace(p) {
  const s = focus.kind === "structure" ? structure(focus.id) : null;
  if (s && s.plane === "surface" && s.planet === p.id) return s.face ?? homeFace(p);
  const me = myShip();
  if (me && me.surface === p.id && me.face != null) return me.face;
  // Through a lift-off the face the ship left stays the ground (plan 72).
  const lifting = liftFace(p.id);
  if (lifting != null) return lifting;
  return homeFace(p);
}
export function layoutOf(p, face = shownFace(p)) { return surfaceLayout(state.sector.seed, p, face); }
export const surfaceKeyOf = (p) => surfaceKey(p.id, shownFace(p));
// Is a thing on a body's surface on the face shown?
export const onShownFace = (p, thing) => (thing.face ?? homeFace(p)) === shownFace(p);
function faceHalf(p) { return cell(p.radius) * 1.2; }

// The surface plane of a planet is drawn under the planet and moves with it (plans 16, 54): the face
// shown, its square of cells faceHalf in half-width, the face's area centroid at the planet's
// centre; k world cells per surface cell, (ox, oy) the world point of cell (0, 0)'s corner; R the
// solid's circumradius in world cells at that scale.
export function surfaceFrame(p, t = drawTime()) {
  const layout = layoutOf(p), { pos } = planetAt(p, t), half = faceHalf(p), k = (2 * half) / layout.side, cx = cell(pos.x), cy = cell(pos.y);
  return { layout, k, half, cx, cy, ox: cx - layout.origin[0] * k, oy: cy - layout.origin[1] * k, R: layout.scale * k };
}
// A structure's grid in world cells: origin and the size of one of its cells.
export function structureFrame(s, t = drawTime()) {
  if (s.plane === "surface") { const f = surfaceFrame(planet(s.planet), t); return axisFrame(f.ox + s.x * f.k, f.oy + s.y * f.k, f.k, gridCells(s), { surface: f }); }
  const o = structureOrigin(state, s, t);
  return axisFrame(cell(o.x), cell(o.y), cell(SPACE_CELL_UNITS), gridCells(s), { surface: null });
}
// The ship's own grid (plan 22), SN cells with the nose along +x (client/frame.js). In space it is
// half a structure's cell, centred on the ship and axis-aligned. On a surface (plan 59's amendment)
// it is the vehicle as drawn in flight: a piece SURFACE_SHIP_STEP of a surface cell, the pieces'
// footprint centred on the ship's point, turned to its heading, so build mode neither turns nor
// moves nor resizes the vehicle in the world.
export function shipFrame(ship) {
  const w = shipWorld(ship);
  if (!ship.surface || w.k == null) return gridFrame({ cx: w.x, cy: w.y, px: SN / 2, py: SN / 2, step: cell(SPACE_CELL_UNITS) / 2, n: SN, surface: null });
  const [px, py] = shipPivot(ship);
  return gridFrame({ cx: w.x, cy: w.y, px, py, step: w.k * VS.SURFACE_SHIP_STEP, rot: predicted(ship).heading, n: SN, surface: null });
}
// The grid point a ship's mark turns about: the centre of its pieces' footprint (setShipMark), the
// grid's centre with none. Held while build mode is on, so a piece laid at the edge does not slide
// the vehicle under the pointer; the mark takes up the new footprint when build mode ends.
export let editPivot = null;
export const setEditPivot = (v) => { editPivot = v; };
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
export function shipWorld(ship, asGalaxy = atGalaxy()) {
  const p = predicted(ship);
  if (asGalaxy) return { ...galaxyShipPos(ship), k: null };
  if (ship.surface) { const f = surfaceFrame(planet(ship.surface)); return { x: f.ox + cell(p.x) * f.k, y: f.oy + cell(p.y) * f.k, k: f.k }; }
  return { x: cell(p.x), y: cell(p.y), k: null };
}
// A ship's mark at the galaxy level: at its sector, or along the lane by the warp's progress.
export function galaxyShipPos(ship) {
  if (!ship.warp) return galaxyPos(ship.sectorIndex);
  const a = galaxyPos(ship.warp.from), b = galaxyPos(ship.warp.to), t = Math.min(1, Math.max(0, (simNow() - ship.warp.t0) / Math.max(ship.warp.t1 - ship.warp.t0, 1e-6)));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
// Which surface plane is shown: the focused planet's, or the one a focused structure stands on.
export function shownSurface() {
  if (focus.kind === "surface") return focus.id;
  if (focus.kind === "structure") { const s = structure(focus.id); return s && s.plane === "surface" ? s.planet : null; }
  if (focus.kind === "ship") { const me = myShip(); return me ? me.surface : null; }
  return null;
}

const wreckLayer = createWreckLayer(view, C);
export const sceneObjects = { orbits: [], moonOrbits: [], planets: new Map(), ore: new Map(), ships: new Map(), structures: new Map() };
const droneMarks = createDroneMarks(view, C); // drones (plan 17): marks and routes, client/drones.js
export const shapeOf = (b) => b.shape || "cube";
export let ground = null, star = null, shipPieces = null, stars = null, surface = null;
export let selRing = null, selSquare = null;
let hoverLabel = null;
// The box a ship's Cockpit allows (plan 72, bug 2): the dashed edges of the cells a piece may go in, and the picked layer's loop inside it.
export let allowBox = null;
export let figureBody = null, figureLoad = null, layerOutline = null, gridSub = null, gridOutline = null, planetRing = null, zoneDim = null, zoneLit = null, perimeter = null, perimeterBase = null;

export function buildSector() {
  buildSectorStatic();
  shipPieces = shipModel();
  figureBody = view.solid(); figureLoad = view.solid();
  figureBody.set(figureModel()); figureLoad.set([{ kind: "box", x: -B * 1.5, y: B * 1.5, z: B, w: B * 3, d: B, h: B * 2, color: C.PEACH }]);
  layerOutline = view.stroke({ shape: "square", color: C.GRID, dash: true }); gridSub = view.stroke({ shape: "subcell" }); gridOutline = view.stroke({ shape: "square", color: C.DIM });
  allowBox = { loops: [0, 1].map(() => view.stroke({ color: C.LAV, max: 5, dash: true })), posts: [0, 1, 2, 3].map(() => view.stroke({ color: C.LAV, max: 2, dash: true })), layer: view.stroke({ color: C.GRID, max: 5, dash: true }), shown: null };
  for (const h of allowStrokes()) h.show(false);
  // A surface base's buildable cells in build mode (plan 60): the outline of the cells its area touches.
  planetRing = view.stroke({ shape: "circle", color: C.LAV, opacity: 0.4 });
  // A planet's space (plan 13): dim when your ship is near it, lit chartreuse while the ship holds there.
  zoneDim = view.stroke({ shape: "circle", color: C.LAV, opacity: 0.18, segments: 128 }); zoneLit = view.stroke({ shape: "circle", color: C.FLAG, opacity: 0.85, segments: 128 });
  // The selection's ring (plan 44), chartreuse, over the bodies.
  selRing = view.stroke({ shape: "circle", color: C.FLAG, opacity: 0.95, segments: 64 }); view.overlay(selRing, true);
  if (!hoverLabel) { hoverLabel = view.label(C.FLAG, 4); hoverLabel.el.classList.add("hov"); }
  // A selected rock is its cell's square at the pile's top (plan 63), not a ring over its neighbours.
  selSquare = view.stroke({ shape: "square", color: C.FLAG }); view.overlay(selSquare, true);
  buildOrderMarks(); buildCrumbs();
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
export function switchSector(idx) {
  setViewedIndex(idx); state.sector = state.sectors[idx];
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
// its arrival signature; the world's ticks wait for the next eighth (each cue's row in cueset.js says).
export function soundOnState(prev, next, type) {
  const me = myShipId ? next.ships.find((s) => s.id === myShipId) : null;
  // The music's sector first (the one a warp is going to, while in warp), so a warp's cues and bells are in the right key.
  sound.place(next, me);
  if (!prev || type === "sync" || !myShipId) return;
  const was = prev.ships.find((s) => s.id === myShipId);
  const sit = VS.situationOf(next, me), old = VS.situationOf(prev, was);
  for (const c of cuesOf(prev, next, myShipId)) {
    if (c.source === "other") { const s = next.ships.find((x) => x.id === c.ship); sound.cue(c.cue, null, { level: 0.6, pan: panTo(me, s) }); }
    else sound.cue(c.cue);
  }
  // What the ship gathered (plan 67): the item's own tone on the next eighth, with the mine or drop tick.
  for (const g of gatheredOf(prev, next, myShipId)) sound.product(g.item, itemOf(g.item)?.stage ?? "raw");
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
export function arriveFromWarp(from) {
  clearTimeout(warpArrival);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { applyView({ ...VS.initialView() }, { animate: false }); return; }
  applyView({ ...VS.initialView(), kind: "galaxy", zoom: VS.midZoom("galaxy") }, { animate: false });
  setPan(galaxyPos(from)); view.rig.set(levelPose(), { animate: false });
  setPan({ x: 0, y: 0 }); view.rig.set(levelPose(), { ms: WARP_LANE_MS });
  warpArrival = setTimeout(() => { if (focus.kind === "galaxy") setFocus({ kind: "system", id: null }); }, WARP_LANE_MS);
}
// The galaxy's objects (plan 41): a dot per sector in its class colour (a small body once visited, an
// outline until then), the lanes faded with the current sector's at full, the current sector's ring,
// the home sector's chartreuse dashed square (a flag is edge-on from overhead), a station mark
// beside a sector that holds one of the crew's structures, one label.
export const galaxyObjs = { dots: [], lanes: [], hot: [], bases: [], ring: null, flag: null, label: null, laneKey: -1 };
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

// A flying ship's shadow: one unit quad, scaled to the footprint of its pieces (their bounds on the grid, the
// nose along +x), drawn over the ground and under everything that stands on it.
const SHADOW_LIFT = 0.03, SHADOW_OPACITY = 0.5;
let shadowParts = null;
function makeShadow() {
  shadowParts ??= { geometry: new THREE.PlaneGeometry(1, 1), material: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
  const m = new THREE.Mesh(shadowParts.geometry, shadowParts.material);
  m.renderOrder = 1; m.visible = false;
  view.scene.add(m);
  // A handle as the scene's others are: remove() takes it out with the ship.
  return { mesh: m, remove() { m.removeFromParent(); } };
}
function footprintOf(pieces) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of pieces) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x + 1); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y + 1); }
  return { w: x1 - x0, d: y1 - y0 };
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
export function surfaceObjects(p) {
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
  // The ground rides its face through a lift-off (view.carry, plan 72).
  for (const h of [grid, rocks, edge, fog]) view.carry(h, true);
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
export function groundTop(p, x, y) {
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
// Through a lift-off the seen cells of the face the ship left are kept (the server sends them only for the surface
// the ship is on), so the ground is still there to sink into the body (plan 72, bug 12).
let fogLast = null;
function fogNow() {
  if (state.fog) fogLast = state.fog;
  return state.fog ?? (fogLast && liftNow(performance.now()) ? fogLast : null);
}
export function seenBits(key, n) {
  const fog = fogNow(), raw = fog && fog.key === key ? fog.bits : null;
  if (raw !== fogCache.raw || key !== fogCache.key || n !== fogCache.n) fogCache = { raw, key, n, bits: raw ? decodeBits(raw, Math.ceil((n * n) / 8)) : null };
  return fogCache.bits;
}
export const isSeen = (bits, n, x, y) => !!bits && x >= 0 && y >= 0 && x < n && y < n && !!(bits[(y * n + x) >> 3] & (1 << ((y * n + x) & 7)));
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
  return { mesh, draw, seen, hide(on) { hidden = on; if (on) mesh.visible = false; }, remove() { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); tex.dispose(); } };
}
// ---- block status (plan 62) ----
// One scheduler for a production's pulse and its tone: both at the next half beat of the sector's piece (plan 66's
// tempo, read from the seed and star class as sound.js does, so the grid holds with sound off).
export const pulses = createScheduler(), pulseLog = [];
let tempoOf = { key: "", tempo: 52 };
function musicTempo(sector = state?.sector) {
  const seed = sector?.seed ?? "LIBRA", cls = sector?.star?.cls ?? sector?.cls ?? "G", key = seed + "|" + cls;
  if (key !== tempoOf.key) tempoOf = { key, tempo: scoreTempo(seed, cls) };
  return tempoOf.tempo;
}
export function schedulePulses(events, sector) {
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
// A ship's thrusters fire (issue #187) while it accelerates under its own power: thrust on in
// flight, or the drive pushing forward; not on a pad, landed or in a warp. An Ion thruster left
// dark by its grid does not fire.
export function thrustingOf(ship) {
  if (!ship || ship.pad || ship.landed || ship.warp || !Array.isArray(ship.pieces)) return false;
  return (ship.thrust ?? 0) > 0 || (ship.drive?.accel ?? 0) > 0;
}
// The exhaust's flicker: a scale about the nozzle and an opacity, from wall time and the piece, so
// thrusters on one ship do not flicker in step. Reduced motion holds it at rest, full size.
function flicker(now, seed, reduced) {
  if (reduced) return { scale: 1, opacity: 0.8 };
  const a = Math.sin(now * 23 + seed * 1.7), b = Math.sin(now * 37 + seed * 2.9);
  return { scale: 0.85 + 0.12 * a + 0.06 * b, opacity: 0.6 + 0.25 * b + 0.15 * a };
}
// A producer's progress bar (issue #184): a track over the block's cell and a fill along it to the
// fraction of the batch done (machineProgress) in cyan, the running tone, in steps, so the overlay is rebuilt ten times a
// cycle and not each frame. Drawn while the block is running.
const BAR_STEPS = 10, BAR = { x: 0.04, y: 0.4, z: 1.04, w: 0.92, d: 0.2, h: 0.12 };
const barBox = (q, ox, oy, f) => [{ kind: "box", dir: "", profile: "straight", x: q.x + BAR.x - ox, y: q.y + BAR.y - oy, z: q.z + BAR.z, w: BAR.w * f, d: BAR.d, h: BAR.h, color: C.LAV, frame: false }];
// The overlays on a grid's producers this frame: a pulse (scaled copy, lines flashing the product's colour), else a
// running machine's breathing lines in the colour of what it makes, with its progress bar; on a thrusting ship each
// thruster's exhaust. (ox, oy) is the station's offset of the pieces.
function blockStatus(station, grid, { ox = 0, oy = 0, lifted = false, firing = false } = {}) {
  const now = Date.now() / 1000, reduced = REDUCED_MOTION.matches, list = [];
  for (const q of grid.pieces ?? []) {
    if (!q.welded || (lifted && q.z === LAYERS - 1)) continue;
    const key = `${q.id}|${q.block}|${q.x},${q.y},${q.z}|${q.dir}|${q.orient}|${ox},${oy}`;
    if (isThruster(q.block)) {
      if (!firing || q.dark) continue;
      const e = exhaustOf(q.block, pieceModel(q)), k = flicker(now, q.x * 7 + q.y * 3 + q.z, reduced);
      list.push({ key: "t|" + key, models: () => e.parts.map((m) => ({ ...m, x: m.x - ox, y: m.y - oy })), faces: false, color: e.colour, opacity: k.opacity, scale: k.scale, px: e.px - ox, py: e.py - oy, pz: e.pz });
      continue;
    }
    if (!isProducer(q)) continue;
    const models = () => pieceParts(q).map((m) => ({ ...m, x: m.x - ox, y: m.y - oy }));
    const at = { px: q.x + 0.5 - ox, py: q.y + 0.5 - oy, pz: q.z };
    const item = runningItem(q, grid), f = item ? machineProgress(q) : null;
    if (f != null) {
      const step = Math.min(BAR_STEPS, Math.floor(f * BAR_STEPS + 1e-6)), bar = { faces: false, scale: 1, px: 0, py: 0, pz: 0 };
      list.push({ ...bar, key: "bt|" + key, models: () => barBox(q, ox, oy, 1), color: C.DIM, opacity: 0.7 });
      if (step > 0) list.push({ ...bar, key: `bf${step}|` + key, models: () => barBox(q, ox, oy, step / BAR_STEPS), faces: true, color: C.CYAN, opacity: 1 });
    }
    const p = pulses.pulseOf(grid.id, q.id, now, reduced);
    // The scaled copy hides the block under it, so its lines run at full opacity from the product's colour back to
    // the block's own; under reduced motion the flash is lines over the block, fading.
    if (p && p.k > 0.004) { list.push({ key: "p|" + key, models, faces: !reduced, color: reduced ? itemColour(p.item) : "#" + flashColour.set(pieceModel(q).color).lerp(flashTo.set(itemColour(p.item)), p.k).getHexString(), opacity: reduced ? p.k : 1, scale: p.scale, ...at }); continue; }
    if (item) list.push({ key: "r|" + key, models, faces: false, color: itemColour(item), opacity: breathe(now, musicTempo(), EPOCH, reduced), scale: 1, ...at });
    // The batch line (plan 71): a band round the block at the height of the batch's share done, in the product's colour.
    if (item && q.batch) { const step = batchStep(batchShare(q.batch.left, machineOf(q.block)?.seconds)); list.push({ key: `b|${key}|${step}`, models: () => batchLine({ ...pieceModel(q), x: q.x - ox, y: q.y - oy }, step / BATCH_STEPS), faces: false, color: itemColour(item), opacity: 0.9, scale: 1, ...at }); }
  }
  station.fx(list);
  // The product's symbol (plan 71): from the pulse's half beat it lifts off the block that made it and fades. Drawn
  // only where a cell is large enough on screen to carry a symbol.
  for (const sy of pulses.symbolsAt(now, reduced)) {
    if (sy.owner !== grid.id) continue;
    const q = grid.pieces?.find((x) => x.id === sy.piece), symbol = itemOf(sy.item)?.symbol; if (!q || !symbol) continue;
    risen.push({ group: station.group, x: q.x + 0.5 - ox, y: q.y + 0.5 - oy, z: q.z + 1.15 + sy.rise, symbol, color: itemColour(sy.item), opacity: sy.opacity });
  }
}
// The products' symbols of this frame, put as marks once every grid stands where it is drawn (the build view moves
// its grid after blockStatus has run). Drawn only where a cell is large enough on screen to carry a symbol.
const risen = [];
function drawRisen() {
  for (const r of risen) {
    if (!r.group.visible) continue;
    // The group's own matrix, not its world one: labels are placed in the scene's own space (the scene's root turns y over).
    r.group.updateMatrix();
    const a = markPoint.set(r.x, r.y, r.z).applyMatrix4(r.group.matrix), b = markBase.set(r.x, r.y, r.z - 1).applyMatrix4(r.group.matrix);
    const pa = view.project(a.x, a.y, a.z), pb = view.project(b.x, b.y, b.z);
    if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < MARK_MIN_CELL_PX) continue;
    marks.put(a.x, a.y, a.z, r.symbol, r.color, r.opacity);
  }
  risen.length = 0;
}
// Marks (render/marks.js): symbols put at world points each frame, between marks.begin() and marks.end() in draw().
export const marks = createMarks(view);
const markPoint = new THREE.Vector3(), markBase = new THREE.Vector3(), MARK_MIN_CELL_PX = 9;
// Unpaid frames (plan 71, Decision 6): on the grid being edited, the frames the pool cannot pay for in the order they
// were laid, each with the material it lacks (client/place.js). Worked out once per state, as the pieces' key is.
const duesOfPieces = new WeakMap();
export function unpaidFrames(pieces) {
  if (!editing || !pieces) return null;
  let d = duesOfPieces.get(pieces);
  if (d === undefined) {
    const t = editTarget(), me = myShip();
    d = t && me && t.pieces === pieces && pieces.some((q) => !q.welded) ? frameDues(pieces, buildReach(me, t.structure)).unpaid : null;
    if (d && !d.size) d = null;
    duesOfPieces.set(pieces, d);
  }
  return d;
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
  const key = pieces.map((q) => q.id + (q.welded ? "w" : "f") + (q.dark || q.paused ? "d" : "") + q.dir + (q.orient ?? "") + q.color + damageKey(q)).join() + (lifted ? "|roof" : "") + (editing && pieces.some((q) => !q.welded) ? "|edit" : "") + (unpaidFrames(pieces) ? "|u" + duesKey(unpaidFrames(pieces)) : "") + (items ? "|" + contentsKey(dealContents(items, pieces)) : "");
  pieceKeys.set(pieces, { tag, items, key });
  return key;
}
// A piece's models: its block's simple model (render/blockmodels.js) in its cell.
function pieceParts(q, z = q.z, frame = !q.welded) { return blockParts(q.block, pieceModel(q, z, frame)); }
function pieceModel(q, z = q.z, frame = !q.welded) {
  const color = frame ? C.FLAG : q.dark || q.paused ? C.DIM : damagedColor(q.block === "extractor" ? C.CYAN : q.color, q);
  return { kind: q.kind === "cube" ? "box" : q.kind === "flat" ? "pad" : q.kind, ...orientModel(q.kind, orientOf(q)), profile: q.profile, x: q.x, y: q.y, z, w: 1, d: 1, h: 1, color, frame };
}
function pieceModels(pieces, lifted, items = null) {
  const dealt = items ? dealContents(items, pieces) : null, unpaid = unpaidFrames(pieces);
  return pieces.filter((q) => q.welded || editing).flatMap((q) => {
    const top = lifted && q.z === LAYERS - 1, laid = pieceParts(q, top ? q.z + ROOF_LIFT : q.z, !q.welded || top);
    // A frame the pool cannot pay for is dim (plan 71); its missing material's symbol is a mark (drawEditView).
    const parts = !q.welded && unpaid?.has(q.id) ? unpaidParts(laid) : laid;
    // What a welded bin holds (plan 62): a tray of item cubes inside it.
    if (dealt?.has(q.id) && !top) parts.push(...contentParts(q.block, pieceModel(q, q.z, false), dealt.get(q.id), itemColour));
    return parts;
  });
}
// ---- drawing ----

export let last = performance.now(), track = null;
export const setTrack = (v) => { track = v; };
// __dbg("perf") (plan 64): the intervals between the last PERF_FRAMES frames, and the renderer's counts for one
// whole frame (the renderer draws three passes a frame, so its counters are reset here, not per pass).
const PERF_FRAMES = 120, perf = { ms: new Float32Array(PERF_FRAMES), n: 0, last: 0 };
view.renderer.info.autoReset = false;
export function perfReport() {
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
export let zoomPlanet = null, closeEdge = null;
export function zoomEdges() {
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
export function zoomBands() {
  const b = bandsAt(zoomOf(view.rig.shown.halfH), zoomEdges());
  if (REDUCED_MOTION.matches) for (const k in b) b[k] = b[k] >= 0.5 ? 1 : 0;
  return b;
}
const cut = (a) => (REDUCED_MOTION.matches ? (a >= 0.5 ? 1 : 0) : a);
// Shows a handle at an opacity: hidden at none.
function showAt(h, on, a = 1) { const root = h.group || h.line || h.mesh; root.visible = !!on && view.fade(h, a); return root.visible; }
export function draw(now) {
  requestAnimationFrame(draw);
  if (perf.last) perf.ms[perf.n++ % PERF_FRAMES] = now - perf.last;
  perf.last = now; view.renderer.info.reset();
  pollGamepad();
  trackDirect(now);
  if (!state || !ground) return;
  marks.begin();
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
    const fl = flights.get(myShipId); setLastShipDrawn(fl && fl.last ? { x: fl.last.x, y: fl.last.y } : { x: w.x, y: w.y });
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
  // A lift-off of your ship (plan 72, client/launch.js): its height drives the face's blend, the ship's climb and the view.
  const lift = galaxyOn || !me || me.surface ? null : liftNow(now);
  const sid = shownSurface(), face = stepFaceBlend(galaxyOn ? null : sid || (me && me.surface) || (lift && lift.planet) || null, now, lift);
  const gid = systemOff ? null : sid ?? (face.b > 0 ? face.id : null), groundA = gid ? (face.id === gid ? cut(groundOpacity(face.b)) : 1) * sysA : 0;
  const onSurface = gid && (groundA > 0 || sid) ? surfaceObjects(planet(gid)) : null;
  // The surface last shown is kept, hidden, so the way back builds and uploads nothing (plan 65).
  if (surface) { surface.shown = !!onSurface; if (!onSurface) surface.hide(); }
  if (!onSurface) faceView.hide();
  drawn.ground = groundA;
  const focusedStructure = focus.kind === "structure" ? structure(focus.id) : null;
  // At the ship tier in a planet's space, and in build mode on a base there, the body gives way to its
  // outline ring: the two cross over the close edge's fade, with the ship's grid (Settled 3).
  const hiddenBody = closeEdge && closeEdge.planet && bands.close > 0 ? closeEdge.planet : null, bodyOut = hiddenBody ? bands.close : 0;
  // One label per kind on the map (plan 20): the selected structure and your own ship.
  const labelledStructure = selectedStructure(me, sid ? onSurface : null)?.id ?? null;
  const anchors = new Map();
  let carryTo = null;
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
    o.body.markFace(landMark && landMark.body === p.id && facesOf(shapeOf(p))[landMark.face] ? facesOf(shapeOf(p))[landMark.face].n : null);
    const fb = face.id === p.id ? face.b : 0;
    drawn.pose.set(p.id, poseIntoFace(o, p, cx, cy, R, spinAt(p, sim), fb));
    // Through a lift-off the ground rides the face: the carrier takes the move from the face's pose as the ground to the pose drawn.
    if (lift && lift.planet === p.id) carryTo = fb > 0 && fb < 1 ? faceMove(p, drawn.pose.get(p.id)) : null;
    if (asSurface) drawSurface(onSurface, p, groundA, !lift);
    if (asSurface) drawFaceView(p, groundA);
    showAt(o.marker, p.id === targetId && sid !== p.id, sysA); if (p.id === targetId) o.marker.place(cx, cy, 0, R + minPx(6, cx, cy));
    o.label.show(p.id === labelled && sysA >= 0.5); if (p.id === labelled && sysA >= 0.5) o.label.place(cx, cy, sid === p.id ? 0 : R * 1.6, p.name.toUpperCase());
  }
  view.carryPose(carryTo);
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
    if (o.carried !== (s.plane === "surface")) { o.carried = s.plane === "surface"; view.carry(o.station, o.carried); }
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
  if (target) drawEditView(target, dt); else { drawAllowBox(null); layerOutline.show(false); gridSub.show(false); gridOutline.show(false); hoverLoop.show(false); hoverBox.show(false); pickedBox.show(false); for (const l of shotLines) l.show(false); figureBody.group.visible = figureLoad.group.visible = false; }
  // Your ship is one object at every zoom (plan 65): its mark far off, its pieces on its grid at the
  // ship tier, and between the two the one pose blended by how far under the close edge the frame is.
  // On a surface the mark is already the vehicle on its grid.
  const gridK = !me || galaxyOn ? 0 : me.surface ? (focus.kind === "ship" ? 1 : 0) : closeEdge && closeEdge.ship ? bands.close : 0;
  drawn.grid = gridK;
  const liveShips = new Set();
  for (const ship of state.ships) {
    liveShips.add(ship.id);
    const o = shipObjects(ship), w = shipWorld(ship, galaxyOn), mine = ship.id === myShipId; let cx = w.x, cy = w.y;
    // A ship on a surface is drawn at every tier (plan 72, bug 11; it used to be drawn only with the ground it stands
    // on, so from orbit and the system a landed ship was nowhere): on the ground while its face is the ground shown,
    // else as a mark on its face of the body, the one pose blended between the two by the ground's opacity (gk).
    const body = ship.surface && !galaxyOn && inShownSector(ship) ? planet(ship.surface) : null;
    const onGround = !!body && !!onSurface && onSurface.id === body.id && onShownFace(body, ship);
    const gk = onGround ? cut(sysA > 0 ? Math.min(1, groundA / sysA) : 0) : 0;
    // Your ship through its lift-off (plan 72): in space for the sim, drawn climbing from where it stood.
    const lifting = mine && lift && !ship.surface && !galaxyOn && planet(lift.planet) ? lift : null;
    // At the galaxy level every ship shows as a mark at its sector; below it, only the ships in the shown sector.
    // A ship on another face of the body whose face is the ground is under that ground: its mark goes as the body turns into the face.
    const underK = body && !onGround && face.id === body.id ? face.b : 0;
    const visible = galaxyOn ? true : inShownSector(ship) && (ship.surface ? !!body && underK < 1 : true);
    // In space a ship is an orbiter, drawn over the bodies, and so is the mark of one on a surface; on the ground it sits among the structures.
    const orbiter = !ship.surface || gk < 1;
    if (o.orbiter !== orbiter) { o.orbiter = orbiter; for (const h of [o.station, o.trail, o.marker]) view.overlay(h, orbiter); }
    // On the ground a ship rides the face with it through a lift-off (view.carry).
    if (!!o.carried !== (gk >= 1)) { o.carried = gk >= 1; view.carry(o.station, o.carried); }
    // The heading and thrust lines are not drawn (owner's call, 2026-11-08).
    // A ship fades with the system or, as a mark in the galaxy, with the galaxy; the trail is off through a lift-off.
    const shipA = markA * (1 - underK);
    const seen = showAt(o.station, visible, shipA); showAt(o.trail, visible && !lifting, shipA * (1 - (ship.id === myShipId ? gridK : 0)));
    o.heading.show(false); o.thrust.show(false);
    // Your ship's label, and every other ship's at every level (issue 192: crew on the map); yours not at its own tier.
    o.label.show(seen && shipA >= 0.5 && (ship.id === myShipId ? !galaxyOn && gridK < 0.5 : true)); if (!visible) { o.marker.show(false); continue; }
    const sGround = ship.surface && !galaxyOn ? w.k * VS.SURFACE_SHIP_STEP : 0;
    let s = sGround || shipScale(wppAt(cx, cy), galaxyOn, bands.orbits);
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
    if (onGround) { const want = ship.mode === "fly" && !ship.pad ? (groundTop(planet(ship.surface), cell(pose.x), cell(pose.y)) + ROCK_LEVEL) * w.k : 0; const face = ship.face ?? null; if (o.hoverFace !== undefined && o.hoverFace !== face) o.hoverEase = now + CROSS_EASE_MS; o.hoverFace = face;
      // A face crossing eases the hover height slowly, so the ship is carried over the edge, not dropped a step (#179).
      o.hover = o.hover === undefined ? want : o.hover + (want - o.hover) * (1 - Math.exp(-dt / (now < (o.hoverEase ?? 0) ? CROSS_HOVER_TAU : HOVER_TAU))); }
    const fly = galaxyOn ? { x: cx, y: cy, z: 0 } : flightPose(ship, cx, cy, drawnBases, now, !!ship.surface);
    cx = fly.x; cy = fly.y; let z = fly.z + (ship.surface && !galaxyOn ? o.hover ?? 0 : 0);
    if (body && gk < 1) {
      // The mark: on the ship's own face of the solid as it is posed this frame, at a mark's size.
      const pose = drawn.pose.get(body.id), F = pose ? posePoint(pose, facesOf(shapeOf(body))[ship.face ?? homeFace(body)].c) : [cx, cy, z];
      const sm = shipScale(wppAt(F[0], F[1], F[2]), false, bands.orbits);
      cx = F[0] + (cx - F[0]) * gk; cy = F[1] + (cy - F[1]) * gk; z = F[2] + (z - F[2]) * gk; s = sm * (s / sm) ** gk;
    }
    if (lifting) {
      // From where it stood, straight up at first, then out to its place in orbit by the share of the frame's growth, so it stays in frame.
      const f = surfaceFrame(planet(lifting.planet)), gx = f.ox + cell(lifting.x) * f.k, gy = f.oy + cell(lifting.y) * f.k, sg = f.k * VS.SURFACE_SHIP_STEP;
      const k = liftShare(lifting.h, lifting.h0, lifting.h1);
      cx = gx + (cx - gx) * k; cy = gy + (cy - gy) * k; z = z * k + (1 - k) * lifting.rise * RISE_BLOCKS * sg; s = sg * (s / sg) ** lifting.h;
    }
    o.station.group.position.set(cx, cy, z); o.station.group.scale.setScalar(s); o.station.group.rotation.z = facing;
    // A ship in flight casts its footprint on the ground under it (plan 71): a dark quad on the rock's top or
    // the plain, turned as the ship is, so the gap between the two reads as height.
    { const lifted = !!ship.surface && !galaxyOn && ship.mode === "fly" && !ship.pad && gk >= 1 && seen && shipA >= 0.5 && mineK < 0.5 && !!ship.pieces?.length;
      if (lifted) {
        const sh = (o.shadow ??= makeShadow()).mesh, b = footprintOf(ship.pieces);
        sh.position.set(cx, cy, Math.max(0, (o.hover ?? 0) - ROCK_LEVEL * w.k) + SHADOW_LIFT * w.k); sh.rotation.z = facing; sh.scale.set(Math.max(1, b.w) * s, Math.max(1, b.d) * s, 1);
        sh.visible = true;
      } else if (o.shadow) o.shadow.mesh.visible = false; }
    if (mineK > 0) {
      // The grid's pose: the pieces' footprint centre where the ship's frame puts it, the frame's turn and step.
      const f = shipFrame(ship), off = o.markOffset ?? { ox: SN / 2, oy: SN / 2 }, [gx, gy] = cellToWorld(f, off.ox, off.oy), k = mineK, g = o.station.group;
      const turn = Math.atan2(Math.sin(f.rot - facing), Math.cos(f.rot - facing));
      g.position.set(cx + (gx - cx) * k, cy + (gy - cy) * k, z * (1 - k)); g.scale.setScalar(s * (f.step / s) ** k); g.rotation.z = facing + turn * k;
    }
    if (ship.pieces?.length && !galaxyOn) blockStatus(o.station, ship, { ...o.markOffset, lifted: roofOff && focus.kind === "ship" && ship.id === myShipId, firing: thrustingOf(ship) || (thrust > 0 && !ship.pad && !ship.landed && !ship.warp) });
    const len = s * 6, hx = Math.cos(facing) * len * 0.9, hy = Math.sin(facing) * len * 0.9;
    o.marker.show(false);
    if (!galaxyOn && mineK < 0.5) anchors.set(`ship:${ship.id}`, { x: cx, y: cy, z, r: len * 0.8 });
    if (ship.id === myShipId) setLastShipDraw({ x: cx, y: cy, z });
    if (mineK < 0.5 && (!galaxyOn || ship.id !== myShipId)) o.label.place(cx, cy, z + s * 3.5, ship.name.toUpperCase() + (ship.online ? "" : " (AWAY)"));
    drawShipFigure(ship, seen && shipA >= 0.5 && gk >= 0.5 && !galaxyOn && !!ship.figure && !!ship.surface, dt);
  }
  // Wrecks (plan 40, client/wreck.js): on their surface, as dim dashed pieces at a ship's scale.
  wreckLayer.draw(state.wrecks || [], (w) => { if (galaxyOn || groundA < 0.5 || !onSurface || onSurface.id !== w.surface || !onShownFace(planet(w.surface), w)) return null; const f = surfaceFrame(planet(w.surface)); return { x: f.ox + cell(w.x) * f.k, y: f.oy + cell(w.y) * f.k, s: f.k / 3 }; }, (pieces) => pieces.flatMap((q) => pieceParts(q, q.z, true)));
  for (const [id, o] of sceneObjects.ships) if (!liveShips.has(id)) { for (const h of Object.values(o)) h?.remove?.(); sceneObjects.ships.delete(id); const f = shipFigures.get(id); if (f) { f.body.remove(); f.load.remove(); shipFigures.delete(id); } }
  const lightAt = { ...levelPose().centre };
  const ring = selectionAnchor(anchors, minPx, galaxyOn, sid ? onSurface : null, selection);
  // The name of what the mouse rests on (plan 71, client/pointer.js): a field, a sample, a base or a ship, written
  // above the thing. Your own ship and a field you stand in already read their names.
  { const h = hover.at, me = myShip(), named = h && HOVER_NAMED.includes(h.sel.kind) && !(h.sel.kind === "ship" && h.sel.id === myShipId) && !(h.sel.kind === "field" && me && sid && me.surface === sid && onSurface && onShownFace(onSurface, me) && fieldAt(layoutOf(onSurface), me.x, me.y) === h.sel.field);
    // A thing whose own label is up (the base in reach) is named already.
    const own = h && (h.sel.kind === "structure" ? sceneObjects.structures.get(h.sel.id)?.label?.on : h.sel.kind === "ship" ? sceneObjects.ships.get(h.sel.id)?.label?.on : false);
    const a = named && !own ? selectionAnchor(anchors, minPx, galaxyOn, sid ? onSurface : null, h.sel) : null;
    if (a) hoverLabel.place(a.x, a.y, a.z, h.name, h.sel.kind === "field" || h.sel.kind === "sample" ? -14 : -Math.min(40, a.r / view.worldPerPixelAt(a.x, a.y, a.z)));
    hoverLabel.show(!!a && hoverLabel.on); }
  selRing.show(!!ring && !ring.half); if (ring && !ring.half) selRing.place(ring.x, ring.y, ring.z, Math.max(ring.r, minPx(12, ring.x, ring.y)));
  selSquare.show(!!ring?.half); if (ring?.half) selSquare.place(ring.x, ring.y, ring.z, ring.half);
  drawOrders(me, onSurface, anchors, galaxyOn, minPx);
  drawCrumbs(me, onSurface, anchors, galaxyOn, minPx, now);
  pings.draw(anchors, minPx, now);
  if (track && me) { const w = shipWorld(me), m = modelPose(me, sim); track.push([now, w.x * CELL_UNITS, w.y * CELL_UNITS, sim, state.t, m.x, m.y]); }
  sendPose(now);
  drawRisen(); marks.end();
  const drawMs = view.render(now, lightAt);
  drawMarkers(now);
  drawTelemetry(me);
  inventory.update();
  bench.frame(now, drawMs);
}
// A ship in space flies at level 4 over a base (plan 12): a cell above its three layers, so it
// passes over the base, never into it, as it passes in front of a planet. Near a base it rises to
// that height and away from one it settles to the plane. Setting down on a pad it first moves to
// hover over the pad, then descends onto it; lifting off it rises first.
// (STRUCTURE_LAYERS, not main.js's LAYERS: this module is evaluated before main.js has set it, and LAYERS + 1 was
// NaN, which made the height of every ship in a sector with a base in space NaN and so drew none of them, plan 72 bug 11.)
export const HOVER_LEVEL = STRUCTURE_LAYERS + 1, PAD_MOVE_MS = 700, PAD_DROP_MS = 600, LIFT_MS = 500;
export const flights = new Map();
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
function selectionAnchor(anchors, minPx, galaxyOn, onSurface, selection) {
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
// labels: off through a lift-off, when the ground rides the turning face and a label would stay where the ground was.
function drawSurface(o, p, a = 1, labels = true) {
  const f = surfaceFrame(p), left = (state.surfaces[surfaceKeyOf(p)] || {}).fields, written = labels && a >= 0.5;
  o.opacity = a;
  o.grid.line.position.set(f.ox, f.oy, 0); o.grid.line.scale.setScalar(f.k); o.grid.line.userData.center.set(f.cx, -f.cy, 0); o.grid.line.userData.radius = o.layout.side * 4 * f.k;
  o.rocks.group.position.set(f.ox, f.oy, 0); o.rocks.group.scale.setScalar(f.k); showAt(o.rocks, true, a);
  o.edge.line.position.set(f.ox, f.oy, 0); o.edge.line.scale.set(f.k, f.k, 1); showAt(o.edge, true, a);
  const me = myShip(), standing = me && me.surface === p.id && onShownFace(p, me) ? fieldAt(o.layout, me.x, me.y) : -1;
  o.fog.draw(f, a, standing >= 0 && (left ? left[standing] : 1) > 0 ? standing : -1);
  // The ores the crew scanned this face for with a Material sensor show through the fog (plan 47 as amended 2026-11-15).
  const scanned = me ? scannedOres(state, me, p, shownFace(p)) : [];
  o.layout.fields.forEach((fd, i) => {
    const x = f.ox + (fd.x + 0.5) * f.k, y = f.oy + (fd.y + 0.5) * f.k, ore = left ? left[i] : fd.amount;
    const visible = written && ore > 0 && (scanned.includes(fd.ore) || o.fog.seen(fd.x, fd.y)), symbol = itemOf(fd.ore)?.symbol || fd.ore[0];
    const colour = oreColour(fd.ore);
    // The symbol is centred on the field; the field you stand in also reads its ore and amount, below the centre.
    if (i === standing) o.fields[i].label.place(x, y, 0, `${itemName(fd.ore, { met: true })} ${ore}`, 0, symbol, true); else o.fields[i].label.place(x, y, 0, "", 0, symbol, true);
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
export let orderObjs = null, orderPathKey = "", orderPathCells = null;
function buildOrderMarks() {
  orderObjs = { cur: view.stroke({ color: C.CYAN, max: 1024 }), queued: view.stroke({ color: C.CYAN, max: ORDER_MARKS + 1, dash: true }), marks: [] };
  view.overlay(orderObjs.cur, true); view.overlay(orderObjs.queued, true);
  for (let i = 0; i < ORDER_MARKS; i++) { const sq = view.stroke({ shape: "square", color: C.CYAN }); view.overlay(sq, true); orderObjs.marks.push({ sq, label: view.label(C.CYAN, 2) }); }
}
// Breadcrumbs: a dashed line over the ground from your ship to the place the guide's next act is done, by the way
// the autopilot would drive it, ending in a named square. An order's own trail takes its place while one runs.
let crumbs = null, crumbKey = "", crumbCells = null, crumbAt = 0;
function buildCrumbs() {
  crumbs = { path: view.stroke({ color: C.FLAG, max: 1024, dash: true }), sq: view.stroke({ shape: "square", color: C.FLAG }), label: view.label(C.FLAG, 2) };
  view.overlay(crumbs.path, true); view.overlay(crumbs.sq, true);
}
export let crumbsShown = null; // the target and the points drawn, for the crumbs debug hook
function drawCrumbs(me, onSurface, anchors, galaxyOn, minPx, now) {
  if (!crumbs) return;
  crumbs.path.show(false); crumbs.sq.show(false); crumbs.label.show(false); crumbsShown = null;
  if (!me || !me.surface || galaxyOn || editing || me.order || me.queue?.length || me.warp) return;
  const p = planet(me.surface), t = guideTarget();
  if (!t || !p || !onSurface || onSurface.id !== p.id || t.id !== p.id || !onShownFace(p, me) || !(onSurface.opacity >= 0.5)) return;
  const f = surfaceFrame(p), z = 0.03 * f.k, w = (c) => [f.ox + c[0] * f.k, f.oy + c[1] * f.k, z];
  const from = [cell(me.x), cell(me.y)], to = [t.x + 0.5, t.y + 0.5], far = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (far < 1.5) return;
  // The way is looked for again when the ship changes cell, at most four times a second.
  const key = `${p.id}|${t.face}|${from.map(Math.floor)}|${to.map(Math.floor)}`;
  if (key !== crumbKey && (now - crumbAt > 250 || !crumbCells)) { crumbKey = key; crumbAt = now; crumbCells = legPath(state, me, { from, to }); }
  const at = anchors.get(`ship:${me.id}`), end = w(to), pts = crumbCells.map(w);
  pts[0] = at ? [at.x, at.y, z] : w(from); pts[pts.length - 1] = end;
  crumbs.path.set(pts); crumbs.path.show(true);
  crumbs.sq.place(end[0], end[1], z, Math.max(0.5 * f.k, minPx(6, end[0], end[1]))); crumbs.sq.show(true);
  crumbs.label.place(end[0], end[1], z, t.name, -14); crumbs.label.show(true);
  crumbsShown = { name: t.name, sel: t.sel, points: pts.length, cells: Math.round(far) };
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
export const faceEase = { id: null, b: 0, t: 0, easing: false };
// Through a lift-off (plan 72, bug 12) the blend is a function of the ship's height (faceground.js's liftBlend), the
// number the view pulls out by: the face sinks into the solid as the ship climbs. Before, the launch was a change
// of body like any other and the face fell away over FACE_EASE_S whatever the camera showed, so the ground and the
// body under it came apart.
function stepFaceBlend(faceId, now, lift = null) {
  const dt = Math.min(0.1, Math.max(0, (now - (faceEase.t || now)) / 1000)); faceEase.t = now;
  if (lift && planet(lift.planet) && faceId === lift.planet) {
    faceEase.id = lift.planet; faceEase.easing = false;
    faceEase.b = liftBlend(lift.h, lift.h0, lift.h1, levelHalfH("planet", lift.planet, 1), levelHalfH("planet", lift.planet, VS.midZoom("planet")));
    return faceEase;
  }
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
// The face view (plan 71, render/faceview.js): at the surface tier's wide end, outside build mode, the neighbouring
// faces' numerals and the next stage's face outlined in chartreuse.
export const faceView = createFaceView(view, { name: C.LAV, next: C.FLAG });
function drawFaceView(p, groundA) {
  const wide = tierEndHalfH("surface", p.id, 0), close = tierEndHalfH("surface", p.id, 2);
  const z = focus.kind === "surface" && focus.id === p.id && !editing && close < wide ? Math.log(view.rig.shown.halfH / wide) / Math.log(close / wide) : 1;
  const a = cut(faceViewAlpha(z) * groundA), me = myShip();
  if (!(a > 0) || !me || me.surface !== p.id || !onShownFace(p, me)) { faceView.hide(); return; }
  const f = surfaceFrame(p), faces = facesOf(shapeOf(p)), face = f.layout.face;
  faceView.draw({ faces, face, pose: facePoseOf(faces[face], f.cx, f.cy, f.R, f.k * FACE_DEPTH_CELLS), a,
    next: nextStageFace({ done: state.goals?.tracks[me.id], home: !!p.home, ship: me, face, layout: f.layout, faces }) });
}
// Poses a body's solid into its face by b (faceground.js); orbits, moons and the other bodies keep their scale.
// Returns the pose the solid is drawn in, standing or turned, so a thing on one of its faces can be put there.
function poseIntoFace(o, p, cx, cy, R, spin, b) {
  o.body.showRing(cut(1 - Math.min(1, b * 4)));
  const stand = { x: cx, y: cy, z: 0, r: R, a: spin };
  if (b === 0) return blendPose(stand, null, 0);
  const f = surfaceFrame(p), pose = blendPose(stand, facePoseOf(facesOf(shapeOf(p))[f.layout.face], f.cx, f.cy, f.R, f.k * FACE_DEPTH_CELLS), b);
  o.body.pose(pose);
  return pose;
}
// The move that takes the ground of a body's shown face to where the solid, in `pose`, has that face (plan 72):
// pose after the inverse of the face's own pose as the ground. The identity when the solid is whole in its face.
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function faceMove(p, pose) {
  const f = surfaceFrame(p), flat = facePoseOf(facesOf(shapeOf(p))[f.layout.face], f.cx, f.cy, f.R, f.k * FACE_DEPTH_CELLS);
  _m1.compose(_p.set(flat.x, flat.y, flat.z), flat.q, _s.setScalar(flat.r)).invert();
  return _m2.compose(_p.set(pose.x, pose.y, pose.z), pose.q, _s.setScalar(pose.r)).multiply(_m1);
}
// The edit view, structure view and the ship level alike (plan 21): in build mode (plan 59) the grid
// outline, the picked layer's outline and the subcell lattice under the pointer; at every zoom the figure's trip.
let editOverlay = null;
function drawEditView(t, dt) {
  const f = t.frame, n = f.n;
  // In space the edit furniture and the figure join the orbiter pass, so a base's block does not hide them.
  const inSpace = t.inSpace;
  if (editOverlay !== inSpace) { editOverlay = inSpace; for (const h of [gridOutline, layerOutline, gridSub, figureBody, figureLoad, ghost, ...allowStrokes()]) view.overlay(h, inSpace); }
  // On a surface base the grid shown is the cells its area touches (plan 60): their outline, and the
  // layer's square round them; the cells beyond take no pieces until the Computer is upgraded.
  const area = t.kind === "structure" && t.structure && t.structure.plane === "surface" ? t.structure : null, span = area ? Math.min(n / 2, Math.ceil(baseRadius(area))) : n / 2;
  // Everything here is placed through the frame (client/frame.js): a ship's grid on a surface turns with its heading.
  const [mx, my] = cellToWorld(f, n / 2, n / 2);
  // On a ship's grid the outline is the box its Cockpit allows (plan 72, bug 2), not the 13 cells the grid has room
  // for: the square of the whole grid and of the picked layer give way to it, and a hull with no Cockpit keeps them.
  const box = editing && t.kind === "ship" ? allowedBox(t.pieces, n) : null;
  drawAllowBox(box, f);
  gridOutline.show(editing && !area && !box); gridOutline.place(mx, my, 0, (n / 2) * f.step, f.rot);
  layerOutline.show(editing && pick.layer > 0 && !box); layerOutline.place(mx, my, pick.layer * f.step, span * f.step, f.rot);
  const hover = hoverInfo && (hoverInfo.live || performance.now() < flashUntil) ? hoverInfo : null;
  // What the sim would refuse here (client/placeok.js), asked before anything is drawn: a refused cell draws no
  // lattice and no chartreuse square, and its ghost is in the alert colour.
  const ghostCell = editing && hover && !hover.del && hover.cell ? hover.cell : null, refused = ghostCell ? placeRefusal(ghostCell) : null;
  const sub = editing && !!hover && !hover.hit && !!hover.cell && !refused;
  gridSub.show(sub); if (sub) gridSub.place(...cellToWorld(f, ...hover.cell), f.step, f.rot);
  drawHover(refused && hover && !hover.hit ? null : hover, f);
  // The piece the Select tool holds: a chartreuse outline round its cell, kept while the tool is on.
  { const q = editing ? pickedPiece() : null; pickedBox.show(!!q); if (q) pickedBox.place(...cellToWorld(f, q.x, q.y, q.z), f.step, f.rot); }
  drawGhost(ghostCell, f, refused);
  // Each unpaid frame carries the symbol of the material it lacks (plan 71, Decision 6), in the frame's dim colour's brighter kin.
  { const unpaid = unpaidFrames(t.pieces); if (unpaid) for (const q of t.pieces) { const lacks = !q.welded && unpaid.get(q.id); if (lacks) marks.put(...cellToWorld(f, q.x + 0.5, q.y + 0.5, q.z + 0.5), itemOf(lacks)?.symbol ?? "?", C.FLAG, 0.85); } }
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
// A cell of the edit target's grid outside its area (plan 60): a tap there is refused.
export function outsideArea(s, cell) { return !!s && s.plane === "surface" && !!cell && !inBaseArea(s, cell[0], cell[1]); }
// The alert token of the capacity bars (system-ascii's Landroid theme: `alert`, the palette's peach): the palette has no red.
export const ALERT = C.PEACH;
// The ghost in a cell the sim would refuse (`refused`, its reason: the Cockpit's size, the base's area, the wrong
// grid) is drawn in the alert colour, and a tap there toasts the reason and sends nothing (client/place.js).
export let ghostRefused = null;
function drawGhost(cell, f, refused = null) {
  const out = !!refused; ghostRefused = cell ? refused : null;
  const quarter = editQuarter(), orient = placedOrient(pick.kind, pick.block, pickOrient(pick), quarter), key = cell ? `${cell.join(",")}|${pick.kind}|${pick.block}|${pick.profile}|${orient}|${quarter}|${pick.color}|${out}` : "";
  if (key !== ghostKey) {
    setGhostKey(key);
    const z = cell && FLAT(pick.kind) ? 0 : cell && cell[2];
    const parts = cell ? pieceParts({ kind: pick.kind, block: pick.block, dir: orientModel(pick.kind, orient).dir, orient, profile: pick.profile, x: cell[0], y: cell[1], z, color: pick.color, welded: false }) : [];
    // A frame is drawn in chartreuse whatever its colour (pieceModel): the refused ghost's lines are recoloured here.
    ghost.set(out ? parts.map((m) => ({ ...m, color: ALERT })) : parts);
  }
  ghost.group.visible = !!cell;
  if (cell) { ghost.group.position.set(f.ox, f.oy, 0); ghost.group.scale.setScalar(f.step); ghost.group.rotation.z = f.rot; }
}
function allowStrokes() { return allowBox ? [...allowBox.loops, ...allowBox.posts, allowBox.layer] : []; }
// The box of allowedBox on the grid's frame: the floor's loop, the roof's, the four posts between them and, with a
// layer above the foundation picked, that layer's loop. Null hides it. The points follow the frame each frame: a
// ship's grid turns with its heading and, in space, moves with the ship.
function drawAllowBox(box, f = null) {
  if (!allowBox) return;
  if (!box) { if (allowBox.shown) { for (const h of allowStrokes()) h.show(false); allowBox.shown = null; } return; }
  const x0 = box.x[0], x1 = box.x[1] + 1, y0 = box.y[0], y1 = box.y[1] + 1, z0 = box.z[0], z1 = box.z[1] + 1;
  const ring = (z) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => cellToWorld(f, x, y, z));
  allowBox.loops[0].set(ring(z0)); allowBox.loops[1].set(ring(z1));
  ring(z0).slice(0, 4).forEach((p, i) => allowBox.posts[i].set([p, ring(z1)[i]]));
  const layer = pick.layer > z0 && pick.layer < z1;
  if (layer) allowBox.layer.set(ring(pick.layer));
  for (const h of [...allowBox.loops, ...allowBox.posts]) h.show(true);
  allowBox.layer.show(layer);
  allowBox.shown = { x: box.x, y: box.y, z: box.z, limit: box.limit, corners: ring(z0).slice(0, 4) };
}
// Shots in flight: a chartreuse segment SHOT_LENGTH cells long running from the figure to the block.
function drawShots(f) {
  const now = performance.now();
  setShots(shots.filter((sh) => now < sh.arrive));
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
export const drawn = { star: 0, planets: new Map(), at: new Map(), pose: new Map() };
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
export function bodyRadius(radius, wpp, capWorld = Infinity) { return Math.min(Math.max(cell(radius), BODY_FLOOR_PX * wpp), Math.max(capWorld, BODY_MIN_PX * wpp)); }
// The ship mark in space by level: a pixel floor as a mark.
// A ship on a surface seen from the system or planet level (issue 192): its mark at the map's size,
// on the body's drawn rim at a bearing of its own (so two on one body sit apart), labelled.
function drawOnBody(ship, o, body, markA, wppAt, bands) {
  if (o.orbiter !== true) { o.orbiter = true; for (const h of [o.station, o.trail, o.marker]) view.overlay(h, true); }
  const a = (hashSeed(ship.id) % 360) * (Math.PI / 180), r = body.r / 1.4, x = body.x + Math.cos(a) * r, y = body.y + Math.sin(a) * r;
  const seen = showAt(o.station, true, markA); showAt(o.trail, false); o.heading.show(false); o.thrust.show(false); o.marker.show(false);
  const s = shipScale(wppAt(x, y), false, bands.orbits);
  o.station.group.position.set(x, y, 0); o.station.group.scale.setScalar(s); o.station.group.rotation.z = a;
  o.label.show(seen && markA >= 0.5);
  if (o.label.on) o.label.place(x, y, s * 3.5, ship.name.toUpperCase() + (ship.online ? "" : " (AWAY)"));
}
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

