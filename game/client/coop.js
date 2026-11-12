// Multiplayer collaboration on the client (plan 23, Access and crew): the access rows of a base's
// Core panel, the crew panel (who is on, where, doing what) and pings. main.js calls in from small
// hooks; the rules are the sim's (sim/access.ts), so a row only offers what the server would take.
// The world chat shows in the crew panel; invite links open a join sheet. The pure parts (crewLines, chatRows, playerColor, markOf)
// take no DOM, so scripts/coop-path.mjs runs them.
import { accessOf, roleOf, playerColor } from "./sim/index.js";
import { narrow, BOTTOM_ROOM } from "./topleft.js";

const ROLE_NEXT = { crew: "visitor", visitor: null };
// The owner's last invite link, shown in its base's panel so it can be copied by hand where the clipboard is refused.
let lastInvite = null;

// A key that changes whenever the access rows would draw differently, for the panel's rebuild check.
export function accessKey(s, state) {
  return s ? JSON.stringify(s.access || null) + (state ? state.ships.map((q) => q.id + q.name).join() : "") + (lastInvite && lastInvite.structure === s.id ? lastInvite.link : "") : "";
}

// The access rows under the Core panel's name and owner: the open switch, the members with their
// roles, and the players in view who are not members yet. Only the owner's rows are buttons.
export function accessRows(panel, s, me, state, send) {
  if (!s || !me) return;
  const a = accessOf(s), owner = !!a.owner && a.owner.id === me.id, role = roleOf(s, me);
  const el = (tag, cls, html) => { const d = document.createElement(tag); d.className = cls; if (html) d.innerHTML = html; return d; };
  const kv = (label, value) => { const d = el("div", "kv", `<span class="t"></span><span class="v"></span>`); d.querySelector(".t").textContent = label; d.querySelector(".v").textContent = value; panel.append(d); };
  const row = (icon, label, value, fn, checked) => {
    const b = el("button", "row keep", `<span class="ms">${icon}</span><span class="t"></span><span class="v"></span>`);
    b.type = "button"; b.setAttribute("role", checked === undefined ? "menuitem" : "menuitemcheckbox");
    if (checked !== undefined) b.setAttribute("aria-checked", String(checked));
    b.querySelector(".t").textContent = label; b.querySelector(".v").textContent = value;
    b.addEventListener("click", fn); panel.append(b); return b;
  };
  panel.append(el("div", "sep"));
  kv("You", (role || "no access").toUpperCase());
  if (owner) row(a.open ? "lock_open" : "lock", "Open to all", a.open ? "ON" : "OFF", () => send({ type: "open", structure: s.id, on: !a.open }), a.open);
  else kv("Access", a.open ? "OPEN TO ALL" : "MEMBERS ONLY");
  const members = Object.entries(a.members);
  for (const [id, m] of members) {
    const name = (state.ships.find((q) => q.id === id) || m).name;
    if (owner) row(m.role === "crew" ? "groups" : "person", name, m.role.toUpperCase(), () => send({ type: "access", structure: s.id, member: id, role: ROLE_NEXT[m.role] }));
    else kv(name, m.role.toUpperCase());
  }
  if (!owner) return;
  // The invite link (plan 23): copied for the owner to send; a new link ends the old one.
  row("link", "Invite link", "COPY", () => send({ type: "invite", structure: s.id }));
  row("link", "New invite link", "RENEW", () => send({ type: "invite", structure: s.id, renew: true }));
  if (lastInvite && lastInvite.structure === s.id) {
    const f = document.createElement("input"); f.type = "text"; f.readOnly = true; f.value = lastInvite.link; f.className = "invitelink"; f.setAttribute("aria-label", "Invite link");
    f.style.cssText = "margin:4px 12px 8px; width:calc(100% - 24px); box-sizing:border-box; font:11px 'IBM Plex Mono', monospace; color:var(--lav); background:var(--bg); border:1px solid var(--lav); border-radius:2px; padding:6px 8px; user-select:text; -webkit-user-select:text;";
    f.addEventListener("focus", () => f.select()); f.addEventListener("click", (e) => e.stopPropagation());
    panel.append(f);
  }
  // Players in view (online, or crewmates) who are not members yet: a tap makes them crew.
  for (const q of state.ships) if (q.id !== me.id && !a.members[q.id]) row("person_add", q.name, "ADD", () => send({ type: "access", structure: s.id, member: q.id, role: "crew" }));
}

// window.__dbg("coop"): what a driver script needs to play two players (scripts/coop-tabs.mjs).
export function debug(state, me, arg) {
  if (!state) return null;
  return {
    me: me && { id: me.id, name: me.name, holding: me.holding, pad: me.pad, landed: me.landed, items: me.items },
    planets: state.sector.planets.map((p) => ({ id: p.id, name: p.name })),
    ships: state.ships.map((q) => ({ id: q.id, name: q.name, online: q.online })),
    structures: state.structures.map((s) => ({ id: s.id, name: s.name, planet: s.planet, access: s.access || null })),
    log: state.log.slice(-8),
    crew: crewLines(state, me && me.id, me && me.sectorIndex).map((l) => l.map(([t]) => t).join("")),
  };
}

// ---- the crew panel ----

export { playerColor };

// A ship counts as building for this long after its last place or weld (sim time, s).
export const BUILDING_FOR = 20;
function bodyName(state, id) {
  for (const sec of Object.values(state.sectors)) { const b = [...sec.planets, ...(sec.moons || [])].find((p) => p.id === id); if (b) return b.name; }
  return id;
}
// Where a ship is, as short as it reads: the base it is docked at, the body it is on or
// holding at, the lane, or the sector; another sector's name leads.
export function placeOf(state, ship, viewSector) { return placeName(state, ship, viewSector).toUpperCase(); }
function placeName(state, ship, viewSector) {
  const sector = state.sectors[ship.sectorIndex], prefix = sector && ship.sectorIndex !== viewSector ? `${sector.name} ` : "";
  if (ship.warp) return "IN THE LANE";
  if (ship.pad) { const st = state.structures.find((q) => q.id === ship.pad.structure); return prefix + (st ? st.name : "A BASE"); }
  if (ship.surface) return prefix + bodyName(state, ship.surface);
  if (ship.holding) return prefix + bodyName(state, ship.holding);
  return prefix + (sector ? sector.name : "SPACE");
}
// What a ship is doing, from its state: the first that holds of warping, building, mining, an order, flying, docked, holding.
export function doingOf(state, ship) {
  if (!ship.online) return "AWAY";
  if (ship.warp) return "WARPING";
  if (typeof ship.builtAt === "number" && state.t - ship.builtAt < BUILDING_FOR) return "BUILDING";
  if (ship.figure || (ship.order && ship.order.kind === "scoop" && ship.surface)) return "COLLECTING";
  if (ship.order && ship.order.kind === "scoop") return "SCOOPING";
  if (ship.order) return { go: "FLYING", haul: "HAULING", return: "RETURNING", warp: "WARPING", move: "DRIVING" }[ship.order.kind] || "FLYING";
  if (ship.pilot) return ship.surface && ship.mode === "drive" ? "DRIVING" : "FLYING";
  if (ship.pad) return "DOCKED";
  if (ship.holding) return "HOLDING";
  if (ship.surface) return "LANDED";
  return "DRIFTING";
}
// The panel's lines: a heading with the count online, then one line a ship you can see, yours first.
export function crewLines(state, meId, viewSector) {
  const ships = [...state.ships].sort((a, b) => (b.id === meId) - (a.id === meId) || (b.online - a.online) || a.name.localeCompare(b.name));
  const online = ships.filter((q) => q.online).length;
  return [[[`CREW: ${online} ONLINE`, "accent"]], ...ships.map((q) => [[`${q.name.padEnd(8)} `, q.online ? "accent" : "dim"], [`${placeOf(state, q, viewSector)} `, "dim"], [doingOf(state, q), q.online ? "flag" : "dim"]])];
}

// Chat lines as panel rows: the sender's name in their colour, the text wrapped to the columns
// with the continuation rows indented. The newest CHAT_SHOWN lines show.
export const CHAT_SHOWN = 6;
export function chatRows(lines, cols) {
  const rows = [];
  for (const l of lines.slice(-CHAT_SHOWN)) {
    const head = `${l.name}: `, room = Math.max(8, cols - head.length);
    const words = String(l.text).toUpperCase().split(" "), chunks = [];
    let cur = "";
    for (const w of words) {
      for (let piece = w; piece.length;) {
        const space = cur ? 1 : 0, fit = room - cur.length - space;
        if (piece.length <= fit) { cur += (space ? " " : "") + piece; piece = ""; }
        else if (!cur) { cur = piece.slice(0, room); piece = piece.slice(room); chunks.push(cur); cur = ""; }
        else { chunks.push(cur); cur = ""; }
      }
    }
    if (cur) chunks.push(cur);
    chunks.forEach((c, i) => rows.push(i ? [[" ".repeat(head.length) + c, "accent"]] : [[head, l.color], [c, "accent"]]));
  }
  return rows;
}

// The phone's one line: the count online, then the newest chat line, if any.
export function crewLine(state, chat) {
  const online = state.ships.filter((q) => q.online).length, l = chat[chat.length - 1];
  return [[[`CREW ${online} ON`, "accent"], ...(l ? [[`  ${l.name}: `, l.color], [String(l.text).toUpperCase(), "dim"]] : [[" TAP", "dim"]])]];
}
// The crew rows, then the chat rows, cut to `max` rows: the oldest chat goes first, then the chat
// heading, then the crew's last rows, so the panel never runs into the bar and the away log.
export function capRows(crewRows, chatRows, max) {
  if (crewRows.length + chatRows.length <= max) return [...crewRows, ...chatRows];
  const room = max - crewRows.length;
  if (room >= 2) return [...crewRows, chatRows[0], ...chatRows.slice(1).slice(-(room - 1))];
  return crewRows.slice(0, Math.max(1, max));
}

// The panel itself: a text region under the top-left console, shown by default once someone else is
// in view, toggled by P and the overflow's Crew row; the choice is kept per browser. Below the crew,
// the world chat's newest lines; / opens the line to type in (Enter sends, Escape closes).
const CREW_KEY = "exo.crew";
// The crew's text lines up with the checklist's, after its two-column gutter (client/goals.js).
const GUTTER = 2;
export function createCrew(host, below, textRegion, colsFor, { input, send, toast, rowsFor } = {}) {
  const width = () => Math.min(420, narrow() ? innerWidth - 24 : innerWidth * 0.5);
  // A phone shows the panel as one line (the count online and the newest chat) until a tap expands it.
  let expanded = false;
  host.addEventListener("click", () => { if (narrow() && api.open) { expanded = !expanded; key = ""; api.redraw(); } });
  const region = textRegion(host, { align: "left", cols: () => colsFor(width()) });
  let shown = localStorage.getItem(CREW_KEY), key = "", last = null;
  const chat = [];
  const api = {
    get open() { return shown === "1" || (shown === null && (api.others > 0 || chat.length > 0)); },
    others: 0,
    chat,
    toggle() { shown = api.open ? "0" : "1"; localStorage.setItem(CREW_KEY, shown); key = ""; api.redraw(); },
    update(state, meId, viewSector) { last = { state, meId, viewSector }; api.redraw(); },
    redraw() {
      if (!last || !last.state) return;
      const { state, meId, viewSector } = last;
      api.others = state.ships.filter((q) => q.id !== meId).length;
      const top = Math.round(typeof below === "function" ? below() : below.getBoundingClientRect().bottom);
      host.style.top = `${top}px`;
      host.classList.toggle("tap", narrow() && api.open);
      const lines = !api.open ? [] : narrow() && !expanded ? crewLine(state, chat) : capRows(crewLines(state, meId, viewSector), chat.length ? [[["CHAT:", "accent"]], ...chatRows(chat, colsFor(width()) - 1 - GUTTER)] : [[["CHAT: / TO TALK", "dim"]]], rowsFor ? rowsFor(innerHeight - top - BOTTOM_ROOM) : Infinity).map((row) => [[" ".repeat(GUTTER), "dim"], ...row]);
      const k = JSON.stringify(lines);
      if (k !== key) { key = k; region.set(lines, { flicker: false }); }
    },
    // The server's kept lines on connect, then each new one; a new line toasts while the panel is closed.
    setChat(lines) { chat.splice(0, chat.length, ...(lines || [])); api.redraw(); },
    addChat(line) { chat.push(line); if (chat.length > 50) chat.shift(); if (!api.open && toast) toast(`${line.name}: ${line.text}`); api.redraw(); },
    get typing() { return !!input && !input.hidden; },
    openChat() { if (!input) return; input.hidden = false; input.value = ""; input.focus(); },
    closeChat() { if (!input) return; input.hidden = true; input.blur(); },
  };
  if (input) input.addEventListener("blur", () => { if (!input.value.trim()) api.closeChat(); });
  if (input) input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Enter" || e.code === "NumpadEnter") { const t = input.value.trim(); if (t) send({ type: "say", text: t }); api.closeChat(); e.preventDefault(); }
    else if (e.code === "Escape") { api.closeChat(); e.preventDefault(); }
  });
  return api;
}

// ---- pings ----

// A ping marks a thing for PING_SECONDS in the sender's colour, for everyone online (plan 23, Proposed 9).
export const PING_SECONDS = 30;
const MARK_KINDS = ["planet", "structure", "ore", "ship", "field"];
// The mark message for a selection, or for your own ship when nothing is selected.
export function markOf(selection, meId) {
  if (selection && MARK_KINDS.includes(selection.kind)) return { type: "mark", kind: selection.kind === "field" ? "planet" : selection.kind, id: String(selection.id) };
  return meId ? { type: "mark", kind: "ship", id: meId } : null;
}
// The pings on screen: each a ring and a label at its thing's anchor, pulsing, gone after PING_SECONDS.
export function createPings(view) {
  const live = [];
  return {
    add(msg) {
      for (const p of live.filter((q) => q.from === msg.from)) p.until = 0;
      const ring = view.stroke({ shape: "circle", color: msg.color, opacity: 0.95, segments: 48 }), label = view.label(msg.color, 9);
      view.overlay(ring, true);
      live.push({ ...msg, ring, label, born: performance.now(), until: performance.now() + PING_SECONDS * 1000 });
    },
    draw(anchors, minPx, now) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        if (now > p.until) { p.ring.remove(); p.label.remove(); live.splice(i, 1); continue; }
        const a = anchors.get(`${p.kind}:${p.id}`);
        p.ring.show(!!a); if (!a) { p.label.show(false); continue; }
        const pulse = 1.25 + 0.25 * Math.sin((now - p.born) / 180), r = Math.max(a.r, minPx(12, a.x, a.y)) * pulse;
        p.ring.place(a.x, a.y, a.z, r); p.label.place(a.x, a.y, a.z + r, `PING ${p.name}`);
      }
    },
    list() { return live.map((p) => ({ kind: p.kind, id: p.id, name: p.name, color: p.color })); },
  };
}

// ---- invites ----

// The link an invite code makes: the world's page with ?join=<code>.
export function inviteUrl(origin, worldId, code) { return `${origin}/w/${worldId}?join=${encodeURIComponent(code)}`; }
// A link opened with ?join=<code>: after hello the client asks what it joins, then offers to join
// as crew in a small sheet; the code leaves the address bar once answered. For the owner, an
// invite reply copies the link (and shows it in a toast where the clipboard is refused).
export function createInvites({ send, toast, worldId }) {
  const q = new URLSearchParams(location.search), pending = (q.get("join") || "").toLowerCase() || null;
  let asked = false, sheet = null, lastLink = null;
  const clearUrl = () => { const u = new URL(location.href); u.searchParams.delete("join"); history.replaceState(null, "", u.pathname + u.search + u.hash); };
  function offer(msg) {
    sheet?.remove();
    sheet = document.createElement("div");
    sheet.className = "pop invite"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", "Invite");
    sheet.style.cssText = "left:50%; top:40%; transform:translate(-50%,-50%); flex-direction:column; gap:10px; padding:14px 16px; z-index:9; max-width:calc(100vw - 40px);";
    const t = document.createElement("div"); t.style.cssText = "font-size:12px; letter-spacing:.08em; text-transform:uppercase;";
    t.textContent = msg.member ? `YOU ARE CREW AT ${msg.name}` : `${msg.owner || "A PLAYER"} INVITES YOU TO ${msg.name} AS CREW`;
    const row = document.createElement("div"); row.className = "foot"; row.style.cssText = "display:flex; gap:8px; justify-content:flex-end;";
    const btn = (label, fn, prim) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if (prim) b.className = "on"; b.addEventListener("click", fn); row.append(b); return b; };
    const close = () => { sheet?.remove(); sheet = null; clearUrl(); };
    if (msg.member) btn("OK", close, true);
    else { btn("Not now", close); btn("Join as crew", () => { send({ type: "join", code: msg.code }); close(); }, true); }
    sheet.append(t, row); document.body.append(sheet);
  }
  return {
    get link() { return lastLink; },
    get open() { return !!sheet; },
    // Called on the server's "you": signed in and playing, so the invite can be read.
    afterHello() { if (pending && !asked) { asked = true; send({ type: "invitecheck", code: pending }); } },
    onMessage(msg) {
      if (msg.type === "invited") { offer(msg); return true; }
      if (msg.type === "joined") { toast(`JOINED ${msg.name} AS CREW`); return true; }
      if (msg.type === "invite") {
        lastLink = inviteUrl(location.origin, worldId, msg.code); lastInvite = { structure: msg.structure, link: lastLink };
        const done = () => toast("INVITE LINK COPIED"), fail = () => toast("COPY THE LINK FROM THE PANEL");
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastLink).then(done, fail); else fail();
        return true;
      }
      if (msg.type === "error" && msg.text === "THAT INVITE HAS EXPIRED") clearUrl();
      return false;
    },
  };
}
