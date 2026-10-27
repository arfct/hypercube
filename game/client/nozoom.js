// Page zoom off on phones: the viewport meta is advisory on iOS, so pinch (gesturestart), a
// two-finger touchmove and the double tap are stopped here, and a stray dblclick with them.
// The game's own gestures read pointer events on the canvas, which touch-action:none already covers.
export function disablePageZoom() {
  const stop = (e) => e.preventDefault();
  for (const t of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(t, stop, { passive: false });
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1 || e.scale !== undefined && e.scale !== 1) e.preventDefault(); }, { passive: false });
  let lastTap = 0;
  document.addEventListener("touchend", (e) => {
    const now = performance.now();
    if (now - lastTap < 350) e.preventDefault();
    lastTap = now;
  }, { passive: false });
  document.addEventListener("dblclick", stop, { passive: false });
}
