/** The key the world value is stored under. */
export const WORLD_KEY = "world";
/** A surface's key at rest is this and its key in state.surfaces (`<body id>:f<face>`). */
export const SURFACE_PREFIX = "surface:";
export const surfaceStorageKey = (key) => SURFACE_PREFIX + key;
/** The state as it is stored. Shallow: the parts are the state's own objects, not copies. */
export function splitState(state) {
    const { surfaces, ...world } = state;
    const out = {};
    for (const [key, st] of Object.entries(surfaces ?? {}))
        out[surfaceStorageKey(key)] = st;
    return { world, surfaces: out };
}
/** The state from its stored parts. Surfaces come back in key order, whatever order they were read in. */
export function joinState(world, surfaces) {
    const entries = surfaces instanceof Map ? [...surfaces] : Object.entries(surfaces);
    const joined = {};
    for (const [k, st] of entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)))
        if (k.startsWith(SURFACE_PREFIX))
            joined[k.slice(SURFACE_PREFIX.length)] = st;
    return { ...world, surfaces: joined };
}
/** True for a world value stored before the split: it still carries its surfaces. */
export function isOneValue(stored) {
    return !!stored && typeof stored === "object" && "surfaces" in stored;
}
