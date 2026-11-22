// Undo and Redo (plan 72, workstream A; moved out of main.js). The history belongs to one build session on one grid
// (Decision 4): it is emptied on leaving build mode and when the grid edited changes, so nothing laid on the base is
// undone on the ship, and nothing from an earlier session is undone unseen. Each tap or drag is one entry:
//   { placed: [id], removed: [piece], turned: [{ id, from, to }], recolored: [{ id, color, to }] }
// `placed` is undone by removing the ids, `removed` by placing the pieces again as frames, a turn by the orientation
// it had and a recolour by the colour it had. Undoing an entry returns its opposite, which is what Redo undoes in
// turn; a new act empties Redo. The app (main.js) hands in what this reads of it as `env`; nothing here touches the
// DOM, so a Node test drives it (scripts/undo-path.mjs).
import { validOrient } from "./sim/orient.js";

/**
 * env: { depth, send(msg), editedStructure() -> { id, pieces } or null, pending (place.js's Map of the pieces not yet
 *   echoed, by "x,y,z"), nextSeq(), onChange(undoable, redoable) }
 */
export function createUndo(env) {
  const history = [], redone = [];
  // The grid the entries were made on, and where a piece put back went: a piece removed and placed again has a new id,
  // so an older entry naming the old one (a turn, a recolour, a place) follows it.
  let grid = null;
  const alias = new Map();
  const live = (id) => { for (let i = 0; i < 64 && alias.has(id); i++) id = alias.get(id); return id; };
  const changed = () => env.onChange(history.length, redone.length);
  const empty = () => { history.length = 0; redone.length = 0; alias.clear(); };
  function clear() { empty(); grid = null; changed(); }
  // The grid edited now; a change of grid, or no grid (out of build mode), empties both lists.
  function sync() {
    const s = env.editedStructure(), id = s ? s.id : null;
    if (id !== grid) { empty(); grid = id; changed(); }
    return s;
  }
  function remember(entry) {
    if (!sync()) return;
    history.push(entry); if (history.length > env.depth) history.shift();
    redone.length = 0; changed();
  }
  const pieceNow = (s, id) => s.pieces.find((q) => q.id === id) ?? [...env.pending.values()].find((q) => q.id === id) ?? null;
  // Sends what takes the entry back, and returns the entry that takes that back.
  function invert(s, e) {
    const out = { placed: [], removed: [] };
    for (const id0 of e.placed || []) {
      const id = live(id0), q = pieceNow(s, id);
      env.send({ type: "remove", structure: s.id, id });
      for (const [k, v] of env.pending) if (v.id === id) env.pending.delete(k);
      if (q) out.removed.push({ id, x: q.x, y: q.y, z: q.z, kind: q.kind, block: q.block, dir: q.dir, orient: q.orient, profile: q.profile, color: q.color });
    }
    for (const q of e.removed || []) {
      // One "-u" suffix however many times a piece comes back: an id is 40 characters at most (the sim's ID_RE).
      const id = `${String(q.id).replace(/-u\d+$/, "")}-u${env.nextSeq()}`;
      env.send({ type: "place", structure: s.id, piece: { id, x: q.x, y: q.y, z: q.z, kind: q.kind, block: q.block, dir: q.dir, ...(validOrient(q.orient) ? { orient: q.orient } : {}), profile: q.profile, color: q.color } });
      alias.set(q.id, id); out.placed.push(id);
    }
    for (const t of e.turned || []) {
      env.send({ type: "turn", structure: s.id, id: live(t.id), quarters: 0, orient: t.from });
      (out.turned ??= []).push({ id: t.id, from: t.to, to: t.from });
    }
    for (const r of e.recolored || []) {
      const id = live(r.id), to = r.to ?? pieceNow(s, id)?.color;
      env.send({ type: "recolor", structure: s.id, id, color: r.color });
      if (to !== undefined) (out.recolored ??= []).push({ id: r.id, color: to, to: r.color });
    }
    return out;
  }
  function step(from, to) {
    const s = sync(), e = s ? from.pop() : null;
    if (!e) { changed(); return false; }
    const back = invert(s, e);
    if (to) to.push(back);
    changed();
    return true;
  }
  return {
    history, redone, remember, clear, sync, live,
    undo: () => step(history, redone),
    redo: () => step(redone, history),
    /** Takes the last entry back for good (a tap that turned into a pan): it is not offered to Redo. */
    drop: () => step(history, null),
  };
}
