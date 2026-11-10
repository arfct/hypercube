// The goals panel (plan 52) and the How to play sheet: the goals track of sim/goals.ts as vector jgs
// text under the top-left telemetry, compact (the step to do and its how) or full (every step, by a
// tap on it), hidden by its close button or J and shown again from the overflow or J; and a framed
// sheet of seven lines on the keys and touch, from the overflow or H, closed by a tap or Escape.
import { textRegion, colsFor } from "./ascii.js";
import { goalsFor } from "./sim/index.js";
import { narrow } from "./topleft.js";

const KEY = "exo.goals";
// How to play: short sections, each a heading over [keys, what they do] rows. The keys sit in a
// column KEY_COLS wide and each row's text wraps under its own start, not under the keys.
const HOW = [
  ["THE GOAL", [
    ["", "Climb from a rover on the home planet to a warp drive, as a crew. The checklist (J) names the next step."],
  ]],
  ["DRIVE", [
    ["WASD", "drive; Shift drives fast"],
    ["DOUBLE-CLICK", "the ground: drive there; a rock: harvest it; another ship: follow it"],
    ["SHIFT", "with a double-click, queue the order after the others (touch: hold the second tap); the path is drawn on the ground"],
    ["NAVIGATE", "the menu on the left: Go to what is selected, Haul to your base, Home"],
  ]],
  ["GATHER", [
    ["C", "Collect: the builder walks ore back from the nearest field; the Kit in your cockpit refines it"],
    ["I", "inventory"],
  ]],
  ["BUILD", [
    ["V", "build mode, from any zoom: the base in reach, else your ship; pick a block from the row or the window, tap a cell, Shift-drag a run (a plain drag pans); X deletes, Z undoes; V or Esc goes back"],
    ["K", "the build window: Base or Ship at its left; every block by tab, what it gives and what it takes; All also lists what is not learned yet"],
    ["PLACE", "the build window's Base side with no base in reach: Place base here, on open ground"],
    ["ZOOM", "wheel, pinch, - and =: smooth within a level, a stop at its end; zoom again to step to the next; Esc steps out"],
  ]],
  ["CLIMB", [
    ["", "Copper and Quartz build the first base. Iron and a Flight engine Mk2 cross the mountains to other faces. Launch thrusters burn Propellant to orbit and the moon; the moon's Titanium makes Launch thrusters Mk2 for the system; traders and other planets make the Warp core, and a Condenser's gases its Quintessence."],
  ]],
  ["MORE", [
    ["...", "every action that can run here"],
    ["P  /", "crew, chat"],
    ["F10", "fullscreen on or off"],
    ["H", "this sheet; also in Settings"],
  ]],
];
const KEY_COLS = 14;


export function createGoals(host, textHost, closeBtn, onChange = () => {}) {
  let mode = localStorage.getItem(KEY) || "open", key = "";
  const cols = () => colsFor(Math.min(innerWidth - 60, 420)), region = textRegion(textHost, { align: "left", cols });
  const set = (m) => { mode = m; localStorage.setItem(KEY, m); key = ""; };
  textHost.addEventListener("click", () => { if (mode !== "hidden") { set(mode === "full" ? "open" : "full"); update(last.state, last.ship, true); } });
  closeBtn.addEventListener("click", () => { set("hidden"); update(last.state, last.ship, true); });
  let last = { state: null, ship: null };
  // Every line has a two-column gutter: a step's "> " (or a done step's "x ") hangs in it and the rest of
  // the text, wrapped lines included, lines up on one left edge after it.
  const GUTTER = 2;
  const wrapTo = (text, cols) => {
    const out = []; let line = "";
    for (const word of text.split(" ")) { if (line && line.length + 1 + word.length > cols) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word; }
    if (line) out.push(line);
    return out;
  };
  const hang = (mark, text, role) => wrapTo(text, Math.max(8, cols() - GUTTER)).map((t, i) => [[`${(i ? "" : mark).padEnd(GUTTER)}${t}`, role]]);
  function lines(v) {
    const head = [[`${"".padEnd(GUTTER)}CHECKLIST ${v.count}/${v.total}`, "flag"], [` ${v.base}`, "dim"]];
    if (v.next < 0) return [head, ...hang(">", "ALL DONE: THE GALAXY IS OPEN", "accent")];
    const s = v.steps[v.next];
    // The full list shows the steps done and the next one; later steps stay hidden until they are next.
    if (mode === "full") return [head, ...v.steps.flatMap((st, i) => (st.done ? hang("x", st.title.toUpperCase(), "dim") : i === v.next ? hang(">", st.title.toUpperCase(), "accent") : [])), ...hang("", s.how.toUpperCase(), "dim")];
    // A phone: one line, the count and the step; a tap shows every step.
    if (narrow()) return [[[`CHECKLIST ${v.count}/${v.total} `, "flag"], [`> ${s.title.toUpperCase()}`, "accent"]]];
    const hint = v.count === 0 ? hang("", "TAP FOR EVERY STEP; H: HOW TO PLAY", "dim") : [];
    return [head, ...hang(">", s.title.toUpperCase(), "accent"), ...hang("", s.how.toUpperCase(), "dim"), ...hint];
  }
  /** Redraws from the state when what it shows changed; returns the panel's text. */
  function update(state, ship, force = false) {
    last = { state, ship };
    host.hidden = mode === "hidden" || !state || !ship;
    if (host.hidden) { if (force) onChange(); return ""; }
    const v = goalsFor(state, ship), k = `${mode}|${narrow()}|${v.base}|${v.steps.map((s) => +s.done).join("")}|${cols()}`;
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
  const cols = () => colsFor(Math.min(innerWidth - 20, 560)) - 4;
  const region = textRegion(host, { frame: true, left: true, cols: () => cols() + 4 });
  const wrapTo = (text, n) => { const out = []; let line = ""; for (const w of text.split(" ")) { if (line && line.length + 1 + w.length > n) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; } if (line) out.push(line); return out; };
  const sheet = () => {
    const out = [[["HOW TO PLAY", "flag"]]];
    for (const [head, rows] of HOW) {
      out.push("", [[head, "accent"]]);
      for (const [k, t] of rows) {
        const indent = k ? KEY_COLS : 0, text = wrapTo(t.toUpperCase(), Math.max(10, cols() - indent));
        text.forEach((l, i) => out.push(k ? [[i ? "".padEnd(indent) : k.padEnd(indent), "flag"], [l, "dim"]] : [[l, "dim"]]));
      }
    }
    out.push("", [["TAP TO CLOSE", "accent"]]);
    return out;
  };
  const open = () => { host.hidden = false; region.set(sheet(), { flicker: true }); };
  const close = () => { host.hidden = true; localStorage.setItem("exo.howtoSeen", "1"); };
  host.addEventListener("click", () => { close(); });
  return { open, close, toggle() { if (host.hidden) open(); else close(); }, get isOpen() { return !host.hidden; }, text: () => region.text() };
}
