// The climb to the first warp through plan 36's five stages, played headless by a scripted crew using
// only the game's rules: every action is a ship message through the sim's own validator (act), time
// passes only through step(), and nothing is placed in a pool by hand. A crew of three starts as
// rovers on the home planet's landing face (plan 22), founds a base there, and welds the plan's blocks
// in order: a Generator and a Furnace, T1 Thrusters and a Computer Mk.2 from the landing face (stage
// 1); a Sensor, Flight engines across the face edges for Aluminum, Zinc and Lead, the Alembic for
// Propellant, Launch thrusters, and a Mk.3 (stage 2); on Launch thrusters to the moon for Tungsten,
// Titanium and Silver, the Fabricator and a Mk.4 (stage 3); Launch thrusters Mk2 out of the well for
// Lithium and the depot's Isotope, and a Mk.5 (stage 4); a Reactor, the Foundry, a Condenser on the
// home base for Argon (paused once the jump's Argon is in, so the gas does not fill the pool) and a
// Folding Core, whose Gold the Alembic makes and whose Lattice the depot's Import row sells (stage 5);
// then Quintessence for the jump, from the Condenser's Argon and Hydrogen bought at the depot (the
// home sector may hold no exotic world to draw it from), and warps.
// It prints the sim time each milestone is reached at and fails past the limit (plan 36's staging).
// Usage: node scripts/progression-path.mjs [seed=climb] [players=3] [limitHours=3] [--min=hours] [--verbose]
// npm test runs two seeds with --min=1.5; npm run climb runs all six.
// Simplifications (named in plan 36): welding costs WELD_SECONDS per FIGURE_LOAD units of the welding
// ship's time instead of the figure's walk, and a ship that needs to wait simply waits.
import * as S from "../client/sim/index.js";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--")), VERBOSE = process.argv.includes("--verbose");
const SEED = args[0] ?? "climb", PLAYERS = Number(args[1] ?? 3), LIMIT_H = Number(args[2] ?? 3);
const MIN_H = Number(process.argv.find((a) => a.startsWith("--min="))?.slice(6) ?? 0);
const WELD_SECONDS = 8, DECIDE = 1, HAZARD_LIMIT = 60, TASK_LIMIT = 1800;
const hm = (t) => `${Math.floor(t / 3600)}h${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}m${String(Math.floor(t % 60)).padStart(2, "0")}s`;
const say = (...a) => { if (VERBOSE) console.log(`[${hm(state.t)}]`, ...a); };

const state = S.createWorld(SEED, 0);
const names = ["ALPHA", "BRAVO", "CHARLIE", "DELTA", "ECHO"].slice(0, PLAYERS);
const ships = names.map((n) => S.spawnShip(state, n));
const lead = ships[0];
const send = (ship, msg) => { if ((msg.type === "transfer" || msg.type === "jettison") && !(msg.n > 0)) return "NOTHING TO MOVE"; const why = S.act(state, ship, msg); if (why) say(`${ship.name} ${msg.type}${msg.kind ? " " + msg.kind : ""}${msg.block ?? msg.piece?.block ? " " + (msg.block ?? msg.piece?.block) : ""}: ${why}`); return why; };
const sector = state.sectors[state.galaxy.home];
const bodies = [...sector.planets, ...(sector.moons ?? [])];
const homeP = S.homePlanet(state), landing = lead.face, moon = bodies.find((b) => b.homeMoon);
const npc = state.structures.find((s) => s.id.startsWith("npc-") && S.sectorIndexOfStructure(state, s) === state.galaxy.home);
const rows = S.npcBaseById(state, npc.id).rows;
const spaceOf = (b) => (b.parent ? sector.planets.find((p) => p.id === b.parent) : b);
const hazardous = (b) => !!S.hazardOfPlanet(state, b.id);
let base = null;
const milestones = [];
const mark = (what) => { if (!milestones.some((m) => m.what === what)) { milestones.push({ what, t: state.t }); console.log(`${hm(state.t).padEnd(10)} ${what}`); } };

// ---- the plan: blocks in order. "all" welds one on every ship (docked at the base), "lead" on the leader. ----
const PLAN = [
  ["storage"], ["generator"], ["furnace"], ["pad"], ["pad"], ["pad"], ["thruster", "all"], ["storage"], ["cargo", "all"], ["cargo", "all"], ["computer2"],
  ["sensor"], ["flightThruster", "all"], ["alembic"], ["launchThruster", "all"], ["cargo", "lead"], ["cargo", "lead"], ["computer3"],
  ["fabricator"], ["cargo", "lead"], ["cargo", "lead"], ["computer4"],
  ["thrusterMk3", "all"], ["computer5"],
  ["reactor"], ["foundry"], ["condenser"], ["warpDrive", "lead"],
];
const MILESTONE = { generator: "S1 GENERATOR", furnace: "S1 FURNACE", thruster: "S1 ANTIGRAVITY FIELDS", computer2: "S2 COMPUTER MK.2", sensor: "S2 SENSOR", alembic: "S2 ALEMBIC", flightThruster: "S2 FLIGHT ENGINES", launchThruster: "S2 LAUNCH THRUSTERS", computer3: "S3 COMPUTER MK.3", fabricator: "S3 FABRICATOR", computer4: "S4 COMPUTER MK.4", thrusterMk3: "S4 LAUNCH THRUSTERS MK2", condenser: "S4 CONDENSER", computer5: "S5 COMPUTER MK.5", reactor: "S5 REACTOR", foundry: "S5 FOUNDRY", warpDrive: "S5 FOLDING CORE" };
let step = 0, done = new Set(); // done: ship ids that have the current "all" entry

const welded = (block, on = base) => !!on && on.pieces.some((q) => q.welded && q.block === block);
const count = (block, on = base) => (on ? on.pieces.filter((q) => q.welded && q.block === block).length : 0);
const items = () => base?.items ?? {};
// What a ship keeps of an item: the Carbon reserve always (the Crucible's fuel), and the reserve of each fuel it burns.
const keepOf = (s, k) => Math.max(k === "Carbon" ? S.FUEL_RESERVE : 0, S.fuelReserve(s, k));
const pool = () => { const p = { ...items() }; for (const s of ships) for (const [k, n] of Object.entries(s.items)) if (n > keepOf(s, k)) p[k] = (p[k] || 0) + n - keepOf(s, k); return p; };
// The Launch thrusters' fuel, once any ship has them welded.
const FUEL2 = "Propellant", burnsFuel2 = () => ships.some((s) => S.fuelsOf(s.pieces).includes(FUEL2));
// What the Folding Core burns a jump, and the gas the home base's Condenser draws.
const JUMP = S.blockOf("warpDrive").jump, HOME_GAS = S.GAS_OF_KIND[S.surfaceType(homeP)];

// ---- where things come from ----
const RAW_FOR = {}; for (const it of S.ITEMS) if (it.stage === "raw" && it.refinesTo && !["Regolith", "Scrap"].includes(it.name) && !RAW_FOR[it.refinesTo]) RAW_FOR[it.refinesTo] = it.name;
const COMP = Object.fromEntries(S.RECIPES.map((r) => [r.name, r.inputs]));
const CRUCIBLE = S.MACHINES.find((m) => m.id === "kit").takes;
// Before the Furnace a raw stays aboard for the ship's Crucible only while the Crucible wants what it makes (plan 72, Decision 2a).
const forKit = (ship, k) => !welded("furnace") && CRUCIBLE.includes(k) && (S.kitWants(state, ship)[S.itemOf(k)?.refinesTo] || 0) > 0;
// The reach a body and face asks of a ship (plan 36's stages).
function reachFor(b, face) {
  if (b.id === homeP.id) return face === landing ? S.REACH.none : S.REACH.flight;
  if (spaceOf(b).id === homeP.id) return S.REACH.launch;
  return S.REACH.system;
}
// The places a raw lies with ore left: [body, face, reach], nearest stage first, hazards last.
function placesOf(ore) {
  const out = [];
  for (const b of bodies) S.facesOf(b.shape).forEach((_, k) => {
    const lay = S.layoutOf(state, b, k), left = S.fieldsLeft(state, b, k);
    if (lay.fields.some((f, i) => f.ore === ore && left[i] > 0)) out.push({ body: b, face: k, reach: reachFor(b, k) });
  });
  return out.sort((a, b) => Number(hazardous(a.body)) - Number(hazardous(b.body)) || a.reach - b.reach || Number(b.face === landing) - Number(a.face === landing));
}
const crewReach = () => Math.max(...ships.map((s) => S.shipReach(state, s)));
const placeFor = (ore, reach = crewReach()) => placesOf(ore).find((p) => p.reach <= reach) ?? null;

// Raws needed for n of an item, given a pool it may be taken from; trades and exotics apart.
function rawNeeds(item, n, out, have) {
  const got = Math.min(have[item] || 0, n); have[item] = (have[item] || 0) - got; n -= got;
  if (n <= 0) return;
  const it = S.itemOf(item);
  if (it.stage === "raw" || it.stage === "exotic") { out[item] = (out[item] || 0) + n; return; }
  if (COMP[item]) { for (const i of COMP[item]) rawNeeds(i, n, out, have); return; }
  const raw = RAW_FOR[item];
  if (!raw) { out[item] = (out[item] || 0) + n; return; }
  const ratio = welded("foundry") ? 1 : welded("refinery") ? 1.5 : welded("furnace") ? 2 : 3;
  rawNeeds(raw, Math.ceil(n * ratio), out, have);
}
// What the next blocks still need: raws to mine (with where), and trades to make at the depot.
function entryCost(entry) {
  const [block, where] = entry, cost = S.blockOf(block).cost, k = where === "all" ? ships.filter((s) => !done.has(s.id)).length : 1, out = {};
  for (const [i, n] of Object.entries(cost)) out[i] = n * k;
  return out;
}
function needs(lookahead = 2) {
  const have = pool(), out = {}, trade = {};
  const next = nextEntry(), ahead = [next, ...PLAN.slice(step, step + lookahead)].filter((e, i, a) => e && (i === 0 || e !== a[0]));
  for (const e of ahead) for (const [k, n] of Object.entries(entryCost(e))) rawNeeds(k, n, out, have);
  // Fuel: Carbon for the Antigravity fields, Propellant for the Launch thrusters, Coal for the Generators,
  // Lithium for a Reactor, and the Folding Core's Quintessence once it is next.
  rawNeeds("Carbon", 10, out, have);
  if (burnsFuel2()) rawNeeds(FUEL2, 10, out, have);
  if (ahead.some(([b]) => b === "warpDrive") || welded("warpDrive", lead)) rawNeeds(JUMP.item, JUMP.n, out, have);
  // Coal only for the share of the draw that the Sun and a fuelled Reactor do not cover.
  rawNeeds("Coal", 4 * Math.ceil(Math.max(0, demand() - freeSupply()) / 4), out, have);
  if (welded("reactor")) rawNeeds("Lithium ingot", 4, out, have);
  for (const k of Object.keys(out)) {
    const it = S.itemOf(k);
    // The home base's Condenser draws its gas; nothing mines it.
    if (k === HOME_GAS && welded("condenser")) { delete out[k]; continue; }
    if (it.stage === "exotic" || it.stage === "gas" || !placesOf(k).length) { trade[k] = (trade[k] || 0) + out[k]; delete out[k]; }
  }
  // A trade's takes, standing-raising rows first, from the ship that would make it.
  for (const [give, n] of Object.entries(trade)) {
    const r = rowFor(give), trader = traderFor(give);
    if (r < 0 || !trader) continue;
    for (const [k, m] of Object.entries(planTakes(tradePlan(trader, give, Math.ceil(n / rows[r].giveN)), trader))) rawNeeds(k, m, out, have);
  }
  for (const k of Object.keys(out)) if (S.itemOf(k).stage === "raw") out[k] += 4; // a batch over
  return { mine: out, trade };
}

// ---- the next entry: the plan's, or a Storage, Pad or Power the base is short of ----
const drawOf = (block) => S.blockOf(block).draws ?? 0;
function supply() {
  if (!base) return 0;
  const light = S.structureLight(state, base);
  return base.pieces.reduce((a, q) => a + (q.welded && S.blockOf(q.block).makes ? S.blockOf(q.block).makes * (S.blockOf(q.block).solar ? light : 1) : 0), 0);
}
// The Power that burns no Coal: solar at the base's light, and a Reactor while it has Lithium.
function freeSupply() {
  if (!base) return 0;
  const light = S.structureLight(state, base), lithium = (items()["Lithium ingot"] || 0) > 0;
  return base.pieces.reduce((a, q) => a + (!q.welded ? 0 : q.block === "solar" ? S.blockOf("solar").makes * light : q.block === "reactor" && (lithium || (q.fuelLeft ?? 0) > 0) ? S.blockOf("reactor").makes : 0), 0);
}
function demand() { return base ? base.pieces.filter((q) => q.welded && S.blockOf(q.block).draws).reduce((a, q) => a + S.blockOf(q.block).draws, 0) : 0; }
function nextEntry() {
  const entry = PLAN[step];
  if (!entry || !base) return entry;
  if (welded("furnace") && S.totalOf(items()) > S.structureCapacity(base) - 60) return ["storage"];
  // Another Furnace while raw ore backs up in the pool (the Furnace is the bottleneck while hands mine).
  const raws = Object.entries(items()).reduce((a, [k, n]) => a + (S.itemOf(k)?.stage === "raw" && S.itemOf(k).refinesTo && k !== "Titanium ore" ? n : 0), 0);
  if (PLAN.slice(0, step).some(([b]) => b === "thruster") && raws > 50 && count("furnace") < 4) return ["furnace"];
  const draw = entry[1] ? 0 : drawOf(entry[0]);
  // Power for the next block: a Solar panel once Aluminum is to hand and the crew knows it, or can
  // learn it and still pay for the block it is for (plan 56), else a Generator.
  const solarOk = (S.isKnown(state, lead, "solar") || S.dataOf(state, lead) >= S.priceOf("solar") + (S.isKnown(state, lead, entry[0]) ? 0 : S.priceOf(entry[0]))) && (pool()["Aluminum ingot"] > 0 || placeFor("Aluminum ore"));
  if (welded("generator") && draw && supply() < demand() + draw + 1) return [solarOk ? "solar" : "generator"];
  return entry;
}

// ---- trading at the depot (plan 33) ----
// Standing and the exotic row's daily cap are kept per crew (plan 57), keyed by the crew's id.
const crewKey = (ship) => ship.crew?.crewId ?? "unknown";
function rowFor(give) {
  const opts = rows.map((r, i) => i).filter((i) => rows[i].give === give);
  return opts.sort((a, b) => rows[a].takeN - rows[b].takeN)[0] ?? -1;
}
// The ship to trade for an item: one with an exotic left today, highest standing first. Only the
// Exotic row is capped by the day; an Import row is not.
const capped = (give) => rows[rowFor(give)]?.shape === "Exotic";
function traderFor(give) {
  const exotic = capped(give);
  return ships.filter((sh) => !exotic || S.exoticLeft(state, npc.id, crewKey(sh)) > 0).sort((a, b) => S.standingOf(state, npc.id, crewKey(b)) - S.standingOf(state, npc.id, crewKey(a)))[0] ?? null;
}
function tradePlan(ship, give, want) {
  const w = rowFor(give), plan = [];
  if (w < 0) return plan;
  let st = S.standingOf(state, npc.id, crewKey(ship));
  // The standing-raising row: the one whose take the crew holds most of, per unit taken, leaving out
  // what the next blocks are made of (selling the Foundry's Tungsten ingot for Zinc stalled the climb).
  const kept = new Set();
  for (const e of [nextEntry(), ...PLAN.slice(step, step + 3)]) if (e) for (const k of Object.keys(S.blockOf(e[0]).cost)) { kept.add(k); for (const i of COMP[k] ?? []) kept.add(i); }
  const have = pool(), open = rows.map((r, i) => i).filter((i) => rows[i].standing === 0 && S.itemOf(rows[i].take)?.stage !== "exotic" && rows[i].give !== give);
  const spare = open.filter((i) => !kept.has(rows[i].take)), pre = (spare.length ? spare : open).sort((a, b) => (have[rows[b].take] || 0) / rows[b].takeN - (have[rows[a].take] || 0) / rows[a].takeN);
  while (st < rows[w].standing && pre.length) { plan.push(pre[0]); st++; }
  const n = capped(give) ? Math.min(want, S.exoticLeft(state, npc.id, crewKey(ship))) : want;
  for (let k = 0; k < n; k++) plan.push(w);
  return plan;
}
function planTakes(plan, ship) {
  const out = {}; let st = S.standingOf(state, npc.id, crewKey(ship));
  for (const i of plan) { out[rows[i].take] = (out[rows[i].take] || 0) + S.rowTakes(rows[i], st); st = Math.min(10, st + 1); }
  return out;
}

// ---- moving: to a body and face, and home to the base ----
const atBody = (ship, b, face) => ship.surface === b.id && (face == null || ship.face === face || b.id === homeP.id);
// One step toward a body's face; true once on it. On the home planet a scoop order's face does the crossing.
function goTo(ship, b, face) {
  if (ship.surface === b.id) return true;
  if (ship.order) return false;
  if (ship.pad) { send(ship, { type: "undock" }); return false; }
  if (ship.surface) { send(ship, { type: "land", on: false }); return false; }
  if (ship.holding === spaceOf(b).id) { send(ship, { type: "land", on: true, target: b.id, face }); return false; }
  send(ship, { type: "order", kind: "go", target: spaceOf(b).id });
  return false;
}
// One step home; true once beside the base.
function goHome(ship) {
  if (!base) return false;
  if (S.nearStructure(state, ship, base)) return true;
  if (ship.order) return false;
  if (ship.pad) { send(ship, { type: "undock" }); return false; }
  if (ship.surface === homeP.id) { if (send(ship, { type: "order", kind: "haul" })) send(ship, { type: "order", kind: "go", target: base.id }); return false; }
  if (ship.surface) { send(ship, { type: "land", on: false }); return false; }
  if (ship.holding === homeP.id) { send(ship, { type: "land", on: true, target: base.id }); return false; }
  send(ship, { type: "order", kind: "go", target: homeP.id });
  return false;
}
// Unloading beside the base: everything but the fuel reserve and the leader's stash of composites.
function unload(ship) {
  if (!base || !S.nearStructure(state, ship, base)) return;
  const room = () => S.structureCapacity(base) - 6 - S.totalOf(items());
  for (const [k, n] of Object.entries(ship.items)) {
    if (n <= 0 || (ship === lead && stashed.has(k))) continue;
    // Before the Furnace only the Kits refine, and a Crucible takes only from its own cargo.
    if (forKit(ship, k)) continue;
    const keep = k === "Carbon" ? S.FUEL_RESERVE + 2 : S.fuelReserve(ship, k), give = Math.min(n - keep, room());
    if (give > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: give, to: "base" });
  }
}
// A full pool keeps out what the next block needs: a ship beside the base takes the biggest stack the
// block does not need back aboard (its Crucible refines it, or it goes into a later Storage).
function relieve(ship) {
  if (!base || !S.nearStructure(state, ship, base)) return;
  if (!welded("furnace")) for (const [k, n] of Object.entries(items())) if (forKit(ship, k) && n > 0 && S.cargoRoom(ship) > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, S.cargoRoom(ship)), to: "ship" });
  const entry = nextEntry(); if (!entry) return;
  const cost = entryCost(entry), over = S.totalOf(items()) - (S.structureCapacity(base) - 4);
  if (over <= 0 || !Object.keys(cost).some((k) => (ship.items[k] || 0) > 0 && (items()[k] || 0) < cost[k])) return;
  const [k, n] = Object.entries(items()).filter(([k]) => !cost[k]).sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!k) return;
  // Room aboard: what the block needs goes in first.
  for (const [c, m] of Object.entries(ship.items)) if (cost[c] && m > 0) { const room = S.structureCapacity(base) - S.totalOf(items()); if (room > 0) send(ship, { type: "transfer", structure: base.id, item: c, n: Math.min(m, room, cost[c] - (items()[c] || 0)), to: "base" }); }
  if (S.cargoRoom(ship) > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(n, S.cargoRoom(ship), over + 4), to: "ship" });
  else if (ship.pad) send(ship, { type: "undock" });
  else send(ship, { type: "jettison", item: Object.entries(ship.items).filter(([c]) => !cost[c] && c !== "Carbon" && !S.fuelReserve(ship, c)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? k, n: 2 });
  for (const [c, m] of Object.entries(ship.items)) if (cost[c] && m > 0) { const room = S.structureCapacity(base) - S.totalOf(items()); if (room > 0) send(ship, { type: "transfer", structure: base.id, item: c, n: Math.min(m, room, cost[c] - (items()[c] || 0)), to: "base" }); }
}
// Each fuel the ship burns topped up from the pool: Carbon always, Propellant once it has Launch
// thrusters, the Folding Core's Quintessence once it has one.
function refuel(ship) {
  if (!base || !S.nearStructure(state, ship, base)) return;
  for (const [k, want] of [["Carbon", S.FUEL_RESERVE + 4], [FUEL2, S.fuelReserve(ship, FUEL2) ? S.FUEL_RESERVE + 4 : 0], [JUMP.item, S.fuelReserve(ship, JUMP.item)]]) {
    const more = want - (ship.items[k] || 0);
    if (more > 0 && (items()[k] || 0) > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: Math.min(more, items()[k], Math.max(0, S.cargoRoom(ship))), to: "ship" });
  }
}

// ---- tasks ----
const task = new Map();
function assign(ship) {
  const { mine, trade } = needs(), reach = S.shipReach(state, ship), taken = new Map();
  for (const [, t] of task) if (t?.ore) taken.set(t.ore, (taken.get(t.ore) || 0) + (t.want || 0));
  for (const give of Object.keys(trade)) {
    if (reach < S.REACH.system || [...task.values()].some((t) => t?.kind === "trade")) continue;
    const plan = tradePlan(ship, give, Math.ceil(trade[give] / (rows[rowFor(give)]?.giveN ?? 1)));
    if (plan.length && !S.costShortfall([pool()], planTakes(plan, ship))) return { kind: "trade", give, plan, phase: "load" };
  }
  // Sampling (plan 56): a ship other than the leader goes for samples while the crew's Data is short
  // of the next block it does not know; from stage 3, where prices climb, of the next two, so the Data
  // is read in before the leader stands waiting. A crew of one samples with its only ship (plan 64).
  if ((ship !== lead || ships.length === 1) && S.dataOf(state, lead) < dataAhead(welded("computer3") ? 2 : 1) && sampleFace(ship) && [...task.values()].filter((q) => q?.kind === "sample").length < 1) return { kind: "sample", ore: "samples", phase: "go" };
  // A hold too full to mine with is cleared, not stood beside (plan 64): home to unload, and what the
  // pool has no room for and the next blocks do not need goes overboard, as a player would do.
  if (S.cargoRoom(ship) < 6) return { kind: "clear", ore: "its hold", phase: "home" };
  const room = Math.max(4, S.cargoRoom(ship) - 2);
  for (const [ore, n] of Object.entries(mine).sort((a, b) => (placeFor(a[0], reach)?.reach ?? 9) - (placeFor(b[0], reach)?.reach ?? 9) || b[1] - a[1])) {
    const left = n - (taken.get(ore) || 0), at = placeFor(ore, reach);
    if (left <= 0 || !at) continue;
    return { kind: "mine", ore, ...at, want: Math.min(room, left + 2), phase: "go" };
  }
  return null;
}
function fieldOn(ship, t) {
  const lay = S.layoutOf(state, t.body, t.face), left = S.fieldsLeft(state, t.body, t.face);
  let best = -1, bd = Infinity;
  lay.fields.forEach((f, i) => { if (f.ore !== t.ore || left[i] <= 0 || t.bad?.has(`${t.face}:${i}:${ship.mode}:${S.shipReach(state, ship)}`)) return; const d = ship.face === t.face ? Math.hypot(f.x * S.CELL_UNITS - ship.x, f.y * S.CELL_UNITS - ship.y) : i; if (d < bd) { bd = d; best = i; } });
  return best;
}
// Research (plan 56): short of Data for the next block, a ship drives to the nearest sample standing on
// its face and sends the figure for it (the sim's own rule, act); its worth is read when it next sets
// down at the base. Samples on a face already walked are left once the Data is there.
// The Data the next n distinct blocks the crew does not know yet cost (plan 56), from the next step on;
// for one block, only the next step's.
function dataAhead(n) {
  const e = nextEntry(), seen = new Set();
  let sum = 0;
  for (const [b] of (n > 1 ? [e, ...PLAN.slice(step + 1)] : [e]).filter(Boolean)) {
    if (seen.size >= n) break;
    if (seen.has(b) || S.isKnown(state, lead, b)) continue;
    seen.add(b); sum += S.priceOf(b);
  }
  return sum;
}
function nearestSample(ship) {
  const body = S.planetById(state, ship.surface);
  if (!body) return null;
  const face = S.faceOf(ship, body), side = S.layoutOf(state, body, face).side, cx = ship.x / S.CELL_UNITS, cy = ship.y / S.CELL_UNITS;
  let best = null, bd = Infinity;
  for (const i of S.sampleCells(state, body, face)) {
    const x = i % side, y = Math.floor(i / side), d = Math.hypot(x - cx, y - cy);
    if (d < bd && S.sampleAt(state, body, face, x, y) && !badSamples.has(`${body.id}:${face}:${i}`)) { best = { body, face, x, y, i }; bd = d; }
  }
  return best;
}
const badSamples = new Set();
// A face within the crew's reach with a sample standing, the ship's own first: [body, face] or null.
function sampleFace(ship) {
  const reach = S.shipReach(state, ship), here = S.planetById(state, ship.surface);
  const faces = [];
  for (const b of bodies) S.facesOf(b.shape).forEach((_, k) => { if (reachFor(b, k) <= reach && !hazardous(b)) faces.push({ body: b, face: k, reach: reachFor(b, k), here: b === here && k === S.faceOf(ship, b) }); });
  // The face whose samples are worth most within reach first (plan 56's worth by distance), the ship's own face among equals.
  faces.sort((a, b) => S.sampleWorth(state, b.body, b.face) - S.sampleWorth(state, a.body, a.face) || Number(b.here) - Number(a.here) || a.reach - b.reach);
  for (const f of faces) {
    const side = S.layoutOf(state, f.body, f.face).side;
    if (S.sampleCells(state, f.body, f.face).some((i) => S.sampleAt(state, f.body, f.face, i % side, Math.floor(i / side)) && !badSamples.has(`${f.body.id}:${f.face}:${i}`))) return f;
  }
  return null;
}
function runSample(ship, t) {
  if (t.phase === "go") {
    if (ship.pad) { send(ship, { type: "undock" }); return; }
    if (ship.order) return;
    if (!t.body || !nearestSample(ship)) { const f = sampleFace(ship); if (!f) { t.phase = "home"; return; } t.body = f.body; t.face = f.face; }
    if (!goTo(ship, t.body, t.face)) return;
    // Another face of this body: cross to it the sim's way (plan 55), a scoop order on a field there.
    if (S.faceOf(ship, t.body) !== t.face) {
      if (ship.mode !== "fly" && S.shipReach(state, ship) >= S.REACH.face && (ship.items.Carbon || 0) > 2) send(ship, { type: "mode", mode: "fly" });
      const lay = S.layoutOf(state, t.body, t.face), i = lay.fields.findIndex(() => true);
      if (i < 0 || send(ship, { type: "order", kind: "scoop", target: t.body.id, field: i, face: t.face })) { t.phase = "home"; }
      t.crossing = true;
      return;
    }
    if (t.crossing) { t.crossing = false; ship.order = null; }
    const at = nearestSample(ship);
    if (!at) { t.phase = "home"; return; }
    t.at = at;
    const d = Math.hypot(at.x - ship.x / S.CELL_UNITS, at.y - ship.y / S.CELL_UNITS);
    if (d > S.FIGURE_RANGE_CELLS - 4) {
      if (ship.mode !== "fly" && S.shipReach(state, ship) >= S.REACH.face && (ship.items.Carbon || 0) > 2) send(ship, { type: "mode", mode: "fly" });
      const why = send(ship, { type: "order", kind: "move", x: at.x, y: at.y });
      if (why) { badSamples.add(`${at.body.id}:${at.face}:${at.i}`); }
      return;
    }
    const why = send(ship, { type: "sample", x: at.x, y: at.y });
    if (why) { badSamples.add(`${at.body.id}:${at.face}:${at.i}`); return; }
    say(`${ship.name} sent the figure to a sample at ${at.x},${at.y} on ${at.body.name} face ${at.face}`);
    t.phase = "fetch";
    return;
  }
  if (t.phase === "fetch") { if (!ship.figure) { t.phase = (ship.unread || 0) >= 2000 || !sampleFace(ship) ? "home" : "go"; } return; }
  if (t.phase === "home" && goHome(ship)) {
    if (!ship.pad && !ship.order) { const why = send(ship, { type: "dock" }); if (why) say(`${ship.name} dock to read samples: ${why}`); }
    if (ship.pad) { say(`${ship.name} read its samples: ${S.dataOf(state, ship)} Data`); unload(ship); t.phase = "done"; }
  }
}
function runMine(ship, t) {
  if (t.phase === "go") {
    if (!goTo(ship, t.body, t.face)) return;
    t.phase = "scoop"; t.since = state.t;
  }
  if (t.phase === "scoop") {
    const full = S.cargoRoom(ship) <= 0 || (ship.items[t.ore] || 0) >= t.want, hot = hazardous(t.body) && state.t - t.since > HAZARD_LIMIT;
    if (full || hot) { ship.order = null; t.phase = "home"; return; }
    if (ship.order?.kind === "scoop") return;
    if (ship.surface !== t.body.id) { t.phase = "go"; return; }
    // A field the last scoop found no way to is left for this mode and reach (rock cuts some off from wheels).
    if (t.field != null && state.log.slice(state.log.lastIndexOf(t.logTail) + 1).some((l) => l.startsWith(`${ship.name} FOUND NO WAY`))) (t.bad ??= new Set()).add(t.field);
    t.field = null;
    // Flight over rock (and the ranges, from a Flight engine), once a thruster allows it.
    if (ship.mode !== "fly" && S.shipReach(state, ship) >= S.REACH.face && (ship.items.Carbon || 0) > 2) send(ship, { type: "mode", mode: "fly" });
    const i = fieldOn(ship, t);
    if (i < 0) { t.phase = "home"; return; }
    const why = send(ship, { type: "order", kind: "scoop", target: t.body.id, field: i, ...(t.face !== ship.face ? { face: t.face } : {}) });
    t.field = `${t.face}:${i}:${ship.mode}:${S.shipReach(state, ship)}`; t.logTail = state.log.at(-1);
    if (why) t.phase = "home";
    return;
  }
  if (t.phase === "home" && goHome(ship)) { unload(ship); t.phase = "done"; }
}
function runClear(ship, t) {
  if (!goHome(ship)) return;
  unload(ship);
  // What the blocks ahead are made of, down to its ore, is kept: dropping the Ceramic a Generator costs sent the ship for Clay again.
  const { mine } = needs(), keep = new Set(Object.keys(mine));
  const mark = (k) => { if (keep.has(`=${k}`)) return; keep.add(`=${k}`); keep.add(k); if (RAW_FOR[k]) keep.add(RAW_FOR[k]); for (const i of COMP[k] ?? []) mark(i); };
  for (const e of [nextEntry(), ...PLAN.slice(step, step + 4)]) if (e) for (const k of Object.keys(entryCost(e))) mark(k);
  for (const r of Object.keys(mine)) if (S.itemOf(r)?.refinesTo) keep.add(S.itemOf(r).refinesTo);
  const wanted = (k) => keep.has(k);
  const drop = (k, n) => { if (n > 0 && !send(ship, { type: "jettison", item: k, n })) say(`${ship.name} jettisoned ${n} ${k}`); };
  // The hold: down to half empty, what nothing ahead needs first, then the biggest stack.
  const spare = (k) => (ship.items[k] || 0) - Math.max(keepOf(ship, k), k === "Carbon" ? S.FUEL_RESERVE + 2 : 0);
  const target = Math.max(8, Math.floor((S.cargoRoom(ship) + S.totalOf(ship.items)) / 2));
  for (let guard = 0; guard < 12 && S.cargoRoom(ship) < target; guard++) {
    const stacks = Object.keys(ship.items).filter((k) => spare(k) > 0 && !(ship === lead && stashed.has(k)));
    const free = stacks.filter((k) => !wanted(k)).sort((a, b) => spare(b) - spare(a))[0];
    const k = free ?? (S.cargoRoom(ship) < 8 ? stacks.sort((a, b) => spare(b) - spare(a))[0] : null);
    if (!k) break;
    drop(k, Math.min(spare(k), (free ? target : 8) - S.cargoRoom(ship)));
  }
  // The pool: when it is nearly full, its largest stack that nothing ahead needs goes down to 40.
  for (let guard = 0; guard < 4 && S.structureCapacity(base) - S.totalOf(items()) < 20; guard++) {
    const k = Object.keys(items()).filter((k) => !wanted(k) && items()[k] > 40).sort((a, b) => items()[b] - items()[a])[0];
    const n = k ? Math.min(items()[k] - 40, S.cargoRoom(ship)) : 0;
    if (!n || send(ship, { type: "transfer", structure: base.id, item: k, n, to: "ship" })) break;
    drop(k, n);
  }
  t.phase = "done";
}
function runTrade(ship, t) {
  if (t.phase === "load") {
    if (!goHome(ship)) return;
    const takes = planTakes(t.plan, ship);
    if (S.costShortfall([items(), ship.items], takes)) { t.phase = "done"; return; }
    for (const [k, n] of Object.entries(takes)) { const more = n - (ship.items[k] || 0); if (more > 0) send(ship, { type: "transfer", structure: base.id, item: k, n: more, to: "ship" }); }
    t.phase = "fly";
  }
  if (t.phase === "fly") {
    if (ship.pad?.structure === npc.id) { t.phase = "trade"; }
    else if (ship.order) return;
    else if (ship.pad) { send(ship, { type: "undock" }); return; }
    else if (ship.surface) { send(ship, { type: "land", on: false }); return; }
    else if (ship.holding === npc.planet) { send(ship, { type: "land", on: true, target: npc.id }); return; }
    else { send(ship, { type: "order", kind: "go", target: npc.planet }); return; }
  }
  if (t.phase === "trade") {
    for (const i of t.plan) if (send(ship, { type: "trade", row: i })) break;
    say(`${ship.name} traded: standing ${S.standingOf(state, npc.id, crewKey(ship))}, cargo ${JSON.stringify(ship.items)}`);
    if (Object.keys(ship.items).some((k) => S.itemOf(k)?.stage === "exotic")) mark("FIRST TRADE FOR AN EXOTIC");
    send(ship, { type: "undock" }); t.phase = "home";
  }
  if (t.phase === "home" && goHome(ship)) { unload(ship); t.phase = "done"; }
}

// ---- building: the leader, beside the base (docked for a ship's blocks), welds the next entry ----
let busyUntil = 0, cellSeq = 0;
const stashed = new Set(); // composites the leader carries for a block that costs more than a lab's reserve
// A free cell, row by row; on a surface base only where its area reaches (plan 60), and pads from the
// last row up, so blocks fill from the north and a parked rover keeps the open ground south of it.
// fits(x, y, z): a further rule for the cell (on a ship, its Cockpit's size, plan 47 as amended 2026-11-15).
function freeCell(pieces, side, layers, flat, s = null, fits = () => true) {
  const cells = [];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) if (!s || S.inBaseArea(s, x, y)) cells.push([x, y]);
  if (s && flat) cells.reverse();
  for (let z = 0; z < (flat ? 1 : layers); z++) for (const [x, y] of cells) {
    if (pieces.some((q) => q.x === x && q.y === y && (q.z === z || (flat && q.kind !== "flat" && q.z === 0)))) continue;
    if (!flat && z === 0 && pieces.some((q) => q.x === x && q.y === y && q.kind === "flat")) continue;
    if (!fits(x, y, z)) continue;
    return [x, y, z];
  }
  return null;
}
// Plan 72, Decision 2a: a Crucible refines only what something waits on, so before the Furnace (while only
// the Kits refine) the crew lays the next block's frame on the base as a player would, and the Kits of
// the ships at the base then refine toward its cost.
function frameAhead() {
  if (!base || welded("furnace")) return;
  const entry = nextEntry(); if (!entry || entry[1]) return;
  const [block] = entry;
  if (S.isBaseCore(block) || !S.isKnown(state, lead, block) || base.pieces.some((q) => !q.welded && q.block === block)) return;
  const by = ships.find((s) => S.nearStructure(state, s, base)); if (by) weld(by, base, block, true);
}
function weld(ship, onto, block, frameOnly = false) {
  const b = S.blockOf(block), onShip = onto !== base, id = onto.id;
  const flat = b.shape === "flat", kind = b.shape === "any" || b.shape === "cube" ? "cube" : b.shape;
  // Research (plan 56): learn the block from the crew's Data first; short of Data, wait for firsts.
  // Plan 72, Decision 1: research takes RESEARCH_SECONDS; the weld waits for it, and a second learn waits its turn.
  if (S.researchOf(state, ship)) return false;
  if (!S.isKnown(state, ship, block)) { const why = S.learn(state, ship, block); if (why) { say(`${block}: ${why} (have ${S.dataOf(state, ship)})`); return false; } say(`${ship.name} is researching ${b.name} (${S.dataOf(state, ship)} Data left)`); return false; }
  // A frame laid ahead (frameAhead, plan 72) is the one welded.
  const laid = onto.pieces.find((q) => !q.welded && q.block === block);
  const at = laid ? [laid.x, laid.y, laid.z] : onShip ? freeCell(onto.pieces, S.SHIP_CELLS, 3, flat, null, (x, y, z) => !S.sizeReason(onto.pieces, { x, y, z }, block)) : freeCell(onto.pieces, S.gridCells(onto), 3, flat, onto);
  if (!at) { say(`${block}: no free cell`); return false; }
  const piece = laid ?? { id: `c${++cellSeq}`, x: at[0], y: at[1], z: at[2], kind, dir: kind === "slope" ? "E" : kind === "corner" ? "NE" : "", profile: "straight", color: S.PIECE_COLORS[0], block };
  if (!laid && send(ship, { type: "place", structure: id, piece })) return false;
  if (frameOnly) return true;
  if (!S.isBaseCore(block) && send(ship, { type: "weld", structure: id, id: piece.id })) { if (!laid) send(ship, { type: "remove", structure: id, id: piece.id }); return false; }
  const units = Object.values(b.cost).reduce((a, n) => a + n, 0);
  busyUntil = state.t + WELD_SECONDS * Math.ceil(units / S.FIGURE_LOAD);
  say(`${ship.name} welded ${b.name} on ${onShip ? onto.name : "the base"} (${Object.entries(b.cost).map(([k, n]) => `${n} ${k}`).join(", ")})`);
  return true;
}
function build() {
  if (!base || state.t < busyUntil || !S.nearStructure(state, lead, base)) return;
  const entry = nextEntry();
  if (!entry) return;
  const [block, where] = entry, b = S.blockOf(block);
  // A composite cost over the lab's reserve is gathered in the leader's cargo as the labs make it.
  for (const [k, n] of Object.entries(b.cost)) {
    if (!COMP[k] || n * (where === "all" ? 3 : 1) <= S.LAB_RESERVE) continue;
    stashed.add(k);
    const inPool = items()[k] || 0, aboard = lead.items[k] || 0;
    if (aboard < n && inPool > 0) send(lead, { type: "transfer", structure: base.id, item: k, n: Math.min(inPool, n - aboard, Math.max(0, S.cargoRoom(lead))), to: "ship" });
  }
  if (where) {
    const todo = where === "lead" ? [lead] : ships.filter((s) => !done.has(s.id));
    const s = todo.find((x) => S.nearStructure(state, x, base));
    if (!s) return;
    // A ship's blocks are welded docked: a ship's edit draws on the base's pool only docked (plan 23).
    // A ship docks only once the crew holds the cost.
    if (s.pad?.structure !== base.id) { if (!s.order && !S.costShortfall([pool()], b.cost)) send(s, { type: "dock" }); return; }
    if (S.costShortfall(S.buildReach(s, base), b.cost)) { if (state.t % 300 < 1) say(`${block} on ${s.name}: ${S.costShortfall(S.buildReach(s, base), b.cost)}`); return; }
    if (!weld(s, s, block)) return;
    done.add(s.id);
    if (todo.length === 1) { if (MILESTONE[block]) mark(MILESTONE[block]); step++; done = new Set(); stashed.clear(); }
    return;
  }
  const short = S.costShortfall(S.buildReach(lead, base), b.cost);
  if (short) { if (state.t % 300 < 1) say(`${block}: ${short}`); return; }
  if (!weld(lead, base, block)) return;
  if (entry === PLAN[step]) { if (MILESTONE[block]) mark(MILESTONE[block]); step++; stashed.clear(); }
}
// The labs make nothing until a recipe is set on them (plan 64), so the crew sets, at each lab, the
// recipes it needs and unsets the rest: the fuels its ships burn, what the blocks still ahead in the
// plan cost and the pool is short of, what the trades for them take, and each of those recipes' own
// inputs that a lab makes (Vitriol for Gold). The labs are never paused. The Kits stop once the
// Furnace refines at 2 to 1, except on a ship short of fuel.
let recipesAt = -1;
function tend(ship) {
  if (!base || !S.nearStructure(state, ship, base)) return;
  switchOn(ship, base);
  const gasDone = (pool()[HOME_GAS] || 0) + (pool()[JUMP.item] || 0) >= 2 * JUMP.n;
  for (const q of base.pieces.filter((p) => p.welded && p.block === "condenser")) if (!!q.paused !== gasDone) send(ship, { type: "pause", structure: base.id, id: q.id, on: gasDone });
  if (state.t - recipesAt < 1) return;
  recipesAt = state.t;
  const labs = base.pieces.filter((p) => p.welded && S.machineOf(p.block)?.kind === "lab");
  if (!labs.length) return;
  const { trade } = needs(), wanted = new Set(), held = pool();
  const want = (k) => { if (!COMP[k] || wanted.has(k)) return; wanted.add(k); for (const i of COMP[k]) want(i); };
  if (burnsFuel2() || PLAN.slice(step).some(([b]) => S.blockOf(b).burns?.item === FUEL2)) want(FUEL2);
  for (const e of [nextEntry(), ...PLAN.slice(step)]) if (e) for (const [k, n] of Object.entries(entryCost(e))) if (n > (held[k] || 0)) want(k);
  for (const [give, n] of Object.entries(trade)) {
    const r = rowFor(give), trader = traderFor(give);
    want(give);
    if (r >= 0 && trader) for (const k of Object.keys(planTakes(tradePlan(trader, give, Math.ceil(n / rows[r].giveN)), trader))) want(k);
  }
  if ((welded("warpDrive", lead) || PLAN.slice(step).some(([b]) => b === "warpDrive")) && (held[JUMP.item] || 0) < JUMP.n) want(JUMP.item);
  for (const q of labs) for (const c of S.RECIPES) {
    if (!c.machines.includes(q.block)) continue;
    const on = wanted.has(c.name);
    if (!!q.recipes?.includes(c.name) !== on) { if (!send(ship, { type: "recipe", structure: base.id, id: q.id, recipe: c.name, on })) say(`${ship.name} ${on ? "set" : "unset"} ${c.name} on the ${S.machineOf(q.block).name}`); }
  }
}
// Refining is off until switched on, raw by raw and inventory by inventory (issue #274): this crew switches on every raw it holds.
function switchOn(ship, owner) {
  for (const k of Object.keys(owner.items)) if (S.canProcess(k) && owner.items[k] > 0 && !S.processOn(owner, k)) send(ship, { type: "process", structure: owner.id, item: k, on: true });
}
function kits(ship) {
  switchOn(ship, ship);
  const kit = ship.pieces.find((q) => q.block === "cockpit");
  const off = welded("furnace") && supply() >= 1 && (ship.items.Carbon || 0) >= S.FUEL_RESERVE;
  if (kit && !!kit.paused !== off) send(ship, { type: "pause", structure: ship.id, id: kit.id, on: off });
}

// ---- the ground start: the leader founds the base on the landing face; the rovers mine there ----
function opening() {
  if (base) return;
  if (!send(lead, { type: "found" })) {
    base = state.structures.filter((s) => s.by === lead.name).at(-1);
    for (const s of ships.slice(1)) send(lead, { type: "access", structure: base.id, member: s.id, role: "crew" });
    mark("BASE FOUNDED");
    return;
  }
  // No room here: drive toward the face's middle and try again.
  if (!lead.order) { const L = S.layoutOf(state, homeP, landing); send(lead, { type: "pilot", on: true, turn: 0, thrust: 1 }); void L; }
}

// ---- the loop ----
const LIMIT = LIMIT_H * 3600;
let warped = false;
console.log(`seed ${SEED}, ${PLAYERS} players, home ${homeP.name} (${S.facesOf(homeP.shape).length} faces), moon ${moon?.name}, depot ${npc.name} at ${S.planetById(state, npc.planet).name}`);
while (state.t < LIMIT && !warped) {
  for (let n = Math.round(DECIDE / S.DT); n > 0; n--) S.step(state, S.DT);
  opening();
  if (!base) continue;
  if (VERBOSE && Math.round(state.t) % 300 === 0) say(`next ${nextEntry()?.join(" ")} needs ${JSON.stringify(needs())} pool ${S.totalOf(items())}/${S.structureCapacity(base)} power ${supply().toFixed(1)}/${demand()} tasks ${ships.map((s) => `${s.name}:${task.get(s)?.kind ?? "-"} ${task.get(s)?.ore ?? task.get(s)?.give ?? ""} ${task.get(s)?.phase ?? ""}`).join(", ")}`);
  for (const ship of ships) {
    if (welded("warpDrive", ship)) continue; // the warp ship goes for the lane (below)
    let t = task.get(ship);
    if (t?.phase === "done" || (t && state.t - t.started > TASK_LIMIT)) { if (t.phase !== "done") say(`${ship.name} gave up ${t.kind} ${t.ore ?? t.give} at ${t.phase}`); task.delete(ship); t = null; ship.order = null; }
    if (!t) {
      // A ship the next entry needs at the base waits there; the rest take a task.
      const entry = nextEntry(), learnable = (e) => !e || S.isKnown(state, lead, e[0]) || S.dataOf(state, lead) >= S.priceOf(e[0]);
      const wanted = entry?.[1] && (entry[1] === "lead" ? ship === lead : !done.has(ship.id)) && !S.costShortfall([pool()], entryCost(entry)) && learnable(entry);
      const laden = S.cargoToUnload(ship) > 0 && Object.entries(ship.items).some(([k, n]) => n > keepOf(ship, k) && k !== "Carbon" && !forKit(ship, k));
      if (ship === lead || wanted || laden) { if (!goHome(ship)) continue; }
      if (!(ship === lead && entry && !S.costShortfall([pool()], entryCost(entry)) && learnable(entry))) { t = assign(ship); if (t) { t.started = state.t; task.set(ship, t); say(`${ship.name} -> ${t.kind} ${t.ore ?? t.give}${t.body ? ` on ${t.body.name} face ${t.face}` : ""}`); } }
    }
    if (t?.kind === "mine") runMine(ship, t);
    if (t?.kind === "clear") runClear(ship, t);
    if (t?.kind === "sample") runSample(ship, t);
    else if (t?.kind === "trade") runTrade(ship, t);
    if (S.nearStructure(state, ship, base)) { unload(ship); relieve(ship); refuel(ship); tend(ship); }
    kits(ship);
  }
  frameAhead();
  build();
  // The warp: the ship with the core takes the first lane, once it holds a jump's Quintessence.
  const ready = ships.find((s) => welded("warpDrive", s));
  if (ready && !ready.warp && ready.sectorIndex === state.galaxy.home) {
    const [to] = S.neighboursOf(S.galaxy(state), state.galaxy.home);
    if ((ready.items[JUMP.item] || 0) < JUMP.n) { if (S.nearStructure(state, ready, base)) { refuel(ready); tend(ready); } else goHome(ready); }
    else if (ready.pad) send(ready, { type: "undock" });
    else if (ready.surface && !ready.order) send(ready, { type: "land", on: false });
    else if (!ready.order) send(ready, { type: "order", kind: "warp", target: String(to) });
  }
  if (ships.some((s) => s.sectorIndex !== state.galaxy.home)) { mark("WARP"); warped = true; }
}

const by = (w) => milestones.find((m) => m.what === w);
const mined = {}, held = {};
for (const b of bodies) S.facesOf(b.shape).forEach((_, k) => { const lay = S.layoutOf(state, b, k), left = state.surfaces[S.surfaceKey(b.id, k)]?.fields; lay.fields.forEach((f, i) => { held[f.ore] = (held[f.ore] || 0) + f.amount; mined[f.ore] = (mined[f.ore] || 0) + (left ? f.amount - left[i] : 0); }); });
console.log(`mined ${Object.values(mined).reduce((a, n) => a + n, 0)} ore: ${Object.entries(mined).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}/${held[k]}`).join(", ")}`);
console.log(`\n${warped ? "warped" : "did not warp"} after ${hm(state.t)} of sim time; the base's pool: ${JSON.stringify(items())}`);
if (!warped) {
  for (const sh of ships) { const t = task.get(sh); console.log(`  ${sh.name}: ${sh.surface ? `on ${sh.surface}:${sh.face}` : sh.holding ? `holding ${sh.holding}` : "flying"} pad ${sh.pad?.structure ?? "-"} order ${sh.order?.kind ?? "-"} ${sh.order?.exe ?? ""} task ${t ? `${t.kind} ${t.ore ?? t.give} ${t.phase}` : "-"} cargo ${JSON.stringify(sh.items)} cap ${S.shipCap(sh)} reach ${S.shipReach(state, sh)}`); }
  const bc = {}; for (const st of [base, ...ships].filter(Boolean)) for (const q of st.pieces) if (q.welded) bc[q.block] = (bc[q.block] || 0) + 1;
  console.log(`  welded ${JSON.stringify(bc)}`);
  const ne = nextEntry();
  if (base && ne) console.log(`  next ${ne.join(" ")}: ${S.costShortfall([pool()], entryCost(ne))}; power ${supply().toFixed(1)}/${demand()}; machines ${base.pieces.filter((q) => S.blockOf(q.block).draws).map((q) => `${q.block}${q.paused ? "-paused" : ""}${q.dark ? "-dark" : ""}${q.batch ? "-busy" : ""}`).join(",")}`);
  console.log(`  log: ${state.log.slice(-6).join(" | ")}`);
  console.log(`FAIL the crew did not reach warp within ${LIMIT_H} h (at step ${step}: ${PLAN[step]?.join(" ")}; needs ${JSON.stringify(needs())})`); process.exitCode = 1;
} else if (by("WARP").t < MIN_H * 3600) { console.log(`FAIL the crew reached warp in ${hm(by("WARP").t)}, under ${MIN_H} h: the climb is too short (plan 36)`); process.exitCode = 1; }
else console.log(`ok   the crew reached warp in ${hm(by("WARP").t)}, within ${LIMIT_H} h`);
