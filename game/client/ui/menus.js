// The menus' layout (plan 68, EX-2): a list of items to a system-ascii Grid, a frame around rows,
// dividers, label/value lines, notes and chip rows. Pure: scripts/ui-path.mjs snapshots it and
// client/ui/host.js renders it and lays the app's own elements over its targets.
//
// An item is one of
//   { kind: "row", id, label, icon?, key?, value?, on?, grey?, line2?, sub?, input? }
//   { kind: "kv", label, value, head? }   { kind: "sep" }   { kind: "note", text }
//   { kind: "heading", text }             { kind: "chips", items: [{ id, label, icon?, grey? }] }
// `state` is { hover, focus }: the id of the row the pointer is over and the one with focus.
import { Grid, divider, heading, kv, note, row, windowFrame } from "@arfct/system-ascii";

const len = (s) => [...(s ?? "")].length;

/** Columns a row needs: bar, indent, icon, label, value and key, with a column between each. */
function need(it) {
  if (it.kind === "row") {
    let n = 2 + (it.sub ? 2 : 0) + (it.icon ? 3 : 0) + len(it.label);
    if (it.value) n += 2 + len(it.value);
    if (it.input) n += 2 + Math.max(12, it.input);
    if (it.key) n += 3 + len(it.key);
    if (it.line2) n = Math.max(n, 2 + (it.sub ? 2 : 0) + (it.icon ? 3 : 0) + len(it.line2));
    return n;
  }
  if (it.kind === "kv") return 4 + len(it.label) + 2 + len(it.value);
  if (it.kind === "heading") return 4 + len(it.text);
  if (it.kind === "chips") return it.items.reduce((s, c) => s + 5 + len(c.label), 0) + 2;
  return 0;
}

/**
 * The menu's grid. `minCols` and `maxCols` bound the width (frame included); notes wrap to it.
 * Returns { g, slots } where slots maps a row's id to its input slot's cells.
 */
export function menuGrid(list, { minCols = 28, maxCols = 44, state = {}, title } = {}) {
  // Dividers only between items: none first or last, a run of them one.
  const items = list.filter((it, i) => it.kind !== "sep" || (i > 0 && list[i - 1].kind !== "sep" && list.slice(i + 1).some((n) => n.kind !== "sep")));
  while (items[0]?.kind === "sep") items.shift();
  const inner = Math.max(0, ...items.map(need));
  const w = Math.max(minCols, Math.min(maxCols, inner + 2));
  const iw = w - 2;
  const st = (id) => (state.focus === id ? "focus" : state.hover === id ? "hover" : "rest");
  // Two passes: the first, into a grid tall enough for anything, measures the height.
  const place = (g) => {
    let y = 1;
    const slots = {};
    for (const it of items) {
      if (it.kind === "row") {
        const value = it.input ? " ".repeat(Math.min(iw - 8, Math.max(12, it.input))) : it.value;
        const h = row(g, 1, y, iw, {
          id: it.id,
          label: it.label.toUpperCase(),
          icon: it.icon,
          key: it.key,
          value: value ? value.toUpperCase() : value,
          indent: it.sub ? 2 : 0,
          on: it.on,
          line2: it.line2 ? it.line2.toUpperCase() : undefined,
          tone: it.grey ? "ghostText" : "accent",
          state: st(it.id),
        });
        if (it.input) {
          const vw = len(value);
          slots[it.id] = { x: w - 3 - (it.key ? len(it.key) + 1 : 0) - vw + 1, y, w: vw, h: 1 };
          g.fill(slots[it.id].x, y, vw, 1, " ");
        }
        y += h;
      } else if (it.kind === "kv") {
        if (it.head) {
          g.line(3, y, it.label.toUpperCase(), { width: Math.max(1, iw - len(it.value) - 5), fg: "accent" });
          g.textRight(w - 4, y, it.value.toUpperCase(), "dim");
        } else kv(g, 3, y, iw - 4, it.label.toUpperCase(), it.value.toUpperCase());
        y += 1;
      } else if (it.kind === "sep") {
        divider(g, 0, y, w);
        y += 1;
      } else if (it.kind === "heading") {
        y += heading(g, 3, y, iw - 4, it.text.toUpperCase());
      } else if (it.kind === "note") {
        y += note(g, 3, y, iw - 4, it.text.toUpperCase());
      } else if (it.kind === "chips") {
        const n = it.items.length;
        let x = 1;
        it.items.forEach((c, i) => {
          const cw = i === n - 1 ? iw + 1 - x : Math.floor(iw / n);
          row(g, x, y, cw, { id: c.id, label: c.label.toUpperCase(), icon: c.icon, tone: c.grey ? "ghostText" : "accent", state: st(c.id) });
          x += cw;
        });
        y += 1;
      }
    }
    return { y, slots };
  };
  const rows = 4 + items.reduce((s, it) => s + (it.kind === "note" ? Math.ceil(len(it.text) / Math.max(1, iw - 4)) + 2 : 2), 0);
  const { y } = place(new Grid(w, rows));
  const h = Math.max(3, y + 1);
  const g = new Grid(w, h);
  windowFrame(g, 0, 0, w, h, { title });
  const { slots } = place(g);
  return { g, slots };
}
