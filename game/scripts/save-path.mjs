// The save's failure path headless (plan 64, workstream B, rule 10): server/store.ts against a
// storage double that refuses. A refused save is caught, logged with the size it tried to write,
// told to the players once, and the next save succeeds and says so.
// Usage: node scripts/save-path.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { createWorld, spawnShip } from "../client/sim/index.js";

let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };

// server/store.ts imports types only, so its JavaScript stands alone.
const dir = mkdtempSync(join(tmpdir(), "exo-store-"));
const js = ts.transpileModule(readFileSync(new URL("../server/store.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
writeFileSync(join(dir, "store.mjs"), js);
const { loadWorld, saveWorld, WorldSaver, SaveError, WORLD_KEY, SAVE_FAILED_LINE, SAVE_RECOVERED_LINE } = await import(pathToFileURL(join(dir, "store.mjs")).href);
rmSync(dir, { recursive: true, force: true });

// A storage double: a map, which refuses every put while `refuse` is set, and any value over `limit`.
function storage({ limit = Infinity } = {}) {
  const map = new Map(), s = {
    refuse: null, puts: 0, map,
    async get(k) { const v = map.get(k); return v === undefined ? undefined : JSON.parse(v); },
    async put(k, v) {
      s.puts++;
      if (s.refuse) throw new Error(s.refuse);
      const text = JSON.stringify(v);
      if (text.length > limit) throw new Error(`value of ${text.length} bytes is over the limit of ${limit}`);
      map.set(k, text);
    },
    async delete(k) { return map.delete(k); },
    async list() { return new Map([...map].map(([k, v]) => [k, JSON.parse(v)])); },
    async transaction(fn) { return fn(s); },
  };
  return s;
}

const state = createWorld("save", 1000);
spawnShip(state, "ALPHA");
state.savedAt = 1000;
const size = JSON.stringify(state).length;

{
  const st = storage();
  check("a world never saved loads as undefined", (await loadWorld(st)) === undefined);
  const r = await saveWorld(st, state);
  check("saveWorld reports what it wrote", r.keys === 1 && Math.abs(r.bytes - size) < 64 && st.map.has(WORLD_KEY), JSON.stringify(r));
  check("loadWorld returns the state as saved", JSON.stringify(await loadWorld(st)) === JSON.stringify(state));
  st.refuse = "disk full";
  let err = null;
  try { await saveWorld(st, state); } catch (e) { err = e; }
  check("saveWorld throws SaveError with the size it tried", err instanceof SaveError && Math.abs(err.bytes - size) < 64 && /disk full/.test(err.message), err?.message);
}

{
  const st = storage(), told = [], reported = [];
  let now = 5000;
  const saver = new WorldSaver({ name: () => "save", storage: st, tell: (line) => told.push(line), report: (line) => reported.push(JSON.parse(line)), now: () => now });
  check("a good save stores the world and stamps it", (await saver.save(state)) === true && state.savedAt === 5000 && saver.bytes > 0 && saver.failed === 0 && told.length === 0 && reported.length === 0);

  st.refuse = "storage refused"; now = 10_000;
  let threw = false, ok = null;
  try { ok = await saver.save(state); } catch { threw = true; }
  check("a refused save does not throw and answers false", !threw && ok === false);
  check("it is logged with the size it tried to write", reported.length === 1 && reported[0].evt === "save-failed" && reported[0].world === "save" && Math.abs(reported[0].bytes - size) < 64 && /storage refused/.test(reported[0].error), JSON.stringify(reported[0]));
  check("the players are told once", told.length === 1 && told[0] === SAVE_FAILED_LINE, told.join(" | "));
  check("the state keeps the time of its last good save, so a restart fast-forwards from it", state.savedAt === 5000 && (await loadWorld(st)).savedAt === 5000 && saver.failing && saver.failed === 1);

  now = 15_000;
  check("a second refusal is logged and counted, and not told again", (await saver.save(state)) === false && reported.length === 2 && reported[1].failed === 2 && told.length === 1);

  st.refuse = null; now = 20_000;
  check("the next save succeeds", (await saver.save(state)) === true && state.savedAt === 20_000 && (await loadWorld(st)).savedAt === 20_000 && !saver.failing);
  check("and the log and the players hear it", reported.length === 3 && reported[2].evt === "save-recovered" && told.length === 2 && told[1] === SAVE_RECOVERED_LINE, JSON.stringify(reported[2]));
  now = 25_000;
  check("a save after that is quiet", (await saver.save(state)) === true && reported.length === 3 && told.length === 2);
}

{
  // A value over the store's limit is one way a save is refused (the evaluation's SRV-1).
  const st = storage({ limit: 2000 }), reported = [], told = [];
  const saver = new WorldSaver({ name: () => "big", storage: st, tell: (l) => told.push(l), report: (l) => reported.push(JSON.parse(l)) });
  check("a value over the store's limit is refused, logged with its size, and told", (await saver.save(state)) === false && reported[0]?.bytes > 2000 && told[0] === SAVE_FAILED_LINE);
  // Two saves at once are one write.
  const st2 = storage(), saver2 = new WorldSaver({ name: () => "two", storage: st2, tell() {}, report() {} });
  const [a, b] = await Promise.all([saver2.save(state), saver2.save(state)]);
  check("two saves asked for at once are one write", a && b && st2.puts === 1, String(st2.puts));
}

console.log(failures ? `save-path: ${failures} FAILED` : "save-path: all passed");
process.exit(failures ? 1 : 0);
