// Multiplayer collaboration on the client (plan 23, Access and crew): the access rows of a base's
// Core panel, the crew panel (who is on, where, doing what) and pings. main.js calls in from small
// hooks; the rules are the sim's (sim/access.ts), so a row only offers what the server would take.
// The pure parts (crewLines, playerColor, markOf) take no DOM, so scripts/coop-path.mjs runs them.
import { accessOf, roleOf, playerColor } from "./sim/index.js";

const ROLE_NEXT = { crew: "visitor", visitor: null };

// A key that changes whenever the access rows would draw differently, for the panel's rebuild check.
export function accessKey(s, state) {
  return s ? JSON.stringify(s.access || null) + (state ? state.ships.map((q) => q.id + q.name).join() : "") : "";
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
  if (s.id === "hub") { kv("Access", "OPEN TO ALL"); return; }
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
// Where a ship is, as short as it reads: the base or hub it is docked at, the body it is on or
// holding at, the lane, or the sector; another sector's name leads.
export function placeOf(state, ship, viewSector) { return placeName(state, ship, viewSector).toUpperCase(); }
function placeName(state, ship, viewSector) {
  const sector = state.sectors[ship.sectorIndex], prefix = sector && ship.sectorIndex !== viewSector ? `${sector.name} ` : "";
  if (ship.warp) return "IN THE LANE";
  if (ship.pad) { const st = state.structures.find((q) => q.id === ship.pad.structure); return prefix + (st ? st.name : "A BASE"); }
  if (ship.landed === "hub") return prefix + "HUB";
  if (ship.surface) return prefix + bodyName(state, ship.surface);
  if (ship.holding) return prefix + bodyName(state, ship.holding);
  return prefix + (sector ? sector.name : "SPACE");
}
// What a ship is doing, from its state: the first that holds of warping, building, mining, an order, flying, docked, holding.
export function doingOf(state, ship) {
  if (!ship.online) return "AWAY";
  if (ship.warp) return "WARPING";
  if (typeof ship.builtAt === "number" && state.t - ship.builtAt < BUILDING_FOR) return "BUILDING";
  if (ship.figure || ship.drilling || (ship.pilot && ship.pilot.scoop) || (ship.order && ship.order.kind === "scoop")) return "MINING";
  if (ship.order) return { go: "FLYING", haul: "HAULING", return: "RETURNING", warp: "WARPING" }[ship.order.kind] || "FLYING";
  if (ship.pilot) return ship.surface && ship.mode === "drive" ? "DRIVING" : "FLYING";
  if (ship.pad || ship.landed === "hub") return "DOCKED";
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

// The panel itself: a text region under the top-left console, shown by default once someone else is
// in view, toggled by P and the overflow's Crew row; the choice is kept per browser.
const CREW_KEY = "exo.crew";
export function createCrew(host, below, textRegion, colsFor) {
  const region = textRegion(host, { align: "left", cols: () => colsFor(Math.min(420, innerWidth * 0.5)) });
  let shown = localStorage.getItem(CREW_KEY), key = "";
  const api = {
    get open() { return shown === "1" || (shown === null && api.others > 0); },
    others: 0,
    toggle() { shown = api.open ? "0" : "1"; localStorage.setItem(CREW_KEY, shown); key = ""; },
    update(state, meId, viewSector) {
      if (!state) return;
      api.others = state.ships.filter((q) => q.id !== meId).length;
      host.style.top = `${Math.round(below.getBoundingClientRect().bottom)}px`;
      const lines = api.open ? crewLines(state, meId, viewSector) : [], k = JSON.stringify(lines);
      if (k !== key) { key = k; region.set(lines, { flicker: false }); }
    },
  };
  return api;
}

// ---- pings ----

// A ping marks a thing for PING_SECONDS in the sender's colour, for everyone online (plan 23, Proposed 9).
export const PING_SECONDS = 30;
const MARK_KINDS = ["planet", "hub", "structure", "ore", "ship", "field"];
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
      const ring = view.circle(msg.color, 0.95, 48), label = view.label(msg.color, 9);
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
