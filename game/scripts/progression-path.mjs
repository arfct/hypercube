// The climb to the first warp, played headless by a scripted crew using only the game's rules: every
// action is a ship message through the sim's own validator (act), time passes only through step(),
// and nothing is placed in a pool by hand. A crew of three starts as rovers on the home planet of a
// new world (plan 22), mines there until each ship's Kit has smelted a Thruster's cost and Carbon to
// burn, welds the Thruster and launches, founds a base in a home planet's orbit, mines by hand, lets the machines refine, trades at the home sector's
// NPC base, welds the blocks of plans 36, 47 and 50 in order up to a Warp drive, and warps. The run
// prints the sim time each milestone is reached at and fails past the limit (plan 36's staging; the
// times are recorded in docs/playtest-template.md's worked example).
// Usage: node scripts/progression-path.mjs [seed=climb] [players=3] [limitHours=3] [--min=hours] [--verbose]
// npm test runs two seeds with --min=2 (plan 36: the first warp lands between 2 and 3 hours);
// npm run climb runs all six.
// Simplifications (named in plan 36): welding costs WELD_SECONDS per block of the welding ship's
// time instead of the figure's walk, and a ship that needs to wait simply waits.
import * as S from "../client/sim/index.js";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--")), VERBOSE = process.argv.includes("--verbose");
const SEED = args[0] ?? "climb", PLAYERS = Number(args[1] ?? 3), LIMIT_H = Number(args[2] ?? 3);
const MIN_H = Number(process.argv.find((a) => a.startsWith("--min="))?.slice(6) ?? 0);
const WELD_SECONDS = 8, SURFACE_LIMIT = 60, DECIDE = 1;
const say = (...a) => { if (VERBOSE) console.log(`[${hm(state.t)}]`, ...a); };
const hm = (t) => `${Math.floor(t / 3600)}h${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}m${String(Math.floor(t % 60)).padStart(2, "0")}s`;

const state = S.createWorld(SEED, 0);
const names = ["ALPHA", "BRAVO", "CHARLIE", "DELTA", "ECHO"].slice(0, PLAYERS);
const ships = names.map((n) => S.spawnShip(state, n));
const send = (ship, msg) => { const why = S.act(state, ship, msg); if (why) say(`${ship.name} ${msg.type}${msg.kind ? " " + msg.kind : ""}${msg.target ? " " + msg.target : ""}: ${why}`); return why; };
const home = state.sectors[state.galaxy.home];
const bodies = [...home.planets, ...(home.moons ?? [])];
const npc = state.structures.find((s) => S.isNpcId?.(s.id) ?? s.id.startsWith("npc-"));
const npcTable = S.npcBaseById(state, npc.id);
const spaceOf = (b) => (b.parent ? home.planets.find((p) => p.id === b.parent) : b);
const pos = (b) => S.planetAt(spaceOf(b), state.t).pos;
const dist = (a, b) => Math.hypot(pos(a).x - pos(b).x, pos(a).y - pos(b).y);
const UNIVERSAL = ["Aluminum ore", "Clay", "Quartz", "Graphite"];
const oresOn = (b) => new Set(S.layoutOf(state, b).fields.map((f) => f.ore));

// The base planet: one with the four universal ores, not the NPC base's nor the home planet (where
// every new player's rover mines) if another has them, without a hazard if it can, nearest home.
const homeP = S.homePlanet(state);
const hazardous = (b) => !!S.hazardOfPlanet(state, b.id);
const basePlanet = home.planets.filter((p) => p.id !== npc.planet && UNIVERSAL.every((o) => oresOn(p).has(o)))
  .sort((a, b) => Number(a.id === homeP.id) - Number(b.id === homeP.id) || Number(hazardous(a)) - Number(hazardous(b)) || dist(a, homeP) - dist(b, homeP))[0] ?? homeP;
let base = null;
const milestones = [];
const mark = (what) => { if (!milestones.some((m) => m.what === what)) { milestones.push({ what, t: state.t }); console.log(`${hm(state.t).padEnd(10)} ${what}`); } };

// ---- the crew's plan: the blocks to weld, in order ----
// Each entry is welded on the base (or a ship, docked at the base); power entries are added on demand.
const PLAN = [
  ["storage"], ["pad"], ["furnace"], ["solar"], ["storage"], ["pad"], ["pad"],
  ["lab"], ["computer2"], ["refinery"], ["computer3"], ["reactor"], ["computer4"], ["foundry"], ["warpDrive", "ship"],
];
const MILESTONE = { storage: "FIRST STORAGE", furnace: "R1 FURNACE", lab: "R2 CHEMISTRY LAB", computer2: "COMPUTER MK.2", refinery: "R3 REFINERY", computer3: "COMPUTER MK.3", reactor: "REACTOR", computer4: "COMPUTER MK.4", foundry: "R4 FOUNDRY", warpDrive: "WARP DRIVE" };
let step = 0;

const welded = (block) => base && base.pieces.some((q) => q.welded && q.block === block);
const count = (block) => (base ? base.pieces.filter((q) => q.welded && q.block === block).length : 0);
const items = () => base?.items ?? {};
const drawOf = (block) => S.blockOf(block).draws ?? 0;
// What the base's Power can supply: its Solar panels at this orbit's light, and a Reactor.
function supply() {
  if (!base) return 0;
  const light = S.structureLight(state, base);
  return base.pieces.reduce((a, q) => a + (q.welded && S.blockOf(q.block).solar ? S.blockOf(q.block).makes * light : 0), 0) + (welded("reactor") ? S.blockOf("reactor").makes : 0);
}
// What its machines would draw, all running.
function demand() { return base ? base.pieces.filter((q) => q.welded && S.blockOf(q.block).draws && !q.paused).reduce((a, q) => a + S.blockOf(q.block).draws, 0) : 0; }

// ---- materials: what a block still needs, down to the raws to mine and the trades to make ----
const RAW_FOR = {}; for (const it of S.ITEMS) if (it.stage === "raw" && it.refinesTo && !["Regolith", "Scrap"].includes(it.name)) RAW_FOR[it.refinesTo] = it.name;
const COMP = Object.fromEntries(S.COMPOSITES.map((c) => [c.name, c.inputs]));
// Raws needed for n of an item, given what the pool already holds of it and its inputs.
function rawNeeds(item, n, out, pool) {
  const got = Math.min(pool[item] || 0, n); pool[item] = (pool[item] || 0) - got; n -= got;
  if (n <= 0) return;
  const it = S.itemOf(item);
  if (it.stage === "raw") { out[item] = (out[item] || 0) + n; return; }
  if (it.stage === "exotic") { out[item] = (out[item] || 0) + n; return; }
  if (COMP[item]) { for (const i of COMP[item]) rawNeeds(i, n, out, pool); return; }
  const raw = RAW_FOR[item];
  if (!raw) { out[item] = (out[item] || 0) + n; return; }
  const ratio = welded("refinery") ? 1.5 : welded("furnace") ? 2 : 3;
  rawNeeds(raw, Math.ceil(n * ratio), out, pool);
}
// What the next blocks of the plan still need: raws to mine, and what to trade for at the NPC base
// (an exotic, or a metal no body in the sector has, plan 49's Staple and Swap rows), with the trades'
// takes folded back into the raws; a Carbon reserve for fuel, and Lithium for a Reactor.
function needs(lookahead = 2) {
  // Before the Furnace only the Kits refine, so ore in the pool counts for nothing until it is aboard.
  const pool = Object.fromEntries(Object.entries(items()).filter(([k]) => welded("furnace") || S.itemOf(k)?.stage !== "raw")), out = {}, trade = {};
  for (const s of ships) for (const [k, n] of Object.entries(s.items)) if (k !== "Carbon") pool[k] = (pool[k] || 0) + n;
  // A Storage the full pool calls for comes first and alone: ore for later blocks could not be unloaded.
  if (nextEntry() !== PLAN[step] && nextEntry()[0] === "storage") lookahead = 0;
  for (const [block] of [nextEntry(), ...PLAN.slice(step, step + lookahead)].filter((e, i, a) => e && (i === 0 || e !== a[0]))) for (const [k, n] of Object.entries(S.blockOf(block).cost)) rawNeeds(k, n, out, pool);
  if (welded("reactor")) rawNeeds("Lithium ingot", 3, out, pool);
  if (welded("furnace")) rawNeeds("Carbon", 12, out, pool);
  for (const k of Object.keys(out)) {
    const it = S.itemOf(k);
    if (it.stage === "exotic") { trade[k] = out[k]; delete out[k]; continue; }
    if (it.stage === "raw" && !bodyFor(k)) { const mat = it.refinesTo ?? k; trade[mat] = (trade[mat] || 0) + Math.ceil(out[k] / 2); delete out[k]; }
  }
  for (const [give, n] of Object.entries(trade)) {
    const trader = traderFor(give);
    if (!trader) continue;
    for (const [k, m] of Object.entries(planTakes(tradePlan(trader, give, tradeCount(trader, give, n)), trader))) rawNeeds(k, m, out, pool);
  }
  for (const k of Object.keys(out)) if (!bodyFor(k)) delete out[k]; else if (S.itemOf(k).stage === "raw") out[k] += 4; // a batch's worth over

  return { mine: out, trade };
}
// How many times a row is taken for n of what it gives (an exotic's day limit applies), and who trades.
function tradeCount(ship, give, n) {
  const row = rows[rowFor(give)];
  if (!row) return 0;
  const k = Math.ceil(n / row.giveN);
  return S.itemOf(give).stage === "exotic" ? Math.min(k, S.exoticLeft(state, npc.id, ship.name)) : Math.min(k, 4);
}
function traderFor(give) {
  if (!rows.some((r) => r.give === give)) return null;
  const busy = [...task.entries()].find(([, t]) => t?.kind === "trade");
  if (busy) return busy[0];
  return ships.filter((sh) => S.itemOf(give).stage !== "exotic" || S.exoticLeft(state, npc.id, sh.name) > 0).sort((a, b) => S.standingOf(state, npc.id, b.name) - S.standingOf(state, npc.id, a.name))[0] ?? null;
}
// Where a raw is mined: the body nearest the base with a field of it left, preferring no hazard.
// Plan 54: a body's surfaces are its faces, so the crew picks the face too (faceFor), nearest the
// base's face first, and lands on it.
const facesWith = (b, ore) => S.facesOf(b.shape).map((_, k) => k).filter((k) => { const lay = S.layoutOf(state, b, k), left = S.fieldsLeft(state, b, k); return lay.fields.some((f, i) => f.ore === ore && left[i] > 0); });
function faceFor(b, ore) { const ks = facesWith(b, ore), home = base && base.planet === b.id ? base.face : null; return ks.includes(home) ? home : ks[0] ?? null; }
function bodyFor(ore) {
  const opts = bodies.filter((b) => facesWith(b, ore).length > 0);
  // A hazard (plan 40) takes a ship apart without the block that answers it: the crew goes to such a
  // body only for an ore no other has, and stays a minute at a time.
  const cost = (b) => dist(b, basePlanet) + (hazardous(b) ? 1e9 : 0);
  return opts.sort((a, b) => cost(a) - cost(b))[0] ?? null;
}

// ---- the ships: a task each ----
const task = new Map(); // ship -> { kind, ore, body, want, phase }
function assign(ship) {
  const { mine, trade } = needs(), taken = new Map();
  for (const [, t] of task) if (t?.ore) taken.set(t.ore, (taken.get(t.ore) || 0) + (t.want || 0));
  // A trade first when one is due and this is the ship to make it; then the raw most short, a load at a time.
  for (const give of Object.keys(trade)) if (traderFor(give) === ship && ![...task.values()].some((t) => t?.kind === "trade") && tradeCount(ship, give, trade[give]) > 0) return { kind: "trade", give, phase: "load" };
  const room = Math.max(1, S.shipCap(ship) - S.FUEL_RESERVE);
  // A hold full of what the leader gathers for a build (composites) cannot mine: another ship does.
  if (S.cargoRoom(ship) < 4) return null;
  // Short of fuel with none in the pool: Graphite first, for the Kit to make Carbon.
  if ((ship.items.Carbon || 0) < 3 && (items().Carbon || 0) < S.FUEL_RESERVE && (ship.items.Graphite || 0) < 6 && bodyFor("Graphite")) return { kind: "mine", ore: "Graphite", body: bodyFor("Graphite"), want: 12, phase: "depart" };
  for (const [item, n] of Object.entries(mine).sort((a, b) => b[1] - a[1])) {
    const left = n - (taken.get(item) || 0);
    if (left <= 0) continue;
    return { kind: "mine", ore: item, body: bodyFor(item), want: Math.min(room, left + 2), phase: "depart" };
  }
  return null;
}

function atBase(ship) { return ship.pad?.structure === base?.id; }
// In reach of the base: on its pad, or holding in its planet's space (where welding and unloading work).
function nearBase(ship) { return !!base && (atBase(ship) || (ship.holding === basePlanet.id && !ship.order)); }
// Back to the base: lift off a surface, fly to its planet, unload into its pool and take a pad if one is free.
// Before the first Storage the base holds 20, so a ship hands over only what the next block costs and
// keeps the rest for its Kit; after it, everything but the fuel reserve.
function unloadAt(ship) {
  if (S.cargoToUnload(ship) <= 0) return;
  // Before the Furnace a ship keeps its ore for its Kit and hands over only what the Kit made.
  if (!welded("furnace")) {
    const room = () => S.structureCapacity(base) - S.totalOf(items());
    for (const [k, n] of Object.entries(ship.items)) if (n > 0 && k !== "Carbon" && S.itemOf(k)?.stage !== "raw" && room() > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, room()), to: "base" });
    return;
  }
  // The leader keeps the composites it holds for a build (below); the rest goes into the pool.
  if (welded("storage")) {
    // Kept 12 under full: a machine's finished batch waits for room, and a full pool would stall it.
    const roomNow = () => S.structureCapacity(base) - 12 - S.totalOf(items());
    // What the next block is short of goes in first, into the margin too: a full pool must not keep out the ore its Storage needs.
    const want = wanted();
    for (const [k, n] of Object.entries(ship.items)) { const room = S.structureCapacity(base) - S.totalOf(items()); if (want.has(k) && k !== "Carbon" && n > 0 && room > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, room), to: "base" }); }
    if (!Object.keys(ship.items).some((k) => COMP[k]) && S.cargoToUnload(ship) <= roomNow()) { send(ship, { type: "unloadall", structure: base.id }); return; }
    for (const [k, n] of Object.entries(ship.items)) { const room = roomNow(); if (!COMP[k] && k !== "Carbon" && n > 0 && room > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, room), to: "base" }); }
    return;
  }
  const entry = PLAN[step];
  const cost = S.blockOf(nextEntry()[0]).cost;
  for (const [k, n] of Object.entries(cost)) { const more = Math.min(ship.items[k] || 0, n - (items()[k] || 0)); if (more > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: more, to: "base" }); }
  // A full hold leaves its biggest stack of something else in the pool's spare room, so it can mine again.
  const spare = S.structureCapacity(base) - S.totalOf(items());
  if (S.cargoRoom(ship) < 6 && spare > 0) {
    const [k, n] = Object.entries(ship.items).filter(([k]) => k !== "Carbon" && !cost[k]).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (k) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, spare), to: "base" });
  }
}
function goBase(ship) {
  if (!base) return false; // a ship back before the lead founds the base waits with its load
  if (atBase(ship)) { unloadAt(ship); return true; }
  if (ship.order || ship.warp) return false;
  if (ship.surface) { if (ship.surface === basePlanet.id) send(ship, { type: "land", on: false }); else send(ship, { type: "order", kind: "go", target: basePlanet.id }); return false; }
  if (ship.holding === basePlanet.id) {
    unloadAt(ship);
    if (base.pieces.some((q) => q.welded && q.block === "pad" && S.padFree(state, base, q))) send(ship, { type: "land", on: true, target: base.id });
    return true;
  }
  send(ship, { type: "order", kind: "go", target: basePlanet.id });
  return false;
}

function runMine(ship, t) {
  if (t.phase === "depart") {
    if (ship.pad) send(ship, { type: "undock" });
    t.phase = "travel";
  }
  if (t.phase === "travel") {
    if (ship.surface === t.body.id) { t.phase = "scoop"; t.since = state.t; send(ship, { type: "mode", mode: "fly" }); return; }
    if (ship.surface === t.body.id && !facesWith(t.body, t.ore).includes(ship.face)) { send(ship, { type: "land", on: false }); return; }
    if (ship.holding === spaceOf(t.body).id && !ship.order) { send(ship, { type: "land", on: true, target: t.body.id, face: faceFor(t.body, t.ore) }); return; }
    if (!ship.order) send(ship, { type: "order", kind: "go", target: spaceOf(t.body).id });
    return;
  }
  if (t.phase === "scoop") {
    const lay = S.layoutOf(state, t.body, ship.face), left = S.fieldsLeft(state, t.body, ship.face);
    const full = S.cargoRoom(ship) <= 0 || (ship.items[t.ore] || 0) >= t.want, hazard = S.hazardOfPlanet?.(state, t.body.id) && state.t - t.since > SURFACE_LIMIT;
    if (full || hazard) { t.phase = "return"; return; }
    const wrong = ship.order?.kind === "scoop" && ship.order.field != null && lay.fields[ship.order.field]?.ore !== t.ore;
    if (!ship.order || wrong) {
      let best = -1, bd = Infinity;
      lay.fields.forEach((f, i) => { if (f.ore !== t.ore || left[i] <= 0) return; const d = Math.hypot(f.x * S.CELL_UNITS - ship.x, f.y * S.CELL_UNITS - ship.y); if (d < bd) { bd = d; best = i; } });
      if (best < 0) { t.phase = "return"; return; }
      send(ship, { type: "order", kind: "scoop", target: t.body.id, field: best });
    }
    return;
  }
  if (t.phase === "return") { if (goBase(ship)) { t.phase = "done"; } }
}

// Trading at the home NPC base (plan 33): the rows a ship takes to reach the standing the row that
// gives the item needs (the open row whose take is cheapest), then that row, up to `want` times.
const rows = npcTable.rows;
// The row to take for an item: of those that give it, the one whose take the crew has most of, in
// hand or in the sector's deposits (a home base's Supply row against a Staple on a scarce material).
function rowFor(give) {
  const raw = (item) => Object.keys(RAW_FOR).includes(item) ? RAW_FOR[item] : null;
  const have = (item) => (items()[item] || 0) + ships.reduce((a, s) => a + (s.items[item] || 0), 0) + (raw(item) ? oreLeft(raw(item)) / 2 : 0);
  const opts = rows.map((r, i) => i).filter((i) => rows[i].give === give);
  return opts.sort((a, b) => have(rows[b].take) / rows[b].takeN - have(rows[a].take) / rows[a].takeN)[0] ?? -1;
}
function tradePlan(ship, give, want) {
  const w = rowFor(give), plan = [];
  if (w < 0) return plan;
  let st = S.standingOf(state, npc.id, ship.name);
  const pre = rows.map((r, i) => i).filter((i) => rows[i].standing === 0 && rows[i].shape !== "Exotic" && S.itemOf(rows[i].take)?.stage !== "exotic").sort((a, b) => rows[a].takeN - rows[b].takeN);
  while (st < rows[w].standing && pre.length) { plan.push(pre[0]); st++; }
  for (let k = 0; k < want; k++) plan.push(w);
  return plan;
}
// What a plan takes, row by row at the standing it will have.
function planTakes(plan, ship) {
  const out = {}; let st = S.standingOf(state, npc.id, ship.name);
  for (const i of plan) { out[rows[i].take] = (out[rows[i].take] || 0) + S.rowTakes(rows[i], st); st = Math.min(10, st + 1); }
  return out;
}
function runTrade(ship, t) {
  const standing = () => S.standingOf(state, npc.id, ship.name);
  if (t.phase === "load") {
    if (!goBase(ship)) return;
    t.plan = tradePlan(ship, t.give, Math.max(1, tradeCount(ship, t.give, needs().trade[t.give] ?? 1)));
    // As many of the plan's rows as the cargo can carry the takes of.
    while (t.plan.length > 1 && S.totalOf(planTakes(t.plan, ship)) > S.cargoRoom(ship) + S.totalOf(ship.items) - 6) t.plan.pop();
    const takes = planTakes(t.plan, ship);
    if (Object.entries(takes).some(([k, n]) => (items()[k] || 0) + (ship.items[k] || 0) < n)) { t.phase = "done"; return; }
    for (const [k, n] of Object.entries(takes)) { const more = n - (ship.items[k] || 0); if (more > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: more, to: "ship" }); }
    send(ship, { type: "undock" });
    t.phase = "fly";
  }
  if (t.phase === "fly") {
    if (ship.pad?.structure === npc.id) { t.phase = "trade"; return; }
    if (ship.holding === npc.planet && !ship.order) { send(ship, { type: "land", on: true, target: npc.id }); return; }
    if (!ship.order) send(ship, { type: "order", kind: "go", target: npc.planet });
    return;
  }
  if (t.phase === "trade") {
    for (const i of t.plan) if (send(ship, { type: "trade", row: i })) break;
    say(`${ship.name} traded: standing ${standing()}, cargo ${JSON.stringify(ship.items)}`);
    send(ship, { type: "undock" }); t.phase = "return";
  }
  if (t.phase === "return") { if (goBase(ship)) t.phase = "done"; }
}

// ---- building: the leader, docked at the base, welds the plan's next entry ----
let busyUntil = 0, cellSeq = 0, kitsOff = false;
function freeCell(pieces, side, layers, flat) {
  for (let z = 0; z < (flat ? 1 : layers); z++) for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    if (pieces.some((q) => q.x === x && q.y === y && (q.z === z || (flat && q.kind !== "flat" && q.z === 0)))) continue;
    if (!flat && z === 0 && pieces.some((q) => q.x === x && q.y === y)) continue;
    return [x, y, z];
  }
  return null;
}
const CARGO_EXTRA = 1;
// The plan's next entry, or a Solar panel when the base would be short of power with it, or a
// Storage when the pool is nearly full.
function nextEntry() {
  const entry = PLAN[step];
  if (!entry || !base) return entry ?? ["storage"];
  // A nearly full pool first: a Storage, or nothing else can be unloaded to build with.
  if (welded("storage") && S.totalOf(items()) > S.structureCapacity(base) - 30) return ["storage"];
  if (!welded("reactor") && welded("furnace") && drawOf(entry[0]) && supply() < demand() + drawOf(entry[0])) return ["solar"];
  // A second and third Furnace once raws back up in the pool (the Furnace is the bottleneck while hands mine).
  const raws = Object.entries(items()).reduce((a, [k, n]) => a + (S.itemOf(k)?.stage === "raw" ? n : 0), 0);
  if (welded("lab") && raws > 60 && count("furnace") < 3 && alLeft() > 150) return ["furnace"];
  return entry;
}
function build(ship) {
  if (!base || !nearBase(ship) || state.t < busyUntil) return;
  // After the Furnace, each ship carries one more Cargo (plan 47's capacity), from spare Aluminum ingot.
  if (welded("furnace") && alLeft() > 150 && ship.pieces.filter((q) => q.welded && q.block === "cargo").length < 1 + CARGO_EXTRA && (items()["Aluminum ingot"] || 0) >= 6) {
    const at = freeCell(ship.pieces, S.SHIP_CELLS, 3, false);
    if (at) { const piece = { id: `k${++cellSeq}`, x: at[0], y: at[1], z: at[2], kind: "cube", dir: "", profile: "straight", color: S.PIECE_COLORS[0], block: "cargo" }; if (!send(ship, { type: "place", structure: ship.id, piece }) && !send(ship, { type: "weld", structure: ship.id, id: piece.id })) { busyUntil = state.t + WELD_SECONDS; say(`${ship.name} welded a Cargo`); return; } }
  }
  // Power first: a Solar panel whenever the base would be short with the next machine.
  if (!PLAN[step]) return;
  const entry = nextEntry();
  const [block, where] = entry, onShip = where === "ship";
  const target = onShip ? ship : base, id = onShip ? ship.id : base.id, b = S.blockOf(block);
  // The Lab stops at 10 of a composite in the pool (plan 46), so a block needing more is gathered in
  // the leader's cargo: it takes the pool's stock aboard and the Lab makes the rest.
  if (ship === ships[0]) for (const [k, n] of Object.entries(b.cost)) {
    if (!COMP[k] || n < S.LAB_RESERVE) continue;
    const inPool = items()[k] || 0, aboard = ship.items[k] || 0;
    if (aboard < n && inPool >= Math.min(S.LAB_RESERVE, n - aboard)) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(inPool, n - aboard, Math.max(0, S.cargoRoom(ship))), to: "ship" });
  }
  const short = S.costShortfall(S.buildReach(ship, base), b.cost);
  if (short) { if (state.t % 300 < 1) say(`${block}: ${short}`); return; }
  const tier = S.weldTierReason(state, ship, id, block);
  if (tier && !S.isBaseCore(block)) { say(`${block}: ${tier}`); return; }
  const flat = b.shape === "flat", kind = b.shape === "any" || b.shape === "cube" ? "cube" : b.shape;
  const at = freeCell(target.pieces, onShip ? S.SHIP_CELLS : S.STRUCTURE_CELLS, 3, flat);
  if (!at) { say(`${block}: no free cell`); return; }
  const piece = { id: `c${++cellSeq}`, x: at[0], y: at[1], z: at[2], kind, dir: kind === "slope" ? "E" : "", profile: "straight", color: S.PIECE_COLORS[0], block };
  if (send(ship, { type: "place", structure: id, piece })) return;
  if (!S.isBaseCore(block) && send(ship, { type: "weld", structure: id, id: piece.id })) { send(ship, { type: "remove", structure: id, id: piece.id }); return; }
  const units = Object.values(b.cost).reduce((a, n) => a + n, 0);
  busyUntil = state.t + WELD_SECONDS * Math.ceil(units / S.FIGURE_LOAD);
  say(`${ship.name} welded ${b.name} (${Object.entries(b.cost).map(([k, n]) => `${n} ${k}`).join(", ")})`);
  if (entry === PLAN[step]) { if (MILESTONE[block]) mark(MILESTONE[block]); step++; }
  // The Kit wastes ore at 3 to 1 once a powered Furnace refines at 2 to 1: pause it on every ship.
  if (block === "solar" && welded("furnace")) kitsOff = true;
}

// The Chemistry Lab runs only while the plan's next blocks need a composite, so it does not turn
// the pool's metals into composites nobody asked for (plan 46's pause switch).
function tendLab(ship) {
  const lab = base?.pieces.find((q) => q.welded && q.block === "lab");
  if (!lab || !nearBase(ship)) return;
  const want = PLAN.slice(step, step + 2).some(([b]) => Object.keys(S.blockOf(b).cost).some((k) => COMP[k] && (items()[k] || 0) < S.blockOf(b).cost[k] + 8)) || !!needs().trade.Isotope;
  if (!!lab.paused === want) send(ship, { type: "pause", structure: base.id, id: lab.id, on: !want });
}

// The items the next block costs and the raws that refine into them.
function wanted() { const want = new Set(); for (const k of Object.keys(S.blockOf(nextEntry()[0]).cost)) { want.add(k); if (RAW_FOR[k]) want.add(RAW_FOR[k]); } return want; }
// A full pool stalls the machines (a finished batch waits for room): a ship takes the biggest stack
// of raw ore aboard until the pool has room again.
function relieve(ship) {
  // Before the Furnace, ore left in the pool goes back aboard for a Kit.
  if (!welded("furnace")) { for (const [k, n] of Object.entries(items())) if (S.itemOf(k)?.stage === "raw" && (S.itemOf(k).refinesTo) && S.cargoRoom(ship) > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, S.cargoRoom(ship)), to: "ship" }); return; }
  const cap = S.structureCapacity(base), over = S.totalOf(items()) - (cap - 8);
  if (over <= 0 || S.cargoRoom(ship) <= 0) return;
  // A raw stack first; with none, the biggest stack of anything the next block does not need.
  const want = wanted(), free = Object.entries(items()).filter(([k]) => !want.has(k) && k !== "Carbon").sort((a, b) => b[1] - a[1]);
  const [k, n] = free.find(([k]) => S.itemOf(k)?.stage === "raw") ?? free[0] ?? [];
  if (k) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, over + 8, S.cargoRoom(ship)), to: "ship" });
}

// Aluminum ore left in the sector's deposits: the optional builds (more Furnaces, Cargo) wait on plenty.
function oreLeft(ore, all = false) { let n = 0; for (const b of bodies) { if (!all && hazardous(b)) continue; S.facesOf(b.shape).forEach((_, k) => { const lay = S.layoutOf(state, b, k), left = S.fieldsLeft(state, b, k); lay.fields.forEach((f, i) => { if (f.ore === ore) n += left[i] || 0; }); }); } return n; }
function alLeft() { return oreLeft("Aluminum ore", true); }

// ---- the ground start (plan 22): each rover mines the home planet for its Kit until it can weld a
// Thruster (2 Aluminum ingot, 1 Ceramic) and burn Carbon, welds it and launches ----
const thrusterCost = S.blockOf("thruster").cost;
// A ship is past the ground start once it has launched; after that it lands and lifts off at will.
const launched = new Set();
const flies = (ship) => launched.has(ship) || (S.hasThruster(ship) && !ship.surface && launched.add(ship) && true);
const homeFields = S.layoutOf(state, homeP).fields;
function fieldNear(ship, ore) {
  const left = S.fieldsLeft(state, homeP); let best = -1, bd = Infinity;
  homeFields.forEach((f, i) => { if (f.ore !== ore || left[i] <= 0) return; const d = Math.hypot(f.x * S.CELL_UNITS - ship.x, f.y * S.CELL_UNITS - ship.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
// What the ship still lacks, counting the ore its Kit will smelt (3 raw to 1).
function groundNeed(ship) {
  const have = (item, raw) => (ship.items[item] || 0) + Math.floor((ship.items[raw] || 0) / 3) + (ship.pieces.some((q) => q.block === "cockpit" && q.batch?.output === item) ? 1 : 0);
  if (!S.hasThruster(ship)) {
    if (have("Aluminum ingot", "Aluminum ore") < thrusterCost["Aluminum ingot"]) return "Aluminum ore";
    if (have("Ceramic", "Clay") < thrusterCost.Ceramic) return "Clay";
  }
  // Fuel: the reserve, or what the Kit can make when the home planet's Graphite has run out (a shared planet's fields are mined by everyone).
  const carbon = have("Carbon", "Graphite");
  if (carbon < S.FUEL_RESERVE && (fieldNear(ship, "Graphite") >= 0 || carbon < 1)) return "Graphite";
  return null;
}
const GROUND_KEEP = new Set(["Aluminum ore", "Aluminum ingot", "Clay", "Ceramic", "Graphite", "Carbon"]);
function ground(ship) {
  if (ship.order && ship.order.kind !== "scoop") return;
  // A scoop takes whatever field it drives over: what the Thruster and the fuel do not need is jettisoned.
  for (const [k, n] of Object.entries(ship.items)) if (n > 0 && !GROUND_KEEP.has(k) && S.cargoRoom(ship) < 4) send(ship, { type: "jettison", item: k, n });
  const short = S.costShortfall([ship.items], thrusterCost);
  if (!S.hasThruster(ship) && !short) {
    const at = freeCell(ship.pieces, S.SHIP_CELLS, 1, false);
    const piece = { id: `t${++cellSeq}`, x: at[0], y: at[1], z: 0, kind: "slope", dir: "W", profile: "straight", color: S.PIECE_COLORS[2], block: "thruster" };
    if (!send(ship, { type: "place", structure: ship.id, piece }) && !send(ship, { type: "weld", structure: ship.id, id: piece.id })) { mark("FIRST THRUSTER"); say(`${ship.name} welded a Thruster`); }
    return;
  }
  const ore = groundNeed(ship);
  if (!ore) {
    if ((ship.items.Carbon || 0) >= 1 && !ship.pieces.some((q) => q.block === "cockpit" && q.batch) && S.hasThruster(ship)) { ship.order = null; if (!send(ship, { type: "land", on: false })) { mark("FIRST LAUNCH"); say(`${ship.name} launched`); } }
    return; // the Kit is still smelting
  }
  const wrong = ship.order?.kind === "scoop" && homeFields[ship.order.field]?.ore !== ore;
  if (!ship.order || wrong) { const i = fieldNear(ship, ore); if (i >= 0) send(ship, { type: "order", kind: "scoop", target: homeP.id, field: i }); else ship.order = null; }
}

// ---- the opening: fly to the base planet, found the base in its orbit ----
function opening() {
  const lead = ships[0];
  if (base || !flies(lead)) return;
  if (lead.holding === basePlanet.id && !lead.order) {
    if (!send(lead, { type: "found" })) { base = state.structures.filter((s) => s.by === lead.name).at(-1); mark("BASE FOUNDED"); say(`base ${base.name} at ${basePlanet.name}`); }
    return;
  }
  if (!lead.order) send(lead, { type: "order", kind: "go", target: basePlanet.id });
}

// ---- the loop ----
const LIMIT = LIMIT_H * 3600;
let warped = false;
console.log(`seed ${SEED}, ${PLAYERS} players, base at ${basePlanet.name} (${S.surfaceType(basePlanet)}), NPC base ${npc.name} at ${S.planetById(state, npc.planet).name}`);
while (state.t < LIMIT && !warped) {
  for (let n = Math.round(DECIDE / S.DT); n > 0; n--) S.step(state, S.DT);
  opening();
  if (VERBOSE && base && Math.round(state.t) % 120 === 0) say(`next ${nextEntry()?.[0]} needs ${JSON.stringify(needs())} pool ${S.totalOf(items())}/${S.structureCapacity(base)} machines ${base.pieces.filter((q) => S.blockOf(q.block).draws).map((q) => `${q.block}${q.paused ? "-paused" : ""}${q.dark ? "-dark" : ""}${q.batch ? "-busy" : ""}`).join(",")}`);
  for (const s of ships) if (!flies(s)) ground(s);
  if (!base) { for (const s of ships.slice(1)) if (flies(s) && !task.get(s)) task.set(s, { kind: "mine", ore: "Aluminum ore", body: bodyFor("Aluminum ore") ?? basePlanet, phase: "depart" }); }
  for (const ship of ships) {
    if (!flies(ship) && !task.get(ship)) continue;
    if (ship === ships[0] && !base) continue;
    let t = task.get(ship);
    if (t?.phase === "done" || (t && state.t - (t.started ?? state.t) > 1800)) { task.delete(ship); t = null; }
    if (!t && base) {
      // Repairs, then a new task.
      if (nearBase(ship)) for (const q of ship.pieces.filter((p) => p.damage > 0)) if (!S.costShortfall(atBase(ship) ? [base.items, ship.items] : [ship.items], S.repairCost(q))) send(ship, { type: "repair", structure: ship.id, id: q.id });
      if (step < PLAN.length) { t = assign(ship); if (t) { t.started = state.t; task.set(ship, t); say(`${ship.name} -> ${t.kind} ${t.ore ?? t.give}${t.body ? " on " + t.body.name : ""}`); } }
    }
    // Fuel: top up the Carbon reserve from the pool at the base; the Kit runs while the reserve is short.
    const low = (ship.items.Carbon || 0) < S.FUEL_RESERVE;
    if (low && nearBase(ship) && (items().Carbon || 0) > 0) send(ship, { type: "transfer", structure: base.id, item: "Carbon", n: Math.min(items().Carbon, S.FUEL_RESERVE - (ship.items.Carbon || 0)), to: "ship" });
    const kit = ship.pieces.find((q) => q.block === "cockpit");
    if (kit && kitsOff && !!kit.paused === low) send(ship, { type: "pause", structure: ship.id, id: kit.id, on: !low });
    if (t?.kind === "mine") runMine(ship, t);
    else if (t?.kind === "trade") runTrade(ship, t);
    else if (base && !ship.order) goBase(ship);
    if (nearBase(ship) && !(t?.kind === "trade" && t.phase !== "load")) unloadAt(ship);
    if (nearBase(ship)) { relieve(ship); tendLab(ship); build(ship); }
  }
  // The warp: the ship with the drive takes the first lane.
  const ready = ships.find((s) => s.pieces.some((q) => q.welded && q.block === "warpDrive"));
  if (ready && !ready.warp && ready.sectorIndex === state.galaxy.home) {
    const [to] = S.neighboursOf(S.galaxy(state), state.galaxy.home);
    if (ready.pad) send(ready, { type: "undock" });
    if (!ready.order) send(ready, { type: "order", kind: "warp", target: String(to) });
  }
  if (ships.some((s) => s.sectorIndex !== state.galaxy.home)) { mark("WARP"); warped = true; }
}
const by = (w) => milestones.find((m) => m.what === w);
// Ore taken from the sector's deposits, by kind, against what they held.
const mined = {}, held = {};
for (const b of bodies) S.facesOf(b.shape).forEach((_, k) => { const lay = S.layoutOf(state, b, k), left = state.surfaces[S.surfaceKey(b.id, k)]?.fields; lay.fields.forEach((f, i) => { held[f.ore] = (held[f.ore] || 0) + f.amount; mined[f.ore] = (mined[f.ore] || 0) + (left ? f.amount - left[i] : 0); }); });
console.log(`mined ${Object.values(mined).reduce((a, n) => a + n, 0)} ore: ${Object.entries(mined).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}/${held[k]}`).join(", ")}`);
console.log(`\n${warped ? "warped" : "did not warp"} after ${hm(state.t)} of sim time; the base's pool: ${JSON.stringify(items())}`);
if (!warped || state.t > LIMIT) {
  for (const sh of ships) { const t = task.get(sh); console.log(`  ${sh.name}: ${sh.landed || sh.holding || sh.surface || "flying"} pad ${sh.pad?.structure ?? "-"} order ${sh.order?.kind ?? "-"} task ${t ? `${t.kind} ${t.ore ?? t.give} ${t.phase}` : "-"} cargo ${JSON.stringify(sh.items)} cap ${S.shipCap(sh)}`); }
  const bc = {}; for (const st of [base, ...ships].filter(Boolean)) for (const q of st.pieces) if (q.welded) bc[q.block] = (bc[q.block] || 0) + 1;
  console.log(`  welded ${JSON.stringify(bc)}`);
  const ne = nextEntry(); console.log(`  next ${ne?.[0]}: ${S.costShortfall([items(), ships[0].items], S.blockOf(ne[0]).cost)}; pool ${JSON.stringify(items())}; machines ${(base?.pieces ?? []).filter((q) => S.blockOf(q.block).draws).map((q) => `${q.block}${q.paused ? "-paused" : ""}${q.dark ? "-dark" : ""}${q.batch ? "-busy" : ""}`).join(",")}`);
  if (base) console.log(`  base cap ${S.structureCapacity(base)} power ${JSON.stringify(base.power)} log: ${state.log.slice(-6).join(" | ")}`);
  console.log(`FAIL the crew did not reach warp within ${LIMIT_H} h (at step ${step}: ${PLAN[step]?.[0]}; needs ${JSON.stringify(needs())})`); process.exitCode = 1; }
else if (by("WARP").t < MIN_H * 3600) { console.log(`FAIL the crew reached warp in ${hm(by("WARP").t)}, under ${MIN_H} h: the climb is too short (plan 36)`); process.exitCode = 1; }
else console.log(`ok   the crew reached warp in ${hm(by("WARP").t)}, within ${LIMIT_H} h`);
