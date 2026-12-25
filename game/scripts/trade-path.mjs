// NPC bases and trade (plans 33, 36 and 49, exit tests): which sectors hold a base and what it
// trades, from the seed alone; the home sector's base docked at with the cargo kept aboard; a row
// refused for standing and allowed after trades, its rate lowered by standing; the Exotic row's
// daily cap; a full cargo; the base refusing edits; the Isotope paying for the Mk.5; a stored
// world gaining its bases without anything moving; a warp's new sector gaining its own.
// Usage: node scripts/trade-path.mjs (after npm run build:sim)
import { allow } from "./lib/waits.mjs";
import { spawnFlyer, flyer } from "./flyer.mjs";
import { createWorld, spawnShip, act, step, upgradeState, visitSector, planetAt, galaxyOf, npcSectors, npcBaseOf, npcBaseById, neighboursOf, standingOf, rowTakes, canTrade, shortfall, structureById, isNpcBase, itemOf, blockOf, HOME_SUPPLY, HOME_IMPORTS, BLOCKS, DRONE_COST, transferCount, canUnloadAll, poolNote, HOLD_RADII, DT, EXOTIC_DAILY, DAY_SECONDS } from "../client/sim/index.js";

import { primaryAction } from "../client/actions.js";

let failures = 0;
const check = (label, ok) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}`); };
const home = (s) => s.sectors[s.galaxy.home];

// Placement over 20 world seeds.
{
  let others = 0, withBase = 0, homeOk = true, nearOk = true, kindsOk = true, same = true, supplyOk = true;
  for (let k = 0; k < 20; k++) {
    const seed = `trade-${k}`, g = galaxyOf(seed), set = npcSectors(g);
    if (!set.has(g.home)) homeOk = false;
    if (!neighboursOf(g, g.home).some((i) => set.has(i))) nearOk = false;
    for (const gs of g.sectors) if (gs.index !== g.home) { others++; if (set.has(gs.index)) withBase++; }
    const s = createWorld(seed, 0), b = npcBaseOf(g, g.home, home(s)), b2 = npcBaseOf(galaxyOf(seed), g.home, createWorld(seed, 0).sectors[g.home]);
    if (JSON.stringify(b) !== JSON.stringify(b2)) same = false;
    if ((b.region === "rim" && b.sells !== "Isotope") || (b.region === "middle" && b.sells !== "Lattice")) kindsOk = false;
    if (b.rows.length < 5 || b.rows[3].take !== b.rows[2].give) kindsOk = false;
    // The home base's Supply rows follow the five: Carbon and Aluminum ingot always, a later metal the sector has no ore of;
    // then its Import rows, one for each of HOME_IMPORTS, at the Exotic row's standing, taking what that row takes.
    const supply = b.rows.slice(5).filter((r) => r.shape !== "Import"), imports = b.rows.slice(5 + supply.length);
    if (!supply.every((r) => r.shape === "Supply" && HOME_SUPPLY.includes(r.give) && r.standing === 0 && r.take !== r.give) || !["Carbon", "Aluminum ingot"].every((g) => supply.some((r) => r.give === g))) supplyOk = false;
    if (imports.map((r) => r.give).join() !== HOME_IMPORTS.join() || !imports.every((r) => { const ex = b.rows.find((x) => x.shape === "Exotic"); return r.shape === "Import" && r.take === ex?.take && r.standing === ex?.standing; })) supplyOk = false;
  }
  const share = withBase / others;
  check("every world has an NPC base in its home sector", homeOk);
  check("every home has a neighbour with an NPC base", nearOk);
  check(`about a third of the other sectors hold one (${(share * 100).toFixed(0)}%)`, share > 0.25 && share < 0.45);
  check("a seed gives the same base and table every time", same);
  check("rim bases sell the Isotope, middle the Lattice; the Composite row gives what the Exotic row takes", kindsOk);
  check("every home base adds Supply rows for Carbon and Aluminum ingot (and a later metal its sector lacks) after the five, then Import rows for Lattice and Hydrogen", supplyOk);
}

// A world, a ship holding at the home NPC base's planet, docked on its pad.
function docked(seed = "trade") {
  const s = createWorld(seed, 0), sec = home(s), base = npcBaseById(s, `npc-${s.galaxy.home}`), npc = structureById(s, base.id);
  const p = sec.planets.find((q) => q.id === npc.planet), ship = spawnFlyer(s, "ALPHA");
  const { pos, vel } = planetAt(p, s.t);
  Object.assign(ship, { landed: null, holding: p.id, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y });
  return { s, base, npc, p, ship };
}
{
  const { s, base, npc, p, ship } = docked();
  check(`the home sector holds ${base.name}, a ${base.kind} at ${p.name}, the outermost planet`, isNpcBase(npc) && npc.plane === "space" && p === home(s).planets.at(-1));
  check("it has two pads and a Computer", npc.pieces.filter((q) => q.block === "pad").length === 2 && npc.pieces.some((q) => q.block === "computer" && q.welded));
  ship.items = { Carbon: 6, [base.rows[0].take]: 9 };
  const before = JSON.stringify(ship.items);
  const r = act(s, ship, { type: "dock" });
  check(`Dock sets the ship on its pad (${r ?? "accepted"})`, r === null && ship.pad?.structure === base.id);
  check("and the cargo stays aboard: the base's pool never joins it", JSON.stringify(ship.items) === before && Object.keys(npc.items).length === 0);
  check(`nothing can be left in its pool (${act(s, ship, { type: "transfer", structure: npc.id, item: base.rows[0].take, n: 1, to: "base" })})`, act(s, ship, { type: "transfer", structure: npc.id, item: base.rows[0].take, n: 1, to: "base" }) === `USE TRADE AT ${npc.name.toUpperCase()}` && Object.keys(npc.items).length === 0);
  npc.items[base.sells] = 3;
  check("nor taken from it: the inventory sheet's take greys with USE TRADE", transferCount(s, ship, npc.id, base.sells, 1, "ship") === `USE TRADE AT ${npc.name.toUpperCase()}` && canUnloadAll(s, ship, npc.id) === `USE TRADE AT ${npc.name.toUpperCase()}`);
  check("and the sheet's note under its name says so", poolNote(npc, ship) === "GOODS FOR GOODS: USE TRADE");
  delete npc.items[base.sells];
  const prim = primaryAction(s, ship, { level: "structure", focusId: npc.id, selection: null, editing: false, pilotOn: false });
  check(`docked there, the large button reads ${prim && prim.label}`, prim && prim.id === "trade" && prim.label === `TRADE AT ${base.name}` && !prim.reason);
  // Plan 59: the large button does not read the tier, so it reads TRADE at the ship tier too; build mode has none.
  check("at the ship tier the large button is the same Trade (it reads no tier)", primaryAction(s, ship, { level: "ship", focusId: ship.id, selection: null, editing: false, pilotOn: false })?.label === primaryAction(s, ship, { level: "structure", focusId: null, selection: null, editing: false, pilotOn: false })?.label);
  check("in build mode there is no large act", primaryAction(s, ship, { selection: null, editing: true, pilotOn: false }) === null);
  check("the base refuses edits", act(s, ship, { type: "place", structure: npc.id, piece: { id: "x1", x: 0, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", block: "armor" } }) === "NOT YOUR BASE");

  const staple = base.rows[0], exoticAt = base.rows.findIndex((r) => r.shape === "Exotic"), ex = base.rows[exoticAt];
  check(`the Exotic row is refused at standing 0 with the reason (${canTrade(s, ship, exoticAt)})`, canTrade(s, ship, exoticAt) === `NEEDS STANDING ${ex.standing}, HAVE 0`);
  const t1 = act(s, ship, { type: "trade", row: 0 });
  check(`the Staple row takes ${staple.takeN} ${staple.take} and gives ${staple.giveN} ${staple.give} (${t1 ?? "accepted"})`, t1 === null && (ship.items[staple.take] || 0) === 9 - staple.takeN + (staple.give === staple.take ? staple.giveN : 0) && ship.items[staple.give] >= staple.giveN);
  check("standing at the base rises to 1, and the log says what was traded", standingOf(s, base.id, ship.crew.crewId) === 1 && s.log.at(-1).startsWith(`TRADE: ${base.name} TOOK`));
  check(`a shortfall is refused by name (${canTrade(s, ship, 0)})`, /^NEED \d+ .+, HAVE \d+$/.test(canTrade(s, ship, 0) ?? ""));
  const buyAt = base.rows.findIndex((r) => r.shape === "Buy-back"), buy = base.rows[buyAt];
  ship.items = { Carbon: 6, [buy.take]: 1, Quartz: 13 };
  check(`a trade that would overfill the hold is refused (${canTrade(s, ship, buyAt)})`, canTrade(s, ship, buyAt) === "CARGO FULL");
  ship.items = { Carbon: 6, [staple.take]: 5 };
  for (let i = 0; i < 2; i++) { ship.items[staple.take] = 5; ship.items[staple.give] = 0; delete ship.items[staple.give]; act(s, ship, { type: "trade", row: 0 }); }
  check(`after three trades standing is 3 and the Exotic row opens`, standingOf(s, base.id, ship.crew.crewId) === 3 && canTrade(s, ship, exoticAt) !== `NEEDS STANDING ${ex.standing}, HAVE 3`);
  check(`standing lowers what a row takes (${rowTakes(staple, 0)} at 0, ${rowTakes(staple, 10)} at 10), never under 1`, rowTakes(staple, 10) < rowTakes(staple, 0) && rowTakes({ ...staple, takeN: 1 }, 10) === 1);
  ship.items = { Carbon: 6, [ex.take]: 12 };
  let got = 0;
  for (let i = 0; i < EXOTIC_DAILY; i++) if (act(s, ship, { type: "trade", row: exoticAt }) === null) got++;
  check(`the Exotic row gives ${got} ${ex.give} (${itemOf(ex.give).symbol}) for ${ex.take}`, got === EXOTIC_DAILY && ship.items[ex.give] === EXOTIC_DAILY);
  check(`and refuses a third the same day (${canTrade(s, ship, exoticAt)})`, /A DAY: COME BACK TOMORROW$/.test(canTrade(s, ship, exoticAt) ?? ""));
  s.t += DAY_SECONDS;
  check("and opens again the next day", canTrade(s, ship, exoticAt) === null || /^NEED/.test(canTrade(s, ship, exoticAt)));
  const carbonAt = base.rows.findIndex((r) => r.take === "Carbon");
  if (carbonAt >= 0) {
    const need = rowTakes(base.rows[carbonAt], standingOf(s, base.id, "ALPHA"));
    ship.items = { Carbon: 6 + need - 1 };
    check(`the fuel reserve is never traded away (${canTrade(s, ship, carbonAt)})`, canTrade(s, ship, carbonAt) === `NEED ${need} CARBON, HAVE ${need - 1}`);
  }
  // The Isotope pays for the top tier: the Computer Mk.5's and the Foundry's costs name it, one each;
  // the Folding Core takes Gold and the Lattice the home base imports instead.
  ship.items = { Carbon: 6 };
  const without = (id) => Object.fromEntries(Object.entries(blockOf(id).cost).filter(([k]) => k !== "Isotope"));
  const owned = { id: "own", name: "OWN", planet: p.id, plane: "space", x: 0, y: 0, by: "ALPHA", pieces: [], items: without("computer5"), foundedAt: 0, lastPad: {} };
  check(`the Computer Mk.5 needs an Isotope (${shortfall(ship, owned, "computer5")})`, shortfall(ship, owned, "computer5") === "NEED 1 ISOTOPE, HAVE 0");
  check(`so does the Foundry (${shortfall(ship, { ...owned, items: without("foundry") }, "foundry")})`, shortfall(ship, { ...owned, items: without("foundry") }, "foundry") === "NEED 1 ISOTOPE, HAVE 0");
  check("the Folding Core takes no Isotope but Gold 10 and Lattice 2", !("Isotope" in blockOf("warpDrive").cost) && blockOf("warpDrive").cost.Gold === 10 && blockOf("warpDrive").cost.Lattice === 2);
  ship.items.Isotope = 1;
  check("and is paid for once one is traded for", shortfall(ship, owned, "computer5") === null);

  // A ship docked at an NPC base keeps its own grid: its Crucible refines, the base runs nothing.
  ship.items = { Carbon: 6, "Aluminum ore": 3 }; allow(ship, "Aluminum ore");
  ship.pieces.push({ id: "wait", x: 12, y: 12, z: 2, kind: "cube", dir: "", orient: 0, profile: "straight", color: "", welded: false, by: ship.name, block: "battery" }); // plan 72: a frame waits on the ingot
  for (let i = 0; i < Math.ceil(11 / DT); i++) step(s, DT);
  check("a docked ship's Crucible refines in its own cargo; the base gains nothing", ship.items["Aluminum ingot"] === 1 && Object.keys(npc.items).length === 0 && !npc.power);
  check("Undock lifts off the NPC pad", act(s, ship, { type: "undock" }) === null && !ship.pad);
  check("trading off the pad is refused", canTrade(s, ship, 0) === "DOCK AT A TRADING BASE");
}

// A stored world from before NPC bases: nothing moves, the bases arrive; upgrading twice adds nothing.
{
  const s = createWorld("stored trade", 0), ship = spawnFlyer(s, "OLD");
  const old = structuredClone(s); delete old.trade; old.structures = old.structures.filter((q) => !isNpcBase(q)); old.v = 11; for (const sh of old.ships) for (const q of sh.pieces) { q.x -= 4; q.y -= 4; } // stored on the 5-cell ship grid
  upgradeState(old);
  check(`an old world gains its home NPC base and trade state, at v${old.v}`, old.v >= 13 && old.trade && JSON.stringify(old.structures) === JSON.stringify(s.structures));
  check("and keeps its ships and planets", JSON.stringify(old.ships) === JSON.stringify(s.ships) && JSON.stringify(home(old).planets) === JSON.stringify(home(s).planets) && ship);
  upgradeState(old);
  check("upgrading again adds nothing", old.structures.length === s.structures.length);
}

// A sector reached by warp gains its base when the seed gives it one.
{
  const s = createWorld("trade", 0), g = galaxyOf(s.seed), set = npcSectors(g), i = [...set].find((x) => x !== g.home);
  visitSector(s, i);
  check(`visiting sector ${i} adds its NPC base`, !!structureById(s, `npc-${i}`) && structureById(s, `npc-${i}`).planet.startsWith(`s${i}p`));
  const j = g.sectors.find((x) => !set.has(x.index)).index;
  visitSector(s, j);
  check(`visiting sector ${j}, which rolled none, adds none`, !structureById(s, `npc-${j}`));
}

// Whatever the drone build and the blocks cost of the exotics, the home sector's NPC base or one a
// lane away trades for it, on every seed: nothing the climb needs is only sold far away.
{
  const exotics = ["Isotope", "Lattice", "Culture"], wanted = new Set();
  for (const k of Object.keys(DRONE_COST)) if (exotics.includes(k)) wanted.add(k);
  for (const b of BLOCKS) for (const k of Object.keys(b.cost)) if (exotics.includes(k)) wanted.add(k);
  let short = [];
  for (let k = 0; k < 20; k++) {
    const s = createWorld(`near-${k}`, 0), g = galaxyOf(s.seed, s.galaxy.count), set = npcSectors(g), gives = new Set();
    for (const i of [g.home, ...neighboursOf(g, g.home)].filter((x) => set.has(x))) { visitSector(s, i); for (const r of npcBaseOf(g, i, s.sectors[i]).rows) gives.add(r.give); }
    short.push(...[...wanted].filter((e) => !gives.has(e)).map((e) => `${s.seed}: ${e}`));
  }
  check(`every exotic a block or the drone costs (${[...wanted].join(", ") || "none"}) is traded at home or a lane away on 20 seeds${short.length ? ": " + short.slice(0, 3).join("; ") : ""}`, short.length === 0);
  check("the drone build costs no exotic: it is made from what the home sector gives", Object.keys(DRONE_COST).every((k) => !exotics.includes(k)));
}

console.log(failures ? `${failures} trade checks failed` : "trade path ok");
process.exitCode = failures ? 1 : 0;
