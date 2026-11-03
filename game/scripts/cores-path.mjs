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

check("rungs set the tiers: R1 Mk.1, R2 Mk.2, R3 Mk.3", tierNeeded("lab") === 1 && tierNeeded("refinery") === 2 && tierNeeded("drill") === 2 && tierNeeded("reactor") === 3 && tierNeeded("thrusterMk2") === 3 && tierNeeded("computer4") === 3);

// The gate, the upgrade and Power.
{
  const { state, base, ship } = world(["solar", "solar"], { Steel: 12, Glass: 7, "Copper ingot": 81, "Aluminum ingot": 6, "Zinc ingot": 40, "Tungsten ingot": 40 });
  check("a new base works at Mk.1", coreTier(base) === 1 && builtTier(base) === 1);
  check("a Computer Mk.2 is locked until a Chemistry Lab is welded", lockReason(state, "computer2") === "WELD A CHEMISTRY LAB FIRST" && placePiece(state, ship, "tb", frame("computer2", 5)) === "WELD A CHEMISTRY LAB FIRST");
  state.unlocked.push("lab");
  const ref = frame("refinery", 3);
  check("a Refinery frame can be laid on a Mk.1 base", placePiece(state, ship, "tb", ref) === null);
  check("its weld is refused with NEEDS A CORE MK.2", weldPiece(state, ship, "tb", ref.id) === "NEEDS A CORE MK.2" && !base.pieces.find((q) => q.id === ref.id).welded && base.items.Steel === 12);
  check("the client asks the same question", weldTierReason(state, ship, "tb", "refinery") === "NEEDS A CORE MK.2" && weldTierReason(state, ship, "tb", "lab") === null);
  check("a Computer Mk.3 on a Mk.1 base is refused with NEEDS A CORE MK.2", (state.unlocked.push("refinery"), placePiece(state, ship, "tb", frame("computer3", 6))) === "NEEDS A CORE MK.2");
  const short = { ...base.items }; base.items["Copper ingot"] = 1;
  check("a Computer Mk.2 short of its cost is refused with the shortfall", placePiece(state, ship, "tb", frame("computer2", 5)) === "NEED 40 COPPER INGOT, HAVE 1");
  base.items = short;
  const mk2 = frame("computer2", 5);
  check("placing a Computer Mk.2 upgrades the Core at once", placePiece(state, ship, "tb", mk2) === null && cores(base).length === 1 && cores(base)[0].block === "computer2" && base.pieces.find((q) => q.id === mk2.id).welded);
  check("paying its cost and returning the Mk.1's", base.items["Aluminum ingot"] === 6 - 6 + 2 && base.items["Copper ingot"] === 81 - 40 && !base.items["Zinc ingot"] && base.items.Glass === 7 + 1, JSON.stringify(base.items));
  check("the log names the upgrade", state.log.at(-1).includes("CORE TO COMPUTER MK.2"));
  run(state, 1);
  check("a Computer Mk.2 draws 2 U/s and works at Mk.2", base.power.demand === 2 && coreTier(base) === 2, JSON.stringify(base.power));
  check("the Refinery now welds", weldPiece(state, ship, "tb", ref.id) === null && base.pieces.find((q) => q.id === ref.id).welded && !base.items.Steel);
  base.items["Iron ore"] = 30;
  run(state, 1);
  const refinery = base.pieces.find((q) => q.id === ref.id);
  check("with two Solar panels for 6 U/s asked, the Refinery is dark and the Core lit", refinery.dark === true && !cores(base)[0].dark && coreTier(base) === 2, JSON.stringify(base.power));
  base.pieces.push(piece("solar", 0, 2), piece("solar", 1, 2), piece("solar", 2, 2), piece("solar", 3, 2));
  run(state, 7);
  check("with six it refines", !refinery.dark && (base.items["Iron ingot"] ?? 0) >= 2, JSON.stringify(base.items));
  base.pieces = base.pieces.filter((q) => q.block !== "solar");
  run(state, 1);
  check("cutting the Power darkens the Core, and the base works at Mk.1", cores(base)[0].dark === true && coreTier(base) === 1 && refinery.dark === true);
  check("a dark Core refuses R2 welds", weldTierReason(state, ship, "tb", "refinery") === "NEEDS A CORE MK.2");
  check("grinding the last Computer Mk.2 is refused", removePiece(state, ship, "tb", mk2.id) === "THE COMPUTER STAYS");
  base.pieces.push(piece("solar", 0, 3), piece("solar", 1, 3));
  run(state, 1);
  check("restoring two panels lights the Core before the Refinery", !cores(base)[0].dark && coreTier(base) === 2 && refinery.dark === true);
  const mk1 = frame("computer", 7);
  const before = base.items["Copper ingot"] ?? 0;
  check("placing a Mk.1 Computer downgrades: the Mk.2's cost comes back", placePiece(state, ship, "tb", mk1) === null && cores(base).length === 1 && cores(base)[0].block === "computer" && base.items["Copper ingot"] === before + 40);
  run(state, 1);
  check("a Refinery above the tier goes dark, not away", refinery.dark === true && base.pieces.includes(refinery) && coreTier(base) === 1);
}

// A ship's blocks take the tier of the base it is docked at.
{
  const { state, base, ship } = world(["pad", "solar", "solar", "solar"], { "Aluminum ingot": 12, Carbide: 2, "Copper ingot": 40, "Zinc ingot": 40 });
  state.unlocked.push("lab");
  const pad = base.pieces.find((q) => q.block === "pad");
  const free = [0, 1, 2, 3, 4, 5].flatMap((x) => [0, 1, 2, 3, 4, 5].map((y) => [x, y])).find(([x, y]) => !ship.pieces.some((q) => q.x === x && q.y === y && q.z === 0));
  const drill = { ...frame("drill", free[0], free[1]) };
  ship.pieces.push({ ...drill, welded: false, by: ship.name });
  check("a Drill on a ship off any base is refused its weld (a ship works at Mk.1)", weldPiece(state, ship, ship.id, drill.id) === "NEEDS A CORE MK.2");
  ship.landed = null; ship.pad = { structure: base.id, piece: pad.id };
  check("docked at a Mk.1 base, the same", weldPiece(state, ship, ship.id, drill.id) === "NEEDS A CORE MK.2");
  { const was = base.items["Aluminum ingot"]; base.items["Aluminum ingot"] = 0; check("a Core upgrade short of its cost names the shortfall, the old Core's cost counted", placePiece(state, ship, "tb", frame("computer2", 9, 9)) === "NEED 6 ALUMINUM INGOT, HAVE 2"); base.items["Aluminum ingot"] = was; }
  check("placing a Computer Mk.2 on the base", placePiece(state, ship, "tb", frame("computer2", 9, 9)) === null);
  run(state, 0.5);
  check("docked at the Mk.2 base, the Drill welds from its pool", weldPiece(state, ship, ship.id, drill.id) === null && ship.pieces.find((q) => q.id === drill.id).welded);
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
