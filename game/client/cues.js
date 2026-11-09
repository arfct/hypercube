// Cues from game state: cuesOf(prev, next, myShipId) returns cue ids with sources.
// Pure function - importable by node tests.

import { situationOf } from "./view-state.js";
import { goalsFor, damageOf } from "./sim/index.js";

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
  if (countBroken(prev, next, myShipId) > 0) out.push({ cue: "break", source: "broken" });
  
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
  
  // Chat/crew lines.
  if (next.crew && next.crew.length > (prev.crew?.length ?? 0)) {
    out.push({ cue: "chat", source: "crew" });
  }
  
  return out;
}

function shipOf(state, myShipId) { return state.ships?.find((s) => s.id === myShipId); }

function countWelded(state, myShipId) {
  return shipOf(state, myShipId)?.pieces?.filter((p) => p.welded).length ?? 0;
}

// A piece falls back to a frame: welded in prev, still there and unwelded in next. Deleting a
// piece removes it, so a deletion is not a break.
function countBroken(prev, next, myShipId) {
  const was = new Set((shipOf(prev, myShipId)?.pieces ?? []).filter((p) => p.welded).map((p) => p.id));
  return (shipOf(next, myShipId)?.pieces ?? []).filter((p) => !p.welded && was.has(p.id)).length;
}

// Damage lives on the welded pieces (sim/hazard.ts), not on the ship.
function countDamage(state, myShipId) {
  return (shipOf(state, myShipId)?.pieces ?? []).reduce((sum, p) => sum + damageOf(p), 0);
}

// state.goals is { tracks, of } (sim/goals.ts); goalsFor reads the ship's track.
function countGoals(state, myShipId) {
  const ship = shipOf(state, myShipId);
  return ship && state.goals && state.structures ? goalsFor(state, ship).count : 0;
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
