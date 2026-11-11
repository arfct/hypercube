// The upgrade chain against stored worlds (plan 64, workstream C). Each fixture is a world as an
// earlier commit's sim saved it (scripts/fixtures/build-fixture.mjs): it is loaded the way the
// server loads one, from a store holding it as one value, through upgradeState, a three-day
// fast-forward, 600 ticks, messages, a save in today's layout and a load. Nothing may throw, no
// number may be non-finite, and what the crew built and saw is where it was. A state newer than
// the code is refused untouched.
// Usage: node scripts/upgrade-path.mjs
import { readFileSync, readdirSync } from "node:fs";
import { upgradeState, fastForward, step, act, DT, CELL_UNITS, STATE_VERSION, NewerStateError, splitState, joinState, decodeBits, WORLD_KEY, isNpcBase, createWorld, spawnShip } from "../client/sim/index.js";
import { loadStore, storage, canonical, VALUE_LIMIT } from "./lib/store-double.mjs";

let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };
const { loadWorld, saveWorld } = await loadStore();
const quiet = () => {};

const nonFinite = (o) => { const bad = []; (function walk(v, path) { if (typeof v === "number") { if (!Number.isFinite(v)) bad.push(path); } else if (v && typeof v === "object") for (const k of Object.keys(v)) if (bad.length < 5) walk(v[k], `${path}.${k}`); })(o, ""); return bad; };
// Where each piece of a surface base stands on its face, in cells: the base's corner plus the piece's cell.
const piecesAt = (state) => Object.fromEntries(state.structures.filter((s) => s.plane === "surface" && !isNpcBase(s)).flatMap((s) => s.pieces.map((q) => [`${s.id}/${q.id}`, `${s.x + q.x},${s.y + q.y},${q.z}`])));
// Every cell a crew had seen is still seen: no bit of the old bitset is missing from the new one.
function keepsSeen(before, after) {
  for (const [key, st] of Object.entries(before.surfaces)) for (const [crew, bits] of Object.entries(st.revealed ?? {})) {
    const now = after.surfaces[key]?.revealed?.[crew];
    if (!now) return `${key} ${crew} is gone`;
    const n = Math.floor((bits.length * 3) / 4), a = decodeBits(bits, n), b = decodeBits(now, n);
    for (let i = 0; i < n; i++) if ((a[i] & b[i]) !== a[i]) return `${key} ${crew} lost cells at byte ${i}`;
  }
  return null;
}

const dir = new URL("./fixtures/", import.meta.url);
const fixtures = readdirSync(dir).filter((f) => /^world-v\d+\.json$/.test(f)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
check("there is a v23 and a v24 fixture", fixtures.includes("world-v23.json") && fixtures.includes("world-v24.json"), fixtures.join(" "));

for (const file of fixtures) {
  const { commit, state: stored } = JSON.parse(readFileSync(new URL(file, dir), "utf8")), v = Number(file.match(/\d+/)[0]), tag = `v${v} (${commit})`;
  check(`${tag}: the fixture is the version its name says, with a founded base, two ships and seen ground`, stored.v === v && stored.structures.some((s) => s.plane === "surface" && s.by === "ALPHA" && s.pieces.length >= 4) && stored.ships.length === 2 && Object.values(stored.surfaces).some((s) => Object.keys(s.revealed ?? {}).length), `v${stored.v}`);
  const before = JSON.parse(JSON.stringify(stored)), was = piecesAt(before), base = before.structures.find((s) => s.by === "ALPHA" && s.plane === "surface");

  // As the server holds it before this change: one value. Loaded, then upgraded.
  const st = storage({ limit: VALUE_LIMIT });
  st.map.set(WORLD_KEY, JSON.stringify(stored));
  const problems = [];
  const run = (what, fn) => { try { return fn(); } catch (e) { problems.push(`${what} THREW: ${String(e?.stack ?? e).split("\n").slice(0, 2).join(" | ")}`); } };
  const state = await loadWorld(st, quiet);
  check(`${tag}: it loads from one value as it was stored`, canonical(state) === canonical(before));
  run("upgradeState", () => upgradeState(state));
  check(`${tag}: upgradeState brings it to v${STATE_VERSION}`, state.v === STATE_VERSION && !problems.length, problems.join("; "));

  const now = piecesAt(state), moved = Object.keys(was).filter((k) => was[k] !== now[k]), base2 = state.structures.find((s) => s.id === base.id);
  check(`${tag}: every piece of the base stands on the cell of the face it stood on (plan 60, Settled 10)`, Object.keys(was).length >= 4 && moved.length === 0, moved.length ? `${moved[0]}: ${was[moved[0]]} -> ${now[moved[0]]}` : `${Object.keys(was).length} pieces; the base's corner (${base.x},${base.y}) -> (${base2.x},${base2.y})`);
  if (v < 24) check(`${tag}: the base's grid grew round its centre: its corner moved 8 cells out`, base2.x === base.x - 8 && base2.y === base.y - 8, `(${base.x},${base.y}) -> (${base2.x},${base2.y})`);
  else check(`${tag}: the base's corner did not move`, base2.x === base.x && base2.y === base.y);
  check(`${tag}: the ships, their cargo, the crew and what it has learned are kept`, state.ships.length === 2 && before.ships.every((s) => { const t = state.ships.find((x) => x.id === s.id); return t && t.name === s.name && canonical(t.items) === canonical(s.items) && t.crew?.crewId === s.crew?.crewId; }) && canonical(state.crews.map((c) => [c.id, c.known])) === canonical(before.crews.map((c) => [c.id, c.known])));
  check(`${tag}: every cell the crew had seen is still seen`, keepsSeen(before, state) === null, keepsSeen(before, state) ?? "");

  // A second upgrade changes nothing: every step checks what is there.
  const once = canonical(state);
  run("a second upgradeState", () => upgradeState(state));
  check(`${tag}: upgrading it again changes nothing`, canonical(state) === once);

  // The rest of a load, then play.
  const lines = run("fastForward", () => fastForward(state, 3 * 86400));
  run("600 steps", () => { for (let i = 0; i < 600; i++) step(state, DT); });
  const [a, b] = state.ships, cell = (n) => Math.floor(n / CELL_UNITS);
  for (const m of [{ type: "order", kind: "move", x: cell(a.x) + 2, y: cell(a.y), queue: true }, { type: "order", kind: "follow", target: b.id }, { type: "pilot", on: true, turn: 0, thrust: 1 }, { type: "dock" }, { type: "undock" }, { type: "found" }, { type: "mode", mode: "fly" }]) {
    run(`act ${m.type}`, () => act(state, a, m));
    run(`steps after ${m.type}`, () => { for (let i = 0; i < 100; i++) step(state, DT); });
  }
  const bad = nonFinite(state);
  check(`${tag}: a three-day fast-forward, 600 ticks and seven messages throw nothing`, !problems.length && Array.isArray(lines), problems.join("; "));
  check(`${tag}: no number in the state is non-finite`, bad.length === 0, bad.join(" "));
  check(`${tag}: the base, its pieces and the seen cells are still there after it`, piecesAt(state)[Object.keys(was)[0]] === was[Object.keys(was)[0]] && Object.keys(was).every((k) => piecesAt(state)[k]) && keepsSeen(before, state) === null);

  // Stored in today's layout and read back.
  const split = splitState(state);
  check(`${tag}: it splits and joins back equal`, canonical(joinState(split.world, split.surfaces)) === canonical(state) && !("surfaces" in split.world));
  const r = await saveWorld(st, state), back = await loadWorld(st, quiet);
  check(`${tag}: it saves by surface and loads back equal`, canonical(back) === canonical(state) && st.map.size === Object.keys(state.surfaces).length + 1 && r.largest < VALUE_LIMIT / 50, `${st.map.size} keys, largest ${r.largest}`);
  run("upgradeState of the reloaded world", () => upgradeState(back));
  check(`${tag}: and a load of that is an upgrade that changes nothing`, canonical(back) === canonical(state) && !problems.length, problems.join("; "));
}

// ---- a state newer than the code ----
{
  const { state: stored } = JSON.parse(readFileSync(new URL(fixtures.at(-1), dir), "utf8"));
  upgradeState(stored);
  const newer = JSON.parse(JSON.stringify(stored));
  newer.v = STATE_VERSION + 1; newer.fromTheFuture = { kept: true };
  const text = canonical(newer);
  let err = null;
  try { upgradeState(newer); } catch (e) { err = e; }
  check(`a state one version above the code's (v${STATE_VERSION + 1}) is refused`, err instanceof NewerStateError && err.v === STATE_VERSION + 1, err?.message);
  check("and nothing in it is changed: it is not stamped as current", canonical(newer) === text && newer.v === STATE_VERSION + 1);
  // What the server does with the throw is not to save: the stored copy stays as the newer build left it.
  const st = storage(); await saveWorld(st, newer);
  const kept = JSON.stringify([...st.map].sort()), loaded = await loadWorld(st, quiet);
  let refused = false;
  try { upgradeState(loaded); await saveWorld(st, loaded); } catch { refused = true; }
  check("a load of it stops before the save, so the store keeps the newer world", refused && JSON.stringify([...st.map].sort()) === kept);
  const fresh = createWorld("fresh", 0); spawnShip(fresh, "ALPHA");
  let threw = false;
  try { upgradeState(fresh); } catch { threw = true; }
  check(`a world made by this code is v${STATE_VERSION} and passes`, !threw && fresh.v === STATE_VERSION);
  const newest = Number(fixtures.at(-1).match(/\d+/)[0]);
  if (newest < STATE_VERSION) console.log(`     note: the code writes v${STATE_VERSION} and the newest fixture is v${newest}: build one with scripts/fixtures/build-fixture.mjs from the last commit that wrote v${newest + 1}`);
}

console.log(failures ? `upgrade-path: ${failures} FAILED` : "upgrade-path: all passed");
process.exit(failures ? 1 : 0);
