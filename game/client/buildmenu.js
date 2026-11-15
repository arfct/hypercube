// The build window's model (plan 58), pure so a driver can read it without a page: which blocks a tab lists,
// in what state, and what each row says. The window itself (DOM) is client/picker.js; the item side of the
// Materials tab is catalog.js. A block's state comes from one function, `stateOf(id)`, which main.js builds from
// the grid being edited (makeStateOf) and the standalone builder leaves open.
import { BLOCKS, TABS, blockOf, NOT_IN_GAME } from "./sim/catalog.js";
import { learnReason as lockReason } from "./sim/research.js";
import { itemRows } from "./catalog.js";

export const STRUCTURE_MATERIALS = ["armor", "heavy", "titanium"];
export const ALL_KEY = "exo.buildAll";

// The rows' text. `does` carries "(plan N)" cross-references for the plans' readers; a player never sees them.
export const stripPlan = (s) => s.replace(/\s*\((?:plan|plans) [^)]*\)/g, "");
export const providesText = (b) => stripPlan(b.does).replace(/;\s*/g, ", ");
export const costText = (cost) => Object.entries(cost).map(([n, k]) => `${n} ${k.toLocaleString("en-US")}`).join(" · ");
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
// no `cost` (the details show once the crew has learned it).
// guide: the build window's guide (sim/goals.ts, guideFor); its block's row is marked next and carries the step's how.
export function blockRow(b, st, guide = null) {
  const next = !!guide && guide.block === b.id;
  const base = { id: b.id, name: b.name, tab: b.tab, stage: b.stage, shape: b.shape, reason: st.reason ?? null, ...(next ? { next: true, help: guide.how } : {}) };
  if (st.notYet) return { ...base, status: "notyet", tag: NOT_IN_GAME, price: 0, hint: b.hint };
  if (st.locked) return { ...base, status: "learn", tag: priceText(b), price: b.price ?? 0, hint: b.hint };
  return { ...base, status: st.tier ? "tier" : st.reason ? "short" : "known", tag: st.tier ? st.reason : "KNOWN", does: providesText(b), cost: { ...b.cost } };
}
// Whether the window lists a block: never the ones the grid cannot hold; with All off, only the ones that can be built
// here now (learned, within the Core's tier); with All on, the unlearned and the past-Core ones too.
export const listed = (st, all) => !st.hidden && (all || (!st.locked && !st.tier));

// The rows of a block tab, by stage. The guide's block is listed with All off too, learned or not, unless the grid
// can never hold it.
export function tabRows(tab, all, stateOf, guide = null) {
  const wanted = (b, st) => listed(st, all) || (!!guide && guide.block === b.id && !st.hidden && !st.notYet);
  return BLOCKS.filter((b) => b.tab === tab).sort(BY_STAGE).map((b) => [b, stateOf(b.id)]).filter(([b, st]) => wanted(b, st)).map(([b, st]) => blockRow(b, st, guide));
}
// The tab the guide points at: Materials while the next step still needs items, else its block's tab; null with no guide.
export function guideTab(guide) {
  if (!guide) return null;
  if (guide.items.length) return "materials";
  return guide.block ? blockOf(guide.block).tab : null;
}
// The tabs that carry the guide's dot: its block's tab, and Materials while it needs items.
export function guideTabs(guide) {
  const out = new Set();
  if (!guide) return out;
  if (guide.block) out.add(blockOf(guide.block).tab);
  if (guide.items.length) out.add("materials");
  return out;
}
// The Structure tab: the materials the switch offers (the three armors, as listed) and the chosen one's row. The cube
// row is the chosen material's; the shapes below it are the same material in every miter.
export function structureView(all, stateOf, material) {
  const mats = tabRows("structure", all, stateOf), chosen = mats.find((r) => r.id === material) ?? mats[0] ?? null;
  return { materials: mats, chosen };
}
// The tabs the window shows: a tab with nothing to list hides. Materials lists items, so it needs the item rows.
export function visibleTabs(all, stateOf, items = null, guide = null) {
  return TABS.filter((t) => (t.id === "materials" ? !!items && items.length > 0 : tabRows(t.id, all, stateOf, guide).length > 0));
}
export { itemRows };
