// Cues from game state: cuesOf(prev, next, myShipId) returns cue ids with sources.
// Pure function - importable by node tests.

import { situationOf } from "./view-state.js";

// Compare two states and return cues.
export function cuesOf(prev, next, myShipId) {
  const out = [];
  
  // First sync after connect is baseline - no cues.
  if (!prev || !prev.ships) return out;
  
  const prevShip = prev.ships.find((s) => s.id === myShipId);
  const nextShip = next.ships.find((s) => s.id === myShipId);
  
  const prevSit = situationOf(prev, prevShip);
  const nextSit = situationOf(next, nextShip);
  
  // Situation changes.
  if (prevSit.place !== nextSit.place) {
    // Warp out/in.
    if (nextSit.place === "warp") out.push({ cue: "warpout", source: "situation" });
    else if (prevSit.place === "warp") out.push({ cue: "warpin", source: "situation" });
    // Launch/Undock: pad to holding/space, or surface to holding/space.
    else if (prevSit.place === "pad" && (nextSit.place === "holding" || nextSit.place === "space")) {
      out.push({ cue: "launch", source: "situation" });
    } else if (prevSit.place === "surface" && (nextSit.place === "holding" || nextSit.place === "space")) {
      out.push({ cue: "launch", source: "situation" });
    }
    // Arrive: situation becomes holding (but not from pad/surface/warp).
    else if (nextSit.place === "holding" && prevSit.place !== "pad" && prevSit.place !== "surface" && prevSit.place !== "warp") {
      out.push({ cue: "arrive", source: "situation" });
    }
    // Land: holding to surface.
    else if (prevSit.place === "holding" && nextSit.place === "surface") out.push({ cue: "land", source: "situation" });
    // Dock: situation becomes pad.
    else if (nextSit.place === "pad") out.push({ cue: "dock", source: "situation" });
  }
  
  // Welds: count pieces welded in prev vs next.
  const prevWelded = countWelded(prev, myShipId);
  const nextWelded = countWelded(next, myShipId);
  if (nextWelded > prevWelded) out.push({ cue: "weld", source: "weld" });
  
  // Breaks: pieces broken.
  const prevBroken = countBroken(prev, myShipId);
  const nextBroken = countBroken(next, myShipId);
  if (nextBroken > prevBroken) out.push({ cue: "break", source: "broken" });
  
  // Damage: damage counts rising.
  const prevDamage = countDamage(prev, myShipId);
  const nextDamage = countDamage(next, myShipId);
  if (nextDamage > prevDamage) out.push({ cue: "hit", source: "damage" });
  
  // Goals completed.
  const prevGoals = countGoals(prev, myShipId);
  const nextGoals = countGoals(next, myShipId);
  if (nextGoals > prevGoals) out.push({ cue: "goal", source: "goal" });
  
  // Log growth.
  if (next.log && next.log.length > (prev.log?.length ?? 0)) {
    out.push({ cue: "log", source: "log" });
  }
  
  // The mining trip (plan 54): the figure's load comes onto its back when its phase turns to return (pickup), and
  // the figure goes home with its ore into the hold (drop).
  const pf = prevShip?.figure, nf = nextShip?.figure;
  if (pf && nf && pf.phase !== "return" && nf.phase === "return" && nf.load > 0) out.push({ cue: "pickup", source: "figure" });
  if (pf && pf.phase === "return" && pf.load > 0 && !nf) out.push({ cue: "drop", source: "figure" });

  // Found (plan 67): a base of yours that was not there before.
  if (nextShip?.name && prev.structures && next.structures) { const had = new Set(prev.structures.map((s) => s.id)); if (next.structures.some((s) => s.by === nextShip.name && !had.has(s.id))) out.push({ cue: "found", source: "structure" }); }
  // Mine (plan 67): a unit scooped into the hold. A figure's haul has its drop instead; both carry the item's tone (gatheredOf).
  if (gatheredOf(prev, next, myShipId).some((g) => g.how === "scoop")) out.push({ cue: "mine", source: "hold" });
  // Rock (plan 67): the figure reaches its rock or deposit and sets to work; the load comes up a second later (pickup).
  if (pf?.phase === "going" && nf?.phase === "working" && nf.task !== "sample") out.push({ cue: "rock", source: "figure" });
  // Scrap (plan 67): something of the player's deleted, as the server confirms it.
  { const why = scrappedOf(prev, next, myShipId); if (why) out.push({ cue: "scrap", source: why }); }

  // Chat/crew lines.
  if (next.crew && next.crew.length > (prev.crew?.length ?? 0)) {
    out.push({ cue: "chat", source: "crew" });
  }

  // Other players in the same sector: their docks, launches, landings and warps are heard, marked `other` so the
  // caller plays them softer and panned.
  const sector = nextShip?.sectorIndex;
  for (const s of next.ships) {
    if (s.id === myShipId || s.sectorIndex !== sector) continue;
    const was = prev.ships.find((p) => p.id === s.id); if (!was) continue;
    const a = situationOf(prev, was), b = situationOf(next, s);
    if (a.place === b.place) continue;
    const cue = b.place === "warp" ? "warpout" : a.place === "warp" ? "warpin" : b.place === "pad" ? "dock" : b.place === "surface" ? "land" : (a.place === "pad" || a.place === "surface") ? "launch" : null;
    if (cue) out.push({ cue, source: "other", ship: s.id });
  }

  return out;
}

// Products finished between two states: a machine piece whose batch ended (gone, or replaced by a new one).
// Returns { item, n: how many the batch made, owner: structure or ship id, mine } for every structure `inSector` admits and every ship in the
// player's sector, so another player's base is heard making things too.
// Each product carries the piece that made it (plan 62: the block that pulses). gasOf(grid) names a Condenser's gas;
// a Condenser produced when its accumulator fell.
export function productsOf(prev, next, myShipId, inSector = () => true, gasOf = () => null) {
  const out = [];
  const me = next.ships?.find((s) => s.id === myShipId), sector = me?.sectorIndex;
  const grids = [...(next.structures ?? []).filter((s) => inSector(s)), ...(next.ships ?? []).filter((s) => s.sectorIndex === sector)];
  for (const g of grids) {
    const was = (prev.structures ?? []).find((s) => s.id === g.id) ?? (prev.ships ?? []).find((s) => s.id === g.id); if (!was) continue;
    g.pieces?.forEach((q, i) => {
      const p = was.pieces?.[i], mine = g.id === myShipId || (!!me?.name && g.by === me.name);
      if (q.block === "condenser" && p?.id === q.id && p.acc != null && q.acc != null && q.acc < p.acc - 1e-6) { const gas = gasOf(g); if (gas) out.push({ item: gas, n: 1, owner: g.id, piece: q.id, block: q.block, mine }); return; }
      if (!p?.batch) return;
      // A batch ends by being cleared or replaced; either way its product was made.
      if (!q.batch || q.batch.left > p.batch.left || q.batch.out !== p.batch.out) out.push({ item: p.batch.out, n: p.batch.n ?? 1, owner: g.id, piece: p.id ?? q.id, block: p.block ?? q.block, mine });
    });
  }
  return out;
}

// What the player welded between two states (plan 71, the feed): [{ block, n, owner }], a row per block kind and grid.
// A weld is the player's when this tab's figure sent it (`sent`, a set of piece ids), or when the piece arrived already
// welded with the player's name on it (a Core laid over a Core is welded as it is placed). A frame another player's
// figure welded is not, whoever laid it; nor is anything on a grid that was not there before (a base as it is founded).
export function weldedOf(prev, next, myShipId, sent = null) {
  const me = next?.ships?.find((s) => s.id === myShipId); if (!me || !prev) return [];
  const out = new Map();
  for (const g of [me, ...(next.structures ?? [])]) {
    const was = g === me ? prev.ships?.find((s) => s.id === myShipId) : (prev.structures ?? []).find((s) => s.id === g.id); if (!was?.pieces) continue;
    const had = new Map(was.pieces.map((q) => [q.id, q]));
    for (const q of g.pieces ?? []) {
      if (!q.welded) continue;
      const p = had.get(q.id); if (p?.welded) continue;
      if (!(sent?.has(q.id) || (!p && !!me.name && q.by === me.name))) continue;
      const key = g.id + "|" + q.block, row = out.get(key) ?? { block: q.block, n: 0, owner: g.id };
      row.n++; out.set(key, row);
    }
  }
  return [...out.values()];
}

// What the ship gathered between two states: [{ item, n, how }], an entry for each item whose count in the hold rose
// and that a gather explains. how is "scoop" under a scooping, collecting or harvesting order (in either state: the
// last unit can land as the order ends), "haul" when the figure came home with that ore, which for a harvest is after
// its order has finished. A Crucible's product (productsOf has its tone), a transfer, a trade, a refund and salvage are not gathers.
const GATHERING = new Set(["SCOOPING", "COLLECTING", "HARVESTING"]);
export function gatheredOf(prev, next, myShipId) {
  const was = prev?.ships?.find((s) => s.id === myShipId), now = next?.ships?.find((s) => s.id === myShipId);
  if (!was || !now || !!was.loaner !== !!now.loaner) return [];
  const pf = was.figure, hauled = pf && pf.phase === "return" && pf.load > 0 && pf.task !== "sample" && !now.figure ? pf.ore : null;
  const scooping = GATHERING.has(was.order?.exe) || GATHERING.has(now.order?.exe);
  if (!hauled && !scooping) return [];
  const kit = new Set(productsOf(prev, next, myShipId).filter((p) => p.owner === myShipId).map((p) => p.item)), out = [];
  for (const [item, n] of Object.entries(now.items ?? {})) {
    const gain = (+n || 0) - (+was.items?.[item] || 0);
    if (gain <= 0 || kit.has(item)) continue;
    if (item === hauled) out.push({ item, n: gain, how: "haul" }); else if (scooping) out.push({ item, n: gain, how: "scoop" });
  }
  return out;
}

// What of the player's was deleted between two states, or null: "piece" (a piece taken off a grid: the delete shot of
// theirs that landed, or one gone from their ship or their base with no shot), "wreck" (a wreck they salvaged) or
// "abandon" (their ship abandoned, or their loaner sent home). A core replaced by the weld of its upgrade is not a delete.
export function scrappedOf(prev, next, myShipId) {
  const was = prev?.ships?.find((s) => s.id === myShipId), now = next?.ships?.find((s) => s.id === myShipId);
  if (!was || !now) return null;
  const name = now.name, said = (st) => (st.log ?? []).filter((l) => name && l.includes("(ABANDONED)") && l.includes(String(name).toUpperCase())).length;
  if (said(next) > said(prev)) return "abandon";
  if (!!was.loaner !== !!now.loaner) return null;          // wrecked or recovered: the hull changed hands, nothing was deleted
  const pairs = [[was, now, true], ...(prev.structures ?? []).map((s) => [s, (next.structures ?? []).find((x) => x.id === s.id), (!!name && s.by === name) || now.pad?.structure === s.id])];
  for (const [a, b, own] of pairs) {
    if (!b?.pieces || !a.pieces) continue;
    const left = new Map(b.pieces.map((q) => [q.id, q])), had = new Map(a.pieces.map((q) => [q.id, q]));
    if (b.pieces.some((q) => q.welded && !had.get(q.id)?.welded)) continue;
    if (a.pieces.some((q) => !left.has(q.id) && (q.removeBy ? q.removeBy === name : own))) return "piece";
  }
  const size = (w) => (w.pieces ?? []).filter((q) => q.welded).length + Object.values(w.items ?? {}).reduce((x, n) => x + (+n || 0), 0);
  if (held(now) > held(was)) for (const w of prev.wrecks ?? []) { const b = (next.wrecks ?? []).find((x) => x.id === w.id); if (!b || size(b) < size(w)) return "wreck"; }
  return null;
}

const held = (ship) => Object.values(ship.items ?? {}).reduce((a, n) => a + (+n || 0), 0);

function countWelded(state, myShipId) {
  const ship = state.ships?.find((s) => s.id === myShipId);
  return ship?.pieces?.filter((p) => p.welded).length ?? 0;
}

function countBroken(state, myShipId) {
  const ship = state.ships?.find((s) => s.id === myShipId);
  return ship?.pieces?.filter((p) => p.broken).length ?? 0;
}

function countDamage(state, myShipId) {
  const ship = state.ships?.find((s) => s.id === myShipId);
  return ship?.damage ?? 0;
}

// Steps done on the ship's checklist (sim/goals.ts): state.goals.tracks, one per ship id, keyed by step.
function countGoals(state, myShipId) {
  const ship = state.ships?.find((s) => s.id === myShipId);
  if (!ship || !state.goals?.tracks) return 0;
  const track = state.goals.tracks[ship.id];
  return track ? Object.keys(track).length : 0;
}

// UI cues (not from state diff).
export function uiCue(type) {
  switch (type) {
    case "select": return { cue: "select", source: "ui" };
    case "accept": return { cue: "accept", source: "ui" };
    case "refuse": return { cue: "refuse", source: "ui" };
    case "toast": return { cue: "toast", source: "ui" };
    case "zoomin": return { cue: "zoomin", source: "ui" };
    case "zoomout": return { cue: "zoomout", source: "ui" };
    case "scrap": return { cue: "scrap", source: "ui" };
    default: return null;
  }
}
