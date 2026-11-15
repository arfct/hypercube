// The HUD's small windows (2026-11-15): Crew, and Chat with the away log as its second view. Each is a framed
// window over the bottom left, like the inventory: its name and close on the title bar (client/ui/frame.js),
// optional tabs in its head, a scrolling body of jgs text (client/ascii.js) and, for Chat, the line to type in
// at its foot. A window is closed until opened; the page keeps one of these, the inventory and the build window
// open at a time (closeOthers in main.js).
import { textRegion, colsFor } from "./ascii.js";

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

/**
 * id: the element's id. title: the window's name. tabs: [[id, label], ...] or none. foot: an element laid under
 * the body (Chat's input). lines(tab, cols): the body's rows for the tab shown. onToggle(open).
 * Returns { open, tab, toggle(on), setTab(id), redraw(), body }.
 */
export function createWindow({ id, title, tabs = null, foot = null, lines, onToggle }) {
  const host = el("div", "gwin"); host.id = id; host.setAttribute("role", "dialog"); host.setAttribute("aria-label", title); host.hidden = true;
  const head = el("div", "gw-head"), name = el("span", "gw-title", title);
  const close = el("button", "ib ia gw-x"); close.type = "button"; close.setAttribute("aria-label", `Close ${title}`); close.title = `Close ${title}`;
  close.append(el("span", "ms", "close")); close.addEventListener("click", () => api.toggle(false));
  head.append(name);
  let tab = tabs ? tabs[0][0] : null;
  const tabEls = (tabs ?? []).map(([t, label]) => {
    const b = el("button", "chip gw-tab", label); b.type = "button"; b.dataset.tab = t; b.setAttribute("role", "tab");
    b.addEventListener("click", () => api.setTab(t)); head.append(b); return b;
  });
  head.append(close);
  const body = el("div", "gw-body"), text = el("div", "gw-text");
  body.append(text);
  host.append(head, body, ...(foot ? [foot] : []));
  document.body.append(host);
  const region = textRegion(text, { align: "left", wrap: false, cols: () => colsFor(Math.max(120, body.clientWidth - 24)) });
  let key = "", open = false;
  const api = {
    get open() { return open; },
    get tab() { return tab; },
    host, body,
    toggle(on = !open) {
      open = !!on; host.hidden = !open; onToggle?.(open);
      if (open) { key = ""; api.redraw(); requestAnimationFrame(() => { key = ""; api.redraw(); body.scrollTop = body.scrollHeight; }); }
    },
    setTab(t) {
      if (!tabs || !tabs.some(([x]) => x === t)) return;
      tab = t; key = ""; api.redraw(); body.scrollTop = body.scrollHeight;
    },
    redraw() {
      for (const b of tabEls) { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }
      if (!open) return;
      const rows = lines(tab, colsFor(Math.max(120, body.clientWidth - 24)));
      const k = JSON.stringify(rows);
      if (k === key) return;
      const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 4;
      key = k; region.set(rows.length ? rows : [[["NOTHING YET", "dim"]]], { flicker: false });
      if (atEnd) body.scrollTop = body.scrollHeight;
    },
  };
  addEventListener("resize", () => { key = ""; api.redraw(); });
  return api;
}
