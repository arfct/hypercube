// For the tests of server/store.ts (save-path.mjs, store-path.mjs, upgrade-path.mjs): the store's
// JavaScript loaded in Node, and a double of the Durable Object storage it writes to.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

/** What Cloudflare documents for a SQLite-backed object: key and value together, 2 MiB. Not enforced by the local runtime. */
export const VALUE_LIMIT = 2 * 1024 * 1024;

/** server/store.ts as a module. Its one runtime import, the sim's storage layout, is pointed at the built sim. */
export async function loadStore() {
  const source = readFileSync(new URL("../../server/store.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\.\/sim\/storage\.js"/, `from ${JSON.stringify(new URL("../../client/sim/storage.js", import.meta.url).href)}`);
  const dir = mkdtempSync(join(tmpdir(), "exo-store-"));
  try {
    writeFileSync(join(dir, "store.mjs"), js);
    return await import(pathToFileURL(join(dir, "store.mjs")).href);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/**
 * A storage double: a map of key to the value's JSON text. A transaction works on a copy and
 * replaces the map only when its closure returns, as the real one commits or rolls back.
 *   limit      a put whose key and text together are over it is refused
 *   refuse     while set (a string), every put is refused with it
 *   crashAfter while set (a number), the put after that many in one transaction throws
 * puts counts every put asked for; written lists the keys of the last committed transaction.
 */
export function storage({ limit = Infinity } = {}) {
  const ops = (map, counter) => ({
    async get(k) { const v = map.get(k); return v === undefined ? undefined : JSON.parse(v); },
    async put(k, v) {
      s.puts++;
      if (s.refuse) throw new Error(s.refuse);
      if (typeof s.crashAfter === "number" && counter.n >= s.crashAfter) throw new Error(`crashed after ${counter.n} puts`);
      const text = JSON.stringify(v);
      if (k.length + text.length > limit) throw new Error(`value of ${text.length} bytes is over the limit of ${limit}`);
      map.set(k, text); counter.n++; counter.keys.push(k);
    },
    async delete(k) { counter.deleted.push(k); return map.delete(k); },
    async list({ prefix = "" } = {}) { return new Map([...map].filter(([k]) => k.startsWith(prefix)).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => [k, JSON.parse(v)])); },
  });
  const s = {
    refuse: null, crashAfter: null, puts: 0, written: [], deleted: [], map: new Map(),
    async transaction(fn) {
      const copy = new Map(s.map), counter = { n: 0, keys: [], deleted: [] };
      const out = await fn(ops(copy, counter));
      s.map = copy; s.written = counter.keys; s.deleted = counter.deleted;
      return out;
    },
    // Outside a transaction each call commits by itself.
    get: (k) => ops(s.map, { n: 0, keys: [], deleted: [] }).get(k),
    put: (k, v) => ops(s.map, { n: 0, keys: (s.written = []), deleted: [] }).put(k, v),
    delete: (k) => ops(s.map, { n: 0, keys: [], deleted: [] }).delete(k),
    list: (o) => ops(s.map, { n: 0, keys: [], deleted: [] }).list(o),
    /** The largest stored value: [key, characters]. */
    largest() { let best = ["", 0]; for (const [k, v] of s.map) if (v.length > best[1]) best = [k, v.length]; return best; },
    total() { let n = 0; for (const v of s.map.values()) n += v.length; return n; },
  };
  return s;
}

/** JSON with every object's keys in order, so two states compare whatever order their keys were added in. */
export function canonical(v) {
  return JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
}
