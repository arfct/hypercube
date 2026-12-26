// The boundary every inbound message crosses before the sim sees it (plan 64, workstream B): a
// frame is checked for size before it is parsed, then one pure function per message type checks
// the type of each field and returns a copy holding only the fields the sim reads. A field of the
// wrong type fails the whole message, which the caller answers BAD MESSAGE and which changes
// nothing. Fields are optional here: a missing one is the sim's to refuse, with the game's reason.
// The socket (server/index.ts) and the agent tools (sim/agent.ts) both go through it.
import { act } from "./world.js";
/** A world's name, on every route that reaches a world: the page, the socket and an agent's tool call. */
export const WORLD_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;
export const validWorldName = (name) => typeof name === "string" && WORLD_NAME_RE.test(name);
/** The longest frame parsed, in characters. The largest the client sends is a placed piece, about 250. */
export const MAX_MESSAGE_CHARS = 4096;
export const BAD_MESSAGE = "BAD MESSAGE";
const DEFAULT_STRING_MAX = 80;
const S = (max = DEFAULT_STRING_MAX) => ({ kinds: ["string"], max });
const N = { kinds: ["number"] }, B = { kinds: ["boolean"] };
const or = (f, ...kinds) => ({ ...f, kinds: [...f.kinds, ...kinds] });
const obj = (shape) => ({ kinds: [], shape });
const ID = S(40);
// What each message may carry. A number is finite (JSON reads 1e999 as Infinity); a string is at
// most its field's length; an object appears only where the sim reads one (a piece, a drone's order).
const SHAPES = {
    // the socket's own
    hello: { name: S() },
    handle: {},
    ping: { c: N },
    console: { line: S(MAX_MESSAGE_CHARS) },
    say: { text: S(MAX_MESSAGE_CHARS) },
    mark: { kind: S(), id: ID },
    invite: { structure: ID, renew: B },
    invitecheck: { code: S() },
    join: { code: S() },
    // the ship's (ShipMessage, sim/world.ts)
    order: { kind: S(), target: or(S(), "null"), field: or(N, "null"), face: or(N, "null"), x: or(N, "null"), y: or(N, "null"), land: or(S(), "null"), queue: B },
    pilot: { on: B, turn: N, thrust: N, aim: or(N, "null"), scoop: B, damping: B, fast: B, stop: B },
    pose: { x: N, y: N, vx: N, vy: N, heading: N, sector: N, surface: or(S(), "null"), face: or(N, "null"), brad: N, speed: N, turnTicks: N },
    land: { on: B, target: or(S(), "null"), face: or(N, "null") },
    dock: {}, undock: {}, found: {}, extractor: {}, abandon: {}, unstuck: {},
    boost: { on: B },
    mode: { mode: S() },
    cross: { edge: N },
    figure: { field: N },
    clear: { x: N, y: N },
    sample: { x: N, y: N },
    place: { structure: ID, piece: obj({ id: ID, x: N, y: N, z: N, kind: S(), dir: S(), orient: N, profile: S(), color: S(), block: S() }) },
    remove: { structure: ID, id: ID, delay: N },
    weld: { structure: ID, id: ID },
    repair: { structure: ID, id: ID },
    recover: { id: ID },
    salvage: { id: ID },
    pause: { structure: ID, id: ID, on: B },
    disassemble: { structure: ID },
    recipe: { structure: ID, id: ID, recipe: S(), on: B },
    turn: { structure: ID, id: ID, quarters: N, orient: N },
    recolor: { structure: ID, id: ID, color: S() },
    transfer: { structure: ID, item: S(), n: or(N, "string"), to: S() },
    jettison: { item: S(), n: or(N, "string") },
    unloadall: { structure: ID },
    process: { structure: ID, item: S(), on: B },
    loadfor: { structure: ID, block: S(), n: N },
    access: { structure: ID, member: ID, role: or(S(), "null") },
    open: { structure: ID, on: B },
    rename: { structure: ID, name: S() },
    trade: { row: N },
    job: { id: ID },
    learn: { block: S() },
    scan: { item: S() },
    crewname: { text: S() },
    drone: { op: S(), structure: ID },
    standing: { drone: ID, order: obj({ from: or(S(), "null"), to: or(S(), "null"), item: or(S(), "null"), threshold: or(N, "string", "null"), standing: or(B, "null") }), cancel: B, run: B },
};
/** The types act() takes; the others are the socket's own (hello, ping, the chat, the console). */
const SOCKET_ONLY = new Set(["hello", "handle", "ping", "console", "say", "mark", "invite", "invitecheck", "join"]);
export const SHIP_MESSAGE_TYPES = new Set(Object.keys(SHAPES).filter((t) => !SOCKET_ONLY.has(t)));
const isPlain = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function fieldOk(f, v) {
    if (v === null)
        return f.kinds.includes("null");
    if (typeof v === "string")
        return f.kinds.includes("string") && v.length <= (f.max ?? DEFAULT_STRING_MAX);
    if (typeof v === "number")
        return f.kinds.includes("number") && Number.isFinite(v);
    if (typeof v === "boolean")
        return f.kinds.includes("boolean");
    return false;
}
// A copy with only the shape's fields, or null when one is of the wrong type.
function clean(shape, raw) {
    const out = {};
    for (const k of Object.keys(shape)) {
        if (!own(raw, k) || raw[k] === undefined)
            continue;
        const f = shape[k], v = raw[k];
        if (f.shape) {
            if (!isPlain(v))
                return null;
            const inner = clean(f.shape, v);
            if (!inner)
                return null;
            out[k] = inner;
        }
        else if (fieldOk(f, v))
            out[k] = v;
        else
            return null;
    }
    return out;
}
/** One pure function per message type: the message with only its known fields, or null when a field has the wrong type. */
export const INBOUND = Object.fromEntries(Object.entries(SHAPES).map(([type, shape]) => [type, (raw) => { const c = clean(shape, raw); return c ? { ...c, type } : null; }]));
/** A parsed value as a message the server may act on, or null. */
export function checkInbound(raw) {
    if (!isPlain(raw) || typeof raw.type !== "string" || !own(INBOUND, raw.type))
        return null;
    return INBOUND[raw.type](raw);
}
/** A socket frame as a message: its size checked before it is parsed, then its fields. Never throws. */
export function parseInbound(frame) {
    if (typeof frame !== "string" || frame.length > MAX_MESSAGE_CHARS)
        return null;
    let raw;
    try {
        raw = JSON.parse(frame);
    }
    catch {
        return null;
    }
    return checkInbound(raw);
}
/** act() behind the boundary: BAD MESSAGE for a message that fails the check, and for one the sim throws on. Never throws. */
export function actChecked(state, ship, raw) {
    const msg = checkInbound(raw);
    if (!msg || !SHIP_MESSAGE_TYPES.has(msg.type))
        return BAD_MESSAGE;
    try {
        return act(state, ship, msg);
    }
    catch {
        return BAD_MESSAGE;
    }
}
/** An agent tool's arguments: a flat object of at most 16 strings (each at most a frame's length), finite numbers, booleans and nulls, or null. */
export const TOOL_ARG_MAX = 16, TOOL_STRING_MAX = MAX_MESSAGE_CHARS;
export function checkToolArgs(raw) {
    if (raw === undefined || raw === null)
        return {};
    if (!isPlain(raw))
        return null;
    const keys = Object.keys(raw);
    if (keys.length > TOOL_ARG_MAX)
        return null;
    const out = {};
    for (const k of keys) {
        const v = raw[k];
        if (v === undefined)
            continue;
        if (v === null || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= TOOL_STRING_MAX))
            out[k] = v;
        else
            return null;
    }
    return out;
}
