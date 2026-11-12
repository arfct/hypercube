// The layouts scripts/ui-path.mjs checks, each with fixture data modelled on the game's own
// surfaces. A case is { name, build(cols) => { g, hits?(cell, coarse) => [{ id, x, y, w, h }] } }.
import { regionGrid, itemMark, tilesOf } from "../../client/ui/region.js";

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
    build: (cols) => regionGrid(["HOW TO PLAY", "", "DRAG TO STEER. THE SHIP THRUSTS WHERE YOU POINT.", "PINCH OR SCROLL TO ZOOM."], { frame: true, left: true, wrap: true }, cols),
  },
].map((c) => ({ ...c, build: (cols) => c.build(cols) ?? { g: { toString: () => "" } } }));
