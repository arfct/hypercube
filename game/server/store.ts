// Where a world's state is kept in its Durable Object's storage (plan 64, rule 10). The World reads
// and writes the state only through loadWorld and saveWorld, so the layout is this file's alone.
// Today it is one value under WORLD_KEY. WorldSaver is the failure path around saveWorld: a refused
// save is caught, logged with the size it tried to write, told to the players once, and tried again
// on the next save interval. This file imports types only, so a Node test loads it with a storage
// double (scripts/save-path.mjs).
import type { WorldState } from "../sim/index.js";

export const WORLD_KEY = "world";

/** The part of DurableObjectStorage the store uses. */
export type WorldStorage = Pick<DurableObjectStorage, "get" | "put" | "delete" | "list" | "transaction">;

/** What a save wrote: the characters of JSON it came to, and how many keys. */
export type SaveReport = { bytes: number; keys: number };
/** A refused save, with the size it tried to write. */
export class SaveError extends Error {
  constructor(public bytes: number, public cause: unknown) { super(`save refused at ${bytes} bytes: ${String(cause).slice(0, 200)}`); }
}

/** The stored state, as saved: the caller upgrades and fast-forwards it. Undefined for a world never saved. */
export async function loadWorld(storage: WorldStorage): Promise<WorldState | undefined> {
  return storage.get<WorldState>(WORLD_KEY);
}

/** Writes the state. Throws SaveError when the storage refuses. */
export async function saveWorld(storage: WorldStorage, state: WorldState): Promise<SaveReport> {
  const bytes = JSON.stringify(state).length;
  try { await storage.put(WORLD_KEY, state); } catch (e) { throw new SaveError(bytes, e); }
  return { bytes, keys: 1 };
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
  /** What the last good save wrote, and when. */
  bytes = 0;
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
      this.bytes = r.bytes; this.savedAt = now;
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
      report(JSON.stringify({ evt: "save-failed", world: this.host.name(), bytes, failed: this.failed, error: String(e instanceof SaveError ? e.cause : e).slice(0, 200) }));
      if (!this.failing) { this.failing = true; this.host.tell(SAVE_FAILED_LINE); }
      return false;
    }
  }
}
