// The camera control (plan 20): one square divided by an X into four wedges. A tap on the left or
// right wedge turns the view a quarter, on the top or bottom wedge tilts it one stop; a drag on
// the control rotates (horizontal) and tilts (vertical) freely with the finger, and the release
// snaps to the nearest quarter turn and the nearest fixed elevation. Drawn in the page's style:
// 1 px lavender lines, the X as hairlines, a wedge lit chartreuse while pressed. Shared by the
// map and the standalone builder; the caller owns the camera and the snapping.
const DRAG_SLOP_PX = 8;
// Degrees of azimuth or elevation per CSS pixel of drag: a quarter turn in about a control's width.
export const DEG_PER_PX = 1;

const WEDGES = {
  left: { points: "0,0 50,50 0,100", glyph: "M30,42 L22,50 L30,58" },
  right: { points: "100,0 50,50 100,100", glyph: "M70,42 L78,50 L70,58" },
  up: { points: "0,0 100,0 50,50", glyph: "M42,30 L50,22 L58,30" },
  down: { points: "0,100 100,100 50,50", glyph: "M42,70 L50,78 L58,70" },
};
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

// handlers: rotate(quarters), tilt(dir: 1 up, -1 down), dragStart(), drag({ dAz, dEl }), dragEnd({ dAz, dEl }).
export function createCameraControl(container, handlers) {
  const svg = el("svg", { viewBox: "0 0 100 100", class: "camctl", role: "group", "aria-label": "Camera: rotate and tilt" });
  svg.append(el("rect", { x: 0.5, y: 0.5, width: 99, height: 99, class: "frame" }));
  const wedges = {};
  for (const [name, w] of Object.entries(WEDGES)) {
    const g = el("g", { class: "wedge", "data-wedge": name });
    g.append(el("polygon", { points: w.points }), el("path", { d: w.glyph, class: "glyph" }));
    svg.append(g); wedges[name] = g;
  }
  svg.append(el("path", { d: "M0,0 L100,100 M100,0 L0,100", class: "cross" }));
  container.append(svg);

  let press = null;
  const wedgeAt = (e) => e.target.closest?.("[data-wedge]")?.dataset.wedge || null;
  svg.addEventListener("pointerdown", (e) => {
    if (press) return;
    e.preventDefault(); svg.setPointerCapture(e.pointerId);
    const wedge = wedgeAt(e);
    press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, wedge, dragging: false };
    if (wedge) wedges[wedge].classList.add("lit");
  });
  // A drag down raises the camera (the view tips toward overhead), as if pulling the scene toward you;
  // the up and down wedges and the stick keep their own sense.
  const delta = (e) => ({ dAz: (e.clientX - press.x0) * DEG_PER_PX, dEl: (e.clientY - press.y0) * DEG_PER_PX });
  svg.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.dragging) {
      if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < DRAG_SLOP_PX) return;
      press.dragging = true; if (press.wedge) wedges[press.wedge].classList.remove("lit"); svg.classList.add("dragging");
      handlers.dragStart?.();
    }
    handlers.drag?.(delta(e));
  });
  const end = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press, d = delta(e); press = null;
    if (p.wedge) wedges[p.wedge].classList.remove("lit");
    svg.classList.remove("dragging");
    if (p.dragging) { handlers.dragEnd?.(d); return; }
    if (e.type !== "pointerup" || !p.wedge) return;
    if ((p.wedge === "left" || p.wedge === "right") && !rotateOn) { handlers.rotateRefused?.(rotateReason); return; }
    if (p.wedge === "left") handlers.rotate?.(-1);
    else if (p.wedge === "right") handlers.rotate?.(1);
    else handlers.tilt?.(p.wedge === "up" ? 1 : -1);
  };
  svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
  // The rotate wedges can be greyed with a reason (the galaxy level has no rotation); a tap on one then reports the reason.
  let rotateOn = true, rotateReason = "";
  function setRotate(on, reason = "") {
    rotateOn = on; rotateReason = reason;
    for (const w of [wedges.left, wedges.right]) { w.classList.toggle("off", !on); w.setAttribute("aria-disabled", String(!on)); }
    svg.setAttribute("aria-label", on ? "Camera: rotate and tilt" : `Camera: tilt (${reason})`);
  }
  return { svg, wedges, handlers, setRotate };
}

// The fixed elevations the control snaps to; below is only offered in building modes.
export function snapElevation(el, stops) { return stops.reduce((best, s) => (Math.abs(s - el) < Math.abs(best - el) ? s : best), stops[0]); }

// The style, shared by both pages; injected once.
export const CAMCTL_CSS = `
  #cam { position:fixed; left:50%; width:calc(var(--b, 56px) * 1.4); height:calc(var(--b, 56px) * 1.4); bottom:max(4px, calc(8px + var(--sab, 0px) - var(--b, 56px) * .2)); transform:translateX(-50%); z-index:4; touch-action:none; }
  #cam .camctl { width:100%; height:100%; display:block; cursor:pointer; }
  #cam .frame { fill:var(--bg); stroke:var(--lav); stroke-width:1; vector-effect:non-scaling-stroke; }
  #cam .cross { fill:none; stroke:var(--lav); stroke-width:1; stroke-opacity:.6; vector-effect:non-scaling-stroke; pointer-events:none; }
  #cam .wedge polygon { fill:transparent; }
  #cam .wedge .glyph { fill:none; stroke:var(--lav); stroke-width:1; vector-effect:non-scaling-stroke; pointer-events:none; }
  #cam .wedge.lit polygon { fill:var(--flag); }
  #cam .wedge.lit .glyph { stroke:var(--bg); }
  #cam .dragging .frame { stroke:var(--flag); }
  #cam .wedge.off .glyph { stroke-opacity:.25; }
`;
