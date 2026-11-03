// Wrecks on the client (plan 40, sim/wreck.ts): the More menu's rows (Recover, Salvage, Abandon), the
// ship block's line naming your wreck, and each wreck drawn on its surface as dim dashed pieces.
import { wreckInReach, ownWrecks, canRecover, canSalvage, canAbandon, planetById } from "./sim/index.js";

// Rows for the overflow menu, each only when it can run now. Abandon asks for a second tap within
// ABANDON_MS, since it costs the Cockpit.
const ABANDON_MS = 4000;
let abandonAsked = 0;
export function wreckRows(row, state, me, send, toast) {
  if (!me || !state) return;
  const w = wreckInReach(state, me);
  if (w && !canRecover(state, me, w)) row("build", "Recover wreck", () => send({ type: "recover", id: w.id }));
  if (w && !canSalvage(state, me, w)) row("download", `Salvage ${w.owner === me.name ? "wreck" : `${w.owner}'s wreck`}`, () => send({ type: "salvage", id: w.id }));
  if (!canAbandon(state, me)) row("eject", me.loaner ? "Send loaner home" : "Abandon ship", () => {
    if (me.loaner || performance.now() - abandonAsked < ABANDON_MS) { abandonAsked = 0; send({ type: "abandon" }); return; }
    abandonAsked = performance.now(); toast("ABANDON: THE COCKPIT IS LOST. CHOOSE IT AGAIN TO WRECK THE SHIP HERE");
  });
}
// The ship block's line: where your wreck lies, or what to do beside it.
export function wreckLine(state, me) {
  const w = me && ownWrecks(state, me)[0];
  if (!w) return me && me.loaner ? "LOANER" : null;
  const here = wreckInReach(state, me) === w, p = planetById(state, w.surface);
  return here ? (canRecover(state, me, w) ? `WRECK HERE: ${canRecover(state, me, w)}` : "WRECK HERE: RECOVER IN MORE") : `WRECK ON ${p ? p.name.toUpperCase() : w.surface}`;
}

// The wrecks' drawing: one station per wreck, placed by place(w) -> { x, y, s } or null when it is
// not on the shown surface; models(pieces) gives the station models of a list of pieces.
export function createWreckLayer(view, C) {
  const objs = new Map();
  return {
    draw(wrecks, place, models) {
      const live = new Set();
      for (const w of wrecks) {
        let o = objs.get(w.id);
        if (!o) { o = { station: view.station(), label: view.label(C.DIM, 1), key: "" }; objs.set(w.id, o); }
        live.add(w.id);
        const at = place(w);
        o.station.group.visible = !!at; o.label.show(!!at);
        if (!at) continue;
        const key = w.pieces.map((q) => q.id + (q.welded ? "w" : "f")).join();
        if (key !== o.key) {
          o.key = key;
          let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
          for (const q of w.pieces) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x + 1); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y + 1); }
          const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
          o.station.set(models(w.pieces).map((m) => ({ ...m, x: m.x - cx, y: m.y - cy, frame: true, color: C.DIM })));
        }
        o.station.group.position.set(at.x, at.y, 0); o.station.group.scale.setScalar(at.s);
        o.label.place(at.x, at.y, at.s * 3.5, `WRECK ${w.owner.toUpperCase()}`);
      }
      for (const [id, o] of objs) if (!live.has(id)) { o.station.remove(); o.label.remove(); objs.delete(id); }
    },
  };
}
