// Disassembling a base (#184): its crew takes the whole base apart into the ship's cargo. Every
// piece comes off, the Computer last; a welded piece returns its block's whole cost (a frame and a
// loaner's piece nothing), then the base's pool follows. What the cargo has no room for is left
// loose at the site: on a surface a cache (a wreck with no pieces, salvaged like one), in space
// chunks of loose ore the ship or a drone scoops (at most LOOSE_MAX; the rest is lost). Then the
// structure itself is gone.
import * as K from "./constants.js";
import { blockOf } from "./catalog.js";
import { addItem, takeItem, totalOf } from "./economy.js";
import { mayTake } from "./access.js";
import { isNpcBase } from "./npc.js";
import { isBaseCore } from "./cores.js";
import { wrecksOf } from "./wreck.js";
import { log, cargoRoom, planetById, structureById, nearStructure, dockedStructure, baseCentre, structureOrigin, gridCells } from "./world.js";
import { planetAt } from "./universe.js";
const up = (s) => s.toUpperCase();
export function canDisassemble(state, ship, s) {
    if (!s)
        return "NO SUCH BASE";
    if (ship.warp)
        return "IN THE LANE";
    if (isNpcBase(s))
        return `${up(s.name)} IS NOT YOURS TO TAKE APART`;
    if (dockedStructure(state, ship) !== s && !nearStructure(state, ship, s))
        return `${up(s.name)} IS OUT OF REACH`;
    if (!mayTake(s, ship))
        return `ONLY ${up(s.name)}'S CREW TAKE IT APART`;
    return null;
}
// What a base gives back, in order: every piece's cost (Computers last), then the pool.
export function disassemblyYield(s) {
    const out = {}, order = [...s.pieces.filter((q) => !isBaseCore(q.block)), ...s.pieces.filter((q) => isBaseCore(q.block))];
    for (const q of order)
        if (q.welded && !q.lent)
            for (const [k, n] of Object.entries(blockOf(q.block).cost))
                addItem(out, k, n);
    for (const [k, n] of Object.entries(s.items))
        if (n > 0)
            addItem(out, k, n);
    return out;
}
export function disassemble(state, ship, id) {
    const s = structureById(state, id), why = canDisassemble(state, ship, s);
    if (why)
        return why;
    const base = s, loose = {};
    let taken = 0;
    // Piece by piece, the Computer last, each cost into the cargo as far as it has room.
    const order = [...base.pieces.filter((q) => !isBaseCore(q.block)), ...base.pieces.filter((q) => isBaseCore(q.block))];
    const take = (k, n) => { const c = Math.min(n, Math.max(0, cargoRoom(ship))); if (c > 0) {
        addItem(ship.items, k, c);
        taken += c;
    } if (n - c > 0)
        addItem(loose, k, n - c); };
    for (const q of order) {
        base.pieces.splice(base.pieces.indexOf(q), 1);
        if (q.welded && !q.lent)
            for (const [k, n] of Object.entries(blockOf(q.block).cost))
                take(k, n);
    }
    for (const [k, n] of Object.entries(base.items))
        if (n > 0) {
            take(k, n);
            takeItem(base.items, k, n);
        }
    const [left, lost] = leaveLoose(state, ship, base, loose);
    // The structure goes, with its drones; ships on its pads are set free.
    state.structures.splice(state.structures.indexOf(base), 1);
    if (state.drones)
        state.drones = state.drones.filter((d) => d.base !== base.id);
    for (const sh of state.ships)
        if (sh.pad?.structure === base.id)
            sh.pad = null;
    log(state, `${ship.name} took ${base.name} apart: ${taken} into the cargo${left ? `, ${left} left loose` : ""}${lost ? `, ${lost} lost` : ""}`);
    return null;
}
// The overflow at the site: a cache on a surface; in space loose ore chunks, one per unit, at most
// LOOSE_MAX of them (past that it is lost, and the log says so). Returns [left, lost].
export const LOOSE_MAX = 10 * K.ORE_CHUNK_CAP;
function leaveLoose(state, ship, s, loose) {
    const n = totalOf(loose);
    if (n <= 0)
        return [0, 0];
    if (s.plane === "surface") {
        const [cx, cy] = baseCentre(s);
        wrecksOf(state).push({ id: `w${state.nextId++}`, owner: ship.name, sectorIndex: ship.sectorIndex, surface: s.planet, face: s.face, x: cx * K.CELL_UNITS, y: cy * K.CELL_UNITS, pieces: [], items: loose, at: state.t });
        return [n, 0];
    }
    const p = planetById(state, s.planet);
    if (!p)
        return [0, n];
    const { pos } = planetAt(p, state.t), o = structureOrigin(state, s), h = (K.SPACE_CELL_UNITS * gridCells(s)) / 2;
    const a = Math.atan2(o.y + h - pos.y, o.x + h - pos.x), r0 = Math.hypot(o.x + h - pos.x, o.y + h - pos.y);
    let left = 0;
    for (const [k, c] of Object.entries(loose))
        for (let j = 0; j < c && left < LOOSE_MAX; j++, left++)
            state.ore.push({ id: `o${state.nextId++}`, planet: p.id, angle: a + ((left % 12) - 5.5) * 0.002, r0: r0 + Math.floor(left / 12) * K.SCOOP_RADIUS * 0.3, born: state.t, kind: k });
    return [left, n - left];
}
