// The map client: draws the server's state with the Three.js renderer in render/, sends orders
// and stick input. Static things (orbits, the hub, the ship model, the bench station) are built
// once; a frame moves objects, steps the camera and renders. The view is one scene under one
// orthographic camera framed at a focus (system, planet, face, station: the zoom path of plan
// 20); the cockpit is the perspective camera that follows the ship, north up, the one rotation.
import { labelShortcuts } from "./keys.js";
import { createView, C, compassAzimuth, COMPASS_ELEVATION, TILT_ELEVATION, BELOW_ELEVATION, PILOT_ELEVATION, TURN_MS } from "./render/index.js";
import { connect } from "./net.js";
import { polyData, topFace, faceOnGround } from "./render/polyhedra.js";
import { planetAt, spinAt, orePos, flightEta, hashSeed, HUB_RADIUS, CARGO_CAP } from "./sim/index.js";

const UNITS_PER_CELL = 4000;
const PILOT_HALF_HEIGHT = 4;
const TRAIL_LENGTH = 48;
const SHIP_SCALE = 0.1;
const FACE_CELLS = 12;
const STATION_HALF_HEIGHT = 0.8;
const TAP_SLOP_PX = 8;
const BOOST_FULL_PX = 80;
const WHEEL_NOTCH = 100;
const PINCH_STEP = 1.5;
const STEP_COOLDOWN_MS = 300;
const STICK_SEND_MS = 50;

const canvas = document.getElementById("map");
const view = createView(canvas, document.getElementById("labels"));
const ui = {
  catalog: document.getElementById("catalog"), ship: document.getElementById("ship"), awaylog: document.getElementById("awaylog"), toast: document.getElementById("toast"),
  build: document.getElementById("btnBuild"), scoop: document.getElementById("btnScoop"), haul: document.getElementById("btnHaul"), haulMenu: document.getElementById("btnHaulMenu"), ret: document.getElementById("btnReturn"),
  pilot: document.getElementById("btnPilot"), cockpit: document.getElementById("btnCockpit"), damping: document.getElementById("btnDamping"), builder: document.getElementById("btnBuilder"), stick: document.getElementById("stick"), log: document.getElementById("btnLog"),
  left: document.getElementById("btnLeft"), right: document.getElementById("btnRight"), tilt: document.getElementById("btnTilt"), below: document.getElementById("btnBelow"), zoomOut: document.getElementById("btnZoomOut"), zoomSel: document.getElementById("btnZoomSel"),
  more: document.getElementById("btnMore"), menu: document.getElementById("menu"),
  gate: document.getElementById("gate"), gateForm: document.getElementById("gateForm"), nameInput: document.getElementById("nameInput"),
};

const worldId = (location.pathname.match(/^\/w\/([A-Za-z0-9_-]+)/) || [])[1] || "home";
let name = localStorage.getItem("exo.name") || "";
let state = null, receivedAt = 0, myShipId = null, selected = false, cockpit = false;
let pilotOn = false, keys = { left: false, right: false, thrust: false }, boost = null;
let awayLines = [], toastTimer = 0, logTimer = 0, logOpen = false, prevLog = [];
let compass = 0, tilted = false, below = false;
// The focus of the zoom path: {kind: system | planet | face | station, id}; a station remembers where it was entered from.
let focus = { kind: "system", id: null, from: null };
let pan = { x: 0, y: 0 }, pilotPan = { x: 0, y: 0 }, pilotZoom = 1;
const trails = new Map();

// ---- net ----

const net = connect(worldId, {
  onOpen() { if (name) net.send({ type: "hello", name }); if (pilotOn) setPilot(false); },
  onMessage(msg) {
    if (msg.type === "sync" || msg.type === "tick") {
      const grew = !state || state.log.length !== msg.state.log.length || state.log[state.log.length - 1] !== msg.state.log[msg.state.log.length - 1];
      const first = !state;
      state = msg.state; receivedAt = performance.now();
      if (grew || msg.type === "sync") showLog(state.log, msg.type === "sync");
      if (first) { buildSector(); view.rig.set(levelPose(), { animate: false }); }
    } else if (msg.type === "you") { myShipId = msg.ship; }
    else if (msg.type === "error") toast(msg.text);
  },
  onClose() { toast("LINK LOST, RECONNECTING"); },
});

// New log lines show for 3 s and go; the history stays behind the Log button (plan 15; nothing
// stays on screen uninvited).
const LOG_SHOW_MS = 3000;
function showLog(lines, loaded) {
  awayLines = lines.slice(-18);
  const fresh = loaded ? lines.slice(-4) : lines.length > prevLog.length ? lines.slice(prevLog.length) : lines.slice(-1);
  prevLog = lines.slice();
  renderLog(fresh);
  clearTimeout(logTimer); logTimer = setTimeout(() => renderLog([]), LOG_SHOW_MS);
  if (loaded) [ui.catalog, ui.ship, ui.awaylog].forEach((el) => el.classList.add("loaded"));
}
function renderLog(fresh) {
  const shown = logOpen ? awayLines : fresh;
  ui.awaylog.innerHTML = shown.map((l, i) => `<span class="${i >= shown.length - fresh.length ? "new" : ""}">${escape(l)}</span>`).join("\n");
}
function escape(s) { return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]); }
function toast(text) { ui.toast.textContent = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => (ui.toast.textContent = ""), 3000); }

// ---- identity ----

if (name) ui.gate.classList.add("hidden");
ui.gateForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const typed = ui.nameInput.value.trim().toUpperCase().slice(0, 16);
  if (!typed) return;
  name = typed; localStorage.setItem("exo.name", name);
  ui.gate.classList.add("hidden");
  net.send({ type: "hello", name });
  ui.ship.textContent = "SHIP: DOCKING...";
});

// ---- the scene ----

function myShip() { return state && state.ships.find((s) => s.id === myShipId); }
function cell(v) { return v / UNITS_PER_CELL; }
function extent() { return cell(Math.abs(state.sector.hub.x)) * 1.04; }
function simNow() { return state.t + Math.min((performance.now() - receivedAt) / 1000, 0.25); }
function planet(id) { return state.sector.planets.find((p) => p.id === id); }

const sceneObjects = { orbits: [], planets: new Map(), ore: new Map(), ships: new Map() };
const shapeOf = (b) => b.shape || "cube";
let ground = null, sub = null, star = null, hub = null, hubFlag = null, shipPieces = null, face = null, stars = null;

function buildSector() {
  const { sector } = state, E = extent();
  for (const p of sector.planets) { const ring = view.circle(C.LAV, 0.28); ring.place(0, 0, 0, cell(p.orbit)); sceneObjects.orbits.push(ring); }
  // Landroid's world grid: Eigengrau2 lines per cell, every tenth heavier, under the flashlight fade.
  ground = view.lattice({ cx: 0, cy: 0, n: Math.ceil(E), step: 1, color: C.EIGENGRAU2, opacity: 1, major: 10 });
  ground.line.userData.radius = E * 4;
  stars = view.starfield(hashSeed(sector.seed + ":stars"));
  sub = view.subcell();
  star = view.body(C.FLAG, false, shapeOf(sector.star));
  hub = view.station(); hub.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.LAV }]);
  hubFlag = view.flag();
  shipPieces = shipModel();
  if (bench.n) buildBench();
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
  if (o) return o;
  o = { station: view.station(), heading: view.polyline(mine ? C.CYAN : C.LAV, 2), thrust: view.polyline(C.PEACH, 2), trail: view.polyline(mine ? C.CYAN : C.GRID, TRAIL_LENGTH, true), marker: view.square(C.FLAG, true), label: view.label(mine ? C.CYAN : C.LAV, mine ? 3 : 1), mine };
  o.station.set(shipPieces);
  sceneObjects.ships.set(ship.id, o);
  return o;
}
function planetObjects(p) {
  let o = sceneObjects.planets.get(p.id);
  if (o && o.explored === p.explored) return o;
  if (o) { o.body.remove(); o.label.remove(); } else o = { marker: view.square(C.FLAG, true), extractor: null, flag: null };
  o.explored = p.explored;
  o.body = view.body(p.explored ? C.LAV : C.PINK, p.ring, shapeOf(p));
  o.label = view.label(p.explored ? C.LAV : C.PINK, 2);
  sceneObjects.planets.set(p.id, o);
  return o;
}
function oreObjects(id) {
  let o = sceneObjects.ore.get(id);
  if (!o) { o = view.station(); o.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.PEACH }]); sceneObjects.ore.set(id, o); }
  o.seen = true;
  return o;
}
// The surface layer at the face level: the face of the body nearest to up when the level was
// entered, drawn as a flat 12 x 12 grid on the ground plane centred on the planet and moving with
// it, with that face's polygon as the edge, frozen at the spin of that moment. The body itself is
// hidden at this level (README, the face approximation).
function faceObjects(p) {
  if (face && face.id === p.id) return face;
  if (face) { face.grid.remove(); face.edge.remove(); }
  const half = faceHalf(p), step = (2 * half) / FACE_CELLS, data = polyData(shapeOf(p));
  const grid = view.lattice({ cx: 0, cy: 0, n: FACE_CELLS / 2, step, opacity: 0.9 });
  grid.line.userData.radius = half * 8;
  const index = topFace(data), spin = spinAt(p, simNow());
  face = { id: p.id, grid, edge: view.outline(p.explored ? C.LAV : C.PINK), half, step, loop: faceOnGround(data, index, spin), index };
  return face;
}
function faceHalf(p) { return cell(p.radius) * 1.2; }

// ---- the focus and the camera ----

function predicted(ship) {
  if (!state || ship.landed === "hub") return ship;
  const dt = Math.min((performance.now() - receivedAt) / 1000, 0.25);
  return { x: ship.x + ship.vx * dt, y: ship.y + ship.vy * dt };
}
function focusCentre() {
  if (focus.kind === "station") return { x: cell(state.sector.hub.x), y: cell(state.sector.hub.y) };
  if (focus.kind === "planet" || focus.kind === "face") { const { pos } = planetAt(planet(focus.id), simNow()); return { x: cell(pos.x), y: cell(pos.y) }; }
  return { x: 0, y: 0 };
}
// The system level frames the extent: 0.8 E of half-height on wide screens, 1.2 E of half-width on narrow ones.
function systemHalfH() { const E = extent(), aspect = view.width / view.height; return Math.max(E * 0.8, (E * 1.2) / aspect); }
function focusHalfH() { return levelHalfH(focus.kind, focus.id); }
function levelHalfH(kind, id) {
  const aspect = view.width / view.height;
  if (kind === "station") return STATION_HALF_HEIGHT * Math.max(1, 1.47 / aspect);
  if (kind === "planet") return (cell(planet(id).radius) * 3 + 0.15) * Math.max(1, 1.47 / aspect);
  if (kind === "face") return faceHalf(planet(id)) * 1.15 * Math.max(1, 1.47 / aspect);
  return systemHalfH();
}
// The sky is full at the system, planet and station levels and gone at the face level, fading
// with the zoom between the planet and face framings.
function skyOpacity() {
  if (focus.kind !== "planet" && focus.kind !== "face") return 1;
  const faceH = levelHalfH("face", focus.id), planetH = levelHalfH("planet", focus.id), t = Math.min(1, Math.max(0, (view.rig.shown.halfH - faceH) / (planetH - faceH)));
  return t * t * (3 - 2 * t);
}
function levelPose() {
  const c = focusCentre();
  return { centre: { x: c.x + pan.x, y: c.y + pan.y, z: 0 }, az: compassAzimuth(compass), el: orthoElevation(), halfH: focusHalfH(), ortho: true };
}
function pilotPose(me) {
  const p = predicted(me);
  return { centre: { x: cell(p.x) + pilotPan.x, y: cell(p.y) + pilotPan.y, z: 0 }, az: compassAzimuth(compass), el: PILOT_ELEVATION, halfH: PILOT_HALF_HEIGHT * pilotZoom, ortho: false };
}
function following() { return cockpit && myShip(); }
function setFocus(next, { animate = true } = {}) {
  if (next.kind === "station" && focus.kind !== "station") next.from = { ...focus };
  focus = next; pan = { x: 0, y: 0 };
  if (!following() && state) view.rig.set(levelPose(), { animate });
}
let lastStep = 0;
function stepAllowed() { const now = performance.now(); if (now - lastStep < STEP_COOLDOWN_MS) return false; lastStep = now; return true; }
// One step down the zoom path toward the screen point (px, py): the nearest planet or the hub at
// the system level, the face at the planet level.
function zoomIn(px, py) {
  if (!state || following() || !stepAllowed()) return false;
  if (focus.kind === "system") {
    const target = nearestOnScreen(px, py);
    if (target) setFocus(target.kind === "hub" ? { kind: "station", id: "hub" } : { kind: "planet", id: target.id });
  } else if (focus.kind === "planet") setFocus({ kind: "face", id: focus.id });
  else return false;
  return true;
}
function zoomOut() {
  if (!state || following() || !stepAllowed()) return false;
  if (focus.kind === "face") setFocus({ kind: "planet", id: focus.id });
  else if (focus.kind === "planet") setFocus({ kind: "system", id: null });
  else if (focus.kind === "station") setFocus(focus.from || { kind: "system", id: null });
  else return false;
  return true;
}
function nearestOnScreen(px, py) {
  let best = null;
  const consider = (kind, id, x, y) => { const q = view.project(cell(x), cell(y), 0); const d = Math.hypot(q[0] - px, q[1] - py); if (!best || d < best.d) best = { kind, id, d }; };
  for (const p of state.sector.planets) { const { pos } = planetAt(p, state.t); consider("planet", p.id, pos.x, pos.y); }
  consider("hub", "hub", state.sector.hub.x, state.sector.hub.y);
  return best;
}
function orthoElevation() { return below ? BELOW_ELEVATION : tilted ? TILT_ELEVATION : COMPASS_ELEVATION; }
// A quarter turn: the camera orbits the focus about the vertical axis over TURN_MS (plan 20, model point 1).
function rotate(quarters) {
  compass = (((compass + quarters) % 4) + 4) % 4;
  if (!state) return;
  view.rig.set(following() ? pilotPose(myShip()) : levelPose(), { ms: TURN_MS });
}
function setTilt(on) { tilted = on; ui.tilt.classList.toggle("on", on); if (!following() && state) view.rig.set(levelPose(), { ms: TURN_MS }); }
function setBelow(on) { below = on; ui.below.classList.toggle("on", on); if (!following() && state) view.rig.set(levelPose(), { ms: TURN_MS }); }
function setCockpit(on) {
  cockpit = on; ui.cockpit.classList.toggle("on", on);
  const me = myShip(); if (!state) return;
  if (on && me) { pilotPan = { x: 0, y: 0 }; view.rig.set(pilotPose(me)); }
  else view.rig.set(levelPose());
}

// ---- drawing ----

function draw(now) {
  requestAnimationFrame(draw);
  if (!state || !ground) return;
  const { sector } = state, me = myShip(), sim = simNow(), level = focus.kind;
  if (following()) view.rig.follow(pilotPose(me).centre, undefined, PILOT_HALF_HEIGHT * pilotZoom);
  else view.rig.follow(levelPose().centre);
  const wpp = view.worldPerPixel, minPx = (px) => px * wpp, shown = view.rig.shown;
  stars.frame(systemHalfH()); stars.fade(following() ? 1 : skyOpacity());
  const caps = screenCaps(sector, wpp, shown.el);
  drawn.star = bodyRadius(sector.star.radius, wpp, caps.star);
  star.place(0, 0, 0, drawn.star); star.spin(spinAt(sector.star, sim));
  const hubSide = (drawn.hub = Math.min(Math.max(cell(HUB_RADIUS) * 1.4, minPx(HUB_FLOOR_PX)), minPx(Math.max(caps.hub, HUB_MIN_PX))));
  hub.group.position.set(cell(sector.hub.x), cell(sector.hub.y), 0); hub.group.scale.setScalar(hubSide);
  hubFlag.place(cell(sector.hub.x), cell(sector.hub.y), hubSide, minPx(18));
  const targetId = me && me.order && me.order.target;
  const onFace = level === "face" ? faceObjects(planet(focus.id)) : null;
  if (!onFace && face) { face.grid.remove(); face.edge.remove(); face = null; }
  for (const p of sector.planets) {
    const o = planetObjects(p), { pos } = planetAt(p, sim), R = bodyRadius(p.radius, wpp, caps.planets.get(p.id)), cx = cell(pos.x), cy = cell(pos.y), side = R * 1.15;
    drawn.planets.set(p.id, R);
    const asFace = onFace && onFace.id === p.id;
    o.body.group.visible = !asFace;
    o.body.place(cx, cy, 0, R); o.body.spin(spinAt(p, sim));
    if (asFace) { onFace.grid.line.position.set(cx, cy, 0); onFace.grid.line.userData.center.set(cx, -cy, 0); onFace.edge.set(onFace.loop.map(([x, y]) => [cx + x * R, cy + y * R])); }
    if (p.extractor && !o.extractor) { o.extractor = view.station(); o.extractor.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.CYAN }]); o.flag = view.flag(); }
    if (o.extractor) {
      const s = asFace ? onFace.step : Math.max(minPx(10), 0.06), ox = cx + side * 0.75 + s / 2, oy = cy + side * 0.75 + s / 2;
      o.extractor.group.position.set(ox, oy, 0); o.extractor.group.scale.setScalar(s); o.flag.place(ox, oy, s, minPx(18));
    }
    o.marker.show(p.id === targetId); if (p.id === targetId) o.marker.place(cx, cy, 0, R + minPx(6));
    o.label.place(cx, cy, asFace ? 0 : R * 2.1, p.name.toUpperCase());
  }
  hideLabelsOverBodies(sector, wpp);
  for (const o of sceneObjects.ore.values()) o.seen = false;
  for (const ore of state.ore) {
    const at = orePos(state, ore, sim); if (!at) continue;
    const o = oreObjects(ore.id), s = onFace && ore.planet === onFace.id ? onFace.step * 0.5 : Math.max(minPx(6), 0.035);
    o.group.position.set(cell(at.pos.x), cell(at.pos.y), 0); o.group.scale.setScalar(s);
  }
  for (const [id, o] of sceneObjects.ore) if (!o.seen) { o.remove(); sceneObjects.ore.delete(id); }
  const liveShips = new Set();
  for (const ship of state.ships) {
    liveShips.add(ship.id);
    const o = shipObjects(ship), p = predicted(ship), cx = cell(p.x), cy = cell(p.y), s = shipScale(onFace, wpp);
    rememberTrail(ship, cx, cy);
    const tr = trails.get(ship.id);
    if (tr && tr.length > 1) o.trail.set(tr.map(([x, y]) => [x, y, 0.02])); else o.trail.set([]);
    o.station.group.position.set(cx, cy, 0); o.station.group.scale.setScalar(s); o.station.group.rotation.z = ship.heading;
    const len = s * 6, hx = Math.cos(ship.heading) * len * 0.9, hy = Math.sin(ship.heading) * len * 0.9;
    o.heading.set([[cx, cy, s * 1.5], [cx + hx, cy + hy, s * 1.5]]);
    o.thrust.show(ship.thrust > 0); if (ship.thrust > 0) o.thrust.set([[cx, cy, s * 1.5], [cx - hx * ship.thrust * 0.8, cy - hy * ship.thrust * 0.8, s * 1.5]]);
    const marked = ship.id === myShipId && selected;
    o.marker.show(marked); if (marked) o.marker.place(cx, cy, 0, len * 0.8);
    o.label.place(cx, cy, s * 3.5, ship.name.toUpperCase() + (ship.online ? "" : " (AWAY)"));
  }
  for (const [id, o] of sceneObjects.ships) if (!liveShips.has(id)) { for (const h of Object.values(o)) h?.remove?.(); sceneObjects.ships.delete(id); }
  const subject = following() ? predicted(me) : null;
  const lightAt = subject ? { x: cell(subject.x), y: cell(subject.y), z: 0 } : { ...levelPose().centre };
  sub.show(!!me && cockpit); if (me) { const q = predicted(me); sub.place(Math.floor(cell(q.x)), Math.floor(cell(q.y)), 0); }
  const drawMs = view.render(now, lightAt);
  drawTelemetry(me);
  bench.frame(now, drawMs);
}

// Body sizes on screen. A body is drawn at its world circumradius with a pixel floor so it stays a
// mark at the system level, capped so that no two bodies can meet on screen at any orbit phase:
// the gap between adjacent orbits, in screen pixels along the ground's depth axis (foreshortened
// by sin of the elevation, the tightest direction), is shared out, each planet taking GAP_SHARE
// of the smallest gap it touches, the star STAR_SHARE of the innermost orbit and the hub cube
// HUB_SHARE of its clearance from the outermost. When the cap bites, the floor drops to BODY_MIN_PX.
const BODY_FLOOR_PX = 22, BODY_MIN_PX = 6, HUB_FLOOR_PX = 22, HUB_MIN_PX = 12;
const GAP_SHARE = 0.4, STAR_SHARE = 0.5, HUB_SHARE = 0.55, MIN_FORESHORTENING = 0.2;
const drawn = { star: 0, hub: 0, planets: new Map() };
function screenCaps(sector, wpp, elevationDeg) {
  const pxPerCell = Math.max(Math.abs(Math.sin((elevationDeg * Math.PI) / 180)), MIN_FORESHORTENING) / wpp;
  const orbits = sector.planets.map((p) => cell(p.orbit));
  const hubDist = Math.hypot(cell(sector.hub.x), cell(sector.hub.y));
  const gaps = [orbits[0], ...orbits.slice(1).map((r, i) => r - orbits[i]), hubDist - orbits[orbits.length - 1]].map((g) => g * pxPerCell);
  const planets = new Map(sector.planets.map((p, i) => [p.id, GAP_SHARE * Math.min(gaps[i], gaps[i + 1])]));
  return { star: STAR_SHARE * gaps[0], hub: HUB_SHARE * gaps[gaps.length - 1], planets };
}
// A planet's label hides when its box would sit on another body (the star or a planet), so a
// label is only ever read against its own body.
const LABEL_LIFT_PX = 6;
function hideLabelsOverBodies(sector, wpp) {
  const discs = [{ id: null, q: view.project(0, 0, drawn.star), r: drawn.star / wpp }];
  for (const p of sector.planets) { const o = sceneObjects.planets.get(p.id); if (o && o.body.group.visible) discs.push({ id: p.id, q: view.project(o.body.group.position.x, o.body.group.position.y, o.body.group.position.z), r: drawn.planets.get(p.id) / wpp }); }
  for (const p of sector.planets) {
    const l = sceneObjects.planets.get(p.id)?.label; if (!l || !l.on) continue;
    const w = l.el.offsetWidth, h = l.el.offsetHeight, x0 = l.px - w / 2, y1 = l.py - LABEL_LIFT_PX, y0 = y1 - h;
    for (const d of discs) {
      if (d.id === p.id) continue;
      const nx = Math.max(x0, Math.min(d.q[0], x0 + w)), ny = Math.max(y0, Math.min(d.q[1], y1));
      if (Math.hypot(nx - d.q[0], ny - d.q[1]) < d.r) { l.show(false); break; }
    }
  }
}
function bodyRadius(radius, wpp, capPx = Infinity) { return Math.min(Math.max(cell(radius), BODY_FLOOR_PX * wpp), Math.max(capPx, BODY_MIN_PX) * wpp); }
// The ship mark by level: the real size in the cockpit, two face cells long on a face, a pixel
// floor as a mark at the system, planet and station levels.
function shipScale(onFace, wpp) {
  if (cockpit) return SHIP_SCALE;
  if (onFace) return onFace.step / 3;
  return Math.min(0.45, (focus.kind === "system" ? 4 : 6) * wpp);
}

function rememberTrail(ship, cx, cy) {
  let tr = trails.get(ship.id);
  if (!tr) trails.set(ship.id, (tr = []));
  const last = tr[tr.length - 1];
  if (!last || Math.hypot(last[0] - cx, last[1] - cy) > 0.05) { tr.push([cx, cy]); if (tr.length > TRAIL_LENGTH) tr.shift(); }
}

// ---- bench: ?bench=N lays N mixed pieces round the hub and, after a 1 s warm-up, reports fps and the render call's CPU ms over 5 s ----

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
  bench.station = view.station(); bench.station.set(pieces);
  const span = extent() * 0.3, s = span / side, hubSide = cell(HUB_RADIUS) * 1.4;
  bench.station.group.position.set(cell(state.sector.hub.x) + hubSide + span / 2, cell(state.sector.hub.y) + hubSide + span / 2, 0); bench.station.group.scale.setScalar(s);
  ui.toast.textContent = `BENCH: ${bench.n} BLOCKS, MEASURING`;
}

// ---- telemetry, Landroid's catalog format ----

function viewName() {
  if (pilotOn) return "PILOT";
  if (cockpit) return "COCKPIT";
  const dir = "NESW"[compass] + (below ? " BELOW" : tilted ? " TILT" : "");
  if (focus.kind === "station") return `STATION HUB ${dir}`;
  if (focus.kind === "planet" || focus.kind === "face") return `${focus.kind.toUpperCase()} ${planet(focus.id).name} ${dir}`;
  return `SYSTEM ${dir}`;
}
function drawTelemetry(me) {
  const { sector } = state, pad = (k) => k.padStart(7);
  const lines = [`${pad("STAR")}: ${sector.name}`, `${pad("CLASS")}: ${sector.star.cls}`, `${pad("RADIUS")}: ${sector.star.radius | 0}`, `${pad("MASS")}: ${sector.star.mass.toExponential(2)}`, `${pad("BODIES")}: ${sector.planets.filter((p) => p.explored).length} / ${sector.planets.length}`, `${pad("HUB")}: ${sector.hub.pile} ORE`, `${pad("VIEW")}: ${viewName()}`];
  for (const p of sector.planets.filter((p) => p.explored)) {
    lines.push("", `${pad("BODY")}: ${p.name}`, `${pad("TYPE")}: ${p.type}`, `${pad("ATMO")}: ${p.atmo}`, `${pad("FAUNA")}: ${p.fauna}`, `${pad("FLORA")}: ${p.flora}`, `${pad("RICH")}: ${p.richness}${p.extractor ? "  EXTRACTOR" : ""}`);
  }
  if (window.__bench) lines.push("", `${pad("BENCH")}: ${window.__bench.n} BLOCKS`, `${pad("FPS")}: ${window.__bench.fps}`, `${pad("DRAW")}: ${window.__bench.drawMs} MS`);
  ui.catalog.textContent = lines.join("\n");
  if (!me) { ui.ship.textContent = name ? "SHIP: DOCKING..." : "SHIP: NONE"; return; }
  const s = [];
  if (me.order) { const eta = orderEta(me, me.order); s.push("---- AUTOPILOT ENGAGED ----", `${pad("TGT")}: ${targetName(me.order)}`, `${pad("EXE")}: ${me.order.exe}`, `${pad("ETA")}: ${eta === null ? "-" : Math.ceil(eta) + " S"}`, ""); }
  if (me.pilot) s.push("---- PILOT ----", "");
  const nearest = nearestBody(me);
  if (me.landed === "hub") s.push(`${pad("DOCK")}: HUB`);
  else if (me.landed) s.push(`${pad("LND")}: ${planetName(me.landed)}`);
  else if (nearest && nearest.alt < 10000) s.push(`${pad("ALT")}: ${nearest.alt | 0} (${nearest.name})`);
  s.push(`${pad("THR")}: ${(me.thrust * 100) | 0}%`, `${pad("HDG")}: ${(((me.heading * 180) / Math.PI + 360) % 360) | 0}`, `${pad("POS")}: ${me.x.toFixed(0).padStart(7)}, ${me.y.toFixed(0).padStart(7)}`, `${pad("VEL")}: ${Math.hypot(me.vx, me.vy) | 0}`, `${pad("DAMP")}: ${damping(me) ? "ON" : "OFF"}`, `${pad("CARGO")}: ${me.cargo} / ${CARGO_CAP} ORE`, `${pad("SHIP")}: ${me.name}`);
  ui.ship.textContent = s.join("\n");
  setDampingRow(damping(me));
  const atPlanet = me.landed && me.landed !== "hub" ? planet(me.landed) : null;
  // The strip shows the order buttons that apply now; Haul sits in the menu when it does not.
  ui.build.hidden = !(atPlanet && !atPlanet.extractor);
  ui.scoop.hidden = !(nearest && nearest.id !== "hub" && state.ore.some((o) => o.planet === nearest.id));
  ui.haul.hidden = !(me.cargo > 0 && me.landed !== "hub"); ui.haulMenu.hidden = !ui.haul.hidden;
  ui.zoomSel.hidden = !selected;
  for (const b of [ui.build, ui.scoop, ui.haul, ui.haulMenu, ui.ret]) b.disabled = pilotOn;
}
function setDampingRow(on) {
  ui.damping.classList.toggle("on", on);
  ui.damping.querySelector(".ms").classList.toggle("fill", on);
  ui.damping.querySelector(".t").textContent = `Damping: ${on ? "on" : "off"}`;
}

function damping(ship) { return ship.damping !== false; }
function planetName(id) { const p = planet(id); return p ? p.name : id; }
function targetName(order) { return order.target ? planetName(order.target) : "HUB"; }
// The target's position now: a planet (or its ore field) for go, build and scoop, the hub otherwise.
function orderTarget(order) {
  if (order.target) { const p = planet(order.target); return p ? planetAt(p, state.t).pos : null; }
  return state.sector.hub;
}
function orderEta(me, order) {
  const to = orderTarget(order); if (!to) return null;
  const dx = to.x - me.x, dy = to.y - me.y, dist = Math.hypot(dx, dy);
  if (dist < 1) return 0;
  return flightEta(dist, (me.vx * dx + me.vy * dy) / dist);
}
function nearestBody(me) {
  let best = null;
  for (const p of state.sector.planets) {
    const { pos } = planetAt(p, state.t), alt = Math.hypot(pos.x - me.x, pos.y - me.y) - p.radius;
    if (!best || alt < best.alt) best = { id: p.id, name: p.name, alt };
  }
  const halt = Math.hypot(state.sector.hub.x - me.x, state.sector.hub.y - me.y) - HUB_RADIUS;
  if (!best || halt < best.alt) best = { id: "hub", name: "HUB", alt: halt };
  return best;
}

// ---- input ----

function pick(px, py) {
  if (!state) return null;
  const now = state.t, hits = [], wpp = view.worldPerPixel;
  const screen = (x, y, z) => view.project(x, y, z);
  for (const ship of state.ships) { const p = predicted(ship), q = screen(cell(p.x), cell(p.y), 0.2); hits.push({ kind: "ship", id: ship.id, d: Math.hypot(q[0] - px, q[1] - py), r: 18 }); }
  for (const o of state.ore) { const at = orePos(state, o, now); if (!at) continue; const q = screen(cell(at.pos.x), cell(at.pos.y), 0); hits.push({ kind: "ore", id: o.planet, d: Math.hypot(q[0] - px, q[1] - py), r: 12 }); }
  for (const p of state.sector.planets) { const { pos } = planetAt(p, now), R = drawn.planets.get(p.id) ?? bodyRadius(p.radius, wpp), q = screen(cell(pos.x), cell(pos.y), focus.kind === "face" && focus.id === p.id ? 0 : R); hits.push({ kind: "planet", id: p.id, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(16, (R / wpp) * 0.8) }); }
  const hubSide = drawn.hub || Math.max(cell(HUB_RADIUS) * 1.4, 22 * wpp);
  const q = screen(cell(state.sector.hub.x), cell(state.sector.hub.y), hubSide * 0.5); hits.push({ kind: "hub", id: "hub", d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(18, (hubSide / wpp) * 0.6) });
  const inRange = hits.filter((h) => h.d < h.r).sort((a, b) => a.d - b.d);
  return inRange[0] || null;
}

// A tap: in the cockpit it navigates (plan 12, model point 10); at the map it selects the ship,
// orders it when it is selected, or steps the zoom path into what was tapped.
function tap(px, py) {
  const hit = pick(px, py);
  if (following()) { if (hit && hit.kind !== "ship") navigateTo(hit); return; }
  if (!hit) { selected = false; return; }
  if (hit.kind === "ship") {
    if (hit.id !== myShipId) { selected = false; toast("NOT YOUR SHIP"); return; }
    // A second tap on the selected ship zooms to where it is: the station or the planet it sits at.
    const me = myShip();
    if (selected && me.landed === "hub") setFocus({ kind: "station", id: "hub" });
    else if (selected && me.landed) setFocus({ kind: "planet", id: me.landed });
    selected = !selected;
    return;
  }
  if (selected) { order(hit); selected = false; return; }
  if (hit.kind === "planet") setFocus(focus.kind === "planet" && focus.id === hit.id ? { kind: "face", id: hit.id } : { kind: "planet", id: hit.id });
  else if (hit.kind === "hub") setFocus({ kind: "station", id: "hub" });
  else if (hit.kind === "ore") setFocus({ kind: "planet", id: hit.id });
}
function order(hit) {
  if (hit.kind === "planet") net.send({ type: "order", kind: "go", target: hit.id });
  else if (hit.kind === "ore") net.send({ type: "order", kind: "scoop", target: hit.id });
  else if (hit.kind === "hub") net.send({ type: "order", kind: "haul" });
}
// Tap to navigate: the order goes to the autopilot, the stick drops, the cockpit stays.
function navigateTo(hit) {
  order(hit);
  if (pilotOn) { pilotOn = false; ui.pilot.classList.remove("on"); ui.stick.classList.remove("on"); keys = { left: false, right: false, thrust: false }; boost = null; }
  toast(`NAVIGATING TO ${hit.kind === "hub" ? "HUB" : planetName(hit.id)}`);
}

// Pointer Events, each pointer by id. One pointer: a tap, a pan, or in the pilot's hands a boost
// along the drag. Two pointers: a pan by the midpoint and a pinch that steps the zoom path, or
// zooms the cockpit continuously.
const pointers = new Map();
let gesture = null;
function groundPoint(px, py) { return view.pickPlane(px, py, 0); }
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
  if (pointers.size === 1) gesture = { kind: "tap", id: e.pointerId, t: performance.now() };
  else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    if (gesture && gesture.kind === "boost") endBoost();
    gesture = { kind: "pinch", base: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }
});
canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId); if (!p || !state) return;
  const prev = { x: p.x, y: p.y };
  p.x = e.clientX; p.y = e.clientY;
  if (!gesture) return;
  if (gesture.kind === "tap") {
    if (Math.hypot(p.x - p.startX, p.y - p.startY) < TAP_SLOP_PX) return;
    gesture = { kind: following() ? "boost" : "pan", id: e.pointerId };
    if (gesture.kind === "boost" && !pilotOn) setPilot(true, { keepOrder: false });
  }
  if (gesture.kind === "boost") { sendBoost(p); return; }
  if (gesture.kind === "pan") { panBy(prev, p); return; }
  if (gesture.kind === "pinch" && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    panBy(gesture.mid, mid); gesture.mid = mid;
    if (following()) { if (!view.rig.morphing) pilotZoom = Math.min(4, Math.max(0.4, pilotZoom * (gesture.base / Math.max(dist, 1)))); gesture.base = dist; return; }
    if (dist / gesture.base > PINCH_STEP) { if (zoomIn(mid.x, mid.y)) gesture.base = dist; }
    else if (gesture.base / dist > PINCH_STEP) { if (zoomOut()) gesture.base = dist; }
  }
});
function endPointer(e) {
  const p = pointers.get(e.pointerId); if (!p) return;
  pointers.delete(e.pointerId);
  if (gesture && gesture.kind === "tap" && gesture.id === e.pointerId && e.type === "pointerup") tap(p.x, p.y);
  if (gesture && gesture.kind === "boost" && gesture.id === e.pointerId) endBoost();
  gesture = pointers.size === 1 ? { kind: "pan", id: [...pointers.keys()][0] } : null;
  if (gesture && following()) gesture = null;
}
canvas.addEventListener("pointerup", endPointer); canvas.addEventListener("pointercancel", endPointer);
function panBy(from, to) {
  const a = groundPoint(from.x, from.y), b = groundPoint(to.x, to.y);
  if (!a || !b) return;
  const target = following() ? pilotPan : pan;
  target.x += a.x - b.x; target.y += a.y - b.y;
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
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (!state) return;
  if (following()) { if (!view.rig.morphing) pilotZoom = Math.min(4, Math.max(0.4, pilotZoom * (e.deltaY > 0 ? 1.1 : 1 / 1.1))); return; }
  wheelAcc += e.deltaY;
  if (wheelAcc <= -WHEEL_NOTCH) { wheelAcc = 0; zoomIn(e.clientX, e.clientY); }
  else if (wheelAcc >= WHEEL_NOTCH) { wheelAcc = 0; zoomOut(); }
}, { passive: false });
let wheelAcc = 0;

ui.build.addEventListener("click", () => { const me = myShip(); if (me && me.landed && me.landed !== "hub") net.send({ type: "order", kind: "build", target: me.landed }); });
ui.scoop.addEventListener("click", () => { const me = myShip(); const n = me && nearestBody(me); if (n && n.id !== "hub") net.send({ type: "order", kind: "scoop", target: n.id }); });
ui.haul.addEventListener("click", () => net.send({ type: "order", kind: "haul" }));
ui.haulMenu.addEventListener("click", () => net.send({ type: "order", kind: "haul" }));
ui.zoomSel.addEventListener("click", () => { const me = myShip(); if (!me) return; selected = false; if (me.landed === "hub") setFocus({ kind: "station", id: "hub" }); else if (me.landed) setFocus({ kind: "planet", id: me.landed }); });
ui.ret.addEventListener("click", () => net.send({ type: "order", kind: "return" }));
ui.cockpit.addEventListener("click", () => { if (pilotOn) setPilot(false); else setCockpit(!cockpit); });
ui.pilot.addEventListener("click", () => setPilot(!pilotOn));
ui.damping.addEventListener("click", toggleDamping);
ui.builder.addEventListener("click", () => { location.href = "/build.html"; });
ui.log.addEventListener("click", () => { logOpen = !logOpen; ui.log.classList.toggle("on", logOpen); renderLog([]); });
ui.left.addEventListener("click", () => rotate(-1));
ui.right.addEventListener("click", () => rotate(1));
ui.tilt.addEventListener("click", () => { if (cockpit) setPilot(false); setTilt(!tilted); });
ui.below.addEventListener("click", () => { if (cockpit) setPilot(false); setBelow(!below); });
ui.zoomOut.addEventListener("click", () => { if (cockpit) setPilot(false); else zoomOut(); });

// The More menu: a popover above its button holding the uncommon actions; it closes on a choice,
// a tap outside, or Escape.
let menuOpen = false;
function setMenu(on) { menuOpen = on; ui.menu.hidden = !on; ui.more.classList.toggle("on", on); ui.more.setAttribute("aria-expanded", String(on)); }
ui.more.addEventListener("click", () => setMenu(!menuOpen));
ui.menu.addEventListener("click", (e) => { if (e.target.closest(".row")) setMenu(false); });
addEventListener("pointerdown", (e) => { if (menuOpen && !ui.menu.contains(e.target) && !ui.more.contains(e.target)) setMenu(false); });

function setPilot(on) {
  pilotOn = on; ui.pilot.classList.toggle("on", on); ui.stick.classList.toggle("on", on);
  keys = { left: false, right: false, thrust: false }; boost = null;
  if (on) { selected = true; if (!cockpit) setCockpit(true); } else setCockpit(false);
  net.send({ type: "pilot", on, turn: 0, thrust: 0 });
}
function toggleDamping() {
  const me = myShip(); if (!me) return;
  net.send({ type: "pilot", on: pilotOn, turn: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), thrust: keys.thrust ? 1 : 0, damping: !damping(me) });
  toast(`DAMPING ${damping(me) ? "OFF" : "ON"}`);
}

// Keys are physical positions (e.code), so the WASD cluster and the shortcuts sit in the same
// place on every layout; the menu's shortcut tags read the layout's own letter for each position
// through navigator.keyboard where the browser has it, QWERTY's otherwise.
const KEYMAP = { KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyW: "thrust", ArrowUp: "thrust", Space: "thrust" };
addEventListener("keydown", (e) => {
  if (e.target === ui.nameInput || e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code, k = KEYMAP[c];
  if (k) { e.preventDefault(); if (!pilotOn) setPilot(true); if (!keys[k]) { keys[k] = true; sendStick(); } }
  if (c === "Escape") { if (menuOpen) setMenu(false); else if (pilotOn || cockpit) setPilot(false); else if (focus.kind !== "system") zoomOut(); }
  if (c === "KeyZ") { if (pilotOn) setPilot(false); else setCockpit(!cockpit); }
  if (c === "KeyF") toggleDamping();
  if (c === "KeyL") ui.log.click();
  if (c === "KeyQ" || c === "KeyE") rotate(c === "KeyE" ? 1 : -1);
  if (c === "KeyT") { if (cockpit) setPilot(false); setTilt(!tilted); }
  if (c === "KeyB") { if (cockpit) setPilot(false); setBelow(!below); }
  if (c === "Equal" || c === "NumpadAdd") zoomIn(view.width / 2, view.height / 2);
  if (c === "Minus" || c === "NumpadSubtract") zoomOut();
});
addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k && keys[k]) { keys[k] = false; sendStick(); } });
labelShortcuts();
for (const b of ui.stick.querySelectorAll("button")) {
  const k = b.dataset.k;
  const down = (e) => { e.preventDefault(); keys[k] = true; sendStick(); };
  const up = (e) => { e.preventDefault(); keys[k] = false; sendStick(); };
  b.addEventListener("pointerdown", down); b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
}
function sendStick() {
  if (!pilotOn) return;
  if (boost) net.send({ type: "pilot", on: true, turn: 0, thrust: boost.thrust, aim: boost.aim });
  else net.send({ type: "pilot", on: true, turn: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), thrust: keys.thrust ? 1 : 0 });
}
setInterval(() => { if (pilotOn) sendStick(); }, 500);

function placePanels() { const h = document.getElementById("bar").offsetHeight; ui.ship.style.bottom = `${h}px`; ui.toast.style.bottom = `${h}px`; ui.stick.style.bottom = `${h + 8}px`; ui.menu.style.bottom = `${h + 4}px`; }
placePanels();
addEventListener("resize", () => { placePanels(); view.resize(); if (state && !following() && !view.rig.animating) view.rig.set(levelPose(), { animate: false }); });
requestAnimationFrame(draw);

// Screen positions and camera control for the test drivers (scripts/two-tabs.mjs, shots); not used by the game.
window.__dbg = (what, arg) => {
  if (what === "rotate") { rotate(arg); return compass; }
  if (what === "tilt") { setTilt(!!arg); return tilted; }
  if (what === "below") { setBelow(!!arg); return below; }
  if (what === "zoom" || what === "cockpit") { setCockpit(!!arg); return cockpit; }
  if (what === "pilot") { setPilot(!!arg); return pilotOn; }
  if (what === "focus") { if (arg) setFocus(arg); return { ...focus }; }
  if (what === "zoomIn") { zoomIn(view.width / 2, view.height / 2); return { ...focus }; }
  if (what === "zoomOut") { zoomOut(); return { ...focus }; }
  if (what === "morphing") return view.rig.morphing;
  if (what === "cam") { const c = view.rig.camera, s = view.rig.shown; return { ortho: !!c.isOrthographicCamera, fov: c.fov, dist: view.rig.distance(), morphing: view.rig.morphing, animating: view.rig.animating, az: s.az, el: s.el, halfH: s.halfH, centre: [s.centre.x, s.centre.y] }; }
  if (what === "tap") { tap(arg[0], arg[1]); return { ...focus }; }
  if (what === "pick") return pick(arg[0], arg[1]);
  if (what === "gesture") return { pointers: pointers.size, gesture: gesture && gesture.kind, boost, age: performance.now() - receivedAt };
  if (what === "pilotZoom") { pilotZoom = arg; return pilotZoom; }
  if (what === "pan") { pan = { x: arg[0], y: arg[1] }; if (!following()) view.rig.set(levelPose(), { animate: false }); return { ...pan }; }
  if (what === "skyFov") return view.skyFov;
  if (what === "menu") { setMenu(!!arg); return menuOpen; }
  if (what === "select") { selected = !!arg; return selected; }
  if (what === "world") { view.scene.visible = !!arg; return view.scene.visible; }
  if (what === "sizes") { const wpp = view.worldPerPixel; return { star: drawn.star / wpp, hub: drawn.hub / wpp, planets: [...drawn.planets].map(([id, R]) => [id, R / wpp]) }; }
  if (!state) return null;
  if (what === "me") { const me = myShip(); return me ? view.project(cell(me.x), cell(me.y), 0.2) : null; }
  if (what === "ship") { const me = myShip(); return me ? { x: me.x, y: me.y, vx: me.vx, vy: me.vy, v: Math.hypot(me.vx, me.vy), heading: me.heading, thrust: me.thrust, damping: me.damping, landed: me.landed, order: me.order && me.order.kind, pilot: !!me.pilot, age: Math.round(performance.now() - receivedAt) } : null; }
  if (what === "ships") return state.ships.map((s) => `${s.name}:${s.landed || "flying"}:${s.order ? s.order.kind : "-"}:${s.pilot ? "pilot" : ""}`).join(",");
  if (what === "hub") return view.project(cell(state.sector.hub.x), cell(state.sector.hub.y), 0.3);
  const p = planet(what); if (!p) return null;
  const { pos } = planetAt(p, state.t); return view.project(cell(pos.x), cell(pos.y), focus.kind === "face" && focus.id === p.id ? 0 : drawn.planets.get(p.id) ?? bodyRadius(p.radius, view.worldPerPixel));
};
