// Test helper: a ship that flies, for the drivers written before the ground start (plan 22). A new
// ship is a rover on the home planet; flyer() refits it as the FIG. 03 hull with Launch thrusters Mk2 (any reach) and the fuel reserves and
// puts it at rest in space at the sector's rim point (where the hub stood), so a test that then sets
// it holding, on a pad or on a surface starts from a ship that can fly.
import * as S from "../client/sim/index.js";

export function flyer(state, ship) {
  const rim = (state.sectors[ship.sectorIndex] ?? state.sectors[state.galaxy.home]).rim;
  ship.pieces = S.defaultHull(ship.id, "thrusterMk3"); // the top class (plan 36): these drivers predate the reach gates
  ship.items = { Carbon: S.FUEL_RESERVE, Propellant: S.FUEL_RESERVE };
  Object.assign(ship, { surface: null, holding: null, landed: null, pad: null, mode: "drive", speed: 0, x: rim.x, y: rim.y, vx: 0, vy: 0, thrust: 0, order: null, pilot: null, figure: null, launchedAt: -1e9 });
  return ship;
}
export const spawnFlyer = (state, name) => flyer(state, S.spawnShip(state, name));
