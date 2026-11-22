// Marks (plan 71, workstream B): an item's symbol drawn at a world point for a frame, as a label from a pool, so the
// scene can say "this many, here" each frame without keeping a label per thing. Two uses: the symbol of what an unpaid
// frame lacks, on the frame; and a product's symbol lifting off the machine that made it.
export function createMarks(view) {
  const pool = [];
  let used = 0;
  return {
    /** Starts a frame: every mark not put again before end() is hidden. */
    begin() { used = 0; },
    /** A symbol centred on (x, y, z) in `color` at `opacity`. */
    put(x, y, z, symbol, color, opacity = 1) {
      if (!symbol) return;
      const l = pool[used] ?? (pool[used] = make());
      used++;
      l.el.style.color = color; l.el.style.opacity = String(Math.max(0, Math.min(1, opacity)));
      l.place(x, y, z, "", 0, symbol, true);
    },
    end() { for (let i = used; i < pool.length; i++) pool[i].show(false); },
    /** What is showing, for a test: [{ symbol, opacity, px, py }]. */
    shown() { return pool.slice(0, used).filter((l) => l.on).map((l) => ({ symbol: l.sym, opacity: Number(l.el.style.opacity), px: Math.round(l.px), py: Math.round(l.py), visible: l.shown })); },
  };
  function make() { const l = view.label("", 0, true); l.el.classList.add("mark"); return l; }
}
