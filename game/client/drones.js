// Drones at the map and in the Computer's panel (plan 17, v1 as built). The sim is sim/drones.ts;
// this module draws each drone as a small lavender diamond moving along its route, the route as a
// faint line while it flies, and adds the Drones section to the base Computer's sheet: build a
// drone, set its standing haul order (source, destination, item, threshold), run, cancel.
import { dronesOf, dronePos, droneStatus, orderLine, orderPlaces, placeName, placePoint, sourceCount, coreTier, standingAllowed, droneLimit, canFoundDrone, structureById, DRONE_CAP, DRONE_COST } from "./sim/index.js";

const FLYING = new Set(["outbound", "flying", "returning"]);

// ---- the map ----

export function createDroneMarks(view, C) {
  const marks = new Map();
  function objects(id) {
    let o = marks.get(id);
    if (!o) {
      o = { mark: view.polyline(C.LAV, 5), route: view.polyline(C.LAV, 2, false, 0.3) };
      view.overlay(o.mark, true); view.overlay(o.route, true);
      marks.set(id, o);
    }
    return o;
  }
  // ctx: { state, t, cell, minPx, sector (the shown sector's index), on (map levels below the galaxy) }
  function draw(ctx) {
    const live = new Set();
    for (const d of ctx.state.drones ?? []) {
      const at = dronePos(ctx.state, d, ctx.t);
      if (!at) continue;
      live.add(d.id);
      const o = objects(d.id), show = ctx.on && at.sector === ctx.sector;
      o.mark.show(show); o.route.show(show && FLYING.has(d.phase));
      if (!show) continue;
      const x = ctx.cell(at.pos.x), y = ctx.cell(at.pos.y), r = ctx.minPx(7, x, y);
      o.mark.set([[x + r, y, 0.1], [x, y + r, 0.1], [x - r, y, 0.1], [x, y - r, 0.1], [x + r, y, 0.1]]);
      o.mark.line.material.color.set(d.phase === "blocked" ? C.PEACH : C.LAV);
      if (FLYING.has(d.phase)) {
        const a = placePoint(ctx.state, d.at, ctx.t), b = placePoint(ctx.state, d.dest, ctx.t);
        if (a && b) o.route.set([[ctx.cell(a.x), ctx.cell(a.y), 0.05], [ctx.cell(b.x), ctx.cell(b.y), 0.05]]);
      }
    }
    for (const [id, o] of marks) if (!live.has(id)) { o.mark.remove(); o.route.remove(); marks.delete(id); }
  }
  return { draw };
}

// ---- the Computer's panel ----

// The order being edited per drone, kept across rebuilds of the sheet.
const drafts = new Map();
let statusEls = [];

function draftFor(state, d) {
  let o = drafts.get(d.id);
  const places = orderPlaces(state, d.base);
  if (!o) {
    const src = d.order ?? null, from = src ? src.from : places.from[0] ?? d.base;
    const to = src ? src.to : places.to.includes("hub") && from !== "hub" ? "hub" : places.to.find((p) => p !== from) ?? d.base;
    o = { from, to, item: src ? src.item : null, threshold: src ? src.threshold : DRONE_CAP };
    drafts.set(d.id, o);
  }
  return { o, places };
}
// What a source holds, for the item choice: every kind with a count, plus "any".
function itemsAt(state, from) {
  if (from.startsWith("ore:")) return [...new Set(state.ore.filter((c) => c.planet === from.slice(4)).map((c) => c.kind ?? "Regolith"))];
  const s = structureById(state, from);
  return s ? Object.keys(s.items).filter((k) => s.items[k] > 0) : [];
}
const cycle = (list, cur, step = 1) => list[(Math.max(0, list.indexOf(cur)) + step + list.length) % list.length];

// The key that rebuilds the sheet: drones, their phases, orders and trips (not the countdowns).
export function droneSheetKey(state, baseId) {
  return dronesOf(state, baseId).map((d) => [d.id, d.phase, d.reason, d.trips, d.order ? orderLine(state, d.order) + d.order.standing + d.order.armed : "", JSON.stringify(drafts.get(d.id) ?? null)].join(":")).join("|");
}
// The countdowns, refreshed in place each frame while the sheet is open.
export function tickDroneSheet(state, t) { for (const [el, d] of statusEls) el.textContent = droneStatus(state, d, t); }

export function appendDroneSection(panel, { state, base, me, send, t, rebuild }) {
  statusEls = [];
  const el = (cls, text) => { const e = document.createElement("div"); e.className = cls; if (text !== undefined) e.textContent = text; panel.append(e); return e; };
  const kv = (label, value) => { const d = el("kv"); d.innerHTML = `<span class="t"></span><span class="v"></span>`; d.querySelector(".t").textContent = label; d.querySelector(".v").textContent = value; return d.querySelector(".v"); };
  const row = (icon, label, value, fn, reason = null) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "row keep" + (reason ? " grey" : ""); b.setAttribute("role", "menuitem");
    b.innerHTML = `<span class="ms">${icon}</span><span class="t"></span><span class="v"></span>`;
    b.querySelector(".t").textContent = label; b.querySelector(".v").textContent = reason ?? value ?? "";
    if (reason) b.title = reason;
    b.addEventListener("click", (e) => { if (reason) { e.stopPropagation(); return; } fn(); });
    panel.append(b); return b;
  };
  el("sep");
  const tier = coreTier(base), drones = dronesOf(state, base.id);
  kv("Drones", `${drones.length}/${droneLimit(tier)}, CORE MK.${tier}`);
  for (const d of drones) {
    const { o, places } = draftFor(state, d);
    statusEls.push([kv(d.name, droneStatus(state, d, t)), d]);
    kv("Order", d.order ? `${d.order.standing ? "STANDING" : "ONE TRIP"} ${orderLine(state, d.order)}` : "NONE");
    const set = (patch) => { Object.assign(o, patch); rebuild(); };
    row("upload", "From", placeName(state, o.from), () => set({ from: cycle(places.from.filter((p) => p !== o.to), o.from), item: null }));
    row("download", "To", placeName(state, o.to), () => set({ to: cycle(places.to.filter((p) => p !== o.from), o.to) }));
    const kinds = [null, ...itemsAt(state, o.from)];
    if (o.item && !kinds.includes(o.item)) kinds.push(o.item);
    const have = sourceCount(state, { ...o });
    row("category", "Item", `${(o.item ?? "any").toUpperCase()}${have === null ? "" : ` (${have})`}`, () => set({ item: cycle(kinds, o.item) }));
    row("speed", "Threshold", `${o.threshold} OF ${DRONE_CAP}`, () => set({ threshold: o.threshold >= DRONE_CAP ? 1 : o.threshold + 1 }));
    const order = (standing) => send({ type: "standing", drone: d.id, order: { from: o.from, to: o.to, item: o.item, threshold: o.threshold, standing } });
    row("repeat", "Set standing order", "", () => order(true), standingAllowed(tier) ? null : "NEEDS A CORE MK.2");
    row("play_arrow", "Run one trip", "", () => order(false));
    if (d.order && !d.order.armed && !d.order.cancelled) row("replay", "Run again", "", () => send({ type: "standing", drone: d.id, run: true }));
    if (d.order && !d.order.cancelled) row("close", "Cancel order", "", () => send({ type: "standing", drone: d.id, cancel: true }));
  }
  const why = me ? canFoundDrone(state, me, base.id) : "NO SHIP";
  row("add", "Build drone", Object.entries(DRONE_COST).map(([k, n]) => `${n} ${k}`).join(", ").toUpperCase(), () => send({ type: "drone", op: "found", structure: base.id }), why);
}
