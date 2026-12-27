// The Guide window (plan 71, workstream D): what to do next, what it takes and what there is to learn, in a window of
// its own that needs no build mode. A framed window over the bottom left (client/windows.js, as Crew and Chat are),
// opened by the bar's Guide button between Inventory and Edit, by K, by the More menu's row, by the inventory's head
// and by openGuide() (the guide strip's lines, workstream C). It opens by itself on the story in a universe this
// device has not opened (client/main.js firstScreen). Four tabs:
//   Goals      the story (client/lore.js), then the ladder under its five stage headings; done steps ticked, the next one open with its why, its how
//              and what it still takes with counts, later steps as titles only. It opens on the next step.
//   Materials  the items the crew has found and the ones the next step needs, each with what is held (`1/3` where the
//              step names an amount), and Scan or Go on the right, never both; the one row the next act names is
//              marked (plan 72).
//   Research   every block by tab with its state and price and the Research button on an unlearned one.
//   Controls   the keys, or on a touch device the buttons and gestures; H opens it.
// Show all (the build window's switch, the same setting) lists what is not found or not learned too. Data, with
// unread Data, is on the title bar.
// The rows are the build window's: what they say is client/buildmenu.js and client/catalog.js (tabRows, itemRows),
// how they are drawn is client/picker.js (blockRowEl, itemRowEl), so nothing is typed twice. The top half of this file
// is the window's model, pure, read by scripts/guidewin-path.mjs; the bottom half draws it.
// Also here, moved from client/main.js (plan 71, Settled 4): the build window's toggle and the bar's and the More
// menu's buttons for the windows. The page hands in what they act on (wireBar).
import { BLOCK_TABS, tabRows, itemRows, heldOf, guideNeeds, dataText } from "./buildmenu.js";
import { goalsFor } from "./sim/goals.js";
import { faceScanned } from "./beds.js";
import { researchLine } from "./feed.js";
import { veil, itemName } from "./names.js";
import { CONTROLS, introStory } from "./lore.js";

// ---- the model ----
// The ladder's five stages (sim/goals.ts lists the steps in this order; each stage starts at the step named). A step
// that carries its own `stage` (should sim/goals.ts come to name it) is read from there instead.
export const STAGES = [
  { id: "face", name: "The landing face", from: "sensor" },
  { id: "planet", name: "The planet", from: "flight" },
  { id: "orbit", name: "Orbit and the moon", from: "orbit" },
  { id: "system", name: "The system", from: "leave" },
  { id: "galaxy", name: "The galaxy", from: "warp" },
];
export const GUIDE_TABS = [["goals", "Goals"], ["materials", "Materials"], ["research", "Research"], ["controls", "Controls"]];
/** True where the main pointer is a finger: Controls names buttons and gestures there, not keys. */
export const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

// The next act as one line. Workstream C's `guide.act` is read here and nowhere else: a string is written as it is;
// an object as its kind, what it acts on and its count ({ kind, item | block | text, have, want }).
export function actText(act) {
  if (!act) return null;
  if (typeof act === "string") return act;
  if (typeof act.text === "string") return act.text;
  const on = act.item ?? act.name ?? act.block ?? act.target ?? "", count = act.want != null ? ` ${act.have ?? 0}/${act.want}` : "";
  return `${String(act.kind ?? act.type ?? "").toUpperCase()} ${String(on).toUpperCase()}${count}`.trim() || null;
}

/**
 * What the open step's Build button acts on, or null where the step builds nothing or its block is welded already:
 * { found: true } a base to place, { block } a block to pick in build mode, { drone: true } a drone at the Computer.
 */
export function buildOf(guide, ship) {
  if (!guide) return null;
  const a = guide.act && typeof guide.act === "object" ? guide.act : null;
  if (guide.found || (a?.kind === "place" && a.found)) return { found: true };
  if (guide.block) return (a?.kind === "go" && !a.to) || (ship?.pieces ?? []).some((q) => q.welded && q.block === guide.block) ? null : { block: guide.block };
  return a?.kind === "place" ? { drone: true } : null;
}
/**
 * The Goals tab: { stages: [{ id, name, done, total, steps }], next, count, total }. A step is { id, n (from 1), title,
 * state: "done" | "next" | "later" }; the next one also carries how, why (the guide's, workstream C; null until it
 * lands), needs ([{ item, have, want, short }], guideNeeds), act (the next act's line, or null), block and build (buildOf).
 * guide: sim/goals.ts guideFor's answer for the ship; held: heldOf's.
 */
export function goalsView(state, ship, guide = null, held = {}) {
  const g = goalsFor(state, ship), stages = [];
  let cur = null, si = -1;
  g.steps.forEach((s, i) => {
    const at = STAGES.findIndex((t) => (s.stage !== undefined ? t.id === s.stage : t.from === s.id));
    if (at >= 0 && at !== si) { si = at; cur = { id: STAGES[at].id, name: STAGES[at].name, done: 0, total: 0, steps: [] }; stages.push(cur); }
    if (!cur) { si = 0; cur = { id: STAGES[0].id, name: STAGES[0].name, done: 0, total: 0, steps: [] }; stages.push(cur); }
    const next = i === g.next, step = { id: s.id, n: i + 1, title: s.title, state: s.done ? "done" : next ? "next" : "later" };
    if (next) {
      const mine = guide && guide.step === s.id ? guide : null;
      Object.assign(step, { how: s.how, why: mine?.why ?? null, block: mine?.block ?? null, act: actText(mine?.act), build: buildOf(mine, ship), needs: guideNeeds(mine, held).map((n) => ({ ...n, short: n.want != null ? n.have < n.want : n.have <= 0 })) });
    }
    cur.total++; if (s.done) cur.done++;
    cur.steps.push(step);
  });
  return { stages, next: g.next >= 0 ? g.steps[g.next].id : null, count: g.count, total: g.total };
}
/**
 * The Materials tab: the build window's item rows (catalog.js itemRows), each with what is held, then (plan 72):
 *   one mark. Of the rows the step's chain names, only the one the guide's next act names (a collect's or a refine's
 *   item) keeps `next`; the rest carry `chain` and keep their counts. An act that names no item (learn, place, weld,
 *   go, a sample) marks none.
 *   Scan or Go, never both. Go when a bed is known (greyed with the reason when the ship cannot be sent: a rover and
 *   a field over the range); Scan when none is known and the ship's face is not scanned for it; where the face is
 *   scanned, or the row has no Scan (a refined item not found yet), Go greyed with what is known.
 * bed(name): beds.js nearestBed's answer for the ship, { best } or { why }; without it a row has no Go.
 */
export function materialsView(state, ship, all, guide = null, bed = null) {
  const act = guide?.act, marked = act && typeof act === "object" && (act.kind === "collect" || act.kind === "refine") ? act.item ?? null : null;
  return itemRows(state, ship, all, guide, bed ? (name) => bed(name)?.why ?? null : null).map((r) => {
    const row = r.next ? { ...r, chain: true, next: r.name === marked } : { ...r };
    if (!r.scan && !r.go) return row;
    const b = bed ? bed(r.name) ?? {} : {};
    if (b.best) { row.go = { reason: b.best.reason ?? null }; row.scan = null; }
    else if (r.scan && !faceScanned(state, ship, r.name)) row.go = null;
    else { row.scan = null; row.go = bed && r.go ? { reason: b.why ?? r.go.reason ?? "NO BED KNOWN" } : null; }
    return row;
  });
}
/** The window's head (plan 72, Decision 1): RESEARCHING FURNACE 0:42 while the crew's research runs, else the Data. */
export function headText(state, ship, data, unread) { return researchLine(state, ship?.id) ?? dataText(data, unread); }
/** The Research tab: [{ tab, name, rows }], every block tab that lists something, its rows the build window's (tabRows). */
export function researchView(all, stateOf, guide = null, held = null) {
  return BLOCK_TABS.map((t) => ({ tab: t.id, name: t.name, rows: tabRows(t.id, all, stateOf, guide, held) })).filter((s) => s.rows.length > 0);
}
export { heldOf, dataText };

// ---- the window ----
let deps = null, win = null;
const $ = (id) => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const ms = (name) => el("span", "ms", name);

/**
 * Opens the Guide window. at: a tab's id ("goals", "materials", "research", "controls"), or { tab, step, block, item, top }: the tab,
 * and the row to bring into view and mark (a step's id on Goals, a block's id on Research, an item's name on
 * Materials). With no tab, a step opens Goals, a block Research, an item Materials; with nothing, the tab last
 * shown, or Goals after Controls. top: the tab's top (on Goals the story), in place of the next step.
 * The guide strip's first line calls openGuide({ step }), its learn act openGuide({ block }) (plan 71, workstream C).
 */
export function openGuide(at) { win?.open(at); }
export function closeGuide() { win?.toggle(false); }
export function toggleGuide() { if (win) { if (win.isOpen) win.toggle(false); else win.open(); } }

/**
 * createWindow: client/windows.js's. d: { state(), ship(), guide() (guideFor's answer), stateOf() -> (id) => a block's
 * state with no grid (buildmenu.js makeStateOf), data(), unread(), all() / setAll(on) (Show all, the build window's),
 * bed(item) (beds.js nearestBed's answer), thumb(blockId), rows: { blockRowEl, itemRowEl, actButton } (client/picker.js), onLearn(block),
 * onScan(item), onBed(item), onBuild(build) and buildReason(build) (buildOf's answer: does it, and why it cannot, or null), onToggle(open), inventory() (opens it; in the head where the bar has no room), planet() (the name the story gives the body the crew stands on) }.
 */
export function createGuideWindow(createWindow, d) {
  let all = false, mark = null, lastCheck = 0;
  const stageEl = (name, right) => { const h = el("div", "gd-stage"); h.setAttribute("role", "heading"); h.setAttribute("aria-level", "3"); h.append(el("span", "nm", name), el("span", "tag", right)); return h; };
  const allRow = () => {
    const b = el("button", `gd-all${all ? " on" : ""}`); b.type = "button"; b.setAttribute("role", "switch"); b.setAttribute("aria-checked", String(all));
    b.title = "Show all: also list what is not found or not learned";
    b.append(ms("visibility"), el("span", "t", "Show all"), el("span", "v", all ? "ON" : "OFF"));
    b.addEventListener("click", () => { d.setAll(!all); w.redraw(); });
    return b;
  };
  // The story, first on Goals: scrolled to when the window opens by itself, above the open step any other time.
  const storyEl = (planet) => { const e = el("div", "gd-story"); e.append(...introStory(planet).map((t, i) => el("p", i ? "" : "hd", t))); return e; };
  const controlsEl = (rows) => { const e = el("dl", "gd-ctl"); for (const [k, t] of rows) e.append(el("dt", "", k), el("dd", "", t)); return e; };
  function goalRow(s) {
    const r = el("div", `bw-row goal ${s.state}`), tile = el("span", "itile"); r.dataset.step = s.id;
    if (s.state === "done") tile.append(ms("check")); else tile.textContent = String(s.n);
    const text = el("span", "tx"), l1 = el("span", "l1");
    l1.append(el("span", "nm", s.title), el("span", `tag ${s.state}`, s.state === "done" ? "DONE" : s.state === "next" ? "NEXT" : ""));
    text.append(l1); r.append(tile, text);
    if (s.state !== "next") return r;
    r.classList.add("next");
    if (s.why) text.append(el("span", "help why", s.why));
    text.append(el("span", "does", veil(s.how)));
    if (s.needs.length) {
      const c = el("span", "cost");
      s.needs.forEach((n, i) => { if (i) c.append(" · "); const p = el("span", n.short ? "part short" : "part", `${itemName(n.item)} ${n.want != null ? `${n.have}/${n.want}` : n.have}`); p.dataset.item = n.item; c.append(p); });
      text.append(c);
    }
    if (s.act) text.append(el("span", "help act", `NEXT: ${veil(s.act)}`));
    const acts = el("span", "bw-acts"), st = s.block ? d.stateOf()(s.block) : null;
    if (s.needs.length) acts.append(d.rows.actButton("Materials", "category", null, () => api.open({ tab: "materials", item: s.needs.find((n) => n.short)?.item ?? s.needs[0].item }), { act: "materials" }));
    if (st && st.locked && st.learn) acts.append(d.rows.actButton("Research", "science", null, () => api.open({ tab: "research", block: s.block }), { act: "research" }));
    // Build: the step's block picked in build mode (a base's place, a drone's Computer), once the block is learned.
    if (s.build && !st?.locked) acts.append(d.rows.actButton("Build", "build", d.buildReason(s.build), () => d.onBuild(s.build), { act: "build" }));
    if (acts.children.length) r.append(acts);
    return r;
  }
  const empty = (text) => el("p", "bw-empty", text);
  // A Materials row. One of the step's chain that is not the next act's is drawn with its count and its help, as the
  // marked one is (client/picker.js draws both from `next`), and then loses the mark.
  function itemRow(it) {
    const r = d.rows.itemRowEl(it.chain && !it.next ? { ...it, next: true } : it, { onScan: d.onScan, onBed: d.onBed });
    if (it.chain && !it.next) { r.classList.remove("next"); r.classList.add("chain"); const tag = r.querySelector(".l1 .tag"); if (tag) tag.textContent = it.stage; }
    return r;
  }
  function draw(tab) {
    const state = d.state(), ship = d.ship();
    all = !!d.all();
    if (tab === "controls") { const way = coarse() ? "coarse" : "fine"; return { key: `controls ${way}`, build: () => [controlsEl(CONTROLS[way])] }; }
    if (!state || !ship) return { key: "none", build: () => [empty("No ship yet.")] };
    const guide = d.guide(), held = heldOf(state, ship);
    if (tab === "goals") {
      const v = goalsView(state, ship, guide, held), stOf = d.stateOf(), planet = d.planet?.() ?? "";
      return { key: JSON.stringify(["goals", planet, v, v.stages.flatMap((s) => s.steps).filter((s) => s.block).map((s) => stOf(s.block).locked), v.stages.flatMap((s) => s.steps).filter((s) => s.build).map((s) => d.buildReason(s.build))]), build: () => [storyEl(planet), ...v.stages.flatMap((s, i) => [stageEl(`${i + 1} ${s.name}`, `${s.done}/${s.total}`), ...s.steps.map(goalRow)])] };
    }
    if (tab === "materials") {
      const rows = materialsView(state, ship, all, guide, d.bed);
      return { key: JSON.stringify(["materials", all, rows]), build: () => [allRow(), ...(rows.length ? rows.map(itemRow) : [empty("Nothing found yet.")])] };
    }
    const stOf = d.stateOf(), v = researchView(all, stOf, guide, held);
    return { key: JSON.stringify(["research", all, v, d.data()]), build: () => [allRow(), ...(v.length ? v.flatMap((s) => [stageEl(s.name, `${s.rows.filter((r) => r.status !== "learn" && r.status !== "notyet").length}/${s.rows.length}`), ...s.rows.map((r) => d.rows.blockRowEl(r, { thumb: d.thumb(r.id), learnable: !!stOf(r.id).learn, onPress: () => { if (r.status === "learn" && stOf(r.id).learn) d.onLearn(r.id); }, onResearch: () => d.onLearn(r.id) }))]) : [empty("Nothing learned yet: Show all lists what there is to learn.")])] };
  }
  const w = createWindow({ id: "guideWin", title: "Guide", tabs: GUIDE_TABS, draw, status: () => { const s = d.state(), me = d.ship(); return s && me ? headText(s, me, d.data(), d.unread()) : ""; }, onTab: () => { mark = null; if (w.tab === "goals") reveal(); },
    onToggle: (on) => { const b = $("btnGuide"); if (b) { b.classList.toggle("on", on); b.setAttribute("aria-expanded", String(on)); } d.onToggle?.(on); } });
  // Inventory in the head, after the tabs (plan 71): shown only where the bar has no room for both buttons (index.html
  // hides the bar's Inventory button there), so the inventory is still one tap from the bar.
  // It is the bar's own button, the pallet, at the right end; at 390 px it and Controls take the head's second line.
  const inv = el("button", "ib ia gd-inv"); inv.type = "button"; inv.title = "Inventory: cargo, the base in reach and its machines (I)"; inv.setAttribute("aria-label", "Inventory"); inv.setAttribute("role", "tab"); inv.setAttribute("aria-selected", "false");
  inv.append(ms("pallet"), el("span", "t", "Inventory"));
  inv.addEventListener("click", () => d.inventory?.());
  w.host.querySelector(".gw-head").insertBefore(inv, w.host.querySelector(".gw-x"));
  // The row asked for, or on Goals the next step: brought to the middle of the list, and a row asked for is marked.
  function reveal() {
    const sel = mark ? (mark.step ? `[data-step="${mark.step}"]` : mark.block ? `.bw-row[data-block="${mark.block}"]` : mark.item ? `.bw-row[data-item="${mark.item}"]` : null) : null;
    const row = (sel && w.body.querySelector(sel)) || (w.tab === "goals" ? w.body.querySelector(".bw-row.goal.next") : null);
    for (const e of w.body.querySelectorAll(".bw-row.at")) e.classList.remove("at");
    if (!row) return;
    if (sel && row.matches(sel)) row.classList.add("at");
    const top = row.getBoundingClientRect().top - w.body.getBoundingClientRect().top + w.body.scrollTop;
    w.body.scrollTop = Math.max(0, top - Math.max(0, (w.body.clientHeight - row.offsetHeight) / 2));
  }
  const api = {
    get isOpen() { return w.open; }, get tab() { return w.tab; }, get all() { return all; }, host: w.host, body: w.body,
    open(at) {
      const o = typeof at === "string" ? { tab: at } : at ?? {};
      const last = !w.open && w.tab === "controls" ? "goals" : null, tab = o.tab ?? (o.step ? "goals" : o.block ? "research" : o.item ? "materials" : last);
      mark = o.step || o.block || o.item ? { step: o.step ?? null, block: o.block ?? null, item: o.item ?? null } : null;
      if (!w.open) w.toggle(true);
      if (tab) w.setTab(tab);
      // A block or an item asked for that the tab does not list (not learned, not found): Show all goes on, so it does.
      if (mark && (mark.block || mark.item) && !w.body.querySelector(mark.block ? `.bw-row[data-block="${mark.block}"]` : `.bw-row[data-item="${mark.item}"]`) && !d.all()) d.setAll(true);
      w.redraw(); if (o.top) w.body.scrollTop = 0; else reveal();
    },
    toggle(on = !w.open) { if (on) api.open(); else { mark = null; w.toggle(false); } },
    setTab(t) { mark = null; w.setTab(t); if (t === "goals") reveal(); },
    // The window's content when the world changes under it, a few times a second while it is open.
    refresh(force = false) { const now = performance.now(); if (!force && now - lastCheck < 250) return; lastCheck = now; w.redraw(); },
  };
  win = api;
  return api;
}

/** deps: { picker(), inventory(), closeOthers(keep), placePanels() }, the page's. Wires the bar's Inventory and Guide buttons and the More menu's rows. */
export function wireBar(d) {
  deps = d;
  $("btnGuide").addEventListener("click", () => toggleGuide());
  $("btnCatalogRow").addEventListener("click", () => openGuide());
  $("btnInv").addEventListener("click", () => deps.inventory().toggle());
  $("btnInvRow").addEventListener("click", () => deps.inventory().toggle(true));
}
// The build window (plan 58): the build row's window button opens it, in build mode; it and the other windows never
// stack, and Escape closes it. Outside build mode its place is the Guide window's (plan 71, Decision 3).
export function toggleBuildWindow(on = !deps.picker().windowOpen) {
  if (on) deps.closeOthers("window");
  deps.picker().setWindow(on); deps.placePanels();
}
