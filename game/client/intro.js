// The introduction: one dialog of two tabs over the dimmed game. Guide: where the crew is and why, then the climb in
// three stages, how far this ship is and its next step. How to play: the controls, keys or gestures by the pointer.
// It opens on Guide in a universe this device has not opened (lore.js introDue), and on How to play from H, Settings,
// the guide strip and the Guide window. The words are in client/lore.js. It is one of client/windows.js's windows,
// centred on a backdrop and modal: Play, the close, Escape or a press on the backdrop closes it, left and right change
// the tab, and no key reaches the game while it is open.
import { textRegion, colsFor } from "./ascii.js";
import { modal } from "@arfct/system-ascii";
import { cell } from "./ui/paint.js";
import { INTRO_TABS, introLines, linesText } from "./lore.js";

/** True where the main pointer is a finger: the how-to names buttons and gestures there, not keys. */
export const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

const PAD_X = 24, PAD_Y = 12;
function chip(id, label, press) { const b = document.createElement("button"); b.type = "button"; b.id = id; b.className = "chip gw-tab"; b.textContent = label; b.addEventListener("click", press); return b; }

/**
 * host: the backdrop. createWindow: client/windows.js's. o: { planet() (the name to write), goals() (sim/goals.js
 * goalsFor's answer, or null), openGuide() (the Guide window), onClose() }.
 */
export function createIntro(host, createWindow, { planet = () => "", goals = () => null, openGuide = () => {}, onClose = () => {} } = {}) {
  const text = document.createElement("div"), foot = document.createElement("div");
  foot.className = "in-foot";
  const guide = chip("introGuide", "Open the Guide", () => { close(); openGuide(); }), play = chip("introPlay", "Play", () => close());
  play.classList.add("on");
  foot.append(guide, play);
  const cols = () => colsFor(Math.max(120, w.body.clientWidth - PAD_X));
  const region = textRegion(text, { align: "left", cols });
  const lines = (tab) => introLines(tab, cols(), { planet: planet(), coarse: coarse(), goals: goals() });
  let unmodal = null;
  const w = createWindow({
    id: "introWin", title: "Hypercube", tabs: INTRO_TABS, foot,
    draw: (tab) => {
      guide.hidden = tab !== "guide";
      region.set(lines(tab));
      // As tall as its tab, the body scrolling where the screen is shorter. The top stays where the longest tab puts
      // it (the margin takes the difference), so the tabs do not move under the pointer.
      const heights = Object.fromEntries(INTRO_TABS.map(([t]) => [t, Math.ceil((lines(t).length + 1) * cell().h) + PAD_Y]));
      w.body.style.flexBasis = `${heights[tab]}px`;
      const chrome = w.host.offsetHeight - w.body.offsetHeight, most = parseFloat(getComputedStyle(w.host).maxHeight) || Infinity;
      w.host.style.marginBottom = `${Math.max(0, Math.min(most, chrome + Math.max(...Object.values(heights))) - Math.min(most, chrome + heights[tab]))}px`;
      return { key: tab, build: () => [text] };
    },
    onToggle: (on) => { if (!on) closed(); },
  });
  host.append(w.host);
  function closed() {
    if (host.hidden) return;
    host.hidden = true;
    const u = unmodal; unmodal = null; u?.();
    onClose();
  }
  const close = () => { if (w.open) w.toggle(false); };
  const open = (tab = "guide") => {
    host.hidden = false;
    if (!w.open) w.toggle(true);
    w.setTab(tab); region.flicker();
    unmodal ??= modal(w.host, { initial: play });
  };
  const step = (d) => { const ids = INTRO_TABS.map(([t]) => t); w.setTab(ids[(ids.indexOf(w.tab) + d + ids.length) % ids.length]); };
  host.addEventListener("click", (e) => { if (e.target === host) close(); });
  // Before the game's own keys: Tab, Enter and Space do what they do in any dialog, and the browser's own keys pass.
  addEventListener("keydown", (e) => {
    if (host.hidden || e.metaKey || e.ctrlKey || e.altKey || e.code === "Tab" || /^F\d+$/.test(e.code)) return;
    e.stopImmediatePropagation();
    if (e.code === "Escape" || e.code === "KeyH") { e.preventDefault(); close(); }
    else if (e.code === "ArrowLeft" || e.code === "ArrowRight") { e.preventDefault(); step(e.code === "ArrowLeft" ? -1 : 1); }
  }, true);
  return { open, close, host: w.host, get isOpen() { return !host.hidden; }, get tab() { return w.tab; }, text: () => region.text(), all: () => Object.fromEntries(INTRO_TABS.map(([t]) => [t, linesText(lines(t))])) };
}
