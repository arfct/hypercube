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
  // Mine (plan 67): a unit into the hold while the ship's order is scooping or harvesting.
  if (prevShip && nextShip && MINING.has(nextShip.order?.exe) && held(nextShip) > held(prevShip)) out.push({ cue: "mine", source: "hold" });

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
// Returns { item, owner: structure or ship id, mine } for every structure `inSector` admits and every ship in the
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
      if (q.block === "condenser" && p?.id === q.id && p.acc != null && q.acc != null && q.acc < p.acc - 1e-6) { const gas = gasOf(g); if (gas) out.push({ item: gas, owner: g.id, piece: q.id, block: q.block, mine }); return; }
      if (!p?.batch) return;
      // A batch ends by being cleared or replaced; either way its product was made.
      if (!q.batch || q.batch.left > p.batch.left || q.batch.out !== p.batch.out) out.push({ item: p.batch.out, owner: g.id, piece: p.id ?? q.id, block: p.block ?? q.block, mine });
    });
  }
  return out;
}

const MINING = new Set(["SCOOPING", "HARVESTING"]);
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

// Steps done on the ship's goals track (sim/goals.ts): state.goals is { tracks, of }, a track per
// base or lone ship, keyed by step.
function countGoals(state, myShipId) {
  const ship = state.ships?.find((s) => s.id === myShipId);
  if (!ship || !state.goals?.tracks) return 0;
  const track = state.goals.tracks[state.goals.of?.[ship.name] ?? ship.id];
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
    default: return null;
  }
}
