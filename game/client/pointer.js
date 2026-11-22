// Pointer Events, each pointer by id. One pointer: a tap, a pan, or in the pilot's hands a boost
// along the drag; with the Edit tool, a tap lays or removes, a drag pans and Shift-drag lays a run. Two pointers:
// a pan by the midpoint and a pinch that zooms with the fingers' spread, one zoom run a contact (plan 59).
// A finger (plan 64): at the surface, base and ship levels, outside build mode, a one-finger drag from
// anywhere on the view drives. It takes the stick as a key does (the orders end, with the toast), the
// drag's direction on the ground is the heading and its length the throttle, full at BOOST_FULL_PX,
// and lifting the finger stops. The pan there is the two-finger drag, with the pinch. At the galaxy,
// system and orbit levels and in build mode a finger pans as before, with or without the stick. A tap,
// a double-tap and the held second tap never move TAP_SLOP_PX, so they stay what they were; a second
// finger ends the drive and starts the pinch. A mouse is unchanged: a drag pans, or boosts once the stick is taken.
// Moved out of main.js whole (plan 71, Settled 4). `h` is main.js's side: getters for the state the handlers read
// (state, editing, pilotOn, tool, focus, view, picker, history; drag and hoverInfo are also written) and the acts they run.
//
// Hover and the cursor (plan 71, workstream F). A mouse resting on the view, outside build mode, names what is
// under it: h.pick(x, y) gives { sel, name } for the thing a click there would select, kept in `hover`, which the
// scene writes as a label at the thing (render/scene.js). The cursor says what a press does: cursorFor below.
export const TAP_SLOP_PX = 8;
// Zoom runs (plan 59): wheel events closer than WHEEL_RUN_MS are one run; each moves the zoom by
// deltaY / WHEEL_SCALE of a tier (a 100 px notch is a sixth).
const WHEEL_RUN_MS = 250, WHEEL_SCALE = 600;
const TWO_FINGER_TAP_MS = 350;

// What is under the mouse: { sel, name } or null. The scene reads it each frame.
export const hover = { at: null };
// The kinds whose name a hover writes (a planet and your own ship carry their names already; a rock has none).
export const HOVER_NAMED = ["field", "sample", "structure", "ship"];
// A thing under a still pointer can move away (a ship drives on): the pick is taken again this often.
const HOVER_REPICK_MS = 150;

// The cursor over the view. In build mode: the tool's (crosshair to lay, not-allowed to delete, pointer to
// select), grabbing while a drag pans. Outside it: grabbing while a drag pans, pointer over a thing a click
// selects, grab over ground a drag pans; with the stick taken a drag steers, so the ground keeps the arrow.
export function cursorFor({ editing = false, tool = "build", gesture = null, hit = false, pilotOn = false } = {}) {
  if (gesture === "pan") return "grabbing";
  if (editing) return tool === "delete" ? "not-allowed" : tool === "select" ? "pointer" : "crosshair";
  if (gesture === "boost") return "default";
  if (hit) return "pointer";
  return pilotOn ? "default" : "grab";
}

export function attachPointers(canvas, h) {
  const pointers = new Map();
  let gesture = null, wheelRun = null;
  // The mouse's place over the view (null once it leaves, and for a finger), and when its pick was last taken.
  let mouse = null, pickedAt = 0, cursor = null;
  function frame(now) {
    requestAnimationFrame(frame);
    const idle = !!mouse && !!h.state && !h.editing && !gesture;
    if (!idle) hover.at = null;
    else if (mouse.moved || now - pickedAt > HOVER_REPICK_MS) { mouse.moved = false; pickedAt = now; hover.at = h.pick(mouse.x, mouse.y); }
    const c = cursorFor({ editing: h.editing, tool: h.tool, gesture: gesture?.kind ?? null, hit: !!hover.at, pilotOn: h.pilotOn });
    if (c !== cursor) canvas.style.cursor = cursor = c;
  }
  requestAnimationFrame(frame);
  canvas.addEventListener("pointermove", (e) => { mouse = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY, moved: true } : null; });
  canvas.addEventListener("pointerleave", () => { mouse = null; });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    h.releaseGamepad();
    // A right-click deletes the piece under the pointer with any tool (plan 21).
    if (e.button === 2) { if (h.editing && h.state) h.deleteAtPoint(e.clientX, e.clientY); return; }
    // A tap on the world closes the build window and does nothing else (plan 58).
    if (h.picker.windowOpen) { h.picker.setWindow(false); h.placePanels(); return; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    if (pointers.size === 1) {
      // Issue 175: a plain drag pans, a tap lays on release; Shift held down lays or removes a run along the drag.
      if (h.editing && h.state && e.shiftKey && h.editPointerDown(e)) { gesture = { kind: "edit", id: e.pointerId }; return; }
      if (h.editing && h.state) { gesture = { kind: "etap", id: e.pointerId }; return; }
      gesture = { kind: "tap", id: e.pointerId, t: performance.now() };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      if (gesture && gesture.kind === "boost") { h.endBoost(); h.showStick(null); }
      // A placement begun by the first finger is taken back when a second lands: the two-finger tap deletes instead.
      if (gesture && gesture.kind === "edit" && h.drag && h.editing) { const e0 = h.history[h.history.length - 1]; if (e0 === h.drag.entry && !h.drag.del) { h.undo(); } }
      h.drag = null;
      gesture = { kind: "pinch", base: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, t: performance.now(), first: { x: a.startX, y: a.startY }, moved: false, run: h.zoomRun() };
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (h.editing && h.state && (!p || gesture?.kind === "edit")) h.editPointerMove(e);
    if (!p || !h.state) return;
    const prev = { x: p.x, y: p.y };
    p.x = e.clientX; p.y = e.clientY;
    if (!gesture || gesture.kind === "edit") return;
    if (gesture.kind === "tap" || gesture.kind === "etap") {
      if (Math.hypot(p.x - p.startX, p.y - p.startY) < TAP_SLOP_PX) return;
      const finger = e.pointerType === "touch";
      gesture = { kind: gesture.kind === "etap" ? "pan" : (finger ? h.touchDrives() : h.pilotOn) ? "boost" : "pan", id: e.pointerId, finger };
      if (gesture.kind === "boost" && !h.pilotOn) h.setPilot(true);
    }
    if (gesture.kind === "boost") { h.sendBoost(p); if (gesture.finger) h.showStick(p); return; }
    if (gesture.kind === "pan") { h.panBy(prev, p); return; }
    if (gesture.kind === "pinch" && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (Math.hypot(mid.x - gesture.mid.x, mid.y - gesture.mid.y) > TAP_SLOP_PX || Math.abs(dist - gesture.base) > TAP_SLOP_PX) gesture.moved = true;
      if (h.editing && !gesture.moved) return;
      h.panBy(gesture.mid, mid); gesture.mid = mid;
      // The frame follows the fingers' spread one to one (plan 59): the zoom moves by the log of the
      // spread's change over the log of the tier's range; one contact is one zoom run.
      if (gesture.moved && Math.abs(Math.log(dist / gesture.base)) > 1e-3) {
        const range = Math.log(h.levelHalfH(h.focus.kind, h.focus.id, 0) / h.levelHalfH(h.focus.kind, h.focus.id, 1));
        if (range > 0) h.runZoom(gesture.run, Math.log(dist / gesture.base) / range, { animate: false, ms: 0 });
        gesture.base = dist;
      }
    }
  });
  canvas.addEventListener("pointerleave", () => { if (h.hoverInfo) h.hoverInfo = { ...h.hoverInfo, live: false }; });
  function endPointer(e) {
    const p = pointers.get(e.pointerId); if (!p) return;
    pointers.delete(e.pointerId);
    if (gesture && gesture.kind === "tap" && gesture.id === e.pointerId && e.type === "pointerup") h.tap(p.x, p.y, { shift: e.shiftKey, downAt: gesture.t });
    if (gesture && gesture.kind === "etap" && gesture.id === e.pointerId && e.type === "pointerup" && h.editing && h.state) { h.editPointerDown(e); h.drag = null; }
    // A two-finger tap with the Edit tool on deletes the piece under the first finger (plan 21).
    if (gesture && gesture.kind === "pinch" && h.editing && h.state && !gesture.moved && performance.now() - gesture.t < TWO_FINGER_TAP_MS && e.type === "pointerup") { h.deleteAtPoint(gesture.first.x, gesture.first.y); gesture.moved = true; }
    if (gesture && gesture.kind === "boost" && gesture.id === e.pointerId) { h.endBoost(); h.showStick(null); }
    if (gesture && gesture.kind === "edit") h.drag = null;
    if (e.pointerType !== "mouse" && h.hoverInfo) h.hoverInfo = { ...h.hoverInfo, live: false };
    // The finger left after a pinch pans on, except where a finger drives: there it does nothing until it lifts.
    gesture = pointers.size === 1 ? { kind: "pan", id: [...pointers.keys()][0] } : null;
    if (gesture && (h.pilotOn || (e.pointerType === "touch" && h.touchDrives()))) gesture = null;
  }
  canvas.addEventListener("pointerup", endPointer); canvas.addEventListener("pointercancel", endPointer);
  // The wheel: events closer than WHEEL_RUN_MS are one zoom run; each moves the zoom by its deltaY over
  // WHEEL_SCALE of a tier (lines and pages are turned into pixels first).
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (!h.state) return;
    const now = performance.now(), dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? h.view.height : 1);
    if (!wheelRun || now - wheelRun.last > WHEEL_RUN_MS) wheelRun = h.zoomRun();
    wheelRun.last = now;
    h.runZoom(wheelRun, -dy / WHEEL_SCALE, { ms: h.ZOOM_EASE_MS });
  }, { passive: false });
  return { pointers, get gesture() { return gesture; }, get cursor() { return cursor; } };
}
