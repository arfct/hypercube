// Placing with the Edit tool (plan 71, workstream B; moved out of main.js): a tap lays a frame, a Shift-drag lays or
// removes a run, and the toast that says what a frame the pool cannot pay for is short of. The app (main.js) hands in
// what this reads of it as `env`; nothing here touches the DOM at import, so a Node test can import the pure parts.
import { ITEMS, RECIPES, MACHINES, blockShape, isShipCore, isBaseCore, machineOf, blockOf, buildReach, costShortfall, spendCost, placedOnce } from "./sim/index.js";
import { placedOrient, pickOrient, orientModel } from "./picker.js";
import { placeReason } from "./placeok.js";

// Where a material comes from, for the shortfall toast (plan 64): a raw's place, a gas's Condenser, what refines to
// it, or its recipe and machine. name is the item's name in capitals, as the sim's shortfall writes it.
export function sourceOf(name) {
  const it = ITEMS.find((i) => i.name.toUpperCase() === name);
  if (!it) return "";
  if (it.stage === "raw") return `${name} COMES FROM ${it.where.toUpperCase()}`;
  if (it.stage === "gas") return `${name}: A CONDENSER ON ${it.where.toUpperCase()}`;
  const raws = ITEMS.filter((i) => i.refinesTo === it.name).map((i) => i.name.toUpperCase());
  if (raws.length) return `${name}: REFINE ${raws.slice(0, 2).join(" OR ")}`;
  const r = RECIPES.find((x) => x.name === it.name);
  return r ? `${name}: ${r.inputs.join(" + ").toUpperCase()} IN THE ${(MACHINES.find((m) => m.id === r.machines[0])?.name ?? "LAB").toUpperCase()}` : "";
}
// The cells of a straight run from a to b on a's layer, both ends included.
export function lineCells(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dy)), out = [];
  for (let i = 0; i <= n; i++) out.push([a[0] + Math.round((dx * i) / n || 0), a[1] + Math.round((dy * i) / n || 0), a[2]]);
  return out;
}
// Frames nobody can pay for (plan 71, Decision 6): a frame is laid free and paid for at its weld, so the pool is
// promised to the frames in the order they were laid. frameDues walks them in that order over a copy of the reach
// (the pool, then the cargo: sim buildReach) and returns `unpaid`, a Map from the id of each frame the reach cannot
// pay for to the name of the first material it lacks, and `left`, the reach less what the paid frames are owed.
export function frameDues(pieces, reach) {
  const left = (reach ?? []).map((it) => ({ ...it })), unpaid = new Map();
  const have = (k) => left.reduce((n, it) => n + (it[k] || 0), 0);
  for (const q of pieces ?? []) {
    if (q.welded) continue;
    const cost = blockOf(q.block).cost;
    if (!costShortfall(left, cost)) { spendCost(left, cost); continue; }
    unpaid.set(q.id, Object.keys(cost).find((k) => have(k) < cost[k]) ?? Object.keys(cost)[0]);
  }
  return { unpaid, left };
}
// Why a drag may not lay one more frame of `block`, or null: what the reach, less what the frames already laid are
// owed, is short of (the sim's own shortfall text). A single tap never asks: it lays its frame whatever the pool holds.
export function runShortfall(pieces, reach, block) { return costShortfall(frameDues(pieces, reach).left, blockOf(block).cost); }
// A short key of what is unpaid, for a redraw key.
export const duesKey = (unpaid) => [...unpaid].map(([id, k]) => id + ":" + k).join(",");

/**
 * env: { pick, figure, net, toast, picker(), myShipId(), flat(kind), editedStructure(), editQuarter(), outsideArea(structure, [x, y]),
 *   structure(id), selectAt(e), targetInfo(s, f, sx, sy, del), cellOnLayer(f, sx, sy, z), deleteAt(s, cell), remember(entry), myShip(), setTool(tool),
 *   openComputer(id), openRecipes(id, piece), setHover(info, flash), setLastPointer(p),
 *   noGrid() -> why the grid takes no taps now (the Base side with no base placed, plan 72), or null }
 */
export function createPlace(env) {
  const { pick, figure } = env;
  // A frame the pool cannot pay for (plan 64): the figure's note says what is short; the toast says it once per
  // material, with where that material comes from, and again only after the shortfall has cleared.
  function tellShortfall(note) {
    const m = /NEED \d+ (.+), HAVE \d+$/.exec(note || "");
    if (!m) { figure.told = null; return; }
    if (figure.told === m[1]) return;
    figure.told = m[1];
    const from = sourceOf(m[1]);
    env.toast(from ? `${m[0]}\n${from}` : m[0]);
  }
  // Pieces placed in this tab that the server has not yet echoed, so a drag's cells read as taken.
  const pending = new Map();
  let pieceSeq = 0;
  function at(s, x, y, z) { return s.pieces.find((q) => q.x === x && q.y === y && q.z === z) || pending.get(`${x},${y},${z}`) || null; }
  // Why the sim would refuse the pick in a cell (client/placeok.js), the pieces not yet echoed counted; null where it
  // would lay the frame. The ghost asks the same question before it draws (render/scene.js drawGhost).
  const reasonAt = (s, cell) => placeReason(s, env.flat(pick.kind) ? [cell[0], cell[1], 0] : cell, pick, [...pending.values()]);
  // A pad or an extractor sits on the foundation: a pick of one lands on layer 1 whatever the layer button says.
  // A cell the sim would refuse is asked first (plan 72, bug 2): the reason is toasted (a tap) and nothing is sent,
  // so no frame is drawn that the server then takes away. `quiet` is a drag's, which passes over such cells.
  function placeAt(s, [x, y, z], quiet = false) {
    if (env.flat(pick.kind)) z = 0;
    if (at(s, x, y, z)) return null;
    const why = reasonAt(s, [x, y, z]);
    if (why) { if (!quiet) env.toast(why); return null; }
    const kind = blockShape(pick.block, pick.kind);
    const orient = placedOrient(kind, pick.block, pickOrient(pick), env.editQuarter());
    const piece = { id: `${env.myShipId()}-${Date.now().toString(36)}-${pieceSeq++}`, x, y, z, kind, block: pick.block, dir: orientModel(kind, orient).dir, orient, profile: pick.profile, color: pick.color };
    pending.set(`${x},${y},${z}`, { ...piece, welded: false, pendingUntil: performance.now() + 2000 });
    env.net.send({ type: "place", structure: s.id, piece });
    return piece.id;
  }
  let drag = null;
  // What a weld on the edited grid draws on: the base's pool then the cargo (the docked base's, for the ship's grid).
  const reachOf = (s) => { const me = env.myShip(); return me ? buildReach(me, s.structure) : []; };
  // A tap (or a right-click, which deletes with any tool) acts on the cell under it and flashes the
  // outline there; with Shift held, a drag then lays or removes a run (a plain drag pans, issue 175).
  // An entry joins the history when it first holds something, so a refused tap leaves nothing to undo.
  const kept = new WeakSet();
  const keep = (entry) => { if (!kept.has(entry) && (entry.placed.length || entry.removed.length)) { kept.add(entry); env.remember(entry); } };
  function pointerDown(e, del = pick.tool === "delete") {
    const s = env.editedStructure(); if (!s) return false;
    // The Base side with no base placed (plan 72, bug 3): the ship's grid is on screen and takes no taps.
    { const why = env.noGrid?.(); if (why) { env.setHover(null, false); env.toast(why); return true; } }
    if (pick.tool === "select" && !del) {
      env.selectAt(e);
      // A panel opens from the Select tool only (plan 72, bug 4): with a block picked, a tap on a Core's or a lab's
      // face lays a frame against it. The grid's Core opens its panel: a base's Computer, or your ship's Cockpit
      // (plan 50); a lab opens its recipe picker (plan 64): it makes nothing until a recipe is set on it.
      const hit = env.targetInfo(s, s.frame, e.clientX, e.clientY, true).hit, tapped = hit && at(s, ...hit);
      if (tapped && tapped.welded && (s.kind === "ship" ? isShipCore(tapped.block) : isBaseCore(tapped.block) && env.structure(s.id))) env.openComputer(s.id);
      else if (tapped && tapped.welded && machineOf(tapped.block)?.kind === "lab") env.openRecipes(s.id, tapped.id);
      return true;
    }
    const f = s.frame, info = env.targetInfo(s, f, e.clientX, e.clientY, del), c = info.cell;
    env.setHover({ ...info, live: false }, true);
    if (!c) return true;
    const entry = { placed: [], removed: [] };
    const act = (cell) => { if (del) { const q = env.deleteAt(s, cell); if (q) entry.removed.push(q); } else { const id = placeAt(s, cell); if (id) entry.placed.push(id); } };
    act(c);
    // A block that is needed once or is costly is laid once per pick (plan 71, Proposed 4): the tool returns to Select
    // with the block still first in the recents, and no drag lays a run of it. Shift held keeps the pick.
    const once = !del && placedOnce(pick.block);
    if (!del && entry.placed.length) { env.picker().remember(); if (once && !e.shiftKey) env.setTool("select"); }
    drag = once ? null : { s, f, start: c, last: c.join(","), done: new Map([[c.join(","), true]]), entry, del, spent: false };
    keep(entry);
    return true;
  }
  function pointerMove(e) {
    const s = env.editedStructure(); if (!s) return;
    env.setLastPointer({ x: e.clientX, y: e.clientY });
    if (env.noGrid?.()) { env.setHover(null, false); return; }
    const f = s.frame;
    env.setHover(env.targetInfo(s, f, e.clientX, e.clientY, drag ? drag.del : undefined), false);
    if (!drag) return;
    const end = env.cellOnLayer(f, e.clientX, e.clientY, drag.start[2]); if (!end) return;
    const key = end.join(","); if (key === drag.last || drag.spent) return; drag.last = key;
    for (const c of lineCells(drag.start, end)) {
      const k = c.join(","); if (drag.done.has(k)) continue;
      if (drag.del) { drag.done.set(k, true); const q = env.deleteAt(s, c); if (q) { drag.entry.removed.push(q); keep(drag.entry); } continue; }
      // A cell taken, or one the sim would refuse (plan 72): the run passes over it.
      if (at(s, ...c) || reasonAt(s, c)) { drag.done.set(k, true); continue; }
      // The run stops where the pool is spent (plan 71, Decision 6): what the frames laid so far are owed, the ones
      // not yet echoed among them, leaves too little for one more.
      const short = runShortfall([...s.pieces, ...[...pending.values()].filter((q) => !s.pieces.some((x) => x.id === q.id))], reachOf(s), pick.block);
      if (short) { drag.spent = true; env.toast(`THE RUN STOPS HERE\n${short}`); break; }
      drag.done.set(k, true);
      const id = placeAt(s, c, true); if (id) { drag.entry.placed.push(id); keep(drag.entry); }
    }
  }
  function sweepPending() { const now = performance.now(); for (const [k, v] of pending) if (v.pendingUntil < now) pending.delete(k); }
  setInterval(sweepPending, 1000);
  return {
    tellShortfall, at, placeAt, reasonAt, reachOf, pointerDown, pointerMove, pending,
    /** The next number for a piece id made in this tab. */
    nextSeq: () => pieceSeq++,
    /** The run being dragged, or null. */
    get drag() { return drag; },
    endDrag() { drag = null; },
  };
}
