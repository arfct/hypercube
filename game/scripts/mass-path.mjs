// Vehicle mass (plan 61), headless: the starter rover's mass empty and full; laden against unladen
// top speed and acceleration in the sim's own surface tick; more Wheels lowering the penalty; the
// 80% and 50% floors; flying and hovering keeping the top speed while Wheels lose it; space
// acceleration from the one mass; plan 61's tables equal to sim/mass.ts.
// Usage: node scripts/mass-path.mjs (after npm run build:sim)
import { readFileSync } from "node:fs";
import * as S from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, info = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${info ? `  (${info})` : ""}`); if (!ok) failures++; };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const kmh = (speed) => speed * (S.METRES_PER_CELL / S.CELL_UNITS / S.SURFACE_TICK) * 3.6;

const state = S.createWorld("mass", 0);
const home = S.homePlanet(state), ground = S.groundAt(state, home), side = S.layoutOf(state, home).side;
const rover = S.spawnShip(state, "ROVER");
// A straight run east of clear cells, so the measured caps are the flats'.
function clearRun(len = 24) {
  for (let y = 20; y < side - 20; y++) for (let x = 20; x < side - len - 20; x++) {
    let ok = true;
    for (let k = -1; k <= len && ok; k++) for (let dy = -1; dy <= 1 && ok; dy++) if (ground(x + k, y + dy) !== S.CLEAR) ok = false;
    if (ok) return [x, y];
  }
  throw new Error("no clear run");
}
const [rx, ry] = clearRun();
let seq = 0;
const piece = (block, kind = "cube") => ({ id: `m${seq++}`, x: 0, y: 0, z: 1, kind, dir: "W", profile: "straight", color: "#B7B7FF", welded: true, by: "", block });
const wheels = (n) => Array.from({ length: n }, () => piece("wheels", "flat"));
// Drives a copy of `pieces` and `items` east from the clear run for `seconds`, the stick held; the speed after 0.2 s and at the end.
function drive(pieces, items, { mode = "drive", seconds = 4 } = {}) {
  const s = S.createWorld("mass", 0), ship = S.spawnShip(s, "D");
  ship.pieces = pieces.map((q) => ({ ...q })); ship.items = { ...items };
  ship.x = (rx + 0.5) * S.CELL_UNITS; ship.y = (ry + 0.5) * S.CELL_UNITS; ship.brad = 0; ship.heading = 0; ship.speed = 0; ship.mode = mode;
  let early = 0;
  for (let t = 0, n = 0; t < seconds; t += S.DT, n++) {
    S.act(s, ship, { type: "pilot", on: true, turn: 0, thrust: 1 });
    S.step(s, S.DT);
    if (n === 3) early = ship.speed; // 0.2 s: ten surface ticks
  }
  return { early, top: ship.speed, motion: S.surfaceMotion(ship), mass: S.shipMass(ship) };
}

// ---- masses ----
const base = rover.pieces;
const m0 = S.shipMass(rover);
check("the starter rover (Cockpit, Cargo, four Wheels) is 910 kg", m0 === 910, `${m0} kg`);
check("a frame weighs nothing", S.shipMass({ pieces: [...base, { ...piece("heavy"), welded: false }] }) === 910);
check("armour by shape: a Light armor slope is 150 kg, a Heavy armor cube 600 kg", S.pieceMass(piece("armor", "slope")) === 150 && S.pieceMass(piece("heavy")) === 600);
const full = (item) => ({ [item]: 20 });
check("full of Stone 1,550 kg, of Iron ore 1,950 kg, of Copper ingot 3,770 kg",
  S.shipMass({ pieces: base, items: full("Stone") }) === 1550 && S.shipMass({ pieces: base, items: full("Iron ore") }) === 1950 && S.shipMass({ pieces: base, items: full("Copper ingot") }) === 3770);
check("the first rover that flies (one Antigravity field) is 1,070 kg", S.FIRST_FLYER_KG === 1070 && S.shipMass({ pieces: [...base, piece("thruster", "slope")] }) === 1070);

// ---- speed x1.5 ----
const empty = drive(base, {});
check("the unladen rover tops out at 18 units a tick (150% of 12), 38 km/h", near(empty.top, 18) && Math.round(kmh(empty.top)) === 38, `${empty.top}, ${kmh(empty.top).toFixed(1)} km/h`);
check("and gains 0.25 a tick (10 ticks: 2.5)", near(empty.early, 2.5), `${empty.early}`);

// ---- laden ----
const stone = drive(base, full("Stone")), iron = drive(base, full("Iron ore")), copper = drive(base, full("Copper ingot"));
const e = (m, w) => m / (w * S.WHEEL_LOAD_KG);
check("full of Stone: e 1.11, top 95%, acceleration 90%", near(stone.top, 18 / Math.sqrt(e(1550, 4)), 1e-9) && near(stone.early, 2.5 / e(1550, 4), 1e-9), `top ${stone.top.toFixed(2)} (${(stone.top / 18 * 100).toFixed(0)}%), early ${stone.early.toFixed(3)}`);
check("full of Iron ore: top 85% (32 km/h), acceleration 72%", Math.round(iron.top / 18 * 100) === 85 && Math.round(iron.early / 2.5 * 100) === 72 && Math.round(kmh(iron.top)) === 32, `top ${iron.top.toFixed(2)}, early ${iron.early.toFixed(3)}`);
check("full of Copper ingot: the floors, top 80% and acceleration 50%", near(copper.top, 18 * S.SPEED_FLOOR) && near(copper.early, 2.5 * S.ACCEL_FLOOR), `top ${copper.top}, early ${copper.early}`);
const gold = drive(base, full("Gold"));
check("full of Gold (7 t): still the floors, never slower", near(gold.top, copper.top) && near(gold.early, copper.early), `${gold.mass} kg`);

// ---- more Wheels ----
const six = drive([...base, ...wheels(2)], full("Iron ore")), eight = drive([...base, ...wheels(4)], full("Iron ore"));
check("six Wheels carry most of the Iron ore: top 98%, acceleration 96%", six.top > iron.top && six.early > iron.early && Math.round(six.top / 18 * 100) === 98, `top ${six.top.toFixed(2)}, early ${six.early.toFixed(3)}`);
check("eight Wheels carry it all: no penalty", near(eight.top, 18) && near(eight.early, 2.5), `e ${eight.motion.e.toFixed(2)}`);
check("each Wheel lowers the encumbrance", [4, 5, 6, 7, 8].map((n) => e(1950 + 120 * (n - 4), n)).every((v, i, a) => i === 0 || v < a[i - 1]));

// ---- thrusters and flight ----
const fuel = { Carbon: 6 };
const flyEmpty = drive([...base, piece("thruster", "slope")], fuel, { mode: "fly" });
const flyIron = drive([...base, piece("thruster", "slope")], { ...fuel, "Iron ore": 14 }, { mode: "fly" });
check("the first flying rover flies at the flight cap, 24 (150% of 16); its 6 Carbon cost 5% of the start", near(flyEmpty.top, 24) && near(flyEmpty.early, 2.5 * 1070 / 1130, 1e-9), `top ${flyEmpty.top}, early ${flyEmpty.early.toFixed(3)}`);
check("laden, it keeps the flight cap and loses only acceleration (thrust over mass)", near(flyIron.top, 24) && flyIron.early < flyEmpty.early && near(flyIron.early, 2.5 * Math.max(S.ACCEL_FLOOR, 1070 / flyIron.mass), 1e-9), `${flyIron.mass} kg, early ${flyIron.early.toFixed(3)}`);
const wheelIron = drive([...base, piece("thruster", "slope")], { ...fuel, "Iron ore": 14 });
check("the same vehicle on its Wheels loses top speed (its thruster is dead weight)", wheelIron.top < 18 && near(wheelIron.motion.e, flyIron.mass / 1400, 1e-9), `top ${wheelIron.top.toFixed(2)}`);
const hover = drive([...base.filter((q) => q.block !== "wheels"), piece("thruster", "slope")], { ...fuel, "Iron ore": 14 });
const flyNoWheels = drive([...base.filter((q) => q.block !== "wheels"), piece("thruster", "slope")], { ...fuel, "Iron ore": 14 }, { mode: "fly" });
check("with no Wheels it drives scraping: a quarter of the drive cap and a quarter of the flying start (issue 187)", S.NO_WHEELS_SPEED === 0.25 && near(hover.top, 18 * S.NO_WHEELS_SPEED) && hover.motion.noWheels === true && near(hover.early, flyNoWheels.early * S.NO_WHEELS_ACCEL, 1e-9), `top ${hover.top}, early ${hover.early.toFixed(3)} vs flying ${flyNoWheels.early.toFixed(3)}`);
check("and flies unpenalised", near(flyNoWheels.top, 24) && !flyNoWheels.motion.noWheels, `top ${flyNoWheels.top}`);
const twoEngines = drive([...base, piece("thruster", "slope"), piece("thruster", "slope")], { ...fuel, "Iron ore": 14 }, { mode: "fly" });
check("a second Antigravity field accelerates the laden flyer harder", twoEngines.early > flyIron.early, `${twoEngines.early.toFixed(3)} > ${flyIron.early.toFixed(3)}`);

// ---- space: the one mass ----
{
  const s = S.createWorld("mass", 0), ship = S.spawnShip(s, "SPACE");
  ship.pieces = S.defaultHull(ship.id); ship.items = {}; ship.burn = { Carbon: 1 }; ship.surface = null; // fuel in the burn, none in the hold
  const hull = S.shipMass(ship), a0 = S.shipAccel(s, ship);
  check("the FIG. 03 hull is 7,450 kg and the reference in space", hull === 7450 && near(a0, S.MAIN_ENGINE_ACCEL * 1.05), `${hull} kg, ${a0}`);
  ship.items = { "Iron ingot": 20 };
  const a1 = S.shipAccel(s, ship);
  check("cargo counts against it in space", near(a1, S.MAIN_ENGINE_ACCEL * 1.05 * 7450 / (7450 + 2520)), `${a1.toFixed(1)}`);
}

// ---- the plan's tables ----
{
  const plan = readFileSync(new URL("../../plans/61-vehicle-mass.md", import.meta.url), "utf8");
  const section = (title) => plan.slice(plan.indexOf(title), plan.indexOf("\n### ", plan.indexOf(title) + 1));
  const rows = (text) => text.split("\n").filter((l) => /^\| [A-Z]/.test(l) && !/^\| (Block|Item|Starter|First) /.test(l)).map((l) => l.split("|").map((c) => c.trim()).filter(Boolean));
  const byName = new Map(S.BLOCKS.map((b) => [b.name, b.id]));
  const blockRows = rows(section("### 1. Block masses"));
  const badB = blockRows.filter((r) => { const id = byName.get(r[0].replace(/ \(empty\)$/, "")); return !id || S.BLOCK_KG[id] !== Number(r.at(-1).replace(/[^0-9]/g, "")); });
  check("plan 61's block table equals BLOCK_KG", blockRows.length === Object.keys(S.BLOCK_KG).length && !badB.length, badB.map((r) => r[0]).join(", ") || `${blockRows.length} rows`);
  const itemRows = rows(section("### 2. Cargo masses"));
  const badI = itemRows.filter((r) => S.ITEM_KG[r[0]] !== Number(r.at(-1)));
  check("plan 61's cargo table equals ITEM_KG, one row an item", itemRows.length === Object.keys(S.ITEM_KG).length && !badI.length && S.ITEMS.every((i) => i.name in S.ITEM_KG), badI.map((r) => r[0]).join(", ") || `${itemRows.length} rows`);
}

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
