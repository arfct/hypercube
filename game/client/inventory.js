// The inventory sheet (plan 32): your ship's cargo and, when docked or in reach of a base, that
// base's pool side by side, each with its capacity bar, its items with their symbols (plan 37) and
// what its machines are waiting on. Text is jgs cells through system-ascii (ascii.js); the actions
// are Material icons. Every button is greyed with the sim's own validator (sim/inventory.ts), the
// string the server refuses with, and a tap on a greyed one says why.
import { textRegion, colsFor, itemRun } from "./ascii.js";
import { itemName, cols as colsOf } from "./names.js";
import { ITEMS, machineOf, blockOf, totalOf, shipCap, structureCapacity, basesInReach, poolNote, isNpcBase, transferCount, jettisonCount, canUnloadAll, loadNeeds, machineStatus, itemOf, dockedStructure, researched, canProcess, processOn, processReason } from "./sim/index.js";

const ORDER = new Map(ITEMS.map((i, k) => [i.name, k]));
export const AMOUNTS = [1, 10, "all"];
const BAR = 10;
const up = (s) => String(s).toUpperCase();
const amountLabel = (n) => (n === "all" ? "all" : String(n));

// A capacity bar in cells, the system's meter: lit segments for what is held, unlit for the room,
// then the count; peach when full.
export function capacityBar(used, cap, cells = BAR) {
  const f = cap > 0 ? Math.min(cells, Math.ceil((used / cap) * cells)) : 0, full = used >= cap;
  return [["▌".repeat(f), full ? "alert" : "accent"], ["▌".repeat(cells - f), full ? "alertOff" : "accentOff"], [` ${used}/${cap}`, full ? "alert" : "text"]];
}
// An item's line: its symbol's tile, its name, and its count at the right edge.
export function itemLine(name, n, cols) {
  const count = String(n), room = Math.max(1, cols - count.length - 4);
  const label = name.length > room ? `${name.slice(0, Math.max(1, room - 1))}…` : name;
  return [itemRun(name), [up(label), "accent"], [" ".repeat(Math.max(1, cols - 3 - label.length - count.length)), "accent"], [count, "text"]];
}
// A machine's lines: its name and state; a lab's set recipes (plan 64: the picker is the machine
// itself, tapped while editing, or its row in the Computer's panel); then what it waits on, each need
// with its count, its symbol and its name written out, a raw marked RAW (the symbol alone does not
// tell Coal from Carbon), wrapped to the column. A docked ship's machines say whose stock they draw on.
function needRuns(n, k) { return [[`${k} `, "text"], itemRun(n), [itemName(n), "accent"], ...(itemOf(n)?.stage === "raw" ? [[" RAW", "dim"]] : [])]; }
const runsWidth = (runs) => runs.reduce((a, r) => a + colsOf(r[0]), 0);
// A machine's list under its status, without the word NEEDS (plan 72, workstreams B and C), from the sim's
// machineStatus: a Crucible with nothing waiting on it (state "idle") lists what it could make from the hold (st.could),
// names only; a refiner that waits lists by name the raws it takes that the crew has found, with no counts; a lab's
// missing inputs keep theirs. found(name): has the viewer's crew found the item (sim researched).
export function needList(m, st, found) {
  const named = (n) => [itemRun(n), [itemName(n), "accent"]];
  if (st.state === "idle") return (st.could ?? []).map(named);
  if (m.kind !== "refiner") return st.needs.map(([n, k]) => needRuns(n, k));
  return st.needs.filter(([n]) => found(n)).map(([n]) => named(n));
}
// A status line's colour: an idle machine is not a fault, so it is dim, never the alert colour.
export const statusTone = (state) => (state === "running" ? "cyan" : state === "waiting" || state === "stocked" ? "accent" : state === "unset" || state === "off" ? "flag" : state === "idle" ? "dim" : "alert");
function machineLines(state, owner, pieces, cols = 40, viewer = owner) {
  const ms = pieces.filter((q) => q.welded && machineOf(q.block));
  if (!ms.length) return [];
  const lines = [[["MACHINES", "dim"]]], seen = {};
  const docked = owner.pad ? dockedStructure(state, owner) : null;
  if (docked && !isNpcBase(docked)) lines.push([["  DOCKED: THEY DRAW ON ", "dim"], [up(docked.name), "accent"], [" TOO", "dim"]]);
  for (const q of ms) {
    const m = machineOf(q.block), st = machineStatus(state, owner, q);
    if (!st) continue;
    const many = ms.filter((p) => p.block === q.block).length > 1 ? ` ${(seen[q.block] = (seen[q.block] || 0) + 1)}` : "";
    lines.push([[`${up(m.name)}${many} `, "accent"], [st.text, statusTone(st.state)]]);
    if (m.kind === "lab") lines.push(q.recipes?.length ? [["  MAKES ", "dim"], ...q.recipes.flatMap((r, j) => [itemRun(r, j ? " " : ""), [itemName(r), "accent"]])] : [["  TAP IT IN EDIT TO SET A RECIPE", "dim"]]);
    let line = null;
    for (const runs of needList(m, st, (n) => researched(state, viewer, n))) {
      if (line && runsWidth(line) + 2 + runsWidth(runs) > cols) { lines.push(line); line = null; }
      line = line ? [...line, ["  ", "dim"], ...runs] : [["  ", "dim"], ...runs];
    }
    if (line) lines.push(line);
  }
  return lines;
}

function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
function iconButton(icon, label) {
  const b = el("button", "ib ia", `<span class="ms">${icon}</span><span class="t"></span>`);
  b.type = "button"; b.querySelector(".t").textContent = label; b.setAttribute("aria-label", label);
  return b;
}
// A button greyed with a reason: the reason is its title, and a tap says it instead of acting.
function arm(b, label, reason, act, deps) {
  b.classList.toggle("grey", !!reason); b.setAttribute("aria-disabled", String(!!reason));
  b.title = reason ? `${label}: ${reason}` : label;
  b.onclick = () => (reason ? deps.toast(reason) : act());
}

/**
 * deps: { state(), ship(), block() (the picked block id), send(msg), toast(text), onToggle(open), buildWindow() (opens the build window),
 *   shipStatus(pane, force) (draws Ship status, the ship's name, Core, Data and machines with their pause switches, into pane) }
 */
export function createInventory(host, deps) {
  host.innerHTML = "";
  const head = el("div", "ihead"), title = el("span", "ititle"), chips = el("div", "ichips");
  const close = iconButton("close", "Close (I)");
  // The close sits on the window's title bar (client/ui/dress.js, client/ui/close.js).
  close.classList.add("ix");
  // The Guide window (client/guidewin.js, plan 71) opens from here on its Materials tab: what the crew has found, what is held and what the next step takes.
  const catalogB = iconButton("checklist", "Guide: materials (K)");
  catalogB.hidden = !deps.buildWindow;
  // Two tabs at the top (2026-11-15): Cargo (the ship's hold and the base in reach) and Ship (Ship status: the name,
  // the Core, the Data and the machines aboard, the Crucible's pause switch among them). The amount chips are Cargo's.
  const tabs = el("div", "itabs"); tabs.setAttribute("role", "tablist");
  const tabEls = [["cargo", "Cargo"], ["ship", "Ship"]].map(([id, label]) => { const b = el("button", "chip itab"); b.type = "button"; b.dataset.tab = id; b.textContent = label; b.setAttribute("role", "tab"); b.title = id === "ship" ? "Ship status: name, Core, Data, machines and their pause switches" : "Cargo: the ship's hold and the base in reach"; b.onclick = () => setTab(id); tabs.append(b); return b; });
  head.append(tabs, title, chips, catalogB, close);
  const titleR = textRegion(title, { cols: () => 12 });
  const chipEls = AMOUNTS.map((n) => { const b = el("button", "chip"); b.type = "button"; b.textContent = amountLabel(n); b.title = `Move ${amountLabel(n)} at a time`; b.onclick = () => { amount = n; update(true); }; chips.append(b); return b; });
  const cols = el("div", "icols");
  const side = (name) => {
    const s = el("section", "icol"); s.dataset.side = name;
    const hdr = el("div", "ihdr"), hdrText = el("span", "itxt"), rows = el("div", "irows"), acts = el("div", "iacts"), mach = el("div", "imach");
    hdr.append(hdrText); s.append(hdr, rows, acts, mach); cols.append(s);
    // The row's text gets what its buttons leave: three on the ship's side, two on the base's.
    const width = () => colsFor(rows.clientWidth - (name === "ship" ? 3 : 2) * 44 - 8);
    return { s, hdr, rows, acts, mach, width, hdrR: textRegion(hdrText, { cols: () => colsFor(hdr.clientWidth - (name === "base" ? 48 : 0)) }), machR: textRegion(mach, { cols: () => colsFor(mach.clientWidth), wrap: false }) };
  };
  const ship = side("ship"), base = side("base");
  const swap = iconButton("swap_horiz", "Next base in reach"); base.hdr.append(swap);
  const unloadB = iconButton("move_to_inbox", "Unload all"); ship.acts.append(unloadB);
  const loadB = iconButton("construction", "Load for a build"); base.acts.append(loadB);
  const pane = el("div", "menu ipane"); pane.hidden = true; pane.setAttribute("role", "tabpanel");
  host.append(head, cols, pane);
  close.onclick = () => toggle(false);
  catalogB.onclick = () => { toggle(false); deps.buildWindow?.(); };
  swap.onclick = () => { baseIdx++; update(true); };

  let open = false, amount = 1, baseIdx = 0, lastAt = 0, tab = "cargo";
  function setTab(t) {
    tab = t === "ship" ? "ship" : "cargo";
    tabEls.forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    cols.hidden = tab !== "cargo"; chips.hidden = tab !== "cargo"; pane.hidden = tab !== "ship";
    if (open) update(true);
  }
  const rowCache = new Map();
  function rowOf(key) {
    let r = rowCache.get(key);
    if (!r) {
      const row = el("div", "irow"), txt = el("span", "itxt");
      row.append(txt);
      r = { row, region: textRegion(txt, { cols: () => 64 }), buttons: [] };
      rowCache.set(key, r);
    }
    return r;
  }
  function fillRows(sideEl, items, cols, buttonsFor, prefix) {
    const names = Object.keys(items).filter((n) => items[n] > 0).sort((a, b) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99));
    const want = [];
    for (const n of names) {
      const r = rowOf(`${prefix}|${n}`);
      r.region.set([itemLine(n, items[n], cols)]);
      const specs = buttonsFor(n);
      while (r.buttons.length < specs.length) { const b = iconButton(specs[r.buttons.length].icon, ""); r.row.append(b); r.buttons.push(b); }
      specs.forEach((sp, k) => { const b = r.buttons[k]; b.querySelector(".ms").textContent = sp.icon; b.setAttribute("aria-label", sp.label); arm(b, sp.label, sp.reason, sp.act, deps); if (sp.on !== undefined) { b.classList.add("iproc"); b.classList.toggle("on", sp.on); b.setAttribute("aria-pressed", String(sp.on)); } });
      want.push(r.row);
    }
    if (!names.length) { const r = rowOf(`${prefix}|`); r.region.set([[["EMPTY", "dim"]]]); r.buttons.forEach((b) => b.remove()); r.buttons = []; want.push(r.row); }
    const now = [...sideEl.rows.children];
    if (now.length !== want.length || now.some((c, k) => c !== want[k])) sideEl.rows.replaceChildren(...want);
  }
  // A raw's process switch (issue #274): whether refiners may take it from this inventory. Nothing for an item none refines.
  const processSpec = (st, me, owner, item) => {
    if (!canProcess(item)) return [];
    const on = processOn(owner, item);
    return [{ icon: on ? "toggle_on" : "toggle_off", on, label: `${on ? "Stop processing" : "Process"} ${item}`, reason: processReason(st, me, owner.id, item), act: () => deps.send({ type: "process", structure: owner.id, item, on: !on }) }];
  };
  function update(force = false) {
    if (!open) return;
    const now = performance.now();
    if (!force && now - lastAt < 200) return;
    lastAt = now;
    const st = deps.state(), me = deps.ship();
    tabEls.forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    if (tab === "ship") { deps.shipStatus?.(pane, force); return; }
    chipEls.forEach((b, k) => b.classList.toggle("on", AMOUNTS[k] === amount));
    titleR.set([[["INVENTORY", "accent"]]]);
    if (!st || !me) { ship.hdrR.set([[["NO SHIP YET", "dim"]]]); return; }
    const bases = basesInReach(st, me), b = bases.length ? bases[baseIdx % bases.length] : null;
    swap.hidden = bases.length < 2;
    const n = amount, amt = up(amountLabel(n)), sCols = ship.width(), bCols = base.width();
    // The ship: the cargo, then the machines aboard (the Crucible and any Furnace).
    ship.hdrR.set([[["SHIP ", "dim"], [up(me.name), "accent"]], [["CARGO ", "dim"], ...capacityBar(totalOf(me.items), shipCap(me))]]);
    fillRows(ship, me.items, sCols, (item) => {
      const t = b ? transferCount(st, me, b.id, item, n, "base") : "NO BASE IN REACH", j = jettisonCount(st, me, item, n);
      return [
        ...processSpec(st, me, me, item),
        { icon: "arrow_forward", label: `Move ${amt} ${item} to ${b ? b.name : "a base"}`, reason: typeof t === "string" ? t : null, act: () => deps.send({ type: "transfer", structure: b.id, item, n, to: "base" }) },
        { icon: "eject", label: `Jettison ${amt} ${item}`, reason: typeof j === "string" ? j : null, act: () => deps.send({ type: "jettison", item, n }) },
      ];
    }, "s");
    arm(unloadB, b ? `Unload all to ${b.name}` : "Unload all", b ? canUnloadAll(st, me, b.id) : "NO BASE IN REACH", () => deps.send({ type: "unloadall", structure: b.id }), deps);
    ship.machR.set(machineLines(st, me, me.pieces, colsFor(ship.mach.clientWidth)));
    // The base in reach: its pool, the load-for-a-build shortcut for the picked block, its machines.
    base.s.classList.toggle("none", !b);
    if (!b) {
      base.hdrR.set([[["NO BASE IN REACH", "dim"]], [["DOCK, OR HOLD BY A BASE", "dim"]]]);
      base.rows.replaceChildren(); base.machR.set([]); loadB.hidden = true;
    } else {
      const note = poolNote(b, me);
      base.hdrR.set([[["BASE ", "dim"], [up(b.name), "accent"], ...(bases.length > 1 ? [[` ${(baseIdx % bases.length) + 1}/${bases.length}`, "dim"]] : [])], [["POOL ", "dim"], ...capacityBar(totalOf(b.items), structureCapacity(b))], ...(note ? [[[note, "flag"]]] : [])]);
      fillRows(base, b.items, bCols, (item) => {
        const t = transferCount(st, me, b.id, item, n, "ship");
        return [...processSpec(st, me, b, item), { icon: "arrow_back", label: `Move ${amt} ${item} to ${me.name}`, reason: typeof t === "string" ? t : null, act: () => deps.send({ type: "transfer", structure: b.id, item, n, to: "ship" }) }];
      }, `b${b.id}`);
      const block = deps.block(), need = loadNeeds(st, me, b.id, block, 1), label = `Load for ${blockOf(block).name}`;
      loadB.hidden = isNpcBase(b); loadB.querySelector(".t").textContent = label;
      arm(loadB, label, typeof need === "string" ? need : null, () => deps.send({ type: "loadfor", structure: b.id, block, n: 1 }), deps);
      base.machR.set(machineLines(st, b, b.pieces, colsFor(base.mach.clientWidth), me));
    }
  }
  function toggle(on = !open) {
    open = on; host.hidden = !on; deps.onToggle?.(on);
    if (on) { lastAt = 0; update(true); requestAnimationFrame(() => { for (const r of [titleR, ship.hdrR, base.hdrR, ship.machR, base.machR, ...[...rowCache.values()].map((x) => x.region)]) r.redraw(); }); }
  }
  addEventListener("resize", () => { if (open) update(true); });
  setTab("cargo");
  return { toggle, update, setTab, get tab() { return tab; }, get open() { return open; }, get amount() { return amount; }, setAmount(n) { amount = n; update(true); } };
}
