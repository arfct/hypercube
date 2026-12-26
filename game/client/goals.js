// The How to play sheet (plan 52): a framed sheet of short sections, from Settings or H, closed by its button, a tap
// outside or Escape. The checklist panel that lived here went with plan 52's amendment of 2026-11-15: the build
// window guides with a dot on what to make next (sim/goals.ts guideFor, client/picker.js). The sheet sits in a
// box no taller than the screen that scrolls (plan 64), and on a coarse pointer it names the bar's buttons and the
// gestures in place of the keys.
import { textRegion, colsFor } from "./ascii.js";
import { modal } from "@arfct/system-ascii";
import { setCloseHit } from "./ui/close.js";
import { cell } from "./ui/paint.js";
import { introOpening, HOWTO_STORY, climbLines, wrapTo } from "./lore.js";

// How to play (cut to movement and collection, amended 2026-11-15; rewritten goal first for plan 71, Proposed 10):
// the goal, the circumstance and the means, then sections, each a heading over [keys, what they do]
// rows, in sentence case as the build window's rows are. The keys sit in a column KEY_COLS wide and each row's text
// wraps under its own start, not under the keys. Building is taught by the guide strip and the build window's green
// dots (plan 52), not here.
// The sheet opens with the introduction's own words (client/lore.js; the owner's ask of 2026-11-22): where the crew is
// and the climb in three stages, so the player reads one story. Then where the next step is always named.
const STRIP = "The two lines at the top left name the next step and the next thing to do, and each opens what it names.";
const HOW = [
  ["Move", [
    ["WASD", "Drive. Shift drives fast."],
    ["Double-click", "The ground to drive there, another ship to follow it. With Shift held, the order waits its turn."],
    ["Go", "The menu on the left sends the ship to what is selected, a recent place, a field you have seen or Home."],
    ["Zoom", "The wheel, or - and =. Esc steps out."],
    ["M", "The nearby map: the planet from its surface. M again comes back."],
    ["Fly", "Fly or drive, in the action menu. Driving with no Wheels is slow."],
  ]],
  ["Build", [
    ["W S A D Q E", "In build mode: pitch, roll and turn the piece, or the one under the pointer."],
  ]],
  ["Collect", [
    ["C", "Collect: the builder walks ore back from the nearest field. The Crucible in your cockpit refines it once its switch is on in the inventory."],
    ["Double-click", "A rock, to harvest it for Stone."],
    ["I", "Inventory."],
  ]],
];
// The same sheet for a coarse pointer (plan 64): the bar's buttons by name and the gestures; no key is named.
const HOW_TOUCH = [
  ["Move", [
    ["Drag", "One finger, from anywhere on the ground view: drive. The way you drag is the way you go, further is faster, lift to stop."],
    ["Double-tap", "The ground to drive there, another ship to follow it. Hold the second tap and the order waits its turn."],
    ["Autopilot", "The first button on the left sends the ship to what is selected, a recent place, a field you have seen or Home."],
    ["Pan", "Two fingers pan the ground view. A pinch zooms."],
    ["Fly", "Fly or drive, in the action menu. Driving with no Wheels is slow."],
  ]],
  ["Build", [
    ["Turn", "The buttons over the piece row turn, pitch and roll the piece."],
  ]],
  ["Collect", [
    ["Collect", "The loader button on the right: the builder walks ore back from the nearest field. The Crucible in your cockpit refines it once its switch is on in the inventory."],
    ["Double-tap", "A rock, to harvest it for Stone."],
    ["Inventory", "The box button on the left."],
  ]],
];
const KEY_COLS = 14;
/** True where the main pointer is a finger: the how-to names buttons and gestures there, not keys. */
export const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;


/** o.planet(): the world's name for the body the crew stands on, as the introduction writes it. */
export function createHowTo(host, { planet = () => "" } = {}) {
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
  const sheet = () => {
    const para = (t, role) => wrapTo(t, Math.max(10, cols())).map((l) => [[l, role]]);
    const out = [...para(introOpening(planet()), "accent"), "", ...para(HOWTO_STORY, "dim"), "", ...climbLines(cols()), "", ...para(STRIP, "dim")];
    for (const [head, rows] of coarse() ? HOW_TOUCH : HOW) {
      if (out.length) out.push("");
      if (head) out.push([[head, "accent"]]);
      for (const [k, t] of rows) {
        const indent = k ? KEY_COLS : 0, text = wrapTo(t, Math.max(10, cols() - indent));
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
