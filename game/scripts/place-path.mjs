// Placing (plan 71, workstream B; client/place.js and the catalog), pure: which blocks are laid once per pick, which
// frames the pool cannot pay for and what each lacks, and where a drag's run stops.
import assert from "assert/strict";
import { frameDues, runShortfall, duesKey, lineCells, sourceOf } from "../client/place.js";
import { BLOCKS, blockOf, placedOnce, costUnits, COSTLY_UNITS, isShipCore, isBaseCore, buildReach } from "../client/sim/index.js";

// Laid once per pick: every Core, the Material sensor and the other blocks a second of does nothing; and the costly ones.
{
  for (const b of BLOCKS) {
    if (isShipCore(b.id) || isBaseCore(b.id)) assert(b.once === true, `${b.name}: a grid has one Core`);
    assert(placedOnce(b.id) === (!!b.once || costUnits(b.id) > COSTLY_UNITS), b.name);
  }
  assert(blockOf("sensor").once === true && placedOnce("sensor"), "the Material sensor is laid once");
  for (const id of ["armor", "heavy", "titanium", "pad", "cargo", "wheels", "storage", "solar", "battery", "thruster"]) assert(!placedOnce(id), `${id} keeps the pick`);
  assert(costUnits("armor") === 1 && costUnits("sensor") === 3 && costUnits("alembic") === 14 && placedOnce("alembic") && !blockOf("alembic").once, "an Alembic is costly, not once");
  // The line is one number for every block: nothing under it drops the pick unless it is marked once.
  for (const b of BLOCKS) if (!b.once) assert(placedOnce(b.id) === costUnits(b.id) > COSTLY_UNITS);
  console.log(`ok   laid once: ${BLOCKS.filter((b) => placedOnce(b.id)).length} of ${BLOCKS.length} blocks (the line is ${COSTLY_UNITS} units)`);
}
const fr = (id, block, welded = false) => ({ id, block, welded });
// Frames are owed the pool in the order they were laid: the first the pool covers are paid, the rest are unpaid and name what they lack.
{
  const pieces = [fr("a", "armor"), fr("b", "armor"), fr("c", "armor"), fr("w", "armor", true)];
  let d = frameDues(pieces, [{ Stone: 2 }]);
  assert.deepEqual([...d.unpaid], [["c", "Stone"]]);
  assert(!d.left[0].Stone, "what is owed is taken from the copy");
  assert(duesKey(d.unpaid) === "c:Stone");
  d = frameDues(pieces, [{ Stone: 5 }]);
  assert(d.unpaid.size === 0 && d.left[0].Stone === 2, "a welded piece is owed nothing");
  // The pool then the cargo (buildReach): two inventories count as one, and the caller's are not spent.
  const base = { items: { Stone: 1 } }, ship = { items: { Stone: 1, Glass: 1 } }, reach = buildReach(ship, base);
  d = frameDues([fr("a", "armor"), fr("k", "computer"), fr("b", "armor")], reach);
  assert.deepEqual([...d.unpaid], [["k", "Stone"]], "the Computer (2 Stone, 1 Glass) finds 1 Stone left; the armor after it is paid");
  assert(base.items.Stone === 1 && ship.items.Stone === 1, "the reach given is not spent");
  // What is lacked is the first material short, not the first in the cost.
  d = frameDues([fr("k", "computer")], [{ Stone: 9 }]);
  assert.deepEqual([...d.unpaid], [["k", "Glass"]]);
  assert(frameDues([], [{}]).unpaid.size === 0 && frameDues(null, null).unpaid.size === 0);
  console.log("ok   unpaid frames are the ones past what the pool covers, each with what it lacks");
}
// A drag's run stops when the pool, less what earlier frames are owed, cannot pay for the next (Decision 6).
{
  const reach = [{ Stone: 2 }];
  // The tap's own frame is laid whatever the pool holds; it is the first of the pieces here.
  assert(runShortfall([fr("a", "armor")], reach, "armor") === null, "one owed of two: the run lays a second");
  assert(runShortfall([fr("a", "armor"), fr("b", "armor")], reach, "armor") === "NEED 1 STONE, HAVE 0", "two owed of two: the run stops");
  // So a drag of Light armor with 2 Stone lays 2 frames, however far it goes.
  let laid = [fr("f0", "armor")];
  for (let i = 1; i < 8; i++) { if (runShortfall(laid, reach, "armor")) break; laid.push(fr("f" + i, "armor")); }
  assert(laid.length === 2);
  // With nothing in the pool the tap's frame stands alone, and is drawn unpaid.
  laid = [fr("f0", "armor")];
  assert(runShortfall(laid, [{}], "armor") === "NEED 1 STONE, HAVE 0" && frameDues(laid, [{}]).unpaid.get("f0") === "Stone");
  console.log("ok   a run lays what the pool pays for and stops");
}
// The helpers moved with it: a run's cells and where a material comes from.
{
  assert.deepEqual(lineCells([1, 1, 0], [4, 1, 0]), [[1, 1, 0], [2, 1, 0], [3, 1, 0], [4, 1, 0]]);
  assert.deepEqual(lineCells([2, 2, 1], [2, 2, 1]), [[2, 2, 1]]);
  assert(/^STONE COMES FROM /.test(sourceOf("STONE")) && /^CERAMIC: REFINE /.test(sourceOf("CERAMIC")) && sourceOf("NOTHING") === "");
  console.log("ok   a run's cells, and where a material comes from");
}
console.log("place-path: all ok");
