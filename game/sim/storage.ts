// How a world is laid out at rest (plan 64, workstream C). Everything that grows with the faces a
// crew has been on (the ground left in each field, the cleared cells, the samples taken and the
// fog, which is a bitset per crew per face) lives in state.surfaces, so a world stored as one value
// grew past the store's limit per value by exploring. At rest the state is the world value, which
// is everything except surfaces, and one value per surface under its own key. splitState and
// joinState are pure and inverse, so a Node test runs them (scripts/store-path.mjs); the server's
// store (server/store.ts) writes only the values whose text changed since the last save. The wire
// format and the state's version are the same as before.
import type { WorldState, SurfaceState } from "./world.js";

/** The key the world value is stored under. */
export const WORLD_KEY = "world";
/** A surface's key at rest is this and its key in state.surfaces (`<body id>:f<face>`). */
export const SURFACE_PREFIX = "surface:";

/** The state without its surfaces: what WORLD_KEY holds. */
export type WorldValue = Omit<WorldState, "surfaces">;
/** A world at rest: the world value, and each surface under its storage key. */
export type SplitWorld = { world: WorldValue; surfaces: Record<string, SurfaceState> };

export const surfaceStorageKey = (key: string): string => SURFACE_PREFIX + key;

/** The state as it is stored. Shallow: the parts are the state's own objects, not copies. */
export function splitState(state: WorldState): SplitWorld {
  const { surfaces, ...world } = state;
  const out: Record<string, SurfaceState> = {};
  for (const [key, st] of Object.entries(surfaces ?? {})) out[surfaceStorageKey(key)] = st;
  return { world, surfaces: out };
}

/** The state from its stored parts. Surfaces come back in key order, whatever order they were read in. */
export function joinState(world: WorldValue, surfaces: Record<string, SurfaceState> | Map<string, SurfaceState>): WorldState {
  const entries = surfaces instanceof Map ? [...surfaces] : Object.entries(surfaces);
  const joined: Record<string, SurfaceState> = {};
  for (const [k, st] of entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) if (k.startsWith(SURFACE_PREFIX)) joined[k.slice(SURFACE_PREFIX.length)] = st;
  return { ...world, surfaces: joined } as WorldState;
}

/** True for a world value stored before the split: it still carries its surfaces. */
export function isOneValue(stored: unknown): stored is WorldState {
  return !!stored && typeof stored === "object" && "surfaces" in stored;
}
