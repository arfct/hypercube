// A surface base's area (plan 60): the radius by the Computer's tier, transfer and Edit refused just
// outside the circle and allowed inside, placement only on the grid cells the circle touches (each
// upgrade opens a ring), the nearer base where two areas overlap, a haul that ends inside the area,
// and an old 12 x 12 base migrated onto the 28 x 28 grid with every piece where it was in the world.
// Usage: node scripts/area-path.mjs [seed]
import * as S from "../client/sim/index.js";
import { enterBase, editTarget } from "../client/actions.js";

const seed = process.argv[2] ?? "area";
let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };
const U = S.CELL_UNITS;

const state = S.createWorld(seed, 0);
state.sector = state.sectors[state.galaxy.home];
const ship = S.spawnShip(state, "ALPHA"), home = S.homePlanet(state);
check("the rover founds a base", S.found(state, ship) === null);
const base = state.structures.at(-1), core = base.pieces.find((q) => S.isBaseCore(q.block));
const [cx, cy] = S.baseCentre(base);
check("a surface base's grid is 28 cells a side round its centre", S.gridCells(base) === 28 && cx === base.x + 14 && cy === base.y + 14);
check("its Computer sits in Mk.1's area", S.inBaseArea(base, core.x, core.y), `${core.x},${core.y}`);
const setTier = (t) => { core.block = S.BASE_CORES[t - 1]; };

// The radius at each tier, and with no Computer.
{
  const got = [1, 2, 3, 4, 5].map((t) => { setTier(t); return S.baseRadius(base); });
  check(`the radius by the Computer's tier is 6, 8, 10, 12, 14 cells (${got.join(", ")})`, got.join() === "6,8,10,12,14");
  core.welded = false; check("a base with no welded Computer has Mk.1's radius", S.baseRadius(base) === 6); core.welded = true;
  setTier(1);
}

// Transfer and Edit: refused just outside the circle, allowed inside (south of the centre, on open ground).
const at = (d) => { ship.x = cx * U; ship.y = (cy + d) * U; ship.pad = null; };
ship.items = { Stone: 4 };
for (const t of [1, 3]) {
  setTier(t); const r = S.baseRadius(base);
  at(r + 0.2);
  check(`Mk.${t}: ${r + 0.2} cells out, Edit is refused`, S.canEdit(state, ship, base.id) === "NOT NEAR THAT STRUCTURE", S.canEdit(state, ship, base.id) ?? "");
  check(`Mk.${t}: ${r + 0.2} cells out, transfer is refused`, S.act(state, ship, { type: "transfer", structure: base.id, item: "Stone", n: 1, to: "base" }) === `${base.name.toUpperCase()} IS OUT OF REACH`);
  at(r - 0.2);
  check(`Mk.${t}: ${r - 0.2} cells out, Edit is allowed`, S.canEdit(state, ship, base.id) === null, S.canEdit(state, ship, base.id) ?? "");
  check(`Mk.${t}: ${r - 0.2} cells out, transfer is allowed`, S.act(state, ship, { type: "transfer", structure: base.id, item: "Stone", n: 1, to: "base" }) === null);
}
setTier(1); at(3);

// Placement: only cells the circle touches, even slightly; an upgrade opens a ring.
{
  const piece = (id, x, y) => ({ id, x, y, z: 0, kind: "cube", block: undefined, dir: "", profile: "straight", color: "#B7B7FF" });
  check("cell (14, 7) is tangent to Mk.1's circle (6.0), cell (8, 8) is 7.07 out", S.cellReach(base, 14, 7) === 6 && Math.abs(S.cellReach(base, 8, 8) - Math.SQRT2 * 5) < 1e-9);
  check("the cover rule: at Mk.1 cell (10, 9) is 83% inside, (9, 9) 11%, (14, 7) only tangent", Math.abs(S.cellCoverage(base, 10, 9, 6) - 0.832) < 0.01 && Math.abs(S.cellCoverage(base, 9, 9, 6) - 0.109) < 0.01 && S.cellCoverage(base, 14, 7, 6) === 0);
  check("a cell the circle only touches at its edge is refused", S.placePiece(state, ship, base.id, piece("tangent", 14, 7)) === "OUTSIDE THE BASE'S AREA");
  check("a cell under half covered is refused", S.placePiece(state, ship, base.id, piece("partial", 9, 9)) === "OUTSIDE THE BASE'S AREA");
  check("a cell over half covered is allowed", S.placePiece(state, ship, base.id, piece("most", 10, 9)) === null);
  check("the old 12 x 12 footprint's corner cell is refused at Mk.1", S.placePiece(state, ship, base.id, piece("corner", 8, 8)) === "OUTSIDE THE BASE'S AREA");
  check("the grid's own corner is refused at Mk.1", S.placePiece(state, ship, base.id, piece("far", 0, 0)) === "OUTSIDE THE BASE'S AREA");
  setTier(2);
  check("after a Computer Mk.2 the old footprint's corner, 75% covered, is allowed", S.placePiece(state, ship, base.id, piece("corner", 8, 8)) === null);
  check("the grid's own corner is still refused at Mk.2", S.placePiece(state, ship, base.id, piece("far", 0, 0)) === "OUTSIDE THE BASE'S AREA");
  const count = (t) => { setTier(t); let n = 0; for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) if (S.inBaseArea(base, x, y)) n++; return n; };
  const rings = [1, 2, 3, 4, 5].map(count);
  check(`each tier opens more cells (${rings.join(", ")})`, rings.every((n, i) => i === 0 || n > rings[i - 1]) && rings[4] < 28 * 28);
  setTier(1);
  check("a piece outside the area stays and the grid still reads it", base.pieces.some((q) => q.id === "corner"));
  base.pieces = base.pieces.filter((q) => !["tangent", "partial", "corner"].includes(q.id));
}

// Overlapping areas: the nearer centre's base is the one the acts mean.
{
  const twin = { ...structuredClone(base), id: "twin", name: "ALPHA.9", x: base.x + 10, y: base.y };
  state.structures.push(twin);
  at(0); ship.x = (cx + 7) * U; // 7 cells from the base, 3 from the twin
  check("inside both areas, the nearer base comes first", S.nearbyStructures(state, ship)[0].id === "twin" && enterBase(state, ship, null).id === "twin" && editTarget(state, ship).id === "twin");
  ship.x = (cx + 4) * U;
  check("nearer the first, it comes first", S.nearbyStructures(state, ship)[0].id === base.id && enterBase(state, ship, null).id === base.id);
  state.structures.splice(state.structures.indexOf(twin), 1);
}

// Haul: from well outside, the rover drives in and ends inside the area, unloaded.
{
  const L = S.layoutOf(state, home, base.face), blocked = S.shipBlockedAt(state, ship, home, base.face);
  let placed = false;
  for (let r = 25; r < 60 && !placed; r++) for (const [dx, dy] of [[0, r], [r, 0], [-r, 0], [0, -r]]) { const x = Math.floor(cx + dx), y = Math.floor(cy + dy); if (x > 0 && y > 0 && x < L.side && y < L.side && !blocked(x, y) && S.surfaceWaypoint(L.side, blocked, [x, y], S.baseDoor(state, home, base))) { ship.x = (x + 0.5) * U; ship.y = (y + 0.5) * U; placed = true; break; } }
  ship.items = { Clay: 3 };
  check("the rover starts outside the area with cargo", placed && !S.nearStructure(state, ship, base));
  const why = S.act(state, ship, { type: "order", kind: "haul" });
  check("Haul is accepted", why === null, why ?? "");
  for (let n = Math.round(120 / S.DT); n > 0 && ship.order; n--) S.step(state, S.DT);
  check("the haul ends inside the area with the cargo unloaded", !ship.order && S.nearStructure(state, ship, base) && !ship.items.Clay, `${(S.baseDistance(ship, base) - S.baseRadius(base)).toFixed(2)} cells from the edge, ${JSON.stringify(ship.items)}`);
}

// Migration: a v23 world's 12 x 12 surface base moves its corner 8 cells out and its pieces 8 in.
{
  const old = structuredClone(state); old.v = 23;
  const s = old.structures.find((q) => q.id === base.id);
  s.x += 8; s.y += 8; for (const q of s.pieces) { q.x -= 8; q.y -= 8; }
  const world = (b) => b.pieces.map((q) => `${q.id}@${b.x + q.x},${b.y + q.y},${q.z}`).sort().join();
  const before = world(s), centre = [s.x + 6, s.y + 6];
  S.upgradeState(old);
  const m = old.structures.find((q) => q.id === base.id);
  check("a migrated base keeps every piece's world position", world(m) === before && m.x === base.x && m.y === base.y, `${before}`);
  check("and its centre", S.baseCentre(m).join() === centre.join());
  check("the world is at the current version", old.v === S.STATE_VERSION);
}

// Founding: the spacing (60 cells, centre to centre) keeps two 28 x 28 grids apart.
check("the spacing exceeds a grid's diagonal, so grids and areas never overlap", S.BASE_SPACING_CELLS > 28 * Math.SQRT2);

console.log(failures ? `${failures} area check(s) failed` : "all area checks pass");
process.exit(failures ? 1 : 0);
