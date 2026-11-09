// The view walk (plans 43 and 51): seeded random walks of 2,000 steps through the view events (zoom,
// the zoom menu's levels, the cockpit and the stick, Edit, Escape, Enter, taps) and the server's (an
// arrival, a descent, a launch, docking, a base founded and removed, a warp and its arrival, the
// ship lost and respawned), run against the client's own view logic (client/view-state.js) and the
// sim. After every step it checks seven invariants:
//   1. the view is legal for the ship's situation (view-state.js violations()), which includes the
//      focus being on the ship's path (no remote view);
//   2. the large button's action (primaryAction) does what its label says when run, and on a surface
//      never names the planet the ship stands on;
//   3. the editor is open only at a base's mid and close stops and the ship's close stop;
//   4. the zoom is reversible: a zoom in that moved is undone by one zoom out, and zooming in from the
//      galaxy's wide stop reaches the ship's close stop when there is a ship out of a lane;
//   5. the zoom pair agrees with the step: greyed exactly when zooming that way changes nothing;
//   6. a focus off the path (a tap on a remote planet or base) is refused with NOT HERE and changes nothing;
//   7. after a landing seen from the planet, base or ship tier, or from any tier while the client
//      frames its approach (plan 51), the view is at the landing's target;
//   8. the approach's view for any destination the ship could be docking or landing at is legal.
// A failure prints the seed, the step and the last ten events, so it can be replayed.
// Usage: node scripts/view-walk.mjs [seed ...] [--steps N]
import { flyer } from "./flyer.mjs";
import { trackOf, createWorld, spawnShip, homePlanet, setDownHome, planetById, act, step as tick, planetAt, setLanded, galaxyOf, neighboursOf, layoutOf, HOLD_RADII, DT } from "../client/sim/index.js";
import { primaryAction, enterBase } from "../client/actions.js";
import * as VS from "../client/view-state.js";

const args = process.argv.slice(2), at = args.indexOf("--steps");
const STEPS = at >= 0 ? Number(args[at + 1]) : 2000;
const seeds = at >= 0 ? args.filter((_, i) => i !== at && i !== at + 1) : args;
if (!seeds.length) seeds.push("walk-1", "walk-2", "walk-3");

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
  const ctx = () => { const m = me(); state.sector = state.sectors[m ? m.sectorIndex : state.galaxy.home]; return { state, me: m, view, selection }; };
  const barView = () => ({ level: view.cockpit && me() ? "cockpit" : view.kind, focusId: view.id, selection, editing: view.editing, pilotOn });
  let prev = VS.situationOf(state, me());
  const recent = [], fail = (i, what) => { throw new Error(`seed ${seed}, step ${i}: ${what}\n  view ${JSON.stringify(view)}\n  situation ${JSON.stringify(VS.situationOf(state, me()))}\n  last events: ${recent.join(" | ")}`); };

  const client = (ev) => {
    const r = VS.step(ctx(), ev);
    view = VS.repair({ ...ctx(), view: r.view });
    if (!view.cockpit) pilotOn = false;
  };
  const planets = () => state.sector.planets;
  const holdAt = (m, p) => { const { pos, vel } = planetAt(p, state.t); Object.assign(m, { landed: null, holding: p.id, surface: null, pad: null, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y }); p.explored = true; };
  const events = {
    zoomIn: () => client({ type: "zoomIn" }),
    zoomOut: () => client({ type: "zoomOut" }),
    level: () => { const l = pick(VS.LEVELS)[0]; client({ type: "pick", level: l }); return l; },
    cockpit: () => { const on = rand() < 0.6; client({ type: "cockpit", on }); return on; },
    pilot: () => { client({ type: "cockpit", on: true }); pilotOn = view.cockpit; },
    edit: () => { const on = rand() < 0.7; client({ type: "edit", on }); return on; },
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
      const f = pick(opts); if (view.cockpit) return `${f.kind}:${f.id}`;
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
      else if (a.id === "editShip") { client({ type: "pick", level: "ship" }); if (view.kind !== "ship") fail(i, `EDIT SHIP left the view at ${view.kind}`); }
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
  const weights = { zoomIn: 8, zoomOut: 8, level: 6, cockpit: 4, pilot: 2, edit: 5, escape: 4, select: 6, tap: 5, primary: 6, hold: 4, descend: 3, landMoon: 2, launch: 3, leaveForSpace: 2, goHome: 2, dock: 2, undock: 2, found: 2, removeBase: 1, warpStart: 1.5, warpEnd: 2, loseShip: 0.5, respawn: 2 };
  const bag = Object.entries(weights).flatMap(([k, w]) => Array(Math.round(w * 2)).fill(k));
  const hits = {};

  for (let i = 0; i < STEPS; i++) {
    const name = pick(bag), before = view, out = events[name](i), sitBefore = prev, follow = rand() < 0.5;
    recent.push(out === undefined ? name : `${name}(${out})`); if (recent.length > 10) recent.shift();
    // Every state message and local action ends in reconcile, as afterState does in main.js.
    view = VS.reconcile(ctx(), prev, { follow }); prev = VS.situationOf(state, me());
    if (!view.cockpit) pilotOn = false;
    const c = ctx(), m = c.me, level = VS.levelOf(c);
    hits[level] = (hits[level] || 0) + 1;
    // 1. Legal.
    const bad = VS.violations(c); if (bad.length) fail(i, `illegal view: ${bad.join(", ")}`);
    // 2. The large button never names the planet the ship stands on.
    const a = m ? primaryAction(state, m, barView()) : null, here = m && m.surface ? planets().find((p) => p.id === m.surface) : null;
    if (a && here && a.id === "enter" && a.label.toUpperCase().includes(here.name.toUpperCase())) fail(i, `the large button names the planet: ${a.label}`);
    // 3. The editor only in building levels.
    if (view.editing && !VS.editStop(view)) fail(i, "editing away from a base or the ship's grid");
    // 4. The zoom is reversible, and the path from the galaxy reaches the ship.
    if (!view.cockpit) {
      const inV = VS.repair({ ...c, view: VS.step(c, { type: "zoomIn" }).view });
      if (JSON.stringify(inV) !== JSON.stringify(view)) {
        const c2 = { ...c, view: inV }, back = VS.repair({ ...c2, view: VS.step(c2, { type: "zoomOut" }).view });
        if (JSON.stringify({ ...back, editing: false }) !== JSON.stringify({ ...view, editing: false })) fail(i, `zoom in then out lands at ${JSON.stringify(back)}`);
      }
    }
    if (i % 25 === 0 && m && !m.warp) {
      let v = { ...VS.initialView(), kind: "galaxy", stop: VS.WIDE }, n = 0;
      while (n++ < 30) { const cv = { ...c, view: v }, t = VS.nextIn(cv); if (t.reason) break; v = VS.repair({ ...cv, view: VS.step(cv, { type: "zoomIn" }).view }); }
      if (v.kind !== "ship" || v.stop !== VS.CLOSE) fail(i, `zooming in from the galaxy stops at ${v.kind} ${v.stop}`);
    }
    // 7. A landing seen from close by ends at its target.
    const sitNow = VS.situationOf(state, m);
    if (VS.landed(sitBefore, sitNow) && !before.cockpit && !before.editing && (follow || ["planet", "surface", "structure", "ship"].includes(before.kind)) && !view.cockpit) {
      const want = VS.landingFocus(sitNow);
      if (view.kind !== want.kind || view.id !== want.id) fail(i, `landing left the view at ${view.kind}:${view.id}, not ${want.kind}:${want.id}`);
    }
    // 8. The approach's view is legal for every destination it could be framing.
    if (m && !m.warp) {
      const dests = [VS.destinationOf(state, m, { type: "dock" }), VS.destinationOf(state, m, { type: "land", on: true }), VS.destinationOf(state, m, { type: "order", kind: "return" }), ...(state.sector.moons ?? []).map((b) => ({ kind: "body", id: b.id })), ...state.structures.map((s) => ({ kind: "base", id: s.id }))].filter(Boolean);
      for (const d of dests) { const av = VS.approachView(c, d), why = VS.violations({ ...c, view: av }); if (why.length || av.cockpit || av.editing) fail(i, `approach to ${d.kind}:${d.id} gives an illegal view ${JSON.stringify(av)}: ${why.join(", ")}`); }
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
// A ship that has not reached orbit sees no further out than its planet: the path starts there and
// zooming out from it is refused.
{
  const state = createWorld("grounded", 0), ship = spawnShip(state, "GROUND"); state.sector = state.sectors[ship.sectorIndex];
  const ctx = { state, me: ship, view: { ...VS.initialView(), kind: "planet", id: ship.surface, stop: VS.CLOSE } };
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
