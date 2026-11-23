// The introduction (plan 71's addendum, the owner's ask of 2026-11-22): the first text of a new universe. A framed text
// region over the dimmed game, as the How to play sheet is: where the crew is (`stranded on <planet>`, the world's own
// name for the body it stands on), what it has, and the climb in three stages (client/lore.js holds the words, and How
// to play opens with the same ones). Shown once per universe per device, on the first state of a universe this device
// has not opened (lore.js introDue), and again from Settings. Any key, click or tap dismisses it. It flickers on as the
// console blocks do, and draws at rest under reduced motion (client/ascii.js).
import { textRegion, colsFor } from "./ascii.js";
import { modal } from "@arfct/system-ascii";
import { INTRO_TITLE, introLines, introText } from "./lore.js";

// Keys that never dismiss: modifiers alone, Tab (the focus stays in the sheet), and the browser's own.
const PASS = /^(Shift|Control|Alt|Meta|CapsLock|Tab|F\d+)/;

/** o: { planet() (the name to write), coarse() (the pointer is a finger), onClose() }. */
export function createIntro(host, { planet = () => "", coarse = () => false, onClose = () => {} } = {}) {
  const box = document.createElement("div"), body = document.createElement("div");
  box.className = "box"; box.tabIndex = 0; body.className = "body";
  box.append(body); host.replaceChildren(box);
  // The sheet's columns, as the How to play sheet counts them: the frame takes four.
  const cols = () => colsFor(Math.min(innerWidth - 46, 520)) - 4;
  const region = textRegion(body, { frame: true, left: true, title: INTRO_TITLE, cols: () => cols() + 4 });
  const lines = () => introLines(planet(), cols(), { coarse: coarse() });
  let unmodal = null;
  const close = () => {
    if (host.hidden) return;
    host.hidden = true;
    const u = unmodal; unmodal = null; u?.();
    onClose();
  };
  const open = () => {
    host.hidden = false; host.setAttribute("aria-label", introText(planet(), { coarse: coarse() }));
    region.set(lines(), { flicker: true }); box.scrollTop = 0; box.focus({ preventScroll: true });
    unmodal ??= modal(host, { initial: box, onClose: () => { unmodal = null; close(); } });
  };
  // Any click or tap, on the sheet or beside it.
  host.addEventListener("click", close);
  // Any key, taken before the game's own keys so the dismissing key does nothing else.
  addEventListener("keydown", (e) => {
    if (host.hidden || e.metaKey || e.ctrlKey || e.altKey || PASS.test(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation(); close();
  }, true);
  addEventListener("resize", () => { if (!host.hidden) region.set(lines()); });
  return { open, close, get isOpen() { return !host.hidden; }, text: () => region.text(), planet: () => planet() };
}
