// Undo (moved out of main.js for plan 72, workstream A): each tap or drag is one entry of what it placed (ids, undone
// by removing them) and what it removed (pieces, undone by placing them again as frames); a turn and a recolour carry
// what the piece was. The app (main.js) hands in what this reads of it as `env`; nothing here touches the DOM, so a
// Node test can drive it.
import { validOrient } from "./sim/orient.js";

/**
 * env: { depth, send(msg), editedStructure(), pending (place.js's Map of pieces not yet echoed), nextSeq(),
 *   onChange(entries) }
 */
export function createUndo(env) {
  const history = [];
  function remember(entry) { history.push(entry); if (history.length > env.depth) history.shift(); env.onChange(history.length); }
  function undo() {
    const s = env.editedStructure(), e = history.pop(); if (!s || !e) { env.onChange(history.length); return; }
    for (const id of e.placed) { env.send({ type: "remove", structure: s.id, id }); for (const [k, v] of env.pending) if (v.id === id) env.pending.delete(k); }
    for (const q of e.removed) env.send({ type: "place", structure: s.id, piece: { id: `${q.id}-u${env.nextSeq()}`, x: q.x, y: q.y, z: q.z, kind: q.kind, block: q.block, dir: q.dir, ...(validOrient(q.orient) ? { orient: q.orient } : {}), profile: q.profile, color: q.color } });
    for (const t of e.turned || []) env.send({ type: "turn", structure: s.id, id: t.id, quarters: 0, orient: t.from });
    for (const r of e.recolored || []) env.send({ type: "recolor", structure: s.id, id: r.id, color: r.color });
    env.onChange(history.length);
  }
  return { history, remember, undo };
}
