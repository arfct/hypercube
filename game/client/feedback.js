// Revision, the feedback sheet: a screenshot of the game, comments pinned on it or a message, filed as an
// issue in arfct/exo-space through Artifact's feedback relay. client/revision/ holds arfct/revision's
// client files, copied unchanged. The sheet is imported with the page, not on first use, because the
// GitHub sign-in popup lands back on the game's own URL and the module reads the token from it on load.
import { domToCanvas } from "modern-screenshot";
import "./revision/feedback.js";

const RELAY = "https://feedback.artifact.com";

const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

/**
 * The screen as a PNG: the map's own pixels, then the interface over them. The map is a WebGL canvas
 * whose buffer is empty outside its frame, so view.snapshot() draws it again and copies it.
 */
async function capture(view, sheet) {
  const map = view.snapshot(), scale = map.width / innerWidth;
  const ui = await domToCanvas(document.documentElement, {
    scale, width: innerWidth, height: innerHeight,
    filter: (n) => n !== sheet && n !== view.renderer.domElement && n.nodeName !== "SCRIPT",
    // The page's own background would cover the map.
    onCloneEachNode: (n) => { if (n.nodeName === "BODY" || n.nodeName === "HTML") n.style.background = "transparent"; },
    // The copy writes an auto margin as 0 (margin-inline last, so that is the one to set), which moves the right-aligned regions (index.html) to the left.
    onCloneNode: (root) => { for (const b of root.querySelectorAll("#ship .ui-box, #toast .ui-box")) b.style.marginInline = "auto 0px"; },
  }).catch((e) => { console.warn("feedback: the interface was not captured", e); return null; });
  if (ui) map.getContext("2d").drawImage(ui, 0, 0, map.width, map.height);
  return new Promise((r) => map.toBlob(r, "image/png"));
}

/** Mounts the sheet. Returns { open, element }; Alt+Shift+F opens it too, with whatever is on screen in the shot. */
export function createFeedback({ view }) {
  const sheet = document.createElement("artifact-feedback");
  sheet.setAttribute("product", "exo-space");
  sheet.setAttribute("relay", RELAY);
  sheet.capture = () => capture(view, sheet);
  sheet.meta = () => ({ build: __BUILD_SHA__, route: location.pathname });
  // What is typed or tapped in the sheet is not the game's: its keys and the page's double-tap block listen above.
  // keyup passes, so a key held as the sheet opened is still let go.
  for (const t of ["keydown", "pointerdown", "touchmove", "touchend", "dblclick"]) sheet.addEventListener(t, (e) => e.stopPropagation());
  document.body.append(sheet);
  addEventListener("keydown", (e) => {
    if (e.code !== "KeyF" || !e.altKey || !e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    // A modal (Settings, the gate) makes the rest of the page inert, the sheet with it, and keeps Tab and Escape.
    if (!sheet.inert) sheet.open();
  });
  return {
    element: sheet,
    // From the menu's row: a frame later, so the menu has closed and is not in the shot.
    async open() { await nextFrame(); await nextFrame(); await sheet.open(); },
  };
}
