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
  { sel: "#inventory", frame: { seps: [".icols", ".icol + .icol"] } },
  { sel: "#buildWin", frame: { seps: [".bw-body", ".bw-tabs"] } },
  { sel: ".pop:not(.invite)", frame: { seps: [] } },
  { sel: "#inventory .ihead .ia, #inventory .ihdr .ia, #inventory .irow .ia", ib: "ib" },
  { sel: "#inventory .iacts .ia, #inventory .chip, .bw-target .tgt, .bw-mats .mat, .bw-all", chip: true },
  { sel: "#picker .ib, #pickctl .ib", ib: "fit" },
  // The window's tabs: the icon unboxed at the 44 px button's size, filled and in the selected colour when on.
  { sel: "#buildWin .bw-tab", ib: { box: 44, icon: 22, boxed: false } },
  { sel: "#buildWin .bw-x", ib: "close" },
];

/** Text entry (EX-5): the gate's fields and buttons, the chat line, the console, the invite link. */
export const TEXT_RULES = [
  { sel: "#emailInput, #codeInput, #handleInput, #chatInput, #console .in input", field: true },
  { sel: "#gate form button[type=submit]:not(.go), #gate button.quiet", chip: true },
  { sel: "#gate .go", ib: "ib" },
  { sel: "#console", frame: { seps: [".in"] } },
];
