// The goals panel (plan 52) and the How to play sheet: the goals track of sim/goals.ts as vector jgs
// text under the top-left telemetry, compact (the step to do and its how) or full (every step, by a
// tap on it), hidden by its close button or J and shown again from the overflow or J; and a framed
// sheet of seven lines on the keys and touch, from the overflow or H, closed by a tap or Escape.
import { textRegion, colsFor } from "./ascii.js";
import { goalsFor } from "./sim/index.js";
import { narrow } from "./topleft.js";

const KEY = "exo.goals";
const HOW = [
  ["GOAL", "climb from a rover on the home planet to a warp drive, as a crew"],
  ["MOVE", "your rover drives (WASD, drag to drive); weld a Thruster and carry Carbon to fly"],
  ["ZOOM", "wheel, pinch, - and =; tap your ship or a base to step in; Esc steps out"],
  ["MINE", "drive over a field and Scoop (C), or tap a deposit; the Kit refines on its own"],
  ["BUILD", "at a base Edit (V), pick a block in the drawer, tap a cell; right-click or two fingers delete"],
  ["POWER", "Solar panels feed machines; a grey block names what it needs"],
  ["JOBS", "the depot posts carry jobs: dock there, bring the goods, take the pay; More > Jobs"],
  ["NAVIGATE", "Go and Haul live in the Navigate menu on the left; double-click the ground to drive there"],
  ["CREW", "you all start on one planet; bases and unlocks are shared; More (...) lists every action; J goals, H this sheet"],
];

export function createGoals(host, textHost, closeBtn, onChange = () => {}) {
  let mode = localStorage.getItem(KEY) || "open", key = "";
  const region = textRegion(textHost, { align: "left", cols: () => colsFor(Math.min(innerWidth - 60, 420)), wrap: true });
  const set = (m) => { mode = m; localStorage.setItem(KEY, m); key = ""; };
  textHost.addEventListener("click", () => { if (mode !== "hidden") { set(mode === "full" ? "open" : "full"); update(last.state, last.ship, true); } });
  closeBtn.addEventListener("click", () => { set("hidden"); update(last.state, last.ship, true); });
  let last = { state: null, ship: null };
  function lines(v) {
    const head = [[`GOALS ${v.count}/${v.total}`, "flag"], [`${v.base}`, "dim"]];
    if (v.next < 0) return [head, [["> ALL DONE: THE GALAXY IS OPEN", "accent"]]];
    // The full list shows the steps done and the next one; later steps stay hidden until they are next.
    if (mode === "full") return [head, ...v.steps.flatMap((s, i) => s.done || i === v.next ? [[[`${s.done ? "[x]" : ">" } ${s.title.toUpperCase()}`, s.done ? "dim" : "accent"]]] : []), [[`${v.steps[v.next].how.toUpperCase()}`, "dim"]]];
    const s = v.steps[v.next];
    // A phone: one line, the count and the step; a tap shows every step.
    if (narrow()) return [[[`GOALS ${v.count}/${v.total} `, "flag"], [`> ${s.title.toUpperCase()}`, "accent"]]];
    const hint = v.count === 0 ? [[[ "TAP FOR EVERY STEP; H: HOW TO PLAY", "dim"]]] : [];
    return [head, [[`> ${s.title.toUpperCase()}`, "accent"]], [[`${s.how.toUpperCase()}`, "dim"]], ...hint];
  }
  /** Redraws from the state when what it shows changed; returns the panel's text. */
  function update(state, ship, force = false) {
    last = { state, ship };
    host.hidden = mode === "hidden" || !state || !ship;
    if (host.hidden) { if (force) onChange(); return ""; }
    const v = goalsFor(state, ship), k = `${mode}|${narrow()}|${v.base}|${v.steps.map((s) => +s.done).join("")}`;
    if (k === key && !force) return region.text();
    const fresh = key !== "" && key.split("|")[0] === mode && key.split("|")[1] === String(narrow()) && key !== k;
    key = k;
    region.set(lines(v), { flicker: fresh ? true : false });
    onChange();
    return region.text();
  }
  return {
    update,
    get mode() { return mode; },
    /** J: hidden and shown; the overflow's row shows it in full. */
    toggle() { set(mode === "hidden" ? "open" : "hidden"); update(last.state, last.ship, true); },
    show(full = false) { set(full ? "full" : "open"); update(last.state, last.ship, true); },
  };
}

export function createHowTo(host) {
  const region = textRegion(host, { frame: true, left: true, wrap: true, cols: () => colsFor(Math.min(innerWidth - 20, 560)) });
  const open = () => { host.hidden = false; region.set([[[ "HOW TO PLAY", "flag"]], "", ...HOW.map(([k, t]) => `${(k + ":").padEnd(10)}${t.toUpperCase()}`), "", "TAP TO CLOSE"], { flicker: true }); };
  const close = () => { host.hidden = true; localStorage.setItem("exo.howtoSeen", "1"); };
  host.addEventListener("click", () => { close(); });
  return { open, close, toggle() { if (host.hidden) open(); else close(); }, get isOpen() { return !host.hidden; }, text: () => region.text() };
}
