// The build session's edges (plan 72, workstream A; moved out of main.js): the build window's target switch, build
// mode's on and off, and what build mode shares the screen with.
// The switch (plan 59) is Base and Ship while in build mode out of a lane. The Base side builds the base in reach this
// ship may edit; with none, it lists Place base here (foundSide), and the base founded becomes the target once it is
// in the state (followFounded). A switch changes the grid, the pick and the history together (plan 72, Proposed 4): a
// pick the new grid cannot hold falls back to Select, and Undo starts again (client/undo.js).
// Build mode is one thing on screen (Decision 3): entering it closes every panel, and opening the inventory, the Guide
// window or the Go menu leaves it. The app (main.js) hands in what this reads of it as `env`.
import { canFound, blockOf } from "./sim/index.js";
import { editTarget as buildTarget } from "./actions.js";
import { neverHere } from "./buildmenu.js";

/** What the Base side says to a tap while no base is placed: the ship's grid is on screen and is not the Base side's. */
export const NO_BASE_TAP = "NO BASE HERE YET: PLACE ONE, OR SWITCH TO SHIP";
/** The block a pick falls back to when the grid cannot hold the one picked: every grid holds Light armor. */
export const FALLBACK_BLOCK = "armor";
/**
 * Fits the pick to a grid ("ship" or "base"): a block the grid can never hold (a Furnace on a ship, Wheels on a base)
 * is dropped for Light armor and the Build tool gives way to Select. Returns whether the pick changed. Pure but for `pick`.
 */
export function fitPick(pick, side) {
  if (!neverHere({ kind: side, planet: true }, pick.block)) return false;
  pick.block = FALLBACK_BLOCK; if (blockOf(FALLBACK_BLOCK).shape === "any" && pick.kind === "flat") pick.kind = "cube";
  if (pick.tool === "build") pick.tool = "select";
  return true;
}
/** Whether opening a panel leaves build mode (Decision 3): the inventory, the Guide window and the Go menu do. */
export const leavesBuild = (keep, menu = null) => keep === "inventory" || keep === "guide" || (keep === "menu" && menu === "go");

/**
 * env: { editing(), setEditingFlag(on), state(), myShip(), focus(), go(ev), picker(), pick, figure(), ghost(), ui, compass(),
 *   setEditPivot(v), setActions(), setTool(tool), clearHover(), placePanels(), undo() -> client/undo.js's object,
 *   closePanels() }
 */
export function createBuildSide(env) {
  let foundSide = false;
  // The side the grid on screen belongs to.
  const sideNow = () => (env.focus().kind === "structure" ? "base" : "ship");
  function buildSwitch() {
    const me = env.myShip(), state = env.state(); if (!env.editing() || !state || !me || me.warp) return null;
    const b = buildTarget(state, me), base = b && b.kind === "structure" ? b : null;
    const side = env.focus().kind === "structure" || foundSide ? "base" : "ship";
    return { side, baseName: base ? base.name : null, shipName: me.name, found: side === "base" && !base ? { reason: canFound(state, me) } : null };
  }
  // The grid changed, or may have: the pick is fitted to it (through setTool, so the Select tool's state follows)
  // and the history is the new grid's.
  function settle(side = sideNow()) {
    const tool = env.pick.tool;
    if (fitPick(env.pick, side) && env.pick.tool !== tool) env.setTool(env.pick.tool);
    env.undo().sync();
  }
  function chooseBuildSide(side) {
    const me = env.myShip(), state = env.state(); if (!me || !state) return;
    const b = buildTarget(state, me);
    if (side === "ship") { foundSide = false; env.go({ type: "edit", on: true, target: { kind: "ship", id: me.id } }); }
    else if (b && b.kind === "structure") { foundSide = false; env.go({ type: "edit", on: true, target: { kind: "structure", id: b.id } }); }
    // No base in reach: the Base side lists Place base here, and until one is placed the ship's grid takes no taps
    // (noGrid), so the switch never reads Base while taps build the ship.
    else { foundSide = true; env.clearHover(); }
    if (env.editing()) settle(foundSide ? "base" : sideNow());
    env.picker().refresh();
  }
  // A base founded from the Base side becomes the build target when it appears in the state.
  function followFounded() {
    const state = env.state();
    if (!foundSide || !env.editing() || !state) return;
    const me = env.myShip(), b = me ? buildTarget(state, me) : null;
    if (b && b.kind === "structure") { foundSide = false; env.go({ type: "edit", on: true, target: { kind: "structure", id: b.id } }); settle(); env.picker().refresh(); }
  }
  function setEditing(on) {
    const { ui, pick } = env;
    env.setEditingFlag(on); env.setEditPivot(null); ui.edit.classList.toggle("on", on); ui.picker.hidden = !on; ui.pickctl.hidden = !on;
    env.setActions();
    if (!on) { foundSide = false; env.setTool("build"); env.clearHover(); const figure = env.figure(); figure.mode = "IDLE"; figure.carrying = 0; env.ghost().group.visible = false; pick.view = env.compass(); }
    // Undo reaches one session (Decision 4): leaving empties it, and entering starts with nothing.
    env.undo().clear();
    // Entering closes every panel (Proposed 5), and the pick left from another grid is fitted to this one.
    if (on) { env.closePanels(); settle(); }
    env.picker().setWindow(false); env.picker().refresh(); env.placePanels();
  }
  return {
    buildSwitch, chooseBuildSide, followFounded, setEditing,
    get foundSide() { return foundSide; },
    /** Why the grid on screen takes no taps now, or null. */
    noGrid: () => (foundSide ? NO_BASE_TAP : null),
  };
}
