// Where a world's state is kept in its Durable Object's storage (plan 64, rule 10 and workstream C).
// The World reads and writes the state only through loadWorld and saveWorld, so the layout is this
// file's alone: the world value under WORLD_KEY holds everything except the surfaces, and each
// surface (one face of a body: its fields, cleared cells, samples and every crew's fog) is a value
// of its own under SURFACE_PREFIX and its key (sim/storage.ts). No value grows with the faces a
// crew has been on, so exploring cannot take a value to the store's limit. A save writes the world
// value and the surfaces that changed since the last one, in one transaction: the stored world is
// the last save or this one, never part of each. A world stored as one value is split in place when
// it is loaded. WorldSaver is the failure path around saveWorld: a refused save is caught, logged
// with the size it tried to write, told to the players once, and tried again on the next save
// interval. A Node test loads this file with a storage double (scripts/save-path.mjs, store-path.mjs).
import type { WorldState, SurfaceState } from "../sim/index.js";
import { splitState, joinState, isOneValue, WORLD_KEY, SURFACE_PREFIX, type WorldValue } from "../sim/storage.js";

export { WORLD_KEY, SURFACE_PREFIX };

/** The part of DurableObjectStorage the store uses. */
export type WorldStorage = Pick<DurableObjectStorage, "get" | "put" | "delete" | "list" | "transaction">;

/**
 * What a save left in the store and what it wrote: bytes is every value of the world together,
 * largest the biggest single value, written and keys what this save put. All in characters of JSON.
 */
export type SaveReport = { bytes: number; keys: number; written: number; largest: number };
/** A refused save, with the size it tried to write and the largest single value in it. */
export class SaveError extends Error {
  constructor(public bytes: number, public cause: unknown, public largest = bytes) { super(`save refused at ${bytes} bytes: ${String(cause).slice(0, 200)}`); }
}

// What each storage holds of a world's surfaces, as the store last read or wrote it: a fingerprint
// of each surface's text, by storage key. A save compares against it to write only what changed.
// Kept per storage object in memory, so it lasts as long as the Durable Object does.
const kept = new WeakMap<object, Map<string, string>>();
// The text's length and two 32-bit hashes of it (FNV-1a and a multiply-xor): a changed surface that
// kept all three would go unsaved, at odds of one in 2^64 a comparison.
function fingerprint(text: string): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b + c, 0x85ebca6b) ^ (b >>> 15);
  }
  return `${text.length}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;
}

/**
 * The stored state, as saved: the caller upgrades and fast-forwards it. Undefined for a world never
 * saved. A world stored as one value is split here, once: its surfaces are written under their own
 * keys and the world value without them, in one transaction. If that write is refused the state is
 * still returned whole, and the next save makes the same split.
 */
export async function loadWorld(storage: WorldStorage, report: (line: string) => void = (line) => console.log(line)): Promise<WorldState | undefined> {
  const read = await storage.transaction(async (txn) => {
    const stored = await txn.get<WorldValue | WorldState>(WORLD_KEY);
    if (stored === undefined || isOneValue(stored)) return { stored, surfaces: null };
    return { stored, surfaces: await txn.list<SurfaceState>({ prefix: SURFACE_PREFIX }) };
  });
  if (read.stored === undefined) { kept.set(storage, new Map()); return undefined; }
  if (read.surfaces) {
    const prints = new Map<string, string>();
    for (const [k, st] of read.surfaces) prints.set(k, fingerprint(JSON.stringify(st)));
    kept.set(storage, prints);
    return joinState(read.stored as WorldValue, read.surfaces);
  }
  // One value, from before the split.
  const state = read.stored as WorldState;
  kept.set(storage, new Map());
  try {
    const r = await saveWorld(storage, state);
    report(JSON.stringify({ evt: "world-split", surfaces: r.keys - 1, bytes: r.bytes, largest: r.largest }));
  } catch (e) {
    report(JSON.stringify({ evt: "world-split-failed", bytes: e instanceof SaveError ? e.bytes : 0, error: String(e instanceof SaveError ? e.cause : e).slice(0, 200) }));
  }
  return state;
}

/**
 * Writes the state: the world value, and each surface whose text differs from what the store holds.
 * Surfaces the state no longer has are deleted. One transaction, so a save that fails part way
 * leaves the store as it was. Throws SaveError when the storage refuses.
 */
export async function saveWorld(storage: WorldStorage, state: WorldState): Promise<SaveReport> {
  const { world, surfaces } = splitState(state);
  const known = kept.get(storage);
  const worldText = JSON.stringify(world);
  let bytes = worldText.length, written = worldText.length, largest = worldText.length;
  const prints = new Map<string, string>(), puts: [string, unknown][] = [];
  for (const [k, st] of Object.entries(surfaces)) {
    const text = JSON.stringify(st), print = fingerprint(text);
    prints.set(k, print);
    bytes += text.length;
    if (text.length > largest) largest = text.length;
    if (known?.get(k) === print) continue;
    puts.push([k, st]);
    written += text.length;
  }
  puts.push([WORLD_KEY, world]);
  try {
    await storage.transaction(async (txn) => {
      // With nothing remembered for this storage (a save with no load before it), what is there is read.
      const have = known ? [...known.keys()] : [...(await txn.list({ prefix: SURFACE_PREFIX })).keys()];
      for (const [k, v] of puts) await txn.put(k, v);
      for (const k of have) if (!prints.has(k)) await txn.delete(k);
    });
  } catch (e) { throw new SaveError(written, e, largest); }
  kept.set(storage, prints);
  return { bytes, keys: puts.length, written, largest };
}

export type SaverHost = {
  /** The world's name, read when a line is written. */
  name(): string;
  storage: WorldStorage;
  /** A line for the connected players (the world's log). */
  tell(line: string): void;
  /** A line for the operator's log; console.log by default. */
  report?(line: string): void;
  now?(): number;
};

export const SAVE_FAILED_LINE = "SAVE FAILED: THE WORLD IS NOT BEING STORED. PROGRESS FROM NOW MAY BE LOST", SAVE_RECOVERED_LINE = "THE WORLD IS BEING STORED AGAIN";

export class WorldSaver {
  /** Saves refused since this object started. */
  failed = 0;
  /** The last save was refused; the next one is the retry. */
  failing = false;
  /** What the last good save left in the store (every value together, and the largest one), and when. */
  bytes = 0;
  largest = 0;
  savedAt = 0;
  private inFlight: Promise<boolean> | null = null;
  constructor(private host: SaverHost) {}

  /** Saves the state; true when it was stored. Never throws. One save runs at a time. */
  save(state: WorldState): Promise<boolean> {
    this.inFlight ??= this.run(state).finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  private async run(state: WorldState): Promise<boolean> {
    const report = this.host.report ?? ((line: string) => console.log(line));
    const now = (this.host.now ?? Date.now)(), before = state.savedAt;
    state.savedAt = now;
    try {
      const r = await saveWorld(this.host.storage, state);
      this.bytes = r.bytes; this.largest = r.largest; this.savedAt = now;
      if (this.failing) {
        this.failing = false;
        report(JSON.stringify({ evt: "save-recovered", world: this.host.name(), bytes: r.bytes, failed: this.failed }));
        this.host.tell(SAVE_RECOVERED_LINE);
      }
      return true;
    } catch (e) {
      // The stored copy still carries the old time, so a restart fast-forwards from there.
      state.savedAt = before;
      this.failed++;
      const bytes = e instanceof SaveError ? e.bytes : 0;
      report(JSON.stringify({ evt: "save-failed", world: this.host.name(), bytes, largest: e instanceof SaveError ? e.largest : 0, failed: this.failed, error: String(e instanceof SaveError ? e.cause : e).slice(0, 200) }));
      if (!this.failing) { this.failing = true; this.host.tell(SAVE_FAILED_LINE); }
      return false;
    }
  }
}
