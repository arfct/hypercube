// The map client: draws the server's state with the Three.js renderer in render/, sends orders
// and stick input. Static things (orbits, the hub, the ship model, the bench station) are built
// once; a frame moves objects, steps the camera and renders.
import { createView, C, compassAzimuth, nearestCompass, COMPASS_ELEVATION, BELOW_ELEVATION, PILOT_ELEVATION } from "./render/index.js";
import { connect } from "./net.js";
import { planetAt, orePos, HUB_RADIUS, CARGO_CAP } from "./sim/index.js";

const UNITS_PER_CELL = 4000;
const PILOT_HALF_HEIGHT = 4;
const TRAIL_LENGTH = 48;
const SHIP_SCALE = 0.1;

const canvas = document.getElementById("map");
const view = createView(canvas, document.getElementById("labels"));
const ui = {
  catalog: document.getElementById("catalog"), ship: document.getElementById("ship"), awaylog: document.getElementById("awaylog"), toast: document.getElementById("toast"),
  build: document.getElementById("btnBuild"), scoop: document.getElementById("btnScoop"), haul: document.getElementById("btnHaul"), ret: document.getElementById("btnReturn"),
  pilot: document.getElementById("btnPilot"), zoom: document.getElementById("btnZoom"), builder: document.getElementById("btnBuilder"), stick: document.getElementById("stick"),
  views: document.getElementById("views"), below: document.getElementById("btnBelow"),
  gate: document.getElementById("gate"), gateForm: document.getElementById("gateForm"), nameInput: document.getElementById("nameInput"),
};

const worldId = (location.pathname.match(/^\/w\/([A-Za-z0-9_-]+)/) || [])[1] || "home";
let name = localStorage.getItem("exo.name") || "";
let state = null, receivedAt = 0, myShipId = null, selected = false, zoomed = false;
let pilotOn = false, keys = { left: false, right: false, thrust: false };
let awayLines = [], toastTimer = 0;
let compass = 0, below = false, zoomFactor = 1;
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
      if (first) { buildSector(); setCompass(0); }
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

// ---- the scene ----

function myShip() { return state && state.ships.find((s) => s.id === myShipId); }
function cell(v) { return v / UNITS_PER_CELL; }
function extent() { return cell(Math.abs(state.sector.hub.x)) * 1.04; }

const sceneObjects = { orbits: [], planets: new Map(), ore: new Map(), ships: new Map() };
let ground = null, sub = null, star = null, hub = null, hubFlag = null, shipPieces = null;

function buildSector() {
  const { sector } = state, E = extent();
  for (const p of sector.planets) { const sq = view.square(C.CYAN); sq.place(0, 0, 0, cell(p.orbit)); sceneObjects.orbits.push(sq); }
  ground = view.lattice({ cx: 0, cy: 0, n: Math.ceil(E), step: 1, opacity: 0.8 });
  ground.line.userData.radius = E * 4;
  sub = view.subcell();
  star = view.body(C.FLAG);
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
  o = { station: view.station(), heading: view.polyline(mine ? C.CYAN : C.LAV, 2), thrust: view.polyline(C.PEACH, 2), trail: view.polyline(mine ? C.CYAN : C.GRID, TRAIL_LENGTH, true), marker: view.square(C.FLAG, true), label: view.label(mine ? C.CYAN : C.LAV), mine };
  o.station.set(shipPieces);
  sceneObjects.ships.set(ship.id, o);
  return o;
}
function planetObjects(p) {
  let o = sceneObjects.planets.get(p.id);
  if (o && o.explored === p.explored) return o;
  if (o) { o.body.remove(); o.label.remove(); } else o = { marker: view.square(C.FLAG, true), extractor: null, flag: null };
  o.explored = p.explored;
  o.body = view.body(p.explored ? C.LAV : C.PINK, p.ring);
  o.label = view.label(p.explored ? C.LAV : C.PINK);
  sceneObjects.planets.set(p.id, o);
  return o;
}
function oreObjects(id) {
  let o = sceneObjects.ore.get(id);
  if (!o) { o = view.station(); o.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.PEACH }]); sceneObjects.ore.set(id, o); }
  o.seen = true;
  return o;
}

// ---- camera ----

function predicted(ship) {
  if (!state || ship.landed) return ship;
  const dt = Math.min((performance.now() - receivedAt) / 1000, 0.25);
  return { x: ship.x + ship.vx * dt, y: ship.y + ship.vy * dt };
}
function compassPose() {
  const E = extent(), aspect = view.width / view.height;
  return { centre: { x: 0, y: 0, z: 0 }, az: compassAzimuth(compass), el: below ? BELOW_ELEVATION : COMPASS_ELEVATION, halfH: Math.max(E * 0.8, (E * 1.47) / aspect) * zoomFactor, ortho: true };
}
function pilotPose(me) {
  const p = predicted(me);
  return { centre: { x: cell(p.x), y: cell(p.y), z: 0 }, az: (me.heading * 180) / Math.PI + 180, el: PILOT_ELEVATION, halfH: PILOT_HALF_HEIGHT, ortho: false };
}
function following() { return zoomed && myShip(); }
function setCompass(k, { animate = true } = {}) {
  compass = ((k % 4) + 4) % 4;
  for (const b of ui.views.querySelectorAll("button")) b.classList.toggle("on", Number(b.dataset.view) === compass);
  if (!following() && state) view.rig.set(compassPose(), { animate });
}
function setBelow(on) { below = on; ui.below.classList.toggle("on", on); if (!following() && state) view.rig.set(compassPose()); }
function setZoom(on) {
  zoomed = on; ui.zoom.classList.toggle("on", on);
  const me = myShip(); if (!state) return;
  if (on && me) view.rig.set(pilotPose(me));
  else { if (me) compass = nearestCompass((me.heading * 180) / Math.PI + 180); setCompass(compass); }
}

// ---- drawing ----

function draw(now) {
  requestAnimationFrame(draw);
  if (!state || !ground) return;
  const { sector, t } = state, me = myShip();
  const sim = t + Math.min((performance.now() - receivedAt) / 1000, 0.25);
  if (following()) view.rig.follow(pilotPose(me).centre, (me.heading * 180) / Math.PI + 180);
  const wpp = view.worldPerPixel, minPx = (px) => px * wpp;
  star.place(0, 0, 0, bodySide(sector.star.radius, wpp));
  const hubSide = Math.max(cell(HUB_RADIUS) * 1.4, minPx(22));
  hub.group.position.set(cell(sector.hub.x), cell(sector.hub.y), 0); hub.group.scale.setScalar(hubSide);
  hubFlag.place(cell(sector.hub.x), cell(sector.hub.y), hubSide, minPx(18));
  const targetId = me && me.order && me.order.target;
  for (const p of sector.planets) {
    const o = planetObjects(p), { pos } = planetAt(p, sim), side = bodySide(p.radius, wpp), cx = cell(pos.x), cy = cell(pos.y);
    o.body.place(cx, cy, 0, side);
    if (p.extractor && !o.extractor) { o.extractor = view.station(); o.extractor.set([{ kind: "box", x: -0.5, y: -0.5, z: 0, w: 1, d: 1, h: 1, color: C.CYAN }]); o.flag = view.flag(); }
    if (o.extractor) {
      const s = Math.max(minPx(10), 0.06), ox = cx + side * 0.75 + s / 2, oy = cy + side * 0.75 + s / 2;
      o.extractor.group.position.set(ox, oy, 0); o.extractor.group.scale.setScalar(s); o.flag.place(ox, oy, s, minPx(18));
    }
    o.marker.show(p.id === targetId); if (p.id === targetId) o.marker.place(cx, cy, 0, side * 0.9 + minPx(6));
    o.label.place(cx, cy, side * 1.75, p.name.toUpperCase());
  }
  for (const o of sceneObjects.ore.values()) o.seen = false;
  for (const ore of state.ore) {
    const at = orePos(state, ore, sim); if (!at) continue;
    const o = oreObjects(ore.id), s = Math.max(minPx(6), 0.035);
    o.group.position.set(cell(at.pos.x), cell(at.pos.y), 0); o.group.scale.setScalar(s);
  }
  for (const [id, o] of sceneObjects.ore) if (!o.seen) { o.remove(); sceneObjects.ore.delete(id); }
  const liveShips = new Set();
  for (const ship of state.ships) {
    liveShips.add(ship.id);
    const o = shipObjects(ship), p = predicted(ship), cx = cell(p.x), cy = cell(p.y), s = zoomed ? SHIP_SCALE : Math.min(0.45, minPx(4));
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
  const subject = me ? predicted(me) : sector.hub;
  const subjectCell = { x: cell(subject.x), y: cell(subject.y), z: 0 };
  sub.show(!!me && zoomed); if (me) sub.place(Math.floor(subjectCell.x), Math.floor(subjectCell.y), 0);
  const drawMs = view.render(now, subjectCell);
  drawTelemetry(me);
  bench.frame(now, drawMs);
}

function bodySide(radius, wpp) { return Math.max((cell(radius) * 2) / Math.sqrt(3), 26 * wpp); }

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

function drawTelemetry(me) {
  const { sector } = state, pad = (k) => k.padStart(7);
  const lines = [`${pad("STAR")}: ${sector.name}`, `${pad("CLASS")}: ${sector.star.cls}`, `${pad("RADIUS")}: ${sector.star.radius | 0}`, `${pad("MASS")}: ${sector.star.mass.toExponential(2)}`, `${pad("BODIES")}: ${sector.planets.filter((p) => p.explored).length} / ${sector.planets.length}`, `${pad("HUB")}: ${sector.hub.pile} ORE`, `${pad("VIEW")}: ${zoomed ? "PILOT" : "NESW"[compass] + (below ? " BELOW" : "")}`];
  for (const p of sector.planets.filter((p) => p.explored)) {
    lines.push("", `${pad("BODY")}: ${p.name}`, `${pad("TYPE")}: ${p.type}`, `${pad("ATMO")}: ${p.atmo}`, `${pad("FAUNA")}: ${p.fauna}`, `${pad("FLORA")}: ${p.flora}`, `${pad("RICH")}: ${p.richness}${p.extractor ? "  EXTRACTOR" : ""}`);
  }
  if (window.__bench) lines.push("", `${pad("BENCH")}: ${window.__bench.n} BLOCKS`, `${pad("FPS")}: ${window.__bench.fps}`, `${pad("DRAW")}: ${window.__bench.drawMs} MS`);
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
  const now = state.t, hits = [], wpp = view.worldPerPixel;
  const screen = (x, y, z) => view.project(x, y, z);
  for (const ship of state.ships) { const p = predicted(ship), q = screen(cell(p.x), cell(p.y), 0.2); hits.push({ kind: "ship", id: ship.id, d: Math.hypot(q[0] - px, q[1] - py), r: 18 }); }
  for (const o of state.ore) { const at = orePos(state, o, now); if (!at) continue; const q = screen(cell(at.pos.x), cell(at.pos.y), 0); hits.push({ kind: "ore", id: o.planet, d: Math.hypot(q[0] - px, q[1] - py), r: 12 }); }
  for (const p of state.sector.planets) { const { pos } = planetAt(p, now), side = bodySide(p.radius, wpp), q = screen(cell(pos.x), cell(pos.y), side * 0.8); hits.push({ kind: "planet", id: p.id, d: Math.hypot(q[0] - px, q[1] - py), r: Math.max(16, (side / wpp) * 0.6) }); }
  const q = screen(cell(state.sector.hub.x), cell(state.sector.hub.y), 0.3); hits.push({ kind: "hub", id: "hub", d: Math.hypot(q[0] - px, q[1] - py), r: 18 });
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
canvas.addEventListener("wheel", (e) => {
  if (following()) return;
  e.preventDefault();
  zoomFactor = Math.min(4, Math.max(0.25, zoomFactor * (e.deltaY > 0 ? 1.1 : 1 / 1.1)));
  if (state) view.rig.set(compassPose(), { animate: false });
}, { passive: false });

ui.build.addEventListener("click", () => { const me = myShip(); if (me && me.landed && me.landed !== "hub") net.send({ type: "order", kind: "build", target: me.landed }); });
ui.scoop.addEventListener("click", () => { const me = myShip(); const n = me && nearestBody(me); if (n && n.id !== "hub") net.send({ type: "order", kind: "scoop", target: n.id }); });
ui.haul.addEventListener("click", () => net.send({ type: "order", kind: "haul" }));
ui.ret.addEventListener("click", () => net.send({ type: "order", kind: "return" }));
ui.zoom.addEventListener("click", () => setZoom(!zoomed));
ui.pilot.addEventListener("click", () => setPilot(!pilotOn));
ui.builder.addEventListener("click", () => { location.href = "/build.html"; });
ui.views.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { if (zoomed) setZoom(false); setCompass(Number(b.dataset.view)); } });
ui.below.addEventListener("click", () => { if (zoomed) setZoom(false); setBelow(!below); });

function setPilot(on) {
  pilotOn = on; ui.pilot.classList.toggle("on", on); ui.stick.classList.toggle("on", on);
  if (on) { selected = true; setZoom(true); } else setZoom(false);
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
  if (e.key.toLowerCase() === "q" || e.key.toLowerCase() === "e") { if (zoomed) setZoom(false); setCompass(compass + (e.key.toLowerCase() === "e" ? 1 : 3)); }
  if (e.key.toLowerCase() === "b") { if (zoomed) setZoom(false); setBelow(!below); }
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

addEventListener("resize", () => { view.resize(); if (state && !following()) view.rig.set(compassPose(), { animate: false }); });
requestAnimationFrame(draw);

// Screen positions and camera control for the test drivers (scripts/two-tabs.mjs, shots); not used by the game.
window.__dbg = (what, arg) => {
  if (what === "compass") { setCompass(arg); return compass; }
  if (what === "below") { setBelow(!!arg); return below; }
  if (what === "zoom") { setZoom(!!arg); return zoomed; }
  if (what === "morphing") return view.rig.morphing;
  if (what === "cam") { const c = view.rig.camera; return { ortho: !!c.isOrthographicCamera, fov: c.fov, dist: view.rig.distance(), morphing: view.rig.morphing }; }
  if (!state) return null;
  if (what === "me") { const me = myShip(); return me ? view.project(cell(me.x), cell(me.y), 0.2) : null; }
  if (what === "ships") return state.ships.map((s) => `${s.name}:${s.landed || "flying"}:${s.order ? s.order.kind : "-"}:${s.pilot ? "pilot" : ""}`).join(",");
  const p = state.sector.planets.find((p) => p.id === what); if (!p) return null;
  const { pos } = planetAt(p, state.t); return view.project(cell(pos.x), cell(pos.y), bodySide(p.radius, view.worldPerPixel) * 0.8);
};
