// Placing with the Edit tool (plan 71, workstream B; moved out of main.js): a tap lays a frame, a Shift-drag lays or
// removes a run, and the toast that says what a frame the pool cannot pay for is short of. The app (main.js) hands in
// what this reads of it as `env`; nothing here touches the DOM at import, so a Node test can import the pure parts.
import { ITEMS, RECIPES, MACHINES, blockShape, isShipCore, isBaseCore, machineOf } from "./sim/index.js";
import { placedOrient, pickOrient, orientModel } from "./picker.js";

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

/**
 * env: { pick, figure, net, toast, picker(), myShipId(), flat(kind), editedStructure(), editQuarter(), outsideArea(structure, [x, y]),
 *   structure(id), selectAt(e), targetInfo(s, f, sx, sy, del), cellOnLayer(f, sx, sy, z), deleteAt(s, cell), remember(entry),
 *   openComputer(id), openRecipes(id, piece), setHover(info, flash), setLastPointer(p) }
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
  // A pad or an extractor sits on the foundation: a pick of one lands on layer 1 whatever the layer button says.
  function placeAt(s, [x, y, z]) {
    if (env.flat(pick.kind)) z = 0;
    if (at(s, x, y, z)) return null;
    // The server refuses a cell the base's area does not touch (plan 60); say so at once.
    if (s.kind === "structure" && env.outsideArea(s.structure, [x, y])) { env.toast("OUTSIDE THE BASE'S AREA"); return null; }
    const kind = blockShape(pick.block, pick.kind);
    const orient = placedOrient(kind, pick.block, pickOrient(pick), env.editQuarter());
    const piece = { id: `${env.myShipId()}-${Date.now().toString(36)}-${pieceSeq++}`, x, y, z, kind, block: pick.block, dir: orientModel(kind, orient).dir, orient, profile: pick.profile, color: pick.color };
    pending.set(`${x},${y},${z}`, { ...piece, welded: false, pendingUntil: performance.now() + 2000 });
    env.net.send({ type: "place", structure: s.id, piece });
    return piece.id;
  }
  let drag = null;
  // A tap (or a right-click, which deletes with any tool) acts on the cell under it and flashes the
  // outline there; with Shift held, a drag then lays or removes a run (a plain drag pans, issue 175).
  function pointerDown(e, del = pick.tool === "delete") {
    const s = env.editedStructure(); if (!s) return false;
    if (pick.tool === "select" && !del) return env.selectAt(e);
    const f = s.frame, info = env.targetInfo(s, f, e.clientX, e.clientY, del), c = info.cell;
    env.setHover({ ...info, live: false }, true);
    const tapped = !del && info.hit && at(s, ...info.hit);
    // The grid's Core opens its panel: a base's Computer, or your ship's Cockpit (plan 50).
    if (tapped && tapped.welded && (s.kind === "ship" ? isShipCore(tapped.block) : isBaseCore(tapped.block) && env.structure(s.id))) { env.openComputer(s.id); return true; }
    // A lab opens its recipe picker (plan 64): it makes nothing until a recipe is set on it.
    if (tapped && tapped.welded && machineOf(tapped.block)?.kind === "lab") { env.openRecipes(s.id, tapped.id); return true; }
    if (!c) return true;
    const entry = { placed: [], removed: [] };
    const act = (cell) => { if (del) { const q = env.deleteAt(s, cell); if (q) entry.removed.push(q); } else { const id = placeAt(s, cell); if (id) entry.placed.push(id); } };
    act(c);
    if (!del && entry.placed.length) env.picker().remember();
    drag = { s, f, start: c, last: c.join(","), done: new Map([[c.join(","), true]]), entry, del };
    env.remember(entry);
    return true;
  }
  function pointerMove(e) {
    const s = env.editedStructure(); if (!s) return;
    env.setLastPointer({ x: e.clientX, y: e.clientY });
    const f = s.frame;
    env.setHover(env.targetInfo(s, f, e.clientX, e.clientY, drag ? drag.del : undefined), false);
    if (!drag) return;
    const end = env.cellOnLayer(f, e.clientX, e.clientY, drag.start[2]); if (!end) return;
    const key = end.join(","); if (key === drag.last) return; drag.last = key;
    for (const c of lineCells(drag.start, end)) {
      const k = c.join(","); if (drag.done.has(k)) continue; drag.done.set(k, true);
      if (drag.del) { const q = env.deleteAt(s, c); if (q) drag.entry.removed.push(q); } else { const id = placeAt(s, c); if (id) drag.entry.placed.push(id); }
    }
  }
  function sweepPending() { const now = performance.now(); for (const [k, v] of pending) if (v.pendingUntil < now) pending.delete(k); }
  setInterval(sweepPending, 1000);
  return {
    tellShortfall, at, placeAt, pointerDown, pointerMove, pending,
    /** The next number for a piece id made in this tab. */
    nextSeq: () => pieceSeq++,
    /** The run being dragged, or null. */
    get drag() { return drag; },
    endDrag() { drag = null; },
  };
}
