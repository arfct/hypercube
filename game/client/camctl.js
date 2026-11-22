// The camera control (plan 20, redrawn by plan 71, decision 7b): a three-axis gizmo as 3D editors have, with three
// buttons round it. The gizmo draws the world's axes as the camera sees them: E (east, +x), N (north, -y) and
// Z (up), a lettered ball on each positive end and a ring on each negative one, nearer ends over farther. A drag on
// it rotates (horizontal) and tilts (vertical) freely with the finger, and the release snaps to the nearest quarter
// turn and the nearest fixed elevation. A tap on its left or right side turns the view a quarter, bringing the ball
// on that side round to the front; a tap on its top or bottom tilts one stop. Zoom in (+) sits on its right, zoom
// out (-) on its left, and the compass above it, whose needle turns with the view and which turns the view back to
// north on a tap. Drawn in the page's style: lines of one font pixel, a part lit chartreuse while pressed. Shared by
// the map and the standalone builder; the caller owns the camera and the snapping.
const DRAG_SLOP_PX = 8;
// Degrees of azimuth or elevation per CSS pixel of drag: a quarter turn in about a control's width.
export const DEG_PER_PX = 1;
// The azimuth of the north view (compass 0, render/camera.js compassAzimuth): the compass needle stands upright there.
export const NORTH_AZIMUTH = 45;

const RAD = Math.PI / 180;
// Where the world's axes land on the screen for a camera at azimuth az and elevation el (degrees, game
// coordinates as render/camera.js takes them): for each of e (+x), n (-y) and z (up), [right, down, toward], each
// -1 to 1; `toward` is positive for an end on the camera's side. Agrees with the rig's projection
// (scripts/check-compass.mjs holds the two together).
export function axisEnds(az, el) {
  const a = az * RAD, l = el * RAD, ca = Math.cos(a), sa = Math.sin(a), cl = Math.cos(l), sl = Math.sin(l);
  // right = (sa, -ca, 0); up = (-ca sl, -sa sl, cl); toward the camera = (ca cl, sa cl, sl).
  return { e: [sa, ca * sl, ca * cl], n: [ca, -sa * sl, -sa * cl], z: [0, -cl, sl] };
}
// The compass needle's angle in degrees, clockwise on screen, -180 to 180: 0 at the north view, and the needle
// turns as the ground under the camera does (a quarter turn of the view right is a quarter turn of the needle left).
export function needleAngle(az) { const d = (((NORTH_AZIMUTH - az) % 360) + 540) % 360 - 180; return d === -180 ? 180 : d; }
// What a tap at (x, y) from the gizmo's centre (right, down) does: a quarter turn to that side, or a tilt stop up or down.
export function tapAct(x, y) { return Math.abs(x) >= Math.abs(y) ? { rotate: x < 0 ? -1 : 1 } : { tilt: y < 0 ? 1 : -1 }; }

const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
const AXES = [["e", "E"], ["n", "N"], ["z", "Z"]], REACH = 34, BALL = 12, RING = 7;

// handlers: rotate(quarters), tilt(dir: 1 up, -1 down), dragStart(), drag({ dAz, dEl }), dragEnd({ dAz, dEl }),
// rotateRefused(reason); pose() returns the camera's { az, el } now, read each frame; and, each optional and each
// drawing its button: zoomIn(), zoomOut(), north().
export function createCameraControl(container, handlers) {
  const button = (cls, label, title, ...kids) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = `cc ${cls}`; b.setAttribute("aria-label", label); b.title = title;
    b.append(el("svg", { viewBox: "-22 -22 44 44", "aria-hidden": "true" }, el("circle", { r: 13.5, class: "ring" }), ...kids));
    container.append(b);
    return b;
  };
  const needle = el("g", { class: "needle" }, el("path", { d: "M0,-10 L4,0 L-4,0 Z", class: "npole" }), el("path", { d: "M-4,0 L0,10 L4,0", class: "spole" }));
  const buttons = {
    north: handlers.north ? button("north", "Turn the view to north", "Compass: turn the view back to north", el("path", { d: "M0,-17.5 L0,-13.5", class: "tick" }), needle) : null,
    zoomOut: handlers.zoomOut ? button("zout", "Zoom out", "Zoom out (- or [)", el("path", { d: "M-6,0 L6,0", class: "sign" })) : null,
    zoomIn: handlers.zoomIn ? button("zin", "Zoom in", "Zoom in (= or ])", el("path", { d: "M-6,0 L6,0 M0,-6 L0,6", class: "sign" })) : null,
  };
  buttons.north?.addEventListener("click", () => { if (!rotateOn) handlers.rotateRefused?.(rotateReason); else handlers.north(); });
  buttons.zoomOut?.addEventListener("click", () => handlers.zoomOut());
  buttons.zoomIn?.addEventListener("click", () => handlers.zoomIn());

  // The gizmo: a disc that shows under the pointer and while pressed, then the six axis ends, redrawn back to front.
  const svg = el("svg", { viewBox: "-50 -50 100 100", class: "camctl", role: "group" });
  const disc = el("circle", { r: 47, class: "disc" }), ends = el("g", { class: "ends" });
  svg.append(disc, ends);
  const parts = [];
  for (const [key, letter] of AXES) {
    const line = el("line", { x1: 0, y1: 0, class: `ax ${key}` }), ball = el("circle", { r: BALL, class: `ball ${key}` }), text = el("text", { class: "lt", "text-anchor": "middle", "dominant-baseline": "central" });
    text.textContent = letter;
    parts.push({ key, sign: 1, g: el("g", { class: `end pos ${key}` }, line, ball, text), line, ball, text });
    const ring = el("circle", { r: RING, class: `ball neg ${key}` });
    parts.push({ key, sign: -1, g: el("g", { class: `end neg ${key}` }, ring), ball: ring });
  }
  container.append(svg);

  let shown = "";
  function draw(az, elev) {
    const key = `${az.toFixed(1)}|${elev.toFixed(1)}`;
    if (key === shown) return;
    shown = key;
    const at = axisEnds(az, elev);
    for (const p of parts) {
      const [x, y, d] = at[p.key].map((v) => v * p.sign);
      p.depth = d;
      p.ball.setAttribute("cx", (x * REACH).toFixed(1)); p.ball.setAttribute("cy", (y * REACH).toFixed(1));
      if (p.line) { p.line.setAttribute("x2", (x * REACH).toFixed(1)); p.line.setAttribute("y2", (y * REACH).toFixed(1)); p.text.setAttribute("x", (x * REACH).toFixed(1)); p.text.setAttribute("y", (y * REACH).toFixed(1)); }
      // An end that points away from the camera is drawn dimmer, as the far side of a thing is.
      p.g.classList.toggle("far", d < -0.05);
    }
    ends.replaceChildren(...[...parts].sort((a, b) => a.depth - b.depth).map((p) => p.g));
    needle.setAttribute("transform", `rotate(${needleAngle(az).toFixed(1)})`);
    buttons.north?.classList.toggle("home", Math.abs(needleAngle(az)) < 0.5);
  }
  draw(NORTH_AZIMUTH, 30);
  if (handlers.pose && typeof requestAnimationFrame === "function") {
    const frame = () => { const p = handlers.pose(); if (p && Number.isFinite(p.az) && Number.isFinite(p.el)) draw(p.az, p.el); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }

  let press = null;
  svg.addEventListener("pointerdown", (e) => {
    if (press) return;
    e.preventDefault(); svg.setPointerCapture(e.pointerId);
    const r = svg.getBoundingClientRect();
    press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, at: [e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)], dragging: false };
    svg.classList.add("lit");
  });
  // A drag down raises the camera (the view tips toward overhead), as if pulling the scene toward you;
  // the taps and the stick keep their own sense.
  const delta = (e) => ({ dAz: (e.clientX - press.x0) * DEG_PER_PX, dEl: (e.clientY - press.y0) * DEG_PER_PX });
  svg.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.dragging) {
      if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < DRAG_SLOP_PX) return;
      press.dragging = true; svg.classList.remove("lit"); svg.classList.add("dragging");
      handlers.dragStart?.();
    }
    handlers.drag?.(delta(e));
  });
  const end = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press, d = delta(e); press = null;
    svg.classList.remove("lit", "dragging");
    if (p.dragging) { handlers.dragEnd?.(d); return; }
    if (e.type !== "pointerup") return;
    const act = tapAct(p.at[0], p.at[1]);
    if (act.rotate && !rotateOn) { handlers.rotateRefused?.(rotateReason); return; }
    if (act.rotate) handlers.rotate?.(act.rotate); else handlers.tilt?.(act.tilt);
  };
  svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
  // The turn can be greyed with a reason (the galaxy level has no rotation); a tap that would turn then reports the reason.
  let rotateOn = true, rotateReason = "";
  function setRotate(on, reason = "") {
    rotateOn = on; rotateReason = reason;
    svg.classList.toggle("noturn", !on);
    if (buttons.north) { buttons.north.classList.toggle("grey", !on); buttons.north.setAttribute("aria-disabled", String(!on)); }
    svg.setAttribute("aria-label", on ? "Camera: drag to rotate and tilt" : `Camera: drag to tilt (${reason})`);
  }
  setRotate(true);
  // A zoom button is greyed with its reason where the zoom path ends; it stays a button, and the caller's handler says why.
  function setZoom(reasons) {
    for (const [b, reason, label] of [[buttons.zoomIn, reasons.in, "Zoom in (= or ])"], [buttons.zoomOut, reasons.out, "Zoom out (- or [)"]]) {
      if (!b) continue;
      b.classList.toggle("grey", !!reason); b.setAttribute("aria-disabled", String(!!reason));
      const tip = reason ? `${label}: ${reason}` : label;
      if (b.dataset.tip !== undefined) b.dataset.tip = tip; else b.title = tip;
    }
  }
  // The control sits under `anchor` (the top-right readout) and follows that box's height as its lines come and go.
  function below(anchor, gap = 8) {
    const place = () => {
      const r = anchor.hidden ? null : (anchor.querySelector("canvas") ?? anchor).getBoundingClientRect(), c = container.getBoundingClientRect(), under = r && r.height && r.right > c.left && r.left < c.right;
      container.style.setProperty("--cam-top", `${Math.round(under ? r.bottom + gap : gap)}px`);
    };
    if (typeof ResizeObserver === "function") new ResizeObserver(place).observe(anchor);
    // The readout's canvas is made and sized after its box is, which the box's own size does not show.
    if (typeof MutationObserver === "function") new MutationObserver(place).observe(anchor, { childList: true, subtree: true, attributes: true, attributeFilter: ["width", "height", "style", "hidden"] });
    addEventListener("resize", place); place();
    return place;
  }
  return { svg, buttons, handlers, setRotate, setZoom, below, draw };
}

// The fixed elevations the control snaps to; below is only offered in building modes.
export function snapElevation(el, stops) { return stops.reduce((best, s) => (Math.abs(s - el) < Math.abs(best - el) ? s : best), stops[0]); }

// The style, shared by both pages; injected once. The control is a corner cluster at the top right, apart from the
// bar: the compass over the gizmo, the zoom buttons at its sides, each button a 44 px target with a 28 px ring drawn in it.
export const CAMCTL_CSS = `
  #cam { --g:80px; --s:var(--font-px, 1px); position:fixed; right:calc(6px + var(--sar, 0px)); top:var(--cam-top, calc(8px + var(--sat, 0px))); display:grid; grid-template-columns:44px var(--g) 44px; grid-template-rows:44px var(--g); align-items:center; justify-items:center; z-index:4; touch-action:none; user-select:none; -webkit-user-select:none; }
  #cam .cc { grid-row:2; width:44px; height:44px; min-width:44px; padding:0; border:0; border-radius:0; background:none; color:var(--lav); cursor:pointer; display:block; }
  #cam .cc.north { grid-row:1; grid-column:2; }
  #cam .cc.zout { grid-column:1; }
  #cam .cc.zin { grid-column:3; }
  #cam .cc svg { width:44px; height:44px; display:block; overflow:visible; pointer-events:none; }
  #cam .cc .ring { fill:var(--bg); fill-opacity:.7; stroke:var(--lav); stroke-width:var(--s); vector-effect:non-scaling-stroke; }
  #cam .cc .sign, #cam .cc .tick, #cam .cc .spole { fill:none; stroke:var(--lav); stroke-width:var(--s); vector-effect:non-scaling-stroke; }
  #cam .cc .npole { fill:var(--peach); stroke:var(--peach); stroke-width:var(--s); vector-effect:non-scaling-stroke; }
  #cam .cc .tick { stroke:var(--peach); }
  #cam .cc:hover .ring, #cam .cc:focus-visible .ring { stroke:var(--flag); }
  #cam .cc:active .ring { fill:var(--flag); fill-opacity:1; stroke:var(--flag); }
  #cam .cc:active .sign, #cam .cc:active .spole { stroke:var(--bg); }
  #cam .cc.grey { opacity:.35; }
  #cam .camctl { grid-row:2; grid-column:2; width:var(--g); height:var(--g); display:block; cursor:grab; overflow:visible; }
  #cam .camctl.dragging { cursor:grabbing; }
  #cam .disc { fill:var(--bg); fill-opacity:.45; stroke:var(--lav); stroke-opacity:0; stroke-width:var(--s); vector-effect:non-scaling-stroke; }
  #cam .camctl:hover .disc { stroke-opacity:.6; }
  #cam .camctl.lit .disc, #cam .camctl.dragging .disc { stroke:var(--flag); stroke-opacity:1; }
  #cam .end { pointer-events:none; }
  #cam .ax, #cam .ball { stroke-width:var(--s); vector-effect:non-scaling-stroke; }
  #cam .e { --ax:var(--cyan); } #cam .n { --ax:var(--peach); } #cam .z { --ax:var(--lav); }
  #cam .ax, #cam .ball.neg { stroke:var(--ax); }
  #cam .pos .ball { fill:var(--ax); stroke:var(--ax); }
  #cam .ball.neg { fill:var(--bg); }
  #cam .lt { fill:var(--bg); font-family:inherit; font-size:15px; letter-spacing:0; }
  #cam .end.far { opacity:.55; }
  #cam .camctl.noturn .end.e, #cam .camctl.noturn .end.n { opacity:.25; }
`;
