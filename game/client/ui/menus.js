// The menus' layout (plan 68, EX-2): a list of items to a system-ascii Grid, a frame around rows,
// dividers, label/value lines, notes and chip rows. Pure: scripts/ui-path.mjs snapshots it and
// client/ui/host.js renders it and lays the app's own elements over its targets.
//
// An item is one of
//   { kind: "row", id, label, icon?, key?, value?, on?, grey?, line2?, sub?, input? }
//   { kind: "kv", label, value, head? }   { kind: "sep" }   { kind: "note", text }
//   { kind: "heading", text }             { kind: "chips", items: [{ id, label, icon?, grey? }] }
//   { kind: "ctl", label, icon?, value?, range?: id, buttons?: [{ id, icon, label }], text? }
//     a row of the app's own controls (Settings' sliders, the size stepper, the agent row)
//   { kind: "button", id, label }         a chip at the foot (a close goes on the title bar, o.close)
//   { kind: "field", id }                 a framed slot for the app's own text input
//   { kind: "region", id, cols, rows }    room for a text region that draws itself (client/ascii.js)
// `state` is { hover, focus }: the id of the row the pointer is over and the one with focus.
import { Grid, button, divider, faces, field, heading, iconBox, iconButton, icons, kv, note, row, slider, windowFrame } from "@arfct/system-ascii";
import { FACE, fillBar } from "./theme.js";

const len = (s) => [...(s ?? "")].length;

/** Columns a row needs: bar, indent, icon, label, value and key, with a column between each. */
function need(it) {
  if (it.kind === "row") {
    let n = 2 + (it.sub ? 2 : 0) + (it.icon ? 3 : 0) + len(it.label);
    if (it.value) n += 2 + len(it.value);
    if (it.input) n += 2 + Math.max(12, it.input);
    if (it.key) n += 1 + len(it.key);
    if (it.line2) n = Math.max(n, 2 + (it.sub ? 2 : 0) + (it.icon ? 3 : 0) + len(it.line2));
    return n;
  }
  if (it.kind === "kv") return 4 + len(it.label) + 2 + len(it.value);
  if (it.kind === "heading") return 4 + len(it.text);
  if (it.kind === "region") return it.cols + 6;
  if (it.kind === "field") return 24;
  if (it.kind === "note") return Math.min(36, len(it.text) + 4);
  if (it.kind === "button") return len(it.label) + 6;
  if (it.kind === "ctl") return 6 + len(it.label) + (it.range ? 14 : 0) + (it.text ? 2 + Math.min(24, len(it.text)) : 0) + (it.buttons?.length ?? 0) * 6 + (it.value ? 6 : 0);
  if (it.kind === "chips") return it.items.reduce((s, c) => s + 5 + len(c.label), 0) + 2;
  return 0;
}

/**
 * The menu's grid. `minCols` and `maxCols` bound the width (frame included); notes wrap to it.
 * `close: { id, label }` puts the window's close button on the title bar (system-ascii's panel close).
 * A head line first in the list (`{ kind: "kv", head: true }`, a sheet's name and its short status,
 * as Jobs and Recipes have) goes on the title bar too, when there is no `title`: the label as the
 * title, the value as the status right of it, and the divider under it goes.
 * Returns { g, slots } where slots maps a row's id to its input slot's cells.
 */
export function menuGrid(list, { minCols = 28, maxCols = 44, state = {}, title, close, scale = 1.25 } = {}) {
  let status;
  if (!title && list[0]?.kind === "kv" && list[0].head) {
    title = list[0].label;
    status = list[0].value || undefined;
    list = list.slice(1);
  }
  // Dividers only between items: none first or last, a run of them one.
  const items = list.filter((it, i) => it.kind !== "sep" || (i > 0 && list[i - 1].kind !== "sep" && list.slice(i + 1).some((n) => n.kind !== "sep")));
  while (items[0]?.kind === "sep") items.shift();
  const inner = Math.max(0, ...items.map(need));
  // With a close button or a status the title bar holds the title, a stroke column, the status, a
  // stroke column, the button and the corner; the title and status are padded by a space each side.
  const bar = close || status ? (title ? len(title) + 2 : 0) + (status ? len(status) + 3 : 0) + (close ? 4 : 0) + 2 : 0;
  const w = Math.max(minCols, 10, bar && bar <= maxCols ? bar : 0, Math.min(maxCols, inner + 2));
  const iw = w - 2;
  // Sliders start in one column: after the longest slider label.
  const rangeL = Math.max(0, ...items.filter((it) => it.kind === "ctl" && it.range).map((it) => len(it.label)));
  const st = (id) => (state.focus === id ? "focus" : state.hover === id ? "hover" : "rest");
  // Two passes: the first, into a grid tall enough for anything, measures the height.
  const place = (g, y0 = 1) => {
    let y = y0;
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
        y += note(g, 3, y, Math.max(4, iw - 4), it.text.toUpperCase(), { fg: it.tone ?? "dim" });
      } else if (it.kind === "ctl") {
        // icon, label, then from the right: [button] value [button], or a slider and its value, or text and a button.
        const btns = it.buttons ?? [];
        const bh = btns.length ? 3 : 1;
        const ty = y + (bh > 1 ? 1 : 0);
        let c = 2;
        if (it.icon) {
          g.icon(c, ty, 2, 1, it.icon, "accent");
          c += 3;
        }
        g.line(c, ty, it.label.toUpperCase(), { width: Math.min(len(it.label), iw - c), fg: "accent" });
        c += (it.range ? rangeL : len(it.label)) + 2;
        let r = w - 3;
        const ib = (b, at) => iconButton(g, at, y, { id: b.id, icon: b.icon, label: b.label, size: "step", face: FACE, scale, state: st(b.id) });
        const bw = iconBox(icons.sizes.step, FACE, scale, faces).cols;
        if (btns.length === 2) {
          ib(btns[1], r - bw + 1);
          r -= bw;
          const v = (it.value ?? "").toUpperCase();
          g.textRight(r - 1, ty, v.padStart(4), "selected");
          r -= Math.max(4, len(v)) + 2;
          ib(btns[0], r - bw + 1);
        } else if (btns.length === 1) {
          ib(btns[0], r - bw + 1);
          r -= bw + 1;
          if (it.text) g.line(c, ty, it.text, { width: Math.max(1, r - c), fg: "dim" });
        } else if (it.range) {
          const v = it.value ?? "";
          g.textRight(r, ty, v.padStart(3), "selected");
          r -= Math.max(3, len(v)) + 1;
          slider(g, c, ty, Math.max(4, r - c), { id: it.range, value: it.num ?? 0, min: it.min ?? 0, max: it.max ?? 100, label: it.label });
          g.band(ty, 1, 44);
        }
        y += bh;
      } else if (it.kind === "field") {
        y += field(g, 2, y, iw - 2, { id: it.id, style: "frame", state: st(it.id) }).rows;
      } else if (it.kind === "region") {
        g.slot(it.id, 3, y, it.cols, it.rows, { kind: "region" });
        y += it.rows;
      } else if (it.kind === "button") {
        const lw = len(it.label) + 2;
        button(g, w - 3 - lw + 1, y, { id: it.id, label: it.label.toUpperCase(), on: st(it.id) !== "rest" });
        g.band(y, 1, 44);
        y += 1;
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
  const rows = 4 + items.reduce((s, it) => s + (it.kind === "note" ? Math.ceil(len(it.text) / Math.max(1, iw - 4)) + 2 : it.kind === "region" ? it.rows + 1 : 4), 0);
  // With a close on the title bar, the first target starts on the fourth row or later, so the
  // close's 44 px hit, which cannot grow above a scrolling box, has room below it without
  // overlapping that target's (scale 1.25: row 3 starts at 56.25 px).
  const probe = new Grid(w, rows);
  place(probe);
  const firstY = Math.min(Infinity, ...probe.targets.map((t) => t.y));
  const y0 = close && firstY < 3 ? 1 + (3 - firstY) : 1;
  const { y } = place(new Grid(w, rows + y0), y0);
  const h = Math.max(3, y + 1);
  const g = new Grid(w, h);
  // Chip style: the bar's text gets the window's fill, and fillBar gives the rest of the bar the
  // same fill, so nothing behind the window shows through it.
  windowFrame(g, 0, 0, w, h, {
    titleStyle: "chip",
    title: title ? ` ${title.toUpperCase()} ` : undefined,
    status: status ? { text: ` ${status.toUpperCase()} `, tone: "dim" } : undefined,
    close: close ? { id: close.id, label: (close.label ?? "Close").toUpperCase(), state: st(close.id) } : undefined,
  });
  if (title || status || close) fillBar(g, 0, 0, w);
  const { slots } = place(g, y0);
  return { g, slots };
}
