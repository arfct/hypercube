// The Go menu (plans 44 and 63): its destination rows as a pure function of the state, and the menu
// drawn from them. goRows and detectedFields read the sim only, so scripts/gomenu-path.mjs runs them
// in Node; renderGoMenu takes what it reads and calls from main.js and touches the DOM only when called.
import { upper, setLabel } from "./names.js";
import { canGo, haulBase, homeFace, layoutOf, surfaceKey, fieldKnown, planetById, neighboursOf, isNpcBase, mayTake, sectorIndexOfStructure, CELL_UNITS } from "./sim/index.js";

// The fields the crew has seen on the face your ship is on, not worked out, nearest first, at most `limit`.
export function detectedFields(state, me, limit = 5) {
  const p = me?.surface ? planetById(state, me.surface) : null;
  if (!p) return [];
  const face = me.face ?? homeFace(p), layout = layoutOf(state, p, face), left = state.surfaces[surfaceKey(p.id, face)]?.fields;
  const sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS;
  return layout.fields.map((f, i) => ({ f, i })).filter(({ i }) => !(left && left[i] <= 0) && fieldKnown(state, me, p, face, i))
    .sort((a, b) => Math.hypot(a.f.x - sx, a.f.y - sy) - Math.hypot(b.f.x - sx, b.f.y - sy)).slice(0, limit)
    .map(({ i }) => ({ kind: "field", id: p.id, field: i, face }));
}
// A body of the sector the client holds (the ship's): a recent from another sector is not listed.
const bodyOf = (state, id) => state.sector.planets.find((p) => p.id === id) ?? state.sector.moons?.find((p) => p.id === id) ?? null;
// The crew's bases in the ship's sector, newest first (plan 71, Proposed 2): every base the ship is
// crew at (the ones Haul may unload at, with or without a Computer), never an NPC base.
export function crewBases(state, me) {
  if (!state || !me) return [];
  return state.structures.filter((s) => !isNpcBase(s) && sectorIndexOfStructure(state, s) === me.sectorIndex && mayTake(s, me)).sort((a, b) => b.foundedAt - a.foundedAt);
}
// The destination rows, in order: Home (Return, to the home planet's landing site), the crew's bases,
// the recents, then the fields detected on the ship's face. Home, a recent and a field are listed only
// when the ship can reach them now (canGo), each once. A base is pinned: always listed, whatever the
// cargo and wherever the ship is, with canGo's reason when the ship cannot go (the row is greyed); it
// is not among the recents, so it never takes one's place.
export function goRows(state, me, { recents = [], limit = 5 } = {}) {
  if (!state) return [];
  const reach = (r) => !!me && !canGo(state, me, r.home ? { kind: "home" } : { kind: r.kind, id: r.id, field: r.field ?? undefined });
  const seen = new Set(), rows = [];
  const bases = crewBases(state, me).map((s) => ({ kind: "structure", id: s.id, base: true, name: s.name, reason: canGo(state, me, { kind: "structure", id: s.id }) }));
  for (const r of [{ kind: "home", home: true }, ...recents, ...detectedFields(state, me, limit)]) {
    const key = r.home ? "home" : `${r.kind}|${r.id}|${r.field ?? ""}`;
    if (seen.has(key) || !(r.home || bodyOf(state, r.id)) || !reach(r)) continue;
    seen.add(key); rows.push(r);
  }
  rows.splice(rows[0]?.home ? 1 : 0, 0, ...bases);
  return rows;
}

// The menu: Autopilot, the bar's Go and Haul, the destination rows (Home, the crew's bases, the rest), Warp, Pilot.
// d: { state, me, recents, limit, selection, pilotOn, galaxy, from, acts, navActions, name(hit), send(msg),
//      toast(text), close(), run(actionId), navigate(hit, queue), warp(to), dropStick(), fast() }
export function renderGoMenu(host, d) {
  const { state, me } = d, rows = goRows(state, me, d);
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const row = (cls, icon, role = "menuitem") => { const b = el("button", cls); b.type = "button"; b.setAttribute("role", role); b.innerHTML = `<span class="ms">${icon}</span><span class="t"></span>`; return b; };
  host.innerHTML = "";
  // Autopilot: On / Off (2026-11-15): on while an order runs or waits in the queue; tapping it while on ends them.
  { const on = !!me && (!!me.order || !!me.queue?.length);
    const b = row("row keep autopilot", "navigation", "menuitemcheckbox"); b.setAttribute("aria-checked", String(on));
    b.append(el("span", "v"));
    b.querySelector(".t").textContent = "Autopilot"; b.querySelector(".v").textContent = on ? "ON" : "OFF";
    b.title = on ? "Autopilot: On. Tap to stop" : "Autopilot: Off. Pick a destination below";
    b.addEventListener("click", () => { if (!on) return; d.send({ type: "pilot", on: false, stop: true }); d.toast("AUTOPILOT OFF"); d.close(); });
    host.append(b, el("div", "sep")); }
  // Go to the selection and Haul to base (plan 44's bar actions), first: each when it has a target, greyed with its reason when refused.
  { for (const a of d.acts.filter((x) => d.navActions.includes(x.id) && !x.reason && (x.id === "go" ? !!d.selection : !!haulBase(state, me)))) {
      const b = row("row" + (a.reason ? " grey" : ""), a.icon); b.dataset.act = a.id;
      b.setAttribute("aria-disabled", String(!!a.reason)); b.title = a.reason ? `${a.label}: ${a.reason}` : a.label;
      b.querySelector(".t").textContent = a.reason ? `${a.label}: ${a.reason}` : a.label;
      b.addEventListener("click", () => { d.close(); d.run(a.id); });
      host.append(b);
    }
    if (host.children.length) host.append(el("div", "sep")); }
  for (const r of rows) {
    if (r.base) {
      // A crew base: greyed with its reason on a second line when the ship cannot go (a tap says it), else an order to go there.
      const b = row("row" + (r.reason ? " grey" : ""), "home_work"); b.dataset.base = r.id;
      b.setAttribute("aria-disabled", String(!!r.reason)); b.title = r.reason ? `${r.name}: ${r.reason}` : `Go to ${r.name}`;
      b.querySelector(".t").textContent = r.name;
      if (r.reason) { const why = el("span", "why"); why.textContent = r.reason; b.querySelector(".t").append(why); }
      b.addEventListener("click", (e) => {
        if (r.reason) { d.toast(r.reason); return; }
        const queue = e.shiftKey || d.fast();
        d.send({ type: "order", kind: "go", target: r.id, ...(queue ? { queue: true } : {}) });
        if (d.pilotOn) d.dropStick();
        d.toast(`${queue ? "QUEUED" : "NAVIGATING TO"}${queue ? ":" : ""} ${upper(r.name)}`);
      });
      host.append(b); continue;
    }
    const b = row("row", r.home ? "home" : r.kind === "field" || r.kind === "ore" ? "front_loader" : "navigation");
    setLabel(b.querySelector(".t"), r.home ? "Home" : d.name(r));
    b.addEventListener("click", (e) => d.navigate({ kind: r.kind, id: r.id, field: r.field }, e.shiftKey || d.fast()));
    host.append(b);
  }
  // The Warp section (plan 41): the lane neighbours of your ship's sector, each a warp order.
  // Only show neighbours whose sector has been visited (state.galaxy.visited).
  const g = d.galaxy;
  const visitedNeighbours = me ? neighboursOf(g, d.from).filter((i) => state.galaxy.visited.includes(i) && !canGo(state, me, { kind: "sector", id: i })) : [];
  if (visitedNeighbours.length) {
    const head = el("div", "empty"); head.textContent = "Warp"; host.append(head);
    for (const to of visitedNeighbours) {
      const b = row("row", "rocket"); b.dataset.warp = String(to);
      b.querySelector(".t").textContent = `Warp to ${g.sectors[to].name}`;
      b.addEventListener("click", () => { if (d.warp(to) && d.pilotOn) d.dropStick(); });
      host.append(b);
    }
  }
  // Last, Pilot: take the stick yourself, or hand it back to the autopilot.
  const a = d.acts.find((x) => x.id === "pilot") ?? null;
  host.append(el("div", "sep"));
  const p = row("row" + (d.pilotOn ? " on" : "") + (a && a.reason ? " grey" : ""), "rocket_launch");
  p.querySelector(".t").textContent = d.pilotOn ? "Pilot: on (hand back to the autopilot)" : a && a.reason ? `Pilot: ${a.reason}` : "Pilot: take the stick";
  p.addEventListener("click", () => d.run("pilot"));
  host.append(p);
}
