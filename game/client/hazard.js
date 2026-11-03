// Hazards and repair on the client (plan 40, sim/hazard.ts): the telemetry's hazard lines, a damaged
// piece's dimmed colour, and what the welding figure treats as work (frames, then damaged pieces).
import { hazardOfType, hazardReport, surfaceType, needsRepair, damageShare, repairCost, blockOf } from "./sim/index.js";
import { C } from "./render/index.js";

// The planet block's line before landing: the hazard and its answer, or null for a safe surface.
export function planetHazardLine(p, pad) {
  const h = hazardOfType(surfaceType(p));
  return h ? `${pad("HAZARD")}: ${h.label}, NEEDS ${h.answer.toUpperCase()}` : null;
}
// The ship block's line on a hazardous surface: HEAT 40% (the worst struck piece's damage) and what
// answers it, SHIELDED when answered; cold shows the stored Power it is drawing down.
export function shipHazardLine(state, me) {
  const r = hazardReport(state, me);
  if (!r) return null;
  const pct = `${Math.round(r.level * 100)}%`, h = r.hazard;
  if (h.kind === "cold") return `${h.label} ${pct} ${r.stored > 1e-9 ? `${Math.floor(r.stored)}U LEFT` : "NO POWER"}`;
  return r.shielded ? `${h.label} ${pct} SHIELDED` : `${h.label} ${pct} NO ${h.answer.toUpperCase()}`;
}
// The edit telemetry's line: how many pieces are damaged and the worst share.
export function damageLine(pieces, pad) {
  const hurt = pieces.filter(needsRepair);
  if (!hurt.length) return null;
  return `${pad("DAMAGE")}: ${hurt.length} PIECE${hurt.length === 1 ? "" : "S"} ${Math.round(Math.max(...hurt.map(damageShare)) * 100)}%`;
}

// A damaged piece's lines dim toward the grid colour in proportion to its damage (plan 40).
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function damagedColor(color, q) {
  const s = damageShare(q);
  if (s <= 0 || typeof color !== "string" || color[0] !== "#" || color.length !== 7) return color;
  const a = rgb(color), b = rgb(C.GRID), k = Math.min(0.85, s);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}
export function damageKey(q) { return q.damage ? `x${q.damage}` : ""; }

// The figure's work: frames to weld, then damaged pieces to repair (worst first); repairs sent in the
// last two seconds are skipped until the server's state shows them done.
const sentRepairs = new Map();
export function isWork(q, pendingWelds) {
  if (!q.welded) return !pendingWelds.has(q.id);
  return needsRepair(q) && !(performance.now() - (sentRepairs.get(q.id) ?? -1e9) < 2000);
}
export function workCost(q) { return q.welded ? repairCost(q) : blockOf(q.block).cost; }
// The pieces the figure may take next: the open frames, or when there are none the damaged pieces, worst first.
export function openWork(pieces, pendingWelds, inRange) {
  const frames = pieces.filter((q) => !q.welded && isWork(q, pendingWelds) && inRange(q));
  if (frames.length) return frames;
  return pieces.filter((q) => q.welded && isWork(q, pendingWelds) && inRange(q)).sort((a, b) => damageShare(b) - damageShare(a));
}
// The message that commits the figure's work on a piece, and the bookkeeping that keeps it from being sent twice.
export function workMessage(s, q, pendingWelds) {
  if (q.welded) { sentRepairs.set(q.id, performance.now()); return { type: "repair", structure: s.id, id: q.id }; }
  pendingWelds.add(q.id);
  return { type: "weld", structure: s.id, id: q.id };
}
