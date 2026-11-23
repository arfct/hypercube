// The build window's model (plan 58), pure so a driver can read it without a page: which blocks a tab lists,
// in what state, and what each row says. The window itself (DOM) is client/picker.js; the item side of the
// Materials tab is catalog.js. A block's state comes from one function, `stateOf(id)`, which main.js builds from
// the grid being edited (makeStateOf) and the standalone builder leaves open.
import { BLOCKS, TABS, blockOf, NOT_IN_GAME } from "./sim/catalog.js";
import { learnReason as lockReason } from "./sim/research.js";
import { itemRows, heldOf, guideNeeds } from "./catalog.js";

export const STRUCTURE_MATERIALS = ["armor", "heavy", "titanium"];
export const ALL_KEY = "exo.buildAll";

// The rows' text. `does` carries "(plan N)" cross-references for the plans' readers; a player never sees them.
export const stripPlan = (s) => s.replace(/\s*\((?:plan|plans) [^)]*\)/g, "");
export const providesText = (b) => stripPlan(b.does).replace(/;\s*/g, ", ");
export const costText = (cost) => Object.entries(cost).map(([n, k]) => `${n} ${k.toLocaleString("en-US")}`).join(" · ");
// A cost against what is held (plan 71; `held` is catalog.js heldOf): [{ name, have, want, short }], and as the row
// writes it, `STONE 1/3 · GLASS 0/2`. A short part is drawn in chartreuse.
export const costParts = (cost, held = {}) => Object.entries(cost).map(([name, want]) => ({ name, have: held[name] ?? 0, want, short: (held[name] ?? 0) < want }));
export const heldText = (parts) => parts.map((p) => `${p.name} ${p.have.toLocaleString("en-US")}/${p.want.toLocaleString("en-US")}`).join(" · ");
// Data as a window's head writes it (plan 71, Proposed 7): `DATA 120`, and with samples aboard not yet read at a
// base, `DATA 120 (+25 UNREAD)`.
export const dataText = (data, unread = 0) => `DATA ${Number(data ?? 0).toLocaleString("en-US")}${unread > 0 ? ` (+${Number(unread).toLocaleString("en-US")} UNREAD)` : ""}`;
export const priceText = (b) => `LEARN ${(b.price ?? 0).toLocaleString("en-US")} DATA`;

// Why this grid can never hold a block (a ship's on a base, a base's on a ship, an extractor off a planet), or
// null. grid is { kind: "ship" | "base", planet: boolean }, or null outside editing, where no grid is asked.
export function neverHere(grid, id) {
  if (!grid) return null;
  const b = blockOf(id);
  if (grid.kind === "ship") return b.grid !== "both" && b.grid !== "S" ? "NOT ON A SHIP" : null;
  if (b.grid === "S") return "ONLY ON A SHIP";
  return id === "extractor" && !grid.planet ? "NO EXTRACTOR HERE" : null;
}
// A block's state on a grid: { reason, locked, learn, hidden, tier }. hidden: the grid can never hold it (left out,
// always); locked: not learned (reason is LEARN ...); a reason without locked: past the grid's Core tier (tier) or
// short of its cost (grey, still pickable, the reason toasted). `tier(id)` and `shortfall(id)` are the caller's; the
// Core's tier gates nothing since plan 50's amendment, so main.js's tier answers null today.
export function makeStateOf(state, ship, grid, { tier = () => null, shortfall = () => null } = {}) {
  return (id) => {
    if (!state || !ship) return { reason: null, locked: false };
    const never = neverHere(grid, id);
    if (never) return { reason: never, locked: true, hidden: true };
    // Not in the game yet (plan 64, the catalog's notYet): never learned or built, listed only with All.
    if (blockOf(id).notYet) return { reason: NOT_IN_GAME, locked: true, notYet: true };
    const locked = lockReason(state, ship, id);
    if (locked) return { reason: locked, locked: true, learn: locked.startsWith("LEARN ") };
    const t = grid ? tier(id) : null;
    if (t) return { reason: t, locked: false, tier: true };
    return { reason: grid ? shortfall(id) : null, locked: false };
  };
}

const stageNo = (b) => Number(String(b.stage).replace(/\D/g, "")) || 0;
const BY_STAGE = (a, b) => stageNo(a) - stageNo(b) || (a.price ?? 0) - (b.price ?? 0) || BLOCKS.indexOf(a) - BLOCKS.indexOf(b);

// A row for one block. An unlearned block carries its name, its price and its riddle and nothing else: no `does`,
// no `cost` (the details show once the crew has learned it), and its riddle stays with them as `lore`.
// guide: the build window's guide (sim/goals.ts, guideFor); its block's row is marked next and carries the step's how.
// held: what the costs are counted against (heldOf); given, a learned row carries `held`, its cost in parts.
export function blockRow(b, st, guide = null, held = null) {
  const next = !!guide && guide.block === b.id;
  const base = { id: b.id, name: b.name, tab: b.tab, stage: b.stage, shape: b.shape, reason: st.reason ?? null, ...(next ? { next: true, help: guide.how } : {}) };
  if (st.notYet) return { ...base, status: "notyet", tag: NOT_IN_GAME, price: 0, hint: b.hint };
  if (st.locked) return { ...base, status: "learn", tag: priceText(b), price: b.price ?? 0, hint: b.hint };
  // A learned block keeps its riddle (plan 71, Proposed 11): `lore`, the row's dim last line.
  return { ...base, status: st.tier ? "tier" : st.reason ? "short" : "known", tag: st.tier ? st.reason : "KNOWN", does: providesText(b), cost: { ...b.cost }, lore: b.hint, ...(held ? { held: costParts(b.cost, held) } : {}) };
}
// Whether the window lists a block: never the ones the grid cannot hold; with All off, only the ones that can be built
// here now (learned, within the Core's tier); with All on, the unlearned and the past-Core ones too.
export const listed = (st, all) => !st.hidden && (all || (!st.locked && !st.tier));

// The rows of a block tab, by stage. The guide's block is listed with All off too, learned or not, unless the grid
// can never hold it.
export function tabRows(tab, all, stateOf, guide = null, held = null) {
  const wanted = (b, st) => listed(st, all) || (!!guide && guide.block === b.id && !st.hidden && !st.notYet);
  return BLOCKS.filter((b) => b.tab === tab).sort(BY_STAGE).map((b) => [b, stateOf(b.id)]).filter(([b, st]) => wanted(b, st)).map(([b, st]) => blockRow(b, st, guide, held));
}
// The build window's tabs (plan 71, Decision 3): the block tabs. Materials and the ladder are the Guide window's
// (client/guidewin.js); the catalog's Materials tab is that window's.
export const BLOCK_TABS = TABS.filter((t) => t.id !== "materials");
// The tab the guide points at in the build window: its block's tab; null with no guide or a step with no block.
export function guideTab(guide) {
  return guide && guide.block ? blockOf(guide.block).tab : null;
}
// The build window's tabs that carry the guide's dot: its block's tab.
export function guideTabs(guide) {
  const out = new Set();
  if (guide && guide.block) out.add(blockOf(guide.block).tab);
  return out;
}
// The Guide window's tab for the guide (plan 71): Materials while the next step still needs items, else Goals.
export function guideWinTab(guide) {
  return guide && guide.items.length ? "materials" : "goals";
}
// The Structure tab: the materials the switch offers (the three armors, as listed) and the chosen one's row. The cube
// row is the chosen material's; the shapes below it are the same material in every miter.
export function structureView(all, stateOf, material, held = null) {
  const mats = tabRows("structure", all, stateOf, null, held), chosen = mats.find((r) => r.id === material) ?? mats[0] ?? null;
  return { materials: mats, chosen };
}
// The tabs the build window shows: a block tab with nothing to list hides.
export function visibleTabs(all, stateOf, guide = null) {
  return BLOCK_TABS.filter((t) => tabRows(t.id, all, stateOf, guide).length > 0);
}
export { itemRows, heldOf, guideNeeds };
