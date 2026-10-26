// The map client: draws the server's state with the page's renderer, sends orders and stick input.
import { Iso, C } from "./iso.js";
import { connect } from "./net.js";
import { planetAt, orePos, STAR_COLORS, HUB_RADIUS, CARGO_CAP } from "./sim/index.js";

const UNITS_PER_CELL = 4000;
const COCKPIT_TW = 120;
const TRAIL_LENGTH = 48;

const canvas = document.getElementById("map");
const iso = Iso(canvas, innerWidth, innerHeight, 24, 12, 13, 0, 0);
const ui = {
  catalog: document.getElementById("catalog"), ship: document.getElementById("ship"), awaylog: document.getElementById("awaylog"), toast: document.getElementById("toast"),
  build: document.getElementById("btnBuild"), scoop: document.getElementById("btnScoop"), haul: document.getElementById("btnHaul"), ret: document.getElementById("btnReturn"),
  pilot: document.getElementById("btnPilot"), zoom: document.getElementById("btnZoom"), builder: document.getElementById("btnBuilder"), stick: document.getElementById("stick"),
  gate: document.getElementById("gate"), gateForm: document.getElementById("gateForm"), nameInput: document.getElementById("nameInput"),
};

const worldId = (location.pathname.match(/^\/w\/([A-Za-z0-9_-]+)/) || [])[1] || "home";
let name = localStorage.getItem("exo.name") || "";
let state = null, receivedAt = 0, myShipId = null, selected = false, zoomed = false, tileWidth = 24;
let pilotOn = false, keys = { left: false, right: false, thrust: false };
let awayLines = [], toastTimer = 0;
const trails = new Map();

// ---- net ----

const net = connect(worldId, {
  onOpen() { if (name) net.send({ type: "hello", name }); if (pilotOn) setPilot(false); },
  onMessage(msg) {
    if (msg.type === "sync" || msg.type === "tick") {
      const grew = !state || state.log.length !== msg.state.log.length || state.log[state.log.length - 1] !== msg.state.log[msg.state.log.length - 1];
      state = msg.state; receivedAt = performance.now();
      if (grew || msg.type === "sync") showLog(state.log, msg.type === "sync");
    } else if (msg.type === "you") { myShipId = msg.ship; }
    else if (msg.type === "error") toast(msg.text);
  },
  onClose() { toast("LINK LOST, RECONNECTING"); },
});

function showLog(lines, loaded) {
  awayLines = lines.slice(-18);
  ui.awaylog.innerHTML = awayLines.map((l, i) => `<span class="${i >= awayLines.length - 4 ? "new" : ""}">${escape(l)}</span>`).join("\n");
  if (loaded) [ui.catalog, ui.ship, ui.awaylog].forEach((el) => el.classList.add("loaded"));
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

// ---- camera ----

function myShip() { return state && state.ships.find((s) => s.id === myShipId); }
function cell(v) { return v / UNITS_PER_CELL; }
function extent() { return Math.abs(state.sector.hub.x) * 1.04; }

function camera() {
  const W = innerWidth, H = innerHeight, me = myShip();
  if (zoomed && me) {
    const tw = COCKPIT_TW, th = tw / 2, zh = tw * 0.55, p = predicted(me);
    const sx = (cell(p.x) - cell(p.y)) * tw / 2, sy = (cell(p.x) + cell(p.y)) * th / 2;
    iso.view(tw, th, zh, W / 2 - sx, H / 2 - sy);
    return tw;
  }
  const E = cell(extent());
  const tw = Math.max(4, Math.min((W / 2 - 24) / E, (H - 120) / E));
  iso.view(tw, tw / 2, tw * 0.55, W / 2, H / 2 - 10);
  return tw;
}

function predicted(ship) {
  if (!state || ship.landed) return ship;
  const dt = Math.min((performance.now() - receivedAt) / 1000, 0.25);
  return { x: ship.x + ship.vx * dt, y: ship.y + ship.vy * dt };
}

// ---- drawing ----

function draw() {
  requestAnimationFrame(draw);
  if (!state) return;
  if (canvas.width !== Math.floor(innerWidth * Math.min(devicePixelRatio || 1, 2))) iso.size(innerWidth, innerHeight);
  const tw = (tileWidth = camera()), { sector, t } = state, me = myShip();
  const now = t + Math.min((performance.now() - receivedAt) / 1000, 0.25);
  iso.clear();
  if (zoomed) gridAround(me, tw);
  for (const p of sector.planets) {
    const r = cell(p.orbit);
    iso.path([iso.P(-r, -r, 0), iso.P(r, -r, 0), iso.P(r, r, 0), iso.P(-r, r, 0)], C.CYAN, 1);
  }
  const star = sector.star;
  iso.body(0, 0, 0, bodySide(star.radius, tw), C.FLAG);
  const hub = sector.hub, hubSide = Math.max(cell(HUB_RADIUS) * 1.4, 22 / tw);
  iso.cube(cell(hub.x) - hubSide / 2, cell(hub.y) - hubSide / 2, 0, C.LAV, false, hubSide);
  iso.flag(cell(hub.x), cell(hub.y), hubSide);
  const targetId = me && me.order && me.order.target;
  for (const p of sector.planets) {
    const { pos } = planetAt(p, now), side = bodySide(p.radius, tw), cx = cell(pos.x), cy = cell(pos.y);
    iso.body(cx, cy, 0, side, p.explored ? C.LAV : C.PINK, p.ring);
    if (p.extractor) {
      const s = Math.max(10 / tw, 0.06), ox = cx + side * 0.75, oy = cy + side * 0.75;
      iso.cube(ox, oy, 0, C.CYAN, false, s);
      iso.flag(ox + s / 2, oy + s / 2, s);
    }
    if (p.id === targetId) marker(cx, cy, side * 0.9 + 6 / tw, [4, 3]);
    label(p.name, cx, cy, side * 1.75, p.explored ? C.LAV : C.PINK);
  }
  for (const o of state.ore) {
    const at = orePos(state, o, now); if (!at) continue;
    const s = Math.max(6 / tw, 0.035);
    iso.cube(cell(at.pos.x) - s / 2, cell(at.pos.y) - s / 2, 0, C.PEACH, false, s);
  }
  for (const ship of state.ships) {
    const p = predicted(ship), cx = cell(p.x), cy = cell(p.y), s = zoomed ? 0.1 : Math.min(0.45, 6.5 / tw);
    rememberTrail(ship, cx, cy);
    const tr = trails.get(ship.id);
    if (tr && tr.length > 1) iso.trail(tr.map(([x, y]) => iso.P(x, y, 0.02)), ship.id === myShipId ? C.CYAN : C.GRID);
    const len = s * 6;
    iso.ship(cx - len / 2, cy - s * 1.5, 0, s);
    const hx = Math.cos(ship.heading) * len * 0.9, hy = Math.sin(ship.heading) * len * 0.9;
    iso.add(cx + cy + 50, () => {
      iso.poly([iso.P(cx, cy, s * 1.5), iso.P(cx + hx, cy + hy, s * 1.5)], null, ship.id === myShipId ? C.CYAN : C.LAV, 1);
      if (ship.thrust > 0) iso.poly([iso.P(cx, cy, s * 1.5), iso.P(cx - hx * ship.thrust * 0.8, cy - hy * ship.thrust * 0.8, s * 1.5)], null, C.PEACH, 2);
    });
    if (ship.id === myShipId && selected) marker(cx, cy, len * 0.8, [4, 3]);
    label(ship.name + (ship.online ? "" : " (AWAY)"), cx, cy, s * 3.5, ship.id === myShipId ? C.CYAN : C.LAV);
  }
  iso.flush();
  drawTelemetry(me);
}

function bodySide(radius, tw) { return Math.max((cell(radius) * 2) / Math.sqrt(3), 26 / tw); }

function marker(cx, cy, half, dash) {
  iso.add(cx + cy - 1, () => iso.poly([iso.P(cx - half, cy - half, 0), iso.P(cx + half, cy - half, 0), iso.P(cx + half, cy + half, 0), iso.P(cx - half, cy + half, 0)], null, C.FLAG, 1, dash));
}

function label(text, cx, cy, z, color) {
  iso.add(cx + cy + 60, () => {
    const p = iso.P(cx, cy, z), ctx = iso.ctx;
    ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace'; ctx.fillStyle = color; ctx.textAlign = "center";
    ctx.fillText(text.toUpperCase(), p[0], p[1] - 6);
  });
}

function gridAround(me, tw) {
  if (!me) return;
  const ctx = iso.ctx, n = Math.ceil(innerWidth / tw) + 2, p = predicted(me), cx = Math.round(cell(p.x)), cy = Math.round(cell(p.y));
  ctx.strokeStyle = C.GRID; ctx.lineWidth = 1;
  for (let i = -n; i <= n; i++) {
    const a = iso.P(cx + i, cy - n, 0), b = iso.P(cx + i, cy + n, 0), c = iso.P(cx - n, cy + i, 0), d = iso.P(cx + n, cy + i, 0);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
  }
}

function rememberTrail(ship, cx, cy) {
  let tr = trails.get(ship.id);
  if (!tr) trails.set(ship.id, (tr = []));
  const last = tr[tr.length - 1];
  if (!last || Math.hypot(last[0] - cx, last[1] - cy) > 0.05) { tr.push([cx, cy]); if (tr.length > TRAIL_LENGTH) tr.shift(); }
}

// ---- telemetry, Landroid's catalog format ----

function drawTelemetry(me) {
  const { sector } = state, pad = (k) => k.padStart(7);
  const lines = [`${pad("STAR")}: ${sector.name}`, `${pad("CLASS")}: ${sector.star.cls}`, `${pad("RADIUS")}: ${sector.star.radius | 0}`, `${pad("MASS")}: ${sector.star.mass.toExponential(2)}`, `${pad("BODIES")}: ${sector.planets.filter((p) => p.explored).length} / ${sector.planets.length}`, `${pad("HUB")}: ${sector.hub.pile} ORE`];
  for (const p of sector.planets.filter((p) => p.explored)) {
    lines.push("", `${pad("BODY")}: ${p.name}`, `${pad("TYPE")}: ${p.type}`, `${pad("ATMO")}: ${p.atmo}`, `${pad("FAUNA")}: ${p.fauna}`, `${pad("FLORA")}: ${p.flora}`, `${pad("RICH")}: ${p.richness}${p.extractor ? "  EXTRACTOR" : ""}`);
  }
  ui.catalog.textContent = lines.join("\n");
  if (!me) { ui.ship.textContent = name ? "SHIP: DOCKING..." : "SHIP: NONE"; return; }
  const s = [];
  if (me.order) s.push("---- AUTOPILOT ENGAGED ----", `${pad("TGT")}: ${targetName(me.order)}`, `${pad("EXE")}: ${me.order.exe}`, "");
  if (me.pilot) s.push("---- PILOT ----", "");
  const nearest = nearestBody(me);
  if (me.landed === "hub") s.push(`${pad("DOCK")}: HUB`);
  else if (me.landed) s.push(`${pad("LND")}: ${planetName(me.landed)}`);
  else if (nearest && nearest.alt < 10000) s.push(`${pad("ALT")}: ${nearest.alt | 0} (${nearest.name})`);
  s.push(`${pad("THR")}: ${(me.thrust * 100) | 0}%`, `${pad("HDG")}: ${(((me.heading * 180) / Math.PI + 360) % 360) | 0}`, `${pad("POS")}: ${me.x.toFixed(0).padStart(7)}, ${me.y.toFixed(0).padStart(7)}`, `${pad("VEL")}: ${Math.hypot(me.vx, me.vy) | 0}`, `${pad("CARGO")}: ${me.cargo} / ${CARGO_CAP} ORE`, `${pad("SHIP")}: ${me.name}`);
  ui.ship.textContent = s.join("\n");
  const atPlanet = me.landed && me.landed !== "hub" ? state.sector.planets.find((p) => p.id === me.landed) : null;
  ui.build.disabled = !(atPlanet && !atPlanet.extractor) || pilotOn;
  ui.scoop.disabled = !(nearest && nearest.id !== "hub" && state.ore.some((o) => o.planet === nearest.id)) || pilotOn;
  ui.haul.disabled = pilotOn; ui.ret.disabled = pilotOn;
}

function planetName(id) { const p = state.sector.planets.find((p) => p.id === id); return p ? p.name : id; }
function targetName(order) { return order.target ? planetName(order.target) : "HUB"; }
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
  const now = state.t, hits = [];
  for (const ship of state.ships) { const p = predicted(ship), q = iso.P(cell(p.x), cell(p.y), 0.2); hits.push({ kind: "ship", id: ship.id, d: Math.hypot(q[0] - px, q[1] - py), r: 18 }); }
  for (const o of state.ore) { const at = orePos(state, o, now); if (!at) continue; const q = iso.P(cell(at.pos.x), cell(at.pos.y), 0); hits.push({ kind: "ore", id: o.planet, d: Math.hypot(q[0] - px, q[1] - py), r: 12 }); }
  for (const p of state.sector.planets) { const { pos } = planetAt(p, now), side = bodySide(p.radius, tileWidth), q = iso.P(cell(pos.x), cell(pos.y), side * 0.8); hits.push({ kind: "planet", id: p.id, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(16, side * tileWidth * 0.6) }); }
  const q = iso.P(cell(state.sector.hub.x), cell(state.sector.hub.y), 0.3); hits.push({ kind: "hub", id: "hub", d: Math.hypot(q[0] - px, q[1] - py), r: 18 });
  const inRange = hits.filter((h) => h.d < h.r).sort((a, b) => a.d - b.d);
  return inRange[0] || null;
}

canvas.addEventListener("pointerdown", (e) => {
  if (pilotOn) return;
  const hit = pick(e.clientX, e.clientY);
  if (!hit) { selected = false; return; }
  if (hit.kind === "ship") { selected = hit.id === myShipId; if (!selected) toast("NOT YOUR SHIP"); return; }
  if (!selected) { toast("CLICK YOUR SHIP FIRST"); return; }
  if (hit.kind === "planet") net.send({ type: "order", kind: "go", target: hit.id });
  else if (hit.kind === "ore") net.send({ type: "order", kind: "scoop", target: hit.id });
  else if (hit.kind === "hub") net.send({ type: "order", kind: "haul" });
});

ui.build.addEventListener("click", () => { const me = myShip(); if (me && me.landed && me.landed !== "hub") net.send({ type: "order", kind: "build", target: me.landed }); });
ui.scoop.addEventListener("click", () => { const me = myShip(); const n = me && nearestBody(me); if (n && n.id !== "hub") net.send({ type: "order", kind: "scoop", target: n.id }); });
ui.haul.addEventListener("click", () => net.send({ type: "order", kind: "haul" }));
ui.ret.addEventListener("click", () => net.send({ type: "order", kind: "return" }));
ui.zoom.addEventListener("click", () => setZoom(!zoomed));
ui.pilot.addEventListener("click", () => setPilot(!pilotOn));
ui.builder.addEventListener("click", () => { location.href = "/build.html"; });

function setZoom(on) { zoomed = on; ui.zoom.classList.toggle("on", on); }
function setPilot(on) {
  pilotOn = on; ui.pilot.classList.toggle("on", on); ui.stick.classList.toggle("on", on);
  if (on) { setZoom(true); selected = true; }
  keys = { left: false, right: false, thrust: false };
  net.send({ type: "pilot", on, turn: 0, thrust: 0 });
}

const KEYMAP = { a: "left", arrowleft: "left", d: "right", arrowright: "right", w: "thrust", arrowup: "thrust", " ": "thrust" };
addEventListener("keydown", (e) => {
  if (e.target === ui.nameInput) return;
  const k = KEYMAP[e.key.toLowerCase()];
  if (k) { e.preventDefault(); if (!pilotOn) setPilot(true); if (!keys[k]) { keys[k] = true; sendStick(); } }
  if (e.key === "Escape" && pilotOn) setPilot(false);
  if (e.key.toLowerCase() === "z") setZoom(!zoomed);
});
addEventListener("keyup", (e) => { const k = KEYMAP[e.key.toLowerCase()]; if (k && keys[k]) { keys[k] = false; sendStick(); } });
for (const b of ui.stick.querySelectorAll("button")) {
  const k = b.dataset.k;
  const down = (e) => { e.preventDefault(); keys[k] = true; sendStick(); };
  const up = (e) => { e.preventDefault(); keys[k] = false; sendStick(); };
  b.addEventListener("pointerdown", down); b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
}
function sendStick() { if (pilotOn) net.send({ type: "pilot", on: true, turn: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), thrust: keys.thrust ? 1 : 0 }); }
setInterval(() => { if (pilotOn) sendStick(); }, 500);

addEventListener("resize", () => iso.size(innerWidth, innerHeight));
draw();

// Screen positions for the test driver (scripts/two-tabs.mjs); not used by the game.
window.__dbg = (what) => {
  if (!state) return null;
  if (what === "me") { const me = myShip(); return me ? iso.P(cell(me.x), cell(me.y), 0.2) : null; }
  if (what === "ships") return state.ships.map((s) => `${s.name}:${s.landed || "flying"}:${s.order ? s.order.kind : "-"}:${s.pilot ? "pilot" : ""}`).join(",");
  const p = state.sector.planets.find((p) => p.id === what); if (!p) return null;
  const { pos } = planetAt(p, state.t); return iso.P(cell(pos.x), cell(pos.y), bodySide(p.radius, tileWidth) * 0.8);
};
