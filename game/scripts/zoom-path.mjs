// The zoom line (plan 65, client/render/zoom.js): edges sit inside the gap between two tiers, each
// kind's opacity is whole or nothing at a tier's own framings and runs monotonically between them,
// the same out as in; a step's length follows its distance.
import { edgeBetween, above, below, bandsAt, stepMs, zoomOf, groundOpacity, fadeLevel, FADE, FADE_LEVELS, STEP_MIN_MS, STEP_MAX_MS, MS_PER_DOUBLING } from "../client/render/zoom.js";
import { STOPS, nearestZoom, midZoom, SURFACE_WIDE_CELLS, SURFACE_CLOSE_CELLS } from "../client/view-state.js";

let bad = 0, n = 0;
const check = (name, ok, detail = "") => { n++; if (!ok) { bad++; console.log("BAD", name, detail); } };

// Tiers as the client frames them: a system of half-height 446 at its mid, a planet of radius 6.3, the galaxy.
const systemH = (s) => 446 * STOPS.system[s], planetH = (s) => 6.3 * STOPS.planet[s] + 0.15, galaxyH = (s) => 6000 * STOPS.galaxy[s];
const gs = edgeBetween(systemH(0), galaxyH(2)), sp = edgeBetween(planetH(0), systemH(2)), ring = edgeBetween(4.0, planetH(2));
check("the system to galaxy edge lies between the system's wide end and the galaxy's close end", gs.at > zoomOf(systemH(0)) && gs.at < zoomOf(galaxyH(2)), gs);
check("a fade is at most half a doubling", gs.fade <= FADE && sp.fade <= FADE && ring.fade <= FADE);
check("a fade fits the gap", gs.at - gs.fade / 2 >= zoomOf(systemH(0)) - 1e-9 && gs.at + gs.fade / 2 <= zoomOf(galaxyH(2)) + 1e-9);
const overlap = edgeBetween(10, 8);
check("overlapping tiers take the middle and a short fade", Math.abs(overlap.at - (zoomOf(10) + zoomOf(8)) / 2) < 1e-9 && overlap.fade > 0 && overlap.fade <= FADE, overlap);

const edges = { gs, sp, ring };
const at = (h) => bandsAt(zoomOf(h), edges);
// At every tier's own framings each kind is whole or gone.
for (const [name, h, want] of [
  ["galaxy mid", galaxyH(1), { galaxy: 1, system: 0, orbits: 0, near: 0 }], ["galaxy close", galaxyH(2), { galaxy: 1, system: 0, orbits: 0 }],
  ["system wide", systemH(0), { galaxy: 0, system: 1, orbits: 1, near: 0 }], ["system close", systemH(2), { galaxy: 0, system: 1, orbits: 1, near: 0 }],
  ["planet wide", planetH(0), { galaxy: 0, system: 1, orbits: 0, near: 1 }], ["planet close", planetH(2), { orbits: 0, near: 1, close: 0 }],
  ["ship wide, in orbit", 4.0, { system: 1, near: 1, close: 1 }],
]) for (const [k, v] of Object.entries(want)) check(`${name}: ${k} is ${v}`, Math.abs(at(h)[k] - v) < 1e-9, at(h)[k]);

// Between two tiers every opacity runs one way, with no step larger than a frame of a fade would give.
for (const [name, lo, hi, kinds] of [["system to galaxy", systemH(0), galaxyH(2), ["galaxy", "system"]], ["planet to system", planetH(0), systemH(2), ["orbits", "near"]], ["ship to planet", 4.0, planetH(2), ["close"]]]) {
  for (const k of kinds) {
    let prev = at(lo)[k], dir = 0, jump = 0, turns = 0;
    for (let i = 1; i <= 400; i++) {
      const v = at(lo * (hi / lo) ** (i / 400))[k], d = v - prev;
      if (Math.abs(d) > 1e-12) { const s = Math.sign(d); if (dir && s !== dir) turns++; dir = s; }
      jump = Math.max(jump, Math.abs(d)); prev = v;
    }
    check(`${name}: ${k} is monotonic`, turns === 0, turns);
    check(`${name}: ${k} has no step`, jump < 0.08, jump.toFixed(3));
  }
}
check("the crossfade sums to one", [1, 2, 3, 4, 5].every((i) => { const b = at(systemH(0) * (galaxyH(2) / systemH(0)) ** (i / 6)); return Math.abs(b.galaxy + b.system - 1) < 1e-12; }));
check("above and below are complements", Math.abs(above(gs.at, gs) + below(gs.at, gs) - 1) < 1e-12 && Math.abs(above(gs.at, gs) - 0.5) < 1e-12);
check("with no tier under the system the orbits are drawn at every zoom", bandsAt(0, { gs, sp: null, ring: null }).orbits === 1);

// A step's length: 60 ms a doubling between 200 and 900 ms, the same both ways.
check("a short step takes the minimum", stepMs(1, 1.5) === STEP_MIN_MS && stepMs(3, 3) === STEP_MIN_MS);
check("a long step takes the maximum", stepMs(0.057, 6000) === STEP_MAX_MS);
check("a step of eight doublings takes 480 ms", stepMs(1, 256) === 8 * MS_PER_DOUBLING, stepMs(1, 256));
check("a step takes the same time both ways", stepMs(19.1, 446) === stepMs(446, 19.1));
check("a step is longer the farther it zooms", stepMs(0.54, 19.1) < stepMs(0.54, 446) && stepMs(0.54, 446) <= stepMs(0.54, 6000));

// The ground and the fade levels.
check("the ground is gone with no blend and whole by half of it", groundOpacity(0) === 0 && groundOpacity(0.5) === 1 && groundOpacity(1) === 1 && groundOpacity(0.25) > 0 && groundOpacity(0.25) < 1);
check("fade levels run 0 to FADE_LEVELS", fadeLevel(0) === 0 && fadeLevel(1) === FADE_LEVELS && fadeLevel(0.5) === FADE_LEVELS / 2 && fadeLevel(-1) === 0 && fadeLevel(2) === FADE_LEVELS);

// The zoom a view settles at on a tier it did not zoom to (plan 71, view-state.js nearestZoom): the
// one whose frame is nearest the frame on screen, never closer than where the tier opens.
{
  const wide = SURFACE_WIDE_CELLS, close = SURFACE_CLOSE_CELLS, open = midZoom("surface"), at = (z) => wide * (close / wide) ** z;
  check("the surface tier opens at 11.8 cells, the middle of its range", Math.abs(at(open) - Math.sqrt(wide * close)) < 1e-3 && Math.abs(open - 0.5) < 1e-6, at(open));
  for (const h of [30, 60, 100]) check(`a frame of ${h} cells settles at the zoom that frames ${h} cells`, Math.abs(at(nearestZoom(wide, close, h, 0, open)) / h - 1) < 1e-4, at(nearestZoom(wide, close, h, 0, open)));
  for (const h of [11, 5, 1.25, 0.2]) check(`a frame of ${h} cells, closer than the tier opens, settles where it opens`, nearestZoom(wide, close, h, 0, open) === open);
  check("a frame wider than the tier settles at its wide end", nearestZoom(wide, close, 500, 0, open) === 0);
  check("a tier with a lowest zoom is never entered below it", nearestZoom(16, 0.4, 16, 0.37, 0.37) === 0.37 && nearestZoom(16, 0.4, 16, 0.2, 0.37) === 0.2);
  check("with no frame to go by it settles where the tier opens", [NaN, 0, undefined].every((h) => nearestZoom(wide, close, h, 0, open) === open) && nearestZoom(NaN, close, 30, 0, open) === open);
}

if (bad) { console.log(`${bad} of ${n} checks failed`); process.exit(1); }
console.log(`zoom: ${n} checks pass`);
