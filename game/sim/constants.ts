// Landroid's Universe.kt constants, in its own units (pixels, sim seconds), plus v0's additions.
export const UNIVERSE_RANGE = 200_000;
export const STAR_RADIUS_RANGE: [number, number] = [1000, 8000];
export const PLANET_RADIUS_RANGE: [number, number] = [300, 2000];
export const PLANET_ORBIT_RANGE: [number, number] = [STAR_RADIUS_RANGE[1] * 2, UNIVERSE_RANGE * 0.75];
export const NUM_PLANETS_RANGE: [number, number] = [3, 6];
// Adjacent orbits sit at least this far apart (five cells, ten largest planet radii), and the
// innermost at least this many star radii out, so bodies cannot meet in the world and the map
// has room to draw them apart.
export const ORBIT_MIN_GAP = 20_000;
export const INNER_ORBIT_STAR_RADII = 4;
export const GRAVITATION = 1e-2;
export const KEPLER_CONSTANT = 50;
export const PLANETARY_DENSITY = 2.5;
export const STELLAR_DENSITY = 0.5;
export const SPACECRAFT_MASS = 10;
export const CRAFT_SPEED_LIMIT = 5000;
export const MAIN_ENGINE_ACCEL = 1000;
export const SHIP_RADIUS = 12;

// v0 additions, not in Landroid.
export const DT = 0.05;
export const DAMPING_DRAG = 0.5;
export const TURN_RATE = Math.PI;
export const PILOT_DEADMAN = 2;
export const HUB_GAP = 3000;
export const HUB_RADIUS = 600;
export const DOCK_RADIUS = 1200;
export const DOCK_SPEED = 400;
// A planet's space: within this many body radii a ship has arrived; a slow ship there holds
// with the planet (plan 13). Ships never collide with bodies (plan 12, decision 16).
export const PLANET_SPACE_RADII = 2.5;
export const HOLD_RADII = 2;
export const ARRIVE_SPEED = 600;
// Cells (plan 21): one large cell in sim units, the map's and a surface's cell. A structure is a
// 12 x 12 x 3 grid; in space its cells are drawn at the station scale (the hub's 4-cell cube).
export const CELL_UNITS = 4000;
export const STRUCTURE_CELLS = 12;
export const STRUCTURE_LAYERS = 3;
export const SPACE_CELL_UNITS = 210;
export const STRUCTURE_NEAR_CELLS = 12;
// The surface (plan 16): the hand scoop rate over a field, the hub's starting pool, the figure's
// speed, range and load, and how driving differs from flight (proposal 7).
export const HAND_SCOOP_PERIOD = 2;
export const HUB_POOL_START = 20;
export const FIGURE_SPEED_CELLS = 4;
export const FIGURE_RANGE_CELLS = 24;
export const FIGURE_LOAD = 4;
export const DRIVE_TURN_FACTOR = 1 / 3;
export const DRIVE_ACCEL_FACTOR = 2;
export const CARGO_CAP = 20;
export const ORE_PER_RICHNESS_PER_SECOND = 1 / 120;
export const ORE_DRIFT = 8;
export const ORE_SPAWN_GAP = 250;
export const ORE_LOSE_RANGE = 5000;
export const ORE_CHUNK_CAP = 24;
export const SCOOP_RADIUS = 350;
export const ARRIVE_MARGIN = 150;
export const AUTOPILOT_RESPONSE = 0.6;
export const AUTOPILOT_BRAKE_FRACTION = 0.55;
export const LOG_CAP = 60;
export const FAST_FORWARD_TICK_LIMIT = 120;
