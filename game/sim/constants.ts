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
// The innermost planet goes round in two days of sim time and the others by Kepler's ratio
// (period as orbit^1.5), so no body visibly moves in a session and every client draws the same
// sky from the clock alone (docs/netcode.md, plan 13).
export const INNER_ORBIT_PERIOD = 2 * 86_400;
// Moons (plan 18): inside their planet's space, a fraction of its radius, one to two days round it.
// Orbit bands are in planet radii, one band per moon count; the period runs from one day at the
// inner band's floor to two at the outer's ceiling.
export const MOON_ORBIT_BANDS: [number, number][][] = [[], [[1.5, 2.0]], [[1.45, 1.65], [1.85, 2.05]]];
export const MOON_RADIUS_RANGE: [number, number] = [0.15, 0.3];
export const MOON_MIN_RADIUS = 60;
export const MOON_PERIOD_RANGE: [number, number] = [86_400, 2 * 86_400];
// A moon's surface is a quarter of a planet's, with half its field sets; a liftoff from a moon sets
// the ship this many moon radii from it, inside the planet's space.
export const MOON_SURFACE_SIDE = 128;
export const MOON_LIFT_RADII = 1.5;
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
// The rim point (universe.ts) sits this far outside the outermost orbit's 1.12 times.
export const RIM_GAP = 3000;
// How near the autopilot brings a ship to a point it flies to (a warp's edge point).
export const DOCK_RADIUS = 1200;
// A planet's space: within this many body radii a ship has arrived; a slow ship there holds
// with the planet (plan 13). Ships never collide with bodies (plan 12, decision 16).
export const PLANET_SPACE_RADII = 2.5;
export const HOLD_RADII = 2;
export const ARRIVE_SPEED = 600;
// Cells (plan 21): one large cell in sim units, the map's and a surface's cell. A structure in space
// is a 12 x 12 x 3 grid drawn at the station scale; a surface base's grid is SURFACE_BASE_CELLS a
// side (plan 60: the diameter of the top tier's area), built only where its Computer's area reaches.
export const CELL_UNITS = 256;
export const STRUCTURE_CELLS = 12;
export const STRUCTURE_LAYERS = 3;
export const SURFACE_BASE_CELLS = 28;
// A ship's own grid (plan 22): SHIP_CELLS a side at the small scale, half a structure's cell, three layers.
// 13 cells (2026-11-15): room for a Cockpit Mk.5's ship, 9 wide and 12 long (COCKPIT_SIZES); the Cockpit's tier, not
// the grid, sets how big a ship may grow. Odd like the 5 it replaced, so a stored ship moves a whole 4 cells to stay
// centred (SHIP_GRID_SHIFT, migrate.ts).
export const SHIP_CELLS = 13;
export const SHIP_GRID_SHIFT = (13 - 5) / 2;
export const SPACE_CELL_UNITS = 210;
// A surface base's area (plan 60): a circle round the centre of its grid whose radius, in surface
// cells, grows with the tier of its Computer (Mk.1 to Mk.5; a base with none has Mk.1's). Transfer,
// haul and unload, Enter and Edit work only inside it, and only the grid cells it touches take new
// pieces. Mk.5's diameter is the grid's side (SURFACE_BASE_CELLS).
export const BASE_RADIUS_CELLS = [6, 8, 10, 12, 14];
// Go to a base with no pad for the ship stops within this many cells of the base's footprint.
export const PERIMETER_CELLS = 1;
// The surface runs on Bolo's units (sources/bolo-reference.md, plan 16): a 50 Hz tick, 256 units a
// cell, a 256 by 256 cell map, headings in brads (256 to the circle) drawn at 16 facings. Speeds
// are units a tick. Plan 61 sets the surface caps at 150% of Bolo's (flats 12, road and flight 16):
// at 3 m a cell (a ship's 1 m block is a third of one), the flats are 10.5 m/s, 38 km/h.
export const SURFACE_TICK = 0.02;
export const SURFACE_SIDE = 256;
export const BRADS = 256;
export const FACINGS = 16;
export const DRIVE_ACCEL = 0.25;
export const DRIVE_BRAKE = 0.25;
export const AUTO_SLOW = 0.25;
export const CAP_FLATS = 18;
export const CAP_ROCK = 0;
export const CAP_ROAD = 24;
export const CAP_FLIGHT = 24;
// Driving on a surface with no welded Wheels (issue 187) is allowed but scrapes along on the thrusters: the speed cap
// and the acceleration are each this share of what they would be. Flying is unaffected.
export const NO_WHEELS_SPEED = 0.25;
export const NO_WHEELS_ACCEL = 0.25;
// Shift held on the stick raises the speed cap by this factor on a surface.
export const FAST_CAP = 1.5;
export const TURN_BRADS = 1;
export const TURN_WARMUP_TICKS = 10;
export const OBSTACLE_AHEAD = 64;
export const WALL_SLOW = 1;
// Every body turns once a minute of sim time.
export const SPIN_RATE = (2 * Math.PI) / 60;
export const FIGURE_SPEED = 16;
// A delete is a shot from the figure at twice its walking rate; the server removes the piece when it lands.
export const SHOT_SPEED = FIGURE_SPEED * 2;
export const SHOT_MAX_DELAY = 10;
// A landing pad is a flat piece on the foundation layer; a ship arriving at a base sets down on a free one (plan 23).
export const FIGURE_GOAL = 16;
export const FIGURE_WORK_TICKS = 20;
export const FIGURE_LOAD = 4;
export const FIGURE_RANGE_CELLS = 24;
// Collect parks the ship this many cells from the field's centre and sends the figure from there.
export const COLLECT_CELLS = 2;
// Autopilot orders (plan 63): the most orders a ship holds, the current one included, and how
// close Follow keeps behind its target on a surface, in cells.
export const ORDER_QUEUE_MAX = 8;
export const FOLLOW_CELLS = 3;
// The hand scoop rate over a field.
export const HAND_SCOOP_PERIOD = 2;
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
// Research (plan 72, Decision 1): a learn spends the Data and the block is known this many seconds
// of sim time later, the same for every block until stage times are set.
export const RESEARCH_SECONDS = 30;
export const FAST_FORWARD_TICK_LIMIT = 120;
// Away time past the tick limit runs machines and Power in steps of FAST_FORWARD_ECONOMY_DT seconds,
// at most FAST_FORWARD_ECONOMY_STEPS of them (longer steps for longer absences).
export const FAST_FORWARD_ECONOMY_DT = 5;
export const FAST_FORWARD_ECONOMY_STEPS = 2000;
// The galaxy (plan 41): sectors on a disc from the world seed, a lane unit the minimum spacing.
// A warp runs WARP_SECONDS_PER_UNIT of sim time a lane unit and begins once the ship is within
// WARP_EDGE_RADIUS of the sector's edge point nearest the lane; the edge is SECTOR_EDGE_RIM_RADII
// times the rim point's distance from the star. Regions are annuli at these fractions of the disc's radius.
export const GALAXY_SECTORS = 50;
export const WARP_SECONDS_PER_UNIT = 10;
export const WARP_EDGE_RADIUS = 2500;
export const SECTOR_EDGE_RIM_RADII = 1.04;
export const GALAXY_REGIONS: [number, number] = [0.6, 0.3];
