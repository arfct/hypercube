// Test helper (plan 72, Decision 2a): a ship's Crucible refines only what something waits on, so a test of
// the Crucible's refining lays an unwelded frame on the ship whose cost asks for the product.
// waitFor(ship, "solar") makes the Crucible want Aluminum ingot and Glass; n lays several.
export function waitFor(ship, block, n = 1) {
  for (let i = 0; i < n; i++) ship.pieces.push({ id: `${ship.id}-wait-${block}-${ship.pieces.length}`, x: 12, y: 12 - i, z: 2, kind: "cube", dir: "", orient: 0, profile: "straight", color: "#b9b4ff", welded: false, by: ship.name, block });
  return ship;
}

// Test helper (issue #274): a refiner takes a raw only from an inventory whose process switch for it is on.
// allow(owner, "Clay") turns it on for a ship's cargo or a base's pool.
export function allow(owner, ...raws) { owner.process = [...new Set([...(owner.process ?? []), ...raws])]; return owner; }
