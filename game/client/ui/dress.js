// Dresses the app's own elements in system-ascii as they appear (plan 68): a rule names a selector
// and what it becomes (an icon button of a size, a chip, a frame). The page's builders keep making
// plain elements; this watches the document and dresses each match once.
import { dressIconButton } from "./ib.js";
import { dressChip, dressFrame } from "./frame.js";
import { dressField } from "./field.js";

/** rules: [{ sel, ib?: size, chip?: true, frame?: { seps }, field?: true }] */
export function dressAll(rules, root = document.body) {
  const apply = () => {
    for (const r of rules)
      for (const e of root.querySelectorAll(r.sel)) {
        if (r.ib) dressIconButton(e, r.ib);
        else if (r.chip) dressChip(e);
        else if (r.frame) dressFrame(e, r.frame);
        else if (r.field) dressField(e);
      }
  };
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      apply();
    });
  }).observe(root, { childList: true, subtree: true });
  apply();
}

/** The game's and the builder's inventory and build UI (EX-4). */
export const BUILD_RULES = [
  // Each window's close sits on its title bar (client/ui/close.js), drawn by the frame, with the
  // window's name on the left and its short status (the build window's Data) right of it; the
  // amount chips and the build-window button stay in the inventory's row under the bar.
  { sel: "#inventory", frame: { seps: [".icols:not([hidden])", ".ipane:not([hidden])", ".icols:not([hidden]) .icol + .icol"], close: ".ihead .ix", title: "Inventory", hide: [".ihead .ititle"] } },
  // The divider under the build window's head only while the head holds Base / Ship (plan 59).
  { sel: "#buildWin", frame: { seps: [".bw-head:has(> .bw-target:not([hidden])) + .bw-body", ".bw-tabs"], close: ".bw-x", titleSel: ".bw-title", statusSel: ".bw-data", statusTone: "cyan" } },
  { sel: ".pop:not(.invite)", frame: { seps: [] } },
  // Crew and Chat (client/windows.js): the name and close on the title bar, Chat's tabs as chips in its head.
  // The Guide window (client/guidewin.js) is one of these, with Data as its status.
  { sel: ".gwin", frame: { seps: [".gw-head:has(.gw-tab) + .gw-body", "#chatInput", ".in-foot"], close: ".gw-x", titleSel: ".gw-title", statusSel: ".gw-status", statusTone: "cyan" } },
  { sel: ".gwin .gw-tab", chip: true },
  { sel: "#inventory .ihead .ia:not(.ix), #inventory .ihdr .ia, #inventory .irow .ia", ib: "ib" },
  // The Guide window's Inventory button (phones): "fit", which is redrawn when the closed window it sits in opens.
  { sel: "#guideWin .gd-inv", ib: "fit" },
  { sel: "#inventory .iacts .ia, #inventory .chip, .bw-target .tgt, .bw-mats .mat", chip: true },
  { sel: "#buildWin .bw-opt", ib: "ib" },
  { sel: "#picker .ib, #pickctl .ib", ib: "fit" },
  // The window's tabs: framed icons at the base toolbar's size (system-ascii's lg, fitted to --b),
  // filled and in the selected colour when on.
  { sel: "#buildWin .bw-tab", ib: "fit" },
];

/** Text entry (EX-5): the gate's fields and buttons, the chat line, the console, the invite link. */
export const TEXT_RULES = [
  { sel: "#emailInput, #codeInput, #handleInput, #chatInput, #console .in input", field: true },
  { sel: "#gate form button[type=submit]:not(.go), #gate button.quiet", chip: true },
  { sel: "#gate .go", ib: "ib" },
  { sel: "#console", frame: { seps: [".in"] } },
];
