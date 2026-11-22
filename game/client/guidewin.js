// The windows the bar opens (plan 71, workstream D). Moved here from client/main.js: the build window's toggle and
// the bar's and the More menu's buttons for it and the inventory. The page hands in what they act on (wireBar).
let deps = null;

/** deps: { picker(), inventory(), closeOthers(keep), placePanels() }, the page's. Wires the bar's Inventory button and the More menu's rows. */
export function wireBar(d) {
  deps = d;
  const $ = (id) => document.getElementById(id);
  $("btnCatalogRow").addEventListener("click", () => toggleBuildWindow(true));
  $("btnInv").addEventListener("click", () => deps.inventory().toggle());
  $("btnInvRow").addEventListener("click", () => deps.inventory().toggle(true));
}
// The build window (plan 58, which took in the catalog of issue 191): the window button, K, the inventory sheet's head and the
// More row open it, in or out of editing; it and the inventory never stack, and Escape closes it.
export function toggleBuildWindow(on = !deps.picker().windowOpen) {
  if (on) deps.closeOthers("window");
  deps.picker().setWindow(on); deps.placePanels();
}
