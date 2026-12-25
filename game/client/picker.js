// The build row and the build window (plan 58). While editing, one row sits above the base toolbar: the Select
// tool, the window button, then the last five pieces used (kind, profile, low side and colour as one unit) with the
// current one first, each a rendered thumbnail (render/thumbs.js). Colour (a sphere in the current colour) and
// Orientation (a rotate button that steps the low side N, E, S, W) stack above the row; they hide while the window
// is open. The window is one panel: the tab's rows above, the tabs along the bottom as icons with no labels, the All
// switch and Data in its head. Structure shows the Light, Heavy and Titanium switch, the cube as its own row and the
// slope, corner and inner corner grid in every miter; every other tab is a list whose rows say what a block provides
// and what it takes to build (each cost with what is held, plan 71), or, for a block not yet learned, its price, a
// riddle and Research. Materials and the ladder are the Guide window's (client/guidewin.js, plan 71, Decision 3),
// which draws its rows with this file's blockRowEl and itemRowEl.
// What a tab lists is client/buildmenu.js; this file draws it and handles the taps.
// Plan 59: in the game the head starts with the target switch, Base and Ship, which says what is
// built (model().target); with no base in reach the Base side lists one row, Place base here.
// Placing or picking a piece puts it at the head of the recent five, which persist in localStorage. Thumbnails are
// drawn from the current compass view with the low side turned as the world will place it, so what you see is what
// you get (plan 21). Shared by the map's Edit tool and the standalone builder.
import { C } from "./render/palette.js";
import { renderThumb } from "./render/thumbs.js";
import { compassAzimuth } from "./render/camera.js";
import { BLOCKS } from "./sim/catalog.js";
import { upItems as upKnown } from "./catalog.js";
import { veil, itemName } from "./names.js";
import { hoverLine } from "./lore.js";
import { blockParts } from "./render/blockmodels.js";
import { ALL_KEY, STRUCTURE_MATERIALS, structureView, tabRows, visibleTabs, costText, costParts, dataText, guideTab, guideTabs } from "./buildmenu.js";
import { yawOrient, turnInView, fitOrient, canTip, tiltOf, yawOf, validOrient, dirOfOrient, TILT_NAMES } from "./sim/orient.js";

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
const SHAPE_KINDS = ["slope", "corner", "inner"];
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
// The pick's orientation (plan 42, sim/orient.ts) is relative to the camera as its low side is: the
// orientation it takes when placed from the N view. Placed from view q it is turned q quarters about the
// vertical, so a piece tipped away from the camera lands tipped away from it from any azimuth. A pick stored
// before orientations reads as its low side, upright.
export const DEFAULT_ORIENT = 1;
export function pickOrient(p) { return validOrient(p.orient) ? p.orient : Math.max(0, DIRS.indexOf(p.dir)); }
/** The orientation a pick of this block and kind is placed with from compass view `view`: 0 without sides, upright for a block that does not tip. */
export function placedOrient(kind, block, orient, view) { return hasSides(kind) ? yawOrient(fitOrient(block, kind, orient), view) : 0; }
/** The model fields (dir, tilt) the renderer takes for an orientation. */
export function orientModel(kind, orient) { return { dir: dirOfOrient(kind, orient), tilt: tiltOf(orient) }; }
// The pick turns in the N view's frame (sim/orient.ts, turnInView), since it is stored as placed from there.
export const turnPick = (orient, axis, n) => turnInView(orient, axis, n, 0);
const tipName = (o) => (tiltOf(o) ? `, top ${TILT_NAMES[tiltOf(o)]}` : "");

// A flat block draws as the pad's outline, an extractor's in cyan whatever the picked colour.
const piece = (kind, profile, orient, color, view, block) => ({ kind: kind === "cube" ? "box" : kind === "flat" ? "pad" : kind, ...orientModel(kind, placedOrient(kind, block, orient, view)), profile, x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color: block === "extractor" ? C.CYAN : color });
const unitKey = (u) => `${u.block}|${u.kind}|${hasSides(u.kind) ? u.profile : "straight"}|${hasSides(u.kind) ? fitOrient(u.block, u.kind, pickOrient(u)) : 1}|${u.color}`;
const colourName = (c) => COLORS.find(([k]) => k === c)?.[1] ?? c;
const unitName = (u) => `${blockById.get(u.block)?.name ?? "Light armor"}, ` + (hasSides(u.kind) ? `${KIND_NAMES[u.kind]}, ${u.profile}, low side ${u.dir}${tipName(fitOrient(u.block, u.kind, pickOrient(u)))}` : KIND_NAMES[u.kind] || u.kind) + `, ${colourName(u.color)}`;
const up = (s) => String(s).toUpperCase();

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function icon(name) { return el("span", "ms", name); }
function sphere(colour) { const s = el("span", "sph"); s.style.setProperty("--c", colour); return s; }

// ---- rows, shared by the build window and the Guide window (client/guidewin.js) ----
// A row's action button on its right (amended 2026-11-15, in place of tap instructions): Research, Scan, Go. Greyed
// with its reason in the title when it may not run; a press on a greyed one toasts the reason (the handler's).
export function actButton(label, iconName, reason, onPress, data = {}) {
  const a = el("button", `bw-act${reason ? " grey" : ""}`); a.type = "button";
  for (const [k, v] of Object.entries(data)) a.dataset[k] = v;
  a.title = reason ? `${label}: ${reason}` : label; a.setAttribute("aria-disabled", String(!!reason));
  a.append(icon(iconName), el("span", "t", label));
  a.addEventListener("click", (e) => { e.stopPropagation(); onPress(); });
  // Enter and Space press this button, not the row under it; every other key (Escape, K) goes on to the page.
  a.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); });
  return a;
}
// A row that is pressed as a whole holds buttons, so it is a div with the button role rather than a button.
export function pressRow(cls, onPress) {
  const r = el("div", cls); r.setAttribute("role", "button"); r.tabIndex = 0;
  r.addEventListener("click", onPress);
  r.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPress(); } });
  return r;
}
// A cost line (plan 71): each item with what is held and what is wanted, `STONE 1/3 · GLASS 0/2`, a short one in
// chartreuse; `parts` is buildmenu.js costParts. With no parts (the standalone builder holds nothing) the plain cost.
// Running text of a row: an item the crew has not found is written in the phonemic script (plan 71, workstream E,
// client/names.js), a found one in capitals as before.
const upItems = (text) => upKnown(veil(text));
export function costEl(cost, parts = null, suffix = "") {
  if (!parts) return el("span", "cost", upItems(costText(cost)) + suffix);
  const c = el("span", "cost");
  parts.forEach((p, i) => { if (i) c.append(" · "); const s = el("span", p.short ? "part short" : "part", `${itemName(p.name)} ${p.have.toLocaleString("en-US")}/${p.want.toLocaleString("en-US")}`); s.dataset.item = p.name; c.append(s); });
  if (suffix) c.append(suffix);
  return c;
}
/**
 * A block's row (buildmenu.js blockRow): its thumbnail, its name and state, what it provides and its cost with what
 * is held; unlearned, its price, its riddle and Research. o: { thumb (the image's src), on (the current pick),
 * onPress() (the row), learnable (Research may run now), onResearch() }.
 */
export function blockRowEl(r, { thumb = "", on = false, onPress = () => {}, learnable = false, onResearch = onPress } = {}) {
  const b = pressRow(`bw-row ${r.status}${on ? " on" : ""}`, onPress); b.dataset.block = r.id; b.title = `${hoverLine(r.name, r.lore ?? r.hint)}${r.reason && r.status !== "learn" ? `: ${r.reason}` : ""}`;
  const img = document.createElement("img"); img.alt = ""; img.draggable = false; img.src = thumb; b.append(img);
  const text = el("span", "tx"), line1 = el("span", "l1");
  line1.append(el("span", "nm", r.name), el("span", `tag ${r.status}`, r.tag));
  text.append(line1);
  if (r.status === "learn") text.append(el("span", r.next ? "help" : "hint", upItems(r.next ? r.help : r.hint)));
  else if (r.status === "notyet") text.append(el("span", "hint", upItems(r.hint)));
  else { text.append(el("span", "does", upItems(r.does)), costEl(r.cost, r.held ?? null)); if (r.next) text.append(el("span", "help", upItems(r.help))); if (r.lore) text.append(el("span", "lore", upItems(r.lore))); }
  b.append(text);
  if (r.status === "learn") b.append(actButton("Research", "science", learnable ? null : r.reason || "CANNOT BE LEARNED HERE", onResearch, { act: "research" }));
  if (r.next) b.classList.add("next");
  return b;
}
/**
 * An item's row (catalog.js itemRows; amended 2026-11-15): its buttons on the right, Scan then Go, in place of tap
 * instructions. Scan (a researched material with an ore field) has the Material sensor on this face show every field of
 * it here; Go drives to the nearest known bed. A row the guide needs shows its name and its help in chartreuse, found
 * or not; an undiscovered one otherwise shows only its riddle. Plan 71: what is held beside the name, `HELD 12`, and on
 * a row the next step needs with an amount, `1/3`, chartreuse while short. o: { onScan(name), onBed(name) }.
 */
export function itemRowEl(it, { onScan = () => {}, onBed = () => {} } = {}) {
  // Plan 71, workstream E: the three states. Known is the plain name; heard, the name in the phonemic script with its
  // help and Go, the act that resolves it; a riddle, the riddle alone.
  const shown = it.found || it.next || it.state === "heard", veiled = shown && !!it.state && it.state !== "known";
  const r = el("div", `bw-row item${shown ? "" : " learn"}${it.next ? " next" : ""}${veiled ? " heard" : ""}`), tile = el("span", "itile", shown ? it.symbol : "?");
  r.dataset.state = it.state ?? (it.found ? "known" : "riddle");
  r.dataset.item = it.name;
  if (shown) tile.style.background = it.colour;
  const text = el("span", "tx"), l1 = el("span", "l1");
  l1.append(el("span", veiled ? "nm veil" : "nm", shown ? it.label ?? it.name.toUpperCase() : "Undiscovered"));
  if (shown && !it.notYet && it.have != null) {
    const wanted = it.next && it.want != null, c = el("span", `cnt${wanted && it.have < it.want ? " short" : ""}`, wanted ? `${it.have.toLocaleString("en-US")}/${it.want.toLocaleString("en-US")}` : `HELD ${it.have.toLocaleString("en-US")}`);
    c.title = wanted ? `Held ${it.have} of the ${it.want} the next step takes` : `Held: ${it.have}`; l1.append(c);
  }
  l1.append(el("span", "tag", it.next && !it.found ? "NEXT" : veiled ? "HEARD" : it.stage)); text.append(l1);
  if (shown) for (const [i, l] of it.lines.entries()) text.append(el("span", it.next ? "help" : i ? "cost" : "does", upItems(l))); else text.append(el("span", "hint", upItems(it.hint)));
  // The riddle stays on a found row as its dim last line (plan 71, Proposed 11); on a row never met, how the item is
  // come by stands under the riddle (Proposed 9).
  if (shown && it.lore && it.state === "known") { text.append(el("span", "lore", upItems(it.lore))); r.title = hoverLine(it.name, it.lore); }
  if (!shown) for (const l of it.seek ?? []) text.append(el("span", "seek", upItems(l)));
  r.append(tile, text);
  if (it.scan || it.go) {
    const acts = el("span", "bw-acts");
    if (it.scan) acts.append(actButton("Scan", "radar", it.scan.reason, () => onScan(it.name), { scan: it.name }));
    if (it.go) acts.append(actButton("Go", "near_me", it.go.reason, () => onBed(it.name), { go: it.name }));
    r.append(acts);
  }
  return r;
}

/**
 * container: the row (Select, window button, recents). win: the window's element. pick: the shared pick record.
 * opts: onChange(what, value); storageKey; controls (the modifiers' element); blockState(id) -> { reason, locked, learn,
 * hidden } for the grid being edited; onRefused(reason); onLearn(block) (a tap on an unlearned block, plan 56);
 * onTool(tool) (the Select button; omit and it is left out); onModify(what, value) (Colour or Orientation while the
 * Select tool is on, acting on the picked piece); selection() -> the picked piece or null; model() -> { editing, data,
 * unread, held, guide } (omitted in the standalone builder: always editing, no counts, no guide); bindTip(button) (the
 * page's tips).
 * The guide (plan 52 as amended 2026-11-15, sim/goals.ts guideFor) puts a dot on its block's row, its tab and the
 * window button, and its how in chartreuse in place of the riddle.
 */
export function createPicker(container, win, pick, { onChange, storageKey = "exo.recent", controls = null, blockState = () => ({ reason: null, locked: false }), onRefused = () => {}, onLearn = () => {}, onTool = null, onModify = null, selection = () => null, roof = null, model = () => ({ editing: true, data: null }), bindTip = () => {}, onTarget = () => {}, onFound = () => {} } = {}) {
  pick.block ??= "armor";
  let recent = loadRecent();
  function loadRecent() {
    try { const r = JSON.parse(localStorage.getItem(storageKey)); if (Array.isArray(r) && r.length) return r.filter((u) => u && typeof u.kind === "string").map(upgradeUnit).slice(0, RECENT_MAX); } catch {}
    return DEFAULT_RECENT.slice();
  }
  function remember(u = current()) {
    const unit = { kind: u.kind, profile: u.profile, dir: u.dir, orient: pickOrient(u), color: u.color, block: u.block ?? "armor" }, key = unitKey(unit);
    recent = [unit, ...recent.filter((r) => unitKey(r) !== key)].slice(0, RECENT_MAX);
    localStorage.setItem(storageKey, JSON.stringify(recent));
  }
  const az = () => compassAzimuth(pick.view || 0);
  pick.orient = pickOrient(pick); pick.dir = DIRS[yawOf(pick.orient)];
  const current = () => ({ kind: pick.kind, profile: pick.profile, dir: pick.dir, orient: pick.orient, color: pick.color, block: pick.block });
  const thumbOf = (kind, profile, orient, color = pick.color, block = pick.block) => renderThumb(blockParts(block, piece(kind, profile, orient, color, pick.view, block)), { az: az() });
  const selecting = () => pick.tool === "select";

  // ---- the row: Select, the window button, then the recents with the current piece first ----
  const selectButton = el("button", "ib"), winButton = el("button", "ib");
  selectButton.type = "button"; selectButton.id = "btnSelect"; selectButton.title = "Select (pick a placed piece)"; selectButton.setAttribute("aria-label", "Select"); selectButton.append(icon("arrow_selector_tool"));
  winButton.type = "button"; winButton.id = "btnWindow"; winButton.title = "Build window: every block, by tab"; winButton.setAttribute("aria-label", "Build window"); winButton.setAttribute("aria-expanded", "false"); winButton.append(icon("apps"));
  selectButton.hidden = !onTool;
  selectButton.addEventListener("click", () => onTool?.(selecting() ? "build" : "select"));
  winButton.addEventListener("click", () => setWindow(!winOpen));
  bindTip(selectButton); bindTip(winButton);
  // Build mode says so, and how to leave (plan 71): two short lines over the row's first buttons, hidden while the
  // window is open. A finger has no Escape; it leaves by the Edit button.
  const modeHint = el("div", "pk-mode"); modeHint.id = "buildHint"; modeHint.hidden = true;
  const fine = () => !matchMedia("(pointer: coarse)").matches;
  modeHint.append(el("span", "a", "Build mode"), el("span", "b", ""));
  document.body.append(modeHint);
  function placeHint() {
    const show = !container.hidden && !winOpen && !!model().editing;
    modeHint.hidden = !show; if (!show) return;
    modeHint.querySelector(".b").textContent = fine() ? "Esc leaves" : "Edit leaves";
    const r = container.getBoundingClientRect(); if (!r.height) return;
    modeHint.style.left = `${Math.round(selectButton.hidden ? winButton.getBoundingClientRect().left : selectButton.getBoundingClientRect().left)}px`; modeHint.style.top = `${Math.round(r.top - modeHint.offsetHeight)}px`;
  }
  let hintQueued = false;
  const queueHint = () => { if (hintQueued) return; hintQueued = true; requestAnimationFrame(() => { hintQueued = false; placeHint(); }); };
  addEventListener("resize", queueHint);
  new MutationObserver(queueHint).observe(container, { attributes: true, attributeFilter: ["hidden", "style"] });
  const rowButtons = [];
  let rowKey = "";
  // The current piece, then the recents without its twin, five in all.
  const shown = () => { const cur = current(), key = unitKey(cur); return [cur, ...recent.filter((r) => unitKey(r) !== key)].slice(0, RECENT_MAX); };
  function buildRow(units) {
    container.innerHTML = ""; rowButtons.length = 0;
    container.append(selectButton, winButton, el("span", "sep"));
    units.forEach((u, i) => {
      const b = thumbButton(() => {
        // With the Select tool on, a tile takes the build tool back: the current one too (plan 71: a block laid once leaves Select on).
        if (i === 0) { if (selecting()) onTool?.("build"); return; }
        const st = blockState(u.block); if (st.reason) onRefused(st.reason); if (st.locked) return;
        if (selecting()) onTool?.("build");
        Object.assign(pick, u); pick.orient = pickOrient(u); remember(u); setWindow(false); refresh(); onChange?.("piece", u);
      });
      if (i === 0) swipeTile(b);
      b.dataset.unit = unitKey(u); container.append(b); rowButtons.push({ b, u });
    });
  }
  // The current piece's tile is plan 42's preview tile: a swipe across it turns the pick (or the picked
  // piece), left or right for yaw and up or down for pitch, a quarter per 32 px. The axis is the swipe's
  // dominant one over its first 12 px, held to the end, so a diagonal turns about one axis only.
  function swipeTile(b) {
    b.classList.add("swipe");
    let start = null, axis = null, done = 0;
    b.addEventListener("pointerdown", (e) => { start = { x: e.clientX, y: e.clientY, id: e.pointerId }; axis = null; done = 0; try { b.setPointerCapture(e.pointerId); } catch {} });
    b.addEventListener("pointermove", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!axis) { if (Math.hypot(dx, dy) < 12) return; axis = Math.abs(dx) >= Math.abs(dy) ? "yaw" : "pitch"; }
      // Right is D (the front to the screen's right), up is W (the top away from the camera).
      const steps = Math.trunc((axis === "yaw" ? dx : -dy) / 32);
      while (done !== steps) { const s = Math.sign(steps - done); turn(axis, axis === "yaw" ? -s : s); done += s; }
    });
    const end = () => { start = null; };
    b.addEventListener("pointerup", end); b.addEventListener("pointercancel", end);
  }
  function thumbButton(onClick) {
    const b = el("button", "pk"); b.type = "button";
    const img = document.createElement("img"); img.alt = ""; img.draggable = false; b.append(img);
    b.addEventListener("click", onClick);
    return b;
  }
  function refreshRow() {
    // The current tile is kept through a turn (its key without the orientation), so a swipe on it is not cut off.
    const units = shown(), key = units.map((u, i) => (i ? unitKey(u) : unitKey({ ...u, orient: 1 }))).join(",");
    if (key !== rowKey || !rowButtons.length) { rowKey = key; buildRow(units); }
    selectButton.classList.toggle("on", selecting()); selectButton.setAttribute("aria-pressed", String(selecting()));
    rowButtons.forEach((r, i) => {
      // The current tile is kept through a turn, so its unit is the pick's now, not the one it was built with.
      if (i === 0) r.u = units[0];
      const { b, u } = r;
      b.querySelector("img").src = thumbOf(u.kind, u.profile, pickOrient(u), u.color, u.block);
      b.classList.toggle("on", i === 0 && !selecting()); b.classList.toggle("cur", i === 0);
      const st = blockState(u.block); b.hidden = !!st.hidden; b.classList.toggle("off", !!st.reason); b.title = unitName(u) + (i === 0 ? " (current)" : "") + (st.reason ? `: ${st.reason}` : ""); b.setAttribute("aria-label", b.title);
    });
  }

  // ---- the modifiers above the row: Colour (a sphere) and Orientation (rotate, the low side lettered) ----
  let colourButton = null, rotateButton = null, pitchButton = null, rollButton = null, flipButton = null, dirTag = null;
  const pop = el("div", "pop"); pop.hidden = true; pop.setAttribute("role", "menu"); document.body.append(pop);
  let popFor = null;
  function closePop() { pop.hidden = true; if (popFor) popFor.classList.remove("open"); popFor = null; }
  function openPop(button, items) {
    if (popFor === button) { closePop(); return; }
    closePop(); pop.innerHTML = "";
    for (const it of items) {
      const b = thumbButton(() => { it.pick(); closePop(); }); b.title = it.title; b.setAttribute("aria-label", it.title); b.setAttribute("role", "menuitem");
      b.querySelector("img").replaceWith(sphere(it.colour)); b.classList.toggle("on", it.on());
      pop.append(b);
    }
    pop.hidden = false; popFor = button; button.classList.add("open");
    const r = button.getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - 8 - w, r.right + 6))}px`; pop.style.bottom = `${innerHeight - r.bottom}px`;
    if (r.right + 6 + w > innerWidth - 8) { pop.style.left = `${Math.max(8, r.left + r.width / 2 - w / 2)}px`; pop.style.bottom = `${innerHeight - r.top + 6}px`; }
  }
  addEventListener("pointerdown", (e) => { if (popFor && !pop.contains(e.target) && !popFor.contains(e.target)) closePop(); });
  const shownColour = () => (selecting() ? selection()?.color ?? pick.color : pick.color);
  const setColour = (c) => { if (selecting()) { onModify?.("color", c); refresh(); return; } pick.color = c; refresh(); onChange?.("color", c); };
  const colourItems = () => COLORS.map(([c, name]) => ({ title: name, colour: c, on: () => shownColour() === c, pick: () => setColour(c) }));
  function buildControls() {
    if (!controls) return;
    controls.innerHTML = "";
    colourButton = el("button", "ib"); colourButton.type = "button"; colourButton.id = "btnColour"; colourButton.setAttribute("aria-haspopup", "menu");
    colourButton.addEventListener("click", () => openPop(colourButton, colourItems()));
    rotateButton = el("button", "ib"); rotateButton.type = "button"; rotateButton.id = "btnRotate";
    rotateButton.append(icon("360"), el("span", "dirtag"));
    dirTag = rotateButton.querySelector(".dirtag");
    rotateButton.addEventListener("click", () => rotate(1));
    // Pitch (plan 42, the touch control): the top tips away from the camera, as W.
    pitchButton = el("button", "ib"); pitchButton.type = "button"; pitchButton.id = "btnPitch";
    pitchButton.append(icon("3d_rotation"));
    pitchButton.addEventListener("click", () => turn("pitch", 1));
    // Roll: the top tips to the screen's right, as D.
    rollButton = el("button", "ib"); rollButton.type = "button"; rollButton.id = "btnRoll";
    rollButton.append(icon("rotate_90_degrees_cw"));
    rollButton.addEventListener("click", () => turn("roll", 1));
    flipButton = el("button", "ib"); flipButton.type = "button"; flipButton.id = "btnFlip"; flipButton.title = "Flip (F)"; flipButton.setAttribute("aria-label", "Flip"); flipButton.append(icon("swap_horiz"));
    flipButton.addEventListener("click", flip);
    controls.append(colourButton, rotateButton, pitchButton, rollButton, flipButton);
    bindTip(colourButton); bindTip(rotateButton); bindTip(pitchButton); bindTip(rollButton); bindTip(flipButton);
  }
  function setProfile(profile) { if (!hasSides(pick.kind)) return; pick.profile = profile; refresh(); onChange?.("profile", profile); }
  function stepProfile(n) { setProfile(PROFILES[(((PROFILES.indexOf(pick.profile) + n) % PROFILES.length) + PROFILES.length) % PROFILES.length]); }
  // Orientation (plan 42): yaw, pitch or roll of the pick, or with the Select tool on, of the picked piece. A pitch or roll of a
  // block that stays upright is refused with the reason; a cube or a flat piece has nothing to turn.
  function setOrient(o) { pick.orient = o; pick.dir = DIRS[yawOf(o)]; refresh(); onChange?.("dir", pick.dir); }
  function turn(axis, n) {
    if (selecting()) { if (onModify?.("turn", { axis, n })) refresh(); return; }
    if (!hasSides(pick.kind)) return;
    if (axis !== "yaw" && !canTip(pick.block, pick.kind)) { onRefused(`A ${(blockById.get(pick.block)?.name ?? "block").toUpperCase()} STAYS UPRIGHT`); return; }
    setOrient(turnPick(pick.orient, axis, n));
  }
  function rotate(quarters) { turn("yaw", quarters); }
  function resetOrient() { if (selecting()) return; setOrient(DEFAULT_ORIENT); }
  function flip() { if (!FLIPS.includes(pick.kind)) return; pick.flip = !pick.flip; refresh(); onChange?.("flip", pick.flip); }
  function refreshControls() {
    if (!controls) return;
    const sel = selecting() ? selection() : null, sides = selecting() ? !!sel && hasSides(sel.kind) : hasSides(pick.kind), dir = selecting() ? sel?.dir : pick.dir;
    colourButton.replaceChildren(sphere(shownColour()));
    colourButton.disabled = selecting() && !sel;
    colourButton.title = `Colour: ${colourName(shownColour())}` + (selecting() ? (sel ? " (recolours the picked piece)" : ": pick a piece first") : ""); colourButton.setAttribute("aria-label", colourButton.title);
    const o = selecting() ? sel && validOrient(sel.orient) ? sel.orient : 0 : fitOrient(pick.block, pick.kind, pick.orient), tips = selecting() ? !!sel && canTip(sel.block, sel.kind) : canTip(pick.block, pick.kind);
    rotateButton.disabled = !sides; dirTag.textContent = sides && dir ? (selecting() ? dir : pick.dir) + (tiltOf(o) ? "\u2195" : "") : "";
    rotateButton.title = sides ? `Turn (Q, E): low side ${selecting() ? dir : pick.dir}${tipName(o)}` + (selecting() ? ", of the picked piece" : "; over a placed piece the keys turn it") : "Turn (Q, E)"; rotateButton.setAttribute("aria-label", rotateButton.title);
    pitchButton.disabled = !tips; pitchButton.hidden = !sides;
    pitchButton.title = tips ? "Pitch (W, S): tip the top away from the camera" + (selecting() ? ", the picked piece" : "") : "Pitch (W, S): armor's slopes and corners only"; pitchButton.setAttribute("aria-label", pitchButton.title);
    rollButton.disabled = !tips; rollButton.hidden = !sides;
    rollButton.title = tips ? "Roll (A, D): tip the top to the screen's right" + (selecting() ? ", the picked piece" : "") : "Roll (A, D): armor's slopes and corners only"; rollButton.setAttribute("aria-label", rollButton.title);
    flipButton.hidden = !FLIPS.includes(pick.kind); flipButton.classList.toggle("on", !!pick.flip);
  }

  // ---- the window ----
  let winOpen = false, tab = "structure", material = "armor", scroll = 0, contentKey = "", lastCheck = 0;
  let allOn = false;
  try { allOn = localStorage.getItem(ALL_KEY) === "1"; } catch {}
  const head = el("div", "bw-head"), allSwitch = el("button", "bw-all"), title = el("span", "bw-title"), dataTag = el("span", "bw-data"), closeButton = el("button", "ib bw-x"), body = el("div", "bw-body"), tabsBar = el("div", "bw-tabs");
  allSwitch.type = "button"; allSwitch.title = "Show all: also list what is not learned or not buildable here";
  closeButton.type = "button"; closeButton.title = "Close"; closeButton.setAttribute("aria-label", "Close"); closeButton.append(icon("close"));
  tabsBar.setAttribute("role", "tablist");
  // The target switch (plan 59): Base and Ship as one radio pair at the left of the head.
  const targetSwitch = el("div", "bw-target"); targetSwitch.setAttribute("role", "radiogroup"); targetSwitch.setAttribute("aria-label", "Build");
  const targetButtons = ["base", "ship"].map((side) => {
    const b = el("button", "tgt", side === "base" ? "Base" : "Ship"); b.type = "button"; b.dataset.side = side; b.setAttribute("role", "radio");
    b.addEventListener("click", () => { if (!b.classList.contains("on")) onTarget(side); });
    targetSwitch.append(b); return b;
  });
  // The window's options (2026-11-15): a menu anchored at the head's top right, under its own button, holding Show all
  // and, while editing, Roof off (roof: { on(), toggle() }, the page's).
  const optButton = el("button", "ib bw-opt"); optButton.type = "button"; optButton.title = "Options"; optButton.setAttribute("aria-label", "Options"); optButton.setAttribute("aria-haspopup", "menu"); optButton.setAttribute("aria-expanded", "false"); optButton.append(icon("more_vert"));
  const optMenu = el("div", "menu right bw-opts"); optMenu.id = "bwOptMenu"; optMenu.setAttribute("role", "menu"); optMenu.hidden = true; document.body.append(optMenu);
  allSwitch.className = "row keep bw-all"; allSwitch.setAttribute("role", "menuitemcheckbox"); allSwitch.replaceChildren(icon("visibility"), el("span", "t", "Show all"), el("span", "v", ""));
  const roofRow = el("button", "row keep bw-roof"); roofRow.type = "button"; roofRow.setAttribute("role", "menuitemcheckbox"); roofRow.append(icon("roofing"), el("span", "t", "Roof off"), el("span", "v", ""));
  roofRow.addEventListener("click", () => { roof?.toggle(); syncOpts(); });
  optMenu.append(allSwitch, roofRow);
  function syncOpts() {
    allSwitch.classList.toggle("on", allOn); allSwitch.setAttribute("aria-checked", String(allOn)); allSwitch.querySelector(".v").textContent = allOn ? "ON" : "OFF";
    const roofOn = !!roof?.on(); roofRow.hidden = !roof || !model().editing; roofRow.classList.toggle("on", roofOn); roofRow.setAttribute("aria-checked", String(roofOn)); roofRow.querySelector(".v").textContent = roofOn ? "ON" : "OFF";
  }
  function placeOpts() {
    const r = optButton.getBoundingClientRect(), w = win.getBoundingClientRect();
    optMenu.style.top = `${Math.round(r.bottom)}px`; optMenu.style.bottom = "auto"; optMenu.style.left = "auto"; optMenu.style.right = `${Math.round(innerWidth - w.right)}px`;
  }
  function setOpts(on) {
    optMenu.hidden = !on; optButton.classList.toggle("on", on); optButton.setAttribute("aria-expanded", String(on));
    if (on) { syncOpts(); placeOpts(); }
  }
  optButton.addEventListener("click", (e) => { e.stopPropagation(); setOpts(optMenu.hidden); });
  addEventListener("pointerdown", (e) => { if (!optMenu.hidden && !optMenu.contains(e.target) && !optButton.contains(e.target)) setOpts(false); }, true);
  bindTip(optButton);
  head.append(targetSwitch, title, dataTag, optButton, closeButton);
  win.hidden = true; win.replaceChildren(head, body, tabsBar);
  allSwitch.addEventListener("click", () => { allOn = !allOn; try { localStorage.setItem(ALL_KEY, allOn ? "1" : "0"); } catch {} scroll = 0; renderWindow(true); syncOpts(); onChange?.("all", allOn); });
  closeButton.addEventListener("click", () => setWindow(false));
  bindTip(closeButton);
  body.addEventListener("scroll", () => { scroll = body.scrollTop; });

  // The tap on a block: an unlearned one is learned (plan 56) wherever the window opened; otherwise outside editing
  // nothing; while editing it becomes the current piece at the head of the recents and the window closes.
  function chooseBlock(id, kind, profile) {
    const st = blockState(id);
    if (st.locked && st.learn) { onLearn(id); return; }
    if (!model().editing) return;
    if (st.reason) onRefused(st.reason);
    if (st.locked) return;
    pick.block = id; pick.kind = shapeKind(id, kind ?? "cube");
    if (profile) pick.profile = profile;
    if (selecting()) onTool?.("build");
    remember(); setWindow(false); refresh(); onChange?.("piece", current());
  }
  const isOn = (r) => pick.block === r.id && !selecting() && !!model().editing;
  const rowEl = (r) => blockRowEl(r, { thumb: thumbOf(shapeKind(r.id, "cube"), "straight", pick.orient, pick.color, r.id), on: isOn(r), onPress: () => chooseBlock(r.id), learnable: !!blockState(r.id).learn });
  function renderStructure(view) {
    const frag = document.createDocumentFragment();
    const sw = el("div", "bw-mats"); sw.setAttribute("role", "radiogroup"); sw.setAttribute("aria-label", "Material");
    for (const m of view.materials) {
      const b = el("button", `mat ${m.status}${view.chosen?.id === m.id ? " on" : ""}`, m.name.replace(" armor", "")); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(view.chosen?.id === m.id));
      b.title = m.name + (m.status === "learn" ? `: ${m.tag}` : "");
      b.addEventListener("click", () => { material = m.id; scroll = 0; renderWindow(true); });
      sw.append(b);
    }
    frag.append(sw);
    const c = view.chosen;
    if (!c) return frag;
    const cube = el("button", `bw-row cube ${c.status}${pick.block === c.id && pick.kind === "cube" && !selecting() && model().editing ? " on" : ""}`); cube.type = "button"; cube.dataset.kind = "cube"; cube.title = `Cube, ${c.name}`;
    const img = document.createElement("img"); img.alt = ""; img.draggable = false; img.src = thumbOf("cube", "straight", pick.orient, pick.color, c.id); cube.append(img);
    const text = el("span", "tx"), l1 = el("span", "l1"); l1.append(el("span", "nm", "Cube"), el("span", `tag ${c.status}`, c.tag)); text.append(l1);
    if (c.status === "learn") text.append(el("span", "hint", upItems(c.hint)));
    else text.append(el("span", "does", upItems(c.does)), costEl(c.cost, c.held ?? null, " each"));
    cube.append(text); cube.addEventListener("click", () => chooseBlock(c.id, "cube"));
    frag.append(cube);
    const grid = el("div", `bw-grid ${c.status}`);
    for (const profile of PROFILES) for (const kind of SHAPE_KINDS) {
      const b = thumbButton(() => chooseBlock(c.id, kind, profile)); b.dataset.kind = kind; b.dataset.profile = profile; b.title = `${KIND_NAMES[kind]}, ${profile}`; b.setAttribute("aria-label", b.title);
      b.querySelector("img").src = thumbOf(kind, profile, pick.orient, pick.color, c.id);
      b.classList.toggle("on", pick.block === c.id && pick.kind === kind && pick.profile === profile && !selecting() && model().editing);
      grid.append(b);
    }
    frag.append(grid);
    return frag;
  }
  // What the window shows now: the visible tabs, the current one, and its rows. Also its change key.
  function content() {
    const m = model(), guide = m.guide ?? null, held = m.held ?? null, tabs = visibleTabs(allOn, blockState, guide);
    if (!tabs.some((t) => t.id === tab)) tab = tabs[0]?.id ?? "structure";
    const view = tab === "structure" ? structureView(allOn, blockState, material, held) : { rows: tabRows(tab, allOn, blockState, guide, held) };
    return { m, tabs, view };
  }
  // The Base side with no base to build: one row that founds one here (plan 59).
  function renderFound(f) {
    const b = el("button", `bw-row found${f.reason ? " short" : ""}${model().guide?.found ? " next" : ""}`); b.type = "button"; b.dataset.act = "found"; b.title = f.reason ? `Place base here: ${f.reason}` : "Place base here";
    b.setAttribute("aria-disabled", String(!!f.reason));
    const tile = el("span", "itile"); tile.append(icon("foundation"));
    const text = el("span", "tx"), l1 = el("span", "l1");
    l1.append(el("span", "nm", "Place base here"), el("span", `tag ${f.reason ? "short" : "known"}`, f.reason ? "CANNOT" : "FREE"));
    text.append(l1, el("span", "does", "Founds a base where your ship is: it starts as a frame and costs nothing."));
    if (f.reason) text.append(el("span", "cost", f.reason));
    b.append(tile, text);
    b.addEventListener("click", () => { if (f.reason) onRefused(f.reason); else onFound(); });
    return b;
  }
  function renderWindow(force = false) {
    if (!winOpen) return;
    const { m, tabs, view } = content(), tg = m.target ?? null;
    const dots = guideTabs(m.guide ?? null);
    const key = JSON.stringify([tab, allOn, material, m.data, m.unread ?? 0, m.editing, tabs.map((t) => t.id), view, tg, [...dots]]);
    if (!force && key === contentKey) return;
    contentKey = key;
    targetSwitch.hidden = !tg;
    for (const b of targetButtons) { const on = !!tg && tg.side === b.dataset.side; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); b.title = b.dataset.side === "base" ? (tg?.baseName ? `Build ${tg.baseName}` : "Place a base here") : `Build ${tg?.shipName ?? "your ship"}`; }
    if (tg && tg.found) {
      title.textContent = "New base"; dataTag.hidden = true; tabsBar.hidden = true;
      body.replaceChildren(renderFound(tg.found)); body.scrollTop = 0;
      return;
    }
    tabsBar.hidden = false;
    syncOpts();
    title.textContent = tabs.find((t) => t.id === tab)?.name ?? ""; dataTag.textContent = m.data != null ? dataText(m.data, m.unread) : ""; dataTag.hidden = m.data == null;
    tabsBar.replaceChildren(...tabs.map((t) => {
      const b = el("button", `ib bw-tab${t.id === tab ? " on" : ""}${dots.has(t.id) ? " guide" : ""}`); b.type = "button"; b.dataset.tab = t.id; b.title = t.name; b.setAttribute("aria-label", t.name); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(t.id === tab)); b.append(icon(t.icon));
      b.addEventListener("click", () => { if (tab !== t.id) { tab = t.id; scroll = 0; renderWindow(true); } }); bindTip(b); return b;
    }));
    if (tab === "structure") body.replaceChildren(renderStructure(view));
    else body.replaceChildren(...(view.rows.length ? view.rows.map(rowEl) : [el("p", "bw-empty", "Nothing here yet.")]));
    body.scrollTop = scroll;
  }
  function setWindow(on, wantTab) {
    on = !!on; const changed = on !== winOpen;
    winOpen = on; win.hidden = !on; winButton.classList.toggle("on", on); winButton.setAttribute("aria-expanded", String(on));
    if (!on) setOpts(false);
    if (on) {
      // Opened without a tab, it opens where the guide points (the dot), else on the current piece's tab.
      const t = wantTab ?? (changed ? guideTab(model().guide ?? null) ?? blockById.get(pick.block)?.tab : null);
      if (t) { tab = t; scroll = 0; }
      if (STRUCTURE_MATERIALS.includes(pick.block)) material = pick.block;
      closePop(); contentKey = ""; renderWindow(true);
    }
    if (controls) controls.hidden = on || !model().editing;
    queueHint();
    if (changed) onChange?.("window", on);
  }
  function refreshWindow() { if (winOpen) renderWindow(true); }

  // Redraws the row, the modifiers and the window (when open); call after a pick or a turn of the view.
  function refresh() { refreshRow(); refreshControls(); refreshWindow(); refreshGuide(); queueHint(); }
  // The window button's dot: there is a next step to guide.
  function refreshGuide() { winButton.classList.toggle("guide", !!model().guide); }
  buildControls(); refresh();
  return {
    refresh,
    // The window's content when the grid or the crew changes under it, a few times a second while it is open.
    refreshBlocks: () => { if (!winOpen) return; const now = performance.now(); if (now - lastCheck > 250) { lastCheck = now; renderWindow(false); } },
    setWindow, openTab: (t) => setWindow(true, t), refreshGuide: () => { refreshGuide(); if (winOpen) renderWindow(false); }, stepProfile, rotate, turn, resetOrient, flip, canFlip: () => FLIPS.includes(pick.kind),
    get windowOpen() { return winOpen; }, get targetShown() { return !targetSwitch.hidden; }, get tab() { return tab; }, get all() { return allOn; },
    setAll: (on) => { allOn = !!on; try { localStorage.setItem(ALL_KEY, allOn ? "1" : "0"); } catch {} renderWindow(true); },
    get recent() { return recent.slice(); }, remember: (u) => { remember(u); refresh(); },
    // A block's thumbnail as the window draws it, for the Guide window's rows.
    thumb: (id) => thumbOf(shapeKind(id, "cube"), "straight", pick.orient, pick.color, id),
  };
}
