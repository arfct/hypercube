// Orientation aids (plan 71, workstream F): markers at the screen's edge for what is off it, and the one line that
// explains a face's range.
//
// A marker is an arrow and a short name at the edge of the free view (the screen less the top readouts and the bar),
// on the line from the view's centre to a thing the view shows but the screen does not hold: the crew's bases, the
// guide's target (the nearest known bed of what the next step needs) and crewmates. A tap on one selects the thing,
// as a tap on the thing would. The geometry is pure (edgePoint, markerAt) and tested in scripts/markers-path.mjs;
// the scene draws the markers each frame (render/scene.js) once main.js has handed over its side with initMarkers.
// Nothing here imports the scene, so the file loads in Node for its test.
import { upper } from "./names.js";
import { cellsOf } from "@arfct/system-ascii";
import { accessOf, crewOf, sectorIndexOfStructure, isNpcId, RANGE, OBSTACLE_AHEAD, CAP_FLIGHT } from "./sim/index.js";

// Half a marker's box: the box is a 44 px target, so its centre stands 22 px inside the free view's edge.
export const MARKER_HALF = 22;
const MAX_MARKERS = 6, NAME_CHARS = 12, LIST_MS = 250;

// Where the ray from `from` along (dx, dy) leaves the rectangle { l, t, r, b } shrunk by `inset`: { x, y, edge }
// with edge one of l, t, r, b, or null when the direction is nothing or the rectangle is empty. `from` is pulled
// inside first, so a centre under a readout still gives a point.
export function edgePoint(from, dx, dy, rect, inset = 0) {
  const l = rect.l + inset, t = rect.t + inset, r = rect.r - inset, b = rect.b - inset, len = Math.hypot(dx, dy);
  if (!(len > 1e-6) || r <= l || b <= t) return null;
  const x0 = Math.min(r, Math.max(l, from.x)), y0 = Math.min(b, Math.max(t, from.y));
  let s = Infinity, edge = null;
  if (dx > 0 && (r - x0) / dx < s) { s = (r - x0) / dx; edge = "r"; }
  if (dx < 0 && (l - x0) / dx < s) { s = (l - x0) / dx; edge = "l"; }
  if (dy > 0 && (b - y0) / dy < s) { s = (b - y0) / dy; edge = "b"; }
  if (dy < 0 && (t - y0) / dy < s) { s = (t - y0) / dy; edge = "t"; }
  return { x: x0 + dx * s, y: y0 + dy * s, edge };
}
// A marker for a world point, or null when the screen holds it. project(x, y, z) gives [px, py, depth] (depth
// outside -1 to 1 is off the lens's range, behind the camera included); centre is the world point the view looks
// at, target the thing's; rect the free view in CSS pixels. The direction is taken from a point a short way from
// the centre toward the target, which is always in front of the camera, so a thing behind the camera at a low tilt
// still points the right way. Returns { x, y, edge, angle }: the marker's centre and its arrow's angle in degrees,
// clockwise from pointing right.
export function markerAt(project, centre, target, rect) {
  const q = project(target.x, target.y, target.z ?? 0), front = (p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[2] <= 1 && p[2] >= -1;
  if (front(q) && q[0] >= rect.l && q[0] <= rect.r && q[1] >= rect.t && q[1] <= rect.b) return null;
  const o = project(centre.x, centre.y, centre.z ?? 0);
  if (!front(o)) return null;
  for (let f = 1; f > 1e-4; f /= 2) {
    const m = project(centre.x + (target.x - centre.x) * f, centre.y + (target.y - centre.y) * f, (centre.z ?? 0) + ((target.z ?? 0) - (centre.z ?? 0)) * f);
    if (!front(m)) continue;
    const dx = m[0] - o[0], dy = m[1] - o[1];
    if (Math.hypot(dx, dy) < 0.5) continue;
    const at = edgePoint({ x: o[0], y: o[1] }, dx, dy, rect, MARKER_HALF);
    return at && { ...at, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
  }
  return null;
}
// A marker that would sit on a blocked box slides along its edge to that box's near side: the left of the camera
// control (top right), and with side "r" the right of the guide strip (top left).
const onBlock = (at, block, half, gap) => !!block && !(at.x + half <= block.l - gap || at.x - half >= block.r + gap || at.y + half <= block.t - gap || at.y - half >= block.b + gap);
export function clearOf(at, block, half = MARKER_HALF, gap = 4, side = "l") {
  if (!onBlock(at, block, half, gap)) return at;
  if (at.edge === "t" || at.edge === "b") return { ...at, x: side === "r" ? block.r + gap + half : block.l - gap - half };
  return { ...at, y: block.b + gap + half };
}
// Clear of both: the strip first, then the control; where the two leave no room between them (a phone), under both.
export function clearOfBoth(at, cam, strip, half = MARKER_HALF, gap = 4) {
  const a = clearOf(clearOf(at, strip, half, gap, "r"), cam, half, gap);
  if (!onBlock(a, strip, half, gap) && !onBlock(a, cam, half, gap)) return a;
  return { ...at, y: Math.max(cam?.b ?? 0, strip?.b ?? 0) + gap + half };
}
// The short name on a marker.
export function shortName(name) { const n = upper(String(name ?? "")).trim(), c = cellsOf(n); return c.length > NAME_CHARS ? c.slice(0, NAME_CHARS).join("").trimEnd() : n; }

// Is this ship held by a face's range (plans 54, 55)? It is pushing forward and, on an axis it is moving along, the
// cell the sim checks (OBSTACLE_AHEAD units ahead, plus a tick's travel; sim/world.ts surfaceTicks) is range and
// blocks it: that axis is stopped, whether the ship stands or slides along the range on the other. ground(x, y) is
// the face's ground (sim/surface.ts), blocked(x, y) what stops this ship in its mode (shipBlockedAt: a Flight
// engine Mk2 in flight is not stopped), cellUnits the sim units of one cell.
export function stoppedByRange(ship, ground, blocked, cellUnits, range = RANGE) {
  if (!ship || !ship.surface || ship.pad || !ship.drive || !(ship.drive.accel > 0)) return false;
  const hx = Math.cos(ship.heading), hy = Math.sin(ship.heading), reach = OBSTACLE_AHEAD + CAP_FLIGHT, cell = (v) => Math.floor(v / cellUnits);
  const held = (x, y) => ground(x, y) === range && blocked(x, y);
  return (Math.abs(hx) > 0.05 && held(cell(ship.x + Math.sign(hx) * reach), cell(ship.y))) || (Math.abs(hy) > 0.05 && held(cell(ship.x), cell(ship.y + Math.sign(hy) * reach)));
}
export const RANGE_LINE = "THE RANGE: A FLIGHT ENGINE FLIES OVER IT";

// ---- the page's side ----

export const MARKERS_CSS = `
  #markers { position:absolute; inset:0; pointer-events:none; }
  #markers .mk { position:absolute; left:0; top:0; width:44px; height:44px; min-width:44px; margin:-22px 0 0 -22px; padding:0; border:0; border-radius:0; background:none; color:var(--lav); cursor:pointer; pointer-events:auto; font-family:"jgs-extended-cell", ui-monospace, monospace; font-size:var(--cell-font); line-height:var(--cell-h); letter-spacing:0; text-transform:uppercase; }
  #markers .mk[hidden] { display:none; }
  #markers .mk.guide { color:var(--flag); }
  #markers .mk.mate { color:var(--cyan); }
  #markers .mk svg { position:absolute; left:10px; top:10px; width:24px; height:24px; overflow:visible; pointer-events:none; }
  #markers .mk path { fill:var(--bg); stroke:currentColor; stroke-width:var(--font-px, 1px); vector-effect:non-scaling-stroke; }
  #markers .mk.sel path, #markers .mk:hover path { fill:currentColor; }
  #markers .mk .nm { position:absolute; white-space:nowrap; pointer-events:none; text-shadow:0 0 2px var(--bg), 0 0 2px var(--bg); }
  #markers .mk.e-l .nm { left:38px; top:50%; transform:translateY(-50%); }
  #markers .mk.e-r .nm { right:38px; top:50%; transform:translateY(-50%); }
  #markers .mk.e-t .nm { top:36px; left:50%; transform:translateX(-50%); }
  #markers .mk.e-b .nm { bottom:36px; left:50%; transform:translateX(-50%); }
`;

let host = null, layer = null, list = [], listAt = 0, rects = null, rectsAt = 0;
const made = new Map();
// h: state() the world state, viewedIndex() the sector shown, guideTarget() null or { sel, name, id, face, x, y }
// (a cell of a body's face), select(sel) what a tap does, selection() the selection, editing() whether build mode
// is on (it has no markers: its view is one grid), and scene: the scene's view
// and its helpers (myShip, planet, shownSurface, shownFace, surfaceFrame, structureFrame, shipWorld, inShownSector,
// onShownFace, atGalaxy; render/scene.js).
let view = null;
export function initMarkers(h) {
  host = h; view = h.scene.view;
  document.head.append(Object.assign(document.createElement("style"), { textContent: MARKERS_CSS }));
  layer = Object.assign(document.createElement("div"), { id: "markers" });
  document.getElementById("labels").append(layer);
}
// The things a marker may point at, each with its world point: rebuilt a few times a second.
function targets() {
  const { myShip, planet, shownSurface, shownFace, surfaceFrame, structureFrame, shipWorld, inShownSector, onShownFace, atGalaxy } = host.scene;
  const state = host.state(), me = myShip();
  if (!state || !me || atGalaxy() || host.editing()) return [];
  const out = [], sid = shownSurface(), crew = crewOf(state, me.id);
  const g = host.guideTarget();
  if (g && sid === g.id && shownFace(planet(sid)) === g.face) { const f = surfaceFrame(planet(sid)); out.push({ key: "guide", cls: "guide", sel: g.sel, name: g.name, x: f.ox + (g.x + 0.5) * f.k, y: f.oy + (g.y + 0.5) * f.k, z: 0 }); }
  const bases = state.structures.filter((s) => !isNpcId(s.id) && !(g?.sel.kind === "structure" && g.sel.id === s.id) && sectorIndexOfStructure(state, s) === host.viewedIndex() && (sid ? s.plane === "surface" && s.planet === sid && onShownFace(planet(sid), s) : s.plane !== "surface"))
    .filter((s) => { const a = accessOf(s); return (!!a.crew && a.crew === (crew?.id ?? me.crew?.crewId)) || !!a.members?.[me.id]; })
    .sort((a, b) => (b.foundedAt ?? 0) - (a.foundedAt ?? 0));
  for (const s of bases) { const f = structureFrame(s); out.push({ key: `structure:${s.id}`, cls: "base", sel: { kind: "structure", id: s.id, field: null }, name: s.name, x: f.ox + (f.n / 2) * f.step, y: f.oy + (f.n / 2) * f.step, z: 0 }); }
  for (const ship of state.ships) {
    if (ship.id === me.id || !crew || crewOf(state, ship.id)?.id !== crew.id || !inShownSector(ship) || ship.warp) continue;
    if (sid ? ship.surface !== sid || !onShownFace(planet(sid), ship) : !!ship.surface) continue;
    const w = shipWorld(ship); out.push({ key: `ship:${ship.id}`, cls: "mate", sel: { kind: "ship", id: ship.id, field: null }, name: ship.name, x: w.x, y: w.y, z: 0 });
  }
  return out.slice(0, MAX_MARKERS);
}
// The free view, the camera control's box and the guide strip's, read a few times a second (a read forces a layout).
function freeRects() {
  const box = (id, inner) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const r = ((inner && e.querySelector(inner)) || e).getBoundingClientRect(); return r.width && r.height ? r : null; };
  const top = Math.max(0, ...["catalog", "ship"].map((id) => { const e = document.getElementById(id); return e && "faded" in e.dataset ? e.getBoundingClientRect().top : box(id, "canvas")?.bottom ?? 0; })), bar = box("bar"), cam = box("cam"), strip = box("guide");
  const lrtb = (r) => r && { l: r.left, t: r.top, r: r.right, b: r.bottom };
  return { free: { l: 0, t: top, r: view.width, b: bar ? bar.top : view.height }, cam: lrtb(cam), strip: lrtb(strip) };
}
// Called by the scene once a frame, after the camera has moved.
export function drawMarkers(now = performance.now()) {
  if (!host || !layer) return;
  if (now - listAt > LIST_MS) { listAt = now; try { list = targets(); } catch { list = []; } }
  if (!rects || now - rectsAt > LIST_MS) { rectsAt = now; rects = freeRects(); }
  const live = new Set(), sel = host.selection(), c = view.rig.shown.centre;
  for (const t of list) {
    const raw = markerAt(view.project, { x: c.x, y: c.y, z: 0 }, t, rects.free), at = raw && clearOfBoth(raw, rects.cam, rects.strip);
    if (!at) continue;
    live.add(t.key);
    let m = made.get(t.key);
    if (!m) {
      const b = document.createElement("button"); b.type = "button";
      b.innerHTML = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-8,-6 L9,0 L-8,6 L-3,0 Z"/></svg><span class="nm"></span>';
      b.addEventListener("click", () => host.select(m.t.sel));
      layer.append(b);
      m = { b, path: b.querySelector("path"), nm: b.querySelector(".nm"), t };
      made.set(t.key, m);
    }
    m.t = t; m.at = at; m.slid = at.x !== raw.x || at.y !== raw.y;
    const name = shortName(t.name), cls = `mk ${t.cls} e-${at.edge}${sel && sel.kind === t.sel.kind && sel.id === t.sel.id && (sel.field ?? null) === (t.sel.field ?? null) && sel.x === t.sel.x && sel.y === t.sel.y ? " sel" : ""}`;
    if (m.name !== name) { m.name = name; m.nm.textContent = name; m.b.setAttribute("aria-label", `${name}, off screen: select`); }
    if (m.b.className !== cls) m.b.className = cls;
    m.b.hidden = false;
    m.b.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    m.path.setAttribute("transform", `rotate(${at.angle.toFixed(1)})`);
  }
  for (const [key, m] of made) if (!live.has(key)) { if (list.some((t) => t.key === key)) { m.b.hidden = true; m.at = null; } else { m.b.remove(); made.delete(key); } }
}
// For __dbg("markers"): each marker drawn, with where its target is on the screen.
export function markersShown() {
  return [...made.values()].filter((m) => m.at && !m.b.hidden).map((m) => { const q = view.project(m.t.x, m.t.y, m.t.z), c = view.rig.shown.centre, o = view.project(c.x, c.y, 0); return { key: m.t.key, name: m.name, cls: m.t.cls, x: m.at.x, y: m.at.y, edge: m.at.edge, angle: m.at.angle, slid: !!m.slid, target: [q[0], q[1], q[2]], centre: [o[0], o[1]], free: rects?.free }; });
}
