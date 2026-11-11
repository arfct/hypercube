// Trade tables (plan 64, Proposed 6): no base's table can be walked in a circle for a gain. Over 20
// world seeds, every sector's NPC base (Depots on the rim, Works in the middle, Archives at the
// core, and the home base with its Supply and Import rows) is searched at each standing 0 to 10 for
// a cycle of rows whose rates multiply to 1 or more; then the home base's closest pair is traded
// through the sim's own validator at standing 10, and the cargo must not grow.
// Usage: node scripts/check-trade.mjs (after npm run build:sim)
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, act, visitSector, planetAt, galaxyOf, npcSectors, npcBaseOf, npcBaseById, structureById, standingOf, rowTakes, HOLD_RADII, STANDING_MAX } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}`); };

// Every simple cycle of rows (each row an edge from what it takes to what it gives) with its rate:
// the units given over the units taken, multiplied round the cycle. 1 or more is a loop that pays.
function cycles(rows, standing) {
  const edges = rows.map((r, i) => ({ i, from: r.take, to: r.give, rate: r.giveN / rowTakes(r, standing), open: standing >= r.standing }));
  const out = [];
  const walk = (start, at, path, rate) => {
    for (const e of edges) {
      if (!e.open || e.from !== at || path.includes(e.i) || e.i < path[0]) continue;
      if (e.to === start) { out.push({ rows: [...path, e.i], rate: rate * e.rate }); continue; }
      if (path.some((k) => rows[k].take === e.to)) continue;
      walk(start, e.to, [...path, e.i], rate * e.rate);
    }
  };
  edges.forEach((e) => { if (!e.open) return; if (e.to === e.from) out.push({ rows: [e.i], rate: e.rate }); else walk(e.from, e.to, [e.i], e.rate); });
  return out;
}
const rowText = (r, standing) => `${rowTakes(r, standing)} ${r.take} for ${r.giveN} ${r.give}`;

const kinds = {}, bad = [];
let bases = 0, tables = 0, pairs = 0, worst = 0;
const SEEDS = Array.from({ length: 20 }, (_, k) => `trade-${k}`);
for (const seed of SEEDS) {
  const state = createWorld(seed, 0), g = galaxyOf(seed, state.galaxy.count);
  for (const i of npcSectors(g)) {
    const base = npcBaseOf(g, i, visitSector(state, i));
    if (!base) continue;
    bases++; kinds[`${base.kind}${i === g.home ? " (home)" : ""}`] = (kinds[`${base.kind}${i === g.home ? " (home)" : ""}`] || 0) + 1;
    for (let standing = 0; standing <= STANDING_MAX; standing++) {
      tables++;
      for (const c of cycles(base.rows, standing)) {
        if (c.rows.length === 2) pairs++;
        worst = Math.max(worst, c.rate);
        if (c.rate >= 1 - 1e-9) bad.push(`${seed} ${base.name} standing ${standing}: ${c.rows.map((k) => rowText(base.rows[k], standing)).join(", then ")} (x${c.rate.toFixed(2)})`);
      }
    }
  }
}
console.log(`${bases} bases over ${SEEDS.length} seeds: ${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(", ")}; ${tables} tables searched, ${pairs} two-row cycles, best cycle x${worst.toFixed(2)}`);
for (const l of bad.slice(0, 12)) console.log(`     ${l}`);
check(`no base's table has a cycle that returns what it took or more, at any standing 0 to ${STANDING_MAX} (${bad.length} found)`, bad.length === 0);
check("every kind of base was searched: a Depot, a Works, an Archive and a home base", ["Depot", "Works", "Archive"].every((k) => kinds[k] > 0) && Object.keys(kinds).some((k) => k.endsWith("(home)")));

// A row's take never rises with standing and never passes its listed rate.
{
  let ok = true;
  for (const seed of SEEDS.slice(0, 5)) {
    const state = createWorld(seed, 0), g = galaxyOf(seed, state.galaxy.count), base = npcBaseOf(g, g.home, state.sectors[g.home]);
    for (const r of base.rows) for (let s = 1; s <= STANDING_MAX; s++) if (rowTakes(r, s) > rowTakes(r, s - 1) || rowTakes(r, 0) !== r.takeN || rowTakes(r, s) < 1) ok = false;
  }
  check("a row takes its listed rate at standing 0, and never more as standing rises", ok);
}

// Played through the sim: at the home base at standing 10, the two rows that turn the same pair of
// goods into each other are traded round and round; the cargo ends no larger than it began.
for (const seed of SEEDS.slice(0, 3)) {
  const state = createWorld(seed, 0), sector = state.sectors[state.galaxy.home], base = npcBaseById(state, `npc-${state.galaxy.home}`), npc = structureById(state, base.id);
  const pair = cycles(base.rows, STANDING_MAX).filter((c) => c.rows.length === 2).sort((a, b) => b.rate - a.rate)[0];
  if (!pair) { check(`${seed}: the home base has a pair of rows to trade round`, false); continue; }
  const [a, b] = pair.rows.map((k) => base.rows[k]);
  const p = sector.planets.find((q) => q.id === npc.planet), ship = spawnFlyer(state, "ALPHA"), { pos, vel } = planetAt(p, state.t);
  Object.assign(ship, { landed: null, holding: p.id, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y });
  ship.pieces.push(...[0, 1, 2, 3].map((k) => ({ id: `cg${k}`, x: k, y: 0, z: 2, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "", block: "cargo" })));
  ship.items = { ...ship.items, [a.take]: 8, [b.take]: 8 };
  const docked = act(state, ship, { type: "dock" });
  ((state.trade ??= { standing: {}, exotic: {} }).standing[base.id] ??= {})[ship.crew?.crewId ?? "unknown"] = STANDING_MAX;
  // After each round both goods are compared with the start: a round that leaves no less of either
  // and more of one has made goods from nothing.
  const held = () => [ship.items[a.take] || 0, ship.items[b.take] || 0];
  let rounds = 0, gained = null;
  for (let k = 0; k < 40; k++) {
    if (act(state, ship, { type: "trade", row: pair.rows[0] })) break;
    if (act(state, ship, { type: "trade", row: pair.rows[1] })) break;
    rounds++;
    const [x, y] = held();
    if (x >= 8 && y >= 8 && x + y > 16) gained ??= `round ${rounds}: ${x} ${a.take}, ${y} ${b.take}`;
  }
  check(`${seed}: ${base.name} at standing ${standingOf(state, base.id, ship.crew?.crewId ?? "unknown")}, ${rowText(a, STANDING_MAX)} and back (${rowText(b, STANDING_MAX)}), ${rounds} rounds from 8 of each: never ahead (${gained ?? `ends ${held().join(" and ")}`}${docked ? `, dock: ${docked}` : ""})`, !docked && rounds > 0 && !gained);
}

console.log(failures ? `\n${failures} FAILED` : "\nok   no trade table can be cycled for a gain");
process.exit(failures ? 1 : 0);
