// The Go menu (plans 44 and 63, amended by plan 72): its destination rows as a pure function of the state, and the
// menu drawn from them. goRows, whereLine and the lists read the sim only, so scripts/gomenu-path.mjs runs them in
// Node; renderGoMenu takes what it reads and calls from main.js and touches the DOM only when called.
import { upper, setLabel } from "./names.js";
import { canGo, haulBase, homeFace, faceNumeral, layoutOf, surfaceKey, fieldKnown, planetById, neighboursOf, nearbyStructures, sectorIndexOfStructure, galaxyOf, CELL_UNITS } from "./sim/index.js";
import { knownFields } from "./beds.js";
import { onField } from "./tap.js";

const up = (s) => String(s).toUpperCase();
// A body of the sector the client holds (the ship's): a recent from another sector is not listed.
const bodyOf = (state, id) => state.sector.planets.find((p) => p.id === id) ?? state.sector.moons?.find((p) => p.id === id) ?? null;
// What the page knows of the ground when it hands in nothing: the sim's own answer for the ship's face.
const simKnows = (state, me) => ({ field: (face, i) => { const p = planetById(state, me.surface); return !!p && face === (me.face ?? homeFace(p)) && fieldKnown(state, me, p, face, i); }, cell: () => false });

// Where the ship is, the menu's first line (plan 72, Proposed 12): AT SO-5, FACE IV on a surface (the face by its
// numeral, as the face view draws it), the base on a pad in space, the body held at, else the sector.
export function whereLine(state, me) {
  if (!state || !me) return "";
  if (me.warp) return "IN THE LANE";
  const p = me.surface ? planetById(state, me.surface) : null;
  if (p) return `AT ${up(p.name)}, FACE ${faceNumeral(me.face ?? homeFace(p))}`;
  const pad = me.pad ? state.structures.find((s) => s.id === me.pad.structure) : null;
  if (pad) return `AT ${up(pad.name)}`;
  const held = me.holding ? planetById(state, me.holding) : null;
  if (held) return `AT ${up(held.name)}, IN ORBIT`;
  return `IN ${up(galaxyOf(state.seed, state.galaxy.count).sectors[me.sectorIndex]?.name ?? "SPACE")}`;
}
// The field the ship stands in ({ kind, id, field, face }), and the base it is at (its pad's, else on a surface the
// nearest whose area it is in), or null: what the lists below keep.
export function fieldAt(state, me) {
  const p = state && me && me.surface && !me.warp ? planetById(state, me.surface) : null;
  if (!p) return null;
  const face = me.face ?? homeFace(p), i = layoutOf(state, p, face).fields.findIndex((fd) => onField(fd, me.x / CELL_UNITS, me.y / CELL_UNITS));
  return i < 0 ? null : { kind: "field", id: p.id, field: i, face };
}
export function baseAt(state, me) {
  if (!state || !me || me.warp) return null;
  if (me.pad) return me.pad.structure;
  return me.surface ? nearbyStructures(state, me)[0]?.id ?? null : null;
}
/**
 * The last fields the ship entered and the last bases it visited, newest first, `limit` of each (plan 72, Decision
 * 6a): kept by the client, per world, beside the recents. storage: localStorage's getItem and setItem.
 * note(state, me) reads where the ship is and returns true when a list changed. fields: [{ kind, id, field, face }];
 * bases: [structure id].
 */
export function createGoLists(storage, key, limit = 5) {
  let fields = [], bases = [];
  try { const m = JSON.parse(storage.getItem(key)); if (Array.isArray(m?.fields)) fields = m.fields; if (Array.isArray(m?.bases)) bases = m.bases; } catch { /* none kept */ }
  const same = (a, b) => a.id === b.id && a.field === b.field && a.face === b.face;
  return {
    get fields() { return fields; }, get bases() { return bases; },
    note(state, me) {
      const f = fieldAt(state, me), b = baseAt(state, me);
      let changed = false;
      if (f && !(fields[0] && same(fields[0], f))) { fields = [f, ...fields.filter((x) => !same(x, f))].slice(0, limit); changed = true; }
      if (b && bases[0] !== b) { bases = [b, ...bases.filter((x) => x !== b)].slice(0, limit); changed = true; }
      if (changed) { try { storage.setItem(key, JSON.stringify({ fields, bases })); } catch { /* kept for the page's life */ } }
      return changed;
    },
  };
}

// The fields the crew knows on the body the ship is on, not worked out: the nearest `limit` of the ship's face, then
// the nearest of each ore on the other faces, nearest first, `limit` at most (plan 72: a field over the range is
// listed, and flown to). knows: what the crew has seen, as beds.js knownFields takes it.
export function detectedFields(state, me, limit = 5, knows = null) {
  if (!state || !me?.surface) return [];
  const all = knownFields(state, me, knows ?? simKnows(state, me)), row = (f) => ({ kind: "field", id: f.p.id, field: f.field, face: f.face });
  const ores = new Set(), away = all.filter((f) => !f.here && !ores.has(f.ore) && ores.add(f.ore));
  return [...all.filter((f) => f.here).slice(0, limit), ...away.slice(0, limit)].map(row);
}
/**
 * The destination rows, in order: Home (Return, to the home planet's landing site), the bases the ship last visited,
 * the fields it last entered, the recents, then the fields detected on the body. Each is listed once.
 *   Home and a recent are listed only when the ship can reach them now (canGo).
 *   A visited base is always listed while it stands in the ship's sector, with canGo's reason when the ship cannot go
 *   (the row is greyed): { kind: "structure", id, base: true, name, reason }.
 *   A field is listed while the ship is on its body and it has ore left: { kind: "field", id, field, face, away,
 *   reason }. away: on another face than the ship's, which the row names. A field entered and a field on another face
 *   are listed with canGo's reason when the ship cannot go (a rover and the range; the row is greyed); a field
 *   detected on the ship's own face is listed only when it can.
 * opts: { recents, fields, bases (createGoLists'), limit, knows }.
 */
export function goRows(state, me, { recents = [], fields = [], bases = [], limit = 5, knows = null } = {}) {
  if (!state || !me) return [];
  const here = me.surface ? planetById(state, me.surface) : null, myFace = here ? me.face ?? homeFace(here) : null;
  const seen = new Set(), rows = [];
  const push = (key, r) => { if (seen.has(key)) return false; seen.add(key); rows.push(r); return true; };
  if (!canGo(state, me, { kind: "home" })) push("home", { kind: "home", home: true });
  for (const id of bases.slice(0, limit)) {
    const s = state.structures.find((q) => q.id === id);
    if (!s || sectorIndexOfStructure(state, s) !== me.sectorIndex) continue;
    push(`structure|${s.id}`, { kind: "structure", id: s.id, base: true, name: s.name, reason: canGo(state, me, { kind: "structure", id: s.id }) });
  }
  // A field of the body the ship is on: its face is the one named, else (a recent kept before faces were) the ship's.
  const field = (r, pinned) => {
    if (!here || r.id !== here.id || !Number.isInteger(r.field)) return;
    const face = Number.isInteger(r.face) ? r.face : myFace, L = layoutOf(state, here, face);
    if (!L.fields[r.field] || (state.surfaces[surfaceKey(here.id, face)]?.fields?.[r.field] ?? 1) <= 0) return;
    const away = face !== myFace, reason = canGo(state, me, { kind: "field", id: here.id, field: r.field, face });
    if (reason && !pinned && !away) return;
    push(`field|${here.id}|${r.field}|${face}`, { kind: "field", id: here.id, field: r.field, face, away, reason });
  };
  for (const r of fields.slice(0, limit)) field(r, true);
  for (const r of recents) {
    if (r.kind === "structure") continue;
    if (r.kind === "field") { field(r, false); continue; }
    if (!bodyOf(state, r.id) || canGo(state, me, { kind: r.kind, id: r.id, field: r.field ?? undefined })) continue;
    push(`${r.kind}|${r.id}|${r.field ?? ""}`, r);
  }
  for (const r of detectedFields(state, me, limit, knows)) field(r, false);
  return rows;
}

// The menu: where the ship is, Autopilot, the bar's Go and Haul, the destination rows (Home, the bases visited, the
// fields entered, the rest), Warp, Pilot.
// d: { state, me, recents, fields, bases, knows, limit, selection, pilotOn, galaxy, from, acts, navActions, name(hit), send(msg),
//      toast(text), close(), run(actionId), navigate(hit, queue), warp(to), dropStick(), fast() }
export function renderGoMenu(host, d) {
  const { state, me } = d, rows = goRows(state, me, d);
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const row = (cls, icon, role = "menuitem") => { const b = el("button", cls); b.type = "button"; b.setAttribute("role", role); b.innerHTML = `<span class="ms">${icon}</span><span class="t"></span>`; return b; };
  host.innerHTML = "";
  // Where the ship is (plan 72, Proposed 12): a line, not a button.
  { const at = whereLine(state, me); if (at) { const h = el("div", "empty at"); h.dataset.at = at; h.textContent = at; host.append(h); } }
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
  // A row greyed with its reason on a second line: a tap says it.
  const shut = (b, name, reason) => {
    b.setAttribute("aria-disabled", String(!!reason)); b.title = reason ? `${name}: ${reason}` : `Go to ${name}`;
    setLabel(b.querySelector(".t"), name);
    if (reason) { const why = el("span", "why"); why.textContent = reason; b.querySelector(".t").append(why); }
  };
  for (const r of rows) {
    if (r.base) {
      // A base visited: greyed with its reason when the ship cannot go, else an order to go there.
      const b = row("row" + (r.reason ? " grey" : ""), "home_work"); b.dataset.base = r.id;
      shut(b, r.name, r.reason);
      b.addEventListener("click", (e) => {
        if (r.reason) { d.toast(r.reason); return; }
        const queue = e.shiftKey || d.fast();
        d.send({ type: "order", kind: "go", target: r.id, ...(queue ? { queue: true } : {}) });
        if (d.pilotOn) d.dropStick();
        d.toast(`${queue ? "QUEUED" : "NAVIGATING TO"}${queue ? ":" : ""} ${upper(r.name)}`);
      });
      host.append(b); continue;
    }
    if (r.kind === "field") {
      // A field: one on another face names the face and is flown to; a ship that cannot go is told why.
      const b = row("row" + (r.reason ? " grey" : ""), "front_loader"); b.dataset.field = `${r.field}|${r.face}`;
      shut(b, `${d.name(r)}${r.away ? `, FACE ${faceNumeral(r.face)}` : ""}`, r.reason);
      b.addEventListener("click", (e) => { if (r.reason) { d.toast(r.reason); return; } d.navigate({ kind: "field", id: r.id, field: r.field, ...(r.away ? { face: r.face } : {}) }, e.shiftKey || d.fast()); });
      host.append(b); continue;
    }
    const b = row("row", r.home ? "home" : r.kind === "ore" ? "front_loader" : "navigation");
    setLabel(b.querySelector(".t"), r.home ? "Home" : d.name(r));
    b.addEventListener("click", (e) => d.navigate({ kind: r.kind, id: r.id, field: r.field }, e.shiftKey || d.fast()));
    host.append(b);
  }
  // The Warp section (plan 41): the lane neighbours of your ship's sector, each a warp order.
  // Only show neighbours whose sector has been visited (state.galaxy.visited).
  const g = d.galaxy;
  const visitedNeighbours = me ? neighboursOf(g, d.from).filter((i) => state.galaxy.visited.includes(i) && !canGo(state, me, { kind: "sector", id: i })) : [];
  if (visitedNeighbours.length) {
    const head = el("div", "empty"); head.textContent = "Fold"; host.append(head);
    for (const to of visitedNeighbours) {
      const b = row("row", "rocket"); b.dataset.warp = String(to);
      b.querySelector(".t").textContent = `Fold to ${g.sectors[to].name}`;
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
