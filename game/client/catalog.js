// The item side of the build window's Materials tab (plan 58, issue 191): every item the crew has
// discovered, each with where it is found or what it is made from and in which machines. Discovered
// means in the crew's firsts or held now by your ship or one of the crew's bases. Recipes come from
// the sim's tables (sim/catalog.ts: the raws' refinesTo, the refining machines, the two-input
// recipes); nothing here is typed twice. Pure text, no DOM: client/buildmenu.js turns it into rows.
// (The catalog sheet that drew these as jgs cells went with plan 58; the blocks are the window's.)
import { ITEMS, MACHINES, RECIPES, ALCHEMY_ONLY, FIXED_BATCHES, NOT_IN_GAME, itemOf, bedOf, blockOf } from "./sim/catalog.js";
import { scanReason, planetById, layoutOf, faceOf } from "./sim/world.js";
import { RECORD_WORTH } from "./sim/research.js";
import { crewOf } from "./sim/crew.js";
import { basesInReach } from "./sim/inventory.js";
import { mayTake } from "./sim/access.js";
import { isNpcId } from "./sim/npc.js";
import { knowledgeOf, named } from "./sim/names.js";
import { veilText, shown as shownName } from "./names.js";

const up = (s) => String(s).toUpperCase();
const ORDER = new Map(ITEMS.map((i, k) => [i.name, k]));
const REFINERS = MACHINES.filter((m) => m.kind === "refiner");
const SHORT = (m) => up(m.name);

// The items a crew has discovered: its firsts, then what your ship and the crew's bases hold.
// Material names are written in capitals wherever the interface shows them in running text (2026-11-15): "Clear rock
// for STONE". Longest names first so "Iron ore" wins over a shorter name; matched as written (capitalised), whole words.
const ITEM_NAMES = new RegExp(`\\b(${ITEMS.map((i) => i.name).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g");
export const upItems = (text) => (typeof text === "string" ? text.replace(ITEM_NAMES, (m) => m.toUpperCase()) : text);

// What a cost can be paid from, as the rows show it (plan 71): your ship's cargo plus the stock of the crew's bases in
// reach (docked at, or beside: the bases the inventory shows) that the ship may take from (sim/access.ts mayTake, the
// rule a weld pays by; a base open to all counts). { [item]: count }.
export function heldOf(state, ship) {
  const out = {};
  const add = (items) => { for (const [n, k] of Object.entries(items ?? {})) if (k > 0) out[n] = (out[n] ?? 0) + k; };
  if (!state || !ship) return out;
  add(ship.items);
  for (const s of basesInReach(state, ship)) if (!isNpcId(s.id) && mayTake(s, ship)) add(s.items);
  return out;
}
// What the guide's step asks for, each with what is held and what is wanted: [{ item, have, want }]. The guide's own
// `needs` when it carries them (plan 71, workstream C); until then the block's cost against `held`, then the step's
// other items with no count wanted (want null: the step names them without an amount).
export function guideNeeds(guide, held = {}) {
  if (!guide) return [];
  if (Array.isArray(guide.needs)) return guide.needs.map((n) => ({ item: n.item, have: n.have ?? 0, want: n.want ?? null }));
  const cost = guide.block ? blockOf(guide.block).cost : {}, out = [];
  for (const [item, want] of Object.entries(cost)) out.push({ item, have: held[item] ?? 0, want });
  for (const item of guide.items ?? []) if (!(item in cost)) out.push({ item, have: held[item] ?? 0, want: null });
  return out;
}

export function discovered(state, ship) {
  const crew = crewOf(state, ship.id), out = new Set((crew?.firsts ?? []).filter((n) => itemOf(n)));
  const add = (items) => { for (const [n, k] of Object.entries(items ?? {})) if (k > 0 && itemOf(n)) out.add(n); };
  add(ship.items);
  if (crew) for (const s of state.structures) if (s.access?.crew === crew.id) add(s.items);
  return [...out].sort((a, b) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99));
}
// The machines that refine a raw and at what ratio: the Crucible only for the raws it takes, the fixed
// batches (Regolith, Scrap) the same in every machine.
function refinersOf(raw) {
  return REFINERS.filter((m) => !m.takes || m.takes.includes(raw)).map((m) => { const b = FIXED_BATCHES[raw] ?? { in: m.batchIn, out: m.batchOut }; return `${SHORT(m)} ${b.in}:${b.out}`; });
}
// How an item is made, as plain upper-case lines: where it is found, what it refines to, what refines to it
// and in which machines, the two-input recipe.
export function recipeLines(name) {
  const it = itemOf(name), lines = [];
  if (!it) return lines;
  if (it.stage === "raw") {
    lines.push(`FOUND ${up(it.where ?? "on surfaces")}`);
    if (it.refinesTo && !ALCHEMY_ONLY.includes(name)) lines.push(`REFINES TO ${up(it.refinesTo)}`);
  }
  if (it.stage === "gas") lines.push(`DRAWN BY A CONDENSER ON ${up(it.where)}`);
  // Refined from a raw: each raw that refines to it, then the machines and their ratios.
  for (const raw of ITEMS.filter((r) => r.stage === "raw" && r.refinesTo === name && !ALCHEMY_ONLY.includes(r.name))) {
    lines.push(`FROM ${up(raw.name)}: ${refinersOf(raw.name).join("  ")}`);
  }
  // A two-input recipe: one of each in the machines that make it.
  for (const r of RECIPES.filter((q) => q.name === name)) {
    lines.push(`${up(r.inputs[0])} + ${up(r.inputs[1])}: ${r.machines.map((id) => SHORT(MACHINES.find((m) => m.id === id) ?? { name: id })).join("  ")} 1+1:1`);
  }
  if (name === "Record") lines.push("WRECKS, RUINS, ARCHIVES", `A BASE'S COMPUTER READS IT: ${RECORD_WORTH} DATA`);
  else if (it.stage === "exotic") lines.push("NPC STOCK ONLY");
  return lines;
}
// What an item's row in the build window says (2026-11-15: one line, short): where it is found, or what makes it
// and the first machine that does. The full lines (recipeLines) stay for the places with room.
export function helpLines(name) {
  const it = itemOf(name);
  if (!it) return [];
  if (name === "Stone") return ["CLEAR ROCK OR MINE IT"];
  if (name === "Record") return ["A BASE'S COMPUTER READS IT"];
  if (it.stage === "raw") return [`FOUND ${up((it.where ?? "on surfaces").split(",")[0])}`];
  if (it.stage === "gas") return [`CONDENSER ON ${up(it.where)}`];
  const raw = ITEMS.find((r) => r.stage === "raw" && r.refinesTo === name && !ALCHEMY_ONLY.includes(r.name) && r.name !== "Regolith" && r.name !== "Scrap");
  if (raw) return [`FROM ${up(raw.name)}: ${SHORT(REFINERS.find((m) => !m.takes || m.takes.includes(raw.name)) ?? { name: "a furnace" })}`];
  const r = RECIPES.find((q) => q.name === name);
  // The machine is dropped when the line would not fit one line on a phone (32 cells).
  if (r) { const both = `${up(r.inputs[0])} + ${up(r.inputs[1])}`, full = `${both}: ${SHORT(MACHINES.find((m) => m.id === r.machines[0]) ?? { name: r.machines[0] })}`; return [full.length <= 32 ? full : both]; }
  return it.stage === "exotic" ? ["NPC STOCK ONLY"] : [];
}
// The Materials tab's rows: every item the crew has found, with how it is made, and every item the guide's next step
// needs (sim/goals.ts, guideFor), marked next with its help in place of the riddle; with `all`, every other item too
// as its riddle (it carries no recipe until found). Each row: { name, symbol, colour, stage, found, next, lines | hint }.
// goReason(name): why the row's Go button may not run now (no known bed), or null; omitted, no Go button.
// Plan 71: every row also carries `have`, what is held (heldOf), and a row the next step needs `want`, the amount the
// step asks for (guideNeeds; null where it names no amount).
// Plan 71, workstream E: every row carries `state` (sim/names.ts: riddle, heard or known) and `label`, the name as
// written: plain when found, in the phonemic script when heard. A heard item is listed with All off too, with its
// help (written in the script where it names what the crew has not found) and Go where a bed of it is known: the
// veiled name stands beside the act that resolves it. A riddle row is the riddle and `seek`, how the item is come by.
// Plan 47 as amended 2026-12-26: a raw the crew has not found carries Scan too. A raw never heard of is listed as its
// riddle, with Scan, while a Material sensor is on a face that has a field of it.
// Plan 71, workstream G: a found row carries `lore`, its riddle, kept as the row's last line.
export function itemRows(state, ship, all, guide = null, goReason = null) {
  const know = knowledgeOf(state, ship, guide), nm = (r) => {
    if (r.notYet) return { ...r, state: "known", label: up(r.name) };
    const n = shownName(know, r.name);
    return { ...r, state: n.state, label: n.state === "riddle" ? null : n.text, ...(r.lines ? { lines: r.lines.map((l) => veilText(know, l)) } : {}), ...(r.seek ? { seek: r.seek.map((l) => veilText(know, l)) } : {}) };
  };
  const heard = (name) => named(know, name).state === "heard";
  const held = heldOf(state, ship), needs = guideNeeds(guide, held), wants = new Map(needs.map((n) => [n.item, n]));
  const found = new Set(discovered(state, ship)), need = new Set(guide?.items ?? []), rows = [];
  const counts = (r) => { const n = wants.get(r.name); return { ...r, have: n && r.next ? n.have : held[r.name] ?? 0, ...(r.next ? { want: n?.want ?? null } : {}) }; };
  const p = ship.surface && !ship.warp ? planetById(state, ship.surface) : null, here = new Set(p ? layoutOf(state, p, faceOf(ship, p)).fields.map((f) => f.ore) : []);
  for (const it of ITEMS) {
    // Not in the game yet (plan 64): listed only with All, by name, labelled so, found or not.
    if (it.notYet) { if (all) rows.push({ name: it.name, symbol: it.symbol, colour: it.colour, stage: NOT_IN_GAME, found: true, notYet: true, lines: [it.hint] }); continue; }
    // scan: a raw with an ore field, and a found item made from one, carries the Scan button, with why it may not run now.
    // go: an item with a bed (an ore field, or rock for Stone) shown on its row carries the Go button.
    const scan = (found.has(it.name) || it.stage === "raw") && bedOf(it.name) ? { reason: scanReason(state, ship, it.name) } : null;
    const go = goReason && bedOf(it.name) && (found.has(it.name) || need.has(it.name) || heard(it.name)) ? { reason: goReason(it.name) } : null;
    if (need.has(it.name)) rows.push({ name: it.name, symbol: it.symbol, colour: it.colour, stage: it.stage, found: found.has(it.name), next: true, lines: helpLines(it.name), scan, go });
    // A found item keeps its riddle (plan 71, Proposed 11): `lore`, the row's dim last line.
    else if (found.has(it.name)) rows.push({ name: it.name, symbol: it.symbol, colour: it.colour, stage: it.stage, found: true, lines: helpLines(it.name), lore: it.hint, scan, go });
    else if (heard(it.name)) rows.push({ name: it.name, symbol: it.symbol, colour: it.colour, stage: it.stage, found: false, heard: true, lines: helpLines(it.name), scan, go });
    // A riddle is never shown alone (plan 71, Proposed 9): `seek` is how the item is come by, the act that resolves it.
    else { const sensed = scan && !scan.reason && here.has(it.name); if (all || sensed) rows.push({ name: it.name, symbol: null, colour: null, stage: it.stage, found: false, hint: it.hint, seek: helpLines(it.name), ...(sensed ? { scan } : {}) }); }
  }
  // The needed items first, in the guide's order (the step's own, then what each is made from).
  const order = [...need];
  return [...rows.filter((r) => r.next).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)), ...rows.filter((r) => !r.next)].map(counts).map(nm);
}
