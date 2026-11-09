// The catalog (issue 191): every item the crew has discovered, each with how it is made, and the
// blocks the crew can see at its Computer's tier, each with its cost and whether the crew knows it
// or what it costs in Data to learn (plan 56). Discovered means in the crew's firsts or held now by
// your ship or one of the crew's bases. Recipes come from the sim's tables (sim/catalog.ts: the
// raws' refinesTo, the refining machines, the two-input recipes); nothing here is typed twice. It
// is read only: learning stays in the picker, where the block is used. One scrolling column of jgs
// cells in the inventory sheet's frame.
import { textRegion, colsFor, itemRun } from "./ascii.js";
import { ITEMS, BLOCKS, MACHINES, RECIPES, ALCHEMY_ONLY, FIXED_BATCHES, RECORD_WORTH, itemOf, crewOf, dataOf, lockReason, priceOf, tierNeeded, builtTier } from "./sim/index.js";

const up = (s) => String(s).toUpperCase();
const ORDER = new Map(ITEMS.map((i, k) => [i.name, k]));
const REFINERS = MACHINES.filter((m) => m.kind === "refiner");
const SHORT = (m) => up(m.name);

// The items a crew has discovered: its firsts, then what your ship and the crew's bases hold.
export function discovered(state, ship) {
  const crew = crewOf(state, ship.id), out = new Set((crew?.firsts ?? []).filter((n) => itemOf(n)));
  const add = (items) => { for (const [n, k] of Object.entries(items ?? {})) if (k > 0 && itemOf(n)) out.add(n); };
  add(ship.items);
  if (crew) for (const s of state.structures) if (s.access?.crew === crew.id) add(s.items);
  return [...out].sort((a, b) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99));
}
// The machines that refine a raw and at what ratio: the Kit only for the raws it takes, the fixed
// batches (Regolith, Scrap) the same in every machine.
function refinersOf(raw) {
  return REFINERS.filter((m) => !m.takes || m.takes.includes(raw)).map((m) => { const b = FIXED_BATCHES[raw] ?? { in: m.batchIn, out: m.batchOut }; return `${SHORT(m)} ${b.in}:${b.out}`; });
}
// How an item is made, as lines of runs, each indented under the item's name.
export function recipeLines(name) {
  const it = itemOf(name), lines = [], pad = ["  ", "dim"];
  if (!it) return lines;
  if (it.stage === "raw") {
    lines.push([pad, ["FOUND ", "dim"], [up(it.where ?? "on surfaces"), "text"]]);
    if (it.refinesTo && !ALCHEMY_ONLY.includes(name)) lines.push([pad, ["REFINES TO ", "dim"], itemRun(it.refinesTo), [up(it.refinesTo), "text"]]);
  }
  // Refined from a raw: each raw that refines to it, then the machines and their ratios.
  for (const raw of ITEMS.filter((r) => r.stage === "raw" && r.refinesTo === name && !ALCHEMY_ONLY.includes(r.name))) {
    lines.push([pad, itemRun(raw.name), [up(raw.name), "text"]]);
    lines.push([pad, ["  ", "dim"], [refinersOf(raw.name).join("  "), "dim"]]);
  }
  // A two-input recipe: one of each in the machines that make it.
  for (const r of RECIPES.filter((q) => q.name === name)) {
    lines.push([pad, itemRun(r.inputs[0]), [up(r.inputs[0]), "text"], [" + ", "dim"], itemRun(r.inputs[1]), [up(r.inputs[1]), "text"]]);
    lines.push([pad, ["  ", "dim"], [r.machines.map((id) => SHORT(MACHINES.find((m) => m.id === id) ?? { name: id })).join("  "), "dim"], [" 1+1:1", "dim"]]);
  }
  if (name === "Record") lines.push([pad, ["WRECKS, RUINS, ARCHIVES", "text"]], [pad, [`A BASE'S COMPUTER READS IT: ${RECORD_WORTH} DATA`, "dim"]]);
  else if (it.stage === "exotic") lines.push([pad, ["NPC STOCK ONLY", "text"]]);
  return lines;
}
// A block's cost as symbol runs and counts.
function costRuns(cost) { return Object.entries(cost).flatMap(([n, k], j) => [itemRun(n, j ? " " : ""), [String(k), "text"]]); }
// The highest Computer the crew has built at any of its bases; Mk.1 when it has none.
function crewTier(state, ship) {
  const crew = crewOf(state, ship.id);
  let t = 1;
  if (crew) for (const s of state.structures) if (s.access?.crew === crew.id) t = Math.max(t, builtTier(s));
  return t;
}
// Every line of the catalog for this ship's crew.
export function catalogLines(state, ship, cols) {
  const crew = crewOf(state, ship.id), items = discovered(state, ship), tier = crewTier(state, ship), lines = [];
  const right = (left, text, tone) => { const w = left.reduce((n, r) => n + [...r[0]].length, 0); return [...left, [" ".repeat(Math.max(1, cols - w - text.length)), "dim"], [text, tone]]; };
  // Data the crew holds, and what the ship carries unread: samples and Records a base's Computer has yet to read.
  const unread = ship.unread ? `  UNREAD ${ship.unread.toLocaleString("en-US")}` : "";
  lines.push(right([["CREW ", "dim"], [up(crew?.name ?? "NONE"), "accent"]], `DATA ${dataOf(state, ship).toLocaleString("en-US")}${unread}`, "cyan"));
  lines.push([[" ", "dim"]], right([["ITEMS", "accent"]], `${items.length}/${ITEMS.length} FOUND`, "dim"));
  if (!items.length) lines.push([["  NOTHING YET: MINE, REFINE, PICK UP", "dim"]]);
  for (const n of items) lines.push(right([itemRun(n), [up(n), "accent"]], up(itemOf(n).stage), "dim"), ...recipeLines(n));
  const shown = BLOCKS.filter((b) => tierNeeded(b.id) <= tier);
  lines.push([[" ", "dim"]], right([["BLOCKS", "accent"]], `COMPUTER MK.${tier}`, "dim"));
  for (const b of shown) {
    const locked = lockReason(state, ship, b.id);
    lines.push(right([[up(b.name), "accent"]], locked ? `LEARN ${priceOf(b.id).toLocaleString("en-US")} DATA` : "KNOWN", locked ? "text" : "cyan"));
    lines.push([["  ", "dim"], ...costRuns(b.cost)], [["  ", "dim"], [up(b.does), "dim"]]);
  }
  if (tier < 5) lines.push([[`  STAGE ${tier + 1} BLOCKS SHOW WITH A COMPUTER MK.${tier + 1}`, "dim"]]);
  return lines;
}

function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }

/** deps: { state(), ship(), onToggle(open) } */
export function createCatalog(host, deps) {
  host.innerHTML = "";
  const head = el("div", "ihead"), title = el("span", "ititle"), close = el("button", "ib ia", `<span class="ms">close</span><span class="t">Close (K)</span>`);
  close.type = "button"; close.setAttribute("aria-label", "Close (K)");
  head.append(title, close);
  const body = el("div", "cbody"), text = el("div", "ctxt");
  body.append(text); host.append(head, body);
  const titleR = textRegion(title, { cols: () => 12 }), textR = textRegion(text, { cols: () => colsFor(text.clientWidth), wrap: false });
  close.onclick = () => toggle(false);
  let open = false, lastAt = 0;
  function update(force = false) {
    if (!open) return;
    const now = performance.now();
    if (!force && now - lastAt < 500) return;
    lastAt = now;
    titleR.set([[["CATALOG", "accent"]]]);
    const st = deps.state(), me = deps.ship();
    textR.set(st && me ? catalogLines(st, me, Math.max(24, colsFor(text.clientWidth))) : [[["NO SHIP YET", "dim"]]]);
  }
  function toggle(on = !open) {
    open = on; host.hidden = !on; deps.onToggle?.(on);
    if (on) { lastAt = 0; update(true); requestAnimationFrame(() => { titleR.redraw(); update(true); textR.redraw(); }); }
  }
  addEventListener("resize", () => { if (open) update(true); });
  return { toggle, update, get open() { return open; } };
}
