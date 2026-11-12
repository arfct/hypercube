// The layouts scripts/ui-path.mjs checks, each with fixture data modelled on the game's own
// surfaces. A case is { name, build(cols) => { g, hits?(cell, coarse) => [{ id, x, y, w, h }] } }.
import { domHitRects } from "@arfct/system-ascii";
import { regionGrid, itemMark, tilesOf } from "../../client/ui/region.js";
import { menuGrid } from "../../client/ui/menus.js";
import { FACE } from "../../client/ui/theme.js";

// Hit rects as renderDOM lays them out at a scale, DPR 2, a coarse pointer (44 px minimum).
const hitsOf = (g) => (c) => domHitRects(g, FACE, c.w / 7, { dpr: 2, min: 44 });
const menu = (items, o = {}) => (cols) => {
  const { g } = menuGrid(items, { minCols: Math.min(28, cols), maxCols: cols, ...o, ...(o.minCols === 0 ? { minCols: 0 } : {}) });
  return { g, hits: hitsOf(g) };
};
const row = (id, label, o = {}) => ({ kind: "row", id, label, ...o });

// A region as the renderer gets it: tile cells cleared (the tiles are laid over them).
const tiled = (laid) => {
  if (laid) tilesOf(laid.g);
  return laid;
};

export const cases = [
  {
    name: "region/console-left",
    build: (cols) => tiled(regionGrid(["SECTOR: KEPLER-22", `CARGO: 12 ${itemMark("Coal")} COAL`, "FUEL: ▌▌▌▌▌▌▌▌ 80%", "A LINE LONG ENOUGH TO BE CLIPPED WHEN THE PHONE HAS ONLY FORTY-FOUR COLUMNS"], { align: "left" }, cols)),
  },
  {
    name: "region/ship-right",
    build: (cols) => regionGrid(["SHIP: RUNABOUT", "HULL: 100%", "SPEED: 0.0"], { align: "right" }, cols),
  },
  {
    name: "region/away-wrapped",
    build: (cols) => regionGrid(["WHILE YOU WERE AWAY THE EXTRACTOR ON KEPLER-22 B FILLED ITS HOPPER AND STOPPED", "THE DRONE DELIVERED 40 IRON"], { align: "left", wrap: true, fg: "dim" }, cols),
  },
  {
    name: "region/tip-framed",
    build: (cols) => regionGrid(["INVENTORY: CARGO, THE BASE IN REACH AND ITS MACHINES (I)"], { frame: true, wrap: true }, Math.min(cols, 36)),
  },
  {
    name: "region/howto-sheet",
    build: (cols) => regionGrid(["DRAG TO STEER. THE SHIP THRUSTS WHERE YOU POINT.", "PINCH OR SCROLL TO ZOOM."], { frame: true, left: true, wrap: true, title: "HOW TO PLAY", close: { id: "close", label: "CLOSE" } }, cols),
  },
  {
    name: "menu/more",
    build: menu([
      row("a0", "Collect", { icon: "front_loader" }),
      row("a1", "Ship status", { icon: "dns" }),
      { kind: "sep" },
      row("r0", "Inventory", { icon: "inventory_2", key: "I" }),
      row("r1", "Build window", { icon: "apps", key: "K" }),
      row("r2", "Checklist", { icon: "checklist", key: "J" }),
      row("r3", "Settings", { icon: "settings" }),
    ], { state: { hover: "r1", focus: "r3" } }),
  },
  {
    name: "menu/view",
    build: menu([
      row("l0", "Galaxy", { icon: "hub", grey: true, line2: "Launch thrusters Mk2 to leave the system" }),
      row("l1", "Planetary orbit", { icon: "explore", grey: true, line2: "Needs a sensor" }),
      row("l2", "Planetary surface", { icon: "landscape", on: true, sub: true }),
      row("l3", "Ship", { icon: "rocket" }),
      { kind: "sep" },
      { kind: "chips", items: [{ id: "zo", label: "Zoom out", icon: "zoom_out" }, { id: "zi", label: "Zoom in", icon: "zoom_in", grey: true }] },
    ]),
  },
  {
    name: "menu/jobs",
    build: menu([
      { kind: "kv", label: "Jobs at Olm depot", value: "0 done", head: true },
      { kind: "sep" },
      row("j0", "Bring 6 ceramic", { icon: "local_shipping", value: "Pays 1 tungsten ingot", grey: true }),
      row("j1", "Bring 6 glass", { icon: "local_shipping", value: "Pays 2 iron ingot" }),
      { kind: "note", text: "The next job is posted soon, when a depot has room for one" },
    ]),
  },
  {
    name: "menu/computer",
    build: menu([
      { kind: "kv", label: "Olm depot", value: "Base", head: true },
      row("n0", "Name", { icon: "edit", input: 20 }),
      { kind: "kv", label: "You", value: "owner" },
      row("o0", "Open to all", { icon: "lock", value: "off" }),
      { kind: "sep" },
      { kind: "note", text: "No machines" },
      { kind: "sep" },
    ]),
  },
  {
    name: "dialog/settings",
    build: menu([
      { kind: "heading", text: "Steering" },
      row("s0", "Turn: rotate, up thrusts", { icon: "radio_button_checked", on: true }),
      row("s1", "Direct: thrust where pressed", { icon: "radio_button_unchecked" }),
      { kind: "heading", text: "Sound" },
      { kind: "ctl", label: "Sound", icon: "volume_up", range: "v0", value: "50", num: 50 },
      { kind: "ctl", label: "Ambience", icon: "waves", range: "v1", value: "0", num: 0 },
      { kind: "heading", text: "Display" },
      { kind: "ctl", label: "Size", icon: "format_size", value: "100%", buttons: [{ id: "dec", icon: "remove", label: "Smaller text" }, { id: "inc", icon: "add", label: "Larger text" }] },
      { kind: "ctl", label: "MCP", icon: "smart_toy", text: "https://exo.example/mcp", buttons: [{ id: "cp", icon: "content_copy", label: "Copy MCP address" }] },
      { kind: "kv", label: "Connected", value: "none" },
    ], { title: "Settings", close: { id: "close", label: "Close" } }),
  },
  {
    // Trade: the close on the title bar, a note left in the foot.
    name: "dialog/trade",
    build: menu([
      { kind: "kv", label: "Olm depot", value: "Trade", head: true },
      { kind: "sep" },
      row("t0", "Sell 6 glass", { icon: "swap_horiz", value: "2 iron ingot" }),
      row("t1", "Buy 1 tungsten ingot", { icon: "swap_horiz", value: "6 ceramic", grey: true }),
      { kind: "note", text: "Cargo 12 of 40" },
    ], { close: { id: "close", label: "Close" }, state: { hover: "close" } }),
  },
  {
    name: "dialog/halt",
    build: menu([{ kind: "note", text: "World full", tone: "selected" }, { kind: "note", text: "Try again in a moment" }, { kind: "button", id: "retry", label: "Retry" }], { minCols: 0 }),
  },
].map((c) => ({ ...c, build: (cols) => c.build(cols) ?? { g: { toString: () => "" } } }));
