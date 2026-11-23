// The launch (plan 72, workstream D; client/launch.js): the first launch's count from 10, its cancel, and that a
// later launch sends at once; the lift-off's timeline, one height that the ship's climb, the face's blend and the
// frame are functions of, each monotone from the ground to orbit; and the predicate that starts the pull-out.
import { COUNT_FROM, LIFT_FIRST_MS, LIFT_MS, RISE_SHARE, createCountdown, liftAt, liftEase, liftHalfH, liftShare, liftMs, isFirstLaunch, initLaunch, startLaunch, cancelLaunch, launchCount, beginLift, endLift, liftNow, liftFace } from "../client/launch.js";
import { liftBlend, faceBlend } from "../client/render/faceground.js";
import { liftedOff } from "../client/view-state.js";

let bad = 0, n = 0;
const ok = (name, pass, detail) => { n++; if (!pass) { bad++; console.log("BAD", name, detail === undefined ? "" : JSON.stringify(detail)); } };

// A clock the test steps: timers fire in order as it is advanced.
function clock() {
  let now = 0, id = 0; const q = new Map();
  return {
    set: (fn, ms) => { q.set(++id, { at: now + ms, fn }); return id; },
    clear: (i) => q.delete(i),
    run(ms) { const end = now + ms; for (;;) { const next = [...q.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; q.delete(next[0]); now = next[1].at; next[1].fn(); } now = end; },
    pending: () => q.size,
  };
}

// ---- the count ----
{
  const c = clock(), ticks = []; let done = 0, cancelled = 0;
  const cd = createCountdown({ onTick: (k) => ticks.push(k), onDone: () => done++, onCancel: () => cancelled++, setTimer: c.set, clearTimer: c.clear });
  ok("the count starts at 10 at once", ticks.join() === "10" && cd.n === COUNT_FROM && done === 0, ticks);
  c.run(999); ok("and holds for a second", ticks.join() === "10");
  c.run(1); ok("then 9", ticks.join() === "10,9");
  c.run(8000); ok("down to 1 after nine seconds, nothing sent", ticks.join() === "10,9,8,7,6,5,4,3,2,1" && done === 0, ticks);
  c.run(1000); ok("zero at ten seconds: done once", ticks.at(-1) === 0 && done === 1 && cancelled === 0 && cd.over, { ticks, done });
  ok("a cancel after zero does nothing", cd.cancel() === false && cancelled === 0);
  c.run(5000); ok("and no timer is left", c.pending() === 0 && done === 1);
}
{
  const c = clock(), ticks = []; let done = 0, cancelled = 0;
  const cd = createCountdown({ onTick: (k) => ticks.push(k), onDone: () => done++, onCancel: () => cancelled++, setTimer: c.set, clearTimer: c.clear });
  c.run(3500);
  ok("a cancel mid-count stops it", cd.cancel() === true && cancelled === 1 && ticks.join() === "10,9,8,7", ticks);
  c.run(20000);
  ok("nothing is sent after a cancel", done === 0 && ticks.length === 4 && c.pending() === 0);
  ok("a second cancel does nothing", cd.cancel() === false && cancelled === 1);
}

// ---- the first launch ----
{
  const ship = { id: "s1" }, mate = { id: "s2" };
  const solo = { goals: { tracks: {} }, ships: [ship], crews: [] };
  ok("a ship with no orbit step: its first launch", isFirstLaunch(solo, ship) === true);
  ok("with the orbit step done: not the first", isFirstLaunch({ ...solo, goals: { tracks: { s1: { orbit: 120 } } } }, ship) === false);
  ok("another goal done does not count", isFirstLaunch({ ...solo, goals: { tracks: { s1: { land: 3 } } } }, ship) === true);
  ok("no state, no ship: not a first launch", isFirstLaunch(null, ship) === false && isFirstLaunch(solo, null) === false);
  ok("a state with no goals: the first", isFirstLaunch({ ships: [ship], crews: [] }, ship) === true);
  void mate;
}
ok("the first lift-off is about four seconds, later ones shorter", liftMs(true) === LIFT_FIRST_MS && liftMs(false) === LIFT_MS && LIFT_FIRST_MS >= 3000 && LIFT_FIRST_MS <= 5000 && LIFT_MS < LIFT_FIRST_MS);

// ---- startLaunch: the one way in ----
{
  const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout, c = clock();
  globalThis.setTimeout = c.set; globalThis.clearTimeout = c.clear;
  try {
    let first = true, valid = true, sent = 0, cancelled = 0; const shown = [];
    initLaunch({ first: () => first, valid: () => valid, show: (k) => shown.push(k), cancelled: () => cancelled++ });
    ok("a first launch starts a count and sends nothing", startLaunch(() => sent++) === true && sent === 0 && launchCount() === 10 && shown.join() === "10", { sent, shown });
    ok("a second press while it counts is dropped", startLaunch(() => sent++) === true && sent === 0 && shown.length === 1);
    c.run(4200);
    ok("the count is shown as it runs", shown.join() === "10,9,8,7,6" && launchCount() === 6, shown);
    ok("cancel takes it down and tells the page", cancelLaunch() === true && launchCount() === null && shown.at(-1) === null && cancelled === 1 && sent === 0, shown);
    c.run(20000); ok("and nothing is sent after", sent === 0);
    ok("no count: cancel is false", cancelLaunch() === false);
    shown.length = 0;
    startLaunch(() => sent++); c.run(9999);
    ok("not sent at 9.999 s", sent === 0 && launchCount() === 1);
    c.run(1);
    ok("sent once at zero, the count taken down", sent === 1 && launchCount() === null && shown.length === 11 && shown.slice(0, 10).join() === "10,9,8,7,6,5,4,3,2,1" && shown.at(-1) === null, shown);
    first = false; shown.length = 0;
    ok("a later launch is sent at once with no count", startLaunch(() => sent++) === false && sent === 2 && shown.length === 0 && launchCount() === null);
    first = true; shown.length = 0;
    startLaunch(() => sent++); c.run(2000); valid = false; c.run(1000);
    ok("the count is void when the ship can no longer launch", launchCount() === null && cancelled === 2 && sent === 2 && shown.at(-1) === null, { shown, cancelled, sent });
    c.run(20000); ok("and sends nothing", sent === 2 && c.pending() === 0);
  } finally { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; }
}

// ---- the lift-off's timeline ----
{
  const a = liftAt(0), z = liftAt(1);
  ok("on the ground at the start", a.h === 0 && a.rise === 0 && a.u === 0, a);
  ok("in orbit at the end", Math.abs(z.h - 1) < 1e-12 && z.rise === 1, z);
  ok("clamped outside 0..1", liftAt(-3).h === 0 && Math.abs(liftAt(7).h - 1) < 1e-12);
  let mono = true, jump = 0, prev = a;
  for (let i = 1; i <= 1000; i++) { const s = liftAt(i / 1000); if (s.h < prev.h - 1e-12 || s.rise < prev.rise - 1e-12) mono = false; jump = Math.max(jump, s.h - prev.h, s.rise - prev.rise); prev = s; }
  ok("the height and the climb never fall", mono);
  ok("and never jump", jump < 0.01, jump);
  ok("the ship has climbed whole by the rise's share, the view barely out", liftAt(RISE_SHARE).rise === 1 && liftAt(RISE_SHARE).h < 0.25, liftAt(RISE_SHARE));
  ok("the height is the ease the camera is given", liftAt(0.37).h === liftEase(0.37) && Math.abs(liftEase(0.5) - 0.5) < 1e-12);
  // The frame, the face and the ship's way out, from a surface framing (half-height 12) to orbit's (600).
  const h0 = 12, h1 = 600, near = 40, far = 300;
  ok("the frame starts where the ship left and ends at orbit", Math.abs(liftHalfH(0, h0, h1) - h0) < 1e-9 && Math.abs(liftHalfH(1, h0, h1) - h1) < 1e-9);
  ok("the frame is geometric in the height", Math.abs(liftHalfH(0.5, h0, h1) - Math.sqrt(h0 * h1)) < 1e-9);
  let bm = true, hm = true, sm = true, pb = 1, ph = h0, ps = 0, mid = 0;
  for (let i = 0; i <= 1000; i++) {
    const h = liftAt(i / 1000).h, b = liftBlend(h, h0, h1, near, far), hh = liftHalfH(h, h0, h1), s = liftShare(h, h0, h1);
    if (b > pb + 1e-12) bm = false; if (hh < ph - 1e-9) hm = false; if (s < ps - 1e-12) sm = false;
    if (Math.abs(b - faceBlend(hh, near, far)) > 1e-12) bm = false;
    if (b > 0 && b < 1) mid++;
    pb = b; ph = hh; ps = s;
  }
  ok("the face's blend never rises and is the zoom's blend at the frame the height gives", bm);
  ok("the frame never narrows", hm);
  ok("the ship's way out never turns back", sm);
  ok("the face is whole on the ground and gone in orbit", liftBlend(0, h0, h1, near, far) === 1 && liftBlend(1, h0, h1, near, far) === 0);
  ok("and turns over a stretch of the lift-off, not in one frame", mid > 100, mid);
  ok("the ship's way out is the share of the frame's growth", liftShare(0, h0, h1) === 0 && liftShare(1, h0, h1) === 1 && Math.abs(liftShare(0.5, h0, h1) - (Math.sqrt(h0 * h1) - h0) / (h1 - h0)) < 1e-12);
  ok("with no growth of the frame it is the height", liftShare(0.4, 50, 50) === 0.4);
}

// ---- the lift-off in flight ----
{
  ok("none in flight at first", liftNow(0) === null && liftFace("p1") === null);
  beginLift({ planet: "p1", face: 3, x: 10, y: 20, t0: 1000, ms: 4000, h0: 12, h1: 600 });
  const m = liftNow(3000);
  ok("half way through: the record with its height", !!m && m.planet === "p1" && m.face === 3 && Math.abs(m.u - 0.5) < 1e-12 && Math.abs(m.h - 0.5) < 1e-12 && m.rise === 1, m);
  ok("the face it left is held as the body's ground", liftFace("p1") === 3 && liftFace("p2") === null);
  ok("it ends itself at its length", liftNow(5000) === null && liftFace("p1") === null && liftNow(3000) === null);
  beginLift({ planet: "p1", face: 3, x: 0, y: 0, t0: 0, ms: 4000, h0: 12, h1: 600 });
  ok("endLift ends it at once", endLift() === true && liftNow(100) === null && endLift() === false);
}

// ---- what starts the pull-out ----
{
  const ground = { planet: "p1", face: 0 };
  ok("off the ground and holding: a lift-off", liftedOff(ground, { holding: "p1" }) === true);
  ok("still on the surface: none", liftedOff(ground, { surface: "p1", holding: null }) === false);
  ok("on a pad or in warp: none", liftedOff(ground, { pad: "x", holding: "p1" }) === false && liftedOff(ground, { warp: {}, holding: "p1" }) === false);
  ok("was not on the ground: none", liftedOff(null, { holding: "p1" }) === false);
  ok("no ship: none", liftedOff(ground, null) === false);
}

console.log(bad ? `launch-path: ${bad} of ${n} FAILED` : `launch-path: all ${n} checks passed`);
process.exit(bad ? 1 : 0);
