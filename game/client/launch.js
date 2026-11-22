// The launch (plan 72, workstream D; Decision 5): a crew's first launch counts down from 10 on screen, a tap
// anywhere or Escape cancelling it, and then the launch is sent; later launches are sent at once. Every launch
// then plays the lift-off: the ship climbs off the ground, the face sinks into the body below and the view pulls
// out to orbit, all three read from one number, the ship's height (liftAt); under reduced motion it is a cut.
//
// One way in: startLaunch(send), where send() delivers the launch message. Nothing here knows who asked.
// The countdown and the timeline are pure (scripts/launch-path.mjs runs them in Node); the page parts are given
// by main.js through initLaunch, so this module imports no DOM and nothing of main.js.
import { crewOf } from "./sim/index.js";

export const COUNT_FROM = 10, COUNT_STEP_MS = 1000;
// The lift-off's length: about four seconds the first time, half that after.
export const LIFT_FIRST_MS = 4000, LIFT_MS = 2000;
// The share of the lift-off in which the ship climbs straight up, before the view has pulled out far.
export const RISE_SHARE = 0.3;
// How high the ship climbs over the ground, in its own blocks.
export const RISE_BLOCKS = 8;

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
// The height over the lift-off's time: a sine ease, gentler in the middle than the camera's cubic, so the stretch in
// which the face turns into the solid is not over in a few frames. The view is given the same curve (main.js), so
// the frame and the height agree frame by frame.
export const liftEase = (t) => (1 - Math.cos(Math.PI * clamp01(t))) / 2;

/** Whether a launch of this ship would be its crew's first: no ship of the crew has the goals' orbit step (sim/goals.ts). */
export function isFirstLaunch(state, ship) {
  if (!state || !ship) return false;
  const tracks = state.goals?.tracks ?? {}, crew = crewOf(state, ship.id);
  return ![ship.id, ...(crew?.members ?? [])].some((id) => tracks[id]?.orbit !== undefined);
}
export const liftMs = (first) => (first ? LIFT_FIRST_MS : LIFT_MS);

/**
 * A countdown: onTick(n) at once with `from`, then each step with one less; at zero onTick(0) and onDone().
 * cancel() stops it and calls onCancel(), once, and only before zero. setTimer and clearTimer default to the page's.
 */
export function createCountdown({ from = COUNT_FROM, stepMs = COUNT_STEP_MS, onTick, onDone, onCancel, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let n = from, timer = null, over = false;
  const step = () => {
    onTick?.(n);
    if (over) return; // cancelled from inside the tick
    if (n <= 0) { over = true; timer = null; onDone?.(); return; }
    timer = setTimer(() => { n--; step(); }, stepMs);
  };
  const c = {
    get n() { return n; },
    get over() { return over; },
    cancel() { if (over) return false; over = true; if (timer !== null) clearTimer(timer); timer = null; onCancel?.(); return true; },
  };
  step();
  return c;
}

/**
 * The lift-off at u, the share of its time gone (0 to 1):
 *   h     the ship's height, 0 on the ground and 1 in orbit; the face's blend and the view are functions of it
 *   rise  how far the ship has climbed straight up off the ground (whole by RISE_SHARE of the time)
 */
export function liftAt(u) {
  const t = clamp01(u);
  return { u: t, h: liftEase(t), rise: smooth(t / RISE_SHARE) };
}
/** The frame's half-height at height h, between the framing the ship left (h0) and orbit's (h1): geometric, as the camera steps. */
export const liftHalfH = (h, h0, h1) => (h0 > 0 && h1 > 0 ? h0 * (h1 / h0) ** clamp01(h) : h1);
/** How far the ship has gone from where it stood to its place in orbit at height h: the share of the frame's growth, so it stays in frame. */
export function liftShare(h, h0, h1) {
  if (!(Math.abs(Math.log(h1 / h0)) > 0.01)) return clamp01(h);
  return clamp01((liftHalfH(h, h0, h1) - h0) / (h1 - h0));
}

// ---- the lift-off in flight: one at a time, your own ship's ----
// { planet, face, x, y: where it stood, in the sim's surface units; t0, ms; h0, h1: the frame's half-height at each end }
let lift = null;
export function beginLift(l) { lift = { ...l }; return lift; }
export function endLift() { const was = !!lift; lift = null; return was; }
/** The lift-off now: its record with liftAt's u, h and rise; null when none is in flight (it ends itself at u = 1). */
export function liftNow(now) {
  if (!lift) return null;
  const u = (now - lift.t0) / lift.ms;
  if (!(u < 1)) { lift = null; return null; }
  return { ...lift, ...liftAt(u) };
}
/** The face a lift-off holds as the ground of body `id` while it is in flight, or null. */
export const liftFace = (id) => (lift && lift.planet === id ? lift.face : null);

// ---- the one way in ----
// page: { first(): whether a launch now would be the crew's first; valid(): whether the ship can still launch;
//         show(n | null): draws the count, null takes it down; cancelled(): told when the player cancels }
let page = null, count = null;
export function initLaunch(p) { page = p; }
/** The number the count shows, or null when none runs. */
export const launchCount = () => (count ? count.n : null);
/** Cancels the count; false when none runs. */
export function cancelLaunch() { return count ? count.cancel() : false; }
/**
 * Launches: send() delivers the launch. A crew's first is counted down from COUNT_FROM first and sent at zero
 * unless cancelled; any other is sent at once. A call while a count runs is dropped. Returns whether a count runs.
 */
export function startLaunch(send) {
  if (count) return true;
  if (!page || !page.first()) { send(); return false; }
  count = createCountdown({
    onTick: (n) => {
      // The ship drove on to a pad, ran dry or left the ground some other way: the count is void.
      if (n > 0 && n < COUNT_FROM && page.valid && !page.valid()) { count.cancel(); return; }
      if (n > 0) page.show(n);
    },
    onDone: () => { count = null; page.show(null); send(); },
    onCancel: () => { count = null; page.show(null); page.cancelled?.(); },
  });
  return true;
}

const CSS = `
#launchCount { position:fixed; inset:0; z-index:7; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:calc(var(--cell-h, 17.5px) * 1.5); padding-bottom:38vh; box-sizing:border-box; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }
#launchCount[hidden] { display:none; }
/* On a narrow screen the guide and the view controls fill the top: the count goes under the ship. */
@media (max-width: 700px) { #launchCount { padding-bottom:0; padding-top:34vh; } }
#launchCount .lc { display:flex; justify-content:center; pointer-events:none; }
#launchCount .lc-n { transform:scale(4); transform-origin:center; margin:calc(var(--cell-h, 17.5px) * 1.5) 0; }
`;
/**
 * The count on screen: LAUNCH IN, the number four cells tall, TAP TO CANCEL, in cells (client/ascii.js's
 * textRegion, given so this module imports no DOM). The whole screen takes the tap that cancels, and Escape does too.
 * Returns { show(n | null), text() }.
 */
export function createCountView({ textRegion, cancel, coarse = () => false }) {
  const style = document.createElement("style"); style.textContent = CSS; document.head.append(style);
  const host = document.createElement("div"); host.id = "launchCount"; host.hidden = true; host.setAttribute("role", "alertdialog"); host.setAttribute("aria-label", "Launch countdown: tap to cancel");
  const line = (cls) => { const e = document.createElement("div"); e.className = `lc ${cls}`; host.append(e); return textRegion(e, { cols: () => 28 }); };
  const head = line("lc-h"), num = line("lc-n"), foot = line("lc-f");
  document.body.append(host);
  host.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); cancel(); });
  addEventListener("keydown", (e) => { if (host.hidden || e.code !== "Escape") return; e.preventDefault(); e.stopImmediatePropagation(); cancel(); }, true);
  let shown = null;
  return {
    host,
    show(n) {
      shown = n ?? null; host.hidden = shown === null;
      if (shown === null) return;
      host.dataset.n = String(shown);
      head.set([[["LAUNCH IN", "dim"]]]); num.set([[[String(shown), "flag"]]]); foot.set([[[coarse() ? "TAP TO CANCEL" : "CLICK OR ESC TO CANCEL", "dim"]]]);
    },
    text: () => (shown === null ? null : `LAUNCH IN ${shown}`),
  };
}
