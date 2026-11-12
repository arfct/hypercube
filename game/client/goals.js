// The goals panel (plan 52) and the How to play sheet: the goals track of sim/goals.ts as vector jgs
// text under the top-left telemetry, compact (the step to do and its how) or full (every step, by a
// tap on it), hidden by its close button or J and shown again from the overflow or J; and a framed
// sheet of short sections, from Settings or H, closed by its button, a tap outside or Escape. The sheet sits in a
// box no taller than the screen that scrolls (plan 64), and on a coarse pointer it names the bar's buttons and the
// gestures in place of the keys.
import { textRegion, colsFor } from "./ascii.js";
import { modal } from "@arfct/system-ascii";
import { setCloseHit } from "./ui/close.js";
import { cell } from "./ui/paint.js";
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
// The same sheet for a coarse pointer (plan 64): the bar's buttons by name and the gestures; no key is named.
// A finger drives by a drag from anywhere on the view, or by orders.
const HOW_TOUCH = [
  ["THE GOAL", [
    ["", "Climb from a rover on the home planet to a warp drive, as a crew. The checklist under the top-left readout names the next step; tap it for every step."],
  ]],
  ["DRIVE", [
    ["DRAG", "one finger, from anywhere on the ground view: drive. The way you drag is the way you go, further is faster, lift to stop. It ends the autopilot's orders"],
    ["DOUBLE-TAP", "the ground: drive there; a rock: harvest it; another ship: follow it"],
    ["AND HOLD", "double-tap and hold the second tap: queue the order after the others; the path is drawn on the ground"],
    ["AUTOPILOT", "the first button on the left: Go to what is selected, Haul to your base, Home"],
    ["PAN", "two fingers pan the ground view; driving brings it back to your ship. In orbit, the system, the galaxy and build mode one finger pans"],
  ]],
  ["GATHER", [
    ["COLLECT", "the loader button on the right: the builder walks ore back from the nearest field; the Kit in your cockpit refines it"],
    ["INVENTORY", "the box button on the left: cargo, the base in reach and its machines"],
  ]],
  ["BUILD", [
    ["EDIT", "the compass button on the left, from any zoom: the base in reach, else your ship; pick a block from the row or the window, tap a cell; Delete and Undo join the bar; Edit again goes back"],
    ["WINDOW", "More, then Build window: Base or Ship at its left; every block by tab, what it gives and what it takes; All also lists what is not learned yet"],
    ["PLACE", "the build window's Base side with no base in reach: Place base here, on open ground"],
    ["ZOOM", "pinch: smooth within a level, a stop at its end; pinch again to step to the next. The magnifier button lists the levels"],
  ]],
  ["CLIMB", HOW[4][1]],
  ["MORE", [
    ["...", "the last button on the right: every action that can run here, the checklist, the away log, Settings"],
    ["CREW", "tap the crew line under the checklist for the crew and chat"],
    ["THIS SHEET", "More, Settings, How to play"],
  ]],
];
const KEY_COLS = 14;
/** True where the main pointer is a finger: the how-to names buttons and gestures there, not keys. */
export const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;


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
    const hint = v.count === 0 ? hang("", coarse() ? "TAP FOR EVERY STEP" : "TAP FOR EVERY STEP; H: HOW TO PLAY", "dim") : [];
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
  // The host is the dimmed backdrop; .box is the scrolling sheet (max-height: calc(100dvh - 20px), index.html) with the
  // text region and a close button that stays at its top right corner while the text scrolls.
  const box = document.createElement("div"), body = document.createElement("div"), x = document.createElement("button");
  box.className = "box"; box.tabIndex = 0; body.className = "body";
  x.type = "button"; x.className = "ib hx"; x.setAttribute("aria-label", "Close how to play"); x.innerHTML = `<span class="ms">close</span>`;
  box.append(x, body); host.replaceChildren(box);
  // The box's scrollbar and border take 26 px of the width; the frame takes four columns.
  const cols = () => colsFor(Math.min(innerWidth - 46, 560)) - 4;
  // The close is drawn on the frame's title bar and the button laid over it (client/ui/close.js).
  // The sheet's name is on the title bar, left of the close.
  const region = textRegion(body, { frame: true, left: true, title: "HOW TO PLAY", close: { id: "close", label: "CLOSE" }, cols: () => cols() + 4 });
  const placeX = () => {
    const ub = body.querySelector(".ui-box");
    if (!ub || host.hidden) return;
    const c = cell(), b = box.getBoundingClientRect(), u = ub.getBoundingClientRect();
    const n = Math.round(u.width / c.w);
    if (n < 6) return;
    const left = u.left - b.left + box.scrollLeft + (n - 4) * c.w, top = u.top - b.top + box.scrollTop;
    Object.assign(x.style, { left: `${left}px`, top: `${top}px`, width: `${2 * c.w}px`, height: `${c.h}px` });
    // The 44 px hit: no growth above the sheet's top, the rest below.
    const gx = Math.max(0, (44 - 2 * c.w) / 2), gy = Math.max(0, (44 - c.h) / 2);
    setCloseHit(x, { l: gx, t: 0, r: Math.min(gx, 2 * c.w), b: 2 * gy }, 1);
  };
  // Scrolled past the title bar, the close stays reachable: pinned at the box's top right as a
  // plain 44 px icon button until the title bar is back in view.
  const pinX = () => {
    const c = cell();
    const stuck = box.scrollTop > c.h;
    x.classList.toggle("hx-stuck", stuck);
    // Stuck, the button is sticky (buildwin.css), so its place never depends on a scrollTop read
    // that a touch fling can overtake.
    if (stuck) Object.assign(x.style, { left: "", top: "", width: "", height: "" });
    else placeX();
  };
  box.addEventListener("scroll", pinX, { passive: true });
  new ResizeObserver(pinX).observe(body);
  const wrapTo = (text, n) => { const out = []; let line = ""; for (const w of text.split(" ")) { if (line && line.length + 1 + w.length > n) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; } if (line) out.push(line); return out; };
  const sheet = () => {
    const out = [];
    for (const [head, rows] of coarse() ? HOW_TOUCH : HOW) {
      if (out.length) out.push("");
      out.push([[head, "accent"]]);
      for (const [k, t] of rows) {
        const indent = k ? KEY_COLS : 0, text = wrapTo(t.toUpperCase(), Math.max(10, cols() - indent));
        text.forEach((l, i) => out.push(k ? [[i ? "".padEnd(indent) : k.padEnd(indent), "flag"], [l, "dim"]] : [[l, "dim"]]));
      }
    }
    return out;
  };
  // Open, the sheet is a modal: Tab stays inside, Escape closes.
  let unmodal = null;
  const open = () => { host.hidden = false; region.set(sheet(), { flicker: true }); requestAnimationFrame(pinX); box.scrollTop = 0; box.focus({ preventScroll: true }); unmodal ??= modal(host, { initial: box, onClose: () => { unmodal = null; if (!host.hidden) close(); } }); };
  const close = () => { host.hidden = true; localStorage.setItem("exo.howtoSeen", "1"); const u = unmodal; unmodal = null; u?.(); };
  x.addEventListener("click", close);
  // A tap on the backdrop closes; a tap or a drag on the sheet scrolls it and leaves it open.
  host.addEventListener("click", (e) => { if (e.target === host) close(); });
  return { open, close, toggle() { if (host.hidden) open(); else close(); }, get isOpen() { return !host.hidden; }, text: () => region.text() };
}
