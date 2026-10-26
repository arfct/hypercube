// The surface builder: one player, a large grid, frames laid by tap and welded by the figure
// (plan 14), roof off and four compass views (plan 20). State lives in localStorage only.
import { Iso, C } from "./iso.js";

const N = 12, LAYERS = 3, ROOF_LIFT = 2.4;
const FIGURE_SPEED = 2, WELD_TIME = 0.4, FIGURE_RANGE = 10;
const ANCHOR = { x: -2.5, y: N / 2 - 0.5 };
const STORAGE_KEY = "exo.build";

const canvas = document.getElementById("site");
const iso = Iso(canvas, innerWidth, innerHeight, 44, 22, 26, 0, 0);
const status = document.getElementById("status");

const pick = { kind: "cube", profile: "straight", dir: "E", color: C.LAV, layer: 0, view: 0 };
let roofOff = false;
let state = load() || { pieces: [], pool: 20 };
const figure = { x: ANCHOR.x, y: ANCHOR.y, z: 0, mode: "IDLE", target: null, t: 0, carrying: 0 };

function load() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; } }
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
const key = (x, y, z) => `${x},${y},${z}`;
const at = (x, y, z) => state.pieces.find((p) => p.x === x && p.y === y && p.z === z);

// ---- compass views: the grid turns a quarter at a time; directions turn with it ----

const TURN = { N: "E", E: "S", S: "W", W: "N" };
function turnDir(dir, k) { for (let i = 0; i < k; i++) dir = dir.split("").map((c) => TURN[c]).join(""); return dir; }
function toView(x, y, k) { for (let i = 0; i < k; i++) [x, y] = [N - 1 - y, x]; return [x, y]; }
function fromView(x, y, k) { for (let i = 0; i < k; i++) [x, y] = [y, N - 1 - x]; return [x, y]; }
function toViewPoint(x, y, k) { for (let i = 0; i < k; i++) [x, y] = [N - y, x]; return [x, y]; }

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

let last = performance.now();
function draw(now) {
  requestAnimationFrame(draw);
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  stepFigure(dt);
  if (canvas.width !== Math.floor(innerWidth * Math.min(devicePixelRatio || 1, 2))) iso.size(innerWidth, innerHeight);
  const tw = Math.max(20, Math.min(56, (innerWidth - 80) / (2 * N + 6), (innerHeight - 160) / (N + 6)));
  iso.view(tw, tw / 2, tw * 0.6, innerWidth / 2 + 2 * tw, innerHeight / 2 - tw * 1.2);
  iso.clear();
  drawGround();
  const k = pick.view;
  for (const p of state.pieces) {
    const [vx, vy] = toView(p.x, p.y, k), dir = turnDir(p.dir, k);
    const frame = !p.welded || (roofOff && p.z === LAYERS - 1);
    const z = roofOff && p.z === LAYERS - 1 ? p.z + ROOF_LIFT : p.z;
    const color = p.welded ? p.color : C.FLAG;
    if (p.kind === "cube") iso.cube(vx, vy, z, color, frame);
    else iso[p.kind](vx, vy, z, dir, color, 1, frame, p.profile);
  }
  const [fx, fy] = toViewPoint(figure.x + 0.5, figure.y + 0.5, k), fz = figure.z;
  iso.box(fx - 0.3, fy - 0.3, fz + 0.1, 0.6, 0.6, 0.12, C.FLAG);
  if (figure.carrying) iso.box(fx - 0.15, fy - 0.15, fz + 0.22, 0.3, 0.3, 0.3, C.PEACH);
  const [ax, ay] = toViewPoint(ANCHOR.x + 0.5, ANCHOR.y + 0.5, k);
  iso.box(ax - 1, ay - 1, 0, 2, 2, 0.3, C.LAV);
  iso.flag(ax, ay, 0.3);
  iso.flush();
  drawStatus();
}

function drawGround() {
  const ctx = iso.ctx, k = pick.view;
  ctx.strokeStyle = C.GRID; ctx.lineWidth = 1;
  for (let i = 0; i <= N; i++) {
    const a = iso.P(i, 0, 0), b = iso.P(i, N, 0), c = iso.P(0, i, 0), d = iso.P(N, i, 0);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
  }
  const z = pick.layer;
  if (z > 0) iso.poly([iso.P(0, 0, z), iso.P(N, 0, z), iso.P(N, N, z), iso.P(0, N, z)], null, C.GRID, 1, [2, 4]);
  const labels = ["N", "E", "S", "W"], ctxLabel = (text, x, y) => { const p = iso.P(x, y, 0); ctx.fillStyle = C.DIM || "#8A8AA8"; ctx.font = '10px "IBM Plex Mono", monospace'; ctx.textAlign = "center"; ctx.fillText(text, p[0], p[1]); };
  ctxLabel(labels[(4 - k) % 4], N / 2, -0.8); ctxLabel(labels[(5 - k) % 4], N + 0.8, N / 2); ctxLabel(labels[(6 - k) % 4], N / 2, N + 1.2); ctxLabel(labels[(7 - k) % 4], -0.8, N / 2);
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
    `${pad("VIEW")}: ${["N", "E", "S", "W"][pick.view]}${roofOff ? "  ROOF OFF" : ""}`,
  ].join("\n");
}

// ---- input ----

function cellAt(sx, sy, z) {
  const o = iso.P(0, 0, 0), px = iso.P(1, 0, 0), halfTW = px[0] - o[0], halfTH = px[1] - o[1], zh = o[1] - iso.P(0, 0, 1)[1];
  const u = (sx - o[0]) / halfTW, v = (sy - o[1] + z * zh) / halfTH;
  const vx = Math.floor((u + v) / 2), vy = Math.floor((v - u) / 2);
  if (vx < 0 || vy < 0 || vx >= N || vy >= N) return null;
  return fromView(vx, vy, pick.view);
}

canvas.addEventListener("pointerdown", (e) => {
  const z = pick.layer, cell = cellAt(e.clientX, e.clientY, z);
  if (!cell) return;
  const [x, y] = cell, existing = at(x, y, z);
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

for (const [group, prop] of [["kinds", "kind"], ["profiles", "profile"], ["dirs", "dir"], ["colors", "color"], ["layers", "layer"], ["views", "view"]]) {
  const el = document.getElementById(group);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const v = b.dataset[prop]; pick[prop] = prop === "layer" || prop === "view" ? Number(v) : v;
    for (const o of el.querySelectorAll("button")) o.classList.toggle("on", o === b);
  });
}
document.getElementById("btnRoof").addEventListener("click", (e) => { roofOff = !roofOff; e.target.classList.toggle("on", roofOff); });
document.getElementById("btnMetal").addEventListener("click", () => { state.pool += 10; for (const p of state.pieces) delete p.waiting; figure.note = ""; save(); });
document.getElementById("btnClear").addEventListener("click", () => { state = { pieces: [], pool: 20 }; figure.mode = "IDLE"; figure.x = ANCHOR.x; figure.y = ANCHOR.y; figure.z = 0; figure.carrying = 0; save(); });
document.getElementById("btnMap").addEventListener("click", () => { location.href = "/"; });
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "r") document.getElementById("btnRoof").click();
  if (k === "q" || k === "e") { pick.view = (pick.view + (k === "e" ? 1 : 3)) % 4; const bs = document.querySelectorAll("#views button"); bs.forEach((b, i) => b.classList.toggle("on", i === pick.view)); }
  if ("123".includes(k) && k) { pick.layer = Number(k) - 1; document.querySelectorAll("#layers button").forEach((b, i) => b.classList.toggle("on", i === pick.layer)); }
});

requestAnimationFrame(draw);
