// Plan 50's Core tiers, headless: the tier gate on welding (NEEDS A CORE MK.2), the upgrade by
// placing a higher Computer (its cost paid, the old one's returned, one Core left), the higher Cores'
// Power draw and the base working at Mk.1 while its Core is dark, the downgrade, a ship's blocks
// taking the docked base's tier, and the Core staying. Usage: node scripts/cores-path.mjs
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, spawnShip, step, placePiece, weldPiece, removePiece, planetAt, lightAt, coreTier, builtTier, tierNeeded, weldTierReason, lockReason, DT, PIECE_COLORS } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
let seq = 0;
const piece = (block, x, y = 0, extra = {}) => ({ id: `p${seq++}`, x, y, z: 0, kind: block === "solar" || block === "pad" ? "flat" : "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "TEST", block, weldedAt: seq, ...extra });
const frame = (block, x, y = 1) => ({ id: `f${seq++}`, x, y, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
const cores = (s) => s.pieces.filter((q) => q.welded && /^computer/.test(q.block));

// A base in a planet's space with a ship that flies holding there, in reach of it. The planet is
// the one whose light is nearest 1 (plan 48), so Power reads as it did at the rim point.
function world(blocks, items = {}) {
  const state = createWorld("cores", Date.now()), sec = state.sectors[state.galaxy.home];
  const p = [...sec.planets].sort((a, b) => Math.abs(lightAt(state, state.galaxy.home, planetAt(a, 0).pos) - 1) - Math.abs(lightAt(state, state.galaxy.home, planetAt(b, 0).pos) - 1))[0];
  const base = { id: "tb", name: "TEST BASE", planet: p.id, plane: "space", x: 0, y: 0, by: "TEST", pieces: [...blocks.map((b, i) => piece(b, i)), piece("computer", 11, 11)], items: { ...items }, foundedAt: 0, lastPad: {} };
  state.structures.push(base);
  const ship = spawnFlyer(state, "TIER"), { pos } = planetAt(p, state.t);
  Object.assign(ship, { holding: p.id, x: pos.x + p.radius * 2, y: pos.y });
  ship.items = {};
  return { state, base, ship };
}

check("stages set the tiers (plan 36): S1 Mk.1 to S5 Mk.5", tierNeeded("alembic") === 1 && tierNeeded("computer2") === 1 && tierNeeded("battery") === 2 && tierNeeded("computer3") === 2 && tierNeeded("drill") === 3 && tierNeeded("computer4") === 3 && tierNeeded("refinery") === 4 && tierNeeded("thrusterMk3") === 4 && tierNeeded("warpDrive") === 5);

// The gate and the upgrade.
{
  const { state, base, ship } = world(["solar", "solar"], { Stone: 10, Glass: 7, "Copper ingot": 81, "Iron ingot": 40, "Aluminum ingot": 6, "Zinc ingot": 40 });
  check("a new base works at Mk.1", coreTier(base) === 1 && builtTier(base) === 1);
  check("a Computer Mk.2 is locked until a Furnace is welded", lockReason(state, "computer2") === "WELD A FURNACE FIRST" && placePiece(state, ship, "tb", frame("computer2", 5)) === "WELD A FURNACE FIRST");
  state.unlocked.push("furnace");
  const bat = frame("battery", 3);
  check("a Battery frame can be laid on a Mk.1 base", placePiece(state, ship, "tb", bat) === null);
  check("its weld is refused with NEEDS A CORE MK.2", weldPiece(state, ship, "tb", bat.id) === "NEEDS A CORE MK.2" && !base.pieces.find((q) => q.id === bat.id).welded && base.items["Zinc ingot"] === 40);
  check("the client asks the same question", weldTierReason(state, ship, "tb", "battery") === "NEEDS A CORE MK.2" && weldTierReason(state, ship, "tb", "alembic") === null);
  check("a Computer Mk.3 on a Mk.1 base is refused with NEEDS A CORE MK.2", (state.unlocked.push("alembic"), placePiece(state, ship, "tb", frame("computer3", 6))) === "NEEDS A CORE MK.2");
  const short = { ...base.items }; base.items["Copper ingot"] = 1;
  { const why = placePiece(state, ship, "tb", frame("computer2", 5)); check("a Computer Mk.2 short of its cost is refused with the shortfall", why === "NEED 20 COPPER INGOT, HAVE 1", why); }
  base.items = short;
  const mk2 = frame("computer2", 5);
  check("placing a Computer Mk.2 upgrades the Core at once", placePiece(state, ship, "tb", mk2) === null && cores(base).length === 1 && cores(base)[0].block === "computer2" && base.pieces.find((q) => q.id === mk2.id).welded);
  check("paying its cost and returning the Mk.1's", base.items.Stone === 10 - 6 + 2 && base.items["Copper ingot"] === 81 - 20 && base.items["Iron ingot"] === 20 && base.items.Glass === 7 - 4 + 1, JSON.stringify(base.items));
  check("the log names the upgrade", state.log.at(-1).includes("CORE TO COMPUTER MK.2"));
  run(state, 1);
  check("a Computer Mk.2 draws 2 U/s and works at Mk.2", base.power.demand === 2 && coreTier(base) === 2, JSON.stringify(base.power));
  check("the Battery now welds", weldPiece(state, ship, "tb", bat.id) === null && base.pieces.find((q) => q.id === bat.id).welded && base.items["Zinc ingot"] === 39);
  check("grinding the last Computer Mk.2 is refused", removePiece(state, ship, "tb", mk2.id) === "THE COMPUTER STAYS");
}

// Power: a Computer Mk.4 (8 U/s) and a Refinery (4 U/s) on Solar panels at about 1 U/s each.
{
  const { state, base, ship } = world(["solar", "solar", "solar", "solar", "solar", "solar", "solar", "solar", "refinery"], { "Iron ore": 30 });
  const core = base.pieces.find((q) => q.block === "computer"); core.block = "computer4";
  const refinery = base.pieces.find((q) => q.block === "refinery");
  run(state, 1);
  check("with eight panels for 12 U/s asked, the Refinery is dark and the Core lit", refinery.dark === true && !core.dark && coreTier(base) === 4, JSON.stringify(base.power));
  base.pieces.push(...[0, 1, 2, 3, 4].map((x) => piece("solar", x, 2)));
  run(state, 7);
  check("with thirteen it refines", !refinery.dark && (base.items["Iron ingot"] ?? 0) >= 2, JSON.stringify(base.items));
  base.pieces = base.pieces.filter((q) => q.block !== "solar");
  run(state, 1);
  check("cutting the Power darkens the Core, and the base works at Mk.1", core.dark === true && coreTier(base) === 1 && refinery.dark === true);
  check("a dark Core refuses stage 4 welds", weldTierReason(state, ship, "tb", "refinery") === "NEEDS A CORE MK.4");
  base.pieces.push(...[0, 1, 2, 3, 4, 5, 6, 7].map((x) => piece("solar", x, 3)));
  run(state, 1);
  check("restoring eight panels lights the Core before the Refinery", !core.dark && coreTier(base) === 4 && refinery.dark === true);
  base.items.Stone = 2; base.items.Glass = 1; // the Mk.1's cost
  const mk1 = frame("computer", 9, 9), before = base.items["Zinc ingot"] ?? 0;
  check("placing a Mk.1 Computer downgrades: the Mk.4's cost comes back", placePiece(state, ship, "tb", mk1) === null && cores(base).length === 1 && cores(base)[0].block === "computer" && base.items["Zinc ingot"] === before + 40);
  run(state, 1);
  check("a Refinery above the tier goes dark, not away", refinery.dark === true && base.pieces.includes(refinery) && coreTier(base) === 1);
}

// A ship's blocks take the tier of the base it is docked at.
{
  const { state, base, ship } = world(["pad", "solar", "solar", "solar", "solar", "solar", "solar"], { "Aluminum ingot": 12, Carbide: 2, Gold: 10, "Zinc ingot": 40, "Iron ingot": 40 });
  state.unlocked.push("furnace", "alembic");
  base.pieces.find((q) => q.block === "computer").block = "computer2";
  const pad = base.pieces.find((q) => q.block === "pad");
  const free = [0, 1, 2, 3, 4, 5].flatMap((x) => [0, 1, 2, 3, 4, 5].map((y) => [x, y])).find(([x, y]) => !ship.pieces.some((q) => q.x === x && q.y === y && q.z === 0));
  const drill = { ...frame("drill", free[0], free[1]) };
  ship.pieces.push({ ...drill, welded: false, by: ship.name });
  check("a Drill on a ship off any base is refused its weld (a ship works at Mk.1)", weldPiece(state, ship, ship.id, drill.id) === "NEEDS A CORE MK.3");
  ship.landed = null; ship.pad = { structure: base.id, piece: pad.id };
  run(state, 0.5);
  check("docked at a Mk.2 base, the same", weldPiece(state, ship, ship.id, drill.id) === "NEEDS A CORE MK.3");
  { const was = base.items.Gold; base.items.Gold = 0; const why = placePiece(state, ship, "tb", frame("computer3", 9, 9)); check("a Core upgrade short of its cost names the shortfall", why === "NEED 10 GOLD, HAVE 0", why); base.items.Gold = was; }
  check("placing a Computer Mk.3 on the base", placePiece(state, ship, "tb", frame("computer3", 9, 9)) === null);
  run(state, 0.5);
  check("docked at the Mk.3 base, the Drill welds from its pool", weldPiece(state, ship, ship.id, drill.id) === null && ship.pieces.find((q) => q.id === drill.id).welded);
  ship.pad = null;
  run(state, 0.5);
  check("undocked, the ship keeps its Drill", ship.pieces.find((q) => q.id === drill.id).welded);
}

// A new world has no Core of its own (plan 22): only the NPC bases', which run nothing (plan 49).
{
  const state = createWorld("tiers", Date.now());
  check("a new world has no player base, so no Core to upgrade", state.structures.every((s) => s.id.startsWith("npc-")));
}

console.log(failures ? `${failures} failures` : "all core tier checks pass");
process.exitCode = failures ? 1 : 0;
