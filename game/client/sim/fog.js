// Fog of war on a surface (plan 54): what a crew has seen of each surface. Crews overlap (a ship is
// crew on every structure whose access names it, plan 23), so each ship keeps the cells it has seen
// as a bitset in state.surfaces[key].revealed[shipId] (base64, one bit per cell of the layout's
// square), and a ship sees what it and its crewmates have seen. A ship reveals a circle of 16 cells round it, its builder 6, a base its own
// grid plus 16; seen ground stays seen. The client draws the fog (plan 54, Decided 3).
import * as K from "./constants.js";
export const SHIP_SIGHT = 16, FIGURE_SIGHT = 6, BASE_SIGHT = 16;
export function fogOwner(_state, ship) { return ship.crew?.crewId ?? "unknown"; }
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function encodeBits(b) {
    let s = "";
    for (let i = 0; i < b.length; i += 3) {
        const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
        s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=");
    }
    return s;
}
// The union of revealed bitsets (the v21 migration folds every ship's onto its crew).
export function unionRevealed(all) {
    const bytes = Math.max(...all.map((s) => Math.floor(s.length * 3 / 4) - (s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0)));
    const out = new Uint8Array(bytes);
    for (const s of all) {
        const b = decodeBits(s, bytes);
        for (let i = 0; i < bytes; i++)
            out[i] |= b[i];
    }
    return encodeBits(out);
}
export function decodeBits(s, bytes) {
    const b = new Uint8Array(bytes);
    let j = 0;
    for (let i = 0; i < s.length && j < bytes; i += 4) {
        const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((B64.indexOf(s[i + 2]) & 63) << 6) | (B64.indexOf(s[i + 3]) & 63);
        b[j++] = (n >> 16) & 255;
        if (j < bytes && s[i + 2] !== "=")
            b[j++] = (n >> 8) & 255;
        if (j < bytes && s[i + 3] !== "=")
            b[j++] = n & 255;
    }
    return b;
}
const bytesFor = (side) => Math.ceil((side * side) / 8);
const open = new WeakMap();
function bitsOf(state, key, crew, side) {
    let m = open.get(state);
    if (!m)
        open.set(state, (m = new Map()));
    const id = `${key}|${crew}`;
    let o = m.get(id);
    if (!o || o.side !== side) {
        const s = state.surfaces[key]?.revealed?.[crew];
        o = { bits: s ? decodeBits(s, bytesFor(side)) : new Uint8Array(bytesFor(side)), side, dirty: false };
        m.set(id, o);
    }
    return o;
}
// Reveal the cells whose centres are within r of (cx, cy), in cells.
export function revealCircle(state, key, crew, side, cx, cy, r) {
    const o = bitsOf(state, key, crew, side);
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(side - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(side - 1, Math.ceil(cx + r)); x++) {
            if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r)
                continue;
            const i = y * side + x;
            if (!(o.bits[i >> 3] & (1 << (i & 7)))) {
                o.bits[i >> 3] |= 1 << (i & 7);
                o.dirty = true;
            }
        }
    // Written straight back: a reveal happens only when a sighted thing enters a new cell.
    if (o.dirty && state.surfaces[key]) {
        (state.surfaces[key].revealed ??= {})[crew] = encodeBits(o.bits);
        o.dirty = false;
    }
}
// Write every changed bitset back into the state (called at the end of a tick and before a save).
export function flushFog(state) {
    const m = open.get(state);
    if (!m)
        return;
    for (const [id, o] of m) {
        if (!o.dirty)
            continue;
        const [key, crew] = id.split("|");
        const st = state.surfaces[key];
        if (!st)
            continue;
        (st.revealed ??= {})[crew] = encodeBits(o.bits);
        o.dirty = false;
    }
}
// Has the ship's crew seen cell (x, y)? Revealed cells are kept per crew (plan 57).
export function isRevealed(state, ship, key, side, x, y) {
    if (x < 0 || y < 0 || x >= side || y >= side)
        return false;
    const i = y * side + x, seen = (id) => { const st = state.surfaces[key]?.revealed?.[id]; const o = st || open.get(state)?.has(`${key}|${id}`) ? bitsOf(state, key, id, side) : null; return !!o && !!(o.bits[i >> 3] & (1 << (i & 7))); };
    return seen(fogOwner(state, ship));
}
// The cells of a surface the viewing ship's crew has seen, base64: what the state message carries
// for the surface the viewer is on.
export function revealedFor(state, ship, key, side) {
    flushFog(state);
    const out = new Uint8Array(bytesFor(side)), all = state.surfaces[key]?.revealed ?? {};
    const s = all[fogOwner(state, ship)];
    if (s) {
        const b = decodeBits(s, out.length);
        for (let i = 0; i < out.length; i++)
            out[i] |= b[i];
    }
    return encodeBits(out);
}
// The sight rules each tick for a ship on a surface: itself and its builder (plan 54), revealed
// again only when one of them has entered a new cell since the last reveal.
const lastCell = new WeakMap();
export function revealAround(state, ship, key, side) {
    const crew = fogOwner(state, ship), c = (v) => v / K.CELL_UNITS, f = ship.figure;
    const at = `${key}:${Math.floor(c(ship.x))},${Math.floor(c(ship.y))}:${f ? `${Math.floor(c(f.x))},${Math.floor(c(f.y))}` : ""}`;
    if (lastCell.get(ship) === at && state.surfaces[key]?.revealed?.[crew])
        return;
    lastCell.set(ship, at);
    // From the centre of the cell entered, not the point within it: lastCell is not saved, so a world
    // loaded again reveals once more from wherever the ship then is, and must reveal the same cells
    // (plan 64, scripts/determinism-path.mjs).
    const mid = (v) => Math.floor(c(v)) + 0.5;
    revealCircle(state, key, crew, side, mid(ship.x), mid(ship.y), SHIP_SIGHT);
    if (f)
        revealCircle(state, key, crew, side, mid(f.x), mid(f.y), FIGURE_SIGHT);
}
// A base reveals its grid plus BASE_SIGHT to its owner's crew when founded (plan 54).
export function revealBase(state, ship, key, side, x, y) {
    const n = K.SURFACE_BASE_CELLS;
    revealCircle(state, key, fogOwner(state, ship), side, x + n / 2, y + n / 2, K.BASE_RADIUS_CELLS[K.BASE_RADIUS_CELLS.length - 1] + BASE_SIGHT);
}
