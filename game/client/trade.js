// The trade sheet (plan 33): docked at an NPC base, its catalog entry and its table, one row a
// button. Each row reads what it takes and gives with the item symbols (plan 37) and the standing it
// needs; a row that cannot run now is greyed with the sim's reason (canTrade, the string the server
// refuses with), and a tap on it toasts the reason. Text is drawn through system-ascii (plan 24) in
// the menus' frame; the icons are Material Symbols Sharp. Built on demand, so index.html is untouched.
import { textRegion, colsFor, itemRun, itemMark } from "./ascii.js";
import { modal } from "@arfct/system-ascii";
import { itemName } from "./names.js";
import { hostWindow } from "./ui/host.js";
import { menuGrid } from "./ui/menus.js";
import { tradeBase, canTrade, standingOf, rowTakes, exoticLeft, totalOf, shipCapacity, isNpcId, npcBaseById, STANDING_MAX, EXOTIC_DAILY } from "./sim/index.js";

const CSS = `
#trade { position:fixed; inset:0; display:flex; align-items:center; justify-content:center; background:rgba(22,22,29,.7); z-index:8; }
#trade[hidden] { display:none; }
#trade .box { width:440px; max-width:calc(100vw - 20px); max-height:calc(100dvh - 40px); overflow-y:auto; padding:10px 0 8px; background:var(--fill); border:1px solid var(--lav); border-radius:2px; }
#trade .head { padding:0 12px 6px; }
#trade .row { display:flex; align-items:center; gap:12px; width:100%; padding:8px 12px; border:0; border-radius:0; background:none; color:inherit; text-align:left; cursor:pointer; }
#trade .row:hover { background:var(--fill2); }
#trade .row.grey { opacity:.45; }
#trade .row .ms { font-size:20px; flex:none; width:20px; }
#trade .row .t { flex:1; min-width:0; }
#trade .foot { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 12px 4px; }
#trade .foot .t { flex:1; min-width:0; }
#trade .close { display:flex; align-items:center; gap:6px; padding:6px 10px; background:none; border:1px solid var(--lav); border-radius:2px; color:inherit; font:inherit; font-size:11px; letter-spacing:.08em; text-transform:uppercase; cursor:pointer; }
#trade button:focus-visible { outline:1px solid var(--flag); outline-offset:2px; }
`;

// A count, the symbol's tile, then the name: 5 🜃 CERAMIC.
// The name is the crew's for it (plan 71, workstream E): plain once found, else in the phonemic script, with the row
// itself, the trade, the act that resolves it.
const goods = (n, name) => [[`${n} `, "accent"], itemRun(name), [itemName(name, { met: true }), "accent"]];
const pad = (k) => k.padStart(8);

// The catalog entry (plan 49) as plain lines, for the sheet's head and the top-left console.
export function npcEntry(state, id, shipName) {
  const b = npcBaseById(state, id);
  if (!b) return null;
    return [
    `${pad("BASE")}: ${b.name}`,
    `${pad("KIND")}: ${b.kind.toUpperCase()}`,
    `${pad("FACTION")}: ${b.faction}`,
    `${pad("REGION")}: ${b.region.toUpperCase()}`,
    `${pad("SELLS")}: ${itemMark(b.sells)}${itemName(b.sells, { met: true })}`,
    `${pad("WANTS")}: ${itemMark(b.wants)}${itemName(b.wants, { met: true })}`,
    `${pad("STANDING")}: ${standingOf(state, b.id, shipName)} / ${STANDING_MAX}`,
  ];
}
export { isNpcId };

// The sheet. send(msg) goes to the server; toast(text) shows a refusal.
export function createTradeSheet({ send, toast }) {
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  const root = document.createElement("div");
  root.id = "trade"; root.hidden = true;
  root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Trade");
  root.innerHTML = `<div class="box"><div class="head"></div><div class="rows"></div><div class="foot"><span class="t"></span><button type="button" class="close">Close</button></div></div>`;
  document.body.append(root);
  const box = root.querySelector(".box"), cols = () => colsFor(Math.min(440, innerWidth - 20) - 24);
  const head = textRegion(root.querySelector(".head"), { align: "left", cols });
  const foot = textRegion(root.querySelector(".foot .t"), { align: "left", cols: () => cols() - 12 });
  const rowsHost = root.querySelector(".rows");
  let open = false, rows = [], key = "", last = { state: null, ship: null };

  // The sheet is drawn by the window host (plan 68, EX-3) and is a modal while open.
  hostWindow(box, menuGrid, { minPx: () => Math.min(440, innerWidth - 20) });
  let unmodal = null;
  function close() { open = false; root.hidden = true; const u = unmodal; unmodal = null; u?.(); }
  root.querySelector(".close").addEventListener("click", close);
  root.addEventListener("click", (e) => { if (e.target === root) close(); });
  // Escape closes the sheet before the game's own Escape (zoom out) sees it.
  addEventListener("keydown", (e) => { if (open && e.code === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); close(); } }, true);

  function build(n) {
    rowsHost.replaceChildren();
    rows = [];
    for (let i = 0; i < n; i++) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "row";
      b.innerHTML = `<span class="ms">swap_horiz</span><span class="t"></span>`;
      const text = textRegion(b.querySelector(".t"), { align: "left", cols: () => cols() - 4 });
      b.addEventListener("click", () => {
        const { state, ship } = last;
        const why = state && ship ? canTrade(state, ship, i) : "NO SHIP";
        if (why) { toast(why); return; }
        send({ type: "trade", row: i });
      });
      rowsHost.append(b);
      rows.push({ b, text });
    }
  }

  // Redraws from the latest state; closes itself when the ship is no longer on an NPC pad.
  function update(state, ship) {
    last = { state, ship };
    if (!open) return;
    const base = state && ship ? tradeBase(state, ship) : null;
    if (!base) { close(); return; }
    const standing = standingOf(state, base.id, ship.name);
    const k = JSON.stringify([base.id, standing, ship.items, exoticLeft(state, base.id, ship.name), Math.floor(state.t / 3600)]);
    if (k === key) return;
    const flicker = !key;
    key = k;
    head.set(npcEntry(state, base.id, ship.name), { flicker });
    if (rows.length !== base.rows.length) build(base.rows.length);
    base.rows.forEach((r, i) => {
      const why = canTrade(state, ship, i), take = rowTakes(r, standing);
      const tail = standing < r.standing ? [[`  AT ${r.standing}`, "dim"]] : r.shape === "Exotic" ? [[`  ${exoticLeft(state, base.id, ship.name)}/${EXOTIC_DAILY} TODAY`, "dim"]] : [];
      const line = [...goods(take, r.take), [" -> ", "dim"], ...goods(r.giveN, r.give), ...tail];
      rows[i].text.set([line], { flicker });
      rows[i].b.classList.toggle("grey", !!why);
      rows[i].b.setAttribute("aria-disabled", String(!!why));
      const label = `${r.shape}: ${take} ${r.take} for ${r.giveN} ${r.give}`;
      rows[i].b.title = why ? `${label}: ${why}` : label;
      rows[i].b.setAttribute("aria-label", rows[i].b.title);
    });
    const items = Object.entries(ship.items).filter(([, n]) => n > 0).slice(0, 6);
    foot.set([[["CARGO ", "dim"], ...items.flatMap(([n, c]) => [itemRun(n), [`${c} `, "accent"]]), [`${totalOf(ship.items)}/${shipCapacity(ship.pieces)}`, "dim"]]], { flicker });
  }

  return {
    open() { open = true; key = ""; root.hidden = false; update(last.state, last.ship); box.querySelector("button")?.focus({ preventScroll: true }); if (open) unmodal ??= modal(root, { initial: box.querySelector("button"), onClose: () => { unmodal = null; if (open) close(); } }); },
    close, update,
    get isOpen() { return open; },
    // For scripts: the rows as drawn.
    rows: () => rows.map(({ b, text }) => ({ text: text.text(), grey: b.classList.contains("grey"), title: b.title })),
    head: () => head.text(),
  };
}
