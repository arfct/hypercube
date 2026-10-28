// The piece picker: a row of the last five pieces used (kind, profile, low side and colour as one
// unit), most recent first, each a rendered thumbnail (render/thumbs.js), plus a drawer button
// that opens the full set as a panel: the layer buttons, the colours, the kinds (one thumbnail
// each, drawn with the current profile and low side) and the objects (the landing pad). Under the
// row, two controls: the profile (one thumbnail per profile, a slope drawn in it) and the
// orientation (a rotate button that steps the low side N, E, S, W; a flip where a kind has one).
// Placing a piece puts it at the head of the recent five, which persist in localStorage.
// Thumbnails are drawn from the current compass view with the low side turned as the world will
// place it, so what you see is what you get (plan 21). Shared by the map's Edit tool and the
// standalone builder.
import { C } from "./render/palette.js";
import { renderThumb } from "./render/thumbs.js";
import { compassAzimuth } from "./render/camera.js";

export const KINDS = ["cube", "slope", "corner", "inner"], PROFILES = ["straight", "convex", "concave"], DIRS = ["N", "E", "S", "W"];
// The objects: the pad, and the Extractor, laid on a structure at a planet for EXTRACTOR_COST from the pool (plan 31).
export const OBJECTS = [["pad", "Landing pad"], ["extractor", "Extractor"]];
export const COLORS = [[C.LAV, "Lavender"], [C.CYAN, "Cyan"], [C.PEACH, "Peach"], [C.PINK, "Pink"]];
// Kinds with a flip (a second orientation the rotation cannot reach); none of the height-field pieces has one yet.
export const FLIPS = [];
export const LAYERS = 3;
export const RECENT_MAX = 5;
const KIND_NAMES = { cube: "Cube", slope: "Slope", corner: "Corner", inner: "Inner corner", pad: "Landing pad", extractor: "Extractor" };
const DEFAULT_RECENT = [{ kind: "cube", profile: "straight", dir: "E", color: C.LAV }, { kind: "slope", profile: "straight", dir: "E", color: C.LAV }, { kind: "corner", profile: "straight", dir: "E", color: C.LAV }, { kind: "inner", profile: "straight", dir: "E", color: C.LAV }, { kind: "pad", profile: "straight", dir: "E", color: C.LAV }];

// The picker's low side is relative to the camera: E is the side toward the right of the screen in
// the N view, and a quarter turn of the view turns the stored side with it, so a piece placed
// "toward the camera" lands toward the camera from any azimuth.
export function rotateDir(d, quarters) { const i = DIRS.indexOf(d); return i < 0 ? d : DIRS[(((i + quarters) % 4) + 4) % 4]; }
// Corners take two low sides; the chosen compass point names the first and the next clockwise.
export function pieceDir(kind, d) { return !hasSides(kind) ? "" : kind === "slope" ? d : { N: "NE", E: "SE", S: "SW", W: "NW" }[d]; }
// The dir stored for a pick under the given compass view.
export function placedDir(kind, d, view) { return pieceDir(kind, rotateDir(d, view)); }
export const hasSides = (kind) => kind === "slope" || kind === "corner" || kind === "inner";

// An extractor's thumbnail is the cyan box the map draws for one, whatever the picked colour.
const piece = (kind, profile, dir, color, view) => ({ kind: kind === "cube" || kind === "extractor" ? "box" : kind, dir: placedDir(kind, dir, view), profile, x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color: kind === "extractor" ? C.CYAN : color });
const layerGlyph = (lit) => [0, 1, 2].map((z) => ({ kind: "box", x: 0, y: 0, z: z * 0.55, w: 1, d: 1, h: 0.18, color: z === lit ? C.FLAG : C.DIM, frame: z !== lit }));
const unitKey = (u) => `${u.kind}|${hasSides(u.kind) ? u.profile : "straight"}|${hasSides(u.kind) ? u.dir : "E"}|${u.color}`;
const unitName = (u) => (hasSides(u.kind) ? `${KIND_NAMES[u.kind]}, ${u.profile}, low side ${u.dir}` : KIND_NAMES[u.kind] || u.kind) + `, ${COLORS.find(([c]) => c === u.color)?.[1] ?? u.color}`;

export function createPicker(container, drawer, pick, { onChange, storageKey = "exo.recent", controls = null } = {}) {
  let recent = loadRecent();
  function loadRecent() {
    try { const r = JSON.parse(localStorage.getItem(storageKey)); if (Array.isArray(r) && r.length) return r.filter((u) => u && typeof u.kind === "string").slice(0, RECENT_MAX); } catch {}
    return DEFAULT_RECENT.slice();
  }
  function remember(u = current()) {
    const unit = { kind: u.kind, profile: u.profile, dir: u.dir, color: u.color }, key = unitKey(unit);
    recent = [unit, ...recent.filter((r) => unitKey(r) !== key)].slice(0, RECENT_MAX);
    localStorage.setItem(storageKey, JSON.stringify(recent));
  }
  const az = () => compassAzimuth(pick.view || 0);
  const current = () => ({ kind: pick.kind, profile: pick.profile, dir: pick.dir, color: pick.color });
  const thumbOf = (kind, profile, dir, color = pick.color) => renderThumb([piece(kind, profile, dir, color, pick.view)], { az: az() });

  // The row: the recent five and the drawer button.
  const rowButtons = [];
  const drawerButton = document.createElement("button");
  drawerButton.type = "button"; drawerButton.id = "btnDrawer"; drawerButton.className = "ib"; drawerButton.title = "All pieces"; drawerButton.setAttribute("aria-label", "All pieces"); drawerButton.setAttribute("aria-expanded", "false");
  drawerButton.innerHTML = '<span class="ms">apps</span>';
  function buildRow() {
    container.innerHTML = ""; rowButtons.length = 0;
    for (const u of recent) {
      const b = thumbButton(() => { Object.assign(pick, u); refresh(); onChange?.("piece", u); });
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

  // The controls under the row: the profile as three slope thumbnails, the orientation as a rotate
  // button (and a flip where the kind has one). Dim for a kind without sides.
  const profileButtons = [];
  let rotateButton = null, flipButton = null, dirTag = null;
  function buildControls() {
    if (!controls) return;
    controls.innerHTML = "";
    const prof = document.createElement("span"); prof.className = "grp"; prof.setAttribute("role", "group"); prof.setAttribute("aria-label", "Profile");
    for (const profile of PROFILES) {
      const b = thumbButton(() => setProfile(profile)); b.title = `Profile: ${profile} ([ and ] step)`; b.setAttribute("aria-label", `Profile ${profile}`);
      prof.append(b); profileButtons.push({ b, profile });
    }
    controls.append(prof);
    const orient = document.createElement("span"); orient.className = "grp"; orient.setAttribute("role", "group"); orient.setAttribute("aria-label", "Orientation");
    rotateButton = document.createElement("button"); rotateButton.type = "button"; rotateButton.id = "btnRotate"; rotateButton.className = "ib";
    rotateButton.innerHTML = '<span class="ms">rotate_right</span><span class="dirtag"></span>';
    dirTag = rotateButton.querySelector(".dirtag");
    rotateButton.addEventListener("click", () => rotate(1));
    orient.append(rotateButton);
    flipButton = document.createElement("button"); flipButton.type = "button"; flipButton.id = "btnFlip"; flipButton.className = "ib"; flipButton.title = "Flip (F)"; flipButton.setAttribute("aria-label", "Flip");
    flipButton.innerHTML = '<span class="ms">swap_horiz</span>';
    flipButton.addEventListener("click", flip);
    orient.append(flipButton);
    controls.append(orient);
  }
  function setProfile(profile) { if (!hasSides(pick.kind)) return; pick.profile = profile; refresh(); onChange?.("profile", profile); }
  function stepProfile(n) { setProfile(PROFILES[(((PROFILES.indexOf(pick.profile) + n) % PROFILES.length) + PROFILES.length) % PROFILES.length]); }
  function rotate(quarters) { if (!hasSides(pick.kind)) return; pick.dir = rotateDir(pick.dir, quarters); refresh(); onChange?.("dir", pick.dir); }
  function flip() { if (!FLIPS.includes(pick.kind)) return; pick.flip = !pick.flip; refresh(); onChange?.("flip", pick.flip); }
  function refreshControls() {
    if (!controls) return;
    const sides = hasSides(pick.kind);
    for (const { b, profile } of profileButtons) { b.querySelector("img").src = thumbOf("slope", profile, sides ? pick.dir : "E"); b.classList.toggle("on", sides && pick.profile === profile); b.disabled = !sides; }
    rotateButton.disabled = !sides; dirTag.textContent = sides ? pick.dir : "";
    rotateButton.title = sides ? `Rotate (R or E; E over a placed piece turns it): low side ${pick.dir}` : "Rotate (R or E)"; rotateButton.setAttribute("aria-label", rotateButton.title);
    flipButton.hidden = !FLIPS.includes(pick.kind); flipButton.classList.toggle("on", !!pick.flip);
  }

  // The drawer: layers, colours, the kinds, the objects.
  let drawerOpen = false, drawerBuilt = false;
  const drawerItems = [];
  function section(title) { const s = document.createElement("div"); s.className = "sec"; const h = document.createElement("span"); h.className = "h"; h.textContent = title; s.append(h); drawer.append(s); return s; }
  function buildDrawer() {
    drawer.innerHTML = ""; drawerItems.length = 0;
    const layers = section("Layer");
    for (const z of [0, 1, 2]) { const b = thumbButton(() => { pick.layer = z; refresh(); onChange?.("layer", z); }); b.title = `Layer ${z + 1}`; layers.append(b); drawerItems.push({ b, thumb: () => renderThumb(layerGlyph(z), { centre: { x: 0.5, y: 0.5, z: 0.65 }, halfH: 1.25, az: az() }), on: () => pick.layer === z }); }
    const colours = section("Colour");
    for (const [c, name] of COLORS) { const b = thumbButton(() => { pick.color = c; refresh(); onChange?.("color", c); }); b.title = name; colours.append(b); drawerItems.push({ b, thumb: () => thumbOf(pick.kind, pick.profile, pick.dir, c), on: () => pick.color === c }); }
    const choose = (kind) => () => { pick.kind = kind; remember(); refresh(); setDrawer(false); onChange?.("piece", current()); };
    const kinds = section("Kind");
    for (const kind of KINDS) { const b = thumbButton(choose(kind)); b.title = KIND_NAMES[kind]; b.dataset.kind = kind; kinds.append(b); drawerItems.push({ b, thumb: () => thumbOf(kind, pick.profile, pick.dir), on: () => pick.kind === kind }); }
    const objects = section("Objects");
    for (const [kind, name] of OBJECTS) { const b = thumbButton(choose(kind)); b.title = name; b.dataset.kind = kind; objects.append(b); drawerItems.push({ b, thumb: () => thumbOf(kind, "straight", "E"), on: () => pick.kind === kind }); }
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
    for (const { b, u } of rowButtons) { b.querySelector("img").src = thumbOf(u.kind, u.profile, u.dir, u.color); b.classList.toggle("on", unitKey(u) === key); b.title = unitName(u); b.setAttribute("aria-label", unitName(u)); }
  }
  function refreshDrawer() { if (!drawerOpen) return; for (const it of drawerItems) { it.b.querySelector("img").src = it.thumb(); it.b.classList.toggle("on", it.on()); } }
  // Redraws the row and the controls (and the drawer when open); call after a pick or a turn of the view.
  function refresh() {
    if (!rowButtons.length || rowButtons.length !== recent.length || rowButtons.some(({ u }, i) => u !== recent[i])) buildRow();
    refreshRow(); refreshControls(); refreshDrawer();
  }
  buildControls(); buildRow(); refresh();
  return { refresh, setDrawer, stepProfile, rotate, flip, canFlip: () => FLIPS.includes(pick.kind), get drawerOpen() { return drawerOpen; }, get recent() { return recent.slice(); }, remember: (u) => { remember(u); refresh(); } };
}
