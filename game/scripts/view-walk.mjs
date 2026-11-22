// The view walk (plans 43, 51 and 59): seeded random walks of 2,000 steps through the view events
// (zoom runs and presses, the zoom menu's levels, the stick, Edit, Escape, Enter, taps) and the
// server's (an arrival, a descent, a launch, docking, a base founded and removed, a warp and its
// arrival, the ship lost and respawned), run against the client's own view logic
// (client/view-state.js) and the sim. After every step it checks these invariants:
//   1. the view is legal for the ship's situation (view-state.js violations()), which includes the
//      focus being on the ship's path (no remote view) and the zoom within its tier;
//   2. the large button's action (primaryAction) does what its label says when run, and on a surface
//      never names the planet the ship stands on;
//   3. build mode only at a base or ship tier, with a return point;
//   4. the detent: a zoom that moved within a tier is undone by one zoom back of the same size; a
//      zoom that changed tier started at that tier's end and stepped one tier, and is undone by one
//      zoom back; a zoom that may not cross stops at the end; zooming in from the galaxy's wide end
//      reaches the ship's close end when there is a ship out of a lane;
//   5. the zoom pair agrees with the step: greyed exactly when zooming that way changes nothing;
//   6. a focus off the path (a tap on a remote planet or base) is refused with NOT HERE and changes nothing;
//   7. after a landing seen from the planet, base or ship tier, or from any tier while the client
//      frames its approach (plan 51), the view is at the landing's target;
//   8. the approach's view for any destination the ship could be docking or landing at is legal;
//   9. the bar and the large button are the same at every tier and zoom of one situation (plan 59);
//  11. no move but a zoom or a pick of the zoom menu brings the frame closer than where the tier it
//      lands on opens (plan 71): when an event changes the tier, the new frame's half-height is at
//      least the old frame's, the new tier's opening framing or, leaving build mode, the frame of a
//      return point on a tier of that kind (which keeps its zoom), whichever is closest. A zoom across a tier's end keeps plan
//      59's detent (the next tier's first framing) and the zoom menu's Ship row asks for the vehicle.
// A failure prints the seed, the step and the last ten events, so it can be replayed.
// Usage: node scripts/view-walk.mjs [seed ...] [--steps N]
import { flyer } from "./flyer.mjs";
import { trackOf, createWorld, spawnShip, homePlanet, setDownHome, planetById, act, step as tick, planetAt, setLanded, galaxyOf, neighboursOf, layoutOf, HOLD_RADII, DT, found, CELL_UNITS, SPACE_CELL_UNITS, baseRadius } from "../client/sim/index.js";
import { primaryAction, enterBase, barActions } from "../client/actions.js";
import * as VS from "../client/view-state.js";

const args = process.argv.slice(2), at = args.indexOf("--steps");
const STEPS = at >= 0 ? Number(args[at + 1]) : 2000;
const seeds = at >= 0 ? args.filter((_, i) => i !== at && i !== at + 1) : args;
if (!seeds.length) seeds.push("walk-1", "walk-2", "walk-3");

// The frame's half-height in world cells for a tier at a zoom, as main.js tierEndHalfH frames it on a
// wide screen (the narrow-screen factor scales every tier but the system alike): the model the walk
// hands view-state.js as ctx.halfH, and measures invariant 11 with.
function framing(state, me) {
  const cells = (v) => v / CELL_UNITS, S = VS.STOPS;
  const surfK = (id) => { const p = planetById(state, id); return p ? (2 * cells(p.radius) * 1.2) / layoutOf(state, p).side : NaN; };
  const ends = (kind, id) => {
    if (kind === "galaxy") return [0, 1, 2].map((i) => 2.5 * 2400 * S.galaxy[i]);
    if (kind === "system") return [0, 1, 2].map((i) => cells(Math.abs(state.sector.rim.x)) * 1.04 * 0.8 * S.system[i]);
    if (kind === "planet") { const p = planetById(state, id); return [0, 1, 2].map((i) => (p ? cells(p.radius) * S.planet[i] + 0.15 : NaN)); }
    if (kind === "surface") return [0, 1, 2].map((i) => surfK(id) * S.surface[i]);
    if (kind === "structure") { const b = state.structures.find((x) => x.id === id); return [0, 1, 2].map((i) => (b ? (b.plane === "surface" ? surfK(b.planet) * (baseRadius(b) + 1.5) : cells(SPACE_CELL_UNITS) * 7.5) * S.structure[i] : NaN)); }
    if (kind === "ship") { const k = me && me.surface ? surfK(me.surface) : null; return [VS.SHIP_WIDE_CELLS * (k || 1), VS.SHIP_MID_CELLS * (k || 1), (k ? k * VS.SURFACE_SHIP_STEP : cells(SPACE_CELL_UNITS) / 2) * VS.shipCloseSteps(!!k)]; }
    return [NaN, NaN, NaN];
  };
  return (kind, id, zoom) => { const [wide, , close] = ends(kind, id); return wide * (close / wide) ** Math.min(1, Math.max(0, zoom)); };
}
// The walk's ships have left the well (plan 36), so every tier is on the path; a held ship's path is checked apart.
function orbited(state, ship) { state.goals.tracks[trackOf(state, ship)] = { ...(state.goals.tracks[trackOf(state, ship)] || {}), orbit: 0, leave: 0 }; return ship; }
function rng(seed) {
  let h = 1779033703;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

function walk(seed) {
  const rand = rng(seed), pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const state = createWorld(seed, 0), g = galaxyOf(state.seed, state.galaxy.count);
  let shipId = flyer(state, orbited(state, spawnShip(state, "WALKER"))).id, view = VS.initialView(), selection = null, pilotOn = false;
  const me = () => state.ships.find((s) => s.id === shipId) ?? null;
  const ctx = () => { const m = me(); state.sector = state.sectors[m ? m.sectorIndex : state.galaxy.home]; return { state, me: m, view, selection, halfH: framing(state, m) }; };
  // The bar's view: the selection, build mode and the stick; the tier and the zoom ride along so that
  // invariant 9 catches any action that reads them.
  const barView = (v = view) => ({ level: v.kind, focusId: v.id, zoom: v.zoom, selection, editing: v.editing, pilotOn });
  let prev = VS.situationOf(state, me());
  const recent = [], fail = (i, what) => { throw new Error(`seed ${seed}, step ${i}: ${what}\n  view ${JSON.stringify(view)}\n  situation ${JSON.stringify(VS.situationOf(state, me()))}\n  last events: ${recent.join(" | ")}`); };

  const client = (ev) => {
    const r = VS.step(ctx(), ev);
    view = VS.repair({ ...ctx(), view: r.view });
  };
  const planets = () => state.sector.planets;
  const holdAt = (m, p) => { const { pos, vel } = planetAt(p, state.t); Object.assign(m, { landed: null, holding: p.id, surface: null, pad: null, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y }); p.explored = true; };
  const events = {
    // A press (a third of a tier) or a wheel event of a run (any size, crossing only when the run started at the end).
    zoomIn: () => { const by = rand() < 0.5 ? VS.ZOOM_STEP : rand() * 0.5, cross = rand() < 0.7; client({ type: "zoomIn", by, cross }); return `${by.toFixed(2)}${cross ? "" : " held"}`; },
    zoomOut: () => { const by = rand() < 0.5 ? VS.ZOOM_STEP : rand() * 0.5, cross = rand() < 0.7; client({ type: "zoomOut", by, cross }); return `${by.toFixed(2)}${cross ? "" : " held"}`; },
    level: () => { const l = pick(VS.LEVELS)[0]; client({ type: "pick", level: l }); return l; },
    // Taking the stick changes no view (plan 59).
    pilot: (i) => { const before = JSON.stringify(view); pilotOn = !pilotOn && !!me(); if (JSON.stringify(view) !== before) fail(i, "taking the stick moved the view"); return pilotOn; },
    edit: () => { const on = rand() < 0.7, ship = rand() < 0.3 && me(); client(ship && on ? { type: "edit", on, target: { kind: "ship", id: ship.id } } : { type: "edit", on }); return `${on}${ship && on ? " ship" : ""}`; },
    escape: () => client({ type: "escape" }),
    select: () => {
      ctx();
      const opts = [null, { kind: "home", id: homePlanet(state).id }, ...[...planets(), ...(state.sector.moons ?? [])].map((p) => ({ kind: "planet", id: p.id })), ...state.structures.map((s) => ({ kind: "structure", id: s.id })), ...neighboursOf(g, me() ? me().sectorIndex : state.galaxy.home).map((i) => ({ kind: "sector", id: i }))];
      const m = me(); if (m && m.surface) layoutOf(state, planetById(state, m.surface)).fields.forEach((_, i) => opts.push({ kind: "field", id: m.surface, field: i }));
      selection = pick(opts); return selection && `${selection.kind}:${selection.id}`;
    },
    tap: (i) => {
      ctx();
      const opts = [...[...planets(), ...(state.sector.moons ?? [])].map((p) => ({ kind: "planet", id: p.id })), ...planets().map((p) => ({ kind: "surface", id: p.id })), ...state.structures.map((s) => ({ kind: "structure", id: s.id }))];
      const f = pick(opts);
      const c = ctx(), r = VS.step(c, { type: "focus", focus: f });
      // 6. No remote view.
      if (!VS.onPath(c, f) && (r.reason !== "NOT HERE" || JSON.stringify(r.view) !== JSON.stringify(view))) fail(i, `remote focus ${f.kind}:${f.id} not refused`);
      client({ type: "focus", focus: f }); return `${f.kind}:${f.id}${VS.onPath(c, f) ? "" : " NOT HERE"}`;
    },
    primary: (i) => {
      const m = me(); if (!m) return "no ship";
      ctx();
      const a = primaryAction(state, m, barView());
      if (!a || a.reason) return a ? `grey ${a.label}` : "none";
      const before = JSON.stringify(view);
      if (a.id === "leave") { client({ type: "leave" }); if (JSON.stringify(view) === before) fail(i, `LEAVE changed nothing`); }
      else if (a.id === "editShip") { client({ type: "edit", on: true, target: { kind: "ship", id: m.id } }); if (view.kind !== "ship" || !view.editing) fail(i, `EDIT SHIP left the view at ${view.kind}${view.editing ? " editing" : ""}`); }
      else if (a.id === "enter") { const s = enterBase(state, m, null); client({ type: "focus", focus: { kind: "structure", id: s.id } }); if (view.kind !== "structure" || view.id !== s.id) fail(i, `${a.label} left the view at ${view.kind}`); }
      else if (a.msg) { const why = act(state, m, structuredClone(a.msg)); if (why) fail(i, `${a.label} refused by the server: ${why}`); }
      return a.label;
    },
    // The server's events.
    hold: () => { const m = me(); if (!m || m.warp) return "-"; ctx(); const p = pick(planets()); holdAt(m, p); return p.id; },
    descend: () => { const m = me(); return m ? act(state, m, { type: "land", on: true }) ?? "ok" : "-"; },
    landMoon: () => { const m = me(), moons = state.sector.moons ?? []; if (!m || !moons.length) return "-"; const moon = pick(moons); return act(state, m, { type: "land", on: true, target: moon.id }) ?? "ok"; },
    launch: () => { const m = me(); return m ? act(state, m, { type: "land", on: false }) ?? "ok" : "-"; },
    leaveForSpace: () => { const m = me(); if (!m || m.warp) return "-"; ctx(); Object.assign(m, { landed: null, holding: null, surface: null, pad: null, x: state.sector.rim.x * 0.5, y: state.sector.rim.y * 0.5 + 9000, vx: 0, vy: 0 }); },
    // The server sets a ship down at the home landing site (a Return, the loaner, a new rover).
    goHome: () => { const m = me(); if (!m || m.warp) return "-"; setDownHome(state, m); },
    dock: () => { const m = me(); return m ? act(state, m, { type: "dock" }) ?? "ok" : "-"; },
    undock: () => { const m = me(); return m ? act(state, m, { type: "undock" }) ?? "ok" : "-"; },
    found: () => { const m = me(); if (!m) return "-"; const why = act(state, m, { type: "found" }); if (!why) state.structures.at(-1).pieces.push({ id: `pad${state.t}`, x: 0, y: 0, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: m.name }); return why ?? "ok"; },
    removeBase: () => { const bases = state.structures.filter((s) => !s.id.startsWith("npc-")); if (!bases.length) return "-"; const s = pick(bases); state.structures.splice(state.structures.indexOf(s), 1); for (const sh of state.ships) if (sh.pad && sh.pad.structure === s.id) { sh.pad = null; if (!sh.surface && !sh.holding) sh.landed = null; } return s.id; },
    warpStart: () => { const m = me(); if (!m || m.warp) return "-"; const to = pick(neighboursOf(g, m.sectorIndex)); Object.assign(m, { warp: { from: m.sectorIndex, to, t0: state.t, t1: state.t + 3 }, landed: null, holding: null, surface: null, pad: null, order: null, pilot: null }); return to; },
    warpEnd: () => { const m = me(); if (!m || !m.warp) return "-"; state.t = m.warp.t1; tick(state, DT); return m.sectorIndex; },
    loseShip: () => { if (!me() || rand() < 0.7) return "-"; state.ships = state.ships.filter((s) => s.id !== shipId); },
    // A new ship is a rover on the home planet (plan 22); half the time it is refitted to fly.
    respawn: () => { if (me()) return "-"; const s = orbited(state, spawnShip(state, "WALKER")); if (rand() < 0.5) flyer(state, s); shipId = s.id; },
  };
  const weights = { zoomIn: 10, zoomOut: 10, level: 6, pilot: 2, edit: 5, escape: 4, select: 6, tap: 5, primary: 6, hold: 4, descend: 3, landMoon: 2, launch: 3, leaveForSpace: 2, goHome: 2, dock: 2, undock: 2, found: 2, removeBase: 1, warpStart: 1.5, warpEnd: 2, loseShip: 0.5, respawn: 2 };
  const bag = Object.entries(weights).flatMap(([k, w]) => Array(Math.round(w * 2)).fill(k));
  const hits = {}, closest = { ratio: Infinity };

  for (let i = 0; i < STEPS; i++) {
    const name = pick(bag), before = view, frameBefore = ctx().halfH(view.kind, view.id, view.zoom), out = events[name](i), sitBefore = prev, follow = rand() < 0.5;
    recent.push(out === undefined ? name : `${name}(${out})`); if (recent.length > 10) recent.shift();
    // Every state message and local action ends in reconcile, as afterState does in main.js.
    view = VS.reconcile(ctx(), prev, { follow }); prev = VS.situationOf(state, me());
    if (!me()) pilotOn = false;
    const c = ctx(), m = c.me, level = VS.levelOf(c);
    hits[level] = (hits[level] || 0) + 1;
    // 1. Legal.
    const bad = VS.violations(c); if (bad.length) fail(i, `illegal view: ${bad.join(", ")}`);
    // 11. No move but a zoom or a menu pick lands closer than where its tier opens.
    if (view.kind !== before.kind && !["zoomIn", "zoomOut", "level"].includes(name)) {
      const t = VS.viewPath(c).find((x) => x.kind === view.kind && x.id === (view.id ?? null)), now = c.halfH(view.kind, view.id, view.zoom), open = c.halfH(view.kind, view.id, VS.openZoom(c, t));
      // A return point of the tier's own kind keeps its zoom, as a view of that kind does when the ship moves to another body.
      const back = before.editing && before.back && before.back.kind === view.kind ? c.halfH(view.kind, view.id, before.back.zoom) : Infinity;
      const floor = Math.min(open, back, Number.isFinite(frameBefore) ? frameBefore : Infinity);
      closest.ratio = Math.min(closest.ratio, now / open);
      if (!(now >= floor * (1 - 1e-6))) fail(i, `${name} brought the frame to ${now.toFixed(3)} cells of half-height on the ${view.kind} tier, closer than ${floor.toFixed(3)} (it opens at ${open.toFixed(3)}; the frame was ${frameBefore.toFixed(3)})`);
    }
    // 2. The large button never names the planet the ship stands on.
    const a = m ? primaryAction(state, m, barView()) : null, here = m && m.surface ? planets().find((p) => p.id === m.surface) : null;
    if (a && here && a.id === "enter" && a.label.toUpperCase().includes(here.name.toUpperCase())) fail(i, `the large button names the planet: ${a.label}`);
    // 3. Build mode only at a base or the ship, with a return point.
    if (view.editing && (!VS.building(view) || !view.back)) fail(i, "build mode away from a base or the ship, or without a return point");
    // 4. The detent.
    const key = (v) => JSON.stringify({ ...v, zoom: Math.round(v.zoom * 1e5), back: v.back && { ...v.back, zoom: Math.round(v.back.zoom * 1e5) } });
    const path = VS.pathOf(c), tierAt = (v) => path.findIndex((t) => t.kind === v.kind && t.id === (v.id ?? null));
    for (const [dir, other, end] of [["zoomIn", "zoomOut", "in"], ["zoomOut", "zoomIn", "out"]]) {
      const by = rand() < 0.5 ? VS.ZOOM_STEP : 0.01 + rand() * 0.5;
      const next = VS.repair({ ...c, view: VS.step(c, { type: dir, by }).view });
      if (key(next) === key(view)) continue;
      const c2 = { ...c, view: next };
      if (next.kind === view.kind && next.id === view.id) {
        const back = VS.repair({ ...c2, view: VS.step(c2, { type: other, by: Math.abs(next.zoom - view.zoom), cross: false }).view });
        if (key(back) !== key(view)) fail(i, `${dir} by ${by.toFixed(3)} within the tier, then back, lands at ${JSON.stringify(back)}`);
      } else {
        if (!VS.atEnd(c, end)) fail(i, `${dir} stepped tiers from inside a tier (zoom ${view.zoom})`);
        if (Math.abs(tierAt(next) - tierAt(view)) !== 1) fail(i, `${dir} stepped more than one tier, to ${next.kind}`);
        const back = VS.repair({ ...c2, view: VS.step(c2, { type: other }).view });
        if (key(back) !== key(view)) fail(i, `${dir} across tiers, then back, lands at ${JSON.stringify(back)}`);
      }
      if (VS.atEnd(c, end)) { const held = VS.repair({ ...c, view: VS.step(c, { type: dir, by, cross: false }).view }); if (key(held) !== key(view)) fail(i, `${dir} that may not cross left the end of the tier`); }
    }
    if (i % 25 === 0 && m && !m.warp) {
      let v = { ...VS.initialView(), kind: "galaxy", zoom: 0 }, n = 0;
      while (n++ < 40) { const cv = { ...c, view: v }, t = VS.nextIn(cv); if (t.reason) break; v = VS.repair({ ...cv, view: VS.step(cv, { type: "zoomIn" }).view }); }
      // The innermost tier: the ship in space; on a surface the surface itself, zoomed to the vehicle (or the base, parked).
      const last = VS.pathOf(c).at(-1).kind;
      if (v.kind !== last || v.zoom < 1 - VS.EPS) fail(i, `zooming in from the galaxy stops at ${v.kind} ${v.zoom}, not ${last}`);
    }
    // 10. On a surface the base's tier is on the path only while parked at that base (plan 60).
    if (m && m.surface) for (const t of path) if (t.kind === "structure" && m.pad?.structure !== t.id) fail(i, `base ${t.id} on the path of an unparked vehicle`);
    // 9. The bar and the large button read the situation, never the tier or the zoom.
    if (m) {
      const want = JSON.stringify([barActions(state, m, barView()), primaryAction(state, m, barView())]);
      for (const t of path) for (const zoom of [t.lo, (t.lo + 1) / 2, 1]) {
        const v = { ...view, kind: t.kind, id: t.id, zoom };
        if (JSON.stringify([barActions(state, m, barView(v)), primaryAction(state, m, barView(v))]) !== want) fail(i, `the bar differs at ${t.kind} zoom ${zoom.toFixed(2)}`);
      }
    }
    // 7. A landing seen from close by ends at its target.
    const sitNow = VS.situationOf(state, m);
    if (VS.landed(sitBefore, sitNow) && !before.editing && (follow || ["planet", "surface", "structure", "ship"].includes(before.kind))) {
      const want = VS.landingFocus(sitNow);
      if (view.kind !== want.kind || view.id !== want.id) fail(i, `landing left the view at ${view.kind}:${view.id}, not ${want.kind}:${want.id}`);
    }
    // 8. The approach's view is legal for every destination it could be framing.
    if (m && !m.warp) {
      const dests = [VS.destinationOf(state, m, { type: "dock" }), VS.destinationOf(state, m, { type: "land", on: true }), VS.destinationOf(state, m, { type: "order", kind: "return" }), ...(state.sector.moons ?? []).map((b) => ({ kind: "body", id: b.id })), ...state.structures.map((s) => ({ kind: "base", id: s.id }))].filter(Boolean);
      for (const d of dests) { const av = VS.approachView(c, d), why = VS.violations({ ...c, view: av }); if (why.length || av.editing) fail(i, `approach to ${d.kind}:${d.id} gives an illegal view ${JSON.stringify(av)}: ${why.join(", ")}`); }
    }
    // 5. The zoom pair: greyed exactly when the step changes nothing.
    for (const [dir, next] of [["zoomIn", VS.nextIn(c)], ["zoomOut", VS.nextOut(c)]]) {
      const moved = JSON.stringify(VS.repair({ ...c, view: VS.step(c, { type: dir }).view })) !== JSON.stringify(view);
      if (!!next.reason === moved) fail(i, `${dir} ${next.reason ? `greyed (${next.reason}) but moves` : "offered but changes nothing"}`);
    }
  }
  return hits;
}

let failures = 0;
for (const seed of seeds) {
  try { const hits = walk(seed); console.log(`ok   ${seed}: ${STEPS} steps, levels ${Object.entries(hits).map(([k, n]) => `${k} ${n}`).join(", ")}`); }
  catch (e) { failures++; console.log(`FAIL ${e.message}`, process.env.WALK_STACK ? e.stack : ""); }
}
// Plan 60: on a surface, zooming in goes surface then ship; parked, through the base. Build mode on the
// base frames its tier from anywhere inside its area all the same, and leaving returns to where it opened.
{
  const state = createWorld("area-walk", 0), ship = spawnShip(state, "ROVER"); state.sector = state.sectors[ship.sectorIndex];
  found(state, ship); const base = state.structures.at(-1);
  base.pieces.push({ id: "pk", x: 14, y: 10, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: ship.name });
  const kinds = (c) => VS.pathOf(c).map((t) => t.kind).join(">");
  const H = framing(state, ship);
  const c0 = { state, me: ship, halfH: H, view: { ...VS.initialView(), kind: "surface", id: ship.surface, zoom: 0.5 } };
  const results = [];
  results.push(["unparked inside the area, the path ends at the surface, zoomed to the vehicle", kinds(c0).endsWith("surface")]);
  const ed = VS.step(c0, { type: "edit", on: true });
  results.push(["Edit from the surface frames the base in build mode, legally", ed.view.kind === "structure" && ed.view.id === base.id && ed.view.editing && !VS.violations({ ...c0, view: ed.view }).length]);
  const c1 = { ...c0, view: ed.view };
  results.push(["zooming in build mode stays on the base", VS.repair({ ...c1, view: VS.step(c1, { type: "zoomIn", by: 1 }).view }).kind === "structure"]);
  const left = VS.step(c1, { type: "escape" }).view;
  results.push(["leaving build mode returns to the surface at its zoom", left.kind === "surface" && left.zoom === 0.5 && !left.editing]);
  results.push(["the zoom menu's Base row says to park", VS.levelTarget(c0, "base").reason === "PARK TO VIEW THE BASE"]);
  act(state, ship, { type: "dock" });
  const c2 = { ...c0, me: ship };
  results.push(["parked, the path runs surface then base", ship.pad?.structure === base.id && kinds(c2).endsWith("surface>structure")]);
  // Plan 71, bug 1: leaving a base never lands on the vehicle at full zoom. The surface tier opens at
  // its mid framing; its close end is the vehicle itself, a ninth of that.
  const open = H("surface", ship.surface, VS.midZoom("surface", true)), frame = (v) => H(v.kind, v.id, v.zoom), near = (a, b) => Math.abs(a / b - 1) < 1e-3;
  const parked = (zoom) => ({ ...c2, view: { ...c0.view, kind: "structure", id: base.id, zoom } });
  for (const [what, ev] of [["LEAVE", "leave"], ["Escape", "escape"]]) for (const zoom of [0, VS.midZoom("structure"), 1]) {
    const c = parked(zoom), v = VS.repair({ ...c, view: VS.step(c, { type: ev }).view });
    results.push([`parked, ${what} from the base tier at zoom ${zoom.toFixed(2)} lands on the surface no closer than it opens (${frame(v).toFixed(2)} cells, opens at ${open.toFixed(2)})`, v.kind === "surface" && frame(v) >= open * (1 - 1e-6) && (frame(c.view) < open || near(frame(v), frame(c.view)))]);
  }
  { const c = parked(0), v = VS.step(c, { type: "leave" }).view;
    results.push([`LEAVE from a base framed wider than the surface opens keeps the frame (${frame(c.view).toFixed(2)} to ${frame(v).toFixed(2)} cells)`, frame(c.view) > open && near(frame(v), frame(c.view))]); }
  { const c = { ...parked(1), halfH: undefined }, v = VS.step(c, { type: "leave" }).view;
    results.push(["with no framing to go by, LEAVE lands where the surface tier opens", v.kind === "surface" && v.zoom === VS.midZoom("surface", true)]); }
  // Build mode on the ship opened from the base tier, parked; the return point is the base tier.
  const edParked = VS.step(parked(1), { type: "edit", on: true, target: { kind: "ship", id: ship.id } }).view;
  results.push(["parked, Edit ship from the base tier keeps the base tier as the return point", edParked.kind === "ship" && edParked.editing && edParked.back?.kind === "structure"]);
  act(state, ship, { type: "undock" });
  for (const zoom of [0, VS.midZoom("structure"), 1]) {
    const c3 = { ...c0, me: ship, view: { ...c0.view, kind: "structure", id: base.id, zoom } }, v = VS.repair(c3);
    results.push([`driving off the pad from the base tier at zoom ${zoom.toFixed(2)}, the view repairs to the surface no closer than it opens (${frame(v).toFixed(2)} cells)`, !kinds(c3).includes("structure") && v.kind === "surface" && frame(v) >= open * (1 - 1e-6) && (frame(c3.view) < open || near(frame(v), frame(c3.view)))]);
  }
  { const c = { ...c0, me: ship, view: edParked };
    results.push(["off the pad, build mode on the ship is still legal", !ship.pad && !VS.violations(c).length]);
    for (const ev of [{ type: "escape" }, { type: "edit", on: false }, { type: "leave" }]) {
      const v = VS.repair({ ...c, view: VS.step(c, ev).view });
      results.push([`leaving build mode (${ev.type}) opened from the base tier, after the ship left the pad, lands on the surface no closer than it opens (${frame(v).toFixed(2)} cells)`, v.kind === "surface" && !v.editing && !v.back && frame(v) >= open * (1 - 1e-6)]);
    } }
  ship.x = (base.x + 14) * CELL_UNITS; ship.y = (base.y + 14 + 6.5) * CELL_UNITS;
  const c4 = { ...c0, me: ship, view: { ...c0.view } };
  results.push(["outside the area Edit targets the ship", VS.editTargetOf(c4).kind === "ship"]);
  const c5 = { ...c4, view: ed.view };
  results.push(["outside the area, build mode on the base is repaired back to its return point", VS.violations(c5).includes("EDITING A BASE OUT OF REACH") && VS.repair(c5).kind === "surface"]);
  for (const [what, ok] of results) { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}`); }
}
// A ship that has not reached orbit sees no further out than its planet: the path starts there and
// zooming out from it is refused.
{
  const state = createWorld("grounded", 0), ship = spawnShip(state, "GROUND"); state.sector = state.sectors[ship.sectorIndex];
  const ctx = { state, me: ship, view: { ...VS.initialView(), kind: "planet", id: ship.surface, zoom: 1 } };
  const path = VS.pathOf(ctx);
  if (!VS.grounded(ctx) || path[0].kind !== "planet") { failures++; console.log(`FAIL a new ship's path starts at its planet (${path.map((t) => t.kind).join(">")})`); }
  else console.log(`ok   a new ship's path starts at its planet (${path.map((t) => t.kind).join(">")})`);
  state.goals.tracks[trackOf(state, ship)] = { orbit: 0 };
  if (VS.pathOf(ctx)[0].kind !== "planet") { failures++; console.log("FAIL in orbit with no Launch thrusters Mk2 the path still starts at its planet"); } else console.log("ok   in orbit with no Launch thrusters Mk2 the path still starts at its planet");
  ship.pieces.push({ id: "mk3", x: 0, y: 0, z: 0, kind: "slope", dir: "W", profile: "straight", color: "#fff", welded: true, by: "", block: "thrusterMk3" });
  if (VS.pathOf(ctx)[0].kind !== "galaxy") { failures++; console.log("FAIL with Launch thrusters Mk2 welded the path starts at the galaxy"); } else console.log("ok   with Launch thrusters Mk2 welded the path starts at the galaxy");
  ship.pieces.pop(); orbited(state, ship);
  if (VS.pathOf(ctx)[0].kind !== "galaxy") { failures++; console.log("FAIL after leaving the well the path starts at the galaxy"); } else console.log("ok   after leaving the well the path starts at the galaxy");
}
console.log(failures ? `${failures} walk(s) failed` : `${seeds.length} walk(s), no invariant failed`);
process.exitCode = failures ? 1 : 0;
