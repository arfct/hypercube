// The build window's target switch and build mode's on and off (moved out of main.js for plan 72, workstream A).
// The switch (plan 59) is Base and Ship while in build mode out of a lane. The Base side builds the base in reach this
// ship may edit; with none, it lists Place base here (foundSide), and the base founded becomes the target once it is
// in the state (followFounded). The app (main.js) hands in what this reads of it as `env`.
import { canFound } from "./sim/index.js";
import { editTarget as buildTarget } from "./actions.js";

/**
 * env: { editing(), setEditingFlag(on), state(), myShip(), focus(), go(ev), picker(), pick, figure(), ghost(), ui, compass(),
 *   setEditPivot(v), setActions(), setTool(tool), clearHover(), placePanels() }
 */
export function createBuildSide(env) {
  let foundSide = false;
  function buildSwitch() {
    const me = env.myShip(), state = env.state(); if (!env.editing() || !state || !me || me.warp) return null;
    const b = buildTarget(state, me), base = b && b.kind === "structure" ? b : null;
    const side = env.focus().kind === "structure" || foundSide ? "base" : "ship";
    return { side, baseName: base ? base.name : null, shipName: me.name, found: side === "base" && !base ? { reason: canFound(state, me) } : null };
  }
  function chooseBuildSide(side) {
    const me = env.myShip(), state = env.state(); if (!me || !state) return;
    const b = buildTarget(state, me);
    if (side === "ship") { foundSide = false; env.go({ type: "edit", on: true, target: { kind: "ship", id: me.id } }); }
    else if (b && b.kind === "structure") { foundSide = false; env.go({ type: "edit", on: true, target: { kind: "structure", id: b.id } }); }
    else { foundSide = true; }
    env.picker().refresh();
  }
  // A base founded from the Base side becomes the build target when it appears in the state.
  function followFounded() {
    const state = env.state();
    if (!foundSide || !env.editing() || !state) return;
    const me = env.myShip(), b = me ? buildTarget(state, me) : null;
    if (b && b.kind === "structure") { foundSide = false; env.go({ type: "edit", on: true, target: { kind: "structure", id: b.id } }); env.picker().refresh(); }
  }
  function setEditing(on) {
    const { ui, pick } = env;
    env.setEditingFlag(on); env.setEditPivot(null); ui.edit.classList.toggle("on", on); ui.picker.hidden = !on; ui.pickctl.hidden = !on;
    env.setActions();
    if (!on) { foundSide = false; env.setTool("build"); env.clearHover(); const figure = env.figure(); figure.mode = "IDLE"; figure.carrying = 0; env.ghost().group.visible = false; pick.view = env.compass(); }
    env.picker().setWindow(false); env.picker().refresh(); env.placePanels();
  }
  return { buildSwitch, chooseBuildSide, followFounded, setEditing, get foundSide() { return foundSide; } };
}
