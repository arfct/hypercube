// #184's disassembly, headless: a base's crew takes it apart into the ship's cargo (each welded
// piece's cost, the Computer last, then the pool); what does not fit is left loose at the site
// (loose ore in space, a cache wreck on a surface); NPC bases, strangers to a closed base and ships
// out of reach are refused; the base, its drones and any pad hold on it are gone; a line is logged.
// Usage: node scripts/disassemble-path.mjs
import { spawnFlyer } from "./flyer.mjs";
import { createWorld, act, totalOf, cargoRoom, disassemblyYield, wrecksOf, salvageWreck, PIECE_COLORS, LOOSE_MAX, CELL_UNITS } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const piece = (id, block, x, welded = true) => ({ id, x, y: 0, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], welded, by: "TEST", block });

// A space base at the home sector's first planet: a Computer, a Furnace, a Storage and a frame, with a pool.
function world(items = {}, access) {
  const state = createWorld("disassemble", Date.now()), p = state.sectors[state.galaxy.home].planets[0];
  const base = { id: "tb", name: "TEST BASE", planet: p.id, plane: "space", x: 3000, y: 0, by: "TEST", pieces: [piece("tb-c", "computer", 6), piece("tb-f", "furnace", 7), piece("tb-s", "storage", 8), piece("tb-x", "furnace", 9, false)], items: { ...items }, foundedAt: 0, lastPad: {}, ...(access ? { access } : {}) };
  state.structures.push(base);
  const ship = spawnFlyer(state, "WRECKER");
  ship.landed = null; ship.pad = null; ship.holding = p.id;
  return { state, base, ship, planet: p };
}
const take = (state, ship, id = "tb") => act(state, ship, { type: "disassemble", structure: id });

// Everything fits: the pieces' cost and the pool come aboard, the base is gone, a line is logged.
{
  const { state, ship, base } = world({ Clay: 2 });
  ship.items = {};
  const want = disassemblyYield(base), room = cargoRoom(ship);
  check("the yield is every welded piece's cost and the pool (a frame gives nothing)", JSON.stringify(want) === JSON.stringify({ Stone: 7, Ceramic: 2, Resin: 2, Glass: 1, Clay: 2 }), JSON.stringify(want));
  check("the test ship has room for it all", room >= totalOf(want), `room ${room}`);
  const before = state.ore.length;
  check("the crew's disassemble is accepted", take(state, ship) === null);
  check("the cargo holds the yield", JSON.stringify(Object.fromEntries(Object.entries(ship.items).sort())) === JSON.stringify(Object.fromEntries(Object.entries(want).sort())), JSON.stringify(ship.items));
  check("the base is gone", !state.structures.some((s) => s.id === "tb"));
  check("nothing was left loose", state.ore.length === before);
  check("a line is logged", state.log.some((l) => /^WRECKER took TEST BASE apart: 14 into the cargo$/i.test(l)), state.log.at(-1));
}

// Overflow in space: what the cargo has no room for is left as loose ore by the base, kinds kept.
{
  const { state, ship, planet } = world({ Clay: 200 });
  ship.items = {};
  const room = cargoRoom(ship), before = state.ore.filter((o) => o.planet === planet.id).length;
  check("disassembling a base whose pool overflows is accepted", take(state, ship) === null);
  const loose = state.ore.filter((o) => o.planet === planet.id).length - before;
  check("the cargo is full", cargoRoom(ship) === 0 && totalOf(ship.items) === room, `${totalOf(ship.items)}/${room}`);
  check("the rest is loose ore by the base, one chunk a unit", loose === 212 - room && loose <= LOOSE_MAX && state.ore.at(-1).kind === "Clay", `${loose} loose`);
  check("the line counts what was left loose", state.log.some((l) => new RegExp(`${loose} left loose$`, "i").test(l)), state.log.at(-1));
  ship.items = {};
  const big = world({ Clay: 1000 }); big.ship.items = {}; take(big.state, big.ship);
  check("past LOOSE_MAX the rest is lost, and the line says so", new RegExp(`, ${LOOSE_MAX} left loose, ${1012 - cargoRoom({ ...big.ship, items: {} }) - LOOSE_MAX} lost$`, "i").test(big.state.log.at(-1)), big.state.log.at(-1));
}

// Refusals: an NPC base, a stranger at a closed base, a ship out of reach.
{
  const { state, ship } = world({}, { crew: "someone-else", members: {}, open: false });
  check("a stranger at a closed base is refused", take(state, ship) === "ONLY TEST BASE'S CREW TAKE IT APART", String(take(state, ship)));
  const npc = state.structures.find((s) => s.id.startsWith("npc"));
  if (npc) check("an NPC base is refused", /IS NOT YOURS TO TAKE APART$/.test(take(state, ship, npc.id) ?? ""), String(take(state, ship, npc.id)));
  const far = world(); far.ship.holding = null; far.ship.x += 9e6;
  check("a ship out of reach is refused", /IS OUT OF REACH$/.test(take(far.state, far.ship) ?? ""), String(take(far.state, far.ship)));
  check("an unknown base is refused", take(state, ship, "nope") === "NO SUCH BASE");
}

// Pads and drones go with it.
{
  const { state, ship, base } = world();
  base.pieces.push(piece("tb-p", "pad", 5));
  const other = spawnFlyer(state, "PARKED"); other.pad = { structure: "tb", piece: "tb-p" };
  state.drones.push({ id: "d1", name: "KITE", base: "tb", order: null, phase: "idle", reason: null, since: 0, at: "tb", items: {} });
  take(state, ship);
  check("a ship on its pad is let go", other.pad === null);
  check("its drones are gone", !state.drones.some((d) => d.base === "tb"));
}

// On a surface the overflow is a cache at the base's centre that salvage takes.
{
  const { state, ship, base, planet } = world({ Clay: 200 });
  Object.assign(base, { plane: "surface", x: 10, y: 10, face: 0 });
  ship.holding = null; ship.surface = planet.id; ship.face = 0; ship.x = (base.x + 10) * CELL_UNITS; ship.y = (base.y + 10) * CELL_UNITS; ship.items = {};
  const why = take(state, ship);
  const cache = wrecksOf(state).find((w) => w.owner === "WRECKER" && !w.pieces.length);
  check("on a surface the base is taken apart", why === null, String(why));
  check("the overflow is a cache wreck with the rest", !!cache && totalOf(cache.items) === 212 - totalOf(ship.items), JSON.stringify(cache?.items));
  if (cache) { ship.items = {}; ship.x = cache.x; ship.y = cache.y; check("salvage takes from the cache", salvageWreck(state, ship, cache.id) === null && totalOf(ship.items) > 0, JSON.stringify(ship.items)); }
}

console.log(failures ? `\n${failures} FAILED` : "\nok   a base's crew takes it apart into the cargo");
process.exit(failures ? 1 : 0);
