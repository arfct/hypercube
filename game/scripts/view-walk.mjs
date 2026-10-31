// The view walk (plan 43): seeded random walks of 2,000 steps through the view events (zoom, the
// zoom menu's levels, the cockpit and the stick, Edit, Escape, Enter, taps) and the server's (an
// arrival, a descent, a launch, docking, a base founded and removed, a warp and its arrival, the
// ship lost and respawned), run against the client's own view logic (client/view-state.js) and the
// sim. After every step it checks five invariants:
//   1. the view is legal for the ship's situation (view-state.js violations());
//   2. the large button's action (primaryAction) does what its label says when run, and on a surface
//      never names the planet the ship stands on;
//   3. the editor is open only at the structure and ship levels;
//   4. the way back is sound: map levels carry no from, a building level's from chain is short and
//      never returns into the level itself or the cockpit;
//   5. the zoom pair agrees with the step: greyed exactly when zooming that way changes nothing.
// A failure prints the seed, the step and the last ten events, so it can be replayed.
// Usage: node scripts/view-walk.mjs [seed ...] [--steps N]
import { createWorld, spawnShip, act, step as tick, planetAt, setLanded, galaxyOf, neighboursOf, layoutOf, HOLD_RADII, DT } from "../client/sim/index.js";
import { primaryAction, enterBase } from "../client/actions.js";
import * as VS from "../client/view-state.js";

const args = process.argv.slice(2), at = args.indexOf("--steps");
const STEPS = at >= 0 ? Number(args[at + 1]) : 2000;
const seeds = at >= 0 ? args.filter((_, i) => i !== at && i !== at + 1) : args;
if (!seeds.length) seeds.push("walk-1", "walk-2", "walk-3");

function rng(seed) {
  let h = 1779033703;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

function walk(seed) {
  const rand = rng(seed), pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const state = createWorld(seed, 0), g = galaxyOf(state.seed, state.galaxy.count);
  let shipId = spawnShip(state, "WALKER").id, view = VS.initialView(), selection = null, pilotOn = false;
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
      const opts = [null, { kind: "hub", id: "hub" }, ...planets().map((p) => ({ kind: "planet", id: p.id })), ...state.structures.filter((s) => s.id !== "hub").map((s) => ({ kind: "structure", id: s.id })), ...neighboursOf(g, me() ? me().sectorIndex : state.galaxy.home).map((i) => ({ kind: "sector", id: i }))];
      const m = me(); if (m && m.surface) layoutOf(state, planets().find((p) => p.id === m.surface)).fields.forEach((_, i) => opts.push({ kind: "field", id: m.surface, field: i }));
      selection = pick(opts); return selection && `${selection.kind}:${selection.id}`;
    },
    tap: () => {
      ctx();
      const opts = [...planets().map((p) => ({ kind: "planet", id: p.id })), ...planets().map((p) => ({ kind: "surface", id: p.id })), ...state.structures.map((s) => ({ kind: "structure", id: s.id }))];
      const f = pick(opts); if (!view.cockpit) client({ type: "focus", focus: f }); return `${f.kind}:${f.id}`;
    },
    primary: (i) => {
      const m = me(); if (!m) return "no ship";
      ctx();
      const a = primaryAction(state, m, barView());
      if (!a || a.reason) return a ? `grey ${a.label}` : "none";
      const before = JSON.stringify(view);
      if (a.id === "leave") { client({ type: "zoomOut" }); if (JSON.stringify(view) === before) fail(i, `LEAVE changed nothing`); }
      else if (a.id === "editShip") { client({ type: "pick", level: "ship" }); if (view.kind !== "ship") fail(i, `EDIT SHIP left the view at ${view.kind}`); }
      else if (a.id === "enter") { const s = enterBase(state, m, null); client({ type: "focus", focus: { kind: "structure", id: s.id } }); if (view.kind !== "structure" || view.id !== s.id) fail(i, `${a.label} left the view at ${view.kind}`); }
      else if (a.msg) { const why = act(state, m, structuredClone(a.msg)); if (why) fail(i, `${a.label} refused by the server: ${why}`); }
      return a.label;
    },
    // The server's events.
    hold: () => { const m = me(); if (!m || m.warp) return "-"; ctx(); const p = pick(planets()); holdAt(m, p); return p.id; },
    descend: () => { const m = me(); return m ? act(state, m, { type: "land", on: true }) ?? "ok" : "-"; },
    launch: () => { const m = me(); return m ? act(state, m, { type: "land", on: false }) ?? "ok" : "-"; },
    leaveForSpace: () => { const m = me(); if (!m || m.warp) return "-"; ctx(); Object.assign(m, { landed: null, holding: null, surface: null, pad: null, x: state.sector.hub.x * 0.5, y: state.sector.hub.y * 0.5 + 9000, vx: 0, vy: 0 }); },
    dockHub: () => { const m = me(); if (!m || m.warp || m.sectorIndex !== state.galaxy.home) return "-"; Object.assign(m, { landed: "hub", holding: null, surface: null, pad: null, x: state.sectors[m.sectorIndex].hub.x, y: state.sectors[m.sectorIndex].hub.y, vx: 0, vy: 0 }); },
    dock: () => { const m = me(); return m ? act(state, m, { type: "dock" }) ?? "ok" : "-"; },
    undock: () => { const m = me(); return m ? act(state, m, { type: "undock" }) ?? "ok" : "-"; },
    found: () => { const m = me(); if (!m) return "-"; const why = act(state, m, { type: "found" }); if (!why) state.structures.at(-1).pieces.push({ id: `pad${state.t}`, x: 0, y: 0, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: m.name }); return why ?? "ok"; },
    removeBase: () => { const bases = state.structures.filter((s) => s.id !== "hub"); if (!bases.length) return "-"; const s = pick(bases); state.structures.splice(state.structures.indexOf(s), 1); for (const sh of state.ships) if (sh.pad && sh.pad.structure === s.id) { sh.pad = null; if (!sh.surface && !sh.holding) sh.landed = null; } return s.id; },
    warpStart: () => { const m = me(); if (!m || m.warp) return "-"; const to = pick(neighboursOf(g, m.sectorIndex)); Object.assign(m, { warp: { from: m.sectorIndex, to, t0: state.t, t1: state.t + 3 }, landed: null, holding: null, surface: null, pad: null, order: null, pilot: null }); return to; },
    warpEnd: () => { const m = me(); if (!m || !m.warp) return "-"; state.t = m.warp.t1; tick(state, DT); return m.sectorIndex; },
    loseShip: () => { if (!me() || rand() < 0.7) return "-"; state.ships = state.ships.filter((s) => s.id !== shipId); },
    respawn: () => { if (me()) return "-"; shipId = spawnShip(state, "WALKER").id; },
  };
  const weights = { zoomIn: 8, zoomOut: 8, level: 6, cockpit: 4, pilot: 2, edit: 5, escape: 4, select: 6, tap: 5, primary: 6, hold: 4, descend: 3, launch: 3, leaveForSpace: 2, dockHub: 2, dock: 2, undock: 2, found: 2, removeBase: 1, warpStart: 1.5, warpEnd: 2, loseShip: 0.5, respawn: 2 };
  const bag = Object.entries(weights).flatMap(([k, w]) => Array(Math.round(w * 2)).fill(k));
  const hits = {};

  for (let i = 0; i < STEPS; i++) {
    const name = pick(bag), out = events[name](i);
    recent.push(out === undefined ? name : `${name}(${out})`); if (recent.length > 10) recent.shift();
    // Every state message and local action ends in reconcile, as afterState does in main.js.
    view = VS.reconcile(ctx(), prev); prev = VS.situationOf(state, me());
    if (!view.cockpit) pilotOn = false;
    const c = ctx(), m = c.me, level = VS.levelOf(c);
    hits[level] = (hits[level] || 0) + 1;
    // 1. Legal.
    const bad = VS.violations(c); if (bad.length) fail(i, `illegal view: ${bad.join(", ")}`);
    // 2. The large button never names the planet the ship stands on.
    const a = m ? primaryAction(state, m, barView()) : null, here = m && m.surface ? planets().find((p) => p.id === m.surface) : null;
    if (a && here && a.id === "enter" && a.label.toUpperCase().includes(here.name.toUpperCase())) fail(i, `the large button names the planet: ${a.label}`);
    // 3. The editor only in building levels.
    if (view.editing && !VS.building(view)) fail(i, "editing outside structure and ship");
    // 4. The way back.
    if (!VS.building(view) && view.from) fail(i, "a map level carries a from");
    let f = view.from, depth = 0;
    while (f) { if (++depth > 4 || f.cockpit || (f.kind === view.kind && f.id === view.id)) fail(i, `from chain ${JSON.stringify(view.from)}`); f = f.from; }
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
  catch (e) { failures++; console.log(`FAIL ${e.message}`); }
}
console.log(failures ? `${failures} walk(s) failed` : `${seeds.length} walk(s), no invariant failed`);
process.exitCode = failures ? 1 : 0;
