// The surface builder: one player, a large grid, frames laid by tap and welded by the figure
// (plan 14), roof off, the camera control's quarter turns, tilts and the view from below
// (plan 20). State lives in localStorage only. Drawn with the Three.js renderer in render/: the
// station is rebuilt when a piece changes, taps snap on the 3 x 3 subgrid (plan 21), a piece's
// low side is relative to the camera, deleting is a shot from the figure, and the face or block
// under the pointer is outlined in chartreuse.
import { labelShortcuts } from "./keys.js";
import { textRegion, colsFor } from "./ascii.js";
import { dressAll, BUILD_RULES } from "./ui/dress.js";
import { disablePageZoom } from "./nozoom.js";
import { createPicker, placedOrient, pickOrient, orientModel } from "./picker.js";
import { orientOf } from "./sim/orient.js";
import { createCameraControl, snapElevation, CAMCTL_CSS } from "./camctl.js";
import { walkCells } from "./cells.js";
import { createField, reachFrom, standFor, pathTo, track as pathTrack, pointAt, cellOf } from "./figpath.js";
import { blockParts } from "./render/blockmodels.js";
import { createView, C, compassAzimuth, nearestCompass, COMPASS_ELEVATION, TILT_ELEVATION, BELOW_ELEVATION, LOW_ELEVATION, OVERHEAD_ELEVATION, TURN_MS, FLAT_FOV } from "./render/index.js";

const N = 12, LAYERS = 3, ROOF_LIFT = 2.4;
const FIGURE_SPEED = 4, WELD_TIME = 0.4, FIGURE_RANGE = 10;
const SHOT_SPEED = FIGURE_SPEED * 2, SHOT_LENGTH = 0.5, FLASH_MS = 180;
const ANCHOR = { x: -2.5, y: N / 2 - 0.5 };
const STORAGE_KEY = "exo.build";
const SNAP = 1 / 3;
// The builder is a building mode, so the view from below is on its ladder (plan 20).
const ELEVATIONS = [BELOW_ELEVATION, -LOW_ELEVATION, LOW_ELEVATION, COMPASS_ELEVATION, TILT_ELEVATION, OVERHEAD_ELEVATION];

const canvas = document.getElementById("site");
const view = createView(canvas, document.getElementById("labels"));
const status = document.getElementById("status");
// The status and the hint are text regions in system-ascii (plan 68, EX-6); their text stays in .sr.
const statusRegion = textRegion(status, { align: "left", cols: () => colsFor(innerWidth / 2) });
const statusLines = (lines) => lines.map((l) => l.toUpperCase());
const hintEl = document.getElementById("hint");
const hintLines = hintEl.textContent.trim().split("\n");
textRegion(hintEl, { align: "right", fg: "dim", cols: () => colsFor(innerWidth / 2) }).set(hintLines);
document.head.append(Object.assign(document.createElement("style"), { textContent: CAMCTL_CSS }));

const pick = { kind: "cube", block: "armor", profile: "straight", dir: "E", orient: 1, color: C.LAV, layer: 0, view: 0, el: COMPASS_ELEVATION, tool: "build" };
let roofOff = false, dirty = true, hoverInfo = null, flashUntil = 0, dragView = null;
let state = load() || { pieces: [], pool: 20 };
// Undo: snapshots of the state before each tap, refill and clear, UNDO_DEPTH deep.
const UNDO_DEPTH = 50, history = [];
const undoButton = document.getElementById("btnUndo");
function remember() { history.push(JSON.stringify(state)); if (history.length > UNDO_DEPTH) history.shift(); undoButton.disabled = false; }
function undo() {
  const snap = history.pop(); if (!snap) return;
  state = JSON.parse(snap); undoButton.disabled = history.length === 0;
  // The figure's load came from the pool the snapshot restores, so it goes home empty without a refund.
  if (figure.mode === "GOING" || figure.mode === "WORKING") { startLeg("RETURN"); figure.carrying = 0; }
  figure.target = null; figure.note = "";
  shots.length = 0;
  save();
}
const figure = { x: ANCHOR.x, y: ANCHOR.y, z: 0, mode: "IDLE", target: null, t: 0, carrying: 0, leg: null };
// Shots in flight from the figure to blocks being deleted; the next fires when the last lands.
const shots = []; let shotQueueEnd = 0; const shotLines = [];

function load() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; } }
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); dirty = true; }
const at = (x, y, z) => state.pieces.find((p) => p.x === x && p.y === y && p.z === z);

// ---- the scene: ground lattice, layer outline, the station, the figure, the pad ----

const ground = view.stroke({ grid: { cx: N / 2, cy: N / 2, n: N / 2, step: 1, opacity: 1 } });
const sub = view.stroke({ shape: "subcell" });
const layerOutline = view.stroke({ shape: "square", color: C.GRID, dash: true });
const station = view.solid();
const figureBody = view.solid(), figureLoad = view.solid();
figureBody.set([{ kind: "box", x: -0.3, y: -0.3, z: 0.1, w: 0.6, d: 0.6, h: 0.12, color: C.FLAG }]);
figureLoad.set([{ kind: "box", x: -0.15, y: -0.15, z: 0.22, w: 0.3, d: 0.3, h: 0.3, color: C.PEACH }]);
const pad = view.solid();
pad.set([{ kind: "box", x: ANCHOR.x - 0.5, y: ANCHOR.y - 0.5, z: 0, w: 2, d: 2, h: 0.3, color: C.LAV }]);
const padFlag = view.solid({ flag: true }); padFlag.place(ANCHOR.x + 0.5, ANCHOR.y + 0.5, 0.3, 0.9);
const compass = ["N", "E", "S", "W"].map(() => view.label(C.DIM));
const COMPASS_AT = [[N / 2, -0.8], [N + 0.8, N / 2], [N / 2, N + 1.2], [-0.8, N / 2]];
const hoverLoop = view.stroke({ color: C.FLAG, max: 4, closed: true }), hoverBox = view.stroke({ shape: "cube", color: C.FLAG });
// The ghost: the picked piece drawn as a dashed frame in the cell a tap would fill, so the profile and the low side show before the tap.
const ghost = view.solid(); let ghostKey = "";

function pose() {
  const aspect = view.width / view.height, halfW = (N / Math.SQRT2) * 1.12;
  return { centre: { x: N / 2, y: N / 2, z: 1.2 }, az: dragView ? dragView.az : compassAzimuth(pick.view), el: dragView ? dragView.el : pick.el, halfH: Math.max(9.5, halfW / aspect), fov: FLAT_FOV };
}
function setCamera({ animate = true } = {}) { view.rig.set(pose(), { animate, ms: TURN_MS }); }

// ---- the figure, Bolo's builder with a jetpack: IDLE, GOING, WORKING, RETURN; each leg eased ----

const smooth = (t) => t * t * (3 - 2 * t);
// Each leg is a path through the free cells (client/figpath.js): up and over or round any piece,
// frame or welded, to the free cell closest to the frame it welds; a piece placed or removed mid-leg
// replans the leg from where the figure is.
function startLeg(mode) {
  figure.mode = mode;
  const home = { x: ANCHOR.x, y: ANCHOR.y, z: 0 }, at = { x: figure.x, y: figure.y, z: figure.z };
  const R = reachFrom(createField(state.pieces, N, LAYERS, { extra: [home, at] }), at, [home]);
  let pts = null;
  if (mode === "RETURN") { const hc = cellOf(home); pts = R.cost.has(`${hc.x},${hc.y},${hc.z}`) ? pathTo(R, hc, { from: at, exact: home }) : null; if (!pts) { const st = standFor(R, hc); pts = st && pathTo(R, st, { from: at }); } }
  else if (figure.target) { const st = standFor(R, figure.target); pts = st && pathTo(R, st, { from: at }); }
  figure.leg = { track: pathTrack(pts || [at]), t: 0, sig: state.pieces.length };
}
function stepFigure(dt) {
  const home = ANCHOR;
  if (figure.mode === "IDLE") {
    const frame = state.pieces.find((p) => !p.welded && !p.waiting);
    if (!frame) return;
    if (state.pool <= 0) { figure.note = "NO METAL"; return; }
    if (Math.hypot(frame.x - home.x, frame.y - home.y) > FIGURE_RANGE) { frame.waiting = true; figure.note = "OUT OF RANGE"; return; }
    state.pool--; figure.carrying = 1; figure.target = frame; figure.note = ""; startLeg("GOING");
    return;
  }
  if (figure.mode === "WORKING") {
    if (!state.pieces.includes(figure.target)) { state.pool++; figure.carrying = 0; startLeg("RETURN"); return; }
    figure.t -= dt;
    if (figure.t <= 0) { figure.target.welded = true; figure.carrying = 0; startLeg("RETURN"); save(); }
    return;
  }
  if (!figure.leg || figure.leg.sig !== state.pieces.length) startLeg(figure.mode);
  const leg = figure.leg, T = leg.track.L / FIGURE_SPEED;
  leg.t += dt;
  const p = T > 0 ? Math.min(1, leg.t / T) : 1, at = pointAt(leg.track, leg.track.L * smooth(p));
  figure.x = at.x; figure.y = at.y; figure.z = at.z;
  if (p < 1) return;
  figure.leg = null;
  if (figure.mode === "GOING") {
    if (!state.pieces.includes(figure.target)) { state.pool++; figure.carrying = 0; startLeg("RETURN"); }
    else { figure.mode = "WORKING"; figure.t = WELD_TIME; }
  } else figure.mode = "IDLE";
}

// ---- drawing ----

function rebuild() {
  station.set(state.pieces.flatMap((p) => {
    const frame = !p.welded || (roofOff && p.z === LAYERS - 1);
    const z = roofOff && p.z === LAYERS - 1 ? p.z + ROOF_LIFT : p.z;
    return blockParts(p.block, { kind: p.kind === "cube" ? "box" : p.kind === "flat" ? "pad" : p.kind, ...orientModel(p.kind, orientOf(p)), profile: p.profile, x: p.x, y: p.y, z, w: 1, d: 1, h: 1, color: p.welded ? p.color : C.FLAG, frame });
  }));
  dirty = false;
}
// The lit outline under the pointer: the face a placement attaches to, the block a delete takes,
// or the cell on the layer plane; it flashes on a tap.
function drawHover() {
  const h = hoverInfo && (hoverInfo.live || performance.now() < flashUntil) ? hoverInfo : null;
  sub.show(!!h && !h.hit && !!h.cell); if (h && !h.hit && h.cell) sub.place(h.cell[0], h.cell[1], h.cell[2]);
  drawGhost(h && !h.del && h.cell ? h.cell : null);
  if (!h) { hoverLoop.show(false); hoverBox.show(false); return; }
  if (h.del) { hoverLoop.show(false); hoverBox.show(!!h.hit); if (h.hit) hoverBox.place(h.hit[0], h.hit[1], h.hit[2], 1); return; }
  hoverBox.show(false);
  if (h.hit && h.cell) {
    const a = [0, 1, 2].find((k) => h.hit[k] !== h.cell[k]), [b, c] = [0, 1, 2].filter((k) => k !== a), base = h.hit.slice();
    base[a] += h.cell[a] > h.hit[a] ? 1 : 0;
    hoverLoop.set([[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const q = base.slice(); q[b] += u; q[c] += v; return q; })); hoverLoop.show(true);
  } else if (h.cell) { const [x, y, z] = h.cell; hoverLoop.set([[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]]); hoverLoop.show(true); }
  else hoverLoop.show(false);
}
function drawGhost(cell) {
  const orient = placedOrient(pick.kind, pick.block, pickOrient(pick), pick.view), key = cell ? `${cell.join(",")}|${pick.kind}|${pick.profile}|${orient}|${pick.view}|${pick.color}` : "";
  if (key === ghostKey) return;
  ghostKey = key;
  const z = cell && pick.kind === "flat" ? 0 : cell && cell[2];
  ghost.set(cell ? blockParts(pick.block, { kind: pick.kind === "cube" ? "box" : pick.kind === "flat" ? "pad" : pick.kind, ...orientModel(pick.kind, orient), profile: pick.profile, x: cell[0], y: cell[1], z, w: 1, d: 1, h: 1, color: pick.color, frame: true }) : []);
}
// Shots land: the piece goes when its shot arrives; the segment in flight is drawn.
function stepShots(now) {
  for (const sh of shots.filter((sh) => now >= sh.arrive)) { const q = state.pieces.find((p) => p === sh.piece); if (q) { state.pieces = state.pieces.filter((p) => p !== q); if (q.welded) state.pool++; if (figure.target === q && figure.mode === "GOING") { startLeg("RETURN"); state.pool++; figure.carrying = 0; } save(); } }
  for (let i = shots.length - 1; i >= 0; i--) if (now >= shots[i].arrive) shots.splice(i, 1);
  while (shotLines.length < shots.length) shotLines.push(view.stroke({ color: C.FLAG, max: 2 }));
  shotLines.forEach((l, i) => {
    const sh = shots[i];
    if (!sh || now < sh.depart) { l.show(false); return; }
    const p = (now - sh.depart) / (sh.arrive - sh.depart), d = Math.hypot(...sh.to.map((v, k) => v - sh.from[k]));
    const q = Math.max(0, p - SHOT_LENGTH / Math.max(d, 1e-6)), lerp = (t) => sh.from.map((v, k) => v + (sh.to[k] - v) * t);
    l.set([lerp(q), lerp(p)]); l.show(true);
  });
}

let last = performance.now();
function draw(now) {
  requestAnimationFrame(draw);
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  stepFigure(dt);
  stepShots(now);
  if (dirty) rebuild();
  figureBody.group.position.set(figure.x + 0.5, figure.y + 0.5, figure.z);
  figureLoad.group.position.copy(figureBody.group.position); figureLoad.group.visible = !!figure.carrying;
  layerOutline.show(pick.layer > 0); layerOutline.place(N / 2, N / 2, pick.layer, N / 2);
  drawHover();
  view.render(now, { x: N / 2, y: N / 2, z: 0 });
  compass.forEach((l, i) => l.place(COMPASS_AT[i][0], COMPASS_AT[i][1], 0, "NESW"[i]));
  drawStatus();
}

function drawStatus() {
  const pad = (s) => s.padStart(7);
  const frames = state.pieces.filter((p) => !p.welded).length, welded = state.pieces.length - frames;
  const elName = pick.el === BELOW_ELEVATION ? " BELOW" : pick.el === TILT_ELEVATION ? " TILT" : pick.el === OVERHEAD_ELEVATION ? " TOP" : "";
  statusRegion.set(statusLines([
    `${pad("FIGURE")}: ${figure.mode}${figure.note ? " (" + figure.note + ")" : ""}`,
    `${pad("POOL")}: ${state.pool} METAL`,
    `${pad("FRAMES")}: ${frames}`,
    `${pad("WELDED")}: ${welded}`,
    `${pad("PIECE")}: ${pick.kind}${pick.kind === "cube" || pick.kind === "flat" ? "" : " " + pick.profile + " " + pick.dir}`,
    `${pad("TOOL")}: ${pick.tool === "delete" ? "DELETE" : "BUILD"}`,
    `${pad("LAYER")}: ${pick.layer + 1}`,
    `${pad("VIEW")}: ${["N", "E", "S", "W"][pick.view]}${elName}${roofOff ? "  ROOF OFF" : ""}`,
  ]));
}

// ---- input ----

// Where a tap lands (cells.js): the first occupied cell along the pointer's ray is the hit, the
// cell before it where a new piece attaches; nothing hit, and the tap lands on the picked layer's plane.
function cellsAlong(sx, sy) { return walkCells(view.rayAt(sx, sy), [N, N, LAYERS], at); }
function cellAt(sx, sy, z) {
  const p = view.pickPlane(sx, sy, z);
  if (!p) return null;
  const x = Math.floor(p.x / SNAP) * SNAP, y = Math.floor(p.y / SNAP) * SNAP;
  if (x < 0 || y < 0 || x >= N || y >= N) return null;
  return [Math.floor(x), Math.floor(y), z];
}
// What a pointer means for the tool: delete takes the piece under the pointer; build takes the
// cell on the tapped face, or the picked layer's plane when nothing is under it.
function targetInfo(sx, sy, del = pick.tool === "delete") {
  const { hit, attach } = cellsAlong(sx, sy);
  if (del) return { hit, cell: hit, del: true, live: true };
  if (hit) return { hit, cell: attach && attach[2] < LAYERS ? attach : null, del: false, live: true };
  return { hit: null, cell: cellAt(sx, sy, pick.layer), del: false, live: true };
}
function placeAt([x, y, z]) {
  if (pick.kind === "flat") z = 0;
  if (at(x, y, z)) return;
  const orient = placedOrient(pick.kind, pick.block, pickOrient(pick), pick.view);
  state.pieces.push({ x, y, z, kind: pick.kind, block: pick.block, dir: orientModel(pick.kind, orient).dir, orient, profile: pick.profile, color: pick.color, welded: false });
  for (const p of state.pieces) delete p.waiting;
}
// Deleting is a shot from the figure at twice its pace, queued behind the last; the piece goes when it lands.
function deleteAt([x, y, z]) {
  const existing = at(x, y, z); if (!existing || shots.some((sh) => sh.piece === existing)) return;
  const from = [figure.x + 0.5, figure.y + 0.5, figure.z + 0.5], to = [x + 0.5, y + 0.5, z + 0.5];
  const now = performance.now(), travel = (Math.hypot(...to.map((v, k) => v - from[k])) / SHOT_SPEED) * 1000;
  const depart = Math.max(now, shotQueueEnd), arrive = depart + travel;
  shotQueueEnd = arrive;
  shots.push({ piece: existing, from, to, depart, arrive });
}
// The cells on a straight run from a to b at a's height: the longer axis steps one cell at a
// time and the other follows, so a drag lays a line of pieces.
function lineCells(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dy)), out = [];
  for (let i = 0; i <= n; i++) out.push([a[0] + Math.round((dx * i) / n || 0), a[1] + Math.round((dy * i) / n || 0), a[2]]);
  return out;
}

let drag = null;
const pointers = new Map(); let twoFinger = null;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointermove", (e) => {
  hoverInfo = targetInfo(e.clientX, e.clientY, drag ? drag.del : undefined);
  const p = pointers.get(e.pointerId); if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8 && twoFinger) twoFinger.moved = true;
  if (!drag) return;
  const end = cellAt(e.clientX, e.clientY, drag.start[2]);
  if (!end) return;
  const key = end.join(","); if (key === drag.last) return; drag.last = key;
  if (drag.del) { for (const c of lineCells(drag.start, end)) deleteAt(c); return; }
  state.pieces = drag.base.slice(); // relay the line from the snapshot so a shorter drag removes what a longer one laid
  for (const p of state.pieces) delete p.waiting;
  for (const c of lineCells(drag.start, end)) placeAt(c);
  save();
});
canvas.addEventListener("pointerleave", () => { if (hoverInfo) hoverInfo = { ...hoverInfo, live: false }; });
// A right-click deletes with any tool; a two-finger tap does the same on touch.
function deleteAtPoint(px, py) {
  const info = targetInfo(px, py, true);
  hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS;
  if (!info.hit) return;
  remember(); deleteAt(info.hit);
}
canvas.addEventListener("pointerdown", (e) => {
  if (e.button === 2) { deleteAtPoint(e.clientX, e.clientY); return; }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    if (drag && !drag.del) { undo(); }
    drag = null; twoFinger = { t: performance.now(), first: [...pointers.values()][0], moved: false };
    return;
  }
  const del = pick.tool === "delete", info = targetInfo(e.clientX, e.clientY, del), cell = info.cell;
  hoverInfo = { ...info, live: false }; flashUntil = performance.now() + FLASH_MS;
  if (!cell) return;
  remember();
  (del ? deleteAt : placeAt)(cell);
  if (!del) picker.remember();
  drag = { start: cell, base: state.pieces.slice(), last: cell.join(","), del };
  canvas.setPointerCapture(e.pointerId);
  save();
});
const endDrag = (e) => {
  pointers.delete(e.pointerId);
  if (twoFinger && !twoFinger.moved && performance.now() - twoFinger.t < 350 && e.type === "pointerup") { deleteAtPoint(twoFinger.first.x, twoFinger.first.y); twoFinger.moved = true; }
  if (pointers.size === 0) twoFinger = null;
  if (e.pointerType !== "mouse" && hoverInfo) hoverInfo = { ...hoverInfo, live: false };
  drag = null;
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

function setTool(tool) {
  pick.tool = tool;
  document.getElementById("btnDelete").classList.toggle("on", tool === "delete");
  canvas.style.cursor = tool === "delete" ? "not-allowed" : "";
}
document.getElementById("btnDelete").addEventListener("click", () => setTool(pick.tool === "delete" ? "build" : "delete"));

function rotate(quarters) { pick.view = (((pick.view + quarters) % 4) + 4) % 4; picker.refresh(); setCamera(); }
function setElevation(e) { pick.el = e; setCamera(); }
function tiltStep(dir) {
  const next = dir > 0 ? ELEVATIONS.find((e) => e > pick.el + 1e-6) : [...ELEVATIONS].reverse().find((e) => e < pick.el - 1e-6);
  if (next !== undefined) setElevation(next);
}
const toggleTilt = () => setElevation(pick.el === TILT_ELEVATION ? COMPASS_ELEVATION : TILT_ELEVATION);
const toggleBelow = () => setElevation(pick.el === BELOW_ELEVATION ? COMPASS_ELEVATION : BELOW_ELEVATION);
const camctl = createCameraControl(document.getElementById("cam"), {
  pose: () => view.rig.shown, north: () => rotate(-pick.view),
  rotate, tilt: tiltStep,
  dragStart() { const s = view.rig.shown; dragView = { az0: s.az, el0: s.el, az: s.az, el: s.el }; },
  drag({ dAz, dEl }) { if (!dragView) return; dragView.az = dragView.az0 + dAz; dragView.el = Math.max(ELEVATIONS[0], Math.min(ELEVATIONS[ELEVATIONS.length - 1], dragView.el0 + dEl)); setCamera({ animate: false }); },
  dragEnd() { if (!dragView) return; const { az, el } = dragView; dragView = null; pick.view = nearestCompass(az); pick.el = snapElevation(el, ELEVATIONS); picker.refresh(); setCamera(); },
});
// The control sits under the hint at the top right (which a narrow screen hides).
camctl.below(document.getElementById("hint"));

const picker = createPicker(document.getElementById("picker"), document.getElementById("buildWin"), pick, { controls: document.getElementById("pickctl"), onChange: (what) => { if (what === "window") placePanels(); } });
document.getElementById("btnRoof").addEventListener("click", (e) => { roofOff = !roofOff; e.currentTarget.classList.toggle("on", roofOff); dirty = true; });
undoButton.addEventListener("click", undo);
document.getElementById("btnMetal").addEventListener("click", () => { remember(); state.pool += 10; for (const p of state.pieces) delete p.waiting; figure.note = ""; save(); });
document.getElementById("btnClear").addEventListener("click", () => { remember(); state = { pieces: [], pool: 20 }; figure.mode = "IDLE"; figure.x = ANCHOR.x; figure.y = ANCHOR.y; figure.z = 0; figure.carrying = 0; figure.leg = null; shots.length = 0; save(); });
document.getElementById("btnMap").addEventListener("click", () => { location.href = "/"; });
document.getElementById("btnBelow").addEventListener("click", toggleBelow);

// The More menu: a popover above its button; it closes on a choice, a tap outside, or Escape.
const more = document.getElementById("btnMore"), menu = document.getElementById("menu");
let menuOpen = false;
function setMenu(on) { if (on && picker.windowOpen) { picker.setWindow(false); placePanels(); } menuOpen = on; menu.hidden = !on; more.classList.toggle("on", on); more.setAttribute("aria-expanded", String(on)); }
more.addEventListener("click", () => setMenu(!menuOpen));
menu.addEventListener("click", (e) => { if (e.target.closest(".row")) setMenu(false); });
addEventListener("pointerdown", (e) => {
  if (menuOpen && !menu.contains(e.target) && !more.contains(e.target)) setMenu(false);
  const win = document.getElementById("buildWin"), pickerEl = document.getElementById("picker");
  if (picker.windowOpen && !win.contains(e.target) && !document.getElementById("bwOptMenu")?.contains(e.target) && !pickerEl.contains(e.target)) { picker.setWindow(false); placePanels(); }
});
disablePageZoom();
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code;
  if (c === "Escape") { if (menuOpen) setMenu(false); else { picker.setWindow(false); placePanels(); } }
  if (c === "KeyO") document.getElementById("btnRoof").click();
  // Plan 42's keys turn the pick here: W and S pitch, A and D roll, Q and E yaw (R as E), Backquote resets.
  if (c === "KeyR") picker.turn("yaw", 1);
  if (c === "KeyA" || c === "KeyD") picker.turn("roll", c === "KeyD" ? 1 : -1);
  if (c === "KeyW" || c === "KeyS") picker.turn("pitch", c === "KeyW" ? 1 : -1);
  if (c === "Backquote") picker.resetOrient();
  if (c === "KeyF") picker.flip();
  if (c === "Comma" || c === "Period") picker.stepProfile(c === "Period" ? 1 : -1);
  if (c === "KeyZ") undo();
  if (c === "KeyX") setTool(pick.tool === "delete" ? "build" : "delete");
  // Q and E turn the pick here, as in the game's editor; the camera control turns the view.
  if (c === "KeyQ" || c === "KeyE") picker.rotate(c === "KeyE" ? 1 : -1);
  if (c === "KeyT") toggleTilt();
  if (c === "KeyB") toggleBelow();
  if (c === "Digit1" || c === "Digit2" || c === "Digit3") { pick.layer = Number(c.slice(5)) - 1; picker.refresh(); }
});
labelShortcuts();
function placePanels() {
  const bar = document.getElementById("bar"), pickerEl = document.getElementById("picker"), win = document.getElementById("buildWin"), ctl = document.getElementById("pickctl");
  const base = Math.max(bar.offsetHeight, (innerWidth < 600 ? 72 : 88) + 16), first = pickerEl.querySelector(".pk");
  // The row above the bar, the modifiers above the row over the current piece, the window above the row.
  pickerEl.style.bottom = `${base}px`; ctl.style.bottom = `${base + pickerEl.offsetHeight}px`; ctl.style.left = `${first ? first.getBoundingClientRect().left : 10}px`;
  win.style.bottom = `${base + pickerEl.offsetHeight + 4}px`; menu.style.bottom = `${bar.offsetHeight + 4}px`;
}
placePanels();
addEventListener("resize", () => { placePanels(); view.resize(); setCamera({ animate: false }); });

setCamera({ animate: false });
requestAnimationFrame(draw);

// For the test driver: screen position of a cell's centre on the current layer, the camera, the menu, the pieces and the shots.
window.__dbg = (x, y, z = pick.layer) => view.project(x + 0.5, y + 0.5, z);
window.__cam = () => { const s = view.rig.shown; return { az: s.az, el: s.el, animating: view.rig.animating, view: pick.view, pickEl: pick.el }; };
window.__menu = (on) => { setMenu(!!on); return menuOpen; };
window.__state = () => ({ pieces: state.pieces.map((p) => ({ x: p.x, y: p.y, z: p.z, kind: p.kind, dir: p.dir, orient: p.orient, profile: p.profile, welded: p.welded })), pool: state.pool, shots: shots.length, hover: hoverInfo && { ...hoverInfo, loop: hoverLoop.line.visible, box: hoverBox.line.visible }, figure: { x: figure.x, y: figure.y, z: figure.z, mode: figure.mode } });
window.__pick = (p) => { Object.assign(pick, p); picker.refresh(); return { ...pick }; };
window.__picker = (what, n = 1) => { if (what === "rotate") picker.rotate(n); if (what === "profile") picker.stepProfile(n); if (what === "window") picker.setWindow(!!n); return { kind: pick.kind, profile: pick.profile, dir: pick.dir, window: document.getElementById("buildWin").hidden ? 0 : document.querySelectorAll("#buildWin .bw-row, #buildWin .bw-grid .pk").length, controls: [...document.querySelectorAll("#pickctl button")].filter((b) => !b.hidden).map((b) => ({ id: b.id || b.getAttribute("aria-label"), on: b.classList.contains("on"), disabled: b.disabled })), ghost: ghostKey }; };
window.__camctl = () => { const r = document.getElementById("cam").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

// The build UI in system-ascii (plan 68, EX-6): the same frames, icon buttons and chips as the game.
dressAll([...BUILD_RULES, { sel: "#bar .ib", ib: "bare" }, { sel: ".ib.act:not(#bar .ib)", ib: "fit" }]);
