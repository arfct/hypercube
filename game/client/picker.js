// The piece picker: a row of the last five pieces used (kind, profile, low side and colour as one
// unit), most recent first, each a rendered thumbnail (render/thumbs.js), plus a drawer button
// that opens the full set as a panel: the layer buttons, the colours, every kind by profile and
// low side, and the objects (the landing pad). Choosing in the drawer picks it and puts it at the
// head of the recent five, which persist in localStorage. Thumbnails are drawn from the current
// compass view with the low side turned as the world will place it, so what you see is what you
// get (plan 21). Shared by the map's Edit tool and the standalone builder.
import { C } from "./render/palette.js";
import { renderThumb } from "./render/thumbs.js";
import { compassAzimuth } from "./render/camera.js";

export const KINDS = ["cube", "slope", "corner", "inner"], PROFILES = ["straight", "convex", "concave"], DIRS = ["N", "E", "S", "W"];
export const OBJECTS = [["pad", "Landing pad"]];
export const COLORS = [[C.LAV, "Lavender"], [C.CYAN, "Cyan"], [C.PEACH, "Peach"], [C.PINK, "Pink"]];
export const LAYERS = 3;
export const RECENT_MAX = 5;
const DEFAULT_RECENT = [{ kind: "cube", profile: "straight", dir: "E", color: C.LAV }, { kind: "slope", profile: "straight", dir: "E", color: C.LAV }, { kind: "corner", profile: "straight", dir: "E", color: C.LAV }, { kind: "inner", profile: "straight", dir: "E", color: C.LAV }, { kind: "pad", profile: "straight", dir: "E", color: C.LAV }];

// The picker's low side is relative to the camera: E is the side toward the right of the screen in
// the N view, and a quarter turn of the view turns the stored side with it, so a piece placed
// "toward the camera" lands toward the camera from any azimuth.
export function rotateDir(d, quarters) { const i = DIRS.indexOf(d); return i < 0 ? d : DIRS[(((i + quarters) % 4) + 4) % 4]; }
// Corners take two low sides; the chosen compass point names the first and the next clockwise.
export function pieceDir(kind, d) { return kind === "cube" || kind === "pad" ? "" : kind === "slope" ? d : { N: "NE", E: "SE", S: "SW", W: "NW" }[d]; }
// The dir stored for a pick under the given compass view.
export function placedDir(kind, d, view) { return pieceDir(kind, rotateDir(d, view)); }
const hasSides = (kind) => kind === "slope" || kind === "corner" || kind === "inner";

const piece = (kind, profile, dir, color, view) => ({ kind: kind === "cube" ? "box" : kind, dir: placedDir(kind, dir, view), profile, x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color });
const layerGlyph = (lit) => [0, 1, 2].map((z) => ({ kind: "box", x: 0, y: 0, z: z * 0.55, w: 1, d: 1, h: 0.18, color: z === lit ? C.FLAG : C.DIM, frame: z !== lit }));
const unitKey = (u) => `${u.kind}|${hasSides(u.kind) ? u.profile : "straight"}|${hasSides(u.kind) ? u.dir : "E"}|${u.color}`;
const unitName = (u) => (u.kind === "pad" ? "Landing pad" : u.kind === "cube" ? "Cube" : `${u.kind[0].toUpperCase() + u.kind.slice(1)}, ${u.profile}, low side ${u.dir}`) + `, ${COLORS.find(([c]) => c === u.color)?.[1] ?? u.color}`;

export function createPicker(container, drawer, pick, { onChange, storageKey = "exo.recent" } = {}) {
  let recent = loadRecent();
  function loadRecent() {
    try { const r = JSON.parse(localStorage.getItem(storageKey)); if (Array.isArray(r) && r.length) return r.filter((u) => u && typeof u.kind === "string").slice(0, RECENT_MAX); } catch {}
    return DEFAULT_RECENT.slice();
  }
  function remember(u) {
    const unit = { kind: u.kind, profile: u.profile, dir: u.dir, color: u.color }, key = unitKey(unit);
    recent = [unit, ...recent.filter((r) => unitKey(r) !== key)].slice(0, RECENT_MAX);
    localStorage.setItem(storageKey, JSON.stringify(recent));
  }
  const az = () => compassAzimuth(pick.view || 0);
  const current = () => ({ kind: pick.kind, profile: pick.profile, dir: pick.dir, color: pick.color });

  // The row: the recent five and the drawer button.
  const rowButtons = [];
  const drawerButton = document.createElement("button");
  drawerButton.type = "button"; drawerButton.id = "btnDrawer"; drawerButton.className = "ib"; drawerButton.title = "All pieces"; drawerButton.setAttribute("aria-label", "All pieces"); drawerButton.setAttribute("aria-expanded", "false");
  drawerButton.innerHTML = '<span class="ms">apps</span>';
  function buildRow() {
    container.innerHTML = ""; rowButtons.length = 0;
    for (const u of recent) {
      const b = thumbButton(() => { Object.assign(pick, u); remember(u); refresh(); onChange?.("piece", u); });
      b.dataset.unit = unitKey(u); container.append(b); rowButtons.push({ b, u });
    }
    container.append(drawerButton);
  }
  function thumbButton(onClick) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pk";
    const img = document.createElement("img"); img.alt = ""; img.draggable = false; b.append(img);
    b.addEventListener("click", onClick);
    return b;
  }

  // The drawer: layers, colours, every kind by profile and low side, the objects.
  let drawerOpen = false, drawerBuilt = false;
  const drawerItems = [];
  function section(title) { const s = document.createElement("div"); s.className = "sec"; const h = document.createElement("span"); h.className = "h"; h.textContent = title; s.append(h); drawer.append(s); return s; }
  function buildDrawer() {
    drawer.innerHTML = ""; drawerItems.length = 0;
    const layers = section("Layer");
    for (const z of [0, 1, 2]) { const b = thumbButton(() => { pick.layer = z; refresh(); onChange?.("layer", z); }); b.title = `Layer ${z + 1}`; layers.append(b); drawerItems.push({ b, thumb: () => renderThumb(layerGlyph(z), { centre: { x: 0.5, y: 0.5, z: 0.65 }, halfH: 1.25, az: az() }), on: () => pick.layer === z }); }
    const colours = section("Colour");
    for (const [c, name] of COLORS) { const b = thumbButton(() => { pick.color = c; remember(current()); refresh(); onChange?.("color", c); }); b.title = name; colours.append(b); drawerItems.push({ b, thumb: () => renderThumb([piece(pick.kind, pick.profile, pick.dir, c, pick.view)], { az: az() }), on: () => pick.color === c }); }
    const choose = (kind, profile, dir) => () => { pick.kind = kind; pick.profile = profile; pick.dir = dir; remember(current()); refresh(); setDrawer(false); onChange?.("piece", current()); };
    const cube = section("Cube");
    { const b = thumbButton(choose("cube", "straight", "E")); b.title = "Cube"; cube.append(b); drawerItems.push({ b, thumb: () => renderThumb([piece("cube", "straight", "E", pick.color, pick.view)], { az: az() }), on: () => pick.kind === "cube" }); }
    for (const kind of KINDS.filter(hasSides)) {
      const sec = section(kind[0].toUpperCase() + kind.slice(1));
      for (const profile of PROFILES) {
        const row = document.createElement("span"); row.className = "prow"; sec.append(row);
        for (const dir of DIRS) { const b = thumbButton(choose(kind, profile, dir)); b.title = `${kind}, ${profile}, low side ${dir}`; row.append(b); drawerItems.push({ b, thumb: () => renderThumb([piece(kind, profile, dir, pick.color, pick.view)], { az: az() }), on: () => pick.kind === kind && pick.profile === profile && pick.dir === dir }); }
      }
    }
    const objects = section("Objects");
    for (const [kind, name] of OBJECTS) { const b = thumbButton(choose(kind, "straight", "E")); b.title = name; objects.append(b); drawerItems.push({ b, thumb: () => renderThumb([piece(kind, "straight", "E", pick.color, pick.view)], { az: az() }), on: () => pick.kind === kind }); }
    drawerBuilt = true;
  }
  function setDrawer(on) {
    drawerOpen = on; drawer.hidden = !on; drawerButton.classList.toggle("on", on); drawerButton.setAttribute("aria-expanded", String(on));
    if (on) { if (!drawerBuilt) buildDrawer(); refreshDrawer(); }
    onChange?.("drawer", on);
  }
  drawerButton.addEventListener("click", () => setDrawer(!drawerOpen));

  function refreshRow() {
    const key = unitKey(current());
    for (const { b, u } of rowButtons) { b.querySelector("img").src = renderThumb([piece(u.kind, u.profile, u.dir, u.color, pick.view)], { az: az() }); b.classList.toggle("on", unitKey(u) === key); b.title = unitName(u); b.setAttribute("aria-label", unitName(u)); }
  }
  function refreshDrawer() { if (!drawerOpen) return; for (const it of drawerItems) { it.b.querySelector("img").src = it.thumb(); it.b.classList.toggle("on", it.on()); } }
  // Redraws the row (and the drawer when open); call after a pick or a turn of the view.
  function refresh() {
    if (!rowButtons.length || rowButtons.length !== recent.length || rowButtons.some(({ u }, i) => u !== recent[i])) buildRow();
    refreshRow(); refreshDrawer();
  }
  buildRow(); refresh();
  return { refresh, setDrawer, get drawerOpen() { return drawerOpen; }, get recent() { return recent.slice(); }, remember: (u) => { remember(u); refresh(); } };
}
