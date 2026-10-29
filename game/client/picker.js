// The piece picker: a row of the last five pieces used (kind, profile, low side and colour as one
// unit), most recent first, each a rendered thumbnail (render/thumbs.js), plus a drawer button
// that opens the full set as a panel: the layer buttons, the colours, the kinds (one thumbnail
// each, drawn with the current profile and low side) and every block of the catalog (plan 47) by
// its symbol, greyed with the reason when locked or short of its cost. Under the
// row, two controls: the profile (one thumbnail per profile, a slope drawn in it) and the
// orientation (a rotate button that steps the low side N, E, S, W; a flip where a kind has one).
// Placing a piece puts it at the head of the recent five, which persist in localStorage.
// Thumbnails are drawn from the current compass view with the low side turned as the world will
// place it, so what you see is what you get (plan 21). Shared by the map's Edit tool and the
// standalone builder.
import { C } from "./render/palette.js";
import { renderThumb } from "./render/thumbs.js";
import { compassAzimuth } from "./render/camera.js";
import { BLOCKS } from "./sim/catalog.js";

// The kinds are armor's shapes; a functional block has its own (plan 47).
export const KINDS = ["cube", "slope", "corner", "inner"], PROFILES = ["straight", "convex", "concave"], DIRS = ["N", "E", "S", "W"];
const blockById = new Map(BLOCKS.map((b) => [b.id, b]));
const shapeKind = (block, kind) => { const s = blockById.get(block)?.shape ?? "any"; return s === "any" ? (kind === "flat" ? "cube" : kind) : s; };
export const COLORS = [[C.LAV, "Lavender"], [C.CYAN, "Cyan"], [C.PEACH, "Peach"], [C.PINK, "Pink"]];
// Kinds with a flip (a second orientation the rotation cannot reach); none of the height-field pieces has one yet.
export const FLIPS = [];
export const LAYERS = 3;
export const RECENT_MAX = 5;
const KIND_NAMES = { cube: "Cube", slope: "Slope", corner: "Corner", inner: "Inner corner", flat: "Flat" };
const DEFAULT_RECENT = [{ kind: "cube", profile: "straight", dir: "E", color: C.LAV, block: "armor" }, { kind: "slope", profile: "straight", dir: "E", color: C.LAV, block: "armor" }, { kind: "corner", profile: "straight", dir: "E", color: C.LAV, block: "armor" }, { kind: "inner", profile: "straight", dir: "E", color: C.LAV, block: "armor" }, { kind: "flat", profile: "straight", dir: "E", color: C.LAV, block: "pad" }];
// A unit stored before blocks: a pad or extractor kind becomes that block, flat; anything else armor.
const upgradeUnit = (u) => (u.kind === "pad" || u.kind === "extractor" ? { ...u, kind: "flat", block: u.kind } : blockById.has(u.block) ? u : { ...u, block: "armor" });

// The picker's low side is relative to the camera: E is the side toward the right of the screen in
// the N view, and a quarter turn of the view turns the stored side with it, so a piece placed
// "toward the camera" lands toward the camera from any azimuth.
export function rotateDir(d, quarters) { const i = DIRS.indexOf(d); return i < 0 ? d : DIRS[(((i + quarters) % 4) + 4) % 4]; }
// Corners take two low sides; the chosen compass point names the first and the next clockwise.
export function pieceDir(kind, d) { return !hasSides(kind) ? "" : kind === "slope" ? d : { N: "NE", E: "SE", S: "SW", W: "NW" }[d]; }
// The dir stored for a pick under the given compass view.
export function placedDir(kind, d, view) { return pieceDir(kind, rotateDir(d, view)); }
export const hasSides = (kind) => kind === "slope" || kind === "corner" || kind === "inner";

// A flat block draws as the pad's outline, an extractor's in cyan whatever the picked colour.
const piece = (kind, profile, dir, color, view, block) => ({ kind: kind === "cube" ? "box" : kind === "flat" ? "pad" : kind, dir: placedDir(kind, dir, view), profile, x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color: block === "extractor" ? C.CYAN : color });
const layerGlyph = (lit) => [0, 1, 2].map((z) => ({ kind: "box", x: 0, y: 0, z: z * 0.55, w: 1, d: 1, h: 0.18, color: z === lit ? C.FLAG : C.DIM, frame: z !== lit }));
const unitKey = (u) => `${u.block}|${u.kind}|${hasSides(u.kind) ? u.profile : "straight"}|${hasSides(u.kind) ? u.dir : "E"}|${u.color}`;
const unitName = (u) => `${blockById.get(u.block)?.name ?? "Light armor"}, ` + (hasSides(u.kind) ? `${KIND_NAMES[u.kind]}, ${u.profile}, low side ${u.dir}` : KIND_NAMES[u.kind] || u.kind) + `, ${COLORS.find(([c]) => c === u.color)?.[1] ?? u.color}`;

// blockState(id) -> { reason, locked }: why a block is greyed (locked ones cannot be picked);
// onRefused(reason) shows it on a tap, as the action bar's toast does.
export function createPicker(container, drawer, pick, { onChange, storageKey = "exo.recent", controls = null, blockState = () => ({ reason: null, locked: false }), onRefused = () => {} } = {}) {
  pick.block ??= "armor";
  let recent = loadRecent();
  function loadRecent() {
    try { const r = JSON.parse(localStorage.getItem(storageKey)); if (Array.isArray(r) && r.length) return r.filter((u) => u && typeof u.kind === "string").map(upgradeUnit).slice(0, RECENT_MAX); } catch {}
    return DEFAULT_RECENT.slice();
  }
  function remember(u = current()) {
    const unit = { kind: u.kind, profile: u.profile, dir: u.dir, color: u.color, block: u.block ?? "armor" }, key = unitKey(unit);
    recent = [unit, ...recent.filter((r) => unitKey(r) !== key)].slice(0, RECENT_MAX);
    localStorage.setItem(storageKey, JSON.stringify(recent));
  }
  const az = () => compassAzimuth(pick.view || 0);
  const current = () => ({ kind: pick.kind, profile: pick.profile, dir: pick.dir, color: pick.color, block: pick.block });
  const thumbOf = (kind, profile, dir, color = pick.color, block = pick.block) => renderThumb([piece(kind, profile, dir, color, pick.view, block)], { az: az() });

  // The row: the recent five and the drawer button.
  const rowButtons = [];
  const drawerButton = document.createElement("button");
  drawerButton.type = "button"; drawerButton.id = "btnDrawer"; drawerButton.className = "ib"; drawerButton.title = "All pieces"; drawerButton.setAttribute("aria-label", "All pieces"); drawerButton.setAttribute("aria-expanded", "false");
  drawerButton.innerHTML = '<span class="ms">apps</span>';
  function buildRow() {
    container.innerHTML = ""; rowButtons.length = 0;
    for (const u of recent) {
      const b = thumbButton(() => { const st = blockState(u.block); if (st.reason) onRefused(st.reason); if (st.locked) return; Object.assign(pick, u); refresh(); onChange?.("piece", u); });
      const glyph = blockById.get(u.block)?.symbol;
      if (glyph) { const g = document.createElement("span"); g.className = "glyph badge"; g.textContent = glyph; b.append(g); }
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

  // The drawer: layers, colours, the kinds (armor's shapes), the blocks.
  let drawerOpen = false, drawerBuilt = false;
  const drawerItems = [];
  function section(title) { const s = document.createElement("div"); s.className = "sec"; const h = document.createElement("span"); h.className = "h"; h.textContent = title; s.append(h); drawer.append(s); return s; }
  function buildDrawer() {
    drawer.innerHTML = ""; drawerItems.length = 0;
    const layers = section("Layer");
    for (const z of [0, 1, 2]) { const b = thumbButton(() => { pick.layer = z; refresh(); onChange?.("layer", z); }); b.title = `Layer ${z + 1}`; layers.append(b); drawerItems.push({ b, thumb: () => renderThumb(layerGlyph(z), { centre: { x: 0.5, y: 0.5, z: 0.65 }, halfH: 1.25, az: az() }), on: () => pick.layer === z }); }
    const colours = section("Colour");
    for (const [c, name] of COLORS) { const b = thumbButton(() => { pick.color = c; refresh(); onChange?.("color", c); }); b.title = name; colours.append(b); drawerItems.push({ b, thumb: () => thumbOf(pick.kind, pick.profile, pick.dir, c), on: () => pick.color === c }); }
    const choose = (kind, block) => () => {
      if (block) { const st = blockState(block); if (st.reason) onRefused(st.reason); if (st.locked) return; }
      const b = block ?? (blockById.get(pick.block)?.shape === "any" ? pick.block : "armor");
      pick.block = b; pick.kind = shapeKind(b, kind ?? pick.kind);
      remember(); refresh(); setDrawer(false); onChange?.("piece", current());
    };
    const kinds = section("Kind");
    for (const kind of KINDS) { const b = thumbButton(choose(kind, null)); b.title = KIND_NAMES[kind]; b.dataset.kind = kind; kinds.append(b); drawerItems.push({ b, thumb: () => thumbOf(kind, pick.profile, pick.dir, pick.color, "armor"), on: () => pick.kind === kind && blockById.get(pick.block)?.shape === "any" }); }
    const blocks = section("Blocks");
    for (const block of BLOCKS) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "blk"; b.dataset.block = block.id;
      if (block.symbol) { const g = document.createElement("span"); g.className = "glyph"; g.textContent = block.symbol; b.append(g); }
      else { const img = document.createElement("img"); img.alt = ""; img.draggable = false; b.append(img); }
      const name = document.createElement("span"); name.className = "nm"; name.textContent = block.name; b.append(name);
      b.addEventListener("click", choose(null, block.id));
      blocks.append(b);
      drawerItems.push({ b, block: block.id, thumb: block.symbol ? null : () => thumbOf(shapeKind(block.id, "cube"), "straight", "E", pick.color, block.id), on: () => pick.block === block.id });
    }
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
    for (const { b, u } of rowButtons) { b.querySelector("img").src = thumbOf(u.kind, u.profile, u.dir, u.color, u.block); b.classList.toggle("on", unitKey(u) === key); const st = blockState(u.block); b.classList.toggle("off", !!st.reason); b.title = unitName(u) + (st.reason ? `: ${st.reason}` : ""); b.setAttribute("aria-label", b.title); }
  }
  function refreshDrawer() {
    if (!drawerOpen) return;
    for (const it of drawerItems) { const img = it.b.querySelector("img"); if (img && it.thumb) img.src = it.thumb(); it.b.classList.toggle("on", it.on()); }
    refreshBlocks();
  }
  // The greying alone, cheap enough to run every frame while the drawer is open.
  function refreshBlocks() {
    for (const it of drawerItems) {
      if (!it.block) continue;
      const st = blockState(it.block), name = blockById.get(it.block).name, title = st.reason ? `${name}: ${st.reason}` : name;
      it.b.classList.toggle("off", !!st.reason); it.b.classList.toggle("locked", st.locked);
      if (it.b.title !== title) { it.b.title = title; it.b.setAttribute("aria-label", title); }
    }
  }
  // Redraws the row and the controls (and the drawer when open); call after a pick or a turn of the view.
  function refresh() {
    if (!rowButtons.length || rowButtons.length !== recent.length || rowButtons.some(({ u }, i) => u !== recent[i])) buildRow();
    refreshRow(); refreshControls(); refreshDrawer();
  }
  buildControls(); buildRow(); refresh();
  return { refresh, refreshBlocks: () => { if (drawerOpen) refreshBlocks(); }, setDrawer, stepProfile, rotate, flip, canFlip: () => FLIPS.includes(pick.kind), get drawerOpen() { return drawerOpen; }, get recent() { return recent.slice(); }, remember: (u) => { remember(u); refresh(); } };
}
