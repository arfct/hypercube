// The world: a galaxy's visited sectors plus ships, loose ore, structures and the log. step()
// advances it one fixed tick; fastForward() covers the time nobody was connected, in closed form
// where it can. Every ship is in one sector (ship.sectorIndex), positions in that sector's units;
// a warp (plan 41) carries it along a lane to another, generated from its seed on first arrival.
// Two flight planes (plan 16): space, where positions are sector units, and a planet's surface,
// where a ship's position is in that surface's own units while ship.surface names the planet.
import * as K from "./constants.js";
import { generateSector, planetAt, gravityAt, type Sector, type Planet, type Vec } from "./universe.js";
import { surfaceLayout, surfaceSpan, fieldAt, fieldCentre, surfaceWaypoint, type Layout } from "./surface.js";
import { galaxyOf, laneBetween, warpSeconds, type Galaxy, type Lane } from "./galaxy.js";

// warp: target is the destination sector's index as a string (plan 41).
export type OrderKind = "go" | "build" | "scoop" | "haul" | "return" | "warp";
export type Order = { kind: OrderKind; target: string | null; field: number | null; issuedAt: number; exe: string };
// aim: a heading the stick asks for directly (a drag on a touch screen, plan 12); null means turn by rate.
// scoop: the Scoop button held, which mines a field the ship is over (plan 16).
export type Pilot = { turn: number; thrust: number; aim: number | null; scoop: boolean; at: number };
// The figure out on a trip (plan 14, plan 16, Bolo's man): from the ship to a deposit, a load of
// four, a pause, back to wherever the ship is. Position in the surface's units; ticks counts the
// pause. The welding trips stay on the client.
// leg and legTicks ease each leg: the tick into the leg and the leg's length at the pace of a straight walk.
export type Figure = { task: "mine"; field: number; phase: "going" | "working" | "return"; x: number; y: number; ticks: number; load: number; ore: string; leg: number; legTicks: number };
export type SurfaceMode = "drive" | "fly";
// On a surface a ship is Bolo's tank: speed in units a tick, heading in brads, turnTicks the
// length of the turn so far (the first ten run at half rate), drive the inputs for the next ticks.
export type Ship = {
  id: string; name: string; x: number; y: number; vx: number; vy: number; heading: number; thrust: number;
  cargo: number; hold: Record<string, number>; landed: string | null; holding: string | null; surface: string | null; mode: SurfaceMode; mining: number; figure: Figure | null;
  pad: { structure: string; piece: string } | null;
  speed: number; brad: number; turnTicks: number; drive: { turn: number; accel: number };
  launchedAt: number; order: Order | null; pilot: Pilot | null; damping: boolean; online: boolean; lastSeen: number;
  // The sector the ship is in, and the warp in flight (plan 41): from and to are sector indices, t0 and t1 sim times.
  sectorIndex: number; warp: Warp | null;
  // The ship's own pieces on its SHIP_CELLS grid (plan 22), edited at the ship level like a structure's.
  pieces: Piece[];
};
export type Warp = { from: number; to: number; t0: number; t1: number };
export type Ore = { id: string; planet: string; angle: number; r0: number; born: number };
// A piece on a structure's grid (plan 21): one whole cell, laid as a frame and welded by a figure (plan 14).
// An extractor is an object laid on a structure's grid at a planet (plan 31): it costs EXTRACTOR_COST
// from the pool at placement, is welded at once, and is the planet's extractor while it stands.
export type PieceKind = "cube" | "slope" | "corner" | "inner" | "pad" | "extractor";
export type Profile = "straight" | "convex" | "concave";
// removeAt: the sim time a delete shot lands, when one is in flight for the piece; removeBy the ship that fired it.
export type Piece = { id: string; x: number; y: number; z: number; kind: PieceKind; dir: string; profile: Profile; color: string; welded: boolean; by: string; removeAt?: number | null; removeBy?: string };
// A structure (plan 16): a 12 x 12 x 3 grid anchored to coordinates. In space, (x, y) is the grid
// origin as an offset from its planet (absolute for the star's space, where the hub is); on a
// surface it is the origin cell. The pool is where hauled ore unloads and what welding draws on.
// lastPad: per player name, the pad they last set down on here; pads are not owned, the choice only leans on it (plan 23).
export type Structure = { id: string; name: string; planet: string | null; plane: "space" | "surface"; x: number; y: number; by: string; pieces: Piece[]; pool: number; foundedAt: number; lastPad: Record<string, string> };
export type SurfaceState = { fields: number[] };
// The galaxy (plan 41): the sector count (a world setting), the home sector's index and the visited
// indices; positions and lanes are derived from the seed by galaxyOf. sectors holds the state of
// every visited sector by index; the hub is in the home sector. One clock runs every sector.
export type GalaxyState = { count: number; home: number; visited: number[] };
export type WorldState = { v: 4; seed: string; galaxy: GalaxyState; sectors: Record<number, Sector>; t: number; ships: Ship[]; ore: Ore[]; structures: Structure[]; surfaces: Record<string, SurfaceState>; log: string[]; nextId: number; savedAt: number };

export type ClientOrder = { kind: OrderKind; target?: string; field?: number };
export type ClientPiece = { id: string; x: number; y: number; z: number; kind: string; dir: string; profile: string; color: string };

const MECO = 2;
const LAUNCH_THRUST_TIME = 3;
const BRAKE_ACCEL = K.MAIN_ENGINE_ACCEL * K.AUTOPILOT_BRAKE_FRACTION;
export const PIECE_COLORS = ["#B7B7FF", "#6FE3E0", "#FFC79A", "#FFB7D5"];
const PIECE_KINDS = ["cube", "slope", "corner", "inner", "pad", "extractor"], FLAT_KINDS = ["pad", "extractor"], PROFILES = ["straight", "convex", "concave"];
const SLOPE_DIRS = ["N", "E", "S", "W"], CORNER_DIRS = ["NE", "SE", "SW", "NW"];
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const HALF = K.STRUCTURE_CELLS / 2;

export function createWorld(seed: string, now: number): WorldState {
  const g = galaxyOf(seed, K.GALAXY_SECTORS), sector = generateSector(seed);
  const state: WorldState = { v: 4, seed, galaxy: { count: g.count, home: g.home, visited: [g.home] }, sectors: { [g.home]: sector }, t: 0, ships: [], ore: [], structures: [], surfaces: {}, log: [`SECTOR ${sector.name.toUpperCase()} GENERATED`], nextId: 1, savedAt: now };
  state.structures.push(makeHub(sector));
  return state;
}

// ---- the galaxy and its sectors (plan 41) ----

export function galaxy(state: WorldState): Galaxy { return galaxyOf(state.seed, state.galaxy.count); }
export function homeSector(state: WorldState): Sector { return state.sectors[state.galaxy.home]; }
export function sectorOf(state: WorldState, ship: Ship): Sector { return state.sectors[ship.sectorIndex] ?? homeSector(state); }
export function allPlanets(state: WorldState): Planet[] { return Object.values(state.sectors).flatMap((s) => s.planets); }
// The index of the sector a planet is in (ids are unique across the world's sectors).
export function sectorIndexOfPlanet(state: WorldState, id: string | null): number {
  for (const [i, s] of Object.entries(state.sectors)) if (s.planets.some((p) => p.id === id)) return Number(i);
  return state.galaxy.home;
}
export function sectorOfPlanet(state: WorldState, id: string | null): Sector { return state.sectors[sectorIndexOfPlanet(state, id)]; }
// The sector a structure stands in: its planet's, or the home sector for the hub.
export function sectorIndexOfStructure(state: WorldState, s: Structure): number { return s.planet === null ? state.galaxy.home : sectorIndexOfPlanet(state, s.planet); }
// A sector not yet entered is generated from its seed on the first arrival, as the home sector was.
export function visitSector(state: WorldState, index: number): Sector {
  if (!state.sectors[index]) {
    const gs = galaxy(state).sectors[index];
    state.sectors[index] = generateSector(gs.seed, `s${index}`);
    if (!state.galaxy.visited.includes(index)) state.galaxy.visited.push(index);
    log(state, `SECTOR ${gs.name} GENERATED`);
  }
  return state.sectors[index];
}
// The radius of a sector's edge, where a warp is taken from and arrives at.
export function sectorEdge(sector: Sector): number { return Math.hypot(sector.hub.x, sector.hub.y) * K.SECTOR_EDGE_HUB_RADII; }
// The point on a sector's edge nearest the lane to another sector: the galaxy's direction from one to the other, in the sector's own units.
export function laneEdgePoint(g: Galaxy, sector: Sector, from: number, to: number): Vec {
  const a = g.sectors[from], b = g.sectors[to], ang = Math.atan2(b.y - a.y, b.x - a.x), edge = sectorEdge(sector);
  return { x: edge * Math.cos(ang), y: edge * Math.sin(ang) };
}
// Where a ship's warp order takes it first: its sector's edge toward the lane; null without a lane.
export function warpEdge(state: WorldState, ship: Ship, to: number): Vec | null {
  const g = galaxy(state);
  if (!laneBetween(g, ship.sectorIndex, to)) return null;
  return laneEdgePoint(g, sectorOf(state, ship), ship.sectorIndex, to);
}
function beginWarp(state: WorldState, ship: Ship, lane: Lane, to: number, at = state.t): void {
  ship.warp = { from: ship.sectorIndex, to, t0: at, t1: at + warpSeconds(lane) };
  ship.vx = ship.vy = 0; ship.thrust = 0; ship.landed = null; ship.holding = null; leavePad(ship);
  if (ship.order) ship.order.exe = "WARPING";
}
// Arrival: the ship is placed at the new sector's edge nearest the lane, at rest, facing the star.
function arriveWarp(state: WorldState, ship: Ship): void {
  const w = ship.warp!, g = galaxy(state), sector = visitSector(state, w.to), at = laneEdgePoint(g, sector, w.to, w.from);
  ship.sectorIndex = w.to; ship.x = at.x; ship.y = at.y; ship.vx = ship.vy = 0; ship.heading = Math.atan2(-at.y, -at.x);
  ship.thrust = 0; ship.warp = null; ship.order = null; ship.launchedAt = -1e9; ship.holding = null; ship.landed = null; ship.surface = null; leavePad(ship);
  log(state, `WARP: ${g.sectors[w.from].name} -> ${g.sectors[w.to].name}`);
}

// The hub is the crew's structure in the star's space, founded at world creation (plan 16,
// proposal 5): a welded 4 x 4 x 3 lavender block in the middle of its grid.
function makeHub(sector: Sector): Structure {
  const pieces: Piece[] = [];
  for (let z = 0; z < K.STRUCTURE_LAYERS; z++) for (let y = HALF - 2; y < HALF + 2; y++) for (let x = HALF - 2; x < HALF + 2; x++) {
    pieces.push({ id: `hub-${x}-${y}-${z}`, x, y, z, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "" });
  }
  pieces.push(...hubPads());
  return { id: "hub", name: "HUB", planet: null, plane: "space", x: sector.hub.x - HALF * K.SPACE_CELL_UNITS, y: sector.hub.y - HALF * K.SPACE_CELL_UNITS, by: "", pieces, pool: K.HUB_POOL_START, foundedAt: 0, lastPad: {} };
}
// The default hull (plan 22, proposal 5): the page's FIG. 03 ship as pieces on the ship's grid, nose
// along +x: three full layers over a 6 by 3 footprint, two thruster slopes at the tail (peach on the
// foundation), the cockpit and gun cyan on the roof, a convex nose.
export function defaultHull(shipId: string): Piece[] {
  const L = PIECE_COLORS[0], CYAN = PIECE_COLORS[1], PEACH = PIECE_COLORS[2], Y0 = Math.floor((K.SHIP_CELLS - 3) / 2);
  const cells: [number, number][] = [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [2, 0], [3, 0], [2, 2], [3, 2], [1, 0], [1, 2], [4, 0]];
  const pieces: Piece[] = [];
  const at = (x: number, y: number, z: number, kind: PieceKind, dir: string, profile: Profile, color: string) =>
    pieces.push({ id: `${shipId}-h${pieces.length}`, x, y: y + Y0, z, kind, dir, profile, color, welded: true, by: "" });
  for (const [i, j] of cells) for (const z of [0, 1, 2]) {
    if (i === 1 && (j === 0 || j === 2)) at(i, j, z, "slope", "W", "straight", z === 0 ? PEACH : L);
    else at(i, j, z, "cube", "", "straight", z === 2 && ((i === 2 && j === 1) || (i === 4 && j === 0)) ? CYAN : L);
  }
  for (const z of [0, 1, 2]) if (z === 1) at(5, 1, z, "cube", "", "straight", L); else at(5, 1, z, "slope", "E", "convex", L);
  return pieces;
}
// The structure a ship is docked at, whose pool joins its cargo for ship edits (plan 21): the pad's, or the hub when landed there.
export function dockedStructure(state: WorldState, ship: Ship): Structure | null {
  if (ship.pad) return structureById(state, ship.pad.structure) ?? null;
  if (ship.landed === "hub") return hubStructure(state);
  return null;
}
// The hub's two landing pads, either side of its block.
function hubPads(): Piece[] { return K.HUB_PADS.map(([x, y]) => ({ id: `hub-pad-${x}-${y}`, x, y, z: 0, kind: "pad" as PieceKind, dir: "", profile: "straight" as Profile, color: PIECE_COLORS[0], welded: true, by: "" })); }

// ---- landing pads (plan 23, plan 32) ----

export function padFree(state: WorldState, s: Structure, pad: Piece): boolean {
  return pad.kind === "pad" && pad.welded && !state.ships.some((sh) => sh.pad && sh.pad.structure === s.id && sh.pad.piece === pad.id);
}
// The pad a ship takes at a base: the one it last used here if free, else a free one no other
// player last used, else any free one; null when every pad is taken.
export function choosePad(state: WorldState, ship: Ship, s: Structure): Piece | null {
  const free = s.pieces.filter((q) => padFree(state, s, q));
  if (!free.length) return null;
  const own = free.find((q) => q.id === s.lastPad[ship.name]);
  if (own) return own;
  const others = new Set(Object.entries(s.lastPad).filter(([n]) => n !== ship.name).map(([, id]) => id));
  return free.find((q) => !others.has(q.id)) ?? free[0];
}
// Setting down: the ship sits on the pad's cell, and while there its cargo and the base's pool
// are one pool, so the cargo unloads by being there.
function setDown(state: WorldState, ship: Ship, s: Structure, pad: Piece): void {
  const o = structureOrigin(state, s), cell = structureCell(s);
  ship.x = o.x + (pad.x + 0.5) * cell; ship.y = o.y + (pad.y + 0.5) * cell;
  ship.pad = { structure: s.id, piece: pad.id }; s.lastPad[ship.name] = pad.id;
  if (ship.cargo > 0) { const n = ship.cargo; s.pool += n; ship.cargo = 0; ship.hold = {}; log(state, `${ship.name} unloaded ${n} ore at ${s.name}`); }
  log(state, `${ship.name} set down on a pad at ${s.name}`);
}
// A ship docking at the hub or holding in a planet's space takes a free pad at a base there if one has it.
function settleOnPad(state: WorldState, ship: Ship, bases: Structure[]): boolean {
  const ordered = [...bases].sort((a, b) => (b.lastPad[ship.name] ? 1 : 0) - (a.lastPad[ship.name] ? 1 : 0));
  for (const s of ordered) { const pad = choosePad(state, ship, s); if (pad) { setDown(state, ship, s, pad); return true; } }
  return false;
}
function leavePad(ship: Ship): void { ship.pad = null; }

export function hubStructure(state: WorldState): Structure { return state.structures.find((s) => s.id === "hub")!; }
export function structureById(state: WorldState, id: string | null): Structure | undefined { return state.structures.find((s) => s.id === id); }

// The radius of a planet's space: inside it a ship has arrived (plan 13, decision 16).
export function spaceRadius(p: Planet): number { return p.radius * K.PLANET_SPACE_RADII; }
export function layoutOf(state: WorldState, planet: Planet): Layout { return surfaceLayout(sectorOfPlanet(state, planet.id).seed, planet); }
// Ore left in each of a surface's fields: the layout's counts less what was taken.
export function fieldsLeft(state: WorldState, planet: Planet): number[] {
  const layout = layoutOf(state, planet);
  if (!state.surfaces[planet.id]) state.surfaces[planet.id] = { fields: layout.fields.map((f) => f.amount) };
  return state.surfaces[planet.id].fields;
}
// The cargo by kind: ore mined on a surface keeps its name; ore scooped in space is "Ore".
export function addToHold(ship: Ship, ore: string, n = 1): void { ship.cargo += n; ship.hold[ore] = (ship.hold[ore] || 0) + n; }
export function takeFromHold(ship: Ship, n = 1): void {
  ship.cargo = Math.max(0, ship.cargo - n);
  for (const k of Object.keys(ship.hold)) { const take = Math.min(n, ship.hold[k]); ship.hold[k] -= take; n -= take; if (ship.hold[k] <= 0) delete ship.hold[k]; if (n <= 0) break; }
}
// What blocks a ship on a surface: structures' pieces always; rock when driving (plan 16).
export function blockedAt(state: WorldState, planet: Planet, mode: SurfaceMode): (x: number, y: number) => boolean {
  const layout = layoutOf(state, planet), cells = new Set<number>();
  for (const s of state.structures) if (s.plane === "surface" && s.planet === planet.id) for (const q of s.pieces) if (q.kind !== "pad") cells.add((s.y + q.y) * layout.side + s.x + q.x);
  return (x, y) => (mode === "drive" && layout.rockAt(x, y)) || cells.has(y * layout.side + x);
}

export function log(state: WorldState, line: string): void {
  state.log.push(line.toUpperCase());
  if (state.log.length > K.LOG_CAP) state.log.splice(0, state.log.length - K.LOG_CAP);
}

export function planetById(state: WorldState, id: string | null): Planet | undefined {
  for (const s of Object.values(state.sectors)) { const p = s.planets.find((p) => p.id === id); if (p) return p; }
  return undefined;
}

export function findShip(state: WorldState, name: string): Ship | undefined {
  return state.ships.find((s) => s.name === name);
}

export function spawnShip(state: WorldState, name: string): Ship {
  const hub = homeSector(state).hub, n = state.ships.length;
  const ship: Ship = {
    id: `s${state.nextId++}`, name, x: hub.x + K.HUB_RADIUS * 1.6 * Math.cos(n * 1.3), y: hub.y + K.HUB_RADIUS * 1.6 * Math.sin(n * 1.3),
    vx: 0, vy: 0, heading: 0, thrust: 0, cargo: 0, hold: {}, landed: "hub", holding: null, surface: null, mode: "drive", mining: 0, figure: null, pad: null, speed: 0, brad: 0, turnTicks: 0, drive: { turn: 0, accel: 0 }, launchedAt: -1e9, order: null, pilot: null, damping: true, online: true, lastSeen: state.t, sectorIndex: state.galaxy.home, warp: null, pieces: [],
  };
  ship.pieces = defaultHull(ship.id);
  state.ships.push(ship);
  log(state, `${name} docked a new ship at the hub`);
  settleOnPad(state, ship, [hubStructure(state)]);
  return ship;
}

export function giveOrder(state: WorldState, ship: Ship, o: ClientOrder): string | null {
  if (ship.warp) return "IN WARP";
  if (o.kind === "warp") {
    const to = Number(o.target), g = galaxy(state);
    if (!Number.isInteger(to) || !g.sectors[to]) return "NO SUCH SECTOR";
    if (to === ship.sectorIndex) return "ALREADY THERE";
    if (!laneBetween(g, ship.sectorIndex, to)) return "NO LANE";
    ship.pilot = null;
    ship.order = { kind: "warp", target: String(to), field: null, issuedAt: state.t, exe: "SELECTING" };
    return null;
  }
  if ((o.kind === "haul" || o.kind === "return") && ship.sectorIndex !== state.galaxy.home) return `THE HUB IS IN ${homeSector(state).name.toUpperCase()}`;
  const needsPlanet = o.kind === "go" || o.kind === "build" || o.kind === "scoop";
  const planet = needsPlanet ? planetById(state, o.target ?? null) : undefined;
  if (needsPlanet && !planet) return "NO SUCH BODY";
  if (planet && sectorIndexOfPlanet(state, planet.id) !== ship.sectorIndex) return "NOT IN THIS SECTOR";
  if (o.kind === "build" && planet!.extractor) return "EXTRACTOR ALREADY THERE";
  if (o.kind === "build" && poolOf(ship, dockedStructure(state, ship)) < K.EXTRACTOR_COST) return shortfall(ship, dockedStructure(state, ship));
  if (o.kind === "scoop" && ship.cargo >= K.CARGO_CAP) return "CARGO FULL";
  const field = o.kind === "scoop" && Number.isInteger(o.field) && (o.field as number) >= 0 ? (o.field as number) : null;
  ship.pilot = null;
  ship.order = { kind: o.kind, target: planet?.id ?? null, field, issuedAt: state.t, exe: "SELECTING" };
  return null;
}

// ---- descent and liftoff (plan 16) ----

// The map between a ship's place in a planet's space and a surface point is fixed per planet: the
// angle round the planet gives the x of the surface, the depth into the space the y, so the same
// approach comes down at the same place. A descent into rock comes down on the nearest clear cell.
function surfacePointFor(planet: Planet, layout: Layout, pos: Vec, ship: Vec): Vec {
  const dx = ship.x - pos.x, dy = ship.y - pos.y, d = Math.hypot(dx, dy);
  const lon = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1, depth = clamp((d - planet.radius) / (spaceRadius(planet) - planet.radius), 0.05, 0.95);
  const [cx, cy] = layout.clearCell(Math.floor(lon * layout.side), Math.floor(depth * layout.side));
  return { x: (cx + 0.5) * K.CELL_UNITS, y: (cy + 0.5) * K.CELL_UNITS };
}
function spacePointFor(planet: Planet, layout: Layout, pos: Vec, at: Vec): Vec {
  const span = surfaceSpan(layout), a = (at.x / span) * 2 * Math.PI, d = planet.radius + (at.y / span) * (spaceRadius(planet) - planet.radius);
  return { x: pos.x + Math.cos(a) * d, y: pos.y + Math.sin(a) * d };
}

export function descend(state: WorldState, ship: Ship): string | null {
  if (ship.surface) return "ALREADY ON THE SURFACE";
  const p = planetById(state, ship.holding);
  if (!p) return "NOT IN A PLANET'S SPACE";
  const at = surfacePointFor(p, layoutOf(state, p), planetAt(p, state.t).pos, ship);
  ship.x = at.x; ship.y = at.y; ship.vx = ship.vy = 0; ship.thrust = 0; ship.order = null; ship.pilot = null;
  ship.speed = 0; ship.brad = bradOf(ship.heading); ship.turnTicks = 0; ship.drive = { turn: 0, accel: 0 };
  ship.holding = null; ship.landed = null; ship.surface = p.id; ship.mode = "drive"; ship.launchedAt = -1e9; leavePad(ship);
  log(state, `${ship.name} descended to ${p.name}`);
  return null;
}

export function liftOff(state: WorldState, ship: Ship): string | null {
  const p = planetById(state, ship.surface);
  if (!p) return "NOT ON A SURFACE";
  const { pos, vel } = planetAt(p, state.t), at = spacePointFor(p, layoutOf(state, p), pos, ship);
  ship.x = at.x; ship.y = at.y; ship.vx = vel.x; ship.vy = vel.y; ship.thrust = 0; ship.mining = 0; ship.figure = null;
  ship.heading = headingOf(ship.brad); ship.speed = 0;
  ship.surface = null; ship.holding = p.id; ship.launchedAt = -1e9;
  log(state, `${ship.name} lifted off ${p.name}`);
  return null;
}

export function setLanded(state: WorldState, ship: Ship, on: boolean): string | null {
  return on ? descend(state, ship) : liftOff(state, ship);
}

// Driving or flight on the surface (plan 16): one stick, two modes.
export function setMode(ship: Ship, mode: string): string | null {
  if (mode !== "drive" && mode !== "fly") return "NO SUCH MODE";
  if (!ship.surface) return "NOT ON A SURFACE";
  ship.mode = mode;
  return null;
}

// A tap on a deposit sends the figure (plan 14, plan 16 proposal 7): it runs from the ship to the
// field within its range, mines a load by hand and brings it back into the cargo.
export function sendFigure(state: WorldState, ship: Ship, field: number): string | null {
  const p = planetById(state, ship.surface);
  if (!p) return "NOT ON A SURFACE";
  const layout = layoutOf(state, p), f = layout.fields[field];
  if (!f) return "NO SUCH DEPOSIT";
  if (ship.figure) return "THE FIGURE IS OUT";
  if (fieldsLeft(state, p)[field] <= 0) return "THE DEPOSIT IS EMPTY";
  if (ship.cargo >= K.CARGO_CAP) return "CARGO FULL";
  const c = fieldCentre(f);
  if (Math.hypot(c.x - ship.x, c.y - ship.y) > K.FIGURE_RANGE_CELLS * K.CELL_UNITS) return "OUT OF RANGE";
  ship.figure = { task: "mine", field, phase: "going", x: ship.x, y: ship.y, ticks: 0, load: 0, ore: f.ore, leg: 0, legTicks: legTicks(ship.x, ship.y, c) };
  return null;
}

// The length of a leg in ticks at the figure's straight pace, for the easing.
function legTicks(x: number, y: number, dest: Vec): number { return Math.max(1, Math.ceil(Math.hypot(dest.x - x, dest.y - y) / K.FIGURE_SPEED)); }
// The pace along a leg eases in and out: the derivative of a smoothstep, 6 p (1 - p), whose mean
// over the leg is 1, so the leg takes the time a straight walk would; a floor keeps the last units
// moving when rounding or a detour leaves the figure short at the end.
export function easedPace(leg: number, legTicks: number): number {
  const p = leg / legTicks;
  return p >= 1 ? 1 : Math.max(6 * p * (1 - p), 0.3);
}

// One Bolo tick of the figure: 16 units a tick in a straight line, eased over each leg, blocked
// per axis by rock and structures (both block, he turns back); arrival within 16 units; at the
// deposit he takes his load and pauses 20 ticks; home is wherever the ship is now.
function tickFigure(state: WorldState, ship: Ship, p: Planet, blocked: (x: number, y: number) => boolean): void {
  const fig = ship.figure!, layout = layoutOf(state, p), f = layout.fields[fig.field], left = fieldsLeft(state, p);
  if (fig.phase === "working") { if (++fig.ticks >= K.FIGURE_WORK_TICKS) { fig.phase = "return"; fig.leg = 0; fig.legTicks = legTicks(fig.x, fig.y, ship); } return; }
  const dest = fig.phase === "return" ? { x: ship.x, y: ship.y } : fieldCentre(f);
  const dx = dest.x - fig.x, dy = dest.y - fig.y, d = Math.hypot(dx, dy);
  if (d <= K.FIGURE_GOAL) {
    if (fig.phase === "going") { fig.load = Math.min(K.FIGURE_LOAD, left[fig.field]); left[fig.field] -= fig.load; fig.phase = "working"; fig.ticks = 0; }
    else { const n = Math.min(fig.load, K.CARGO_CAP - ship.cargo); if (n > 0) addToHold(ship, fig.ore, n); ship.figure = null; }
    return;
  }
  const step = Math.min(K.FIGURE_SPEED * easedPace(fig.leg++, fig.legTicks), d), mx = Math.round((dx / d) * step), my = Math.round((dy / d) * step);
  const cell = (v: number) => Math.floor(v / K.CELL_UNITS), goal = fig.phase === "going";
  // The blessed square: the target cell may be entered even when solid.
  const free = (x: number, y: number) => !blocked(cell(x), cell(y)) || (goal && cell(x) === f.x && cell(y) === f.y);
  const okX = free(fig.x + mx, fig.y), okY = free(fig.x, fig.y + my);
  if (okX) fig.x += mx;
  if (okY) fig.y += my;
  if (!okX && !okY) { fig.phase = "return"; fig.leg = 0; fig.legTicks = legTicks(fig.x, fig.y, ship); }
}

// ---- structures: founded at the ship's position, edited from nearby, validated here ----

// A ship is near a structure when it shares the structure's plane and planet and sits within
// STRUCTURE_NEAR_CELLS of its grid (on a surface), or anywhere in that planet's space (in space).
// The hub counts when the ship is docked or inside its docking radius.
export function nearStructure(state: WorldState, ship: Ship, s: Structure): boolean {
  if (s.plane === "surface") {
    if (ship.surface !== s.planet) return false;
    const cx = ship.x / K.CELL_UNITS, cy = ship.y / K.CELL_UNITS, m = K.STRUCTURE_NEAR_CELLS;
    return cx >= s.x - m && cx <= s.x + K.STRUCTURE_CELLS + m && cy >= s.y - m && cy <= s.y + K.STRUCTURE_CELLS + m;
  }
  if (ship.surface) return false;
  if (s.planet === null) { const hub = homeSector(state).hub; return ship.sectorIndex === state.galaxy.home && (ship.landed === "hub" || Math.hypot(ship.x - hub.x, ship.y - hub.y) < K.DOCK_RADIUS * 2); }
  return ship.holding === s.planet;
}
export function nearbyStructures(state: WorldState, ship: Ship): Structure[] { return state.structures.filter((s) => nearStructure(state, ship, s)); }

// A structure's grid origin in the plane's units, and a ship's position in its grid cells.
export function structureOrigin(state: WorldState, s: Structure, t = state.t): Vec {
  if (s.plane === "surface" || s.planet === null) return { x: s.x, y: s.y };
  const { pos } = planetAt(planetById(state, s.planet)!, t);
  return { x: pos.x + s.x, y: pos.y + s.y };
}
export function structureCell(s: Structure): number { return s.plane === "surface" ? K.CELL_UNITS : K.SPACE_CELL_UNITS; }

const frame = (x: number, y: number, by: string, id: string): Piece => ({ id, x, y, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: false, by });

// Found (plan 16): on the surface, a structure whose grid holds the ship's cell with a one-cell
// frame there; in a planet's space, one structure per ship name, anchored at the ship's offset.
export function found(state: WorldState, ship: Ship): string | null {
  const id = `t${state.nextId++}`;
  if (ship.surface) {
    const p = planetById(state, ship.surface)!, layout = layoutOf(state, p);
    const cx = Math.floor(ship.x / K.CELL_UNITS), cy = Math.floor(ship.y / K.CELL_UNITS);
    if (state.structures.some((s) => s.plane === "surface" && s.planet === p.id && cx >= s.x && cx < s.x + K.STRUCTURE_CELLS && cy >= s.y && cy < s.y + K.STRUCTURE_CELLS)) return "A STRUCTURE IS HERE";
    const ox = clamp(cx - HALF, 0, layout.side - K.STRUCTURE_CELLS), oy = clamp(cy - HALF, 0, layout.side - K.STRUCTURE_CELLS);
    state.structures.push({ id, name: `${ship.name} ${p.name}`, planet: p.id, plane: "surface", x: ox, y: oy, by: ship.name, pieces: [frame(cx - ox, cy - oy, ship.name, `${id}-0`)], pool: 0, foundedAt: state.t, lastPad: {} });
    log(state, `${ship.name} founded a structure on ${p.name}`);
    return null;
  }
  const p = planetById(state, ship.holding);
  if (!p) return "NOT IN A PLANET'S SPACE";
  if (state.structures.some((s) => s.plane === "space" && s.planet === p.id && s.by === ship.name)) return "YOU HAVE A STRUCTURE HERE";
  const { pos } = planetAt(p, state.t);
  state.structures.push({ id, name: `${ship.name} ${p.name} ORBIT`, planet: p.id, plane: "space", x: ship.x - pos.x - HALF * K.SPACE_CELL_UNITS, y: ship.y - pos.y - HALF * K.SPACE_CELL_UNITS, by: ship.name, pieces: [frame(HALF, HALF, ship.name, `${id}-0`)], pool: 0, foundedAt: state.t, lastPad: {} });
  log(state, `${ship.name} founded a structure in ${p.name}'s space`);
  return null;
}

// What an edit message targets by id: a structure the ship is near, or the ship's own grid (plan 22),
// whose pool is its cargo plus the docked structure's pool.
type EditTarget = { pieces: Piece[]; cells: number; ship: Ship | null; structure: Structure | null };
function editable(state: WorldState, ship: Ship, id: string): EditTarget | string {
  if (id === ship.id) return { pieces: ship.pieces, cells: K.SHIP_CELLS, ship, structure: dockedStructure(state, ship) };
  const s = structureById(state, id);
  if (!s) return "NO SUCH STRUCTURE";
  if (!nearStructure(state, ship, s)) return "NOT NEAR THAT STRUCTURE";
  return { pieces: s.pieces, cells: K.STRUCTURE_CELLS, ship: null, structure: s };
}
// Take n ore from the ship's cargo, then the structure's pool; null when they do not hold it together.
export function poolOf(ship: Ship, s: Structure | null): number { return ship.cargo + (s ? s.pool : 0); }
export function shortfall(ship: Ship, s: Structure | null, n = K.EXTRACTOR_COST): string { return `NEED ${n} ORE, HAVE ${poolOf(ship, s)}`; }
export function spend(ship: Ship, s: Structure | null, n: number): boolean {
  if (poolOf(ship, s) < n) return false;
  const fromCargo = Math.min(n, ship.cargo); takeFromHold(ship, fromCargo);
  if (s) s.pool -= n - fromCargo;
  return true;
}

export function validPiece(p: ClientPiece, cells = K.STRUCTURE_CELLS): string | null {
  if (typeof p !== "object" || p === null || !ID_RE.test(String(p.id))) return "BAD PIECE";
  const int = (v: number, hi: number) => Number.isInteger(v) && v >= 0 && v < hi;
  if (!int(p.x, cells) || !int(p.y, cells) || !int(p.z, K.STRUCTURE_LAYERS)) return "OFF THE GRID";
  if (!PIECE_KINDS.includes(p.kind) || !PROFILES.includes(p.profile) || !PIECE_COLORS.includes(p.color)) return "BAD PIECE";
  const dirs = p.kind === "cube" || FLAT_KINDS.includes(p.kind) ? [""] : p.kind === "slope" ? SLOPE_DIRS : CORNER_DIRS;
  if (!dirs.includes(p.dir)) return "BAD PIECE";
  if (FLAT_KINDS.includes(p.kind) && p.z !== 0) return "A PAD SITS ON THE FOUNDATION";
  return null;
}

export function placePiece(state: WorldState, ship: Ship, id: string, piece: ClientPiece): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const bad = validPiece(piece, t.cells);
  if (bad) return bad;
  if (t.ship && FLAT_KINDS.includes(piece.kind)) return "NOT ON A SHIP";
  if (t.pieces.some((q) => q.id === piece.id)) return "DUPLICATE ID";
  if (t.pieces.some((q) => q.x === piece.x && q.y === piece.y && q.z === piece.z)) return "CELL TAKEN";
  let welded = false;
  if (piece.kind === "extractor") {
    const p = planetById(state, t.structure!.planet);
    if (!p) return "NO PLANET HERE";
    if (p.extractor) return "EXTRACTOR ALREADY THERE";
    if (!spend(ship, t.structure, K.EXTRACTOR_COST)) return shortfall(ship, t.structure);
    p.extractor = { by: ship.name, builtAt: state.t, acc: 0, at: { structure: t.structure!.id, piece: piece.id } };
    welded = true;
    log(state, `${ship.name} built an extractor at ${p.name}`);
  }
  t.pieces.push({ id: piece.id, x: piece.x, y: piece.y, z: piece.z, kind: piece.kind as PieceKind, dir: piece.dir, profile: piece.profile as Profile, color: piece.color, welded, by: ship.name });
  return null;
}

// Removing is a shot from the figure (plan 21): the client says when it lands, at most
// SHOT_MAX_DELAY out, and the piece goes when the sim reaches that time (at once for no delay).
// Removing a frame takes it back; grinding a welded piece returns its Metal to the ship's cargo,
// or to the structure's pool when the cargo is full.
export function removePiece(state: WorldState, ship: Ship, id: string, pieceId: string, delay = 0): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece) return null;
  const wait = Number.isFinite(delay) ? clamp(delay, 0, K.SHOT_MAX_DELAY) : 0;
  if (wait > 0) { piece.removeAt = state.t + wait; piece.removeBy = ship.name; return null; }
  takePiece(state, t.pieces, t.structure, piece, ship);
  return null;
}
function takePiece(state: WorldState, pieces: Piece[], s: Structure | null, piece: Piece, by: Ship | undefined): void {
  pieces.splice(pieces.indexOf(piece), 1);
  if (piece.welded) { if (by && by.cargo < K.CARGO_CAP) addToHold(by, "Scrap"); else if (s) s.pool++; }
  if (s) for (const sh of state.ships) if (sh.pad && sh.pad.structure === s.id && sh.pad.piece === piece.id) leavePad(sh);
  // An extractor ground away stops being the planet's.
  if (piece.kind === "extractor" && s) { const p = planetById(state, s.planet); if (p && p.extractor && p.extractor.at && p.extractor.at.piece === piece.id) p.extractor = null; }
}
// Shots that have landed take their pieces.
function landShots(state: WorldState): void {
  for (const s of state.structures) for (const piece of s.pieces.filter((q) => q.removeAt != null && q.removeAt <= state.t)) takePiece(state, s.pieces, s, piece, findShip(state, piece.removeBy ?? ""));
  for (const sh of state.ships) for (const piece of sh.pieces.filter((q) => q.removeAt != null && q.removeAt <= state.t)) takePiece(state, sh.pieces, dockedStructure(state, sh), piece, findShip(state, piece.removeBy ?? ""));
}

// The weld commits a figure's trip: one ore from the ship's cargo, else one from the structure's
// pool (the docked one, for the ship's own grid). A frame already welded (by another figure) costs nothing and refuses nothing.
// Turns a placed slope or corner in place by quarter turns, clockwise for positive; free, like a
// rotation of the pick, and refused for a piece with no sides.
export function turnPiece(state: WorldState, ship: Ship, id: string, pieceId: string, quarters: number): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece) return null;
  const dirs = piece.kind === "slope" ? SLOPE_DIRS : piece.kind === "corner" || piece.kind === "inner" ? CORNER_DIRS : null;
  if (!dirs) return "THAT PIECE DOES NOT TURN";
  const i = dirs.indexOf(piece.dir), q = Math.round(quarters) || 1;
  piece.dir = dirs[(((i < 0 ? 0 : i) + q) % 4 + 4) % 4];
  return null;
}

export function weldPiece(state: WorldState, ship: Ship, id: string, pieceId: string): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece || piece.welded) return null;
  if (!spend(ship, t.structure, 1)) return "NO METAL";
  piece.welded = true;
  return null;
}

export function setPilot(state: WorldState, ship: Ship, on: boolean, turn: number, thrust: number, aim: number | null = null, scoop = false): void {
  if (ship.warp) return;
  if (!on) { ship.pilot = null; ship.thrust = 0; return; }
  ship.order = null;
  ship.pilot = { turn: clamp(turn, -1, 1), thrust: clamp(thrust, -1, 1), aim: Number.isFinite(aim as number) ? norm(aim as number) : null, scoop, at: state.t };
}

export function setDamping(ship: Ship, on: boolean): void { ship.damping = on; }

// A world stored by an earlier build is brought up to v3: ships get the fields added since, the
// hub becomes a structure carrying the old pile as its pool, ships landed at a planet by contact
// are set holding in its space, and a sector stored before bodies had shapes, or before orbits
// were spaced, takes those from a fresh generation of its seed.
export function upgradeState(state: WorldState): void {
  const old = state as unknown as { sector?: Sector & { hub: { pile?: number } }; surfaces?: Record<string, unknown> };
  // v3 to v4 (plan 41): the one sector becomes the home sector of a galaxy from the world seed.
  if (!state.sectors && old.sector) {
    const g = galaxyOf(old.sector.seed, K.GALAXY_SECTORS);
    state.seed = old.sector.seed; state.galaxy = { count: g.count, home: g.home, visited: [g.home] }; state.sectors = { [g.home]: old.sector };
    delete old.sector;
  }
  const home = homeSector(state);
  if (!Array.isArray(state.structures)) {
    state.structures = [makeHub(home)];
    const pile = (home.hub as { pile?: number }).pile;
    if (typeof pile === "number") { hubStructure(state).pool += pile; delete (home.hub as { pile?: number }).pile; }
    state.surfaces = {};
  }
  for (const s of state.ships) {
    if (typeof s.sectorIndex !== "number" || !state.sectors[s.sectorIndex]) s.sectorIndex = state.galaxy.home;
    if (s.warp === undefined) s.warp = null;
    if (typeof s.damping !== "boolean") s.damping = true;
    if (typeof s.holding !== "string") s.holding = null;
    if (typeof s.surface !== "string") s.surface = null;
    if (typeof s.mining !== "number") s.mining = 0;
    if (typeof s.hold !== "object" || s.hold === null) s.hold = s.cargo > 0 ? { Ore: s.cargo } : {};
    if (s.mode !== "drive" && s.mode !== "fly") s.mode = "drive";
    if (s.figure === undefined) s.figure = null;
    if (s.figure && typeof s.figure.leg !== "number") { s.figure.leg = 0; s.figure.legTicks = 1; }
    if (s.pad === undefined) s.pad = null;
    if (typeof s.speed !== "number") { s.speed = 0; s.brad = bradOf(s.heading); s.turnTicks = 0; s.drive = { turn: 0, accel: 0 }; }
    if (s.pilot && typeof s.pilot.scoop !== "boolean") s.pilot.scoop = false;
    if (s.order && s.order.field === undefined) s.order.field = null;
    if (s.landed && s.landed !== "hub") { s.holding = s.landed; s.landed = null; }
    if (!Array.isArray(s.pieces) || !s.pieces.length) s.pieces = defaultHull(s.id);
  }
  for (const s of state.structures) {
    if (typeof s.lastPad !== "object" || s.lastPad === null) s.lastPad = {};
    if (s.id === "hub" && !s.pieces.some((q) => q.kind === "pad")) s.pieces.push(...hubPads());
  }
  state.v = 4;
  const sector = home;
  const shaped = sector.planets.every((p) => typeof p.shape === "string");
  const spaced = sector.planets.every((p, i) => (i === 0 ? p.orbit >= sector.star.radius * K.INNER_ORBIT_STAR_RADII : p.orbit - sector.planets[i - 1].orbit >= K.ORBIT_MIN_GAP - 1));
  if (shaped && spaced) return;
  const fresh = generateSector(sector.seed);
  if (!shaped) {
    sector.star.shape = fresh.star.shape; sector.star.spin = fresh.star.spin;
    sector.planets.forEach((p, i) => { const f = fresh.planets[i] ?? fresh.planets[0]; p.shape = f.shape; p.spin = f.spin; });
  }
  if (!spaced) {
    sector.planets.forEach((p, i) => { const f = fresh.planets[i] ?? fresh.planets[fresh.planets.length - 1]; p.orbit = f.orbit; p.period = f.period; p.speed = f.speed; });
    sector.hub.x = fresh.hub.x; sector.hub.y = fresh.hub.y;
    const hub = hubStructure(state); hub.x = sector.hub.x - HALF * K.SPACE_CELL_UNITS; hub.y = sector.hub.y - HALF * K.SPACE_CELL_UNITS;
  }
  for (const s of state.ships) {
    if (s.sectorIndex !== state.galaxy.home) continue;
    if (s.landed === "hub") { s.x = sector.hub.x + K.HUB_RADIUS * 1.6 * Math.cos(s.heading); s.y = sector.hub.y + K.HUB_RADIUS * 1.6 * Math.sin(s.heading); s.vx = s.vy = 0; continue; }
    const p = planetById(state, s.holding);
    if (!p) continue;
    const { pos, vel } = planetAt(p, state.t);
    s.x = pos.x + Math.cos(s.heading) * p.radius * K.HOLD_RADII; s.y = pos.y + Math.sin(s.heading) * p.radius * K.HOLD_RADII; s.vx = vel.x; s.vy = vel.y;
  }
}

// The time the autopilot's profile takes over a straight distance from a closing speed: accelerate
// at the main engine to the limit, cruise, brake at the braking rate (plan 13, proposal 6). Gravity
// and the detour round the star are ignored, so this is a floor.
export function flightEta(dist: number, closingSpeed: number): number {
  const a = K.MAIN_ENGINE_ACCEL, b = BRAKE_ACCEL, vmax = K.CRAFT_SPEED_LIMIT;
  const v = clamp(closingSpeed, 0, vmax);
  const accelDist = (vmax * vmax - v * v) / (2 * a), brakeDist = (vmax * vmax) / (2 * b);
  if (accelDist + brakeDist >= dist) {
    const peak = Math.sqrt((2 * a * b * dist + b * v * v) / (a + b));
    return Math.max(0, (peak - v) / a) + peak / b;
  }
  return (vmax - v) / a + (dist - accelDist - brakeDist) / vmax + vmax / b;
}

export function orePos(state: WorldState, ore: Ore, t = state.t): { pos: Vec; vel: Vec; r: number } | null {
  const p = planetById(state, ore.planet);
  if (!p) return null;
  const { pos, vel } = planetAt(p, t);
  const r = ore.r0 + K.ORE_DRIFT * (t - ore.born);
  return { pos: { x: pos.x + Math.cos(ore.angle) * r, y: pos.y + Math.sin(ore.angle) * r }, vel, r };
}

// ---- one tick ----

export function step(state: WorldState, dt: number): void {
  const t = state.t;
  for (const ship of state.ships) controlShip(state, ship, dt);
  for (const ship of state.ships) moveShip(state, ship, dt);
  landShots(state);
  spillOre(state, dt, false);
  dropLostOre(state);
  for (const ship of state.ships) scoopNearby(state, ship, false);
  state.t = t + dt;
}

function controlShip(state: WorldState, ship: Ship, dt: number): void {
  // In the lane nothing steers; the ship arrives when the warp's time is up.
  if (ship.warp) { if (state.t >= ship.warp.t1) arriveWarp(state, ship); return; }
  if (ship.pilot) {
    if (state.t - ship.pilot.at > K.PILOT_DEADMAN) { ship.pilot.thrust = 0; ship.pilot.scoop = false; }
    if (ship.surface) {
      if (ship.pilot.aim !== null) ship.brad = bradOf(ship.pilot.aim);
      ship.drive = { turn: ship.pilot.turn, accel: Math.sign(ship.pilot.thrust) };
      ship.thrust = Math.max(0, ship.pilot.thrust);
      if (ship.pilot.scoop) mine(state, ship, dt);
      return;
    }
    ship.heading = ship.pilot.aim !== null ? ship.pilot.aim : norm(ship.heading + ship.pilot.turn * K.TURN_RATE * dt);
    ship.thrust = Math.max(0, ship.pilot.thrust);
    if ((ship.landed || ship.holding) && ship.thrust > 0) launch(state, ship);
    return;
  }
  if (!ship.order) { ship.thrust = 0; ship.drive = { turn: 0, accel: 0 }; return; }
  autopilot(state, ship, ship.order, dt);
}

function launch(state: WorldState, ship: Ship, towards?: Vec): void {
  if (towards) ship.heading = Math.atan2(towards.y - ship.y, towards.x - ship.x);
  ship.landed = null; ship.holding = null; leavePad(ship);
  ship.launchedAt = state.t;
}

// A ship inside a planet's space moving slowly with the planet holds there, riding with it, until
// a thrust or an order launches it (plan 13: arrival is entering the planet's space).
function hold(state: WorldState, ship: Ship, p: Planet): void {
  const { vel } = planetAt(p, state.t);
  ship.holding = p.id; ship.vx = vel.x; ship.vy = vel.y; ship.thrust = 0;
  if (!p.explored) { p.explored = true; log(state, `${ship.name} discovered ${p.name}`); }
  settleOnPad(state, ship, state.structures.filter((s) => s.plane === "space" && s.planet === p.id));
}
function holdIfArrived(state: WorldState, ship: Ship): void {
  if (ship.thrust > 0 || state.t < ship.launchedAt + MECO + LAUNCH_THRUST_TIME) return;
  for (const p of sectorOf(state, ship).planets) {
    const { pos, vel } = planetAt(p, state.t);
    if (Math.hypot(ship.x - pos.x, ship.y - pos.y) > spaceRadius(p) || Math.hypot(ship.vx - vel.x, ship.vy - vel.y) > K.ARRIVE_SPEED) continue;
    hold(state, ship, p);
    if (ship.pilot) log(state, `${ship.name} holding at ${p.name}`);
    return;
  }
}

// Hand mining (plan 16): a ship over a field takes one ore per HAND_SCOOP_PERIOD while scooping.
function mine(state: WorldState, ship: Ship, dt: number): boolean {
  const p = planetById(state, ship.surface);
  if (!p || ship.cargo >= K.CARGO_CAP) return false;
  const layout = layoutOf(state, p), i = fieldAt(layout, ship.x, ship.y);
  if (i < 0) { ship.mining = 0; return false; }
  const left = fieldsLeft(state, p);
  if (left[i] <= 0) return false;
  ship.mining += dt / K.HAND_SCOOP_PERIOD;
  while (ship.mining >= 1 && left[i] > 0 && ship.cargo < K.CARGO_CAP) { ship.mining -= 1; left[i]--; addToHold(ship, layout.fields[i].ore); }
  return true;
}

// A straight line that crosses the star's well is bent round it: the target for direction
// becomes a waypoint beside the star, while braking still measures the real distance.
function avoidStar(state: WorldState, ship: Ship, target: Vec): Vec {
  if (ship.surface) return target;
  const avoid = sectorOf(state, ship).star.radius * 2.5;
  const dx = target.x - ship.x, dy = target.y - ship.y, dist = Math.hypot(dx, dy);
  if (dist < 1) return target;
  const ux = dx / dist, uy = dy / dist;
  const proj = clamp(-(ship.x * ux + ship.y * uy), 0, dist);
  const cx = ship.x + ux * proj, cy = ship.y + uy * proj, cd = Math.hypot(cx, cy);
  if (cd >= avoid || proj <= 0 || proj >= dist || Math.hypot(ship.x, ship.y) < avoid) return target;
  const side = cd > 1 ? { x: cx / cd, y: cy / cd } : { x: -uy, y: ux };
  return { x: side.x * avoid * 1.3, y: side.y * avoid * 1.3 };
}

// The field a surface scoop order works: the one asked for, else the nearest with ore left, kept
// on the order once chosen so the choice cannot flip between two fields at like distances.
function targetField(state: WorldState, ship: Ship, p: Planet, order: Order): number {
  const layout = layoutOf(state, p), left = fieldsLeft(state, p);
  if (order.field !== null && layout.fields[order.field] && left[order.field] > 0) return order.field;
  let best = -1, bestD = Infinity;
  layout.fields.forEach((f, i) => { if (left[i] <= 0) return; const d = Math.hypot((f.x + 0.5) * K.CELL_UNITS - ship.x, (f.y + 0.5) * K.CELL_UNITS - ship.y); if (d < bestD) { bestD = d; best = i; } });
  order.field = best >= 0 ? best : null;
  return best;
}

function autopilot(state: WorldState, ship: Ship, order: Order, dt: number): void {
  const hub = homeSector(state).hub;
  const finish = (line?: string) => { ship.order = null; ship.thrust = 0; if (line) log(state, line); };
  if (order.kind === "warp") {
    // To the sector's edge nearest the lane as an ordinary move, then the lane (plan 41).
    const to = Number(order.target), g = galaxy(state), lane = laneBetween(g, ship.sectorIndex, to);
    if (!lane) return finish();
    const edge = laneEdgePoint(g, sectorOf(state, ship), ship.sectorIndex, to);
    if (!ship.surface && Math.hypot(ship.x - edge.x, ship.y - edge.y) <= K.WARP_EDGE_RADIUS) { beginWarp(state, ship, lane, to); return; }
    steer(state, ship, order, edge, { x: 0, y: 0 }, K.DOCK_RADIUS, dt);
    return;
  }
  if ((order.kind === "haul" || order.kind === "return") && ship.sectorIndex !== state.galaxy.home) return finish(`${ship.name} is not in the hub's sector`);
  const planet = planetById(state, order.target);
  if (order.kind === "go" || order.kind === "build") {
    if (!planet) return finish();
    const { pos, vel } = planetAt(planet, state.t);
    const there = ship.holding === planet.id || ship.surface === planet.id;
    const inSpace = !ship.surface && Math.hypot(ship.x - pos.x, ship.y - pos.y) <= spaceRadius(planet) && Math.hypot(ship.vx - vel.x, ship.vy - vel.y) <= K.ARRIVE_SPEED;
    if (there || inSpace) {
      if (!there) hold(state, ship, planet);
      if (order.kind === "build") {
        if (planet.extractor) return finish(`${ship.name} found an extractor at ${planet.name}`);
        if (!spend(ship, dockedStructure(state, ship), K.EXTRACTOR_COST)) return finish(`${ship.name} ${shortfall(ship, dockedStructure(state, ship)).toLowerCase()} for an extractor at ${planet.name}`);
        planet.extractor = { by: ship.name, builtAt: state.t, acc: 0 };
        return finish(`${ship.name} built an extractor at ${planet.name}`);
      }
      return finish(`${ship.name} arrived at ${planet.name}`);
    }
    steer(state, ship, order, pos, vel, planet.radius * K.HOLD_RADII, dt);
    return;
  }
  if (order.kind === "scoop") {
    if (!planet) return finish();
    if (ship.cargo >= K.CARGO_CAP) return finish(`${ship.name} cargo full at ${planet.name}`);
    if (ship.surface === planet.id) {
      const i = targetField(state, ship, planet, order);
      if (i < 0) return finish(`${ship.name} found no ore left on ${planet.name}`);
      const layout = layoutOf(state, planet), f = layout.fields[i];
      if (fieldAt(layout, ship.x, ship.y) === i) { mine(state, ship, dt); ship.drive = { turn: 0, accel: ship.speed > 0 ? -1 : 0 }; ship.thrust = 0; order.exe = "MINING"; return; }
      const cell = (v: number) => Math.floor(v / K.CELL_UNITS);
      const way = surfaceWaypoint(layout.side, blockedAt(state, planet, ship.mode), [cell(ship.x), cell(ship.y)], [f.x, f.y]);
      if (!way) return finish(`${ship.name} found no way to the field on ${planet.name}`);
      drive(ship, order, { x: (way[0] + 0.5) * K.CELL_UNITS, y: (way[1] + 0.5) * K.CELL_UNITS });
      return;
    }
    const chunk = nearestOre(state, ship, planet.id);
    if (!chunk) return finish(`${ship.name} found no ore at ${planet.name}`);
    const at = orePos(state, chunk)!;
    steer(state, ship, order, at.pos, at.vel, K.SCOOP_RADIUS * 0.5, dt, true);
    return;
  }
  if (ship.landed === "hub") {
    if (order.kind === "haul" && ship.cargo > 0) {
      hubStructure(state).pool += ship.cargo;
      const n = ship.cargo; ship.cargo = 0; ship.hold = {};
      return finish(`${ship.name} unloaded ${n} ore at the hub`);
    }
    return finish(`${ship.name} docked at the hub`);
  }
  steer(state, ship, order, { x: hub.x, y: hub.y }, { x: 0, y: 0 }, K.DOCK_RADIUS * 0.6, dt);
}

function nearestOre(state: WorldState, ship: Ship, planetId: string): Ore | null {
  let best: Ore | null = null, bestD = Infinity;
  for (const o of state.ore) {
    if (o.planet !== planetId) continue;
    const at = orePos(state, o); if (!at) continue;
    const d = Math.hypot(at.pos.x - ship.x, at.pos.y - ship.y);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}

// Landroid's autopilot in spirit: lead the target, brake inside the braking distance, lift off and
// launch first if on a surface, docked or holding. Gravity is fed forward so the thrust command
// cancels the local well; a surface has none.
// The autopilot drives like a player: turn toward the point, the key held while the nose is near
// it, the brake when the point is close.
function drive(ship: Ship, order: Order, target: Vec): void {
  const want = bradOf(Math.atan2(target.y - ship.y, target.x - ship.x));
  let diff = ((want - ship.brad) % K.BRADS + K.BRADS * 1.5) % K.BRADS - K.BRADS / 2;
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const turn = Math.abs(diff) < 0.5 ? 0 : Math.sign(diff);
  const facing = Math.abs(diff) <= K.BRADS / 16, there = dist < K.OBSTACLE_AHEAD;
  ship.drive = { turn, accel: there ? -1 : facing ? 1 : ship.speed > 3 ? -1 : 0 };
  ship.thrust = ship.drive.accel > 0 ? 1 : 0;
  order.exe = "DRIVING";
}

function steer(state: WorldState, ship: Ship, order: Order, target: Vec, targetVel: Vec, arrive: number, dt: number, scooping = false): void {
  if (ship.surface && !(order.kind === "scoop" && order.target === ship.surface)) { liftOff(state, ship); return; }
  if (ship.landed || ship.holding) launch(state, ship, target);
  if (state.t < ship.launchedAt + LAUNCH_THRUST_TIME) { ship.thrust = 1; order.exe = "LAUNCHING"; return; }
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const vmax = Math.min(K.CRAFT_SPEED_LIMIT, Math.sqrt(2 * BRAKE_ACCEL * Math.max(dist - arrive, 0)));
  const way = avoidStar(state, ship, target);
  const wx = way.x - ship.x, wy = way.y - ship.y, wd = Math.hypot(wx, wy);
  const ux = wd > 0 ? wx / wd : 0, uy = wd > 0 ? wy / wd : 0;
  const dvx = ux * vmax + targetVel.x - ship.vx, dvy = uy * vmax + targetVel.y - ship.vy;
  const g = !ship.surface && state.t > ship.launchedAt + MECO ? gravityAt(sectorOf(state, ship), state.t, ship) : { x: 0, y: 0 };
  const cx = dvx / K.AUTOPILOT_RESPONSE - g.x, cy = dvy / K.AUTOPILOT_RESPONSE - g.y;
  const mag = Math.hypot(cx, cy);
  ship.heading = mag > 1 ? Math.atan2(cy, cx) : ship.heading;
  ship.thrust = clamp(mag / K.MAIN_ENGINE_ACCEL, 0, 1);
  const relSpeed = Math.hypot(ship.vx - targetVel.x, ship.vy - targetVel.y);
  const braking = (relSpeed * relSpeed) / (2 * BRAKE_ACCEL);
  order.exe = scooping ? "SCOOPING" : dist - arrive > braking ? "CHASING" : "APPROACHING";
}

function moveShip(state: WorldState, ship: Ship, dt: number): void {
  const t = state.t, sector = sectorOf(state, ship);
  if (ship.warp) return;
  if (ship.landed === "hub") { ship.vx = ship.vy = 0; ship.thrust = 0; return; }
  if (ship.holding) {
    const p = planetById(state, ship.holding);
    if (!p) { ship.holding = null; return; }
    const before = planetAt(p, t).pos, after = planetAt(p, t + dt);
    ship.x += after.pos.x - before.x; ship.y += after.pos.y - before.y;
    ship.vx = after.vel.x; ship.vy = after.vel.y; ship.thrust = 0;
    return;
  }
  if (ship.surface) { surfaceTicks(state, ship, dt); return; }
  if (t > ship.launchedAt + MECO) {
    const g = gravityAt(sector, t, ship);
    ship.vx += g.x * dt; ship.vy += g.y * dt;
  }
  if (ship.thrust > 0) {
    const a = K.MAIN_ENGINE_ACCEL * ship.thrust * dt;
    ship.vx += Math.cos(ship.heading) * a; ship.vy += Math.sin(ship.heading) * a;
  }
  if (ship.damping && ship.thrust === 0) {
    const drag = Math.max(0, 1 - K.DAMPING_DRAG * dt);
    ship.vx *= drag; ship.vy *= drag;
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > K.CRAFT_SPEED_LIMIT) { ship.vx *= K.CRAFT_SPEED_LIMIT / speed; ship.vy *= K.CRAFT_SPEED_LIMIT / speed; }
  ship.x += ship.vx * dt; ship.y += ship.vy * dt;
  collide(state, ship);
  if (!ship.order) holdIfArrived(state, ship);
}

// The surface runs Bolo's tank (sources/bolo-reference.md): 50 ticks a second inside the sim's
// step, speed in units a tick capped by the terrain under the ship (flats 12, rock 0 when driving;
// flight 16 over anything), 0.25 a tick of acceleration or brake with the key held, coasting with
// none unless the damping toggle (Bolo's auto-slowdown) is on, a turn of 1 brad a tick at half
// rate for its first ten ticks, movement checked per axis 64 units ahead: a blocked axis stops, the
// other slides, fully blocked sheds 1 unit a tick. Positions are integers.
function nearestFree(side: number, blocked: (x: number, y: number) => boolean, x: number, y: number): [number, number] {
  for (let ring = 1; ring < side; ring++) for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
    const cx = x + dx, cy = y + dy;
    if (cx >= 0 && cy >= 0 && cx < side && cy < side && !blocked(cx, cy)) return [cx, cy];
  }
  return [x, y];
}
export const bradOf = (heading: number): number => ((Math.round((heading / (2 * Math.PI)) * K.BRADS) % K.BRADS) + K.BRADS) % K.BRADS;
export const headingOf = (brad: number): number => norm((brad / K.BRADS) * 2 * Math.PI);
function surfaceTicks(state: WorldState, ship: Ship, dt: number): void {
  const p = planetById(state, ship.surface);
  if (!p) { ship.surface = null; return; }
  const layout = layoutOf(state, p), span = surfaceSpan(layout), blocked = blockedAt(state, p, ship.mode), walk = blockedAt(state, p, "drive");
  const cell = (v: number) => Math.floor(v / K.CELL_UNITS);
  // The tick count comes from the clock, so a 50 ms step runs two ticks then three (the sim's 20 Hz against Bolo's 50).
  const ticks = Math.floor((state.t + dt) / K.SURFACE_TICK + 1e-9) - Math.floor(state.t / K.SURFACE_TICK + 1e-9);
  for (let n = ticks; n > 0; n--) {
    if (ship.drive.turn) {
      ship.turnTicks++;
      const rate = (ship.turnTicks <= K.TURN_WARMUP_TICKS ? 0.5 : 1) * K.TURN_BRADS;
      ship.brad = ((ship.brad + ship.drive.turn * rate) % K.BRADS + K.BRADS) % K.BRADS;
    } else ship.turnTicks = 0;
    const cap = ship.mode === "fly" ? K.CAP_FLIGHT : layout.rockAt(cell(ship.x), cell(ship.y)) ? K.CAP_ROCK : K.CAP_FLATS;
    if (ship.drive.accel > 0) ship.speed = Math.min(ship.speed + K.DRIVE_ACCEL, Math.max(cap, Math.min(ship.speed, cap)));
    else if (ship.drive.accel < 0) ship.speed = Math.max(0, ship.speed - K.DRIVE_BRAKE);
    else if (ship.damping) ship.speed = Math.max(0, ship.speed - K.AUTO_SLOW);
    if (ship.speed > cap) ship.speed = Math.max(cap, ship.speed - K.DRIVE_ACCEL);
    const a = headingOf(ship.brad), dx = Math.cos(a) * ship.speed, dy = Math.sin(a) * ship.speed;
    const aheadX = ship.x + dx + Math.sign(dx) * K.OBSTACLE_AHEAD, aheadY = ship.y + dy + Math.sign(dy) * K.OBSTACLE_AHEAD;
    let okX = dx !== 0 && aheadX >= 0 && aheadX < span && !blocked(cell(aheadX), cell(ship.y));
    let okY = dy !== 0 && aheadY >= 0 && aheadY < span && !blocked(cell(ship.x), cell(aheadY));
    // A corner ahead on the diagonal blocks the slower axis, so the ship cannot slip into a cell's corner.
    if (okX && okY && blocked(cell(aheadX), cell(aheadY))) { if (Math.abs(dx) >= Math.abs(dy)) okY = false; else okX = false; }
    if (blocked(cell(ship.x), cell(ship.y))) {
      // On a solid: nudged off 1 unit an axis a tick toward the nearest clear cell, speed minus 1.
      const [cx, cy] = nearestFree(layout.side, blocked, cell(ship.x), cell(ship.y));
      ship.x += Math.sign(cx - cell(ship.x)); ship.y += Math.sign(cy - cell(ship.y)); ship.speed = Math.max(0, ship.speed - 1); okX = okY = false;
    }
    if (okX) ship.x = Math.round(ship.x + dx);
    if (okY) ship.y = Math.round(ship.y + dy);
    if (!okX && !okY && ship.speed > 0) ship.speed = Math.max(0, ship.speed - K.WALL_SLOW);
    if (ship.figure) tickFigure(state, ship, p, walk);
  }
  ship.heading = headingOf(ship.brad);
  const a = headingOf(ship.brad), perSecond = ship.speed / K.SURFACE_TICK;
  ship.vx = Math.cos(a) * perSecond; ship.vy = Math.sin(a) * perSecond;
}

// Ships pass through bodies (plan 12: collision is with fixed structures only) and only the hub
// cube is solid; drifting slowly beside it docks.
function collide(state: WorldState, ship: Ship): void {
  if (ship.sectorIndex !== state.galaxy.home) return;
  const { hub } = homeSector(state), t = state.t;
  const dh = Math.hypot(ship.x - hub.x, ship.y - hub.y);
  if (dh < K.HUB_RADIUS) {
    const k = K.HUB_RADIUS / Math.max(dh, 1);
    ship.x = hub.x + (ship.x - hub.x) * k; ship.y = hub.y + (ship.y - hub.y) * k;
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  const wantsToDock = ship.order ? ship.order.kind === "haul" || ship.order.kind === "return" : ship.thrust === 0;
  if (dh < K.DOCK_RADIUS && speed < K.DOCK_SPEED && wantsToDock && t > ship.launchedAt + MECO + LAUNCH_THRUST_TIME) {
    ship.landed = "hub"; ship.vx = ship.vy = 0;
    if (ship.pilot) log(state, `${ship.name} docked at the hub`);
    settleOnPad(state, ship, [hubStructure(state)]);
  }
}

// Extractors spill ore at Richness per minute. Chunks are born on the planet's surface and drift
// outward at a constant rate, so their position is a function of time (plan 31, drift).
function spillOre(state: WorldState, elapsed: number, bulk: boolean): string[] {
  const lines: string[] = [];
  for (const p of allPlanets(state)) {
    if (!p.extractor) continue;
    p.extractor.acc += p.richness * K.ORE_PER_RICHNESS_PER_SECOND * elapsed;
    const n = Math.floor(p.extractor.acc);
    if (n <= 0) continue;
    p.extractor.acc -= n;
    let spawned = 0, here = state.ore.filter((o) => o.planet === p.id).length;
    const lifetime = K.ORE_LOSE_RANGE / K.ORE_DRIFT, window = Math.min(elapsed, lifetime);
    for (let k = 0; k < n && here < K.ORE_CHUNK_CAP; k++, here++) {
      const born = bulk ? state.t + elapsed - window + ((k + 0.5) / Math.min(n, K.ORE_CHUNK_CAP)) * window : state.t;
      const angle = ((state.nextId * 2.399) % (2 * Math.PI));
      state.ore.push({ id: `o${state.nextId++}`, planet: p.id, angle, r0: p.radius * 1.5 + K.ORE_SPAWN_GAP, born });
      spawned++;
    }
    if (bulk) lines.push(`extractor at ${p.name} spilled ${n} ore, ${spawned} still loose`);
  }
  return lines;
}

function dropLostOre(state: WorldState): number {
  const before = state.ore.length;
  state.ore = state.ore.filter((o) => {
    const p = planetById(state, o.planet);
    if (!p) return false;
    const r = o.r0 + K.ORE_DRIFT * (state.t - o.born);
    return r < p.radius + K.ORE_LOSE_RANGE;
  });
  return before - state.ore.length;
}

function scoopNearby(state: WorldState, ship: Ship, bulk: boolean): number {
  if (ship.landed || ship.surface || ship.warp || ship.cargo >= K.CARGO_CAP) return 0;
  let took = 0;
  state.ore = state.ore.filter((o) => {
    if (ship.cargo >= K.CARGO_CAP || sectorIndexOfPlanet(state, o.planet) !== ship.sectorIndex) return true;
    const at = orePos(state, o); if (!at) return false;
    if (Math.hypot(at.pos.x - ship.x, at.pos.y - ship.y) > K.SCOOP_RADIUS) return true;
    addToHold(ship, "Ore"); took++;
    return false;
  });
  if (took && bulk) log(state, `${ship.name} scooped ${took} ore`);
  return took;
}

// ---- fast-forward ----

export function fastForward(state: WorldState, elapsed: number): string[] {
  if (elapsed <= 0) return [];
  const lines: string[] = [`away ${formatDuration(elapsed)}`];
  for (const s of state.ships) if (s.pilot) { s.pilot = null; s.thrust = 0; lines.push(`${s.name} stick released`); }
  if (elapsed <= K.FAST_FORWARD_TICK_LIMIT) {
    const before = state.log.length;
    for (let n = Math.round(elapsed / K.DT); n > 0; n--) step(state, K.DT);
    lines.push(...state.log.slice(before).map((l) => l.toLowerCase()));
    state.log.splice(before);
  } else {
    const t1 = state.t + elapsed;
    lines.push(...spillOre(state, elapsed, true));
    for (const ship of state.ships) {
      const p = planetById(state, ship.holding);
      if (p) {
        const a = planetAt(p, state.t).pos, b = planetAt(p, t1).pos;
        ship.x += b.x - a.x; ship.y += b.y - a.y;
      }
      if (ship.warp) lines.push(...finishWarp(state, ship, t1));
      else if (ship.order) lines.push(...completeOrder(state, ship, ship.order, elapsed, t1));
    }
    state.t = t1;
    const lost = dropLostOre(state);
    if (lost) lines.push(`${lost} ore drifted off`);
  }
  // A gap under ten seconds is a hibernation wake, not an absence: apply it, say nothing.
  if (elapsed < 10) return [];
  for (const l of lines) log(state, l);
  return lines.map((l) => l.toUpperCase());
}

// A warp in flight at t1: arrived, or still in the lane.
function finishWarp(state: WorldState, ship: Ship, t1: number): string[] {
  const w = ship.warp!, g = galaxy(state);
  if (t1 < w.t1) return [`${ship.name} in the lane to ${g.sectors[w.to].name}`];
  arriveWarp(state, ship);
  return [state.log.pop()!.toLowerCase()];
}
function completeOrder(state: WorldState, ship: Ship, order: Order, elapsed: number, t1: number): string[] {
  const hub = homeSector(state).hub, planet = planetById(state, order.target);
  const flightTime = (to: Vec) => 2 * Math.sqrt(Math.hypot(to.x - ship.x, to.y - ship.y) / BRAKE_ACCEL) * 1.3 + LAUNCH_THRUST_TIME + 5;
  const settle = (at: Vec, landed: string | null, holding: string | null, vel: Vec) => {
    ship.x = at.x; ship.y = at.y; ship.vx = vel.x; ship.vy = vel.y; ship.landed = landed; ship.holding = holding; ship.thrust = 0; ship.order = null; leavePad(ship);
    settleOnPad(state, ship, landed === "hub" ? [hubStructure(state)] : state.structures.filter((s) => s.plane === "space" && s.planet === holding));
  };
  if (order.kind === "scoop" && planet && ship.surface === planet.id) {
    const i = targetField(state, ship, planet, order), left = fieldsLeft(state, planet);
    if (i < 0) { ship.order = null; return [`${ship.name} found no ore left on ${planet.name}`]; }
    const f = layoutOf(state, planet).fields[i], centre = { x: (f.x + 0.5) * K.CELL_UNITS, y: (f.y + 0.5) * K.CELL_UNITS };
    const flight = (Math.hypot(centre.x - ship.x, centre.y - ship.y) / (K.CAP_FLATS / K.SURFACE_TICK)) * 1.3 + 5;
    const take = Math.min(K.CARGO_CAP - ship.cargo, left[i], Math.max(0, Math.floor((elapsed - flight) / K.HAND_SCOOP_PERIOD)));
    addToHold(ship, f.ore, take); left[i] -= take;
    ship.x = centre.x; ship.y = centre.y; ship.vx = ship.vy = 0; ship.thrust = 0;
    if (ship.cargo >= K.CARGO_CAP || left[i] <= 0) ship.order = null;
    return [`${ship.name} mined ${take} ore on ${planet.name}`];
  }
  const lifted: string[] = [];
  if (ship.surface) { liftOff(state, ship); lifted.push(state.log.pop()!.toLowerCase()); elapsed -= LAUNCH_THRUST_TIME; }
  if (order.kind === "warp") {
    // The flight to the edge like any move, then the lane's time; a warp in flight at t1 stays in flight.
    const to = Number(order.target), g = galaxy(state), lane = laneBetween(g, ship.sectorIndex, to);
    if (!lane) { ship.order = null; return lifted; }
    const edge = laneEdgePoint(g, sectorOf(state, ship), ship.sectorIndex, to), eta = flightTime(edge);
    if (elapsed < eta) return [...lifted, `${ship.name} still under way to the edge`];
    ship.x = edge.x; ship.y = edge.y;
    beginWarp(state, ship, lane, to, t1 - elapsed + eta);
    return [...lifted, ...finishWarp(state, ship, t1)];
  }
  if (order.kind === "go" || order.kind === "build") {
    if (!planet) { ship.order = null; return lifted; }
    const eta = flightTime(planetAt(planet, state.t).pos);
    if (elapsed < eta) return [...lifted, `${ship.name} still under way to ${planet.name}`];
    const { pos, vel } = planetAt(planet, t1);
    const a = Math.atan2(ship.y - pos.y, ship.x - pos.x);
    settle({ x: pos.x + Math.cos(a) * planet.radius * K.HOLD_RADII, y: pos.y + Math.sin(a) * planet.radius * K.HOLD_RADII }, null, planet.id, vel);
    planet.explored = true;
    if (order.kind === "build" && !planet.extractor && spend(ship, dockedStructure(state, ship), K.EXTRACTOR_COST)) {
      planet.extractor = { by: ship.name, builtAt: state.t + eta, acc: 0 };
      const lines = [...lifted, `${ship.name} built an extractor at ${planet.name}`];
      lines.push(...spillOre(state, Math.max(0, elapsed - eta), true));
      return lines;
    }
    return [...lifted, `${ship.name} arrived at ${planet.name}`];
  }
  if (order.kind === "scoop") {
    if (!planet) { ship.order = null; return lifted; }
    const chunks = state.ore.filter((o) => o.planet === planet.id);
    const room = K.CARGO_CAP - ship.cargo;
    const take = Math.min(room, chunks.length);
    const eta = flightTime(planetAt(planet, state.t).pos) + take * 10;
    if (elapsed < eta) return [...lifted, `${ship.name} still scooping at ${planet.name}`];
    const taken = new Set(chunks.slice(0, take).map((o) => o.id));
    state.ore = state.ore.filter((o) => !taken.has(o.id));
    addToHold(ship, "Ore", take);
    const { pos, vel } = planetAt(planet, t1);
    settle({ x: pos.x + planet.radius * 1.5 + K.ORE_SPAWN_GAP, y: pos.y }, null, planet.id, vel);
    return [...lifted, `${ship.name} scooped ${take} ore at ${planet.name}`];
  }
  const eta = flightTime(hub);
  if (elapsed < eta) return [...lifted, `${ship.name} still under way to the hub`];
  settle({ x: hub.x + K.HUB_RADIUS * 1.6, y: hub.y }, "hub", null, { x: 0, y: 0 });
  if (order.kind === "haul" && ship.cargo > 0) {
    const n = ship.cargo; hubStructure(state).pool += n; ship.cargo = 0; ship.hold = {};
    return [...lifted, `${ship.name} unloaded ${n} ore at the hub`];
  }
  return [...lifted, `${ship.name} docked at the hub`];
}

export function formatDuration(s: number): string {
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
}

function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)); }
function norm(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }