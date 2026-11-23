// Asking before drawing (plan 72, workstream A, bug 2): `placeReason` is the sim's own refusal for a cell of the grid
// being edited, worked out in the client before the ghost is drawn and before a tap is sent, so the outline never
// offers a cell the server would refuse. `allowedBox` is the box of cells the ship's Cockpit allows, drawn as a dashed
// outline round the hull. Both are pure (scripts/placeok-path.mjs holds them to the sim's placePiece, cell by cell).
import { blockOf, blockShape, inBaseArea, sizeReason, shipSizeLimit, isShipCore, STRUCTURE_LAYERS } from "./sim/index.js";

/**
 * Why the sim would refuse `pick` in `cell` of `target`, in the sim's words and in its order (sim/world.ts
 * placePiece), or null where it would lay the frame.
 *   target: the grid edited (main.js editTarget): { kind: "ship" | "structure", pieces, structure, frame: { n } }
 *   cell:   [x, y, z]
 *   pick:   { block, kind }
 *   extra:  pieces sent and not yet echoed (place.js pending); they hold their cells and count toward the ship's size
 * Covered: the grid's edge, a flat piece off the foundation, the wrong grid, a base's area, a taken cell and the
 * Cockpit's size. Left to the server's answer: an unlearned block (the picker does not offer one), a Core swap's cost,
 * the Condenser's atmosphere and a planet's one Extractor.
 */
export function placeReason(target, cell, pick, extra = []) {
  if (!target || !cell) return "OFF THE GRID";
  const block = blockOf(pick.block), kind = blockShape(pick.block, pick.kind), onShip = target.kind === "ship", n = target.cells ?? target.frame.n;
  const [x, y, z] = cell, int = (v, hi) => Number.isInteger(v) && v >= 0 && v < hi;
  if (!int(x, n) || !int(y, n) || !int(z, STRUCTURE_LAYERS)) return "OFF THE GRID";
  if (kind === "flat" && z !== 0) return `A ${block.name.toUpperCase()} SITS ON THE FOUNDATION`;
  if (onShip && block.grid !== "both" && block.grid !== "S") return "NOT ON A SHIP";
  if (!onShip && block.grid === "S") return "ONLY ON A SHIP";
  if (!onShip && target.structure && !inBaseArea(target.structure, x, y)) return "OUTSIDE THE BASE'S AREA";
  const pieces = extra.length ? [...target.pieces, ...extra.filter((q) => !target.pieces.some((p) => p.id === q.id))] : target.pieces;
  if (pieces.some((q) => q.x === x && q.y === y && q.z === z)) return "CELL TAKEN";
  return onShip ? sizeReason(pieces, { x, y, z }, block.id) : null;
}

/** The welded Cockpit of a ship's pieces, or null. */
export const cockpitOf = (pieces) => pieces.find((q) => q.welded && isShipCore(q.block)) ?? null;

/**
 * The cells a ship's Cockpit allows a piece in (sim sizeReason), as inclusive ranges { x: [lo, hi], y, z } on a grid
 * `n` cells a side, or null for a hull with no welded Cockpit (nothing is refused for size). On each axis the hull may
 * span the Cockpit's limit (width on y, length on x, height on z), so a hull narrower than the limit may grow either
 * way and the range is wider than the limit by the room left; a hull that fills its limit has a box of exactly the
 * limit's size, and one already past it keeps its own span.
 */
export function allowedBox(pieces, n) {
  const core = cockpitOf(pieces); if (!core) return null;
  const [w, l, h] = shipSizeLimit(core.block);
  const range = (k, limit, cells) => {
    const lo = Math.min(...pieces.map((q) => q[k])), hi = Math.max(...pieces.map((q) => q[k]));
    return hi - lo + 1 >= limit ? [lo, hi] : [Math.max(0, hi - limit + 1), Math.min(cells - 1, lo + limit - 1)];
  };
  return { x: range("x", l, n), y: range("y", w, n), z: range("z", h, STRUCTURE_LAYERS), limit: [w, l, h], core: core.block };
}
/** Whether a cell lies in a box of allowedBox (true with no box). */
export const inBox = (box, [x, y, z]) => !box || (x >= box.x[0] && x <= box.x[1] && y >= box.y[0] && y <= box.y[1] && z >= box.z[0] && z <= box.z[1]);
/** A box's size as the Cockpit's limit is written: [width (y), length (x), height (z)]. */
export const boxSize = (box) => [box.y[1] - box.y[0] + 1, box.x[1] - box.x[0] + 1, box.z[1] - box.z[0] + 1];
