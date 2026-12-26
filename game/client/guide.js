// The guide (plan 52 as amended 2026-11-15; plan 71, workstream C): the next step on your ship's track, read from the
// sim's guideFor once per state message, told to whoever draws it when it changes, and written as the strip: two
// lines at the top left under the telemetry, at every tier and in build mode.
//
//   4/24 PLACE A BASE: A HOUSE FOR THE FURNACE
//   NEXT: COLLECT STONE 1/3
//
// Line one is the step and its purpose; line two the one next act with its count; until the first step is done a
// third reads H: HOW TO PLAY. Each line is a button: line one opens the step (the Guide window; the build window
// until that lands), line two the UI that does the act, the third the how-to. The strip is guideFor's output and
// nothing else, so a crewmate's work moves it as it moves the dots.
import { guideFor, nearStructure } from "./sim/index.js";
import { textRegion, colsFor } from "./ascii.js";
import { stackTopLeft } from "./topleft.js";
import { veilText, knowNow, cols as colsOf } from "./names.js";

/**
 * The strip's lines as plain text, from a guide: { step, act, help }. Pure, so a script reads the same words.
 * know (sim knowledgeOf; plan 71, workstream E): with it, an item the crew has not found is written in the phonemic
 * script, `NEXT: COLLECT Stoʊn 1/3`; without it every name is plain.
 */
export function stripText(g, { coarse = false, know = null } = {}) {
  if (!g) return null;
  const say = (text) => (know ? veilText(know, text) : text);
  return {
    step: say(`${g.index + 1}/${g.total} ${g.title}: ${g.why}`.toUpperCase()),
    act: say(`NEXT: ${g.act.text}`.toUpperCase()),
    help: g.index === 0 ? (coarse ? "HOW TO PLAY" : "H: HOW TO PLAY") : null,
  };
}
// Words wrapped to n columns, each row a list of runs; `head` is the count of leading characters drawn in `lead`.
function wrapRuns(text, n, head, lead, rest) {
  const rows = []; let line = "";
  // Columns, not characters: an accent of the phonemic script shares its letter's cell.
  for (const w of text.split(" ")) { if (line && colsOf(line) + 1 + colsOf(w) > n) { rows.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
  if (line) rows.push(line);
  return rows.map((r, i) => (i === 0 && head > 0 && head < r.length ? [[r.slice(0, head), lead], [r.slice(head), rest]] : [[r, i === 0 && head >= r.length ? lead : rest]]));
}

const CSS = `
#guide { position:fixed; left:var(--sal); margin:0; padding:0 12px 0 calc(12px + 2 * var(--cell-w, 8.75px)); display:flex; flex-direction:column; align-items:flex-start; pointer-events:none; box-sizing:border-box; max-width:calc(50vw - var(--sal) - 4px); }
#guide[hidden] { display:none; }
#guide .gl { all:unset; display:flex; align-items:center; pointer-events:auto; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent; max-width:100%; }
#guide .gl:focus-visible { outline:1px solid var(--flag); outline-offset:1px; }
#guide .gl:hover .ui-box, #guide .gl:active .ui-box { background:rgba(183,183,255,.12); }
#guide .gl[hidden] { display:none; }
@media (pointer: coarse) { #guide .gl { min-height:44px; min-width:44px; } }
@media (max-width: 480px) { #guide { max-width:calc(100vw - var(--sal) - var(--sar)); } }
`;

/**
 * o.state(): the newest world state or null; o.me(): your ship or null; o.editing(): build mode;
 * o.onChange(guide): called when the step, its missing items or build mode change;
 * o.catalog, o.ship: the top-left and top-right telemetry blocks the strip sits under;
 * o.coarse(): the main pointer is a finger; o.onStep(guide), o.onAct(guide), o.onHelp(): the three taps;
 * o.right(): the x the strip stops at when something stands in its half (the camera control on a phone), or 0;
 * o.onPlace(): the strip moved or changed height.
 */
export function createGuide(o) {
  let at = null, now = null, key = "", forced = null;
  /** The next step's guide for your ship, recomputed once per state message. */
  const guide = () => {
    if (forced) return forced;
    const s = o.state();
    if (s !== at) { at = s; const me = o.me(); now = s && me ? guideFor(s, me, (ship, b) => nearStructure(s, ship, b)) : null; }
    return now;
  };

  // ---- the strip ----
  const style = document.createElement("style"); style.textContent = CSS; document.head.append(style);
  const host = document.createElement("div"); host.id = "guide"; host.hidden = true; host.setAttribute("role", "group"); host.setAttribute("aria-label", "Guide");
  const line = (id, label, tap) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "gl"; b.id = id; b.setAttribute("aria-label", label); b.hidden = true;
    // The tap runs after the press's own listeners (the ones that close a menu or a window on a press outside it).
    b.addEventListener("click", () => setTimeout(tap));
    host.append(b);
    return { b, region: textRegion(b, { cols: () => cols() }) };
  };
  // The strip takes the telemetry's half of the screen less its padding; the whole width on a phone.
  // Where the camera control stands in that width (a phone: top right, under the ship's readout) the strip stops at it.
  const width = () => { const w = innerWidth <= 480 ? innerWidth : innerWidth / 2 - 4, r = o.right?.() || 0; return r > 0 ? Math.min(w, r) : w; };
  const cols = () => Math.max(12, colsFor(width() - 24) - 2);
  const step = line("guideStep", "The next step: open the guide", () => { const g = guide(); if (g) o.onStep?.(g); });
  const act = line("guideAct", "The next act: open what does it", () => { const g = guide(); if (g) o.onAct?.(g); });
  const help = line("guideHelp", "How to play", () => o.onHelp?.());
  (o.ship ?? o.catalog)?.insertAdjacentElement("afterend", host);

  let drawn = "";
  function place() {
    if (host.hidden || !o.catalog) return;
    const before = host.style.top;
    stackTopLeft({ catalog: o.catalog, ship: o.ship, goals: host });
    if (host.style.top !== before) o.onPlace?.();
  }
  function draw(force = false) {
    const g = guide(), t = stripText(g, { coarse: !!o.coarse?.(), know: knowNow() }), n = cols(), k = t ? `${t.step}|${t.act}|${t.help}|${n}` : "";
    if (k === drawn && !force) return;
    const flick = drawn !== "" && k.split("|")[0] !== drawn.split("|")[0];
    drawn = k; host.hidden = !t;
    if (!t) return;
    host.style.maxWidth = `${Math.round(width())}px`;
    const count = t.step.indexOf(" ");
    step.b.hidden = act.b.hidden = false; help.b.hidden = !t.help;
    step.region.set(wrapRuns(t.step, n, count, "dim", "accent"), flick ? { flicker: true } : undefined);
    act.region.set(wrapRuns(t.act, n, 5, "dim", "flag"), flick ? { flicker: true } : undefined);
    // The line is hidden, not emptied: a region set empty and then to the words it had does not draw them again.
    if (t.help) help.region.set([[[t.help, "dim"]]]);
    host.dataset.step = g.step; host.dataset.act = g.act.kind;
    place();
  }
  if (o.catalog) { const ro = new ResizeObserver(() => place()); for (const e of [o.catalog, o.ship, host]) if (e) ro.observe(e); }
  addEventListener("resize", () => { draw(); place(); });

  const update = () => {
    const g = guide(), editing = o.editing(), k = g ? `${g.step}|${g.items.join(",")}|${editing}` : `|${editing}`;
    draw();
    if (k === key) return;
    key = k;
    o.onChange(g);
  };
  /** Draws the strip from a guide given (a test's), until null is given. */
  const preview = (g) => { forced = g; draw(true); };
  return { guide, update, host, place, preview, text: () => stripText(guide(), { coarse: !!o.coarse?.() }), shown: () => (host.hidden ? null : { step: step.region.text().replace(/\n/g, " "), act: act.region.text().replace(/\n/g, " "), help: help.b.hidden ? null : help.region.text() }) };
}

/**
 * The UI that does a guide's next act (plan 71, Decision 4), through the screens main.js owns:
 * d.research(block): the block's Research row; d.build(block): build mode on the block's grid with the block picked
 * and its tab open; d.found(): the Place base here row; d.computer(): the base Computer's sheet; d.goMenu(baseId):
 * the Go menu, the base selected so it is the first row; d.machines(item): where the machines and their recipes are;
 * d.materials(item): the Materials tab, where the item's Scan and Go are; d.sample(): the nearest sample, shown.
 */
export function openAct(g, d) {
  const a = g?.act;
  if (!a) return;
  if (a.kind === "learn") d.research(a.block);
  else if (a.kind === "place") { if (a.found) d.found(); else if (a.block) d.build(a.block, true); else d.computer(); }
  else if (a.kind === "weld") d.build(a.block, false);
  else if (a.kind === "go") d.goMenu(a.to ?? null);
  else if (a.kind === "refine") d.machines(a.item ?? null, a.allow ?? null);
  else if (a.kind === "collect") { if (a.item === "Sample") d.sample(); else d.materials(a.item); }
}
