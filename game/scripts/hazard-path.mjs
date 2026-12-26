// Plan 40's hazards and repair, headless on the sim: hit points, a hazard per planet type and the
// block that answers it, the warning, offline ships left alone, repair at a share of the cost, a
// destroyed piece rewelded at its whole cost, and the state's migration. Usage: node scripts/hazard-path.mjs
import { spawnFlyer, flyer } from "./flyer.mjs";
import { SHIP_CORES, blockOf } from "../client/sim/index.js";
import { defaultHull, createWorld, spawnShip, homePlanet, step, act, upgradeState, homeSector, surfaceType, planetAt, descend, hazardOfPlanet, hazardReport, hazardNote, hitPoints, repairCost, damagePiece, wrecksOf, wreckInReach, canRecover, canSalvage, WRECK_OWNED_SECONDS, HOLD_RADII, DT, PIECE_COLORS } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
// The seed "hazard" has an arid, a tundra and an exotic planet in its home sector.
function landed(type, name = "TESTER", state = createWorld("hazard", 0), ship = spawnFlyer(state, name)) {
  const p = homeSector(state).planets.find((q) => surfaceType(q) === type);
  ship.landed = null; ship.surface = null; ship.pad = null; ship.holding = p.id; const { pos } = planetAt(p, state.t); ship.x = pos.x + p.radius * HOLD_RADII; ship.y = pos.y;
  const why = descend(state, ship, p.id);
  if (why) throw new Error(why);
  return { state, ship, p };
}
const roof = (ship) => ship.pieces.filter((q) => q.z === 2);
const foundation = (ship) => ship.pieces.filter((q) => q.z === 0);
const cockpit = (ship) => ship.pieces.find((q) => q.block === "cockpit");
const add = (ship, block, x, y, z, extra = {}) => { const q = { id: `${ship.id}-t${block}${x}${y}${z}`, x, y, z, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "", block, ...extra }; ship.pieces.push(q); return q; };

// Hit points (plan 40's table).
check("Light armor and functional blocks have 10 hit points, Heavy armor 40, Titanium armor 20", hitPoints("armor") === 10 && hitPoints("cockpit") === 10 && hitPoints("heavy") === 40 && hitPoints("titanium") === 20);

// Heat on an arid surface: the roof takes 1 a minute; the warning is logged on landing.
{
  const { state, ship, p } = landed("arid");
  check("an arid planet's hazard is heat, named before landing", hazardOfPlanet(state, p.id)?.kind === "heat" && /^HEAT: ROOF TAKES DAMAGE WITHOUT A HEAT SHIELD$/.test(hazardNote(hazardOfPlanet(state, p.id))));
  run(state, 1);
  check("landing logs the warning", state.log.some((l) => l.startsWith(`HEAT ON ${p.name.toUpperCase()}`) && l.includes("HEAT SHIELD")), state.log.at(-1));
  run(state, 240);
  const r = hazardReport(state, ship);
  check("after 4 minutes every roof piece has 4 damage and the telemetry reads HEAT 40%", roof(ship).every((q) => q.damage === 4) && Math.round(r.level * 100) === 40 && !r.shielded, JSON.stringify(r && { level: r.level, exposed: r.exposed }));
  check("the foundation takes no heat", foundation(ship).every((q) => !q.damage));
  run(state, 360);
  const fell = roof(ship).filter((q) => !q.welded);
  const w = wrecksOf(state)[0];
  check("at 10 minutes the roof falls, the Cockpit with it, and the ship is a wreck where it stood", !!w && w.owner === "TESTER" && w.surface === p.id && w.pieces.filter((q) => q.z === 2).every((q) => !q.welded) && !w.pieces.find((q) => q.block === "cockpit").welded, JSON.stringify(w && { owner: w.owner, n: w.pieces.length }));
  check("the fall and the wreck are logged", state.log.some((l) => l.startsWith("HEAT: TESTER LOST 13 ROOF PIECES")) && state.log.some((l) => l.startsWith("WRECK: TESTER ON")), state.log.slice(-3).join(" | "));
  check("the owner flies the loaner from the home landing site: Cockpit, one Thruster, one Cargo, carrying the Cockpit's cost and fuel", ship.loaner && ship.surface === homePlanet(state).id && ship.pieces.length === 3 && ["cockpit", "thruster", "cargo"].every((b) => ship.pieces.some((q) => q.block === b && q.welded && q.lent)) && ship.items.Stone === 4 && ship.items.Glass === 2 && ship.items.Carbon === 6, JSON.stringify(ship.items));
  check("the wreck keeps the old cargo (with half of each fallen piece's cost where it fitted)", w.items.Carbon === 6, JSON.stringify(w.items));
}
{
  const { state, ship } = landed("arid");
  add(ship, "heatShield", 3, 2, 0);
  run(state, 700);
  check("a Heat Shield aboard: no roof piece takes heat in 700 s", roof(ship).every((q) => q.welded && !q.damage) && hazardReport(state, ship).shielded);
  check("the warning says the ship carries the answer", state.log.some((l) => l.includes("CARRIES A HEAT SHIELD")));
}

// Offline: a hazard never acts while the owner is away.
{
  const { state, ship } = landed("arid");
  ship.online = false;
  run(state, 700);
  check("an offline ship on an arid surface takes no damage", ship.pieces.every((q) => !q.damage && q.welded));
}

// Cold on tundra: stores drain, then the Cockpit takes 1 a minute; a charged Battery answers it.
{
  const { state, ship, p } = landed("tundra");
  check("a tundra planet's hazard is cold", hazardOfPlanet(state, p.id)?.kind === "cold");
  run(state, 121);
  check("with no stored Power the Cockpit takes cold: 2 damage in 2 minutes", cockpit(ship).damage === 2 && roof(ship).filter((q) => q.block !== "cockpit").every((q) => !q.damage), String(cockpit(ship).damage));
}
{
  const { state, ship } = landed("tundra");
  const bat = add(ship, "battery", 3, 2, 0, { charge: 50 });
  run(state, 120);
  check("a charged Battery: the Cockpit takes no cold in 2 minutes and the Battery runs down at 0.25 U/s", !cockpit(ship).damage && Math.abs(bat.charge - 20) < 0.5 && hazardReport(state, ship).shielded, String(bat.charge));
}

// Burn on an exotic surface: the foundation takes 1 every 30 s, except Titanium armor.
{
  const { state, ship, p } = landed("exotic");
  ship.pieces = defaultHull(ship.id); // the plain starter: a Launch thrusters Mk2 frame would need a docked Core Mk.4 to weld back
  check("an exotic planet's hazard is burn", hazardOfPlanet(state, p.id)?.kind === "burn");
  const ti = foundation(ship).find((q) => q.block === "armor"); ti.block = "titanium";
  run(state, 151);
  check("after 150 s the foundation has 5 damage, Titanium armor none, the roof none", foundation(ship).filter((q) => q !== ti).every((q) => q.damage === 5) && !ti.damage && roof(ship).every((q) => !q.damage));
  run(state, 150);
  check("at 300 s the Thrusters fall to frames and the ship cannot launch", ship.pieces.filter((q) => q.block === "thruster").every((q) => !q.welded) && act(state, ship, { type: "land", on: false }) === "NO ANTIGRAVITY FIELD");
  // Rewelding a destroyed piece's frame costs its whole cost.
  const thr = ship.pieces.find((q) => q.block === "thruster");
  ship.items = { Resin: 2, "Copper ingot": 1, Ceramic: 1 };
  check("the Thruster's frame welds back for its whole cost", act(state, ship, { type: "weld", structure: ship.id, id: thr.id }) === null && thr.welded && !thr.damage && !ship.items.Resin && !ship.items["Copper ingot"] && !ship.items.Ceramic, JSON.stringify(ship.items));
}

// Repair: the figure's weld on a damaged piece costs its cost times damage over hit points, rounded up.
{
  const state = createWorld("hazard", 0), ship = spawnFlyer(state, "WELDER");
  const armor = ship.pieces.find((q) => q.block === "armor"), cp = cockpit(ship);
  armor.damage = 6; cp.damage = 5;
  check("Light armor at 4/10 costs 1 Stone; a Cockpit at 5/10 costs 2 Stone and 1 Glass", JSON.stringify(repairCost(armor)) === JSON.stringify({ Stone: 1 }) && JSON.stringify(repairCost(cp)) === JSON.stringify({ Stone: 2, Glass: 1 }));
  const heavy = { id: "h", x: 0, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded: true, by: "", block: "heavy", damage: 20 };
  check("Heavy armor at 20/40 costs 1 Steel", JSON.stringify(repairCost(heavy)) === JSON.stringify({ Steel: 1 }));
  ship.items = {};
  check("a repair with nothing in reach is refused with the shortfall", /STONE/i.test(act(state, ship, { type: "repair", structure: ship.id, id: armor.id }) ?? ""));
  ship.items = { Stone: 3, Glass: 1 };
  check("repairing the armor spends 1 and clears its damage", act(state, ship, { type: "repair", structure: ship.id, id: armor.id }) === null && !armor.damage && ship.items.Stone === 2);
  check("repairing the Cockpit spends 2 and 1", act(state, ship, { type: "repair", structure: ship.id, id: cp.id }) === null && !cp.damage && !ship.items.Stone && !ship.items.Glass);
  check("repairing an undamaged piece costs nothing and refuses nothing", act(state, ship, { type: "repair", structure: ship.id, id: armor.id }) === null);
  const other = spawnFlyer(state, "OTHER");
  check("no player can repair (or damage) another's ship through the messages", act(state, other, { type: "repair", structure: ship.id, id: armor.id }) === "NO SUCH STRUCTURE");
  check("damagePiece on a frame does nothing", (() => { const f = { ...armor, welded: false }; return damagePiece(state, { ship }, f, 99) === false && f.damage === undefined; })());
}

// Leaving the surface ends the hazard; terran surfaces and space have none.
{
  const { state, ship } = landed("terran");
  run(state, 700);
  check("a terran surface has no hazard and does no damage", !hazardReport(state, ship) && ship.pieces.every((q) => !q.damage));
}

// Wrecks: landing beside your own, recovering it, salvage by the owner and by others after a day,
// abandon, the loaner flown home rather than wrecked, and lent pieces worth nothing.
{
  const { state, ship, p } = landed("arid", "OWNER");
  // Carbon only aboard, as the starter carries: the wreck's hold then has room for the fallen pieces' cost.
  delete ship.items.Propellant;
  const other = spawnFlyer(state, "OTHER");
  run(state, 601);
  const w = wrecksOf(state)[0];
  check("the wreck is made (precondition)", !!w && ship.loaner);
  // Grinding the loaner's lent Thruster returns nothing.
  const thr = ship.pieces.find((q) => q.block === "thruster"), before = JSON.stringify(ship.items);
  act(state, ship, { type: "remove", structure: ship.id, id: thr.id }); act(state, ship, { type: "remove", structure: ship.id, id: thr.id });
  const ground = !ship.pieces.includes(thr);
  check("grinding a loaner's lent piece returns nothing", ground && JSON.stringify(ship.items) === before, JSON.stringify(ship.items));
  ship.pieces.push(thr);
  check("recover is refused away from the wreck", canRecover(state, ship, w) === "LAND BESIDE THE WRECK");
  landed("arid", "OWNER", state, ship);
  check("the owner's loaner lands beside the wreck", ship.surface === p.id && Math.hypot(ship.x - w.x, ship.y - w.y) < 6 * 256 && wreckInReach(state, ship) === w, `${Math.hypot(ship.x - w.x, ship.y - w.y) | 0} units`);
  landed("arid", "OTHER", state, other);
  other.x = w.x + 256; other.y = w.y;
  check("another player cannot recover it", canRecover(state, other, w) === "THAT WRECK IS OWNER'S");
  check("nor salvage it within the day", /^OWNER'S FOR \d+ H MORE$/.test(canSalvage(state, other, w) ?? ""), canSalvage(state, other, w));
  check("the recover message answers the same", act(state, other, { type: "recover", id: w.id }) === "THAT WRECK IS OWNER'S");
  check("the owner recovers it: the Cockpit welded from the loaner's cargo, the wreck's cargo aboard", act(state, ship, { type: "recover", id: w.id }) === null && !ship.loaner && ship.pieces.length > 3 && ship.pieces.find((q) => q.block === "cockpit").welded && ship.items.Glass === 1 && ship.items.Stone === 2 && !wrecksOf(state).length && state.log.some((l) => l.startsWith("RECOVERED: OWNER")), JSON.stringify(ship.items));
  check("the recovered ship, dry of Propellant, is refused for it", act(state, ship, { type: "land", on: false }) === "NO PROPELLANT");
  ship.items.Propellant = 2;
  check("with Propellant it can launch (its Thrusters stood)", act(state, ship, { type: "land", on: false }) === null && !ship.surface);
}
// The loaner carries the cost of the Cockpit the wreck lost, whatever its tier, and recovery takes it.
for (const block of SHIP_CORES) {
  const { state, ship } = landed("arid", "TIERED");
  ship.pieces.find((q) => q.block === "cockpit").block = block; ship.items = {};
  act(state, ship, { type: "abandon" });
  const w = wrecksOf(state)[0], cost = blockOf(block).cost, carried = { ...ship.items };
  ship.surface = w.surface; ship.face = w.face; ship.x = w.x; ship.y = w.y;
  const why = act(state, ship, { type: "recover", id: w.id });
  check(`the loaner carries a ${blockOf(block).name}'s cost and recovers its wreck`, Object.entries(cost).every(([k, n]) => carried[k] >= n) && why === null && !ship.loaner && ship.pieces.some((q) => q.block === block && q.welded), `${why} ${JSON.stringify(carried)}`);
}
{
  const { state, ship } = landed("exotic", "QUITTER");
  check("abandon is refused off a surface", act(state, spawnFlyer(state, "DOCKED"), { type: "abandon" }) === "ONLY ON A SURFACE");
  check("abandon on a surface wrecks the ship there with its Cockpit a frame, and gives the loaner", act(state, ship, { type: "abandon" }) === null && wrecksOf(state).length === 1 && ship.loaner && ship.surface === homePlanet(state).id && !wrecksOf(state)[0].pieces.find((q) => q.block === "cockpit").welded);
  const w = wrecksOf(state)[0];
  landed("exotic", "QUITTER", state, ship);
  ship.ions = 0;
  // Salvage by the owner: the cargo first, then pieces whole, as room allows; trip after trip until it is gone.
  let trips = 0;
  while (wrecksOf(state).length && trips < 40) { ship.items = {}; if (act(state, ship, { type: "salvage", id: w.id }) !== null) break; trips++; }
  check(`the owner salvages the wreck to nothing in trips of a hold (${trips})`, !wrecksOf(state).length && trips >= 2 && state.log.some((l) => l.endsWith("NOW GONE")));
  run(state, 400);
  check("the loaner on an exotic surface loses its Thruster to burn but is never a wreck", !wrecksOf(state).length);
  ship.surface = null; landed("arid", "QUITTER", state, ship);
  run(state, 601);
  check("a loaner whose Cockpit falls is flown home, not wrecked", !wrecksOf(state).length && ship.loaner && ship.surface === homePlanet(state).id && state.log.some((l) => l.includes("LOANER WAS FLOWN HOME")));
}
{
  const { state, ship } = landed("arid", "LATE");
  const other = spawnFlyer(state, "SCAVENGER");
  run(state, 601);
  const w = wrecksOf(state)[0];
  landed("arid", "SCAVENGER", state, other); other.x = w.x; other.y = w.y + 256;
  state.t += WRECK_OWNED_SECONDS;
  check("after a day anyone may salvage another's wreck", canSalvage(state, other, w) === null && act(state, other, { type: "salvage", id: w.id }) === null && (other.items.Carbon ?? 0) > 6, JSON.stringify(other.items));
}

// Migration: a v13 world gains the fields (v14 the hazard, v16 the wrecks), idempotently.
{
  const state = createWorld("hazard", 0); spawnFlyer(state, "OLD");
  state.v = 13; delete state.ships[0].hazard; delete state.wrecks;
  upgradeState(state);
  const once = JSON.stringify(state);
  upgradeState(state);
  check("a v13 world upgrades to v14 with ship.hazard null, and again changes nothing", state.v >= 14 && state.ships[0].hazard === null && JSON.stringify(state) === once);
}

console.log(failures ? `${failures} FAILED` : "hazard path: all ok");
process.exit(failures ? 1 : 0);
