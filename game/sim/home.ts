// The ground start (plan 22, The ground start): there is no hub. Every player begins as a rover
// (a Cockpit with the Crucible, one Cargo and two Wheels, no Thruster) at one landing site on the world's
// home planet, a terran planet of the home sector picked from the seed. The rover drives and cannot
// fly; welding a Thruster and carrying Carbon is how a ship leaves the ground.
// Types only from world.ts, plus the functions it exports, which are read at call time.
import * as K from "./constants.js";
import { hashSeed } from "./rng.js";
import { surfaceType, HOME_ORES } from "./surface.js";
import type { BlockId } from "./catalog.js";
import type { Sector, Planet } from "./universe.js";
import { homeFace } from "./surface.js";
import { homeSector, layoutOf, blockedAt, hasThruster, PIECE_COLORS, type WorldState, type Ship, type Piece, type PieceKind, type Profile } from "./world.js";

// Picks the home planet of a freshly generated home sector and marks it (`home: true`). A terran
// planet other than the outermost (the depot's, plan 49), by the seed; else the depot's when it is
// terran; else a planet by the seed, made terran by the mark, so no one starts under a hazard.
// Runs before any surface layout of the sector is built, since the mark sets the surface type.
export function markHome(sector: Sector, seed: string): Planet {
  const inner = sector.planets.slice(0, -1), pick = (ps: Planet[]) => ps[hashSeed(`${seed}:home`) % ps.length];
  const terran = inner.filter((p) => surfaceType(p) === "terran");
  const outer = sector.planets[sector.planets.length - 1];
  const p = terran.length ? pick(terran) : surfaceType(outer) === "terran" ? outer : pick(inner.length ? inner : sector.planets);
  for (const q of sector.planets) delete q.home;
  p.home = true;
  return p;
}
// The home planet: the marked one (a world stored before the mark gets it on load, state v19).
export function homePlanet(state: WorldState): Planet {
  const sector = homeSector(state);
  return sector.planets.find((p) => p.home) ?? markHome(sector, state.seed);
}

// The landing site, in surface cells: the clear cell nearest the middle of the Aluminum ore, Clay
// and Coal fields nearest the surface's centre, the three ores the first Thruster and its fuel
// come from. Derived from the seed, never stored.
const SITE_ORES = HOME_ORES;
export function landingSite(state: WorldState): { planet: Planet; x: number; y: number } {
  const planet = homePlanet(state), layout = layoutOf(state, planet), [cx, cy] = layout.origin;
  const near = SITE_ORES.map((ore) => layout.fields.filter((f) => f.ore === ore).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0]).filter(Boolean);
  const mx = near.length ? near.reduce((a, f) => a + f.x, 0) / near.length : cx, my = near.length ? near.reduce((a, f) => a + f.y, 0) / near.length : cy;
  const [x, y] = layout.clearCell(Math.round(mx), Math.round(my));
  return { planet, x, y };
}
// Where the k-th ship sets down: the site for the first, then three cells apart on a widening
// spiral round it (the golden angle), on the nearest cell free of rock and of any structure's piece.
export const SPAWN_SPACING_CELLS = 3;
export function spawnPoint(state: WorldState, k: number): { planet: Planet; x: number; y: number } {
  const site = landingSite(state), layout = layoutOf(state, site.planet), rock = blockedAt(state, site.planet, "drive");
  // A cell another ship stands on (or beside) is taken too, so a spawn point on rock that slides to
  // the nearest clear cell never lands on the ship before it.
  const taken = state.ships.filter((s) => s.surface === site.planet.id && !s.warp).map((s) => [s.x / K.CELL_UNITS, s.y / K.CELL_UNITS]);
  const blocked = (x: number, y: number) => rock(x, y) || taken.some(([sx, sy]) => Math.hypot(x + 0.5 - sx, y + 0.5 - sy) < 2);
  const r = k ? SPAWN_SPACING_CELLS * Math.sqrt(k) : 0, a = k * 2.39996;
  const clamp = (v: number) => Math.max(0, Math.min(layout.side - 1, Math.round(v)));
  let cx = clamp(site.x + r * Math.cos(a)), cy = clamp(site.y + r * Math.sin(a));
  for (let ring = 0; ring < layout.side && blocked(cx, cy); ring++) {
    let found = false;
    for (let dy = -ring; dy <= ring && !found; dy++) for (let dx = -ring; dx <= ring && !found; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < layout.side && y < layout.side && !blocked(x, y)) { cx = x; cy = y; found = true; }
    }
    if (found) break;
  }
  return { planet: site.planet, x: (cx + 0.5) * K.CELL_UNITS, y: (cy + 0.5) * K.CELL_UNITS };
}
// Sets a ship down on the home surface at a spawn point, at rest and driving: a new ship, the
// loaner (plan 40) and an order home (Return) all end here.
// How near the landing site, in cells, a ship on its face is home (Home is refused there, issue 192):
// the spawn spiral's first rings, where setDownHome puts a returning ship.
export const HOME_SITE_CELLS = 12;
export function atHomeSite(state: WorldState, ship: Ship): boolean {
  const site = landingSite(state);
  if (ship.surface !== site.planet.id || (ship.face ?? homeFace(site.planet)) !== homeFace(site.planet)) return false;
  return Math.hypot(ship.x / K.CELL_UNITS - (site.x + 0.5), ship.y / K.CELL_UNITS - (site.y + 0.5)) <= HOME_SITE_CELLS;
}
export function setDownHome(state: WorldState, ship: Ship, k = state.ships.indexOf(ship)): Planet {
  const at = spawnPoint(state, Math.max(0, k));
  Object.assign(ship, {
    x: at.x, y: at.y, vx: 0, vy: 0, thrust: 0, landed: null, holding: null, surface: at.planet.id, face: homeFace(at.planet), mode: "drive", mining: 0, figure: null, pad: null,
    speed: 0, turnTicks: 0, drive: { turn: 0, accel: 0 }, order: null, pilot: null, sectorIndex: state.galaxy.home, warp: null, hazard: null, launchedAt: -1e9,
  });
  at.planet.explored = true;
  return at.planet;
}

// The starter rover (plan 22): four Wheels, the Cockpit (the Crucible) between the front two and a Cargo
// between the back two, nose along +x, the Cockpit in the grid's centre cell. Six pieces; it holds 20 and cannot fly.
// How many cells forward of the grid's centre the starting rover's cockpit sits.
const ROVER_FORWARD = 2;
export function roverHull(shipId: string): Piece[] {
  // The rover sits at the front of its grid (+x, the heading's direction), leaving the cells behind it to build on.
  const c = Math.floor(K.SHIP_CELLS / 2), f = c + ROVER_FORWARD, pieces: Piece[] = [];
  const at = (x: number, py: number, z: number, block: BlockId, kind: PieceKind, color: string) =>
    pieces.push({ id: `${shipId}-r${pieces.length}`, x, y: py, z, kind, dir: "", orient: 0, profile: "straight" as Profile, color, welded: true, by: "", block });
  at(f, c, 0, "cockpit", "cube", PIECE_COLORS[1]);
  at(f - 1, c, 0, "cargo", "cube", PIECE_COLORS[0]);
  for (const x of [f, f - 1]) for (const y of [c - 1, c + 1]) at(x, y, 0, "wheels", "flat", PIECE_COLORS[2]);
  return pieces;
}
// Driving on a surface takes Wheels or any thruster (which hovers); a ship with neither cannot move.
export function hasWheels(ship: Ship): boolean { return ship.pieces.some((q) => q.welded && q.block === "wheels"); }
export function driveReason(ship: Ship): string | null { return hasWheels(ship) || hasThruster(ship) ? null : "NO WHEELS"; }
