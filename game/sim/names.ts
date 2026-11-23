// Undiscovered names (plan 71, workstream E; Decision 2: only items are veiled). An item has three states for a crew,
// and every place that names it shows the state the crew has reached:
//
//   riddle  never met: its riddle alone (the catalog's hint), where it is listed at all
//   heard   met and not found: its name in Enigma's phonemic script (names.gen.ts), `Kɑɑpɚɹ ooɹ`
//   known   found: its plain name, `Copper ore`
//
// Known is the crew's firsts and what its grids hold (world.ts researched, plan 56). Heard is derived from state
// already kept, so nothing is stored and no version changes:
//   - a field of it stands on ground the crew has seen, or on a face the crew scanned for it (the fog and the scans);
//   - a recipe the crew can read uses it: the cost of a block the crew has learned, what a known raw refines to, what
//     a known material is refined from, the two inputs of a known composite;
//   - the guide's next step needs it (goals.ts guideFor);
//   - it is on a trade row of the NPC base the ship is docked at, or of one the crew has traded at (its standing).
// A trade row read without a trade is not remembered after undocking: that would be a field on the crew and a
// migration. nameFor is the one place a name is chosen.
import type { WorldState, Ship } from "./world.js";
import { researched, layoutOf, planetById, scannedOres, nearStructure } from "./world.js";
import { ITEMS, RECIPES, itemOf, blockOf } from "./catalog.js";
import { crewOf } from "./crew.js";
import { knownFor } from "./research.js";
import { isRevealed, decodeBits } from "./fog.js";
import { guideFor, type Guide } from "./goals.js";
import { tradeBase, npcBaseById } from "./trade.js";
import { PHONEMIC } from "./names.gen.js";

export { PHONEMIC };
export type NameState = "riddle" | "heard" | "known";
export type Knowledge = { known: Set<string>; heard: Set<string> };
export type Named = { state: NameState; text: string };

/** An item's or a block's name in the phonemic script; the plain name where the table has none. */
export function spokenName(name: string): string { return PHONEMIC[name] ?? name; }

/**
 * The ores whose fields a ship's crew has seen or scanned for, on every face of every body: from each surface's fog
 * and scans. A viewer's state carries no fog but its own face's (`state.fog`) and the server's answer for the rest
 * (`state.heard`, server/index.ts stateFor); both are read here, so the same call serves the server and the client.
 */
export function seenOres(state: WorldState, ship: Ship): string[] {
  const out = new Set<string>(state.heard ?? []);
  for (const key of Object.keys(state.surfaces)) {
    const at = key.lastIndexOf(":f"), p = at > 0 ? planetById(state, key.slice(0, at)) : undefined, face = Number(key.slice(at + 2));
    if (!p || !Number.isInteger(face)) continue;
    const st = state.surfaces[key], mine = state.fog && state.fog.key === key ? state.fog.bits : null;
    if (!st.revealed && !st.scans && !mine) continue;
    const layout = layoutOf(state, p, face), scanned = scannedOres(state, ship, p, face);
    const bits = mine ? decodeBits(mine, Math.ceil((layout.side * layout.side) / 8)) : null;
    const lit = (x: number, y: number) => { if (!bits) return false; const i = y * layout.side + x; return !!(bits[i >> 3] & (1 << (i & 7))); };
    for (const f of layout.fields) if (!out.has(f.ore) && (scanned.includes(f.ore) || lit(f.x, f.y) || isRevealed(state, ship, key, layout.side, f.x, f.y))) out.add(f.ore);
  }
  return [...out];
}

/**
 * What a ship's crew knows and has heard of, over every item. guide: the ship's guide when the caller holds it
 * (undefined works it out; null is no guide).
 */
export function knowledgeOf(state: WorldState, ship: Ship, guide?: Guide | null): Knowledge {
  const known = new Set<string>(), heard = new Set<string>();
  for (const it of ITEMS) if (researched(state, ship, it.name)) known.add(it.name);
  const hear = (name: string | null | undefined) => { if (name && itemOf(name) && !known.has(name)) heard.add(name); };
  for (const ore of seenOres(state, ship)) hear(ore);
  for (const id of knownFor(state, ship)) for (const name of Object.keys(blockOf(id).cost)) hear(name);
  for (const name of known) {
    const it = itemOf(name)!;
    hear(it.refinesTo);
    for (const raw of ITEMS) if (raw.stage === "raw" && raw.refinesTo === name) hear(raw.name);
    for (const r of RECIPES) if (r.name === name) r.inputs.forEach(hear);
  }
  const g = guide === undefined ? guideFor(state, ship, (sh, b) => nearStructure(state, sh, b)) : guide;
  for (const name of g?.items ?? []) hear(name);
  for (const n of g?.needs ?? []) hear(n.item);
  hear(g?.act?.item);
  const crewId = ship.crew?.crewId ?? crewOf(state, ship.id)?.id ?? "unknown", docked = tradeBase(state, ship);
  const bases = new Set<string>(docked ? [docked.id] : []);
  for (const [id, by] of Object.entries(state.trade?.standing ?? {})) if (by[crewId] !== undefined) bases.add(id);
  for (const id of bases) for (const row of npcBaseById(state, id)?.rows ?? []) { hear(row.take); hear(row.give); }
  return { known, heard };
}

/** An item's state in a crew's knowledge. Anything that is not an item (a block, Sample) is known. */
export function nameState(k: Knowledge, name: string): NameState {
  return !itemOf(name) || k.known.has(name) ? "known" : k.heard.has(name) ? "heard" : "riddle";
}
/**
 * The name to write for an item, and its state: known, the plain name; heard, the phonemic one; riddle, the riddle.
 * met: the place itself shows the thing (a field on the ground, a row of a trade), so it is heard at the least.
 */
export function named(k: Knowledge, name: string, met = false): Named {
  const it = itemOf(name), s = nameState(k, name), state = s === "riddle" && met ? "heard" : s;
  return { state, text: state === "known" || !it ? name : state === "heard" ? spokenName(name) : it.hint };
}
/** The one place a name is chosen: `named` over the ship's knowledge (pass `know` when it is held already). */
export function nameFor(state: WorldState, ship: Ship, name: string, o: { met?: boolean; know?: Knowledge; guide?: Guide | null } = {}): Named {
  return named(o.know ?? knowledgeOf(state, ship, o.guide), name, !!o.met);
}
