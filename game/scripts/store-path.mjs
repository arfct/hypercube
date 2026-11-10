// The world's layout at rest, headless (plan 64, workstream C): sim/storage.ts and server/store.ts
// against a storage double that refuses any value over the platform's limit. A world one crew has
// seen every face of the home sector of saves and loads back equal; a save after one ship moves
// writes that surface and the world value and nothing else; a world stored as one value is split
// in place; a save or a split that fails part way leaves the store as it was. Prints the largest
// stored value at 200 and at 1,000 faces seen, as one value and split.
// Usage: node scripts/store-path.mjs
import { createWorld, spawnShip, step, DT, galaxy, splitState, joinState, isOneValue, upgradeState, fastForward, WORLD_KEY, SURFACE_PREFIX } from "../client/sim/index.js";
import { runConsole } from "../client/sim/console.js";
import { facesOf } from "../client/sim/faces.js";
import { loadStore, storage, canonical, VALUE_LIMIT } from "./lib/store-double.mjs";

let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };
const { loadWorld, saveWorld, SaveError, WorldSaver } = await loadStore();
const env = { cheats: true, sees: () => true, say: () => null, ping: () => null };
const quiet = () => {};
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

// One ship sets down on every face of every body, sector by sector, until `faces` have been seen:
// a crew exploring, by the console's tp. `at` is called with the count after each face.
function explore(state, ship, faces, at = () => {}) {
  const g = galaxy(state), order = [state.galaxy.home, ...g.sectors.map((_, i) => i).filter((i) => i !== state.galaxy.home)];
  let seen = 0;
  for (const si of order) {
    if (si !== state.galaxy.home && !runConsole(state, ship, `tp "${g.sectors[si].name}"`, env).ok) continue;
    const sector = state.sectors[si];
    if (!sector) continue;
    for (const body of [...sector.planets, ...(sector.moons ?? [])]) for (let f = 0; f < facesOf(body.shape).length; f++) {
      if (!runConsole(state, ship, `tp "${body.name}" ${f}`, env).ok) break;
      for (let k = 0; k < 3; k++) step(state, DT);
      at(++seen);
      if (seen >= faces) return seen;
    }
  }
  return seen;
}

// ---- split and join ----
const state = createWorld("store", 1000), ship = spawnShip(state, "ALPHA");
const homeFaces = [...state.sectors[state.galaxy.home].planets, ...(state.sectors[state.galaxy.home].moons ?? [])].reduce((n, b) => n + facesOf(b.shape).length, 0);
const seen = explore(state, ship, homeFaces);
check(`one crew has seen every face of the home sector (${homeFaces})`, seen === homeFaces && Object.keys(state.surfaces).length === homeFaces, `${seen} faces, ${Object.keys(state.surfaces).length} surfaces`);
{
  const split = splitState(state), keys = Object.keys(split.surfaces);
  check("splitState gives the world value without surfaces and one value per surface", !("surfaces" in split.world) && keys.length === homeFaces && keys.every((k) => k.startsWith(SURFACE_PREFIX)) && !isOneValue(split.world) && isOneValue(state));
  check("the parts are the state's own objects, not copies", split.surfaces[keys[0]] === state.surfaces[keys[0].slice(SURFACE_PREFIX.length)] && split.world.ships === state.ships);
  check("joinState is its inverse", canonical(joinState(split.world, split.surfaces)) === canonical(state));
  check("and takes the surfaces in any order, as a map", canonical(joinState(split.world, new Map(Object.entries(split.surfaces).reverse()))) === canonical(state));
}

// ---- save and load against the limit ----
const st = storage({ limit: VALUE_LIMIT });
check("a world never saved loads as undefined", (await loadWorld(st, quiet)) === undefined);
const first = await saveWorld(st, state);
check("the first save writes the world value and every surface", first.keys === homeFaces + 1 && st.map.size === homeFaces + 1 && st.map.has(WORLD_KEY), JSON.stringify(first));
check("and loads back equal", canonical(await loadWorld(st, quiet)) === canonical(state));
const [bigKey, big] = st.largest(), oneValue = JSON.stringify(state).length;
console.log(`     home sector seen (${homeFaces} faces): as one value ${kb(oneValue)}; split, the world value ${kb(st.map.get(WORLD_KEY).length)}, the largest value ${kb(big)} (${bigKey}), ${st.map.size} keys, ${kb(st.total())} in all`);
check("the largest single value is under 2% of the limit", big < VALUE_LIMIT / 50 && first.largest === big, `${big} of ${VALUE_LIMIT}`);
check("the report counts what is stored and what was written", first.bytes === st.total() && first.written === first.bytes, JSON.stringify(first));

// A save with nothing changed on any surface writes the world value alone.
state.t += 1;
const idle = await saveWorld(st, state);
check("a save with no surface changed writes the world value alone", idle.keys === 1 && st.written.length === 1 && st.written[0] === WORLD_KEY && idle.bytes === st.total(), JSON.stringify(idle));

// One ship moves: it sees new ground on the face it is on.
{
  const before = new Map(st.map);
  const r = runConsole(state, ship, "tp 40 40", env);
  for (let k = 0; k < 3; k++) step(state, DT);
  const changed = Object.keys(state.surfaces).filter((k) => JSON.stringify(state.surfaces[k]) !== before.get(SURFACE_PREFIX + k));
  const moved = await saveWorld(st, state);
  check("after one ship moves, a save writes one surface and the world value, not all of them", r.ok && changed.length === 1 && moved.keys === 2 && st.written.length === 2 && st.written.includes(SURFACE_PREFIX + changed[0]) && st.written.includes(WORLD_KEY), `${r.lines?.[0] ?? ""} changed ${changed.length}, wrote ${st.written.join(" ")}`);
  check("and it wrote that surface's bytes, not the world's", moved.written < moved.bytes / 20 && moved.written === st.map.get(WORLD_KEY).length + st.map.get(SURFACE_PREFIX + changed[0]).length, `${moved.written} of ${moved.bytes}`);
  check("and loads back equal", canonical(await loadWorld(st, quiet)) === canonical(state));
}

// A surface the state no longer has leaves the store with the save.
{
  const copy = JSON.parse(JSON.stringify(state)), gone = Object.keys(copy.surfaces).at(-1), st2 = storage({ limit: VALUE_LIMIT });
  await saveWorld(st2, copy);
  delete copy.surfaces[gone];
  const r = await saveWorld(st2, copy);
  check("a surface the state no longer has is deleted by the save", !st2.map.has(SURFACE_PREFIX + gone) && st2.deleted.length === 1 && r.keys === 1 && canonical(await loadWorld(st2, quiet)) === canonical(copy));
  // A save into a store this process has not read (no load before it) reads what is there first.
  const st3 = storage({ limit: VALUE_LIMIT }); st3.map = new Map(st.map);
  await saveWorld(st3, copy);
  check("a save with no load before it still deletes what the state lacks", !st3.map.has(SURFACE_PREFIX + gone) && canonical(await loadWorld(st3, quiet)) === canonical(copy));
}

// ---- a world stored as one value, from before the split ----
{
  const old = storage({ limit: VALUE_LIMIT }), text = JSON.stringify(state), lines = [];
  old.map.set(WORLD_KEY, text);
  const loaded = await loadWorld(old, (l) => lines.push(JSON.parse(l)));
  check("a world stored as one value loads equal", canonical(loaded) === canonical(state));
  check("and is rewritten by that load: its surfaces under their own keys, the world value without them", old.map.size === homeFaces + 1 && !isOneValue(JSON.parse(old.map.get(WORLD_KEY))) && old.total() < text.length && lines[0]?.evt === "world-split" && lines[0].surfaces === homeFaces, JSON.stringify(lines[0]));
  check("with every value under 2% of the limit", old.largest()[1] < VALUE_LIMIT / 50, String(old.largest()[1]));
  const puts = old.puts, again = await loadWorld(old, quiet);
  check("it loads again equal, and the second load writes nothing", canonical(again) === canonical(state) && old.puts === puts);
  const next = await saveWorld(old, again);
  check("and the save after it writes the world value alone", next.keys === 1, JSON.stringify(next));
  // As the server loads it: upgraded, fast-forwarded and saved.
  const fresh = storage({ limit: VALUE_LIMIT }); fresh.map.set(WORLD_KEY, text);
  const world = await loadWorld(fresh, quiet);
  upgradeState(world); fastForward(world, 3600);
  await saveWorld(fresh, world);
  check("loaded as the server does (upgrade, an hour's fast-forward, save), every surface and seen cell is where it was", canonical((await loadWorld(fresh, quiet)).surfaces) === canonical(world.surfaces) && Object.keys(world.surfaces).every((k) => canonical(world.surfaces[k].revealed) === canonical(state.surfaces[k].revealed)));
}

// ---- a save that fails part way ----
{
  const snap = () => JSON.stringify([...st.map].sort());
  const before = snap(), stored = canonical(await loadWorld(st, quiet));
  // Two faces change, and the store dies after the first surface is put.
  runConsole(state, ship, "tp 80 80", env); for (let k = 0; k < 3; k++) step(state, DT);
  const other = [...state.sectors[state.galaxy.home].planets].find((p) => p.id !== ship.surface);
  runConsole(state, ship, `tp "${other.name}" 0`, env); runConsole(state, ship, "tp 30 30", env); for (let k = 0; k < 3; k++) step(state, DT);
  st.crashAfter = 1;
  let err = null;
  try { await saveWorld(st, state); } catch (e) { err = e; }
  check("a save that dies after its first put throws SaveError", err instanceof SaveError && /crashed/.test(err.message) && err.bytes > 0, err?.message);
  check("and leaves every stored value as it was: the last save, whole", snap() === before && canonical(await loadWorld(st, quiet)) === stored);
  st.crashAfter = null;
  const retry = await saveWorld(st, state);
  check("the next save writes everything the failed one owed", retry.keys === 3 && canonical(await loadWorld(st, quiet)) === canonical(state), JSON.stringify(retry));

  // Through the saver: the players are told, and the retry stores it.
  const told = [], reported = [], saver = new WorldSaver({ name: () => "store", storage: st, tell: (l) => told.push(l), report: (l) => reported.push(JSON.parse(l)), now: () => 9000 });
  runConsole(state, ship, "tp 60 60", env); for (let k = 0; k < 3; k++) step(state, DT);
  st.crashAfter = 0;
  const kept = snap();
  check("the saver catches it, logs the size and tells the players", (await saver.save(state)) === false && reported[0]?.evt === "save-failed" && reported[0].bytes > 0 && reported[0].largest > 0 && told.length === 1 && snap() === kept, JSON.stringify(reported[0]));
  st.crashAfter = null;
  check("and its retry stores the world", (await saver.save(state)) === true && saver.largest === st.largest()[1] && saver.bytes === st.total() && canonical(await loadWorld(st, quiet)) === canonical(state));

  // A split that dies part way: the one value is still there, whole, and the next save splits it.
  const old = storage({ limit: VALUE_LIMIT }), text = JSON.stringify(state), lines = [];
  old.map.set(WORLD_KEY, text); old.crashAfter = 5;
  const loaded = await loadWorld(old, (l) => lines.push(JSON.parse(l)));
  check("a split that dies part way leaves the one value untouched and still loads the world", old.map.size === 1 && old.map.get(WORLD_KEY) === text && canonical(loaded) === canonical(state) && lines[0]?.evt === "world-split-failed", JSON.stringify(lines[0]));
  old.crashAfter = null;
  await saveWorld(old, loaded);
  check("and the next save makes the split", old.map.size === Object.keys(state.surfaces).length + 1 && !isOneValue(JSON.parse(old.map.get(WORLD_KEY))) && canonical(await loadWorld(old, quiet)) === canonical(state));
}

// ---- the measurement: the largest stored value at 200 and 1,000 faces seen, before and after ----
{
  const s = createWorld("store-grow", 0), a = spawnShip(s, "GROW"), marks = [200, 1000], snaps = [], rows = [];
  const last = explore(s, a, marks.at(-1), (n) => { if (marks.includes(n)) snaps.push([n, JSON.stringify(s)]); });
  for (const [faces, text] of snaps) {
    const world = JSON.parse(text), one = storage({ limit: VALUE_LIMIT }), split = storage({ limit: VALUE_LIMIT });
    // Before: the layout the server had, one put of the whole state.
    let refused = false;
    try { await one.put(WORLD_KEY, world); } catch { refused = true; }
    const r = await saveWorld(split, world);
    rows.push({ faces, sectors: Object.keys(world.sectors).length, before: text.length, refused, world: split.map.get(WORLD_KEY).length, surface: Math.max(...[...split.map].filter(([k]) => k !== WORLD_KEY).map(([, v]) => v.length)), largest: r.largest, keys: split.map.size, total: r.bytes, equal: canonical(await loadWorld(split, quiet)) === canonical(world) });
  }
  check(`the grown world reached ${marks.at(-1)} faces`, last === marks.at(-1) && rows.length === marks.length, `${last} faces`);
  console.log("     faces seen | sectors | as one value (before) | largest value (after) | largest surface | world value | keys | all values");
  for (const r of rows) console.log(`     ${String(r.faces).padStart(10)} | ${String(r.sectors).padStart(7)} | ${String(r.before).padStart(12)} ${r.refused ? "REFUSED" : "stored "} | ${String(r.largest).padStart(21)} | ${String(r.surface).padStart(15)} | ${String(r.world).padStart(11)} | ${String(r.keys).padStart(4)} | ${r.total}`);
  check("as one value, the world is over the limit at 200 faces and at 1,000, and the store refuses it", rows.every((r) => r.refused && r.before > VALUE_LIMIT) && rows[1].before > VALUE_LIMIT * 4, `${rows[0].before}, ${rows[1].before} of ${VALUE_LIMIT}`);
  check("split, both save, load back equal, and no value is over 5% of the limit", rows.every((r) => r.equal && r.largest < VALUE_LIMIT / 20), rows.map((r) => r.largest).join(", "));
  check("the largest surface is under 2% of the limit at both: a value is bounded by one face (the largest body's), not by faces seen", rows.every((r) => r.surface < VALUE_LIMIT / 50), `${rows[0].surface} -> ${rows[1].surface}`);
  // The world value holds the sectors visited and their stations, so it grows with sectors (the galaxy has a fixed count), not with faces.
  const perSector = (rows[1].world - rows[0].world) / Math.max(1, rows[1].sectors - rows[0].sectors), whole = rows[1].world + perSector * (s.galaxy.count - rows[1].sectors);
  console.log(`     the world value grows by about ${Math.round(perSector)} characters a sector visited: with all ${s.galaxy.count} sectors of the galaxy visited, about ${kb(whole)}`);
  check("the world value with every sector of the galaxy visited stays under half the limit", whole < VALUE_LIMIT / 2, kb(whole));

  // What still grows in one value: a face's fog is a bitset per crew. How many crews one face holds.
  const one = Object.values(s.surfaces).sort((x, y) => JSON.stringify(y).length - JSON.stringify(x).length)[0], per = Math.max(...Object.values(one.revealed).map((r) => r.length));
  const crews = Math.floor((VALUE_LIMIT - JSON.stringify({ ...one, revealed: {} }).length) / (per + 16));
  console.log(`     the largest face's fog is ${per} characters a crew: that surface's value reaches the limit at about ${crews} crews on the one face (plan 64, Open 1)`);
  check("the largest face holds the fog of 50 crews under the limit", crews > 50, String(crews));
}

console.log(failures ? `store-path: ${failures} FAILED` : "store-path: all passed");
process.exit(failures ? 1 : 0);
