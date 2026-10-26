// The surface builder: one player, a large grid, frames laid by tap and welded by the figure
// (plan 14), roof off, quarter turns and a tilt (plan 20). State lives in localStorage only.
// Drawn with the Three.js renderer in render/: the station is rebuilt when a piece changes,
// the camera orbits a quarter at a time in a short tween, and taps snap on the 3 x 3 subgrid (plan 21).
import { labelShortcuts } from "./keys.js";
import { createView, C, compassAzimuth, COMPASS_ELEVATION, TILT_ELEVATION, TURN_MS } from "./render/index.js";

const N = 12, LAYERS = 3, ROOF_LIFT = 2.4;
const FIGURE_SPEED = 2, WELD_TIME = 0.4, FIGURE_RANGE = 10;
const ANCHOR = { x: -2.5, y: N / 2 - 0.5 };
const STORAGE_KEY = "exo.build";
const SNAP = 1 / 3;

const canvas = document.getElementById("site");
const view = createView(canvas, document.getElementById("labels"));
const status = document.getElementById("status");

const pick = { kind: "cube", profile: "straight", dir: "E", color: C.LAV, layer: 0, view: 0, tilted: false };
let roofOff = false, dirty = true, hover = null;
let state = load() || { pieces: [], pool: 20 };
// Undo: snapshots of the state before each tap, refill and clear, UNDO_DEPTH deep.
const UNDO_DEPTH = 50, history = [];
const undoButton = document.getElementById("btnUndo");
function remember() { history.push(JSON.stringify(state)); if (history.length > UNDO_DEPTH) history.shift(); undoButton.disabled = false; }
function undo() {
  const snap = history.pop(); if (!snap) return;
  state = JSON.parse(snap); undoButton.disabled = history.length === 0;
  // The figure's load came from the pool the snapshot restores, so it goes home empty without a refund.
  if (figure.mode === "GOING" || figure.mode === "WORKING") { figure.mode = "RETURN"; figure.carrying = 0; }
  figure.target = null; figure.note = "";
  save();
}
const figure = { x: ANCHOR.x, y: ANCHOR.y, z: 0, mode: "IDLE", target: null, t: 0, carrying: 0 };

function load() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; } }
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); dirty = true; }
const at = (x, y, z) => state.pieces.find((p) => p.x === x && p.y === y && p.z === z);

// ---- the scene: ground lattice, layer outline, the station, the figure, the pad ----

const ground = view.lattice({ cx: N / 2, cy: N / 2, n: N / 2, step: 1, opacity: 1 });
const sub = view.subcell();
const layerOutline = view.square(C.GRID, true);
const station = view.station();
const figureBody = view.station(), figureLoad = view.station();
figureBody.set([{ kind: "box", x: -0.3, y: -0.3, z: 0.1, w: 0.6, d: 0.6, h: 0.12, color: C.FLAG }]);
figureLoad.set([{ kind: "box", x: -0.15, y: -0.15, z: 0.22, w: 0.3, d: 0.3, h: 0.3, color: C.PEACH }]);
const pad = view.station();
pad.set([{ kind: "box", x: ANCHOR.x - 0.5, y: ANCHOR.y - 0.5, z: 0, w: 2, d: 2, h: 0.3, color: C.LAV }]);
const padFlag = view.flag(); padFlag.place(ANCHOR.x + 0.5, ANCHOR.y + 0.5, 0.3, 0.9);
const compass = ["N", "E", "S", "W"].map(() => view.label(C.DIM));
const COMPASS_AT = [[N / 2, -0.8], [N + 0.8, N / 2], [N / 2, N + 1.2], [-0.8, N / 2]];

function setCamera({ animate = true } = {}) {
  const aspect = view.width / view.height, halfW = (N / Math.SQRT2) * 1.12;
  view.rig.set({ centre: { x: N / 2, y: N / 2, z: 1.2 }, az: compassAzimuth(pick.view), el: pick.tilted ? TILT_ELEVATION : COMPASS_ELEVATION, halfH: Math.max(9.5, halfW / aspect), ortho: true }, { animate, ms: TURN_MS });
}

// ---- the figure, Bolo's builder with a jetpack: IDLE, GOING, WORKING, RETURN ----

function stepFigure(dt) {
  const home = ANCHOR;
  if (figure.mode === "IDLE") {
    const frame = state.pieces.find((p) => !p.welded && !p.waiting);
    if (!frame) return;
    if (state.pool <= 0) { figure.note = "NO METAL"; return; }
    if (Math.hypot(frame.x - home.x, frame.y - home.y) > FIGURE_RANGE) { frame.waiting = true; figure.note = "OUT OF RANGE"; return; }
    state.pool--; figure.carrying = 1; figure.target = frame; figure.mode = "GOING"; figure.note = "";
    return;
  }
  const dest = figure.mode === "RETURN" ? { x: home.x, y: home.y, z: 0 } : { x: figure.target.x, y: figure.target.y, z: figure.target.z + 1 };
  if (figure.mode === "WORKING") {
    if (!state.pieces.includes(figure.target)) { state.pool++; figure.carrying = 0; figure.mode = "RETURN"; return; }
    figure.t -= dt;
    if (figure.t <= 0) { figure.target.welded = true; figure.carrying = 0; figure.mode = "RETURN"; save(); }
    return;
  }
  const dx = dest.x - figure.x, dy = dest.y - figure.y, dz = dest.z - figure.z, d = Math.hypot(dx, dy, dz), move = FIGURE_SPEED * dt;
  if (d <= move) {
    figure.x = dest.x; figure.y = dest.y; figure.z = dest.z;
    if (figure.mode === "GOING") {
      if (!state.pieces.includes(figure.target)) { state.pool++; figure.carrying = 0; figure.mode = "RETURN"; }
      else { figure.mode = "WORKING"; figure.t = WELD_TIME; }
    } else figure.mode = "IDLE";
    return;
  }
  figure.x += (dx / d) * move; figure.y += (dy / d) * move; figure.z += (dz / d) * move;
}

// ---- drawing ----

function rebuild() {
  station.set(state.pieces.map((p) => {
    const frame = !p.welded || (roofOff && p.z === LAYERS - 1);
    const z = roofOff && p.z === LAYERS - 1 ? p.z + ROOF_LIFT : p.z;
    return { kind: p.kind === "cube" ? "box" : p.kind, dir: p.dir, profile: p.profile, x: p.x, y: p.y, z, w: 1, d: 1, h: 1, color: p.welded ? p.color : C.FLAG, frame };
  }));
  dirty = false;
}

let last = performance.now();
function draw(now) {
  requestAnimationFrame(draw);
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  stepFigure(dt);
  if (dirty) rebuild();
  figureBody.group.position.set(figure.x + 0.5, figure.y + 0.5, figure.z);
  figureLoad.group.position.copy(figureBody.group.position); figureLoad.group.visible = !!figure.carrying;
  layerOutline.show(pick.layer > 0); layerOutline.place(N / 2, N / 2, pick.layer, N / 2);
  sub.show(!!hover); if (hover) sub.place(hover[0], hover[1], pick.layer);
  view.render(now, { x: N / 2, y: N / 2, z: 0 });
  compass.forEach((l, i) => l.place(COMPASS_AT[i][0], COMPASS_AT[i][1], 0, "NESW"[i]));
  drawStatus();
}

function drawStatus() {
  const pad = (s) => s.padStart(7);
  const frames = state.pieces.filter((p) => !p.welded).length, welded = state.pieces.length - frames;
  status.textContent = [
    `${pad("FIGURE")}: ${figure.mode}${figure.note ? " (" + figure.note + ")" : ""}`,
    `${pad("POOL")}: ${state.pool} METAL`,
    `${pad("FRAMES")}: ${frames}`,
    `${pad("WELDED")}: ${welded}`,
    `${pad("PIECE")}: ${pick.kind}${pick.kind === "cube" ? "" : " " + pick.profile + " " + pick.dir}`,
    `${pad("LAYER")}: ${pick.layer + 1}`,
    `${pad("VIEW")}: ${["N", "E", "S", "W"][pick.view]}${pick.tilted ? " TILT" : ""}${roofOff ? "  ROOF OFF" : ""}`,
  ].join("\n");
}

// ---- input ----

// The tapped point on the layer's plane, snapped to the 3 x 3 subgrid; v0 places whole cells, so
// the cell is the floor of it.
function cellAt(sx, sy, z) {
  const p = view.pickPlane(sx, sy, z);
  if (!p) return null;
  const x = Math.floor(p.x / SNAP) * SNAP, y = Math.floor(p.y / SNAP) * SNAP;
  if (x < 0 || y < 0 || x >= N || y >= N) return null;
  return [Math.floor(x), Math.floor(y)];
}

canvas.addEventListener("pointermove", (e) => { hover = cellAt(e.clientX, e.clientY, pick.layer); });
canvas.addEventListener("pointerleave", () => { hover = null; });
canvas.addEventListener("pointerdown", (e) => {
  const z = pick.layer, cell = cellAt(e.clientX, e.clientY, z);
  if (!cell) return;
  const [x, y] = cell, existing = at(x, y, z);
  remember();
  if (existing) {
    state.pieces = state.pieces.filter((p) => p !== existing);
    if (existing.welded) state.pool++;
    if (figure.target === existing && figure.mode === "GOING") { figure.mode = "RETURN"; state.pool++; figure.carrying = 0; }
  } else {
    const dir = pick.kind === "cube" ? "" : pick.kind === "slope" ? pick.dir[0] : cornerDir(pick.dir);
    state.pieces.push({ x, y, z, kind: pick.kind, dir, profile: pick.profile, color: pick.color, welded: false });
    for (const p of state.pieces) delete p.waiting;
  }
  save();
});

// Corners take two low sides; the chosen compass point names the first and the next clockwise.
function cornerDir(d) { return { N: "NE", E: "SE", S: "SW", W: "NW" }[d]; }

function rotate(quarters) { pick.view = (((pick.view + quarters) % 4) + 4) % 4; setCamera(); }
function setTilt(on) { pick.tilted = on; document.getElementById("btnTilt").classList.toggle("on", on); setCamera(); }

for (const [group, prop] of [["kinds", "kind"], ["profiles", "profile"], ["dirs", "dir"], ["colors", "color"], ["layers", "layer"]]) {
  const el = document.getElementById(group);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const v = b.dataset[prop];
    pick[prop] = prop === "layer" ? Number(v) : v;
    for (const o of el.querySelectorAll("button")) o.classList.toggle("on", o === b);
  });
}
document.getElementById("btnLeft").addEventListener("click", () => rotate(-1));
document.getElementById("btnRight").addEventListener("click", () => rotate(1));
document.getElementById("btnTilt").addEventListener("click", () => setTilt(!pick.tilted));
document.getElementById("btnRoof").addEventListener("click", (e) => { roofOff = !roofOff; e.currentTarget.classList.toggle("on", roofOff); dirty = true; });
undoButton.addEventListener("click", undo);
document.getElementById("btnMetal").addEventListener("click", () => { remember(); state.pool += 10; for (const p of state.pieces) delete p.waiting; figure.note = ""; save(); });
document.getElementById("btnClear").addEventListener("click", () => { remember(); state = { pieces: [], pool: 20 }; figure.mode = "IDLE"; figure.x = ANCHOR.x; figure.y = ANCHOR.y; figure.z = 0; figure.carrying = 0; save(); });
document.getElementById("btnMap").addEventListener("click", () => { location.href = "/"; });

// The More menu: a popover above its button; it closes on a choice, a tap outside, or Escape.
const more = document.getElementById("btnMore"), menu = document.getElementById("menu");
let menuOpen = false;
function setMenu(on) { menuOpen = on; menu.hidden = !on; more.classList.toggle("on", on); more.setAttribute("aria-expanded", String(on)); }
more.addEventListener("click", () => setMenu(!menuOpen));
menu.addEventListener("click", (e) => { if (e.target.closest(".row")) setMenu(false); });
addEventListener("pointerdown", (e) => { if (menuOpen && !menu.contains(e.target) && !more.contains(e.target)) setMenu(false); });
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code;
  if (c === "Escape") setMenu(false);
  if (c === "KeyR") document.getElementById("btnRoof").click();
  if (c === "KeyZ") undo();
  if (c === "KeyQ" || c === "KeyE") rotate(c === "KeyE" ? 1 : -1);
  if (c === "KeyT") setTilt(!pick.tilted);
  if (c === "Digit1" || c === "Digit2" || c === "Digit3") { pick.layer = Number(c.slice(5)) - 1; document.querySelectorAll("#layers button").forEach((b, i) => b.classList.toggle("on", i === pick.layer)); }
});
labelShortcuts();
function placePanels() { const bar = document.getElementById("bar"), picker = document.getElementById("picker"); picker.style.bottom = `${bar.offsetHeight}px`; menu.style.bottom = `${bar.offsetHeight + picker.offsetHeight + 4}px`; }
placePanels();
addEventListener("resize", () => { placePanels(); view.resize(); setCamera({ animate: false }); });

setCamera({ animate: false });
requestAnimationFrame(draw);

// For the test driver: screen position of a cell's centre on the current layer.
window.__dbg = (x, y) => view.project(x + 0.5, y + 0.5, pick.layer);
window.__cam = () => { const s = view.rig.shown; return { az: s.az, el: s.el, animating: view.rig.animating, view: pick.view }; };
window.__menu = (on) => { setMenu(!!on); return menuOpen; };
