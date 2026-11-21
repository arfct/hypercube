// Bringing a stored world up to the current version (plan 64, workstream C): upgradeState and the
// steps it runs, moved here from world.ts unchanged. The server calls upgradeState on every load
// (server/index.ts); scripts/upgrade-path.mjs replays stored worlds through it.
import * as K from "./constants.js";
import { generateSector, generateMoons, hostMoons, planetAt, timeOrbits, bodyName } from "./universe.js";
import { galaxyOf } from "./galaxy.js";
import { isBlockId, KIT_FUEL, fuelsOf } from "./catalog.js";
import { migrateAccess, refreshNames } from "./access.js";
import { totalOf, addItem } from "./economy.js";
import { emptyTrade } from "./trade.js";
import { migrateDrones } from "./drones.js";
import { emptyGoals } from "./goals.js";
import { emptyJobs } from "./jobs.js";
import { markHome, homePlanet, setDownHome, roverHull } from "./home.js";
import { migrateCrews } from "./crew.js";
import { validOrient, orientOfDir } from "./orient.js";
import { PIECE_COLORS, fuelReserve, planetById, structureById, orbitBase, log, layoutOf, homeSector, hasComputer, extractorPiece, extractorCell, extractorAt, computerPiece, bradOf, baseName, allPlanets, addNpcBase } from "./world.js";
const HALF = K.STRUCTURE_CELLS / 2;
/** The version this code writes: upgradeState brings an older state up to it and refuses a newer one. */
export const STATE_VERSION = 27;
/** A stored state from a newer build than this one. Nothing in it was changed. */
export class NewerStateError extends Error {
    v;
    constructor(v) {
        super(`stored state is v${v}; this code reads up to v${STATE_VERSION}`);
        this.v = v;
    }
}
// A world stored by an earlier build is brought up to v3: ships get the fields added since, the
// hub becomes a structure carrying the old pile as its pool, ships landed at a planet by contact
// are set holding in its space, and a sector stored before bodies had shapes, or before orbits
// were spaced, takes those from a fresh generation of its seed.
// A state newer than this code (a deploy rolled back) is refused before anything is touched: stamped
// with this version it would be saved as something it is not. The server leaves that world unloaded.
export function upgradeState(state) {
    if (typeof state.v === "number" && state.v > STATE_VERSION)
        throw new NewerStateError(state.v);
    // v25 to v26 (2026-11-15): the ship grid grows from 5 to 13 cells a side. Every stored ship's and wreck's pieces move
    // 4 cells in x and y, so each stays centred on its grid and looks as it did. First, before anything adds pieces on
    // the new grid. A ship keeps its size, larger than its Cockpit allows or not; only growing past it is refused.
    if ((state.v ?? 0) < 26)
        migrateShipGrids(state);
    // v26 to v27 (issue 192): a ship may carry boostAt (Shift under the autopilot) and an order lift (a Return
    // launched from the home planet's surface). Both are optional and absent means off, so nothing is rewritten.
    const old = state;
    // v3 to v4 (plan 41): the one sector becomes the home sector of a galaxy from the world seed.
    if (!state.sectors && old.sector) {
        const g = galaxyOf(old.sector.seed, K.GALAXY_SECTORS);
        state.seed = old.sector.seed;
        state.galaxy = { count: g.count, home: g.home, visited: [g.home] };
        state.sectors = { [g.home]: old.sector };
        delete old.sector;
    }
    const home = homeSector(state);
    // v18 to v19 (plan 22, The ground start): the sector's hub point is its rim. Before anything reads it.
    for (const sector of Object.values(state.sectors)) {
        const old = sector;
        if (!sector.rim && old.hub)
            sector.rim = { x: old.hub.x, y: old.hub.y };
        delete old.hub;
    }
    if (!Array.isArray(state.structures)) {
        state.structures = [];
        state.surfaces = {};
    }
    // Planet names (2026-11-15): "Sagittarius Omega 5" becomes SO-5, its moons SO-5a. Only names still in the
    // long form are renamed, so this runs on every load and changes nothing the second time.
    for (const sector of Object.values(state.sectors)) {
        const renamed = new Map();
        sector.planets.forEach((p, i) => { if (p.name === `${sector.name} ${i + 1}`) {
            const to = bodyName(sector.name, i + 1);
            renamed.set(p.name, to);
            p.name = to;
        } });
        for (const m of sector.moons ?? [])
            for (const [from, to] of renamed)
                if (m.name.startsWith(from) && /^[a-z]$/.test(m.name.slice(from.length))) {
                    m.name = to + m.name.slice(from.length);
                    break;
                }
    }
    for (const s of state.ships) {
        if (typeof s.sectorIndex !== "number" || !state.sectors[s.sectorIndex])
            s.sectorIndex = state.galaxy.home;
        if (s.warp === undefined)
            s.warp = null;
        if (typeof s.damping !== "boolean")
            s.damping = true;
        if (typeof s.holding !== "string")
            s.holding = null;
        if (typeof s.surface !== "string")
            s.surface = null;
        if (typeof s.mining !== "number")
            s.mining = 0;
        if (s.mode !== "drive" && s.mode !== "fly")
            s.mode = "drive";
        if (s.figure === undefined)
            s.figure = null;
        if (s.figure && typeof s.figure.leg !== "number") {
            s.figure.leg = 0;
            s.figure.legTicks = 1;
        }
        if (s.pad === undefined)
            s.pad = null;
        if (typeof s.speed !== "number") {
            s.speed = 0;
            s.brad = bradOf(s.heading);
            s.turnTicks = 0;
            s.drive = { turn: 0, accel: 0 };
        }
        if (s.pilot && typeof s.pilot.scoop !== "boolean")
            s.pilot.scoop = false;
        if (s.order && s.order.field === undefined)
            s.order.field = null;
        if (s.order && s.order.kind === "build")
            s.order.kind = "go";
        if (s.landed && s.landed !== "hub") {
            s.holding = s.landed;
            s.landed = null;
        }
        if (!Array.isArray(s.pieces) || !s.pieces.length)
            s.pieces = roverHull(s.id);
        // A ship stored with one burn number burnt Carbon; since the Launch thrusters burn Propellant it is kept per fuel.
        if (typeof s.burn === "number")
            s.burn = s.burn > 1e-9 ? { [KIT_FUEL]: s.burn } : {};
        else if (!s.burn || typeof s.burn !== "object")
            s.burn = {};
    }
    for (const s of state.structures) {
        if (typeof s.lastPad !== "object" || s.lastPad === null)
            s.lastPad = {};
    }
    if (state.v < 5)
        migrateBlocks(state);
    migrateExtractors(state);
    if (state.v < 6)
        migrateNames(state);
    if (state.v < 7)
        migrateBaseNames(state);
    // v7 to v8 (plan 47, Thrust and mass): fuel thrusters burn Carbon, so every ship gets the starter's reserve.
    if (state.v < 8)
        for (const s of state.ships)
            if ((s.items[KIT_FUEL] || 0) < fuelReserve(s, KIT_FUEL))
                s.items[KIT_FUEL] = fuelReserve(s, KIT_FUEL);
    // v8 to v9 (plan 50): every base without a welded Computer gets one.
    if (state.v < 9)
        migrateCores(state);
    if (state.v < 10)
        slowOrbits(state);
    reshapeHome(state, home);
    // v10 to v11 (plan 18): every stored sector gets its moons from its seed; nothing that exists moves.
    // Every load copies each planet's orbit into its moons, after anything above re-timed the planets.
    for (const sector of Object.values(state.sectors)) {
        if (!Array.isArray(sector.moons))
            sector.moons = generateMoons(sector.seed, sector.planets);
        {
            const home = sector.planets.find((p) => p.home), first = sector.moons.find((m) => m.parent === home?.id);
            if (first && !sector.moons.some((m) => m.homeMoon))
                first.homeMoon = true;
        }
        hostMoons(sector);
    }
    // v11 to v12 (plan 23): every base gets access, its founder the owner, open to all; names follow renames.
    migrateAccess(state);
    refreshNames(state);
    // v12 to v13 (plans 33, 49): trade state, and every stored sector the seed gives an NPC base gets
    // it; nothing that exists moves. Idempotent: the field and each base are checked, not the version.
    if (!state.trade || typeof state.trade !== "object")
        state.trade = emptyTrade();
    state.trade.standing ??= {};
    state.trade.exotic ??= {};
    for (const i of Object.keys(state.sectors))
        addNpcBase(state, Number(i));
    // v13 to v14 (plan 40): pieces carry damage and ships the hazard where they are; both start absent.
    for (const s of state.ships)
        if (s.hazard === undefined)
            s.hazard = null;
    // v14 to v15 (plan 17, drones): every world gets a drone list.
    migrateDrones(state);
    // v15 to v16 (plan 52): the goals track, empty; the first ticks fill in what every crew has already done.
    state.goals ??= emptyGoals();
    // v16 to v17 (plan 34): the job board (the hub's then, the home depot's since v19), empty; the first tick posts its jobs.
    state.jobs ??= emptyJobs();
    // v17 to v18 (plan 40, wrecks): every world gets a wreck list.
    if (!Array.isArray(state.wrecks))
        state.wrecks = [];
    // v18 to v19 (plan 22, The ground start): no hub. The home planet is marked; the hub structure
    // goes (its pool with it), and a ship docked or on a pad there sets down at the landing site.
    // Idempotent: each step checks the state, not the version.
    if (!home.planets.some((p) => p.home))
        markHome(home, state.seed);
    const hub = state.structures.find((s) => s.id === "hub");
    if (hub)
        state.structures.splice(state.structures.indexOf(hub), 1);
    for (const s of state.ships)
        if (s.landed === "hub" || s.pad?.structure === "hub") {
            setDownHome(state, s);
            log(state, `${s.name} set down on ${homePlanet(state).name}: the hub is gone`);
        }
    for (const d of state.drones)
        if (d.order && (d.order.to === "hub" || d.order.from === "hub")) {
            d.order = null;
            d.phase = "idle";
            d.reason = null;
            d.at = d.dest = d.base;
        }
    // Fields added to a layout after a face was first worked (the home planet's Quartz) take their
    // full amounts at the end of its list; the fields before them keep their indices and what is left.
    for (const [key, st] of Object.entries(state.surfaces ?? {})) {
        const m = /^(.+):f(\d+)$/.exec(key), p = m ? planetById(state, m[1]) : undefined;
        if (!p || !Array.isArray(st.fields))
            continue;
        const all = layoutOf(state, p, Number(m[2])).fields;
        for (let i = st.fields.length; i < all.length; i++)
            st.fields.push(all[i].amount);
    }
    // v19 to v20 (plan 54, face surfaces): no migration. Surfaces are filed by face and their ground
    // changed, so RESET_EPOCH 3 wipes every world; a v19 state never reaches here on a server.
    // v20 to v21 (plans 57 and 56): crews and research.
    if (state.v < 21 || !state.crews?.length)
        migrateCrews(state);
    // v21 to v22 (plan 46, Coal): the Graphite raw is Coal.
    if (state.v < 22)
        migrateCoal(state);
    // v22 to v23 (plan 36, amended): the Orbital thruster folds into Launch thrusters, which burn
    // Propellant; a ship with them gets the reserve once, so none is stranded in space.
    migrateOrbital(state);
    if (state.v < 23)
        for (const s of state.ships)
            for (const f of fuelsOf(s.pieces))
                if ((s.items[f] || 0) < fuelReserve(s, f))
                    s.items[f] = fuelReserve(s, f);
    if (state.v < 24)
        migrateBaseGrids(state);
    // v24 to v25 (plan 42): every piece carries its orientation, the upright one its dir names.
    // Idempotent: a piece that has a valid orient keeps it.
    migrateOrient(state);
    state.v = STATE_VERSION;
}
// Plan 42: a piece stored before orientations reads as the upright orientation of its dir; a cube
// or a flat piece is 0. Ships, bases and wrecks alike.
export function migrateOrient(state) {
    const grids = [...state.ships.map((s) => s.pieces), ...state.structures.map((s) => s.pieces), ...(state.wrecks ?? []).map((w) => w.pieces)];
    for (const pieces of grids)
        for (const q of pieces ?? [])
            if (!validOrient(q.orient))
                q.orient = orientOfDir(q.kind, q.dir);
}
// A home sector stored before bodies had shapes, or before orbits were spaced, takes those from a
// fresh generation of its seed.
function reshapeHome(state, sector) {
    const shaped = sector.planets.every((p) => typeof p.shape === "string");
    const spaced = sector.planets.every((p, i) => (i === 0 ? p.orbit >= sector.star.radius * K.INNER_ORBIT_STAR_RADII : p.orbit - sector.planets[i - 1].orbit >= K.ORBIT_MIN_GAP - 1));
    if (shaped && spaced)
        return;
    const fresh = generateSector(sector.seed);
    if (!shaped) {
        sector.star.shape = fresh.star.shape;
        sector.star.spin = fresh.star.spin;
        sector.planets.forEach((p, i) => { const f = fresh.planets[i] ?? fresh.planets[0]; p.shape = f.shape; p.spin = f.spin; });
    }
    if (!spaced) {
        sector.planets.forEach((p, i) => { const f = fresh.planets[i] ?? fresh.planets[fresh.planets.length - 1]; p.orbit = f.orbit; p.period = f.period; p.speed = f.speed; });
        sector.rim = { ...fresh.rim };
    }
    for (const s of state.ships) {
        if (s.sectorIndex !== state.galaxy.home)
            continue;
        const p = planetById(state, s.holding);
        if (!p)
            continue;
        const { pos, vel } = planetAt(p, state.t);
        s.x = pos.x + Math.cos(s.heading) * p.radius * K.HOLD_RADII;
        s.y = pos.y + Math.sin(s.heading) * p.radius * K.HOLD_RADII;
        s.vx = vel.x;
        s.vy = vel.y;
    }
}
// v9 to v10 (plan 13): orbits take days. A planet's new angle differs from its old one at the
// switch, so ships holding in its space (stored in sector units) move by the planet's jump;
// bases, loose ore and surfaces are stored relative to the planet and follow it unchanged.
function slowOrbits(state) {
    for (const sector of Object.values(state.sectors)) {
        const before = new Map(sector.planets.map((p) => [p.id, planetAt(p, state.t).pos]));
        timeOrbits(sector.planets);
        for (const s of state.ships) {
            const p = sector.planets.find((q) => q.id === s.holding);
            if (!p)
                continue;
            const was = before.get(p.id), { pos, vel } = planetAt(p, state.t);
            s.x += pos.x - was.x;
            s.y += pos.y - was.y;
            s.vx = vel.x;
            s.vy = vel.y;
        }
    }
}
// v4 to v5 (plan 47, Moving old worlds): inventories by kind (Ore is Regolith, a mined Lithium the
// raw Lithium ore, Scrap stays Scrap), a block on every piece (on ships the first cyan cube is the
// Cockpit and peach slopes Thrusters, each added when missing), and the blocks players already
// welded count as unlocked. Nothing is taken away, over capacity or not.
const OLD_NAMES = { Ore: "Regolith", Lithium: "Lithium ore" };
// v5 to v6: metals take plain names, the ore as "<metal> ore" and the refined metal as "<metal> ingot".
const NAMES_V6 = {
    Laterite: "Aluminum ore", Sphalerite: "Zinc ore", Malachite: "Copper ore", Wolframite: "Tungsten ore", Hematite: "Iron ore", Titanite: "Titanium ore",
    Aluminum: "Aluminum ingot", Zinc: "Zinc ingot", Copper: "Copper ingot", Tungsten: "Tungsten ingot", Iron: "Iron ingot", Titanium: "Titanium ingot", Lithium: "Lithium ingot",
};
const renamed = (n) => NAMES_V6[n] ?? n;
function renameItems(items) {
    if (!items)
        return;
    for (const [k, n] of Object.entries(items)) {
        const to = renamed(k);
        if (to !== k) {
            delete items[k];
            items[to] = (items[to] || 0) + n;
        }
    }
}
function migrateNames(state) {
    const pieces = (ps) => { for (const q of ps)
        if (q.batch)
            q.batch.out = renamed(q.batch.out); };
    for (const s of state.ships) {
        renameItems(s.items);
        if (s.figure)
            s.figure.ore = renamed(s.figure.ore);
        pieces(s.pieces);
    }
    for (const s of state.structures) {
        renameItems(s.items);
        pieces(s.pieces);
    }
    for (const o of state.ore)
        if (o.kind)
            o.kind = renamed(o.kind);
}
// v21 to v22 (plan 46): the raw once called Graphite is Coal, in every inventory, batch, figure's
// load, loose chunk and crew's firsts, so a crew is not paid a second first for it.
function migrateCoal(state) {
    const coal = (n) => (n === "Graphite" ? "Coal" : n);
    const items = (it) => { if (it && "Graphite" in it) {
        it.Coal = (it.Coal || 0) + it.Graphite;
        delete it.Graphite;
    } };
    const pieces = (ps) => { for (const q of ps)
        if (q.batch)
            q.batch.out = coal(q.batch.out); };
    for (const s of state.ships) {
        items(s.items);
        if (s.figure?.ore)
            s.figure.ore = coal(s.figure.ore);
        pieces(s.pieces);
    }
    for (const s of state.structures) {
        items(s.items);
        pieces(s.pieces);
    }
    for (const d of state.drones ?? [])
        items(d.items);
    for (const o of state.ore)
        if (o.kind)
            o.kind = coal(o.kind);
    for (const c of state.crews ?? [])
        c.firsts = c.firsts.map(coal).filter((n, i, a) => a.indexOf(n) === i);
}
// v22 to v23 (plan 36): the Orbital thruster is gone; Launch thrusters take its reach. Every
// Orbital thruster piece (on a ship, a base or a wreck) becomes Launch thrusters where it stands, and
// a crew that knew it knows Launch thrusters. Checks the pieces, not the version, so a second run
// changes nothing.
function migrateOrbital(state) {
    const fold = (ps) => { for (const q of ps ?? [])
        if (q.block === "orbitalThruster")
            q.block = "launchThruster"; };
    for (const s of state.ships)
        fold(s.pieces);
    for (const s of state.structures)
        fold(s.pieces);
    for (const w of state.wrecks ?? [])
        fold(w.pieces);
    for (const c of state.crews ?? [])
        c.known = c.known.map((b) => (b === "orbitalThruster" ? "launchThruster" : b)).filter((b, i, a) => a.indexOf(b) === i);
}
// v6 to v7 (plan 43): bases named <ship> <planet> or <ship> <planet> ORBIT take <ship> BASE names.
function migrateBaseNames(state) {
    for (const s of state.structures) {
        const p = planetById(state, s.planet);
        if (!p || (s.name !== `${s.by} ${p.name}` && s.name !== `${s.by} ${p.name} ORBIT`))
            continue;
        s.name = "";
        s.name = baseName(state, s.by);
    }
}
function migrateBlocks(state) {
    const renamed = (k) => OLD_NAMES[k] ?? k;
    for (const s of state.ships) {
        const old = s, items = {};
        for (const [k, n] of Object.entries(old.hold ?? {}))
            if (n > 0)
                addItem(items, renamed(k), n);
        if ((old.cargo ?? 0) > totalOf(items))
            addItem(items, "Regolith", old.cargo - totalOf(items));
        s.items = items;
        delete old.cargo;
        delete old.hold;
        if (s.figure)
            s.figure.ore = renamed(s.figure.ore);
        for (const q of s.pieces)
            migratePiece(q);
        const cockpit = s.pieces.find((q) => q.kind === "cube" && q.color === PIECE_COLORS[1]);
        if (cockpit)
            cockpit.block = "cockpit";
        else
            addMissing(s, "cockpit", "cube", "", [K.SHIP_CELLS / 2, K.SHIP_CELLS / 2, 1]);
        const thrusters = s.pieces.filter((q) => q.kind === "slope" && q.color === PIECE_COLORS[2]);
        for (const q of thrusters)
            q.block = "thruster";
        if (!thrusters.length)
            addMissing(s, "thruster", "slope", "W", [0, K.SHIP_CELLS / 2, 0]);
    }
    for (const s of state.structures) {
        const old = s;
        if (!s.items)
            s.items = (old.pool ?? 0) > 0 ? { Regolith: old.pool } : {};
        delete old.pool;
        for (const q of s.pieces)
            migratePiece(q);
    }
    for (const o of state.ore)
        o.kind ??= "Regolith";
    const welded = new Set();
    for (const s of state.structures)
        for (const q of s.pieces)
            if (q.welded && q.by)
                welded.add(q.block);
    for (const sh of state.ships)
        for (const q of sh.pieces)
            if (q.welded && q.by)
                welded.add(q.block);
    state.unlocked = [...welded];
}
function migratePiece(q) {
    const kind = q.kind;
    if (kind === "pad" || kind === "extractor") {
        q.block = kind;
        q.kind = "flat";
        q.dir = "";
    }
    else if (!isBlockId(q.block))
        q.block = "armor";
}
// A welded Computer for each structure lacking one: on the lowest free layer of the first welded piece's column, else the first piece's, else the grid
// centre's (a column holding a Pad or an Extractor is skipped), else the free cell nearest the centre.
function migrateCores(state) {
    for (const s of state.structures) {
        if (hasComputer(s))
            continue;
        const taken = (x, y, z) => s.pieces.some((q) => q.x === x && q.y === y && q.z === z);
        const column = (x, y) => {
            if (s.pieces.some((q) => q.x === x && q.y === y && q.kind === "flat"))
                return null;
            for (let z = 0; z < K.STRUCTURE_LAYERS; z++)
                if (!taken(x, y, z))
                    return [x, y, z];
            return null;
        };
        const first = s.pieces.find((q) => q.welded), any = s.pieces[0];
        let at = (first && column(first.x, first.y)) || (any && column(any.x, any.y)) || column(HALF, HALF);
        if (!at) {
            let bd = Infinity;
            for (let z = 0; z < K.STRUCTURE_LAYERS; z++)
                for (let y = 0; y < K.STRUCTURE_CELLS; y++)
                    for (let x = 0; x < K.STRUCTURE_CELLS; x++) {
                        const d = Math.hypot(x - HALF, y - HALF, z * 2);
                        if (!taken(x, y, z) && d < bd) {
                            bd = d;
                            at = [x, y, z];
                        }
                    }
        }
        if (at)
            s.pieces.push(computerPiece(`${s.id}-computer`, at[0], at[1], at[2], s.by));
    }
}
// v23 to v24 (plan 60): a surface base's grid grows from 12 to 28 cells a side round the same
// centre, so its corner moves 8 cells out and its pieces 8 cells in; nothing moves in the world.
function migrateShipGrids(state) {
    const d = K.SHIP_GRID_SHIFT;
    const move = (ps) => { if (Array.isArray(ps))
        for (const q of ps) {
            q.x += d;
            q.y += d;
        } };
    for (const s of state.ships ?? [])
        move(s.pieces);
    for (const w of state.wrecks ?? [])
        move(w.pieces);
}
function migrateBaseGrids(state) {
    const d = (K.SURFACE_BASE_CELLS - K.STRUCTURE_CELLS) / 2;
    for (const s of state.structures) {
        if (s.plane !== "surface")
            continue;
        s.x -= d;
        s.y -= d;
        for (const q of s.pieces) {
            q.x += d;
            q.y += d;
        }
    }
}
// A block a ship lacks goes on the free cell nearest the asked one, welded.
function addMissing(ship, block, kind, dir, [cx, cy, cz]) {
    let best = null, bd = Infinity;
    for (let z = 0; z < K.STRUCTURE_LAYERS; z++)
        for (let y = 0; y < K.SHIP_CELLS; y++)
            for (let x = 0; x < K.SHIP_CELLS; x++) {
                if (ship.pieces.some((q) => q.x === x && q.y === y && q.z === z))
                    continue;
                const d = Math.hypot(x - cx, y - cy, (z - cz) * 2);
                if (d < bd) {
                    bd = d;
                    best = [x, y, z];
                }
            }
    if (!best) {
        const q = ship.pieces.find((p) => p.block === "armor" && p.kind === kind) ?? ship.pieces.find((p) => p.block === "armor");
        if (q) {
            q.block = block;
            q.kind = kind;
            q.dir = dir;
            q.orient = orientOfDir(kind, dir);
        }
        return;
    }
    ship.pieces.push({ id: `${ship.id}-m${block}`, x: best[0], y: best[1], z: best[2], kind, dir, orient: orientOfDir(kind, dir), profile: "straight", color: block === "cockpit" ? PIECE_COLORS[1] : PIECE_COLORS[2], welded: true, by: "", block });
}
// A world stored with planet-flag extractors: each becomes an extractor piece on a base in that
// planet's orbit owned by its builder, founded for it when there is none.
function migrateExtractors(state) {
    for (const p of allPlanets(state)) {
        const flag = p.extractor;
        delete p.extractor;
        if (!flag)
            continue;
        const laid = flag.at && structureById(state, flag.at.structure)?.pieces.find((q) => q.id === flag.at.piece);
        if (laid) {
            laid.acc = flag.acc;
            continue;
        }
        if (extractorAt(state, p.id))
            continue;
        let base = state.structures.find((s) => s.plane === "space" && s.planet === p.id && s.by === flag.by);
        if (!base) {
            base = orbitBase(state, `t${state.nextId++}`, flag.by, p, p.radius * K.HOLD_RADII, 0);
            state.structures.push(base);
        }
        const at = extractorCell(state, base);
        if (at)
            base.pieces.push(extractorPiece(`${base.id}-x${state.nextId++}`, at[0], at[1], flag.by, flag.acc));
    }
}
