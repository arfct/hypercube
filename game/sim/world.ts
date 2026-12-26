// The world: a galaxy's visited sectors plus ships, loose ore, structures and the log. step()
// advances it one fixed tick; fastForward() covers the time nobody was connected, in closed form
// where it can. Every ship is in one sector (ship.sectorIndex), positions in that sector's units;
// a warp (plan 41) carries it along a lane to another, generated from its seed on first arrival.
// Two flight planes (plan 16): space, where positions are sector units, and a planet's surface,
// where a ship's position is in that surface's own units while ship.surface names the planet.
import * as K from "./constants.js";
import { validOrient, tiltOf, hasSides, canTip, dirOfOrient, orientOfDir, orientOf, fitOrient, yawOrient } from "./orient.js";
import { generateSector, generateMoons, hostMoons, planetAt, gravityAt, timeOrbits, type Sector, type Planet, type Vec } from "./universe.js";
import { edgeNear, edgePoint, acrossEdge, nextFaceEdge, surfaceLayout, surfaceSpan, fieldAt, fieldCentre, surfaceWaypoint, homeFace, faceCellAlong, cellDirection, findPath, pathLength, CLEAR, ROCK, RANGE, OFF, type Layout } from "./surface.js";
import { revealAround, revealBase, isRevealed } from "./fog.js";
import { facesOf, faceNumeral } from "./faces.js";
import { galaxyOf, laneBetween, warpSeconds, type Galaxy, type Lane } from "./galaxy.js";
import { TYPE_ORES, surfaceType } from "./surface.js";
import { BLOCKS, RECIPES, blockOf, isBlockId, machineOf, DRILL_BONUS, DRILLS_MAX, LIGHT_MIN, LIGHT_MAX, ACCEL_MIN, ACCEL_MAX, KIT_FUEL, GAS_OF_KIND, NOT_IN_GAME, itemOf, bedOf, fuelsOf, reserveOf, shipSizeLimit, type BlockId } from "./catalog.js";
import { REACH, REACH_REFUSAL, reachOfPieces, dryFuelFor, type Reach } from "./reach.js";
import { newAccess, mayDock, mayTake, dockRefusal, editRefusal, takeRefusal, noteContribution, migrateAccess, refreshNames, setMember, setOpen, renameBase, type Access, type MemberRole } from "./access.js";
import { tickHazards, repairPiece } from "./hazard.js";
import { wreckLanding, recoverWreck, salvageWreck, abandonShip, type Wreck } from "./wreck.js";
import { disassemble } from "./disassemble.js";
import { totalOf, addItem, takeItem, fuelIn, costShortfall, spendCost, shipCapacity, structureCapacity, roomIn, weldedCount, tickGrid, type Items, type Batch, type PowerReport, type GridMember, type Grid } from "./economy.js";
import { actInventory, type InventoryMessage } from "./inventory.js";
import { isCoreFor, isBaseCore, tierOfCore, builtTier } from "./cores.js";
// NPC bases and trade (plans 33, 49): a station per seeded sector, its table and the trade message.
import { npcBaseOf, npcStructure, isNpcBase } from "./npc.js";
import { trade, emptyTrade, type TradeState } from "./trade.js";
// Research (plan 56): learn blocks, firsts, samples.
import { learn as learnBlock, learnReason, readUnread, tickResearch, finishResearch } from "./research.js";
// Drones and standing haul orders (plan 17) live in drones.ts; the hooks here are marked "drones".
import { runDrones, droneAct, migrateDrones, beginDronesAway, endDronesAway, dronesNeedSpill, type Drone, type DroneMessage } from "./drones.js";
import { emptyGoals, tickGoals, trackOf, guideFor, type GoalsState } from "./goals.js";
import { emptyJobs, tickJobs, deliverJob, type JobsState } from "./jobs.js";
// The ground start (plan 22): the home planet, the landing site, the rover, driving without thrust.
import { markHome, homePlanet, setDownHome, roverHull, driveReason, atHomeSite } from "./home.js";
import { shipMass, hullMass, encumbrance, wheelSpeedFactor, wheelAccelFactor, hoverAccelFactor } from "./mass.js";
// Crews (plan 57): the crew record and functions.
import { createDefaultCrew, arriveInCrew, migrateCrews, renameCrew, crewOf, type Crew } from "./crew.js";
import { sampleAt, takeSample, sampleWorth } from "./samples.js";

// warp: target is the destination sector's index as a string (plan 41).
// follow: target is another ship's id (plan 63); clear: harvest the rock at `cell` (plan 63).
export type OrderKind = "go" | "scoop" | "haul" | "return" | "warp" | "move" | "follow" | "clear";
// face: the face of the target body a field order is for, when it is not the ship's (plan 55).
// land: a go order that lands on this body when it arrives in its space (the MCP goto tool, plan 53).
// lift: a Return begun on the home planet's own surface, launching and flying back into its space before it lands.
export type Order = { kind: OrderKind; target: string | null; field: number | null; face?: number | null; issuedAt: number; exe: string; cell?: [number, number] | null; next?: number; sent?: boolean; land?: string | null; lift?: boolean };
// aim: a heading the stick asks for directly (a drag on a touch screen, plan 12); null means turn by rate.
// scoop: no longer read; mining is the figure's (Collect, plan 16). Kept so older clients' messages parse.
export type Pilot = { turn: number; thrust: number; aim: number | null; scoop: boolean; at: number; fast?: boolean };
// The figure out on a trip (plan 14, plan 16, Bolo's man): from the ship to a deposit, a load of
// four, a pause, back to wherever the ship is. Position in the surface's units; ticks counts the
// pause. The welding trips stay on the client.
// leg and legTicks ease each leg: the tick into the leg and the leg's length at the pace of a straight walk.
// task "clear" (plan 54) walks to a rock cell (`cell`, y * side + x) and clears it for one Stone a level (plan 36).
// path: the cells of the walk (y * side + x), planned round rock and structures; at: the next one.
export type Figure = { task: "mine" | "clear" | "sample"; collect?: boolean; field: number; cell?: number; phase: "going" | "working" | "return"; x: number; y: number; ticks: number; load: number; ore: string; leg: number; legTicks: number; path?: number[]; at?: number };
export type SurfaceMode = "drive" | "fly";
// On a surface a ship is Bolo's tank: speed in units a tick, heading in brads, turnTicks the
// length of the turn so far (the first ten run at half rate), drive the inputs for the next ticks.
export type Ship = {
  id: string; name: string; x: number; y: number; vx: number; vy: number; heading: number; thrust: number;
  // items: the cargo by kind (plan 46); power: its grid's Power this tick (plan 48); drilling: it mined this tick.
  // process: the raws in this inventory a refiner may take (issue #274), switched on row by row; absent, none.
  process?: string[];
  items: Items; power?: PowerReport; drilling?: boolean; landed: string | null; holding: string | null; surface: string | null; face?: number | null; crossed?: boolean; mode: SurfaceMode; mining: number; figure: Figure | null;
  pad: { structure: string; piece: string } | null;
  // The last pose taken from the ship's client (docs/netcode.md), against which the next is paced.
  posed?: { x: number; y: number; t: number; sector: number; surface: string | null; face: number | null };
  speed: number; brad: number; turnTicks: number; drive: { turn: number; accel: number; fast?: boolean };
  launchedAt: number; order: Order | null; pilot: Pilot | null; damping: boolean; online: boolean; lastSeen: number;
  // Shift held under the autopilot (issue 192): the sim time of the client's last boost message; the
  // surface speed cap is raised by FAST_CAP while it is under PILOT_DEADMAN old, as the stick's fast is.
  boostAt?: number;
  // The orders waiting after `order` (plan 63), as the client sent them; each is validated again when it starts.
  queue?: ClientOrder[];
  // The sector the ship is in, and the warp in flight (plan 41): from and to are sector indices, t0 and t1 sim times.
  sectorIndex: number; warp: Warp | null;
  // The ship's own pieces on its SHIP_CELLS grid (plan 22), edited at the ship level like a structure's.
  pieces: Piece[];
  // What is left of each fuel item last fed to the fuel thrusters, as a share of one, by item (plan 47).
  burn: Record<string, number>;
  // The hazard of the surface the ship is on (plan 40, sim/hazard.ts): its planet and the seconds toward the next point of damage.
  hazard?: { planet: string; acc: number } | null;
  // loaner: the ship is the loaner its owner flies while their own lies wrecked (plan 40, sim/wreck.ts).
  loaner?: boolean;
  // When the ship last placed or welded a piece (sim time), for the crew panel's BUILDING (plan 23).
  builtAt?: number;
  // The crew this ship belongs to (plan 57).
  crew?: { crewId: string };
  // Unread Data from samples/records (plan 56).
  unread?: number;
  // Where the ship last stood on each body it lifted off (plan 72, Decision 7), by body id: the face and
  // the cell. A landing with no base, wreck or face chosen sets down there. Absent on a ship stored before.
  lastAt?: Record<string, LastAt>;
};
export type LastAt = { face: number; x: number; y: number };
export type Warp = { from: number; to: number; t0: number; t1: number };
// kind: the raw it is, the planet's primary ore; chunks stored before kinds are Regolith.
// Loose ore in a planet's space. An Extractor's chunk drifts out to its rest radius and stays there (issue 205);
// jettisoned cargo (jettisoned set) drifts on and is lost past ORE_LOSE_RANGE.
export type Ore = { id: string; planet: string; angle: number; r0: number; born: number; kind?: string; jettisoned?: boolean };
// A piece on a structure's grid (plan 21): one whole cell, laid as a frame and welded by a figure (plan 14).
// kind is the shape (plan 21; flat lies on the foundation), block what it is (plan 47). An Extractor
// is the planet's one extractor while it stands; acc is its spill accumulator. weldedAt orders
// Power's dispatch and darkness; batch, dark, charge and fuelLeft are a machine's, a store's and a
// burner's state (plans 46, 48).
export type PieceKind = "cube" | "slope" | "corner" | "inner" | "flat";
export type Profile = "straight" | "convex" | "concave";
// removeAt: the sim time a delete shot lands, when one is in flight for the piece; removeBy the ship that fired it.
// orient: one of the 24 quarter-turn orientations (plan 42, sim/orient.ts), 4 * tilt + yaw; dir is the yaw's low side
// (the upright model the orientation turns), "" for a cube or a flat piece, which store 0.
export type Piece = { id: string; x: number; y: number; z: number; kind: PieceKind; dir: string; orient: number; profile: Profile; color: string; welded: boolean; by: string; block: BlockId; removeAt?: number | null; removeBy?: string; acc?: number; rocks?: number;
  weldedAt?: number; batch?: Batch | null; dark?: boolean; charge?: number; fuelLeft?: number; paused?: boolean;
  // recipes: the recipes set on a lab (plan 64); absent is none, and it then makes nothing.
  recipes?: string[];
  // stalled: its output has had no room since it last delivered, and the log has said so once (plan 72, bug 9).
  stalled?: boolean;
  // damage: points lost of the block's hit points (plan 40, sim/hazard.ts); absent is none.
  damage?: number;
  // lent: a loaner's piece (plan 40, sim/wreck.ts), which returns nothing when ground and drops nothing when it falls.
  lent?: boolean };
// A structure (plan 16): a 12 x 12 x 3 grid (28 x 28 x 3 on a surface, plan 60) anchored to coordinates. In space, (x, y) is the grid
// origin as an offset from its planet; on a surface it is the origin cell. Every structure is a
// player's base or an NPC base (plan 49): the world founds none for its players (plan 22). items is the pool by kind, where hauled cargo unloads and what welding draws on.
// lastPad: per player name, the pad they last set down on here; pads are not owned, the choice only leans on it (plan 23).
export type Structure = { id: string; name: string; planet: string | null; face?: number; plane: "space" | "surface"; x: number; y: number; by: string; pieces: Piece[]; items: Items; process?: string[]; power?: PowerReport; foundedAt: number; lastPad: Record<string, string>;
  // Who may dock, build and take from the pool (plan 23; sim/access.ts).
  access?: Access;
  // The Computer's Record reading (plan 56): when the current Record began.
  recordAt?: number };
// What players change on a surface, filed by body and face (surfaceKey, plan 54): ore left per
// field, the rock cells cleared, and the cells each crew has seen (fog of war, sim/fog.ts).
export type SurfaceState = { fields: number[]; cleared?: number[]; revealed?: Record<string, string>; samples?: Record<number, number>; scans?: Record<string, string[]> };
// scans: per crew (or ship with no crew), the raws its Material sensor scanned this face for (plan 47, 2026-11-15).
// samples: per sample cell (sim/samples.ts), the sim time it was last taken; it regrows a day later.
// The galaxy (plan 41): the sector count (a world setting), the home sector's index and the visited
// indices; positions and lanes are derived from the seed by galaxyOf. sectors holds the state of
// every visited sector by index; the home planet is in the home sector. One clock runs every sector.
export type GalaxyState = { count: number; home: number; visited: number[] };
// goals: the goals track's progress per base (plan 52, sim/goals.ts).
// trade: standing and the Exotic row's daily count at NPC bases (plan 33, trade.ts).
// jobs: the home depot's carry jobs (plan 34, sim/jobs.ts).
// reached: per crew track and surface key, the faces a crew has crossed to (plan 55's first-crossing log line).
// crews: the crew records (plan 57), defaultCrew is the id of the world's default crew.
export type WorldState = { fog?: { key: string; bits: string } | null; heard?: string[]; reached?: Record<string, boolean>; v: 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27; trade: TradeState; drones: Drone[]; wrecks: Wreck[]; goals?: GoalsState; jobs?: JobsState; crews: Crew[]; defaultCrew?: string; seed: string; galaxy: GalaxyState; sectors: Record<number, Sector>; t: number; ships: Ship[]; ore: Ore[]; structures: Structure[]; surfaces: Record<string, SurfaceState>; log: string[]; nextId: number; savedAt: number };

export type ClientOrder = { kind: OrderKind; target?: string; field?: number; face?: number; x?: number; y?: number; land?: string };
// orient is optional: a piece sent without one (an older client, an agent) takes its dir's upright orientation.
export type ClientPiece = { id: string; x: number; y: number; z: number; kind: string; dir: string; orient?: number; profile: string; color: string; block?: string };

const MECO = 2;
const LAUNCH_THRUST_TIME = 3;
// The autopilot brakes at this share of the ship's own acceleration (plan 13, proposal 6; plan 47).
const brakeOf = (accel: number) => accel * K.AUTOPILOT_BRAKE_FRACTION;
export const PIECE_COLORS = ["#B7B7FF", "#6FE3E0", "#FFC79A", "#FFB7D5"];
const PIECE_KINDS = ["cube", "slope", "corner", "inner", "flat"], PROFILES = ["straight", "convex", "concave"];
const SLOPE_DIRS = ["N", "E", "S", "W"], CORNER_DIRS = ["NE", "SE", "SW", "NW"];
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const HALF = K.STRUCTURE_CELLS / 2;
// A structure's grid side in cells: SURFACE_BASE_CELLS on a surface (plan 60), STRUCTURE_CELLS in space.
// A name with its article, in the log's capitals: A PAD, AN ANTIGRAVITY FIELD.
const a = (name: string): string => `${/^[AEIOU]/.test(name) ? "AN" : "A"} ${name}`;
export function gridCells(s: { plane: "surface" | "space" }): number { return s.plane === "surface" ? K.SURFACE_BASE_CELLS : K.STRUCTURE_CELLS; }

export function createWorld(seed: string, now: number): WorldState {
  const g = galaxyOf(seed, K.GALAXY_SECTORS), sector = generateSector(seed);
  // The home planet is marked before anything builds a surface layout, since the mark sets its type (plan 22).
  markHome(sector, seed);
  // The home planet always has a moon (plan 36): its moons are drawn again now that it is marked.
  sector.moons = generateMoons(seed, sector.planets);
  { const home = sector.planets.find((p) => p.home), first = sector.moons.find((m) => m.parent === home?.id); if (first) first.homeMoon = true; }
  const state: WorldState = { v: 27, trade: emptyTrade(), drones: [], wrecks: [], goals: emptyGoals(), jobs: emptyJobs(), crews: [], defaultCrew: undefined, seed, galaxy: { count: g.count, home: g.home, visited: [g.home] }, sectors: { [g.home]: sector }, t: 0, ships: [], ore: [], structures: [], surfaces: {}, log: [`SECTOR ${sector.name.toUpperCase()} GENERATED`], nextId: 1, savedAt: now };
  addNpcBase(state, g.home);
  createDefaultCrew(state);
  return state;
}

// ---- the galaxy and its sectors (plan 41) ----

export function galaxy(state: WorldState): Galaxy { return galaxyOf(state.seed, state.galaxy.count); }
export function homeSector(state: WorldState): Sector { return state.sectors[state.galaxy.home]; }
export function sectorOf(state: WorldState, ship: Ship): Sector { return state.sectors[ship.sectorIndex] ?? homeSector(state); }
// Every body with a surface: the planets, then the moons (plan 18).
export function bodiesOf(sector: Sector): Planet[] { return sector.moons?.length ? [...sector.planets, ...sector.moons] : sector.planets; }
export function allPlanets(state: WorldState): Planet[] { return Object.values(state.sectors).flatMap(bodiesOf); }
// The index of the sector a planet or moon is in (ids are unique across the world's sectors).
export function sectorIndexOfPlanet(state: WorldState, id: string | null): number {
  for (const [i, s] of Object.entries(state.sectors)) if (bodiesOf(s).some((p) => p.id === id)) return Number(i);
  return state.galaxy.home;
}
export function sectorOfPlanet(state: WorldState, id: string | null): Sector { return state.sectors[sectorIndexOfPlanet(state, id)]; }
// The sector a structure stands in: its planet's.
export function sectorIndexOfStructure(state: WorldState, s: Structure): number { return s.planet === null ? state.galaxy.home : sectorIndexOfPlanet(state, s.planet); }
// A sector not yet entered is generated from its seed on the first arrival, as the home sector was.
export function visitSector(state: WorldState, index: number): Sector {
  if (!state.sectors[index]) {
    const gs = galaxy(state).sectors[index];
    state.sectors[index] = generateSector(gs.seed, `s${index}`);
    if (!state.galaxy.visited.includes(index)) state.galaxy.visited.push(index);
    log(state, `SECTOR ${gs.name} GENERATED`);
    addNpcBase(state, index);
  }
  return state.sectors[index];
}
// The sector's NPC base, when the seed put one there, as a structure (plan 49); never moved once stored.
export function addNpcBase(state: WorldState, index: number): void {
  const sector = state.sectors[index], base = sector && npcBaseOf(galaxy(state), index, sector);
  if (base && !state.structures.some((s) => s.id === base.id)) state.structures.push(npcStructure(base, sector));
}
// The radius of a sector's edge, where a warp is taken from and arrives at.
export function sectorEdge(sector: Sector): number { return Math.hypot(sector.rim.x, sector.rim.y) * K.SECTOR_EDGE_RIM_RADII; }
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
// The refusal when the ship lacks a jump's fuel for its Folding Core (`NO QUINTESSENCE`), else null.
function jumpShort(ship: Ship): string | null {
  const j = blockOf("warpDrive").jump!;
  return (ship.items[j.item] || 0) < j.n ? `NO ${j.item.toUpperCase()}` : null;
}
function beginWarp(state: WorldState, ship: Ship, lane: Lane, to: number, at = state.t): void {
  // The jump burns the Folding Core's fuel (plan 36): checked by canGo, taken here as the lane opens.
  { const j = blockOf("warpDrive").jump!; takeItem(ship.items, j.item, j.n); }
  ship.warp = { from: ship.sectorIndex, to, t0: at, t1: at + warpSeconds(lane) };
  ship.vx = ship.vy = 0; ship.thrust = 0; ship.landed = null; ship.holding = null; leavePad(ship);
  if (ship.order) ship.order.exe = "FOLDING";
}
// Arrival: the ship is placed at the new sector's edge nearest the lane, at rest, facing the star.
function arriveWarp(state: WorldState, ship: Ship): void {
  const w = ship.warp!, g = galaxy(state), sector = visitSector(state, w.to), at = laneEdgePoint(g, sector, w.to, w.from);
  ship.sectorIndex = w.to; ship.x = at.x; ship.y = at.y; ship.vx = ship.vy = 0; ship.heading = Math.atan2(-at.y, -at.x);
  ship.thrust = 0; ship.warp = null; ship.order = null; ship.launchedAt = -1e9; ship.holding = null; ship.landed = null; ship.surface = null; leavePad(ship);
  log(state, `FOLD: ${g.sectors[w.from].name} -> ${g.sectors[w.to].name}`);
}

export const computerPiece = (id: string, x: number, y: number, z: number, by: string): Piece => ({ id, x, y, z, kind: "cube", dir: "", orient: 0, profile: "straight", color: PIECE_COLORS[1], welded: true, by, block: "computer" });
// The FIG. 03 hull (plan 22, proposal 5), the reference ship that thrust over mass is measured
// against (plan 47) and no longer anyone's starter (plan 22, The ground start): the page's FIG. 03 ship as pieces on the ship's grid, nose
// along +x: three full layers over a 6 by 3 footprint, two thruster slopes at the tail (peach on the
// foundation), the cockpit and gun cyan on the roof, a convex nose. The starter's blocks (plan 47):
// the first cyan cube is the Cockpit, the peach slopes Thrusters, one middle cube the Cargo.
// `thruster` sets the two thrusters' block (plan 36): a test or a scripted climb may give the hull a
// later class; the reference ratio for acceleration is the plain Thruster's.
export function defaultHull(shipId: string, thruster: BlockId = "thruster"): Piece[] {
  const L = PIECE_COLORS[0], CYAN = PIECE_COLORS[1], PEACH = PIECE_COLORS[2], Y0 = Math.floor((K.SHIP_CELLS - 3) / 2), X0 = Math.floor((K.SHIP_CELLS - 5) / 2);
  const cells: [number, number][] = [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [2, 0], [3, 0], [2, 2], [3, 2], [1, 0], [1, 2], [4, 0]];
  const pieces: Piece[] = [];
  const at = (x: number, y: number, z: number, kind: PieceKind, dir: string, profile: Profile, color: string, block: BlockId = "armor") =>
    pieces.push({ id: `${shipId}-h${pieces.length}`, x: x + X0, y: y + Y0, z, kind, dir, orient: orientOfDir(kind, dir), profile, color, welded: true, by: "", block });
  for (const [i, j] of cells) for (const z of [0, 1, 2]) {
    if (i === 1 && (j === 0 || j === 2)) at(i, j, z, "slope", "W", "straight", z === 0 ? PEACH : L, z === 0 ? thruster : "armor");
    else at(i, j, z, "cube", "", "straight", z === 2 && ((i === 2 && j === 1) || (i === 4 && j === 0)) ? CYAN : L, z === 2 && i === 2 && j === 1 ? "cockpit" : z === 1 && i === 3 && j === 1 ? "cargo" : "armor");
  }
  for (const z of [0, 1, 2]) if (z === 1) at(5, 1, z, "cube", "", "straight", L); else at(5, 1, z, "slope", "E", "convex", L);
  return pieces;
}
// The structure a ship is docked at, whose pool joins its cargo for ship edits (plan 21): the pad's.
export function dockedStructure(state: WorldState, ship: Ship): Structure | null {
  return ship.pad ? structureById(state, ship.pad.structure) ?? null : null;
}
// The base whose pool a ship's own edits draw on after its cargo, and refund into: the one it is
// docked at, else the nearest it is beside (nearStructure: on a surface inside its area, in space
// holding at its planet). Only a player's base the ship is crew at (mayTake).
export function shipPool(state: WorldState, ship: Ship): Structure | null {
  const ok = (s: Structure | null | undefined): s is Structure => !!s && !isNpcBase(s) && mayTake(s, ship);
  const d = dockedStructure(state, ship);
  if (ok(d)) return d;
  let best: Structure | null = null, bd = Infinity;
  for (const s of state.structures) {
    if (!ok(s) || !nearStructure(state, ship, s)) continue;
    const dist = baseDistance(ship, s);
    if (dist < bd) { bd = dist; best = s; }
  }
  return best;
}

// ---- landing pads (plan 23, plan 32) ----

export function padFree(state: WorldState, s: Structure, pad: Piece): boolean {
  return pad.block === "pad" && pad.welded && !state.ships.some((sh) => sh.pad && sh.pad.structure === s.id && sh.pad.piece === pad.id);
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
// Setting down: the ship sits on the pad's cell and keeps its cargo; Unload all (or a Haul's end)
// moves it into the base's pool.
function setDown(state: WorldState, ship: Ship, s: Structure, pad: Piece): void {
  if (s.plane === "surface") {
    // A surface base's pieces are surface cells: the ship stops on the pad's cell, on the base's face.
    const body = planetById(state, s.planet);
    ship.x = (s.x + pad.x + 0.5) * K.CELL_UNITS; ship.y = (s.y + pad.y + 0.5) * K.CELL_UNITS;
    if (body) ship.face = faceOf(s, body);
    ship.speed = 0; ship.vx = ship.vy = 0; ship.drive = { turn: 0, accel: 0 };
  } else {
    const o = structureOrigin(state, s), cell = structureCell(s);
    ship.x = o.x + (pad.x + 0.5) * cell; ship.y = o.y + (pad.y + 0.5) * cell;
  }
  ship.pad = { structure: s.id, piece: pad.id }; s.lastPad[ship.name] = pad.id;
  // Samples carried home are read where the ship sets down at a base with a Computer (plan 56).
  if (!isNpcBase(s) && hasComputer(s)) readUnread(state, ship);
  log(state, `${ship.name} set down on a pad at ${s.name}`);
}
// A ship holding in a planet's space takes a free pad at a base there if one has it.
function settleOnPad(state: WorldState, ship: Ship, bases: Structure[]): boolean {
  const ordered = bases.filter((s) => hasComputer(s) && mayDock(s, ship)).sort((a, b) => (b.lastPad[ship.name] ? 1 : 0) - (a.lastPad[ship.name] ? 1 : 0));
  for (const s of ordered) { const pad = choosePad(state, ship, s); if (pad) { setDown(state, ship, s, pad); return true; } }
  return false;
}
function leavePad(ship: Ship): void { ship.pad = null; }
// Plan 50: a base without a welded Computer runs no machines and takes no dock.
export function hasComputer(s: Structure): boolean { return s.pieces.some((q) => q.welded && isBaseCore(q.block)); }

export function structureById(state: WorldState, id: string | null): Structure | undefined { return state.structures.find((s) => s.id === id); }

// The radius of a planet's space: inside it a ship has arrived (plan 13, decision 16).
export function spaceRadius(p: Planet): number { return p.radius * K.PLANET_SPACE_RADII; }
// A surface is a body's face (plan 54): its layout, its key in state.surfaces, and the face a ship
// or a structure is on (a structure or ship stored without one is on the body's home face).
export const surfaceKey = (bodyId: string, face: number) => `${bodyId}:f${face}`;
// Has the ship's crew seen cell (x, y) of this face (plan 54)? The fog is the client's to draw;
// the sim refuses only a builder sent to ground nobody in the crew has seen.
export function seenBy(state: WorldState, ship: Ship, p: Planet, face: number, x: number, y: number): boolean {
  const key = surfaceKey(p.id, face), layout = layoutOf(state, p, face);
  surfaceStateOf(state, p, face); revealAround(state, ship, key, layout.side);
  return isRevealed(state, ship, key, layout.side, x, y);
}
export function faceOf(thing: { face?: number | null }, p: Planet): number { return thing.face ?? homeFace(p); }
// The Sensor (plan 47 as amended 2026-11-15) is a Material sensor: it shows nothing by itself. Welded on a ship or a
// base of the crew, it lets the crew scan the face it is on for one material, found before or not: a scan shows
// that material's ore fields on that face, through the fog, from then on (scanMaterial). Nothing else, no other face,
// no view. A region scanner built in a base that uncovers a whole face is later work.
export function sensesFace(state: WorldState, ship: Ship, p: Planet, face: number): boolean {
  const crew = crewOf(state, ship.id), ids = new Set(crew ? [...crew.members, ship.id] : [ship.id]);
  const has = (pieces: Piece[]) => pieces.some((q) => q.welded && q.block === "sensor");
  if (state.ships.some((s) => ids.has(s.id) && s.surface === p.id && !s.warp && faceOf(s, p) === face && has(s.pieces))) return true;
  return !!crew && state.structures.some((s) => s.access?.crew === crew.id && s.plane === "surface" && s.planet === p.id && faceOf(s, p) === face && has(s.pieces));
}
// The raws a ship's crew has scanned for on a face (state.surfaces[key].scans, by crew; the ship's id with no crew).
export function scannedOres(state: WorldState, ship: Ship, p: Planet, face: number): string[] {
  const who = crewOf(state, ship.id)?.id ?? ship.id;
  return state.surfaces[surfaceKey(p.id, face)]?.scans?.[who] ?? [];
}
// Whether the ship's crew has scanned the face the ship is on for an item (its raw's fields): the
// client's Materials row offers Scan only while this is false (plan 72, Proposed 9).
export function scanned(state: WorldState, ship: Ship, name: string): boolean {
  const raw = bedOf(name), p = planetById(state, ship.surface);
  return !!raw && !!p && !ship.warp && scannedOres(state, ship, p, faceOf(ship, p)).includes(raw);
}
// A field is known to a ship when its crew has seen its cell or scanned its face for its ore.
export function fieldKnown(state: WorldState, ship: Ship, p: Planet, face: number, field: number): boolean {
  const f = layoutOf(state, p, face).fields[field];
  return !!f && (scannedOres(state, ship, p, face).includes(f.ore) || seenBy(state, ship, p, face, f.x, f.y));
}
// The items a ship's crew has researched (found): its firsts, and what the ship and the crew's bases hold.
export function researched(state: WorldState, ship: Ship, name: string): boolean {
  const crew = crewOf(state, ship.id);
  if (crew?.firsts?.includes(name) || (ship.items[name] ?? 0) > 0) return true;
  return !!crew && state.structures.some((s) => s.access?.crew === crew.id && (s.items[name] ?? 0) > 0);
}
// Why this ship may not scan its face for an item now, or null (plan 47 as amended 2026-12-26: the crew need not have
// found the item, since a scan is how a first field of it is found).
export function scanReason(state: WorldState, ship: Ship, name: string): string | null {
  const raw = bedOf(name);
  if (!raw) return "NOTHING TO SCAN FOR";
  const p = planetById(state, ship.surface);
  if (!p || ship.warp) return "NOT ON A SURFACE";
  const face = faceOf(ship, p);
  if (!sensesFace(state, ship, p, face)) return "NEEDS A MATERIAL SENSOR ON THIS FACE";
  return null;
}
// A scan: the face's fields of the item's raw are shown to the crew from now on.
export function scanMaterial(state: WorldState, ship: Ship, name: string): string | null {
  const why = scanReason(state, ship, name);
  if (why) return why;
  const p = planetById(state, ship.surface)!, face = faceOf(ship, p), raw = bedOf(name)!, who = crewOf(state, ship.id)?.id ?? ship.id;
  const st = surfaceStateOf(state, p, face), list = ((st.scans ??= {})[who] ??= []);
  if (!list.includes(raw)) list.push(raw);
  const n = layoutOf(state, p, face).fields.filter((f) => f.ore === raw).length;
  log(state, `${ship.name} SCANNED ${up(p.name)} FOR ${up(raw)}: ${n} FIELD${n === 1 ? "" : "S"}`);
  return null;
}
export function layoutOf(state: WorldState, planet: Planet, face = homeFace(planet)): Layout { return surfaceLayout(sectorOfPlanet(state, planet.id).seed, planet, face); }
export function surfaceStateOf(state: WorldState, planet: Planet, face = homeFace(planet)): SurfaceState {
  const key = surfaceKey(planet.id, face);
  return state.surfaces[key] ??= { fields: layoutOf(state, planet, face).fields.map((f) => f.amount) };
}
// Ore left in each of a surface's fields: the layout's counts less what was taken.
export function fieldsLeft(state: WorldState, planet: Planet, face = homeFace(planet)): number[] { return surfaceStateOf(state, planet, face).fields; }
// A cell's ground with what players changed: interior rock cleared by the builder is clear (plan 54).
export function groundAt(state: WorldState, planet: Planet, face = homeFace(planet)): (x: number, y: number) => number {
  const layout = layoutOf(state, planet, face), cleared = state.surfaces[surfaceKey(planet.id, face)]?.cleared;
  if (!cleared?.length) return layout.ground;
  const gone = new Set(cleared);
  return (x, y) => { const g = layout.ground(x, y); return g === ROCK && gone.has(y * layout.side + x) ? CLEAR : g; };
}
// The cargo by kind (plan 46): what a ship holds, what it can hold, and room left.
export function cargoOf(ship: Ship): number { return totalOf(ship.items); }
export function shipCap(ship: Ship): number { return shipCapacity(ship.pieces); }
export function cargoRoom(ship: Ship): number { return roomIn(ship.items, shipCap(ship)); }
export function addToHold(ship: Ship, ore: string, n = 1): void { addItem(ship.items, ore, n); }
// Moves a ship's cargo into a structure's pool by kind, up to its capacity; returns the count moved.
// A fuel ship keeps its reserve of each fuel its pieces burn and tops it up from the pool (plan 47, Thrust and mass).
export function unload(ship: Ship, s: Structure): number {
  let moved = 0;
  for (const k of Object.keys(ship.items)) {
    const n = Math.min(ship.items[k] - Math.min(ship.items[k], fuelReserve(ship, k)), roomIn(s.items, structureCapacity(s)));
    if (n <= 0) continue;
    takeItem(ship.items, k, n); addItem(s.items, k, n); moved += n;
  }
  for (const f of fuelsOf(ship.pieces)) {
    const short = fuelReserve(ship, f) - (ship.items[f] || 0);
    if (short > 0) addItem(ship.items, f, takeItem(s.items, f, short));
  }
  return moved;
}
// The cargo a Haul or a dock would unload: everything but the fuel reserves.
export function cargoToUnload(ship: Ship): number { return cargoOf(ship) - fuelsOf(ship.pieces).reduce((a, f) => a + Math.min(ship.items[f] || 0, fuelReserve(ship, f)), 0); }
// What a ship keeps of an item: its reserve of each fuel its thrusters (or Folding Core) burn, else 0.
export function fuelReserve(ship: Ship, item: string): number { return reserveOf(ship.pieces, item); }
// What blocks a ship on a surface: structures' pieces and the face's edge always; rock and the
// border range when driving (plans 16, 54); the range in flight too below a Flight engine's reach
// (plan 36). Cleared rock is clear.
export function blockedAt(state: WorldState, planet: Planet, mode: SurfaceMode, face = homeFace(planet), reach: Reach = REACH.system): (x: number, y: number) => boolean {
  const layout = layoutOf(state, planet, face), ground = groundAt(state, planet, face), cells = new Set<number>();
  for (const s of state.structures) if (s.plane === "surface" && s.planet === planet.id && faceOf(s, planet) === face) for (const q of s.pieces) if (q.block !== "pad") cells.add((s.y + q.y) * layout.side + s.x + q.x);
  const lowFlight = mode === "fly" && reach < REACH.flight;
  return (x, y) => { const g = ground(x, y); return g === OFF || (mode === "drive" && g !== CLEAR) || (lowFlight && g === RANGE) || cells.has(y * layout.side + x); };
}
// What blocks this ship where it is, in its mode, at its reach.
export function shipBlockedAt(state: WorldState, ship: Ship, planet: Planet, face = faceOf(ship, planet)): (x: number, y: number) => boolean {
  return blockedAt(state, planet, ship.mode, face, ship.mode === "fly" ? shipReach(state, ship) : REACH.system);
}

export function log(state: WorldState, line: string): void {
  state.log.push(line.toUpperCase());
  if (state.log.length > K.LOG_CAP) state.log.splice(0, state.log.length - K.LOG_CAP);
}

export function planetById(state: WorldState, id: string | null): Planet | undefined {
  for (const s of Object.values(state.sectors)) { const p = s.planets.find((p) => p.id === id) ?? s.moons?.find((p) => p.id === id); if (p) return p; }
  return undefined;
}
// The planet whose space a body is in: a moon's planet, else the planet itself (plan 18).
export function spaceOf(state: WorldState, body: Planet): Planet { return (body.parent && planetById(state, body.parent)) || body; }

export function findShip(state: WorldState, name: string): Ship | undefined {
  return state.ships.find((s) => s.name === name);
}

// A new ship is the starter rover (plan 22, The ground start), set down at the home planet's landing
// site beside the others, empty, driving; `near` sets it down beside another ship on the home planet
// instead.
export function spawnShip(state: WorldState, name: string, near: Ship | null = null, inviteCrew: string | null = null): Ship {
  const ship: Ship = {
    id: `s${state.nextId++}`, name, x: 0, y: 0,
    vx: 0, vy: 0, heading: 0, thrust: 0, items: {}, landed: null, holding: null, surface: null, face: null, mode: "drive", mining: 0, figure: null, pad: null, speed: 0, brad: 0, turnTicks: 0, drive: { turn: 0, accel: 0 }, launchedAt: -1e9, order: null, pilot: null, damping: true, online: true, lastSeen: state.t, sectorIndex: state.galaxy.home, warp: null, pieces: [], burn: {}, hazard: null,
  };
  ship.pieces = roverHull(ship.id);
  state.ships.push(ship);
  const p = setDownHome(state, ship, state.ships.length - 1);
  const by = near && !near.warp && near.surface === p.id ? p : undefined;
  if (by && near) {
    const face = faceOf(near, by), layout = layoutOf(state, by, face), [cx, cy] = nearestFree(layout.side, blockedAt(state, by, "drive", face), Math.floor(near.x / K.CELL_UNITS) + 2, Math.floor(near.y / K.CELL_UNITS));
    Object.assign(ship, { surface: by.id, face, sectorIndex: near.sectorIndex, x: (cx + 0.5) * K.CELL_UNITS, y: (cy + 0.5) * K.CELL_UNITS });
  }
  arriveInCrew(state, ship, inviteCrew);
  log(state, `${name} set down on ${p.name}`);
  return ship;
}

// A plain order (plan 63) replaces the current one and empties the queue.
export function giveOrder(state: WorldState, ship: Ship, o: ClientOrder): string | null {
  const why = startOrder(state, ship, o);
  if (!why) ship.queue = [];
  return why;
}
// Shift + order (plan 63): appended to the queue, checked for its shape now and in full when it
// starts; with nothing running it starts at once. At most ORDER_QUEUE_MAX orders, the current one included.
export function queueOrder(state: WorldState, ship: Ship, o: ClientOrder): string | null {
  const queue = ship.queue ?? [];
  if (!ship.order && !queue.length) return giveOrder(state, ship, o);
  if ((ship.order ? 1 : 0) + queue.length >= K.ORDER_QUEUE_MAX) return "QUEUE FULL";
  const why = orderShape(state, ship, o);
  if (why) return why;
  ship.queue = [...queue, cleanOrder(o)];
  return null;
}
const ORDER_KINDS: OrderKind[] = ["go", "scoop", "haul", "return", "warp", "move", "follow", "clear"];
function cleanOrder(o: ClientOrder): ClientOrder {
  const c: ClientOrder = { kind: o.kind };
  if (typeof o.target === "string") c.target = o.target;
  if (typeof o.land === "string") c.land = o.land;
  for (const k of ["field", "face", "x", "y"] as const) if (Number.isInteger(o[k])) c[k] = o[k];
  return c;
}
// What can be known of a queued order before it starts: a kind, its numbers, a target that exists.
function orderShape(state: WorldState, ship: Ship, o: ClientOrder): string | null {
  if (!ORDER_KINDS.includes(o.kind)) return "NO SUCH ORDER";
  if ((o.kind === "move" || o.kind === "clear") && (!Number.isInteger(o.x) || !Number.isInteger(o.y))) return "OFF THE SURFACE";
  if (o.kind === "follow") { const t = state.ships.find((s) => s.id === o.target); if (!t) return "NO SUCH SHIP"; if (t.id === ship.id) return "THAT IS YOU"; }
  if ((o.kind === "go" || o.kind === "scoop") && !planetById(state, o.target ?? null) && !structureById(state, o.target ?? null)) return "NO SUCH PLACE";
  return null;
}
// The next queued order, when nothing runs: the first the full check takes starts; each one refused is logged and dropped.
function startQueued(state: WorldState, ship: Ship): void {
  while (!ship.order && ship.queue && ship.queue.length) {
    const [o, ...rest] = ship.queue;
    ship.queue = rest;
    const why = startOrder(state, ship, o);
    if (why) log(state, `${ship.name} skipped ${o.kind}: ${why.toLowerCase()}`);
  }
}
function startOrder(state: WorldState, ship: Ship, o: ClientOrder): string | null {
  const why = orderRefusal(state, ship, o);
  if (why) return why;
  if (o.kind === "follow") {
    ship.pilot = null; leaveSurfacePad(state, ship);
    ship.order = { kind: "follow", target: String(o.target), field: null, issuedAt: state.t, exe: "FOLLOWING" };
    return null;
  }
  if (o.kind === "clear") {
    ship.pilot = null; leaveSurfacePad(state, ship);
    ship.order = { kind: "clear", target: ship.surface, field: null, face: faceOf(ship, planetById(state, ship.surface)!), cell: [o.x as number, o.y as number], issuedAt: state.t, exe: "SELECTING" };
    return null;
  }
  if (o.kind === "move") {
    ship.pilot = null; leaveSurfacePad(state, ship);
    // A cell on another face of the body (issue 192) is flown to across the edges (plan 55), then driven to.
    const here = faceOf(ship, planetById(state, ship.surface)!);
    ship.order = { kind: "move", target: ship.surface, field: null, face: Number.isInteger(o.face) ? (o.face as number) : here, cell: [o.x as number, o.y as number], issuedAt: state.t, exe: "SELECTING" };
    return null;
  }
  const body = o.kind === "go" || o.kind === "scoop" ? planetById(state, o.target ?? null) : undefined;
  // Go to a moon flies to its planet's space (plan 18): the moon has no space of its own.
  const planet = body && o.kind === "go" ? spaceOf(state, body) : body;
  const field = o.kind === "scoop" && Number.isInteger(o.field) && (o.field as number) >= 0 ? (o.field as number) : null;
  ship.pilot = null;
  // Haul names the base it unloads at, Return the home planet (plan 22, The ground start).
  // Go to a base on the ship's surface names the base: the ship drives there (driveToBase).
  const base = o.kind === "go" ? structureById(state, o.target ?? null) : undefined;
  const target = o.kind === "warp" ? String(Number(o.target)) : o.kind === "haul" ? haulBase(state, ship)!.id : o.kind === "return" ? homePlanet(state).id : base ? base.id : planet?.id ?? null;
  const face = o.kind === "scoop" && field !== null && Number.isInteger(o.face) ? (o.face as number) : null;
  ship.order = { kind: o.kind, target, field, face, issuedAt: state.t, exe: "SELECTING" };
  if (o.kind === "go" && body && typeof o.land === "string" && planetById(state, o.land)) ship.order.land = o.land;
  return null;
}
// An order that drives away from a surface pad leaves it first (issue 192): the undock a player made by hand.
function leaveSurfacePad(state: WorldState, ship: Ship): void { if (ship.surface && ship.pad) undock(state, ship); }
// An order is refused with the reason the bar greys its action with (plan 44).
function orderRefusal(state: WorldState, ship: Ship, o: ClientOrder): string | null {
  if (o.kind === "warp") return canGo(state, ship, { kind: "sector", id: Number(o.target) });
  if (o.kind === "go") return canGo(state, ship, structureById(state, o.target ?? null) ? { kind: "structure", id: String(o.target) } : { kind: "planet", id: String(o.target ?? "") });
  if (o.kind === "return") return canGo(state, ship, { kind: "home", id: homePlanet(state).id });
  if (o.kind === "haul") return canHaul(state, ship);
  if (o.kind === "move") return canMove(state, ship, o.x, o.y, Number.isInteger(o.face) ? (o.face as number) : null);
  if (o.kind === "follow") return canFollow(state, ship, o.target);
  if (o.kind === "clear") return canHarvestRock(state, ship, o.x, o.y);
  if (o.kind === "scoop") return Number.isInteger(o.field) && (o.field as number) >= 0 ? canGo(state, ship, { kind: "field", id: String(o.target ?? ""), field: o.field, face: Number.isInteger(o.face) ? o.face : null }) : canScoop(state, ship, o.target ?? null);
  return "NO SUCH ORDER";
}

// ---- descent and liftoff (plan 16) ----

// The map between a ship's place in a planet's space and a surface point is fixed per planet: the
// angle round the planet gives the x of the surface, the depth into the space the y, so the same
// approach comes down at the same place. A descent into rock comes down on the nearest clear cell.
// A moon's band is narrower than a planet's space (plan 18), so a liftoff stays in its planet's.
function liftRadius(body: Planet): number { return body.parent ? body.radius * K.MOON_LIFT_RADII : spaceRadius(body); }
// Plan 54: the angle round the planet is a longitude and the depth into its space a latitude (the
// shallowest a little south of the north pole's reach, the deepest a little north of the south's).
// The direction they give meets one face: the ship comes down there, on the nearest clear cell.
const LAT_SPAN = 0.9 * Math.PI;
function surfacePointFor(state: WorldState, planet: Planet, pos: Vec, ship: Vec): Vec & { face: number } {
  const dx = ship.x - pos.x, dy = ship.y - pos.y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  const depth = clamp((d - planet.radius) / (liftRadius(planet) - planet.radius), 0.05, 0.95), lat = (depth - 0.5) * LAT_SPAN;
  const hit = faceCellAlong(sectorOfPlanet(state, planet.id).seed, planet, [Math.cos(a) * Math.cos(lat), Math.sin(a) * Math.cos(lat), Math.sin(lat)]);
  const blocked = blockedAt(state, planet, "drive", hit.face), fx = Math.floor(hit.x), fy = Math.floor(hit.y), [cx, cy] = blocked(fx, fy) ? nearestFree(hit.layout.side, blocked, fx, fy) : [fx, fy];
  return { face: hit.face, x: (cx + 0.5) * K.CELL_UNITS, y: (cy + 0.5) * K.CELL_UNITS };
}
function spacePointFor(planet: Planet, layout: Layout, pos: Vec, at: Vec): Vec {
  const dir = cellDirection(planet, layout, at.x / K.CELL_UNITS, at.y / K.CELL_UNITS), a = Math.atan2(dir[1], dir[0]);
  const depth = clamp(Math.asin(clamp(dir[2], -1, 1)) / LAT_SPAN + 0.5, 0, 1), d = planet.radius + depth * (liftRadius(planet) - planet.radius);
  return { x: pos.x + Math.cos(a) * d, y: pos.y + Math.sin(a) * d };
}

// The face a Land on this target would come down on, from where the ship is now, or null when it
// lands on no face (a pad, a refusal). The same rule as descend, read without moving anything (#178):
// a surface base's face, a wreck's, else the approach's through surfacePointFor.
export function landingFace(state: WorldState, ship: Ship, target: string | null = null): number | null {
  if (canLand(state, ship, target)) return null;
  const s = target ? structureById(state, target) : undefined;
  if (s) { if (s.plane !== "surface") return null; const sp = planetById(state, s.planet); return sp ? faceOf(s, sp) : null; }
  const p = planetById(state, target ?? ship.holding);
  if (!p) return null;
  const wreck = wreckLanding(state, ship, p.id);
  return wreck ? wreck.face ?? homeFace(p) : lastStood(state, ship, p)?.face ?? surfacePointFor(state, p, planetAt(p, state.t).pos, ship).face;
}
// Where the ship last stood on this body (plan 72, Decision 7), when its record still names a face
// and a cell of the body; null on a body it never lifted off.
export function lastStood(state: WorldState, ship: Ship, p: Planet): LastAt | null {
  const at = ship.lastAt?.[p.id];
  if (!at || !Number.isInteger(at.face) || at.face < 0 || at.face >= facesOf(p.shape).length) return null;
  const side = layoutOf(state, p, at.face).side;
  return Number.isInteger(at.x) && Number.isInteger(at.y) && at.x >= 0 && at.y >= 0 && at.x < side && at.y < side ? at : null;
}

// Descend to the planet held at, or (plan 18) to any body in its space: the planet or one of its moons.
// face (plan 54): come down on that face instead of the approach's, at `near` (a cell) or its
// centroid, on the nearest clear cell. A face out of the body's range is NO SUCH FACE.
// With no face chosen (plan 72, Decision 7): beside the ship's own wreck there, else where the ship
// last stood on the body (ship.lastAt, written by liftOff), else where the approach maps to. A landing
// at a base passes that base's face and door, so it comes first.
export function descend(state: WorldState, ship: Ship, bodyId: string | null = null, face: number | null = null, near: [number, number] | null = null): string | null {
  const why = bodyId ? canLand(state, ship, bodyId) : canDescend(state, ship);
  if (why) return why;
  const p = planetById(state, bodyId ?? ship.holding)!;
  if (face !== null && !(Number.isInteger(face) && face >= 0 && face < facesOf(p.shape).length)) return "NO SUCH FACE";
  const last = face === null ? lastStood(state, ship, p) : null;
  if (last && !wreckLanding(state, ship, p.id)) { face = last.face; near = [last.x, last.y]; }
  const chosen = face === null ? null : (() => { const L = layoutOf(state, p, face), b = blockedAt(state, p, "drive", face), [x0, y0] = near ?? [Math.floor(L.origin[0]), Math.floor(L.origin[1])], [x, y] = b(x0, y0) ? nearestFree(L.side, b, x0, y0) : [x0, y0]; return { face, x: (x + 0.5) * K.CELL_UNITS, y: (y + 0.5) * K.CELL_UNITS }; })();
  const wreck = chosen ? null : wreckLanding(state, ship, p.id), at = chosen ?? (wreck ? { ...wreck, face: wreck.face ?? homeFace(p) } : surfacePointFor(state, p, planetAt(p, state.t).pos, ship));
  ship.x = at.x; ship.y = at.y; ship.vx = ship.vy = 0; ship.thrust = 0; ship.order = null; ship.pilot = null;
  ship.speed = 0; ship.brad = bradOf(ship.heading); ship.turnTicks = 0; ship.drive = { turn: 0, accel: 0 };
  ship.holding = null; ship.landed = null; ship.surface = p.id; ship.face = at.face; ship.mode = "drive"; ship.launchedAt = -1e9; leavePad(ship);
  if (!p.explored) { p.explored = true; log(state, `${ship.name} discovered ${p.name}`); }
  log(state, `${ship.name} descended to ${p.name}`);
  return null;
}

export function liftOff(state: WorldState, ship: Ship): string | null {
  const why = canLaunch(state, ship);
  if (why) return why;
  const p = planetById(state, ship.surface)!, space = spaceOf(state, p);
  const at = spacePointFor(p, layoutOf(state, p, faceOf(ship, p)), planetAt(p, state.t).pos, ship), { vel } = planetAt(space, state.t);
  (ship.lastAt ??= {})[p.id] = { face: faceOf(ship, p), x: Math.floor(ship.x / K.CELL_UNITS), y: Math.floor(ship.y / K.CELL_UNITS) };
  ship.x = at.x; ship.y = at.y; ship.vx = vel.x; ship.vy = vel.y; ship.thrust = 0; ship.mining = 0; ship.figure = null;
  ship.heading = headingOf(ship.brad); ship.speed = 0;
  ship.surface = null; ship.face = null; ship.holding = space.id; ship.launchedAt = -1e9;
  log(state, `${ship.name} lifted off ${p.name}`);
  return null;
}

export function setLanded(state: WorldState, ship: Ship, on: boolean, target: string | null = null, face: number | null = null): string | null {
  return on ? land(state, ship, target, face) : liftOff(state, ship);
}
// Land (plan 18): on a body in the space the ship holds in, or on the pad of an orbital base there;
// with no target, on the planet held at (Descend). A surface base is landed beside, on its face; a
// face names the face of the body to come down on (plan 54), else the approach decides.
export function land(state: WorldState, ship: Ship, target: string | null = null, face: number | null = null): string | null {
  const why = canLand(state, ship, target);
  if (why) return why;
  const s = target ? structureById(state, target) : undefined;
  if (s && s.plane === "surface") { const p = planetById(state, s.planet)!; return descend(state, ship, s.planet, faceOf(s, p), baseDoor(state, p, s)); }
  if (!s) return descend(state, ship, target, face);
  if (s.planet === null) return dock(state, ship);
  ship.order = null; ship.pilot = null; ship.thrust = 0; leavePad(ship);
  setDown(state, ship, s, choosePad(state, ship, s)!);
  return null;
}
// Where a ship can land from where it is: the planet whose space it holds in, that planet's moons,
// and the orbital bases there with a Computer and a free pad; nothing from anywhere else.
export function landTargets(state: WorldState, ship: Ship): string[] {
  const here = planetById(state, ship.holding);
  if (!here || ship.surface || ship.warp) return [];
  const moons = sectorOfPlanet(state, here.id).moons?.filter((m) => m.parent === here.id) ?? [];
  return [here.id, ...moons.map((m) => m.id), ...state.structures.filter((s) => s.plane === "space" && s.planet === here.id && !canLand(state, ship, s.id)).map((s) => s.id)];
}

// Driving or flight on the surface (plan 16): one stick, two modes.
// Face crossing (plan 55): why a ship cannot cross edge k of its face now, or null.
export function canCross(state: WorldState, ship: Ship, k: number): string | null {
  const p = planetById(state, ship.surface);
  if (!p || ship.mode !== "fly") return "ONLY WHILE FLYING";
  { const why = reachWhy(state, ship, REACH.flight); if (why) return why; }
  const layout = layoutOf(state, p, faceOf(ship, p));
  if (!Number.isInteger(k) || k < 0 || k >= layout.polygon.length) return "NO SUCH EDGE";
  const near = edgeNear(layout, ship.x / K.CELL_UNITS, ship.y / K.CELL_UNITS);
  const a = layout.polygon[k], b = layout.polygon[(k + 1) % layout.polygon.length], ex = b[0] - a[0], ey = b[1] - a[1];
  const sx = ship.x / K.CELL_UNITS - a[0], sy = ship.y / K.CELL_UNITS - a[1], t = (sx * ex + sy * ey) / (ex * ex + ey * ey || 1);
  const d = Math.hypot(sx - ex * Math.max(0, Math.min(1, t)), sy - ey * Math.max(0, Math.min(1, t)));
  return d <= 2 || (near.k === k && near.d <= 2) ? null : "NOT AT THE EDGE";
}
// Crosses edge k: the ship comes out on the face across it at the mapped point, on the nearest cell
// open to its flight, its heading turned across the fold and its speed kept.
export function crossEdge(state: WorldState, ship: Ship, k: number): string | null {
  const why = canCross(state, ship, k);
  if (why) return why;
  const p = planetById(state, ship.surface)!, from = faceOf(ship, p), layout = layoutOf(state, p, from);
  const a = layout.polygon[k], b = layout.polygon[(k + 1) % layout.polygon.length], ex = b[0] - a[0], ey = b[1] - a[1];
  const t = Math.max(0.02, Math.min(0.98, ((ship.x / K.CELL_UNITS - a[0]) * ex + (ship.y / K.CELL_UNITS - a[1]) * ey) / (ex * ex + ey * ey || 1)));
  const [ox, oy] = edgePoint(layout, k, t, -0.5);
  const r = acrossEdge(sectorOfPlanet(state, p.id).seed, p, layout, k, ox, oy, headingOf(ship.brad));
  const blocked = blockedAt(state, p, "fly", r.face, shipReach(state, ship));
  // At least one cell inside the polygon: the mapped point moved a cell and a half in from the edge.
  const back = edgeNear(r.layout, r.x, r.y), [ix, iy] = edgePoint(r.layout, back.k, back.t, 1.5);
  const [cx, cy] = blocked(Math.floor(ix), Math.floor(iy)) ? nearestFree(r.layout.side, blocked, Math.floor(ix), Math.floor(iy)) : [Math.floor(ix), Math.floor(iy)];
  ship.face = r.face; ship.x = (cx + 0.5) * K.CELL_UNITS; ship.y = (cy + 0.5) * K.CELL_UNITS;
  ship.brad = bradOf(r.heading); ship.heading = headingOf(ship.brad); ship.crossed = true;
  surfaceStateOf(state, p, r.face); revealAround(state, ship, surfaceKey(p.id, r.face), r.layout.side);
  const key = `${trackOf(state, ship)}|${surfaceKey(p.id, r.face)}`;
  state.reached ??= {};
  if (!state.reached[key]) { state.reached[key] = true; log(state, `${ship.name} crossed to face ${faceNumeral(r.face)} of ${p.name}`); }
  return null;
}
export function setMode(ship: Ship, mode: string, state?: WorldState): string | null {
  const why = canMode(ship, mode, state);
  if (why) return why;
  ship.mode = mode as SurfaceMode;
  return null;
}

// A tap on a deposit sends the figure (plan 14, plan 16 proposal 7): it walks from the ship to the
// field within its range, mines a load by hand and brings it back into the cargo. The walk is
// planned round rock, the range, structures and the face's edge, and its range is the path's
// length (plan 54): a field behind a ridge can be out of reach, and one walled off is NO PATH.
export function sendFigure(state: WorldState, ship: Ship, field: number): string | null {
  const p = planetById(state, ship.surface);
  if (!p) return "NOT ON A SURFACE";
  const why = canGo(state, ship, { kind: "field", id: p.id, field });
  if (why) return why;
  if (ship.figure) return "THE FIGURE IS OUT";
  const face = faceOf(ship, p), f = layoutOf(state, p, face).fields[field], cell = (v: number) => Math.floor(v / K.CELL_UNITS);
  if (Math.hypot(f.x - cell(ship.x), f.y - cell(ship.y)) > K.FIGURE_RANGE_CELLS) return "OUT OF RANGE";
  if (!fieldKnown(state, ship, p, face, field)) return "NOT SEEN";
  const path = figureWalk(state, ship, p, face, [f.x, f.y]);
  if (typeof path === "string") return path;
  ship.figure = { task: "mine", field, phase: "going", x: ship.x, y: ship.y, ticks: 0, load: 0, ore: f.ore, leg: 0, legTicks: legTicksOf(path), path: path.map(([x, y]) => y * layoutOf(state, p, face).side + x), at: 1 };
  return null;
}
// Clearing rock (plan 54): a tap on interior rock in reach sends the figure; it walks there, works,
// clears the cell for good (state.surfaces[...].cleared) and brings back one Stone a level (plan 36). The border range
// never clears.
export function clearRock(state: WorldState, ship: Ship, x: number, y: number): string | null {
  const p = planetById(state, ship.surface);
  if (!p || ship.warp) return "NOT ON A SURFACE";
  const face = faceOf(ship, p), g = groundAt(state, p, face)(x, y);
  if (g === RANGE) return "PART OF THE RANGE";
  if (g !== ROCK) return "NOT ROCK";
  if (Math.hypot(x - Math.floor(ship.x / K.CELL_UNITS), y - Math.floor(ship.y / K.CELL_UNITS)) > K.FIGURE_RANGE_CELLS) return "OUT OF RANGE";
  if (!seenBy(state, ship, p, face, x, y)) return "NOT SEEN";
  if (ship.figure) return "THE FIGURE IS OUT";
  if (cargoRoom(ship) <= 0) return "CARGO FULL";
  const path = figureWalk(state, ship, p, face, [x, y]);
  if (typeof path === "string") return path;
  const side = layoutOf(state, p, face).side;
  ship.figure = { task: "clear", field: -1, cell: y * side + x, phase: "going", x: ship.x, y: ship.y, ticks: 0, load: 0, ore: "Stone", leg: 0, legTicks: legTicksOf(path), path: path.map(([px, py]) => py * side + px), at: 1 };
  return null;
}
// The figure fetches a sample (plan 56): a walk to a sample cell in range the crew has seen; on his
// return the ship carries its worth unread until it sets down at a base with a Computer.
export function fetchSample(state: WorldState, ship: Ship, x: number, y: number): string | null {
  const p = planetById(state, ship.surface);
  if (!p || ship.warp) return "NOT ON A SURFACE";
  const face = faceOf(ship, p);
  if (!sampleAt(state, p, face, x, y)) return "NO SAMPLE THERE";
  if (Math.hypot(x - Math.floor(ship.x / K.CELL_UNITS), y - Math.floor(ship.y / K.CELL_UNITS)) > K.FIGURE_RANGE_CELLS) return "OUT OF RANGE";
  if (!seenBy(state, ship, p, face, x, y)) return "NOT SEEN";
  if (ship.figure) return "THE FIGURE IS OUT";
  const path = figureWalk(state, ship, p, face, [x, y]);
  if (typeof path === "string") return path;
  const side = layoutOf(state, p, face).side;
  ship.figure = { task: "sample", field: -1, cell: y * side + x, phase: "going", x: ship.x, y: ship.y, ticks: 0, load: 0, ore: "Sample", leg: 0, legTicks: legTicksOf(path), path: path.map(([px, py]) => py * side + px), at: 1 };
  return null;
}
// The figure's walk from the ship to a goal cell it may enter, within its range along the path.
function figureWalk(state: WorldState, ship: Ship, p: Planet, face: number, to: [number, number]): [number, number][] | string {
  const layout = layoutOf(state, p, face), cell = (v: number) => Math.floor(v / K.CELL_UNITS), from: [number, number] = [cell(ship.x), cell(ship.y)];
  if (Math.hypot(to[0] - from[0], to[1] - from[1]) > K.FIGURE_RANGE_CELLS) return "OUT OF RANGE";
  const path = findPath(layout.side, blockedAt(state, p, "drive", face), from, to, K.FIGURE_RANGE_CELLS, true);
  if (path) return path;
  return findPath(layout.side, blockedAt(state, p, "drive", face), from, to, Infinity, true) ? "OUT OF RANGE" : "NO PATH";
}
// The line for a load the hold could not take (plan 72, Proposed 7): ALPHA CARGO FULL: 2 COPPER ORE LEFT.
function cargoFullLine(state: WorldState, ship: Ship, n: number, item: string): void { log(state, `${ship.name} cargo full: ${n} ${item} left`); }
const legTicksOf = (path: [number, number][]) => Math.max(1, Math.ceil((pathLength(path) * K.CELL_UNITS) / K.FIGURE_SPEED));

// The length of a leg in ticks at the figure's straight pace, for the easing.
function legTicks(x: number, y: number, dest: Vec): number { return Math.max(1, Math.ceil(Math.hypot(dest.x - x, dest.y - y) / K.FIGURE_SPEED)); }
// The pace along a leg eases in and out: the derivative of a smoothstep, 6 p (1 - p), whose mean
// over the leg is 1, so the leg takes the time a straight walk would; a floor keeps the last units
// moving when rounding or a detour leaves the figure short at the end.
export function easedPace(leg: number, legTicks: number): number {
  const p = leg / legTicks;
  return p >= 1 ? 1 : Math.max(6 * p * (1 - p), 0.3);
}

// One Bolo tick of the figure: 16 units a tick along its path, eased over each leg; arrival within
// 16 units of the path's end; at the deposit he takes his load and pauses 20 ticks (at rock, clears
// it); home is wherever the ship is now, the way back planned when he turns and again when the
// ship has moved on. A cell on the path that fills (a piece laid on it) makes him replan from
// where he stands, and with no way left he gives up and turns for home (plan 54).
function tickFigure(state: WorldState, ship: Ship, p: Planet, blocked: (x: number, y: number) => boolean): void {
  const fig = ship.figure!, face = faceOf(ship, p), layout = layoutOf(state, p, face), side = layout.side, cell = (v: number) => Math.floor(v / K.CELL_UNITS);
  const goHome = () => {
    const path = findPath(side, blocked, [cell(fig.x), cell(fig.y)], [cell(ship.x), cell(ship.y)], Infinity, true);
    fig.phase = "return"; fig.leg = 0; fig.path = path ? path.map(([x, y]) => y * side + x) : [cell(ship.y) * side + cell(ship.x)]; fig.at = 1; fig.legTicks = path ? legTicksOf(path) : legTicks(fig.x, fig.y, ship);
  };
  if (fig.phase === "working") {
    if (fig.task === "mine") ship.drilling = true;
    if (++fig.ticks < K.FIGURE_WORK_TICKS) return;
    if (fig.task === "sample" && fig.cell !== undefined) { if (sampleAt(state, p, face, fig.cell % side, Math.floor(fig.cell / side))) { takeSample(state, p, face, fig.cell); fig.load = sampleWorth(state, p, face); } }
    if (fig.task === "clear" && fig.cell !== undefined) { const st = surfaceStateOf(state, p, face); (st.cleared ??= []).includes(fig.cell) || st.cleared.push(fig.cell); fig.load = Math.max(1, layoutOf(state, p, face).height[fig.cell] ?? 1); }
    goHome(); return;
  }
  if (!fig.path) goHome();
  const path = fig.path!, last = path[path.length - 1], at = Math.min(fig.at ?? 1, path.length - 1), next = path[at];
  const centre = (i: number) => ({ x: ((i % side) + 0.5) * K.CELL_UNITS, y: (Math.floor(i / side) + 0.5) * K.CELL_UNITS });
  if (fig.phase === "return" && Math.hypot(ship.x - fig.x, ship.y - fig.y) <= K.FIGURE_GOAL) {
    if (fig.task === "sample") { if (fig.load > 0) { ship.unread = (ship.unread ?? 0) + fig.load; log(state, `${ship.name} took a sample on ${p.name} (${fig.load} unread)`); } ship.figure = null; return; }
    // What the hold cannot take goes back to the field it came from (a cleared rock's Stone is left where he stands), with a line.
    const n = Math.min(fig.load, cargoRoom(ship)), over = fig.load - n; if (n > 0) addToHold(ship, fig.ore, n);
    if (over > 0) { const left = fig.task === "mine" ? fieldsLeft(state, p, face) : null; if (left && left[fig.field] !== undefined) left[fig.field] += over; cargoFullLine(state, ship, over, fig.ore); }
    ship.figure = null; return;
  }
  const goal = fig.phase === "return" ? { x: ship.x, y: ship.y } : centre(last);
  if (at === path.length - 1 && Math.hypot(goal.x - fig.x, goal.y - fig.y) <= K.FIGURE_GOAL) {
    if (fig.phase === "going") {
      if (fig.task === "mine") {
        const left = fieldsLeft(state, p, face), there = Math.min(fig.collect ? 1 : K.FIGURE_LOAD, left[fig.field] ?? 0);
        fig.load = Math.min(there, Math.max(0, cargoRoom(ship))); if (left[fig.field] !== undefined) left[fig.field] -= fig.load;
        // A load cut short by the hold stays in the field, and the log says so (plan 72, bug 9); a Collect order ends with its own line.
        if (fig.load < there && !fig.collect) cargoFullLine(state, ship, there - fig.load, fig.ore);
      }
      fig.phase = "working"; fig.ticks = 0; return;
    }
    goHome(); return; // the ship moved on: walk on to where it is now
  }
  // A filled cell ahead (not the goal he may enter): replan from here, else turn for home.
  if (next !== last && blocked(next % side, Math.floor(next / side))) {
    const to = fig.phase === "return" ? [cell(ship.x), cell(ship.y)] : [last % side, Math.floor(last / side)];
    const again = findPath(side, blocked, [cell(fig.x), cell(fig.y)], to as [number, number], Infinity, true);
    if (again && fig.phase === "going") { fig.path = again.map(([x, y]) => y * side + x); fig.at = 1; return; }
    if (fig.phase === "going") { fig.load = 0; goHome(); return; }
    if (again) { fig.path = again.map(([x, y]) => y * side + x); fig.at = 1; } return;
  }
  const dest = at === path.length - 1 ? goal : centre(next), dx = dest.x - fig.x, dy = dest.y - fig.y, d = Math.hypot(dx, dy);
  const step = Math.min(K.FIGURE_SPEED * easedPace(fig.leg++, fig.legTicks), d);
  if (d > 0) { fig.x = Math.round(fig.x + (dx / d) * step); fig.y = Math.round(fig.y + (dy / d) * step); }
  if (at < path.length - 1 && Math.hypot(dest.x - fig.x, dest.y - fig.y) <= K.FIGURE_GOAL) fig.at = at + 1;
}

// ---- structures: founded at the ship's position, edited from nearby, validated here ----

// A surface base's area (plan 60): the radius, in cells from its footprint's centre, by the built
// tier of its Computer (a base with none, a frame just founded, has Mk.1's).
export function baseRadius(s: Structure): number {
  const r = K.BASE_RADIUS_CELLS;
  return r[Math.min(r.length, Math.max(1, builtTier(s))) - 1];
}
// The centre of a surface base's grid, in surface cells.
export function baseCentre(s: Structure): [number, number] { const h = gridCells(s) / 2; return [s.x + h, s.y + h]; }
// How far a ship is from a surface base's centre in cells (0 for a space base, which has no area).
// On a pad of this surface base, standing on its cell.
function onPadOf(ship: Ship, s: Structure): boolean {
  const q = ship.pad?.structure === s.id ? s.pieces.find((p) => p.id === ship.pad!.piece) : null;
  return !!q && Math.floor(ship.x / K.CELL_UNITS) === s.x + q.x && Math.floor(ship.y / K.CELL_UNITS) === s.y + q.y;
}
export function baseDistance(ship: Ship, s: Structure): number {
  if (s.plane !== "surface") return 0;
  const [x, y] = baseCentre(s);
  return Math.hypot(ship.x / K.CELL_UNITS - x, ship.y / K.CELL_UNITS - y);
}
// How far the nearest point of a cell of a surface base's grid (its own x, y) is from the grid's centre, in cells.
export function cellReach(s: { plane: "surface" | "space" }, x: number, y: number): number {
  const h = gridCells(s) / 2;
  return Math.hypot(Math.max(x - h, 0, h - (x + 1)), Math.max(y - h, 0, h - (y + 1)));
}
// The share of a cell's square inside a circle of radius r round the grid's centre, sampled on a
// 16 x 16 lattice of the cell (sample offsets are multiples of 1/32, exact in binary, so every
// client and the server agree).
const COVER_N = 16;
export function cellCoverage(s: { plane: "surface" | "space" }, x: number, y: number, r: number): number {
  const h = gridCells(s) / 2, r2 = r * r;
  let n = 0;
  for (let i = 0; i < COVER_N; i++) {
    const dx = x + (i + 0.5) / COVER_N - h;
    for (let j = 0; j < COVER_N; j++) { const dy = y + (j + 0.5) / COVER_N - h; if (dx * dx + dy * dy <= r2) n++; }
  }
  return n / (COVER_N * COVER_N);
}
// A cell of a surface base's grid is buildable when the base's area covers more than half of it
// (plan 60). The grid is Mk.5's diameter a side, so each Computer upgrade opens a ring of cells.
export function inBaseArea(s: Structure, x: number, y: number): boolean { return s.plane !== "surface" || (cellReach(s, x, y) < baseRadius(s) && cellCoverage(s, x, y, baseRadius(s)) > 0.5); }
// A ship is near a structure when it shares the structure's plane and planet and, on a surface, is
// on its face inside its area (plan 60), or, in space, holds anywhere in that planet's space.
export function nearStructure(state: WorldState, ship: Ship, s: Structure): boolean {
  if (s.plane === "surface") {
    const p = ship.surface === s.planet ? planetById(state, s.planet) : undefined;
    if (!p || faceOf(ship, p) !== faceOf(s, p)) return false;
    // Parked on one of its pads counts as inside, even on a pad an older grid left outside the area.
    return onPadOf(ship, s) || baseDistance(ship, s) <= baseRadius(s);
  }
  if (ship.surface || s.planet === null) return false;
  return ship.holding === s.planet;
}
// On the face of a surface base's body that the base stands on.
function sameFaceAs(state: WorldState, ship: Ship, s: Structure): boolean {
  const p = ship.surface === s.planet ? planetById(state, s.planet) : undefined;
  return !!p && faceOf(ship, p) === faceOf(s, p);
}
// At a surface base: inside its area (plan 60), on its face. Go to a base that has no pad for the
// ship ends here, at the area's edge.
export function atPerimeter(state: WorldState, ship: Ship, s: Structure): boolean {
  return s.plane === "surface" && sameFaceAs(state, ship, s) && nearStructure(state, ship, s);
}
// The pad Go would set the ship down on: the base's Computer, the ship allowed, a pad free.
function choosePadFor(state: WorldState, ship: Ship, s: Structure) { return hasComputer(s) && mayDock(s, ship) ? choosePad(state, ship, s) : null; }
// The structures a ship is near, the nearest centre first: where two areas overlap, the acts mean the
// nearer base (plan 60). The sort is stable, so space bases keep their order.
export function nearbyStructures(state: WorldState, ship: Ship): Structure[] {
  return state.structures.filter((s) => nearStructure(state, ship, s)).sort((a, b) => baseDistance(ship, a) - baseDistance(ship, b));
}

// A structure's grid origin in the plane's units, and a ship's position in its grid cells.
export function structureOrigin(state: WorldState, s: Structure, t = state.t): Vec {
  if (s.plane === "surface" || s.planet === null) return { x: s.x, y: s.y };
  const { pos } = planetAt(planetById(state, s.planet)!, t);
  return { x: pos.x + s.x, y: pos.y + s.y };
}
export function structureCell(s: Structure): number { return s.plane === "surface" ? K.CELL_UNITS : K.SPACE_CELL_UNITS; }

// Found (plan 16): on the surface, a structure whose grid holds the ship's cell; in a planet's
// space, one structure per ship name, anchored at the ship's offset. Either way the founding cell
// takes the base's Computer, welded and free (plan 50), where the free founding frame stood.
export function found(state: WorldState, ship: Ship): string | null {
  const why = canFound(state, ship);
  if (why) return why;
  const id = `t${state.nextId++}`;
  if (ship.surface) {
    const p = planetById(state, ship.surface)!, face = faceOf(ship, p), at = basePlace(state, ship)!;
    if (typeof at === "string") return at;
    const [ox, oy] = at, n = K.SURFACE_BASE_CELLS, h = n / 2, sb = { plane: "surface" as const };
    let cx = clamp(Math.floor(ship.x / K.CELL_UNITS), ox, ox + n - 1), cy = clamp(Math.floor(ship.y / K.CELL_UNITS), oy, oy + n - 1);
    // The Computer goes in Mk.1's area (plan 60): a founding cell outside it slides toward the centre.
    while (cellReach(sb, cx - ox, cy - oy) > K.BASE_RADIUS_CELLS[0]) { cx += Math.sign(ox + h - 0.5 - cx); cy += Math.sign(oy + h - 0.5 - cy); }
    const st = surfaceStateOf(state, p, face), side = layoutOf(state, p, face).side, g = groundAt(state, p, face);
    for (let y = oy; y < oy + n; y++) for (let x = ox; x < ox + n; x++) if (g(x, y) === ROCK) (st.cleared ??= []).push(y * side + x);
    revealBase(state, ship, surfaceKey(p.id, face), side, ox, oy);
    state.structures.push({ id, name: baseName(state, ship.name), planet: p.id, face, plane: "surface", x: ox, y: oy, by: ship.name, pieces: [], items: {}, foundedAt: state.t, lastPad: {}, access: newAccess(ship) });
    layCore(state, state.structures.at(-1)!, cx - ox, cy - oy, ship.name);
    log(state, `${ship.name} founded a structure on ${p.name}`);
    readUnread(state, ship);
    return null;
  }
  const p = planetById(state, ship.holding)!, { pos } = planetAt(p, state.t);
  const base = orbitBase(state, id, ship.name, p, ship.x - pos.x, ship.y - pos.y);
  state.structures.push(base);
  layCore(state, base, HALF, HALF, ship.name);
  log(state, `${ship.name} founded a structure in ${p.name}'s space`);
  return null;
}
function layCore(state: WorldState, s: Structure, x: number, y: number, by: string): void {
  const piece = computerPiece(`${s.id}-0`, x, y, 0, by);
  s.pieces.push(piece);
  noteWeld(state, piece);
}
// A base is named for its ship, never its planet (plan 43): <SHIP>.0, then <SHIP>.1 and on, the
// first number free, so ENTER <base> on a surface never reads as entering the planet.
export function baseName(state: WorldState, by: string): string {
  const taken = new Set(state.structures.map((s) => s.name));
  for (let n = 0; ; n++) { const name = `${by}.${n}`; if (!taken.has(name)) return name; }
}
// A base in a planet's space centred at an offset from the planet.
export function orbitBase(state: WorldState, id: string, by: string, p: Planet, dx: number, dy: number): Structure {
  return { id, name: baseName(state, by), planet: p.id, plane: "space", x: dx - HALF * K.SPACE_CELL_UNITS, y: dy - HALF * K.SPACE_CELL_UNITS, by, pieces: [], items: {}, foundedAt: state.t, lastPad: {}, access: newAccess(state.ships.find((q) => q.name === by)) };
}

// What an edit message targets by id: a structure the ship is near, or the ship's own grid (plan 22),
// whose costs draw on its cargo, then the docked structure's pool.
export type EditTarget = { pieces: Piece[]; cells: number; ship: Ship | null; structure: Structure | null };
export function editable(state: WorldState, ship: Ship, id: string): EditTarget | string {
  // The docked base's pool joins a ship edit only for its crew (plan 23).
  if (id === ship.id) return { pieces: ship.pieces, cells: K.SHIP_CELLS, ship, structure: shipPool(state, ship) };
  const s = structureById(state, id);
  if (!s) return "NO SUCH STRUCTURE";
  if (isNpcBase(s)) return "NOT YOUR BASE";
  if (!nearStructure(state, ship, s)) return "NOT NEAR THAT STRUCTURE";
  { const why = editRefusal(s, ship); if (why) return why; }
  return { pieces: s.pieces, cells: gridCells(s), ship: null, structure: s };
}
// What a weld draws on, in order: the ship's cargo, then the structure's pool (plan 32).
export function reachOf(ship: Ship, s: Structure | null): Items[] { return s ? [ship.items, s.items] : [ship.items]; }
// Beside reachOf, the raws each inventory's process switches let a refiner take (issue #274): none until one is turned on.
export function allowOf(ship: Ship, s: Structure | null): string[][] { return s ? [ship.process ?? [], s.process ?? []] : [ship.process ?? []]; }
// What building draws on, in order: the base's pool, then the ship's cargo (the base is preferred, so
// a ship keeps its cargo for the trip). Machines keep reachOf's order (plan 46).
export function buildReach(ship: Ship, s: Structure | null): Items[] { return s ? [s.items, ship.items] : [ship.items]; }
export function shortfall(ship: Ship, s: Structure | null, block: string): string | null { return costShortfall(buildReach(ship, s), blockOf(block).cost); }
export function spend(ship: Ship, s: Structure | null, block: string): boolean { return spendCost(buildReach(ship, s), blockOf(block).cost); }
// A block is locked until the ship's crew has learned it (plan 56); the picker greys it with the price.
export function lockReason(state: WorldState, ship: Ship, block: string): string | null { return learnReason(state, ship, block); }
function noteWeld(state: WorldState, piece: Piece): void { piece.weldedAt = state.t; }
// The shape a block takes: its own, or the picked one for armor.
export function blockShape(block: string, kind: string): string { const s = blockOf(block).shape; return s === "any" ? kind : s; }

export function validPiece(p: ClientPiece, cells = K.STRUCTURE_CELLS): string | null {
  if (typeof p !== "object" || p === null || !ID_RE.test(String(p.id))) return "BAD PIECE";
  const int = (v: number, hi: number) => Number.isInteger(v) && v >= 0 && v < hi;
  if (!int(p.x, cells) || !int(p.y, cells) || !int(p.z, K.STRUCTURE_LAYERS)) return "OFF THE GRID";
  if (!PIECE_KINDS.includes(p.kind) || !PROFILES.includes(p.profile) || !PIECE_COLORS.includes(p.color)) return "BAD PIECE";
  if (p.block !== undefined && !isBlockId(p.block)) return "BAD PIECE";
  const block = blockOf(p.block);
  if (block.shape === "any" ? p.kind === "flat" : p.kind !== block.shape) return "BAD PIECE";
  const dirs = p.kind === "cube" || p.kind === "flat" ? [""] : p.kind === "slope" ? SLOPE_DIRS : CORNER_DIRS;
  if (!dirs.includes(p.dir)) return "BAD PIECE";
  // The orientation (plan 42): one of the 24, naming the dir sent; a tip only where the block may tip.
  if (p.orient !== undefined) {
    if (!validOrient(p.orient)) return "BAD PIECE";
    if (hasSides(p.kind) && dirOfOrient(p.kind, p.orient) !== p.dir) return "BAD PIECE";
    if (tiltOf(p.orient) && hasSides(p.kind) && !canTip(block.id, p.kind)) return `${a(block.name.toUpperCase())} STAYS UPRIGHT`;
  }
  if (p.kind === "flat" && p.z !== 0) return `A ${block.name.toUpperCase()} SITS ON THE FOUNDATION`;
  return null;
}

export function placePiece(state: WorldState, ship: Ship, id: string, piece: ClientPiece): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const bad = validPiece(piece, t.cells);
  if (bad) return bad;
  const block = blockOf(piece.block);
  if (t.ship && block.grid !== "both" && block.grid !== "S") return "NOT ON A SHIP";
  if (!t.ship && block.grid === "S") return "ONLY ON A SHIP";
  if (t.structure && !t.ship && !inBaseArea(t.structure, piece.x, piece.y)) return "OUTSIDE THE BASE'S AREA";
  if (t.pieces.some((q) => q.id === piece.id)) return "DUPLICATE ID";
  if (t.pieces.some((q) => q.x === piece.x && q.y === piece.y && q.z === piece.z)) return "CELL TAKEN";
  const locked = lockReason(state, ship, block.id);
  if (locked) return locked;
  const onShip = !!t.ship, core = isCoreFor(block.id, onShip) ? t.pieces.find((q) => q.welded && isCoreFor(q.block, onShip)) : undefined;
  if (onShip) { const big = sizeReason(t.pieces, piece, block.id); if (big) return big; }
  // A Core placed where one stands is welded at once (below), so its cost is checked here, not at the weld.
  if (core) { const why = coreSwapShortfall(ship, t, core, block.id); if (why) return why; }
  if (block.id === "condenser" && !gasAt(state, t.structure!)) { const gas = gasHere(state, t.structure!); return gas ? `${gas.toUpperCase()}: ${NOT_IN_GAME}` : "NO ATMOSPHERE HERE"; }
  if (block.id === "extractor") {
    const p = planetById(state, t.structure!.planet);
    if (!p) return "NO EXTRACTOR HERE";
    if (extractorAt(state, p.id)) return `${up(p.name)} HAS AN EXTRACTOR`;
  }
  const placed: Piece = { id: piece.id, x: piece.x, y: piece.y, z: piece.z, kind: piece.kind as PieceKind, dir: piece.dir, orient: piece.orient === undefined ? orientOfDir(piece.kind, piece.dir) : fitOrient(block.id, piece.kind, piece.orient), profile: piece.profile as Profile, color: piece.color, welded: false, by: ship.name, block: block.id, ...(block.id === "extractor" ? { acc: 0 } : {}) };
  // Placing a second core moves the core at once (plan 50): the old one is deleted and its
  // resources become the new one, welded where it was placed, so the grid is never without one.
  // A Core of another tier is an upgrade or a downgrade: the new one's cost is paid and the old one's returned.
  t.pieces.push(placed);
  if (core) { swapCore(state, ship, t, core, placed); placed.welded = true; noteWeld(state, placed); }
  ship.builtAt = state.t;
  return null;
}
// A ship's size is set by its Cockpit's tier (2026-11-15, COCKPIT_SIZES): a placement may not grow the ship's
// bounds past it on any axis (width y, length x, height z). A Cockpit placed sets the size it is checked against.
// A ship already larger on an axis keeps that size: only growing past the limit is refused.
export function sizeReason(pieces: Piece[], p: { x: number; y: number; z: number }, block: BlockId): string | null {
  const core = isCoreFor(block, true) ? block : pieces.find((q) => q.welded && isCoreFor(q.block, true))?.block;
  if (!core) return null;
  const [w, l, h] = shipSizeLimit(core);
  const span = (qs: { x: number; y: number; z: number }[], k: "x" | "y" | "z") => qs.length ? Math.max(...qs.map((q) => q[k])) - Math.min(...qs.map((q) => q[k])) + 1 : 0;
  const after = [...pieces, p];
  for (const [k, max] of [["y", w], ["x", l], ["z", h]] as const) { const n = span(after, k); if (n > max && n > span(pieces, k)) return `${blockOf(core).name.toUpperCase()}: ${w}x${l}x${h} MAX`; }
  return null;
}
// The Core's tier does not gate a weld (plan 50): what a crew may weld is what
// it has learned with Data (plan 56), on any grid. The Core's tier sets only what a base runs
// (economy.ts). Kept so the client's weld queue still compiles; it refuses nothing.
export function weldTierReason(_state: WorldState, _ship: Ship, _id: string, _block: string): string | null { return null; }
// What a Core of another tier is short of, against the reach the old one's cost is returned to.
function coreSwapShortfall(ship: Ship, t: EditTarget, old: Piece, block: string): string | null {
  if (tierOfCore(old.block) === tierOfCore(block)) return null;
  const back = { ...(t.structure?.items ?? {}) };
  for (const [k, n] of Object.entries(blockOf(old.block).cost)) back[k] = (back[k] || 0) + n;
  return costShortfall(t.structure ? [back, ship.items] : [ship.items], blockOf(block).cost);
}
function swapCore(state: WorldState, ship: Ship, t: EditTarget, old: Piece, to: Piece): void {
  if (tierOfCore(old.block) !== tierOfCore(to.block)) {
    refund(blockOf(old.block).cost, t.structure ? undefined : ship, t.structure);
    spend(ship, t.structure, to.block);
    if (t.structure) log(state, `${ship.name} set ${t.structure.name}'s core to ${blockOf(to.block).name}`);
  }
  moveCore(old, to, t.pieces);
}

// Removing is a shot from the figure (plan 21): the client says when it lands, at most
// SHOT_MAX_DELAY out, and the piece goes when the sim reaches that time (at once for no delay).
// Removing a frame takes it back; grinding a welded piece returns its whole cost to the ship's
// cargo, then the structure's pool (plan 47). A grid's last welded core stays (plan 50).
export function removePiece(state: WorldState, ship: Ship, id: string, pieceId: string, delay = 0): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece) return null;
  if (isCoreFor(piece.block, !!t.ship) && piece.welded && t.pieces.filter((q) => q.welded && isCoreFor(q.block, !!t.ship)).length <= 1) return t.ship ? "THE COCKPIT STAYS" : "THE COMPUTER STAYS";
  const wait = Number.isFinite(delay) ? clamp(delay, 0, K.SHOT_MAX_DELAY) : 0;
  if (wait > 0) { piece.removeAt = state.t + wait; piece.removeBy = ship.name; return null; }
  takePiece(state, t.pieces, t.structure, piece, ship);
  return null;
}
function takePiece(state: WorldState, pieces: Piece[], s: Structure | null, piece: Piece, by: Ship | undefined): void {
  pieces.splice(pieces.indexOf(piece), 1);
  if (piece.welded && !piece.lent) refund(blockOf(piece.block).cost, by, s);
  if (s) for (const sh of state.ships) if (sh.pad && sh.pad.structure === s.id && sh.pad.piece === piece.id) leavePad(sh);
}
// A ground block's cost goes back to the grinding ship's cargo as far as it has room (counted after
// the piece is gone, for a ship grinding its own Cargo), then the pool; what fits nowhere stays in the cargo.
function refund(cost: Record<string, number>, ship: Ship | undefined, s: Structure | null): void {
  for (const [name, n] of Object.entries(cost)) {
    const toCargo = ship ? Math.min(n, cargoRoom(ship)) : 0;
    if (ship) addItem(ship.items, name, toCargo);
    const rest = n - toCargo;
    if (rest <= 0) continue;
    if (s) addItem(s.items, name, rest); else if (ship) addItem(ship.items, name, rest);
  }
}
// Shots that have landed take their pieces.
function landShots(state: WorldState): void {
  for (const s of state.structures) for (const piece of s.pieces.filter((q) => q.removeAt != null && q.removeAt <= state.t)) takePiece(state, s.pieces, s, piece, findShip(state, piece.removeBy ?? ""));
  for (const sh of state.ships) for (const piece of sh.pieces.filter((q) => q.removeAt != null && q.removeAt <= state.t)) takePiece(state, sh.pieces, shipPool(state, sh), piece, findShip(state, piece.removeBy ?? ""));
}


// Turns a placed slope or corner in place (plan 42): to the orientation sent, one of the 24, or
// without one by quarter turns about the vertical, clockwise on screen for positive; free, like a
// turn of the pick. Refused for a piece with no sides, and a tip for a block that stays upright.
export function turnPiece(state: WorldState, ship: Ship, id: string, pieceId: string, quarters: number, orient?: unknown): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece) return null;
  if (!hasSides(piece.kind)) return "THAT PIECE DOES NOT TURN";
  let next: number;
  if (orient !== undefined) {
    if (!validOrient(orient)) return "BAD ORIENTATION";
    if (tiltOf(orient) && !canTip(piece.block, piece.kind)) return `${a(blockOf(piece.block).name.toUpperCase())} STAYS UPRIGHT`;
    next = orient;
  } else next = yawOrient(orientOf(piece), Math.round(quarters) || 1);
  piece.orient = next; piece.dir = dirOfOrient(piece.kind, next);
  return null;
}

// Recolours a placed piece in place (plan 58, the Select tool): free, on a grid the ship may edit, to one of the
// pick colours (an extractor stays cyan in the client's drawing whatever it holds). The client undoes it by sending the old colour.
export function recolorPiece(state: WorldState, ship: Ship, id: string, pieceId: string, color: string): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  if (!PIECE_COLORS.includes(color)) return "BAD COLOUR";
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece) return null;
  piece.color = color;
  return null;
}

// The weld commits a figure's trip: the block's cost from the ship's cargo, then the structure's
// pool (for the ship's own grid, the base it is docked at or beside: shipPool). A frame already welded (by another figure) costs nothing and refuses nothing.
// A core frame left from before the move rule (plan 50) still moves the core when welded, at no cost.
export function weldPiece(state: WorldState, ship: Ship, id: string, pieceId: string): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece || piece.welded) return null;
  const old = isCoreFor(piece.block, !!t.ship) ? t.pieces.find((q) => q.welded && isCoreFor(q.block, !!t.ship)) : undefined;
  if (old) { const why = coreSwapShortfall(ship, t, old, piece.block); if (why) return why; swapCore(state, ship, t, old, piece); }
  else if (!spend(ship, t.structure, piece.block)) return shortfall(ship, t.structure, piece.block);
  piece.welded = true;
  noteWeld(state, piece);
  if (t.structure) noteContribution(state, ship, t.structure, blockOf(piece.block).name);
  ship.builtAt = state.t;
  return null;
}
// The new core takes the old one's state (the Crucible's batch, the Cockpit's charge, a pause) as it takes its place.
function moveCore(old: Piece, to: Piece, pieces: Piece[]): void {
  pieces.splice(pieces.indexOf(old), 1);
  if (old.batch) to.batch = old.batch;
  if (old.charge !== undefined) to.charge = old.charge;
  if (old.paused) to.paused = true;
}

// The pause switch (plan 46): a welded machine on a grid the ship may edit (its own, or a base in
// reach) is paused or resumed. A paused machine starts no batch, finishes none and draws no Power.
export function pauseMachine(state: WorldState, ship: Ship, id: string, pieceId: string, on: boolean): string | null {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece) return "NO SUCH PIECE";
  // The Condenser pauses too, so a full pool need not fill with gas.
  if (!machineOf(piece.block) && piece.block !== "condenser") return "NOT A MACHINE";
  if (!piece.welded) return "NOT WELDED YET";
  if (on) { piece.paused = true; piece.dark = false; } else delete piece.paused;
  return null;
}
// Setting a recipe (plan 64): a welded lab on a grid the ship may edit makes a recipe of its own, up
// to the reserve, only while it is set on that machine; with none set it makes nothing.
// Why the switch is refused, or the piece it would set (the client greys its control with this).
export function recipeSwitch(state: WorldState, ship: Ship, id: string, pieceId: string, recipe: string): Piece | string {
  const t = editable(state, ship, id);
  if (typeof t === "string") return t;
  const piece = t.pieces.find((q) => q.id === pieceId);
  if (!piece) return "NO SUCH PIECE";
  const m = machineOf(piece.block);
  if (!m || m.kind !== "lab") return "NOT A LAB";
  if (!piece.welded) return "NOT WELDED YET";
  if (!RECIPES.some((c) => c.name === recipe && c.machines.includes(m.id))) return `NOT A RECIPE OF THE ${m.name.toUpperCase()}`;
  return piece;
}
export function setRecipe(state: WorldState, ship: Ship, id: string, pieceId: string, recipe: string, on: boolean): string | null {
  const piece = recipeSwitch(state, ship, id, pieceId, recipe);
  if (typeof piece === "string") return piece;
  const set = (piece.recipes ?? []).filter((r) => r !== recipe);
  if (on) set.push(recipe);
  if (set.length) piece.recipes = set; else delete piece.recipes;
  return null;
}

export function setPilot(state: WorldState, ship: Ship, on: boolean, turn: number, thrust: number, aim: number | null = null, scoop = false, fast = false): string | null {
  if (!on) { if (!ship.warp) { ship.pilot = null; ship.thrust = 0; } return null; }
  const why = canPilot(state, ship);
  if (why) return why;
  ship.order = null; ship.queue = [];
  ship.pilot = { turn: clamp(turn, -1, 1), thrust: clamp(thrust, -1, 1), aim: Number.isFinite(aim as number) ? norm(aim as number) : null, scoop, at: state.t, fast };
  return null;
}

export function setDamping(ship: Ship, on: boolean): void { ship.damping = on; }

// ---- the actions (plan 44): one validator each, null or the reason; the server refuses with it and the bar greys with it ----

const up = (s: string) => s.toUpperCase();
// home: the home planet's landing site, where Return goes (plan 22, The ground start).
export type GoTarget = { kind: "planet" | "home" | "structure" | "field" | "ore" | "sector" | "ship"; id: string | number; field?: number | null; face?: number | null };
// The planet a reason names: the one the ship is at, else the one whose space is nearest.
export function nearestPlanet(state: WorldState, ship: Ship): Planet | null {
  const at = planetById(state, ship.surface ?? ship.holding);
  if (at) return at;
  let best: Planet | null = null, bd = Infinity;
  for (const p of sectorOf(state, ship).planets) { const { pos } = planetAt(p, state.t), d = Math.hypot(pos.x - ship.x, pos.y - ship.y) / spaceRadius(p); if (d < bd) { bd = d; best = p; } }
  return best;
}
// Where Scoop works: the surface the ship is on, the planet it holds at, else the nearest.
export function scoopTarget(state: WorldState, ship: Ship): Planet | null { return nearestPlanet(state, ship); }
// The bases a ship can dock at where it is: the space structures of the planet it holds at.
export function dockBases(state: WorldState, ship: Ship): Structure[] {
  if (ship.surface) return nearbyStructures(state, ship).filter((s) => s.plane === "surface");
  return ship.holding ? state.structures.filter((s) => s.plane === "space" && s.planet === ship.holding) : [];
}
// The one extractor at a planet: an extractor piece on any base there.
export function extractorAt(state: WorldState, planetId: string | null): { structure: Structure; piece: Piece } | null {
  if (!planetId) return null;
  for (const s of state.structures) if (s.planet === planetId) { const piece = s.pieces.find((q) => q.block === "extractor"); if (piece) return { structure: s, piece }; }
  return null;
}
// The base Build extractor lays on: yours in the orbit the ship holds in, or yours in reach on the surface.
export function extractorBase(state: WorldState, ship: Ship): Structure | null {
  if (ship.holding) return state.structures.find((s) => s.plane === "space" && s.planet === ship.holding && s.by === ship.name) ?? null;
  if (ship.surface) return nearbyStructures(state, ship).find((s) => s.plane === "surface" && s.planet === ship.surface && s.by === ship.name) ?? null;
  return null;
}
// A free foundation cell for an extractor: nearest the planet's nearest field on a surface, nearest the grid's centre in orbit.
export function extractorCell(state: WorldState, s: Structure): [number, number] | null {
  const n = gridCells(s), h = n / 2;
  let tx = h - 0.5, ty = h - 0.5;
  const p = planetById(state, s.planet);
  if (p && s.plane === "surface") {
    let bd = Infinity;
    for (const f of layoutOf(state, p, faceOf(s, p)).fields) { const d = Math.hypot(f.x - (s.x + h), f.y - (s.y + h)); if (d < bd) { bd = d; tx = f.x - s.x; ty = f.y - s.y; } }
  }
  let best: [number, number] | null = null, bd = Infinity;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (s.pieces.some((q) => q.x === x && q.y === y && q.z === 0) || !inBaseArea(s, x, y)) continue;
    const d = Math.hypot(x - tx, y - ty);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  return best;
}

// Thrust and mass (plan 47). A ship's usable thrust: its fuel thrusters' while it holds fuel, plus
// its lit Ion thrusters' (dark ones are those its grid could not supply while thrusting; at rest,
// those the grid's supply would carry). With none it cannot fly, and the reason names why.
export type ThrustReport = { thrust: number; fuel: number; ion: number; reason: string | null };
// Each fuel thruster fires on its own fuel (the Antigravity fields on Carbon, the Launch thrusters on
// Propellant); with none fuelled the reason names the fuel the first dry one wants.
export function thrustOf(state: WorldState, ship: Ship): ThrustReport {
  let fuel = 0, ions: Piece[] = [], dry: string | null = null;
  for (const q of ship.pieces) {
    if (!q.welded) continue;
    const b = blockOf(q.block);
    if (!b.thrust) continue;
    if (!b.burns) ions.push(q);
    else if (fueledWith(ship, b.burns.item)) fuel += b.thrust;
    else dry ??= b.burns.item;
  }
  const ionThrust = blockOf("ion").thrust!, ionDraw = blockOf("ion").draws!;
  const lit = ship.thrust > 0 ? ions.filter((q) => !q.dark).length : Math.min(ions.length, Math.floor(powerAvailable(state, ship) / ionDraw + 1e-9));
  const ion = lit * ionThrust, thrust = fuel + ion, wants = dry ? `NO ${dry.toUpperCase()}` : null;
  const reason = thrust > 0 ? null : !wants && !ions.length ? "NO ANTIGRAVITY FIELD" : wants && ions.length ? `${wants} OR POWER` : wants ?? "NO POWER";
  return { thrust, fuel, ion, reason };
}
// Whether a ship can feed a thruster that burns `item`: burn left of it, or one aboard.
export function fueledWith(ship: Ship, item: string): boolean { return (ship.burn[item] ?? 0) > 1e-9 || (ship.items[item] || 0) >= 1; }
// The Power a ship's own grid could give now (plan 48): its solar, its stores at their rates while charged, its burners while fuelled.
function powerAvailable(state: WorldState, ship: Ship): number {
  const light = shipLight(state, ship);
  let p = 0;
  for (const q of ship.pieces) {
    if (!q.welded || q.dark) continue;
    const b = blockOf(q.block);
    if (b.solar) p += b.makes! * light;
    else if (b.store && (q.charge ?? 0) > 1e-9) p += b.rate!;
    else if (b.fuel && ((q.fuelLeft ?? 0) > 1e-9 || fuelIn([ship.items], b.fuel))) p += b.makes!;
  }
  return p;
}
// Mass is plan 61's, in kg: welded blocks plus cargo (`shipMass` in mass.ts).
// Welded Wheels and welded thrusters on a ship, and the welded thrusters' catalog thrust.
export function wheelCount(ship: Ship): number { return ship.pieces.reduce((n, q) => n + (q.welded && q.block === "wheels" ? 1 : 0), 0); }
export function thrusterCount(ship: Ship): number { return ship.pieces.reduce((n, q) => n + (q.welded && blockOf(q.block).thrust ? 1 : 0), 0); }
export function weldedThrust(ship: Ship): number { return ship.pieces.reduce((t, q) => t + (q.welded ? blockOf(q.block).thrust ?? 0 : 0), 0); }
// Moving on a surface (plan 61): factors on the surface cap and on DRIVE_ACCEL. On Wheels (driving
// with any welded) mass over what the Wheels carry slows the start and, less, the top speed, each
// with a floor; thrusters are dead weight there. Flying, mass costs only acceleration: thrust over mass
// against the first rover that flies, clamped, times thrusterBoost. Driving with no Wheels (issue 187)
// scrapes along on the thrusters: the flying factors times NO_WHEELS_SPEED and NO_WHEELS_ACCEL, and
// noWheels is set (the client's grind and NO WHEELS readout).
export type SurfaceMotion = { speed: number; accel: number; mass: number; e: number; noWheels?: boolean };
export function surfaceMotion(ship: Ship): SurfaceMotion {
  const mass = shipMass(ship), wheels = wheelCount(ship);
  if (ship.mode === "fly") return { speed: 1, accel: hoverAccelFactor(weldedThrust(ship), mass) * thrusterBoost(ship), mass, e: 0 };
  if (!wheels) return { speed: K.NO_WHEELS_SPEED, accel: hoverAccelFactor(weldedThrust(ship), mass) * thrusterBoost(ship) * K.NO_WHEELS_ACCEL, mass, e: 0, noWheels: true };
  const e = encumbrance(mass, wheels);
  return { speed: wheelSpeedFactor(e), accel: wheelAccelFactor(e), mass, e };
}
// The top-speed factor alone (the drive cap's share of surfaceMotion).
export function driveFactor(ship: Ship): number { return surfaceMotion(ship).speed; }
// Each thruster past the first adds THRUSTER_BOOST to acceleration, in space and flying on a surface.
const THRUSTER_BOOST = 0.05;
export function thrusterBoost(ship: Ship): number { return 1 + Math.max(0, thrusterCount(ship) - 1) * THRUSTER_BOOST; }
let starterRatio = 0;
// The FIG. 03 hull's thrust over mass (kg, no cargo), the reference every ship's acceleration in space is measured against.
function starterThrustPerMass(): number {
  if (!starterRatio) { const p = defaultHull("starter"); starterRatio = p.reduce((t, q) => t + (blockOf(q.block).thrust ?? 0), 0) / hullMass(p); }
  return starterRatio;
}
// Acceleration in space: MAIN_ENGINE_ACCEL times thrust over mass (plan 61's, cargo included) against the starter's, clamped; 0 with no usable thrust.
// More thrusters accelerate harder (thrusterBoost).
export function shipAccel(state: WorldState, ship: Ship, report = thrustOf(state, ship)): number {
  if (report.thrust <= 0) return 0;
  const ratio = report.thrust / Math.max(1, shipMass(ship)) / starterThrustPerMass();
  return K.MAIN_ENGINE_ACCEL * clamp(ratio, ACCEL_MIN, ACCEL_MAX) * thrusterBoost(ship);
}
// Burns the fuelled thrusters' share of dt at the thrust asked, each from its own fuel in the cargo.
function burnFuel(ship: Ship, dt: number): void {
  const need: Record<string, number> = {};
  for (const q of ship.pieces) { const b = blockOf(q.block); if (q.welded && b.burns && fueledWith(ship, b.burns.item)) need[b.burns.item] = (need[b.burns.item] ?? 0) + (ship.thrust * dt) / b.burns.seconds; }
  for (const [item, n] of Object.entries(need)) {
    let left = ship.burn[item] ?? 0;
    while (left < n - 1e-12 && takeItem(ship.items, item, 1) === 1) left += 1;
    left = Math.max(0, left - n);
    if (left > 1e-12) ship.burn[item] = left; else delete ship.burn[item];
  }
}
export function thrustReason(state: WorldState, ship: Ship): string | null { return thrustOf(state, ship).reason; }
export function hasThruster(ship: Ship): boolean { return ship.pieces.some((q) => q.welded && !!blockOf(q.block).thrust); }
// The ship's reach class now (plan 36, Reach): its best thruster that can fire.
export function shipReach(state: WorldState, ship: Ship): Reach {
  return reachOfPieces(ship.pieces, (item) => fueledWith(ship, item), thrustOf(state, ship).ion > 0 || ship.pieces.some((q) => q.welded && q.block === "ion" && !q.dark && ship.thrust > 0));
}
// The planet whose space a ship is in or on (a moon's surface counts as its planet's space), or null.
function spaceHere(state: WorldState, ship: Ship): Planet | null {
  const b = planetById(state, ship.surface ?? ship.holding);
  return b ? spaceOf(state, b) : null;
}
// What reach a flight to `body` needs from where the ship is (plan 36): out of the planet's space
// Launch thrusters Mk2; anywhere inside it (down to or up from the planet, a moon, an orbital base)
// Launch thrusters.
export function reachNeeded(state: WorldState, ship: Ship, body: Planet, _orbital = false): Reach {
  const here = spaceHere(state, ship), there = spaceOf(state, body);
  // Out in open space (past every well, after a warp) no well holds the ship.
  if (!here) return REACH.face;
  return here.id !== there.id ? REACH.system : REACH.launch;
}
// Null when the ship's reach covers `need`. Short of it: when a thruster that would reach is welded
// but its fuel is out, the fuel it wants (`NO PROPELLANT`), else the thruster class that would.
export function reachWhy(state: WorldState, ship: Ship, need: Reach): string | null {
  if (shipReach(state, ship) >= need) return null;
  const dry = dryFuelFor(ship.pieces, need, (item) => fueledWith(ship, item));
  return dry ? `NO ${dry.toUpperCase()}` : REACH_REFUSAL[need];
}
export function canGo(state: WorldState, ship: Ship, target: GoTarget | null): string | null {
  if (ship.warp) return "IN THE LANE";
  // On the ground (plan 22) a field, a base or the body the ship is on is reached by driving, which
  // takes Wheels or a thruster; every other target flies and takes usable thrust.
  const s0 = target?.kind === "structure" ? structureById(state, String(target.id)) : undefined;
  const ground = !!ship.surface && (((target?.kind === "field" || target?.kind === "planet") && ship.surface === String(target.id)) || (!!s0 && s0.plane === "surface" && ship.surface === s0.planet && sameFaceAs(state, ship, s0)));
  { const why = ground ? driveReason(ship) : thrustReason(state, ship); if (why) return why; }
  if (!target || target.kind === "ship") return "SELECT A PLANET, BASE OR FIELD";
  if (!ground && target.kind !== "sector" && target.kind !== "field") {
    const s = target.kind === "structure" ? s0 : undefined;
    const body = target.kind === "home" ? homePlanet(state) : planetById(state, s ? s.planet : String(target.id));
    if (body && sectorIndexOfPlanet(state, body.id) === ship.sectorIndex && !(ship.surface === body.id && !s)) {
      const why = reachWhy(state, ship, reachNeeded(state, ship, body, s?.plane === "space"));
      if (why) return why;
    }
  }
  if (target.kind === "sector") {
    const to = Number(target.id), g = galaxy(state);
    if (!Number.isInteger(to) || !g.sectors[to]) return "NO SUCH SECTOR";
    if (to === ship.sectorIndex) return `ALREADY IN ${up(g.sectors[to].name)}`;
    // The Folding Core (plans 36, 41) is the last rung of the climb: a ship without one welded stays in its
    // sector, and each jump burns its Quintessence.
    if (!ship.pieces.some((q) => q.welded && q.block === "warpDrive")) return "NO FOLDING CORE";
    { const dry = jumpShort(ship); if (dry) return dry; }
    return laneBetween(g, ship.sectorIndex, to) ? null : `NO LANE TO ${up(g.sectors[to].name)}`;
  }
  if (target.kind === "home") {
    if (ship.sectorIndex !== state.galaxy.home) return `HOME IS IN ${up(homeSector(state).name)}`;
    // On the home planet away from the landing site, Home is a launch, a flight and a landing
    // (issue 192), with Launch's gates; by the site it is refused with where the ship is.
    if (ship.surface !== homePlanet(state).id) return null;
    return atHomeSite(state, ship) ? `ALREADY ON ${up(homePlanet(state).name)}` : canLaunch(state, ship);
  }
  if (target.kind === "structure") {
    const s = structureById(state, String(target.id));
    if (!s) return "NO SUCH BASE";
    // Go ends docked on a free pad, else at the base's perimeter (goToBase); already there is a refusal.
    if (ship.pad?.structure === s.id) return `${ship.surface ? "PARKED" : "DOCKED"} AT ${up(s.name)}`;
    const dockable = !!choosePadFor(state, ship, s);
    if (s.plane === "surface" && atPerimeter(state, ship, s) && !dockable) return `ALREADY AT ${up(s.name)}`;
    if (s.plane === "space" && !ship.surface && ship.holding === s.planet && !dockable) return `ALREADY AT ${up(s.name)}: NO FREE PAD`;
    if (s.plane === "surface" && ship.surface === s.planet) {
      if (sameFaceAs(state, ship, s)) return null;
      // On another face of the base's body: cross in flight (plan 55).
      return thrustReason(state, ship) ?? reachWhy(state, ship, REACH.flight);
    }
    if (s.plane === "space" && !ship.surface && ship.holding === s.planet) return null;
    const why = canGo(state, ship, { kind: "planet", id: s.planet! });
    // Holding at the body already: Go descends to the base (or docks at an orbital one).
    return why && why.startsWith("ALREADY") ? null : why;
  }
  const p = planetById(state, String(target.id));
  if (!p) return "NO SUCH BODY";
  if (sectorIndexOfPlanet(state, p.id) !== ship.sectorIndex) return "NOT IN THIS SECTOR";
  if (target.kind === "ore") return canScoop(state, ship, p.id);
  if (target.kind === "field") {
    const f = Number(target.field);
    if (ship.surface !== p.id) return `DESCEND TO ${up(p.name)} FIRST`;
    // A field on another face of this body is reached by flight across the edges (plan 55).
    const tf = Number.isInteger(target.face) ? (target.face as number) : faceOf(ship, p);
    if (tf < 0 || tf >= facesOf(p.shape).length) return "NO SUCH FACE";
    if (tf !== faceOf(ship, p)) { const why = thrustReason(state, ship) ?? reachWhy(state, ship, REACH.flight); if (why) return why; }
    if (!layoutOf(state, p, tf).fields[f]) return "NO SUCH DEPOSIT";
    if (fieldsLeft(state, p, tf)[f] <= 0) return "THE DEPOSIT IS EMPTY";
    return cargoRoom(ship) <= 0 ? "CARGO FULL" : null;
  }
  if (ship.surface === p.id) return `ALREADY AT ${up(p.name)}`;
  if (p.parent) { const space = spaceOf(state, p); return ship.holding === space.id ? `ALREADY IN ${up(space.name)}'S SPACE: LAND` : null; }
  return ship.holding === p.id ? `ALREADY AT ${up(p.name)}` : null;
}
export function canDescend(state: WorldState, ship: Ship): string | null {
  if (ship.warp) return "IN THE LANE";
  if (ship.surface) return "ALREADY ON THE SURFACE";
  return planetById(state, ship.holding) ? null : "FLY INTO A PLANET'S SPACE TO DESCEND";
}
// Land's reason (plan 18): a body or orbital base outside the space the ship holds in is refused,
// naming the space to fly into; a surface base lands on its body.
export function canLand(state: WorldState, ship: Ship, target: string | null = null): string | null {
  if (!target) return canDescend(state, ship);
  if (ship.warp) return "IN THE LANE";
  if (ship.surface) return "ALREADY ON THE SURFACE";
  const here = planetById(state, ship.holding), s = structureById(state, target);
  if (s) {
    if (s.plane === "surface") return canLand(state, ship, s.planet);
    const at = planetById(state, s.planet);
    if (!at) return "NO SUCH BASE";
    if (here?.id !== at.id) return `FLY INTO ${up(at.name)}'S SPACE TO LAND ON ${up(s.name)}`;
    { const why = reachWhy(state, ship, REACH.launch); if (why) return why; }
    if (ship.pad?.structure === s.id) return "ALREADY ON A PAD";
    if (!hasComputer(s)) return "NO COMPUTER";
    { const closed = dockRefusal(s, ship); if (closed) return closed; }
    return choosePad(state, ship, s) ? null : `NO FREE PAD ON ${up(s.name)}`;
  }
  const body = planetById(state, target);
  if (!body) return "NO SUCH BODY";
  const space = spaceOf(state, body);
  if (here?.id !== space.id) return `FLY INTO ${up(space.name)}'S SPACE TO LAND ON ${up(body.name)}`;
  return body.parent ? reachWhy(state, ship, REACH.launch) : null;
}
export function canLaunch(state: WorldState, ship: Ship): string | null {
  const body = planetById(state, ship.surface);
  if (!body) return "ONLY FROM A SURFACE";
  return thrustReason(state, ship) ?? reachWhy(state, ship, REACH.launch);
}
// Where Haul unloads (plan 22, The ground start): the newest base in this sector the ship owns or is
// crew at, with a Computer, that can take it: a surface base, or an orbit base with a free pad.
export function haulBase(state: WorldState, ship: Ship): Structure | null {
  return state.structures.filter((s) => !isNpcBase(s) && hasComputer(s) && sectorIndexOfStructure(state, s) === ship.sectorIndex && mayTake(s, ship))
    .filter((s) => s.plane === "surface" || !!choosePad(state, ship, s) || ship.pad?.structure === s.id)
    .sort((a, b) => b.foundedAt - a.foundedAt)[0] ?? null;
}
export function canDock(state: WorldState, ship: Ship): string | null {
  if (ship.warp) return "IN THE LANE";
  if (ship.pad) return "ALREADY ON A PAD";
  if (!ship.surface && !ship.holding) return "FLY INTO A PLANET'S SPACE TO DOCK";
  // On a surface the act is Park (plan 60): the refusals say so.
  const padded = dockBases(state, ship).filter((s) => choosePad(state, ship, s));
  if (!padded.length) return ship.surface ? "NO BASE WITH A FREE PAD TO PARK ON" : "NO BASE WITH A FREE PAD HERE";
  const allowed = padded.filter((s) => mayDock(s, ship));
  if (!allowed.length) return dockRefusal(padded[0], ship);
  return allowed.some(hasComputer) ? null : "NO COMPUTER";
}
export function canUndock(_state: WorldState, ship: Ship): string | null { return ship.pad ? null : ship.surface ? "NOT PARKED" : "NOT ON A PAD"; }
export function canEnter(state: WorldState, ship: Ship): string | null { return nearbyStructures(state, ship).length ? null : "NO BASE IN REACH"; }
export function canFound(state: WorldState, ship: Ship): string | null {
  if (ship.warp) return "IN THE LANE";
  if (ship.surface) {
    const p = planetById(state, ship.surface)!, face = faceOf(ship, p), cx = Math.floor(ship.x / K.CELL_UNITS), cy = Math.floor(ship.y / K.CELL_UNITS);
    if (state.structures.some((s) => s.plane === "surface" && s.planet === p.id && faceOf(s, p) === face && cx >= s.x && cx < s.x + gridCells(s) && cy >= s.y && cy < s.y + gridCells(s))) return "A STRUCTURE IS HERE";
    const at = basePlace(state, ship);
    return typeof at === "string" ? at : null;
  }
  const p = planetById(state, ship.holding);
  if (!p) { const n = nearestPlanet(state, ship); return `FLY INTO ${n ? up(n.name) + "'S" : "A PLANET'S"} SPACE TO FOUND A BASE`; }
  return state.structures.some((s) => s.plane === "space" && s.planet === p.id && s.by === ship.name) ? `YOU ALREADY HAVE A BASE IN ${up(p.name)}'S ORBIT` : null;
}
// Where Found puts a surface base (plan 54): its 28 by 28 grid (plan 60) round the ship, slid inward
// (toward the face's centroid) until every cell the top tier's area touches is on the face and clear
// of the range and of pieces (the interior rock under the grid is cleared when it is founded);
// refused when none fits before the centroid (NO ROOM HERE), or within 60 cells, centre to centre,
// of another base on the face (TOO CLOSE TO <BASE>). 60 is more than the grids' diagonal (28 x 1.42),
// so neither grids nor areas can overlap. Returns the grid's corner cell.
export const BASE_SPACING_CELLS = 60;
// The cell a ship drives to for a surface base (plan 54): the clear cell nearest the south point of
// its area whose centre is a cell inside the area (plan 60), so a ship that arrives there can
// unload, transfer and edit. With no such cell, the clear cell nearest that south point.
export function baseDoor(state: WorldState, body: Planet, base: Structure): [number, number] {
  const face = faceOf(base, body), layout = layoutOf(state, body, face), blocked = blockedAt(state, body, "drive", face);
  const [cx, cy] = baseCentre(base), r = baseRadius(base) - 1, tx = cx, ty = cy + baseRadius(base);
  let best: [number, number] | null = null, bd = Infinity;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    if (x < 0 || y < 0 || x >= layout.side || y >= layout.side || Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r || blocked(x, y)) continue;
    const d = Math.hypot(x + 0.5 - tx, y + 0.5 - ty);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  if (best) return best;
  const x = Math.min(layout.side - 1, Math.floor(tx)), y = Math.min(layout.side - 1, Math.floor(ty));
  return blocked(x, y) ? nearestFree(layout.side, blocked, x, y) : [x, y];
}
export function basePlace(state: WorldState, ship: Ship): [number, number] | string | null {
  const p = planetById(state, ship.surface);
  if (!p) return null;
  const face = faceOf(ship, p), layout = layoutOf(state, p, face), walls = blockedAt(state, p, "fly", face), ground = groundAt(state, p, face);
  const blocked = (x: number, y: number) => walls(x, y) || ground(x, y) === RANGE;
  const sx = ship.x / K.CELL_UNITS, sy = ship.y / K.CELL_UNITS, [gx, gy] = layout.origin, L = Math.hypot(gx - sx, gy - sy);
  const n = K.SURFACE_BASE_CELLS, h = n / 2, top = K.BASE_RADIUS_CELLS[K.BASE_RADIUS_CELLS.length - 1], sb = { plane: "surface" as const };
  const fits = (ox: number, oy: number) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (cellReach(sb, x, y) <= top && blocked(ox + x, oy + y)) return false; return true; };
  let at: [number, number] | null = null;
  for (let step = 0; step <= Math.ceil(L); step++) {
    const k = L > 0 ? Math.min(step, L) / L : 0, ox = Math.round(sx + (gx - sx) * k - h), oy = Math.round(sy + (gy - sy) * k - h);
    if (fits(ox, oy)) { at = [ox, oy]; break; }
  }
  if (!at) return "NO ROOM HERE";
  const near = state.structures.find((s) => { const [bx, by] = baseCentre(s); return s.plane === "surface" && s.planet === p.id && faceOf(s, p) === face && Math.hypot(bx - (at![0] + h), by - (at![1] + h)) < BASE_SPACING_CELLS; });
  return near ? `TOO CLOSE TO ${up(near.name)}` : at;
}
export function canBuildExtractor(state: WorldState, ship: Ship): string | null {
  if (ship.warp) return "IN THE LANE";
  const p = planetById(state, ship.holding ?? ship.surface);
  if (!p) return "FLY INTO A PLANET'S SPACE TO BUILD AN EXTRACTOR";
  if (extractorAt(state, p.id)) return `${up(p.name)} HAS AN EXTRACTOR`;
  const base = extractorBase(state, ship);
  if (!base) {
    const far = ship.surface && state.structures.find((s) => s.plane === "surface" && s.planet === p.id && s.by === ship.name);
    return far ? `DRIVE TO ${up(far.name)}` : `NEED A BASE AT ${up(p.name)} FIRST`;
  }
  if (!extractorCell(state, base)) return `NO FREE FOUNDATION CELL ON ${up(base.name)}`;
  return lockReason(state, ship, "extractor") ?? shortfall(ship, base, "extractor");
}
export function canScoop(state: WorldState, ship: Ship, target: string | null = null): string | null {
  if (ship.warp) return "IN THE LANE";
  const p = target === null ? scoopTarget(state, ship) : planetById(state, target);
  // Scooping a field on the surface the ship is on drives (plan 22); loose ore in space flies.
  { const why = p && ship.surface === p.id ? driveReason(ship) : thrustReason(state, ship); if (why) return why; }
  if (cargoRoom(ship) <= 0) return "CARGO FULL";
  if (!p) return "NO ORE HERE";
  if (sectorIndexOfPlanet(state, p.id) !== ship.sectorIndex) return "NOT IN THIS SECTOR";
  if (ship.surface === p.id) return fieldsLeft(state, p, faceOf(ship, p)).some((n) => n > 0) ? null : `NO ORE LEFT ON ${up(p.name)}`;
  return state.ore.some((o) => o.planet === p.id) ? null : `NO LOOSE ORE AT ${up(p.name)}`;
}
export function canHaul(state: WorldState, ship: Ship): string | null {
  if (ship.warp) return "IN THE LANE";
  const base = haulBase(state, ship);
  // A surface base on the surface the ship is on is driven to; anywhere else is a flight.
  const body = base ? planetById(state, base.planet) : undefined, otherFace = !!base && !!body && base.plane === "surface" && ship.surface === base.planet && faceOf(ship, body) !== faceOf(base, body);
  { const why = base && base.plane === "surface" && ship.surface === base.planet && !otherFace ? driveReason(ship) : thrustReason(state, ship); if (why) return why; }
  // From another face of the base's body, the haul crosses (plan 55): a Flight engine or above.
  if (otherFace) { const why = reachWhy(state, ship, REACH.flight); if (why) return why; }
  if (cargoToUnload(ship) <= 0) return "CARGO EMPTY";
  if (!base) return "FOUND A BASE TO HAUL TO";
  return ship.pad?.structure === base.id || (base.plane === "surface" && nearStructure(state, ship, base)) ? `AT ${up(base.name)}: UNLOAD HERE` : null;
}
// Driving or flight on a surface: flight (over rock) takes usable thrust (plan 22), driving Wheels or a thruster.
export function canMode(ship: Ship, mode: string, state?: WorldState): string | null {
  if (mode !== "drive" && mode !== "fly") return "NO SUCH MODE";
  if (!ship.surface) return "ONLY ON A SURFACE";
  return mode === "fly" ? (state ? thrustReason(state, ship) : hasThruster(ship) ? null : "NO ANTIGRAVITY FIELD") : driveReason(ship);
}
// The stick: on a surface it drives (Wheels or a thruster); in space it takes usable thrust.
export function canPilot(state: WorldState, ship: Ship): string | null { return ship.warp ? "IN THE LANE" : ship.surface && ship.mode !== "fly" ? driveReason(ship) : thrustReason(state, ship); }
// Unstuck (#207): the player's way out of a ship that cannot move. Sets the ship down at the home landing site, at rest and
// driving, as a Return ends. Not the console's cheat: nothing is told to the other players. Refused in a warp lane.
export function canUnstuck(state: WorldState, ship: Ship): string | null { return ship.warp ? "IN THE LANE" : null; }
// Whether the ship is stuck: it cannot thrust or drive where it is (no fuel, no thrust, no wheels or thrusters).
export function isStuck(state: WorldState, ship: Ship): boolean { return !ship.warp && !!canPilot(state, ship); }
export function unstuck(state: WorldState, ship: Ship): string | null {
  const why = canUnstuck(state, ship);
  if (why) return why;
  const p = setDownHome(state, ship);
  ship.queue = [];
  log(state, `${ship.name} unstuck: set down at the landing site on ${p.name}`);
  return null;
}
// Editing a structure by id (or the ship's own grid by the ship's id): null, or why the server refuses.
export function canEdit(state: WorldState, ship: Ship, id: string): string | null { const t = editable(state, ship, id); return typeof t === "string" ? t : null; }

// Dock: set down on a free pad of a base where the ship is (plan 44, the pad bias of plan 23).
export function dock(state: WorldState, ship: Ship): string | null {
  const why = canDock(state, ship);
  if (why) return why;
  ship.order = null; ship.queue = []; ship.pilot = null; ship.thrust = 0;
  settleOnPad(state, ship, dockBases(state, ship));
  return null;
}
// Undock: off the pad, back to holding.
export function undock(state: WorldState, ship: Ship): string | null {
  const why = canUndock(state, ship);
  if (why) return why;
  const s = structureById(state, ship.pad!.structure);
  leavePad(ship);
  log(state, `${ship.name} ${ship.surface ? "drove off" : "lifted off"} a pad at ${s ? s.name : "a base"}`);
  return null;
}
// Build extractor (plan 44): an extractor piece on your base at this planet, on the free foundation cell nearest its fields.
export function buildExtractor(state: WorldState, ship: Ship): string | null {
  const why = canBuildExtractor(state, ship);
  if (why) return why;
  const base = extractorBase(state, ship)!, [x, y] = extractorCell(state, base)!, p = planetById(state, base.planet)!;
  spend(ship, base, "extractor");
  const piece = extractorPiece(`${base.id}-x${state.nextId++}`, x, y, ship.name);
  base.pieces.push(piece);
  noteWeld(state, piece);
  log(state, `${ship.name} built an extractor at ${p.name}`);
  return null;
}
export const extractorPiece = (id: string, x: number, y: number, by: string, acc = 0): Piece => ({ id, x, y, z: 0, kind: "flat", dir: "", orient: 0, profile: "straight", color: PIECE_COLORS[1], welded: true, by, acc, block: "extractor" });
// What a ship's messages do: the server's dispatch, kept here so a driver can ask the sim what the
// server would answer (scripts/actions-path.mjs). Returns the refusal, or null.
export type ShipMessage =
  | { type: "order"; kind: OrderKind; target?: string; field?: number; face?: number; x?: number; y?: number; land?: string; queue?: boolean }
  | { type: "pilot"; on: boolean; turn?: number; thrust?: number; aim?: number | null; scoop?: boolean; damping?: boolean; fast?: boolean; stop?: boolean }
  | ({ type: "pose" } & Pose)
  | { type: "land"; on: boolean; target?: string; face?: number }
  | { type: "unstuck" }
  | { type: "dock" } | { type: "undock" } | { type: "found" } | { type: "extractor" }
  | { type: "boost"; on: boolean }
  | { type: "mode"; mode: string }
  | { type: "cross"; edge: number }
  | { type: "figure"; field: number }
  | { type: "clear"; x: number; y: number }
  | { type: "sample"; x: number; y: number }
  | { type: "place"; structure: string; piece: ClientPiece }
  | { type: "remove"; structure: string; id: string; delay?: number }
  | { type: "weld"; structure: string; id: string }
  | { type: "repair"; structure: string; id: string }
  | { type: "recover"; id: string } | { type: "salvage"; id: string } | { type: "abandon" }
  | { type: "pause"; structure: string; id: string; on: boolean }
  | { type: "disassemble"; structure: string }
  | { type: "recipe"; structure: string; id: string; recipe: string; on: boolean }
  | { type: "turn"; structure: string; id: string; quarters: number; orient?: number }
  | { type: "recolor"; structure: string; id: string; color: string }
  | InventoryMessage
  // Access at the Core (plan 23): the owner opens or closes the base, and sets a member's role (null removes).
  | { type: "access"; structure: string; member: string; role: MemberRole | null }
  | { type: "open"; structure: string; on: boolean }
  | { type: "rename"; structure: string; name: string }
  | { type: "trade"; row: number }
  | { type: "job"; id: string }
  | { type: "learn"; block: string }
  | { type: "scan"; item: string }
  | { type: "crewname"; text: string }
  | DroneMessage;
const idOf = (s: unknown) => (typeof s === "string" && ID_RE.test(s) ? s : "");
export function act(state: WorldState, ship: Ship, msg: ShipMessage): string | null {
  switch (msg.type) {
    case "order": { const o: ClientOrder = { kind: msg.kind, target: msg.target, field: msg.field, face: msg.face, x: msg.x, y: msg.y, land: msg.land }; return msg.queue === true ? queueOrder(state, ship, o) : giveOrder(state, ship, o); }
    case "pilot": {
      if (typeof msg.damping === "boolean") setDamping(ship, msg.damping);
      // Autopilot: Off (2026-11-15): the menu's switch ends the running order and the queue.
      if (msg.stop === true) { ship.order = null; ship.queue = []; }
      const was = !!ship.pilot;
      const why = setPilot(state, ship, !!msg.on, Number(msg.turn) || 0, Number(msg.thrust) || 0, typeof msg.aim === "number" ? msg.aim : null, !!msg.scoop, !!msg.fast);
      return was ? null : why;
    }
    // Your client's position of your ship (docs/netcode.md): taken when plausible, ignored quietly otherwise.
    case "pose": acceptPose(state, ship, msg); return null;
    case "land": return setLanded(state, ship, !!msg.on, typeof msg.target === "string" ? msg.target : null, typeof msg.face === "number" ? msg.face : null);
    case "unstuck": return unstuck(state, ship);
    case "boost": return setBoost(state, ship, msg.on === true);
    case "dock": return dock(state, ship);
    case "undock": return undock(state, ship);
    case "found": return found(state, ship);
    case "extractor": return buildExtractor(state, ship);
    case "mode": return setMode(ship, String(msg.mode), state);
    case "cross": return crossEdge(state, ship, Math.floor(Number(msg.edge)));
    case "figure": return sendFigure(state, ship, Number(msg.field));
    case "clear": return clearRock(state, ship, Math.floor(Number(msg.x)), Math.floor(Number(msg.y)));
    case "sample": return fetchSample(state, ship, Math.floor(Number(msg.x)), Math.floor(Number(msg.y)));
    case "place": return placePiece(state, ship, idOf(msg.structure), msg.piece);
    case "remove": return removePiece(state, ship, idOf(msg.structure), idOf(msg.id), Number(msg.delay) || 0);
    case "weld": return weldPiece(state, ship, idOf(msg.structure), idOf(msg.id));
    case "repair": return repairPiece(state, ship, idOf(msg.structure), idOf(msg.id));
    case "recover": return recoverWreck(state, ship, idOf(msg.id));
    case "salvage": return salvageWreck(state, ship, idOf(msg.id));
    case "abandon": return abandonShip(state, ship);
    case "disassemble": return disassemble(state, ship, idOf(msg.structure));
    case "pause": return pauseMachine(state, ship, idOf(msg.structure), idOf(msg.id), msg.on === true);
    case "recipe": return setRecipe(state, ship, idOf(msg.structure), idOf(msg.id), typeof msg.recipe === "string" ? msg.recipe : "", msg.on === true);
    case "turn": return turnPiece(state, ship, idOf(msg.structure), idOf(msg.id), Number(msg.quarters) || 1, msg.orient);
    case "recolor": return recolorPiece(state, ship, idOf(msg.structure), idOf(msg.id), String(msg.color));
    // Inventory management (plan 32): sim/inventory.ts.
    case "transfer": case "jettison": case "unloadall": case "loadfor": case "process": {
      // Taking from a base's pool is crew's (plan 23); giving to it is anyone's who may dock.
      const s = (msg.type === "loadfor" || (msg.type === "transfer" && msg.to === "ship")) ? structureById(state, idOf(msg.structure)) : undefined;
      { const why = s && takeRefusal(s, ship); if (why) return why; }
      return actInventory(state, ship, msg);
    }
    case "access": return setMember(state, ship, structureById(state, idOf(msg.structure)), idOf(msg.member), msg.role === "crew" || msg.role === "visitor" ? msg.role : null);
    case "open": return setOpen(state, ship, structureById(state, idOf(msg.structure)), msg.on === true);
    case "rename": return renameBase(state, ship, structureById(state, idOf(msg.structure)), msg.name);
    case "trade": return trade(state, ship, Math.floor(Number(msg.row)));
    case "job": return deliverJob(state, ship, idOf(msg.id), (line) => log(state, line));
    case "learn": return learnBlock(state, ship, msg.block);
    case "scan": return scanMaterial(state, ship, typeof msg.item === "string" ? msg.item : "");
    case "crewname": return renameCrew(state, ship, msg.text);
    case "drone": case "standing": return droneAct(state, ship, msg); // drones
  }
  return null;
}

// The time the autopilot's profile takes over a straight distance from a closing speed: accelerate
// at the ship's acceleration to the limit, cruise, brake at the braking rate (plan 13, proposal 6;
// plan 47). Gravity and the detour round the star are ignored, so this is a floor.
export function flightEta(dist: number, closingSpeed: number, accel = K.MAIN_ENGINE_ACCEL): number {
  if (accel <= 0) return Infinity;
  const a = accel, b = brakeOf(accel), vmax = K.CRAFT_SPEED_LIMIT;
  const v = clamp(closingSpeed, 0, vmax);
  const accelDist = (vmax * vmax - v * v) / (2 * a), brakeDist = (vmax * vmax) / (2 * b);
  if (accelDist + brakeDist >= dist) {
    const peak = Math.sqrt((2 * a * b * dist + b * v * v) / (a + b));
    return Math.max(0, (peak - v) / a) + peak / b;
  }
  return (vmax - v) / a + (dist - accelDist - brakeDist) / vmax + vmax / b;
}

// Where an Extractor's chunks stop drifting (issue 205): the hold ring (HOLD_RADII planet radii), where a ship
// holding over the base's planet sweeps them with Scoop, or where they are born on a body too small for that ring.
export function oreRestRadius(p: Planet, r0: number): number { return Math.max(r0, p.radius * K.HOLD_RADII); }
// A chunk's distance from its body's centre at t: drifting out at ORE_DRIFT, an Extractor's held at its rest radius.
export function oreRadius(p: Planet, ore: Ore, t: number): number {
  const r = ore.r0 + K.ORE_DRIFT * (t - ore.born);
  return ore.jettisoned ? r : Math.min(r, oreRestRadius(p, ore.r0));
}
export function orePos(state: WorldState, ore: Ore, t = state.t): { pos: Vec; vel: Vec; r: number } | null {
  const p = planetById(state, ore.planet);
  if (!p) return null;
  const { pos, vel } = planetAt(p, t);
  const r = oreRadius(p, ore, t);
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
  tickEconomy(state, dt);
  tickHazards(state, dt);
  // The goals track is checked once a second of sim time (plan 52).
  if (Math.floor(t) !== Math.floor(t + dt)) { tickResearch(state); for (const line of tickGoals(state, (sh, s) => nearStructure(state, sh, s))) log(state, line); }
  // The home depot's job board is filled once a second too (plan 34, jobs.ts).
  if (Math.floor(t) !== Math.floor(t + dt)) for (const line of tickJobs(state)) log(state, line);
  state.t = t + dt;
  // Research (plan 72, Decision 1): a block is known when the clock reaches its t1.
  for (const line of finishResearch(state)) log(state, line);
  runDrones(state, state.t); // drones
}

// One ship's control and motion over one step, the part of step() a client runs to predict its
// own ship between server states (docs/netcode.md). Run it on a scratch copy of the world: the
// controls can log, launch, hold and mine as the server's step does.
// ---- the client's pose (docs/netcode.md) ----

// Your ship's position is your client's while you fly it by hand: the client steps it with the
// sim's own step and sends where it is, and the server takes that in place of its own step's. The
// server still steps the ship between poses (the other clients see it move), and keeps everything
// that is not a free flight: docking, holding, lanes, landing, orders and the face a ship is on are
// its events. A pose is refused when the ship is not under free flight, the frame (sector, surface,
// face) is not the ship's or a face across one of its edges, the numbers are not finite, it lies
// off the surface or in a cell the ship cannot enter, it is further from the server's position
// than POSE_SLACK_S of the ship's top speed, or further from the last pose taken than the top speed
// covers in the sim time since (plus POSE_LEEWAY_S), so a run of poses cannot outpace the ship. The client takes the server's position back whenever
// they differ by more than that (predict.js), so a refused pose ends in one correction.
export type Pose = { x: number; y: number; vx: number; vy: number; heading: number; sector: number; surface: string | null; face?: number | null; brad?: number; speed?: number; turnTicks?: number };
export const POSE_SLACK_S = 1.5, POSE_LEEWAY_S = 0.5;
export function poseOwned(ship: Ship): boolean { return !ship.warp && !ship.holding && !ship.pad && !ship.landed && !ship.order; }
const topSpeed = (ship: Ship): number => (ship.surface ? (K.CAP_FLIGHT * K.FAST_CAP) / K.SURFACE_TICK : K.CRAFT_SPEED_LIMIT);
export function poseSlack(ship: Ship): number { return POSE_SLACK_S * topSpeed(ship); }
// Further from the last pose taken (in the same frame) than the ship could have gone since.
function outpaces(state: WorldState, ship: Ship, pose: Pose, face: number | null): boolean {
  const last = ship.posed;
  if (!last || last.sector !== ship.sectorIndex || last.surface !== (ship.surface ?? null) || last.face !== face) return false;
  return Math.hypot(pose.x - last.x, pose.y - last.y) > topSpeed(ship) * (Math.max(0, state.t - last.t) + POSE_LEEWAY_S);
}
const notePose = (state: WorldState, ship: Ship): void => { ship.posed = { x: ship.x, y: ship.y, t: state.t, sector: ship.sectorIndex, surface: ship.surface ?? null, face: ship.surface ? ship.face ?? null : null }; };
export function acceptPose(state: WorldState, ship: Ship, pose: Pose): string | null {
  if (!poseOwned(ship)) return "NOT UNDER YOUR HAND";
  const nums = [pose.x, pose.y, pose.vx, pose.vy, pose.heading];
  if (nums.some((v) => typeof v !== "number" || !Number.isFinite(v))) return "BAD POSE";
  if (pose.sector !== ship.sectorIndex || (pose.surface ?? null) !== (ship.surface ?? null)) return "ANOTHER FRAME";
  if (!ship.surface) {
    if (Math.hypot(pose.x - ship.x, pose.y - ship.y) > poseSlack(ship) || outpaces(state, ship, pose, null)) return "TOO FAR";
    const v = Math.hypot(pose.vx, pose.vy), k = v > K.CRAFT_SPEED_LIMIT ? K.CRAFT_SPEED_LIMIT / v : 1;
    ship.x = pose.x; ship.y = pose.y; ship.vx = pose.vx * k; ship.vy = pose.vy * k; ship.heading = norm(pose.heading);
    notePose(state, ship);
    return null;
  }
  const p = planetById(state, ship.surface);
  if (!p) return "ANOTHER FRAME";
  const from = faceOf(ship, p), face = typeof pose.face === "number" ? pose.face : from;
  // Another face only across an edge, by a ship that may cross (plan 55).
  if (face !== from && (!facesOf(p.shape)[from]?.across.includes(face) || ship.mode !== "fly" || shipReach(state, ship) < REACH.flight)) return "ANOTHER FRAME";
  const layout = layoutOf(state, p, face), span = surfaceSpan(layout), cell = (v: number) => Math.floor(v / K.CELL_UNITS);
  if (pose.x < 0 || pose.y < 0 || pose.x >= span || pose.y >= span) return "OFF THE SURFACE";
  if (face === from && (Math.hypot(pose.x - ship.x, pose.y - ship.y) > poseSlack(ship) || outpaces(state, ship, pose, face))) return "TOO FAR";
  if (shipBlockedAt(state, ship, p, face)(cell(pose.x), cell(pose.y))) return "BLOCKED";
  const brad = typeof pose.brad === "number" && Number.isFinite(pose.brad) ? ((Math.round(pose.brad) % K.BRADS) + K.BRADS) % K.BRADS : bradOf(pose.heading);
  const cap = K.CAP_FLIGHT * K.FAST_CAP, speed = typeof pose.speed === "number" && Number.isFinite(pose.speed) ? clamp(pose.speed, 0, cap) : Math.min(cap, Math.hypot(pose.vx, pose.vy) * K.SURFACE_TICK);
  if (face !== from) { ship.face = face; ship.crossed = true; surfaceStateOf(state, p, face); revealAround(state, ship, surfaceKey(p.id, face), layout.side); }
  ship.x = Math.round(pose.x); ship.y = Math.round(pose.y); ship.brad = brad; ship.heading = headingOf(brad); ship.speed = speed;
  if (typeof pose.turnTicks === "number" && Number.isFinite(pose.turnTicks)) ship.turnTicks = Math.max(0, Math.floor(pose.turnTicks));
  const perSecond = speed / K.SURFACE_TICK;
  ship.vx = Math.cos(ship.heading) * perSecond; ship.vy = Math.sin(ship.heading) * perSecond;
  notePose(state, ship);
  return null;
}
// The pose of a ship as its client sends it.
export function poseOf(ship: Ship): Pose {
  return { x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy, heading: ship.heading, sector: ship.sectorIndex, surface: ship.surface, face: ship.face ?? null, brad: ship.brad, speed: ship.speed, turnTicks: ship.turnTicks };
}

export function stepShip(state: WorldState, ship: Ship, dt: number): void {
  controlShip(state, ship, dt);
  moveShip(state, ship, dt);
  state.t += dt;
}

// ---- machines and Power (plans 46, 48) ----

// Light at a point of a sector: (rim distance / distance)², clamped; the star is at the origin.
export function lightAt(state: WorldState, sectorIndex: number, at: Vec): number {
  const sector = state.sectors[sectorIndex] ?? homeSector(state), rim = Math.hypot(sector.rim.x, sector.rim.y), d = Math.max(1, Math.hypot(at.x, at.y));
  return clamp((rim / d) ** 2, LIGHT_MIN, LIGHT_MAX);
}
// A base uses its planet's distance; a ship its position, its planet's on a surface, none in a lane.
export function structureLight(state: WorldState, s: Structure): number {
  const p = planetById(state, s.planet);
  return lightAt(state, sectorIndexOfStructure(state, s), p ? planetAt(p, state.t).pos : homeSector(state).rim);
}
export function shipLight(state: WorldState, ship: Ship): number {
  if (ship.warp) return 0;
  const p = planetById(state, ship.surface);
  return lightAt(state, ship.sectorIndex, p ? planetAt(p, state.t).pos : ship);
}
// The grids (plan 48): every base with the ships docked at it, and every ship on its own.
function shipMember(state: WorldState, ship: Ship, s: Structure | null): GridMember {
  const cargo = { items: ship.items, cap: shipCap(ship) };
  const thrusting = ship.thrust > 0 && !ship.surface && !ship.landed && !ship.holding && !ship.warp;
  return { pieces: ship.pieces, reach: reachOf(ship, s), outs: s ? [cargo, { items: s.items, cap: structureCapacity(s) }] : [cargo], mining: !!ship.drilling, name: ship.name, thrusting, wants: () => kitWants(state, ship), allow: allowOf(ship, s) };
}
// What a ship's Crucible may refine (plan 72, Decision 2a): only what something waits on, as how many
// more of each item are wanted than are held. Three things wait: a frame in reach (unwelded, on the
// ship's own grid or a base it is at) short of its cost, and what a composite in that cost is made
// from; the guide's next step (its block's cost, its items, and the thing its act says to refine; and
// the Smelt at the Crucible step while it is undone, whatever the order the ship takes the ladder in);
// and plan 46's emergency fuel, which planBatch reads from the ship itself. Held is the cargo and
// the pools of the bases the ship is at; the guide counts the crew's bases too.
export function kitWants(state: WorldState, ship: Ship): Items {
  const wants: Items = {}, docked = dockedStructure(state, ship);
  const bases = state.structures.filter((s) => !isNpcBase(s) && (s === docked || nearStructure(state, ship, s)));
  const held = (k: string) => (ship.items[k] || 0) + bases.reduce((a, s) => a + (s.items[k] || 0), 0);
  const want = (k: string, n: number) => { if (n > 0) wants[k] = Math.max(wants[k] || 0, n); };
  const cost: Items = {};
  for (const pieces of [ship.pieces, ...bases.map((s) => s.pieces)]) for (const q of pieces) if (!q.welded) for (const [k, n] of Object.entries(blockOf(q.block).cost)) cost[k] = (cost[k] || 0) + n;
  for (const [k, n] of Object.entries(cost)) {
    const short = n - held(k);
    want(k, short);
    const made = short > 0 ? RECIPES.find((c) => c.name === k) : undefined;
    if (made) for (const i of made.inputs) want(i, short - held(i));
  }
  // Smelt at the Crucible is the step that asks the Crucible itself: until the ship's track has it, one of anything the Crucible makes is waited on.
  if (state.goals?.tracks[ship.id]?.smelt === undefined) for (const raw of machineOf("cockpit")?.takes ?? []) { const mat = itemOf(raw)?.refinesTo; if (mat) want(mat, 1 - (ship.items[mat] || 0)); }
  const g = guideFor(state, ship, (sh, s) => nearStructure(state, sh, s));
  if (g) {
    for (const n of g.needs) want(n.item, n.want - n.have);
    if (g.act.kind === "refine" && g.act.item) want(g.act.item, (g.act.want ?? 1) - (g.act.have ?? 0));
  }
  return wants;
}
export function gridsOf(state: WorldState): { grid: Grid; structure: Structure | null; ships: Ship[] }[] {
  const docked = new Map<string, Ship[]>(), out: { grid: Grid; structure: Structure | null; ships: Ship[] }[] = [];
  for (const ship of state.ships) {
    const s = dockedStructure(state, ship);
    // A ship docked at an NPC base is its own grid; the base runs nothing (plan 49).
    if (s && !isNpcBase(s)) docked.set(s.id, [...(docked.get(s.id) ?? []), ship]);
    else out.push({ grid: { light: shipLight(state, ship), members: [shipMember(state, ship, null)], fuel: [ship.items] }, structure: null, ships: [ship] });
  }
  for (const s of state.structures) {
    if (isNpcBase(s)) continue;
    const ships = docked.get(s.id) ?? [];
    const members = [{ pieces: s.pieces, reach: [s.items], allow: [s.process ?? []], outs: [{ items: s.items, cap: structureCapacity(s) }], mining: false, name: s.name, halted: !hasComputer(s), gas: gasAt(state, s), away: !attended(state, s, ships) }, ...ships.map((sh) => shipMember(state, sh, s))];
    // The burners take the pool, then a docked ship's cargo over the reserve of each fuel it burns (plan 64).
    out.push({ grid: { light: structureLight(state, s), members, fuel: [s.items, ...ships.map((sh) => sh.items)], keep: [{}, ...ships.map(reservesOf)] }, structure: s, ships });
  }
  return out;
}
// What a ship keeps of each fuel its pieces burn (reserveOf), by item.
function reservesOf(ship: Ship): Items {
  const keep: Items = {};
  for (const f of fuelsOf(ship.pieces)) keep[f] = reserveOf(ship.pieces, f);
  return keep;
}
// The ships a base's Core answers to: the ones docked at it and its crew's, wherever they are.
function shipsOf(state: WorldState, s: Structure, docked: Ship[]): Ship[] {
  const crew = s.access?.crew;
  return crew ? state.ships.filter((sh) => docked.includes(sh) || sh.crew?.crewId === crew) : docked;
}
// Whether anyone is there to run a base for (plan 64): one of its ships is online. A base with no
// crew on record (stored before plan 57) counts every ship in the world.
function attended(state: WorldState, s: Structure, docked: Ship[]): boolean {
  return (s.access?.crew ? shipsOf(state, s, docked) : state.ships).some((sh) => sh.online);
}
// The gas a Condenser on a base draws (plan 46, Gases): its planet's atmosphere by kind; a moon, or a
// base at no planet, has none.
// A gas not in the game yet (plan 64: Methane, on arid worlds) is not drawn: gasHere names it, gasAt gives none.
export function gasHere(state: WorldState, s: Structure): string | null {
  const p = planetById(state, s.planet);
  return !p || p.parent ? null : GAS_OF_KIND[surfaceType(p)] ?? null;
}
export function gasAt(state: WorldState, s: Structure): string | null {
  const gas = gasHere(state, s);
  return gas && !itemOf(gas)?.notYet ? gas : null;
}
// While fastForward runs, the first time each machine goes dark, with the sim time.
let darkWatch: Map<string, { line: string; at: number }> | null = null;
// While the closed-form fastForward runs, the lines of the machines that stopped for room.
let fullWatch: string[] | null = null;
const FUNCTIONAL = new Set<string>(BLOCKS.filter((b) => b.draws || b.makes || b.store || machineOf(b.id)).map((b) => b.id));
function tickEconomy(state: WorldState, dt: number): void {
  for (const { grid, structure, ships } of gridsOf(state)) {
    if (!grid.members.some((m) => m.pieces.some((q) => q.welded && FUNCTIONAL.has(q.block)))) { if (structure) delete structure.power; for (const sh of ships) delete sh.power; continue; }
    const report = tickGrid(grid, dt, darkWatch ? (q, mem) => { if (!darkWatch!.has(q.id)) darkWatch!.set(q.id, { line: `${blockOf(q.block).name} on ${mem.name} went dark`, at: state.t }); } : undefined,
      // A machine that stops for room says so once (plan 72, bug 9): ALPHA: CRUCIBLE OUTPUT FULL, 1 GLASS WAITS.
      (q, mem, item, n) => { const line = `${mem.name}: ${machineOf(q.block)?.name ?? blockOf(q.block).name} output full, ${n} ${item} waits`; if (fullWatch) fullWatch.push(line); else log(state, line); });
    if (structure) structure.power = report;
    for (const sh of ships) sh.power = report;
  }
  for (const ship of state.ships) ship.drilling = false;
}

function controlShip(state: WorldState, ship: Ship, dt: number): void {
  // In the lane nothing steers; the ship arrives when the warp's time is up.
  if (ship.warp) { if (state.t >= ship.warp.t1) arriveWarp(state, ship); return; }
  if (ship.pilot) {
    if (state.t - ship.pilot.at > K.PILOT_DEADMAN) { ship.pilot.thrust = 0; ship.pilot.scoop = false; }
    if (ship.surface) {
      if (ship.pilot.aim !== null) ship.brad = bradOf(ship.pilot.aim);
      ship.drive = { turn: ship.pilot.turn, accel: Math.sign(ship.pilot.thrust), fast: !!ship.pilot.fast };
      // Driving off a surface pad leaves it.
      if (ship.pad && ship.drive.accel !== 0) { const s = structureById(state, ship.pad.structure); leavePad(ship); log(state, `${ship.name} drove off a pad at ${s ? s.name : "a base"}`); }
      ship.thrust = Math.max(0, ship.pilot.thrust);
      return;
    }
    ship.heading = ship.pilot.aim !== null ? ship.pilot.aim : norm(ship.heading + ship.pilot.turn * K.TURN_RATE * dt);
    ship.thrust = Math.max(0, ship.pilot.thrust);
    if (ship.thrust > 0 && thrustOf(state, ship).thrust <= 0) ship.thrust = 0;
    if ((ship.landed || ship.holding) && ship.thrust > 0) launch(state, ship);
    return;
  }
  if (!ship.order) startQueued(state, ship);
  if (!ship.order) { ship.thrust = 0; ship.drive = { turn: 0, accel: 0 }; return; }
  // An order that drives a parked vehicle off its pad's cell leaves the pad (plan 60: parked is on it).
  if (ship.surface && ship.pad) { const s = structureById(state, ship.pad.structure); if (!s || !onPadOf(ship, s)) leavePad(ship); }
  autopilot(state, ship, ship.order, dt);
  // Shift under the autopilot (issue 192): the same raised cap the stick's fast gives, while the client holds it.
  if (ship.surface && ship.order && boosting(state, ship)) ship.drive.fast = true;
}
export function boosting(state: WorldState, ship: Ship): boolean { return typeof ship.boostAt === "number" && state.t - ship.boostAt <= K.PILOT_DEADMAN; }
// Shift held or let go while the autopilot drives (issue 192); the client repeats it while held.
export function setBoost(state: WorldState, ship: Ship, on: boolean): string | null { if (on) ship.boostAt = state.t; else delete ship.boostAt; return null; }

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

// Hand mining (plan 16): a ship over a field takes one ore per HAND_SCOOP_PERIOD while scooping,
// half again as fast per lit Drill, two at most (plan 47).
export function drillBonus(ship: Ship): number { return 1 + DRILL_BONUS * Math.min(DRILLS_MAX, ship.pieces.filter((q) => q.block === "drill" && q.welded && !q.dark).length); }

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
  const face = faceOf(ship, p), layout = layoutOf(state, p, face), left = fieldsLeft(state, p, face);
  if (order.field !== null && layout.fields[order.field] && left[order.field] > 0) return order.field;
  let best = -1, bestD = Infinity;
  layout.fields.forEach((f, i) => { if (left[i] <= 0) return; const d = Math.hypot((f.x + 0.5) * K.CELL_UNITS - ship.x, (f.y + 0.5) * K.CELL_UNITS - ship.y); if (d < bestD) { bestD = d; best = i; } });
  order.field = best >= 0 ? best : null;
  return best;
}

function autopilot(state: WorldState, ship: Ship, order: Order, dt: number): void {
  const finish = (line?: string) => { ship.order = null; ship.thrust = 0; if (line) log(state, line); };
  if (order.kind === "move") { driveToCell(state, ship, order, finish); return; }
  if (order.kind === "follow") { follow(state, ship, order, dt, finish); return; }
  if (order.kind === "clear") { harvestRock(state, ship, order, finish); return; }
  if (order.kind === "warp") {
    // To the sector's edge nearest the lane as an ordinary move, then the lane (plan 41).
    const to = Number(order.target), g = galaxy(state), lane = laneBetween(g, ship.sectorIndex, to);
    if (!lane) return finish();
    const edge = laneEdgePoint(g, sectorOf(state, ship), ship.sectorIndex, to);
    if (!ship.surface && Math.hypot(ship.x - edge.x, ship.y - edge.y) <= K.WARP_EDGE_RADIUS) { const dry = jumpShort(ship); if (dry) return finish(`${ship.name}: ${dry}`); beginWarp(state, ship, lane, to); return; }
    steer(state, ship, order, edge, { x: 0, y: 0 }, K.DOCK_RADIUS, dt);
    return;
  }
  if (order.kind === "haul" || order.kind === "return") { homeward(state, ship, order, dt, finish); return; }
  const planet = planetById(state, order.target);
  if (order.kind === "go" && !planet && structureById(state, order.target)) { goToBase(state, ship, order, structureById(state, order.target)!, dt, finish); return; }
  if (order.kind === "go") {
    if (!planet) return finish();
    const { pos, vel } = planetAt(planet, state.t);
    const there = ship.holding === planet.id || ship.surface === planet.id;
    const inSpace = !ship.surface && Math.hypot(ship.x - pos.x, ship.y - pos.y) <= spaceRadius(planet) && Math.hypot(ship.vx - vel.x, ship.vy - vel.y) <= K.ARRIVE_SPEED;
    if (there || inSpace) {
      if (!there) hold(state, ship, planet);
      const body = order.land ? planetById(state, order.land) : undefined;
      if (body && ship.surface !== body.id) { finish(); const why = land(state, ship, body.id); log(state, why ? `${ship.name} arrived at ${planet.name} and could not land on ${body.name}: ${why.toLowerCase()}` : `${ship.name} landed on ${body.name}`); return; }
      return finish(`${ship.name} arrived at ${planet.name}`);
    }
    steer(state, ship, order, pos, vel, planet.radius * K.HOLD_RADII, dt);
    return;
  }
  if (order.kind === "scoop") {
    if (!planet) return finish();
    if (cargoRoom(ship) <= 0) return finish(`${ship.name} cargo full at ${planet.name}`);
    if (ship.surface === planet.id && order.face != null && order.face !== faceOf(ship, planet)) return crossToward(state, ship, order, planet, order.face, finish);
    if (ship.surface === planet.id) {
      if (order.face != null) order.face = null;
      const i = targetField(state, ship, planet, order);
      if (i < 0) return finish(`${ship.name} found no ore left on ${planet.name}`);
      const face = faceOf(ship, planet), layout = layoutOf(state, planet, face), f = layout.fields[i];
      const cell = (v: number) => Math.floor(v / K.CELL_UNITS);
      // Collect: park within COLLECT_CELLS of the field and send the figure back and forth, a unit a
      // trip, until the cargo is full or the field is spent. A walk the figure cannot make drives closer.
      if (fieldAt(layout, ship.x, ship.y) === i || Math.hypot(f.x - cell(ship.x), f.y - cell(ship.y)) <= K.COLLECT_CELLS) {
        ship.drive = { turn: 0, accel: ship.speed > 0 ? -1 : 0 }; ship.thrust = 0; order.exe = "COLLECTING";
        // A trip at most every HAND_SCOOP_PERIOD over the Drills, the rate a ship scooping its field had.
        if (ship.figure || ship.speed > 0 || state.t < (order.next ?? 0)) return;
        const why = sendFigure(state, ship, i);
        if (!why) { ship.figure!.collect = true; order.next = state.t + K.HAND_SCOOP_PERIOD / drillBonus(ship); return; }
        if (fieldAt(layout, ship.x, ship.y) === i) return finish(`${ship.name} can't collect on ${planet.name}: ${why}`);
      }
      const way = surfaceWaypoint(layout.side, shipBlockedAt(state, ship, planet, face), [cell(ship.x), cell(ship.y)], [f.x, f.y]);
      if (!way) return finish(`${ship.name} found no way to the field on ${planet.name}`);
      // The order ends at the first cell inside COLLECT_CELLS (or the field's own ring, when that is wider): brake for it.
      drive(ship, order, { x: (way[0] + 0.5) * K.CELL_UNITS, y: (way[1] + 0.5) * K.CELL_UNITS }, { x: (f.x + 0.5) * K.CELL_UNITS, y: (f.y + 0.5) * K.CELL_UNITS }, Math.max(K.COLLECT_CELLS, f.r) * K.CELL_UNITS);
      return;
    }
    const chunk = nearestOre(state, ship, planet.id);
    if (!chunk) return finish(`${ship.name} found no ore at ${planet.name}`);
    const at = orePos(state, chunk)!;
    steer(state, ship, order, at.pos, at.vel, K.SCOOP_RADIUS * 0.5, dt, true);
  }
}

// On another face of the body the ship is on (plan 55): fly to the edge toward `face` and cross it,
// one face at a time. Scoop and Haul call this each tick until the ship is on that face.
function crossToward(state: WorldState, ship: Ship, order: Order, planet: Planet, face: number, finish: (line?: string) => void): void {
  if (ship.mode !== "fly" && setMode(ship, "fly", state)) return finish(`${ship.name} cannot fly to another face`);
  const from = faceOf(ship, planet), layout = layoutOf(state, planet, from), k = nextFaceEdge(planet, from, face);
  const cell = (v: number) => v / K.CELL_UNITS, here = edgeNear(layout, cell(ship.x), cell(ship.y));
  const a = layout.polygon[k], b = layout.polygon[(k + 1) % layout.polygon.length];
  const tx = cell(ship.x), ty = cell(ship.y), ex = b[0] - a[0], ey = b[1] - a[1];
  const t = Math.max(0.1, Math.min(0.9, ((tx - a[0]) * ex + (ty - a[1]) * ey) / (ex * ex + ey * ey || 1)));
  if (here.k === k && here.d <= 2) { const why = crossEdge(state, ship, k); if (why) finish(`${ship.name} could not cross: ${why}`); return; }
  const [px, py] = edgePoint(layout, k, t, 1);
  const way = surfaceWaypoint(layout.side, shipBlockedAt(state, ship, planet, from), [Math.floor(tx), Math.floor(ty)], [Math.floor(px), Math.floor(py)]);
  if (!way) return finish(`${ship.name} found no way to the edge of the face`);
  drive(ship, order, { x: (way[0] + 0.5) * K.CELL_UNITS, y: (way[1] + 0.5) * K.CELL_UNITS });
  order.exe = "CROSSING";
}
// Haul and Return (plan 22, The ground start): fly to the space of the base's body (Haul) or of the
// home planet (Return), then set down: on a free pad of an orbit base, beside a surface base, or at
// the home landing site. A surface base on the surface the ship is on is driven to.
function haulEnd(state: WorldState, order: Order): { base: Structure | null; body: Planet | null } {
  if (order.kind === "return") return { base: null, body: homePlanet(state) };
  const base = structureById(state, order.target) ?? null;
  return { base, body: base ? planetById(state, base.planet) ?? null : null };
}
function homeward(state: WorldState, ship: Ship, order: Order, dt: number, finish: (line?: string) => void): void {
  const { base, body } = haulEnd(state, order);
  if (!body || (order.kind === "return" && ship.sectorIndex !== state.galaxy.home)) return finish();
  // On the home planet away from the site (issue 192): lift off as Launch does, and fly back in below.
  if (!base && ship.surface === body.id) {
    if (atHomeSite(state, ship)) return finish(`${ship.name} is home on ${body.name}`);
    const why = liftOff(state, ship);
    if (why) return finish(`${ship.name} could not launch: ${why.toLowerCase()}`);
    order.lift = true; order.exe = "LAUNCHING";
    return;
  }
  // A surface base on another face of the body the ship is on: cross to it in flight (plan 55).
  if (base && base.plane === "surface" && ship.surface === body.id && faceOf(ship, body) !== faceOf(base, body)) return crossToward(state, ship, order, body, faceOf(base, body), finish);
  if (base && base.plane === "surface" && ship.surface === body.id && faceOf(ship, body) === faceOf(base, body)) {
    // The haul ends at rest: at the base's door, or wherever in its area the ship has stopped.
    const near = nearStructure(state, ship, base);
    if (near && ship.speed <= 0) { padOnSurface(state, ship, base); return finish(unloadAtBase(state, ship, base)); }
    if (driveToDoor(state, ship, order, body, base, near)) return;
    return finish(`${ship.name} found no way to ${base.name}`);
  }
  const space = spaceOf(state, body);
  const { pos, vel } = planetAt(space, state.t);
  if (order.lift) {
    // The launch burn out of the hold, away from the planet, then the flight back into its space;
    // the landing follows as for any Return.
    if (ship.holding === space.id && !ship.surface) { launch(state, ship, { x: 2 * ship.x - pos.x, y: 2 * ship.y - pos.y }); ship.thrust = 1; order.exe = "LAUNCHING"; return; }
    if (state.t < ship.launchedAt + MECO + LAUNCH_THRUST_TIME) { steer(state, ship, order, pos, vel, space.radius * K.HOLD_RADII, dt); return; }
    order.lift = false;
  }
  if (ship.holding === space.id && !ship.surface) return finish(arriveHome(state, ship, base, body));
  if (!ship.surface && Math.hypot(ship.x - pos.x, ship.y - pos.y) <= spaceRadius(space) && Math.hypot(ship.vx - vel.x, ship.vy - vel.y) <= K.ARRIVE_SPEED) { hold(state, ship, space); return; }
  steer(state, ship, order, pos, vel, space.radius * K.HOLD_RADII, dt);
}
// Go to a base: on its face, drive to its door and stop at the perimeter; from another face, cross in
// flight (plan 55); from elsewhere, fly to its body's space and descend beside it (an orbital base:
// hold in its space). There, set down on a free pad the ship may take; else stop at the perimeter.
function goToBase(state: WorldState, ship: Ship, order: Order, base: Structure, dt: number, finish: (line?: string) => void): void {
  const body = planetById(state, base.planet);
  if (!body) return finish();
  if (ship.pad) { if (ship.pad.structure === base.id) return finish(); undock(state, ship); }
  if (base.plane === "surface" && ship.surface === body.id) {
    if (!sameFaceAs(state, ship, base)) return crossToward(state, ship, order, body, faceOf(base, body), finish);
    // The order ends at rest (plan 72): at the door, or wherever in the base's area the ship has stopped.
    const near = atPerimeter(state, ship, base);
    if (near && ship.speed <= 0) return finish(padOnSurface(state, ship, base) ? `${ship.name} parked at ${base.name}` : `${ship.name} reached ${base.name}`);
    if (driveToDoor(state, ship, order, body, base, near)) return;
    return finish(`${ship.name} found no way to ${base.name}`);
  }
  if (ship.surface && ship.surface !== body.id) { liftOff(state, ship); return; }
  const space = base.plane === "space" ? body : spaceOf(state, body);
  if (!ship.surface && ship.holding === space.id) {
    if (base.plane === "space") {
      const pad = choosePadFor(state, ship, base);
      if (!pad) return finish(`${ship.name} found no free pad at ${base.name}`);
      ship.thrust = 0; setDown(state, ship, base, pad);
      return finish(`${ship.name} docked at ${base.name}`);
    }
    if (canLand(state, ship, body.id)) return finish(`${ship.name} cannot land on ${body.name}`);
    descend(state, ship, body.id);
    const face = faceOf(base, body), [cx, cy] = baseDoor(state, body, base);
    ship.x = (cx + 0.5) * K.CELL_UNITS; ship.y = (cy + 0.5) * K.CELL_UNITS; ship.face = face;
    return finish(padOnSurface(state, ship, base) ? `${ship.name} parked at ${base.name}` : `${ship.name} reached ${base.name}`);
  }
  const { pos, vel } = planetAt(space, state.t);
  if (!ship.surface && Math.hypot(ship.x - pos.x, ship.y - pos.y) <= spaceRadius(space) && Math.hypot(ship.vx - vel.x, ship.vy - vel.y) <= K.ARRIVE_SPEED) { hold(state, ship, space); return; }
  steer(state, ship, order, pos, vel, space.radius * K.HOLD_RADII, dt);
}
// The drive to a surface base's door on the ship's face, braking to stop in the door's cell (plan 72,
// bug 5). False when there is no way and the ship is outside the base's area; inside it, the ship
// brakes where it is, and the order ends there.
function driveToDoor(state: WorldState, ship: Ship, order: Order, body: Planet, base: Structure, inArea: boolean): boolean {
  const cell = (v: number) => Math.floor(v / K.CELL_UNITS), face = faceOf(base, body), layout = layoutOf(state, body, face), door = baseDoor(state, body, base);
  const stop = () => { ship.drive = { turn: 0, accel: ship.speed > 0 ? -1 : 0 }; ship.thrust = 0; order.exe = "STOPPING"; return true; };
  if (cell(ship.x) === door[0] && cell(ship.y) === door[1]) return stop();
  const way = surfaceWaypoint(layout.side, shipBlockedAt(state, ship, body, face), [cell(ship.x), cell(ship.y)], door);
  if (!way) return inArea ? stop() : false;
  drive(ship, order, { x: (way[0] + 0.5) * K.CELL_UNITS, y: (way[1] + 0.5) * K.CELL_UNITS }, { x: (door[0] + 0.5) * K.CELL_UNITS, y: (door[1] + 0.5) * K.CELL_UNITS });
  return true;
}
// Move (a double-click on the ground): drive to a cell of the face the ship is on, round what blocks it.
// Refused off a surface, without Wheels or a thruster, off the face's grid, on a cell the ship cannot
// enter, or with no way there; the order ends when the ship is in the cell, or leaves the face.
export function canMove(state: WorldState, ship: Ship, x: unknown, y: unknown, toFace: number | null = null): string | null {
  if (ship.warp) return "IN THE LANE";
  if (!ship.surface) return "ONLY ON A SURFACE";
  { const why = driveReason(ship); if (why) return why; }
  const body = planetById(state, ship.surface)!, here = faceOf(ship, body);
  // Another face (issue 192): flown to across the edges, so it takes a crossing ship (plan 55).
  if (toFace !== null && toFace !== here) {
    if (!Number.isInteger(toFace) || toFace < 0 || toFace >= facesOf(body.shape).length) return "NO SUCH FACE";
    { const why = thrustReason(state, ship) ?? reachWhy(state, ship, REACH.flight); if (why) return why; }
    const L = layoutOf(state, body, toFace);
    if (!Number.isInteger(x) || !Number.isInteger(y) || (x as number) < 0 || (y as number) < 0 || (x as number) >= L.side || (y as number) >= L.side) return "OFF THE SURFACE";
    return blockedAt(state, body, "fly", toFace, shipReach(state, ship))(x as number, y as number) ? "CANNOT FLY THERE" : null;
  }
  const face = here, layout = layoutOf(state, body, face);
  if (!Number.isInteger(x) || !Number.isInteger(y) || (x as number) < 0 || (y as number) < 0 || (x as number) >= layout.side || (y as number) >= layout.side) return "OFF THE SURFACE";
  const blocked = shipBlockedAt(state, ship, body, face), to: [number, number] = [x as number, y as number];
  if (blocked(to[0], to[1])) return "CANNOT DRIVE THERE";
  const cell = (v: number) => Math.floor(v / K.CELL_UNITS), from: [number, number] = [cell(ship.x), cell(ship.y)];
  if (from[0] === to[0] && from[1] === to[1]) return "ALREADY THERE";
  return surfaceWaypoint(layout.side, blocked, from, to) ? null : "NO WAY THERE";
}
// A drive on the ship's face to a cell (the MCP goto tool, plan 53): the path round what blocks it, or
// the refusal naming what cuts the cell off. The goal may be a cell the ship cannot stand on when
// `enter` (a base's door, a wreck); the path then ends beside it.
export type DrivePlan = { path: [number, number][]; cells: number; seconds: number };
export function drivePlan(state: WorldState, ship: Ship, to: [number, number]): DrivePlan | string {
  if (ship.warp) return "IN THE LANE";
  if (!ship.surface) return "ONLY ON A SURFACE";
  { const why = driveReason(ship); if (why) return why; }
  const body = planetById(state, ship.surface)!, face = faceOf(ship, body), layout = layoutOf(state, body, face), side = layout.side;
  const [x, y] = to;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= side || y >= side) return "OFF THE SURFACE";
  const ground = groundAt(state, body, face), blocked = shipBlockedAt(state, ship, body, face);
  const cell = (v: number) => Math.floor(v / K.CELL_UNITS), from: [number, number] = [cell(ship.x), cell(ship.y)];
  if (from[0] === x && from[1] === y) return "ALREADY THERE";
  const g = ground(x, y);
  if (g === OFF) return "OFF THE SURFACE";
  const flying = ship.mode === "fly";
  if (blocked(x, y)) return g === RANGE ? "CANNOT DRIVE THERE: THE RANGE" : g !== CLEAR && !flying ? "CANNOT DRIVE THERE: ROCK (CLEAR IT OR FLY OVER)" : "CANNOT DRIVE THERE: A STRUCTURE STANDS THERE";
  const path = findPath(side, blocked, from, [x, y], Infinity, false);
  if (path) { const cells = pathLength(path); return { path, cells, seconds: driveSeconds(ship, cells) }; }
  // No way: name what cuts it off, by finding the path again with each blocker lifted in turn.
  const cellsOf = new Set<number>();
  for (const s of state.structures) if (s.plane === "surface" && s.planet === body.id && faceOf(s, body) === face) for (const q of s.pieces) if (q.block !== "pad") cellsOf.add((s.y + q.y) * side + s.x + q.x);
  const without = (keep: (gx: number, gy: number) => boolean) => findPath(side, (gx, gy) => (cellsOf.has(gy * side + gx) || blocked(gx, gy)) && keep(gx, gy), from, [x, y], Infinity, false);
  if (without((gx, gy) => !cellsOf.has(gy * side + gx))) {
    const names = state.structures.filter((s) => s.plane === "surface" && s.planet === body.id && faceOf(s, body) === face).map((s) => s.name.toUpperCase());
    return `NO PATH: STRUCTURES CUT IT OFF${names.length ? ` (${names.slice(0, 3).join(", ")})` : ""}`;
  }
  if (!flying && without((gx, gy) => { const gg = ground(gx, gy); return gg === OFF || gg === RANGE || cellsOf.has(gy * side + gx); })) return "NO PATH: ROCK CUTS IT OFF (CLEAR A WAY OR FLY)";
  return "NO PATH: THE RANGE CUTS IT OFF";
}
// Seconds to drive `cells` on the flats at the ship's top speed, turns and the start left out.
export function driveSeconds(ship: Ship, cells: number): number {
  const perTick = (ship.mode === "fly" ? K.CAP_FLIGHT : K.CAP_FLATS) * Math.max(0.05, surfaceMotion(ship).speed);
  return Math.ceil((cells * K.CELL_UNITS) / perTick * K.SURFACE_TICK);
}
// Seconds of a flight to a point in the sector, as the fast-forward counts it; null when the ship cannot fly.
export function flightSeconds(state: WorldState, ship: Ship, to: Vec): number | null {
  const accel = shipAccel(state, ship);
  if (accel <= 0) return null;
  const d = Math.hypot(to.x - ship.x, to.y - ship.y);
  return Math.ceil(2 * Math.sqrt(d / brakeOf(accel)) * 1.3 + LAUNCH_THRUST_TIME + 5);
}
function driveToCell(state: WorldState, ship: Ship, order: Order, finish: (line?: string) => void): void {
  const body = planetById(state, order.target), c = order.cell;
  if (!body || !c || ship.surface !== body.id || order.face == null) return finish();
  if (faceOf(ship, body) !== order.face) return crossToward(state, ship, order, body, order.face, finish);
  const cell = (v: number) => Math.floor(v / K.CELL_UNITS), centre = { x: (c[0] + 0.5) * K.CELL_UNITS, y: (c[1] + 0.5) * K.CELL_UNITS };
  // In the cell: brake, and end the order once stopped (a ship that coasts out drives back).
  if (cell(ship.x) === c[0] && cell(ship.y) === c[1]) { ship.drive = { turn: 0, accel: ship.speed > 0 ? -1 : 0 }; ship.thrust = 0; order.exe = "STOPPING"; if (ship.speed <= 0) finish(); return; }
  const layout = layoutOf(state, body, order.face!), way = surfaceWaypoint(layout.side, shipBlockedAt(state, ship, body, order.face!), [cell(ship.x), cell(ship.y)], c);
  if (!way) return finish(`${ship.name} found no way there`);
  drive(ship, order, way[0] === c[0] && way[1] === c[1] ? centre : { x: (way[0] + 0.5) * K.CELL_UNITS, y: (way[1] + 0.5) * K.CELL_UNITS }, centre);
}
// Follow (plan 63): another ship on the same face of the same body, or in space in the same sector.
// The order never ends on its own; it ends when the target leaves (another face or body, space,
// a lane, gone from the world) or a new plain order or the stick replaces it.
function followed(state: WorldState, id: string | null | undefined): Ship | undefined { return state.ships.find((s) => s.id === id); }
function together(state: WorldState, ship: Ship, t: Ship): boolean {
  if (t.warp || ship.warp || t.sectorIndex !== ship.sectorIndex) return false;
  if (ship.surface || t.surface) { const p = planetById(state, ship.surface); return !!p && t.surface === ship.surface && faceOf(t, p) === faceOf(ship, p); }
  return true;
}
export function canFollow(state: WorldState, ship: Ship, id: unknown): string | null {
  const t = followed(state, typeof id === "string" ? id : null);
  if (!t) return "NO SUCH SHIP";
  if (t.id === ship.id) return "THAT IS YOU";
  if (ship.warp) return "IN THE LANE";
  if (t.warp || t.sectorIndex !== ship.sectorIndex) return "NOT IN THIS SECTOR";
  if (ship.surface && !t.surface) return "NOT ON YOUR FACE";
  if (!ship.surface && t.surface) return "NOT IN SPACE WITH YOU";
  if (!together(state, ship, t)) return "NOT ON YOUR FACE";
  return ship.surface ? driveReason(ship) : thrustReason(state, ship);
}
function follow(state: WorldState, ship: Ship, order: Order, dt: number, finish: (line?: string) => void): void {
  const t = followed(state, order.target);
  if (!t || !together(state, ship, t)) return finish(`${ship.name} lost ${t ? t.name : "the ship it followed"}`);
  if (ship.surface) {
    const body = planetById(state, ship.surface)!, face = faceOf(ship, body), layout = layoutOf(state, body, face), cell = (v: number) => Math.floor(v / K.CELL_UNITS);
    if (Math.hypot(t.x - ship.x, t.y - ship.y) <= K.FOLLOW_CELLS * K.CELL_UNITS) { ship.drive = { turn: 0, accel: ship.speed > 0 ? -1 : 0 }; ship.thrust = 0; order.exe = "FOLLOWING"; return; }
    const way = surfaceWaypoint(layout.side, shipBlockedAt(state, ship, body, face), [cell(ship.x), cell(ship.y)], [cell(t.x), cell(t.y)]);
    if (!way) { ship.drive = { turn: 0, accel: ship.speed > 0 ? -1 : 0 }; ship.thrust = 0; order.exe = "NO WAY"; return; }
    drive(ship, order, { x: (way[0] + 0.5) * K.CELL_UNITS, y: (way[1] + 0.5) * K.CELL_UNITS }, { x: t.x, y: t.y }, K.FOLLOW_CELLS * K.CELL_UNITS);
    order.exe = "FOLLOWING";
    return;
  }
  steer(state, ship, order, { x: t.x, y: t.y }, { x: t.vx, y: t.vy }, K.DOCK_RADIUS, dt);
  if (ship.order === order) order.exe = "FOLLOWING";
}
// Harvest rock (plan 63): accepted for interior rock seen on the ship's face; the builder's range
// and his walk are checked when he is sent (clearRock).
export function canHarvestRock(state: WorldState, ship: Ship, x: unknown, y: unknown): string | null {
  if (ship.warp) return "IN THE LANE";
  if (!ship.surface) return "ONLY ON A SURFACE";
  const p = planetById(state, ship.surface)!, face = faceOf(ship, p), layout = layoutOf(state, p, face);
  if (!Number.isInteger(x) || !Number.isInteger(y) || (x as number) < 0 || (y as number) < 0 || (x as number) >= layout.side || (y as number) >= layout.side) return "OFF THE SURFACE";
  const g = groundAt(state, p, face)(x as number, y as number);
  if (g === RANGE) return "PART OF THE RANGE";
  if (g !== ROCK) return "NOT ROCK";
  if (!seenBy(state, ship, p, face, x as number, y as number)) return "NOT SEEN";
  if (cargoRoom(ship) <= 0) return "CARGO FULL";
  return null;
}
// Drive until the rock is in the builder's reach along a walk, stop, send him, and end when he is
// back; while he is out on other work, wait. The rock gone, the cargo full or no way ends it.
function harvestRock(state: WorldState, ship: Ship, order: Order, finish: (line?: string) => void): void {
  const body = planetById(state, order.target), c = order.cell;
  if (!body || !c || ship.surface !== body.id || faceOf(ship, body) !== order.face) return finish();
  const stop = (exe: string) => { ship.drive = { turn: 0, accel: ship.speed > 0 ? -1 : 0 }; ship.thrust = 0; order.exe = exe; };
  if (order.sent) { if (ship.figure) return stop("HARVESTING"); return finish(); }
  if (groundAt(state, body, order.face!)(c[0], c[1]) !== ROCK) return finish();
  if (ship.figure) return stop("WAITING");
  if (cargoRoom(ship) <= 0) return finish(`${ship.name} cargo full`);
  const face = order.face!, layout = layoutOf(state, body, face), cell = (v: number) => Math.floor(v / K.CELL_UNITS), from: [number, number] = [cell(ship.x), cell(ship.y)];
  const near = Math.hypot(c[0] - from[0], c[1] - from[1]) <= K.FIGURE_RANGE_CELLS && !!findPath(layout.side, blockedAt(state, body, "drive", face), from, c, K.FIGURE_RANGE_CELLS, true);
  if (near) {
    if (ship.speed > 0) return stop("STOPPING");
    const why = clearRock(state, ship, c[0], c[1]);
    if (why) return finish(`${ship.name} can't harvest the rock: ${why.toLowerCase()}`);
    order.sent = true; order.exe = "HARVESTING";
    return;
  }
  // Out of reach: drive for the free cell beside the rock nearest the ship.
  const blocked = shipBlockedAt(state, ship, body, face);
  let goal: [number, number] | null = null, best = Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = c[0] + dx, y = c[1] + dy; if ((dx || dy) && x >= 0 && y >= 0 && x < layout.side && y < layout.side && !blocked(x, y)) { const d = Math.hypot(x - from[0], y - from[1]); if (d < best) { best = d; goal = [x, y]; } } }
  const way = goal && surfaceWaypoint(layout.side, blocked, from, goal);
  if (!way) return finish(`${ship.name} found no way to the rock`);
  drive(ship, order, { x: (way[0] + 0.5) * K.CELL_UNITS, y: (way[1] + 0.5) * K.CELL_UNITS }, { x: (goal![0] + 0.5) * K.CELL_UNITS, y: (goal![1] + 0.5) * K.CELL_UNITS });
}
// A ship beside a surface base sets down on a free pad there when the base has a Computer and lets it dock.
function padOnSurface(state: WorldState, ship: Ship, base: Structure): boolean {
  const pad = choosePadFor(state, ship, base);
  if (!pad) return false;
  setDown(state, ship, base, pad);
  return true;
}
// The end of a haul or a return, holding in the right space; returns the log line.
function arriveHome(state: WorldState, ship: Ship, base: Structure | null, body: Planet): string {
  if (!base) { setDownHome(state, ship); return `${ship.name} came home to ${body.name}`; }
  if (base.plane === "space") {
    const pad = mayDock(base, ship) && hasComputer(base) ? choosePad(state, ship, base) : null;
    if (!pad) return `${ship.name} found no free pad at ${base.name}`;
    ship.thrust = 0; setDown(state, ship, base, pad);
    return unloadAtBase(state, ship, base);
  }
  if (canLand(state, ship, body.id)) return `${ship.name} cannot land on ${body.name}`;
  descend(state, ship, body.id);
  const face = faceOf(base, body), layout = layoutOf(state, body, face), [cx, cy] = baseDoor(state, body, base);
  ship.x = (cx + 0.5) * K.CELL_UNITS; ship.y = (cy + 0.5) * K.CELL_UNITS; ship.face = face;
  return unloadAtBase(state, ship, base);
}
// A Haul's end: the cargo unloads into the base's pool, for its crew (plan 23); a visitor keeps it.
function unloadAtBase(state: WorldState, ship: Ship, base: Structure): string {
  const n = mayTake(base, ship) ? unload(ship, base) : 0;
  return n > 0 ? `${ship.name} unloaded ${n} at ${base.name}` : `${ship.name} reached ${base.name}`;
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
// end (plan 72, bug 5): where the order ends, when `target` is that point or a waypoint toward it.
// The autopilot then holds the speed it can stop from in the distance left (the way to the
// waypoint and on to the end, less `margin`, the distance from the end at which the order is
// satisfied), as the space autopilot does (plan 13): v * v = 2 * brake * left. It never falls
// under DRIVE_CREEP, so it still reaches the cell that ends the order. A waypoint with no end
// (the edge of a face being crossed) is taken at speed.
export const DRIVE_CREEP = 2;
function drive(ship: Ship, order: Order, target: Vec, end: Vec | null = null, margin = 0): void {
  const want = bradOf(Math.atan2(target.y - ship.y, target.x - ship.x));
  let diff = ((want - ship.brad) % K.BRADS + K.BRADS * 1.5) % K.BRADS - K.BRADS / 2;
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const turn = Math.abs(diff) < 0.5 ? 0 : Math.sign(diff);
  const facing = Math.abs(diff) <= K.BRADS / 16, there = dist < K.OBSTACLE_AHEAD;
  let accel = there ? -1 : facing ? 1 : ship.speed > 3 ? -1 : 0;
  if (end) {
    const left = dist + Math.hypot(end.x - target.x, end.y - target.y) - margin;
    const vmax = Math.max(DRIVE_CREEP, Math.sqrt(2 * K.DRIVE_BRAKE * Math.max(0, left)));
    if (ship.speed > vmax) accel = -1;
    else if (accel > 0 && ship.speed + K.DRIVE_ACCEL > vmax) accel = 0;
  }
  ship.drive = { turn, accel };
  ship.thrust = ship.drive.accel > 0 ? 1 : 0;
  order.exe = "DRIVING";
}

function steer(state: WorldState, ship: Ship, order: Order, target: Vec, targetVel: Vec, arrive: number, dt: number, scooping = false): void {
  if (ship.surface && !(order.kind === "scoop" && order.target === ship.surface)) { liftOff(state, ship); return; }
  // With no usable thrust (out of fuel, out of Power) the order ends and the ship drifts (plan 47).
  const report = thrustOf(state, ship), accel = shipAccel(state, ship, report);
  if (accel <= 0) { ship.order = null; ship.thrust = 0; log(state, `${ship.name} stopped: ${report.reason}`); return; }
  if (ship.landed || ship.holding) launch(state, ship, target);
  if (state.t < ship.launchedAt + LAUNCH_THRUST_TIME) { ship.thrust = 1; order.exe = "LAUNCHING"; return; }
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y), brake = brakeOf(accel);
  const vmax = Math.min(K.CRAFT_SPEED_LIMIT, Math.sqrt(2 * brake * Math.max(dist - arrive, 0)));
  const way = avoidStar(state, ship, target);
  const wx = way.x - ship.x, wy = way.y - ship.y, wd = Math.hypot(wx, wy);
  const ux = wd > 0 ? wx / wd : 0, uy = wd > 0 ? wy / wd : 0;
  const dvx = ux * vmax + targetVel.x - ship.vx, dvy = uy * vmax + targetVel.y - ship.vy;
  const g = !ship.surface && state.t > ship.launchedAt + MECO ? gravityAt(sectorOf(state, ship), state.t, ship) : { x: 0, y: 0 };
  const cx = dvx / K.AUTOPILOT_RESPONSE - g.x, cy = dvy / K.AUTOPILOT_RESPONSE - g.y;
  const mag = Math.hypot(cx, cy);
  ship.heading = mag > 1 ? Math.atan2(cy, cx) : ship.heading;
  ship.thrust = clamp(mag / accel, 0, 1);
  const relSpeed = Math.hypot(ship.vx - targetVel.x, ship.vy - targetVel.y);
  const braking = (relSpeed * relSpeed) / (2 * brake);
  order.exe = scooping ? "SCOOPING" : dist - arrive > braking ? "CHASING" : "APPROACHING";
}

function moveShip(state: WorldState, ship: Ship, dt: number): void {
  const t = state.t, sector = sectorOf(state, ship);
  if (ship.warp) return;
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
    const report = thrustOf(state, ship), accel = shipAccel(state, ship, report);
    if (accel <= 0) ship.thrust = 0;
    else {
      const a = accel * ship.thrust * dt;
      ship.vx += Math.cos(ship.heading) * a; ship.vy += Math.sin(ship.heading) * a;
      if (report.fuel > 0) burnFuel(ship, dt);
    }
  }
  if (ship.damping && ship.thrust === 0) {
    const drag = Math.max(0, 1 - K.DAMPING_DRAG * dt);
    ship.vx *= drag; ship.vy *= drag;
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > K.CRAFT_SPEED_LIMIT) { ship.vx *= K.CRAFT_SPEED_LIMIT / speed; ship.vy *= K.CRAFT_SPEED_LIMIT / speed; }
  ship.x += ship.vx * dt; ship.y += ship.vy * dt;
  if (!ship.order) holdIfArrived(state, ship);
}

// The surface runs Bolo's tank (sources/bolo-reference.md): 50 ticks a second inside the sim's
// step, speed in units a tick capped by the terrain under the ship (flats 12, rock 0 when driving;
// flight 16 over anything), 0.25 a tick of acceleration or brake with the key held, coasting with
// none unless the damping toggle (Bolo's auto-slowdown) is on, a turn of 1 brad a tick at half
// rate for its first ten ticks, movement checked per axis 64 units ahead: a blocked axis stops, the
// other slides, fully blocked sheds 1 unit a tick. Positions are integers.
export function nearestFree(side: number, blocked: (x: number, y: number) => boolean, x: number, y: number): [number, number] {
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
  const face = faceOf(ship, p), layout = layoutOf(state, p, face), span = surfaceSpan(layout), blocked = shipBlockedAt(state, ship, p, face), walk = blockedAt(state, p, "drive", face), ground = groundAt(state, p, face);
  const cell = (v: number) => Math.floor(v / K.CELL_UNITS);
  surfaceStateOf(state, p, face); revealAround(state, ship, surfaceKey(p.id, face), layout.side);
  // The tick count comes from the clock, so a 50 ms step runs two ticks then three (the sim's 20 Hz against Bolo's 50).
  const ticks = Math.floor((state.t + dt) / K.SURFACE_TICK + 1e-9) - Math.floor(state.t / K.SURFACE_TICK + 1e-9);
  const motion = surfaceMotion(ship);
  for (let n = ticks; n > 0; n--) {
    if (ship.drive.turn) {
      ship.turnTicks++;
      const rate = (ship.turnTicks <= K.TURN_WARMUP_TICKS ? 0.5 : 1) * K.TURN_BRADS;
      ship.brad = ((ship.brad + ship.drive.turn * rate) % K.BRADS + K.BRADS) % K.BRADS;
    } else ship.turnTicks = 0;
    const fly = ship.mode === "fly", cap = (fly ? K.CAP_FLIGHT : (ground(cell(ship.x), cell(ship.y)) !== CLEAR ? K.CAP_ROCK : K.CAP_FLATS)) * motion.speed * (ship.drive.fast ? K.FAST_CAP : 1);
    if (ship.drive.accel > 0) ship.speed = Math.min(ship.speed + K.DRIVE_ACCEL * motion.accel, Math.max(cap, Math.min(ship.speed, cap)));
    else if (ship.drive.accel < 0) ship.speed = Math.max(0, ship.speed - K.DRIVE_BRAKE);
    else if (ship.damping) ship.speed = Math.max(0, ship.speed - K.AUTO_SLOW);
    if (ship.speed > cap) ship.speed = Math.max(cap, ship.speed - K.DRIVE_ACCEL);
    const a = headingOf(ship.brad), dx = Math.cos(a) * ship.speed, dy = Math.sin(a) * ship.speed;
    const aheadX = ship.x + dx + Math.sign(dx) * K.OBSTACLE_AHEAD, aheadY = ship.y + dy + Math.sign(dy) * K.OBSTACLE_AHEAD;
    // Flying into the face's edge with a Flight engine or above crosses it (plan 55).
    if (ship.mode === "fly" && ship.speed > 0 && ground(cell(aheadX), cell(aheadY)) === OFF && shipReach(state, ship) >= REACH.flight) {
      const near = edgeNear(layout, aheadX / K.CELL_UNITS, aheadY / K.CELL_UNITS);
      if (!crossEdge(state, ship, near.k)) break;
    }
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

// Extractors spill ore at Richness per minute. Chunks are born on the planet's surface and drift
// outward at a constant rate to their rest radius (oreRestRadius), so their position is a function of
// time (plan 31, drift). They are never lost to drift; an Extractor stops spilling while ORE_CHUNK_CAP
// loose chunks sit at its planet, and what it would have spilled meanwhile is not kept.
// What an Extractor spills (plan 36): its planet's primary ore, except on the home planet, whose
// primary (Zinc ore) is a stage 2 ore; there it spills Copper ore, the landing face's metal.
export const HOME_EXTRACTOR_ORE = "Copper ore";
export function extractorOre(p: Planet): string { return p.home ? HOME_EXTRACTOR_ORE : TYPE_ORES[surfaceType(p)][0]; }
function spillOre(state: WorldState, elapsed: number, bulk: boolean): string[] {
  const lines: string[] = [];
  for (const p of allPlanets(state)) {
    const ex = extractorAt(state, p.id)?.piece;
    if (!ex || !ex.welded) continue;
    const kind = extractorOre(p);
    ex.acc = (ex.acc ?? 0) + p.richness * K.ORE_PER_RICHNESS_PER_SECOND * elapsed;
    const n = Math.floor(ex.acc);
    if (n <= 0) continue;
    ex.acc -= n;
    let spawned = 0, here = state.ore.filter((o) => o.planet === p.id).length;
    // In closed form the chunks are born at the spill's even pace from the start of the absence until the cap is met.
    for (let k = 0; k < n && here < K.ORE_CHUNK_CAP; k++, here++) {
      const born = bulk ? state.t + ((k + 0.5) / n) * elapsed : state.t;
      const angle = ((state.nextId * 2.399) % (2 * Math.PI));
      state.ore.push({ id: `o${state.nextId++}`, planet: p.id, angle, r0: p.radius * 1.5 + K.ORE_SPAWN_GAP, born, kind });
      spawned++;
    }
    if (bulk) lines.push(`extractor at ${p.name} spilled ${n} ${kind}, ${spawned} still loose`);
  }
  return lines;
}

// Jettisoned cargo that has drifted past ORE_LOSE_RANGE is lost, and ore of a body that is gone; an Extractor's
// chunks rest at their rest radius and stay (issue 205).
function dropLostOre(state: WorldState): number {
  const before = state.ore.length;
  state.ore = state.ore.filter((o) => {
    const p = planetById(state, o.planet);
    if (!p) return false;
    return oreRadius(p, o, state.t) < p.radius + K.ORE_LOSE_RANGE;
  });
  return before - state.ore.length;
}

function scoopNearby(state: WorldState, ship: Ship, bulk: boolean): number {
  if (ship.landed || ship.surface || ship.warp || cargoRoom(ship) <= 0) return 0;
  let took = 0;
  state.ore = state.ore.filter((o) => {
    if (cargoRoom(ship) <= 0 || sectorIndexOfPlanet(state, o.planet) !== ship.sectorIndex) return true;
    const at = orePos(state, o); if (!at) return false;
    if (Math.hypot(at.pos.x - ship.x, at.pos.y - ship.y) > K.SCOOP_RADIUS) return true;
    addToHold(ship, o.kind ?? "Regolith"); took++;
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
  const t0 = state.t;
  darkWatch = new Map();
  fullWatch = elapsed <= K.FAST_FORWARD_TICK_LIMIT ? null : [];
  if (elapsed <= K.FAST_FORWARD_TICK_LIMIT) {
    const before = state.log.length;
    for (let n = Math.round(elapsed / K.DT); n > 0; n--) step(state, K.DT);
    lines.push(...state.log.slice(before).map((l) => l.toLowerCase()));
    state.log.splice(before);
  } else {
    // Machines, Power and fuel run over the absence in steps of a few seconds, at most
    // FAST_FORWARD_ECONOMY_STEPS of them, before the orders complete in closed form.
    const steps = Math.min(K.FAST_FORWARD_ECONOMY_STEPS, Math.ceil(elapsed / K.FAST_FORWARD_ECONOMY_DT)), dt = elapsed / steps;
    // drones: they run on the same steps, and an Extractor a drone serves spills step by step.
    const spillEach = dronesNeedSpill(state);
    beginDronesAway();
    for (let k = 0; k < steps; k++) {
      state.t = t0 + k * dt; tickEconomy(state, dt);
      if (spillEach) { spillOre(state, dt, false); dropLostOre(state); }
      runDrones(state, t0 + (k + 1) * dt);
    }
    state.t = t0;
    const t1 = state.t + elapsed;
    lines.push(...endDronesAway(state, t1));
    if (!spillEach) lines.push(...spillOre(state, elapsed, true));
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
    // Research that ended while away is known on waking (plan 72, Decision 1): the end time is on the crew.
    lines.push(...finishResearch(state));
    lines.push(...(fullWatch ?? []));
    const lost = dropLostOre(state);
    if (lost) lines.push(`${lost} ore drifted off`);
  }
  for (const { line, at } of darkWatch.values()) lines.push(`${line} after ${formatDuration(at - t0)}`);
  darkWatch = null; fullWatch = null;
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
  const planet = planetById(state, order.target);
  // Plan 63: away, a Move ends in its cell (round nothing: the cell was reachable when it started),
  // a Harvest rock or a Follow waits for the world to run live again. The queue waits too.
  if (order.kind === "move") { if (order.cell && planet && ship.surface === order.target && faceOf(ship, planet) === order.face) { ship.x = (order.cell[0] + 0.5) * K.CELL_UNITS; ship.y = (order.cell[1] + 0.5) * K.CELL_UNITS; ship.speed = 0; } ship.order = null; return []; }
  if (order.kind === "clear" || order.kind === "follow") return [];
  // Away, a flight takes its profile's time at the ship's acceleration and burns its fuel thrusters
  // for the accelerating and braking legs; a ship that cannot fly ends the order.
  // (A scoop or a haul on the ship's own surface is a drive, which a rover on Wheels makes too.)
  const report = thrustOf(state, ship), accel = shipAccel(state, ship, report);
  const flightTime = (to: Vec) => { const d = Math.hypot(to.x - ship.x, to.y - ship.y); if (report.fuel > 0) { ship.thrust = 1; burnFuel(ship, 2 * Math.sqrt(d / accel)); ship.thrust = 0; } return 2 * Math.sqrt(d / brakeOf(accel)) * 1.3 + LAUNCH_THRUST_TIME + 5; };
  const settle = (at: Vec, landed: string | null, holding: string | null, vel: Vec) => {
    ship.x = at.x; ship.y = at.y; ship.vx = vel.x; ship.vy = vel.y; ship.landed = landed; ship.holding = holding; ship.thrust = 0; ship.order = null; leavePad(ship);
  };
  if (order.kind === "scoop" && planet && ship.surface === planet.id) {
    const i = targetField(state, ship, planet, order), left = fieldsLeft(state, planet, faceOf(ship, planet));
    if (i < 0) { ship.order = null; return [`${ship.name} found no ore left on ${planet.name}`]; }
    const f = layoutOf(state, planet, faceOf(ship, planet)).fields[i], centre = { x: (f.x + 0.5) * K.CELL_UNITS, y: (f.y + 0.5) * K.CELL_UNITS };
    // The trip at the ship's own top speed (its mass on its Wheels, or the flight cap; plan 61) and a
    // unit a trip at the rate live play collects, Drills counted.
    const top = (ship.mode === "fly" ? K.CAP_FLIGHT : K.CAP_FLATS) * surfaceMotion(ship).speed;
    const flight = (Math.hypot(centre.x - ship.x, centre.y - ship.y) / (top / K.SURFACE_TICK)) * 1.3 + 5;
    const take = Math.min(cargoRoom(ship), left[i], Math.max(0, Math.floor(((elapsed - flight) * drillBonus(ship)) / K.HAND_SCOOP_PERIOD)));
    addToHold(ship, f.ore, take); left[i] -= take;
    ship.x = centre.x; ship.y = centre.y; ship.vx = ship.vy = 0; ship.thrust = 0;
    if (cargoRoom(ship) <= 0 || left[i] <= 0) ship.order = null;
    return [`${ship.name} mined ${take} ${f.ore} on ${planet.name}`];
  }
  // A haul to a surface base on the ship's own surface is a drive: the ship ends beside it, unloaded.
  if (order.kind === "haul" || order.kind === "return") {
    const { base, body } = haulEnd(state, order);
    if (!body || (order.kind === "return" && ship.sectorIndex !== state.galaxy.home)) { ship.order = null; return []; }
    if (!base && ship.surface === body.id && atHomeSite(state, ship)) { ship.order = null; return [`${ship.name} is home on ${body.name}`]; }
    if (base && base.plane === "surface" && ship.surface === body.id && faceOf(ship, body) === faceOf(base, body)) {
      const face = faceOf(base, body), layout = layoutOf(state, body, face), [cx, cy] = baseDoor(state, body, base);
      ship.x = (cx + 0.5) * K.CELL_UNITS; ship.y = (cy + 0.5) * K.CELL_UNITS; ship.speed = 0; ship.order = null;
      return [unloadAtBase(state, ship, base)];
    }
  }
  if (accel <= 0) { ship.order = null; return [`${ship.name} stopped: ${report.reason}`]; }
  const lifted: string[] = [];
  if (ship.surface) { liftOff(state, ship); lifted.push(state.log.pop()!.toLowerCase()); elapsed -= LAUNCH_THRUST_TIME; }
  if (order.kind === "warp") {
    // The flight to the edge like any move, then the lane's time; a warp in flight at t1 stays in flight.
    const to = Number(order.target), g = galaxy(state), lane = laneBetween(g, ship.sectorIndex, to);
    if (!lane) { ship.order = null; return lifted; }
    const edge = laneEdgePoint(g, sectorOf(state, ship), ship.sectorIndex, to), eta = flightTime(edge);
    if (elapsed < eta) return [...lifted, `${ship.name} still under way to the edge`];
    ship.x = edge.x; ship.y = edge.y;
    const dry = jumpShort(ship);
    if (dry) { ship.order = null; return [...lifted, `${ship.name}: ${dry}`]; }
    beginWarp(state, ship, lane, to, t1 - elapsed + eta);
    return [...lifted, ...finishWarp(state, ship, t1)];
  }
  if (order.kind === "go") {
    if (!planet) { ship.order = null; return lifted; }
    const eta = flightTime(planetAt(planet, state.t).pos);
    if (elapsed < eta) return [...lifted, `${ship.name} still under way to ${planet.name}`];
    const { pos, vel } = planetAt(planet, t1);
    const a = Math.atan2(ship.y - pos.y, ship.x - pos.x);
    const onto = order.land ? planetById(state, order.land) : undefined;
    settle({ x: pos.x + Math.cos(a) * planet.radius * K.HOLD_RADII, y: pos.y + Math.sin(a) * planet.radius * K.HOLD_RADII }, null, planet.id, vel);
    planet.explored = true;
    if (onto) { const why = land(state, ship, onto.id); return [...lifted, why ? `${ship.name} arrived at ${planet.name} and could not land on ${onto.name}: ${why.toLowerCase()}` : `${ship.name} landed on ${onto.name}`]; }
    return [...lifted, `${ship.name} arrived at ${planet.name}`];
  }
  if (order.kind === "scoop") {
    if (!planet) { ship.order = null; return lifted; }
    const chunks = state.ore.filter((o) => o.planet === planet.id);
    const take = Math.min(cargoRoom(ship), chunks.length);
    const eta = flightTime(planetAt(planet, state.t).pos) + take * 10;
    if (elapsed < eta) return [...lifted, `${ship.name} still scooping at ${planet.name}`];
    const taken = new Set(chunks.slice(0, take).map((o) => o.id));
    state.ore = state.ore.filter((o) => !taken.has(o.id));
    for (const o of chunks.slice(0, take)) addToHold(ship, o.kind ?? "Regolith");
    const { pos, vel } = planetAt(planet, t1);
    settle({ x: pos.x + planet.radius * 1.5 + K.ORE_SPAWN_GAP, y: pos.y }, null, spaceOf(state, planet).id, planetAt(spaceOf(state, planet), t1).vel);
    return [...lifted, `${ship.name} scooped ${take} ore at ${planet.name}`];
  }
  // Haul and Return: the flight to the body's space, then the set-down there (arriveHome).
  const { base, body } = haulEnd(state, order);
  if (!body) { ship.order = null; return lifted; }
  const space = spaceOf(state, body), eta = flightTime(planetAt(space, state.t).pos);
  if (elapsed < eta) return [...lifted, `${ship.name} still under way to ${body.name}`];
  const { pos, vel } = planetAt(space, t1), a = Math.atan2(ship.y - pos.y, ship.x - pos.x);
  settle({ x: pos.x + Math.cos(a) * space.radius * K.HOLD_RADII, y: pos.y + Math.sin(a) * space.radius * K.HOLD_RADII }, null, space.id, vel);
  space.explored = true;
  const before = state.log.length, line = arriveHome(state, ship, base, body);
  const logged = state.log.splice(before).map((l) => l.toLowerCase());
  return [...lifted, ...logged, ...(line ? [line] : [])];
}

export function formatDuration(s: number): string {
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
}

function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)); }
function norm(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }