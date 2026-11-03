// Multiplayer collaboration on the client (plan 23, Access and crew): the access rows of a base's
// Core panel. main.js calls in from small hooks; the rules are the sim's (sim/access.ts), so a row
// only offers what the server would take.
import { accessOf, roleOf } from "./sim/index.js";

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
  };
}
