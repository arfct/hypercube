// Test cues.js: cuesOf over synthetic prev/next states.

import { cuesOf, uiCue, productsOf } from "../client/cues.js";
import assert from "assert/strict";

// Helper to create a minimal state.
function makeState(place = "space", at = null, pieces = [], log = [], crew = []) {
  return {
    ships: [{ id: "ship1", sectorIndex: 0, pad: place === "pad" ? { structure: at } : null, holding: place === "holding" ? at : null, surface: place === "surface" ? at : null, warp: place === "warp" ? { to: at } : null, pieces }],
    log,
    crew,
  };
}

// First sync after connect is baseline - no cues.
const prev = makeState();
const next = makeState("space");
let cues = cuesOf(prev, next, "ship1");
assert.strictEqual(cues.length, 0, "first sync should yield no cues");

// Situation change: space -> holding (arrive).
const prev2 = makeState("space");
const next2 = makeState("holding", "planet1");
cues = cuesOf(prev2, next2, "ship1");
assert(cues.some((c) => c.cue === "arrive"), "space->holding should yield arrive cue");

// Situation change: holding -> surface (land).
const prev3 = makeState("holding", "planet1");
const next3 = makeState("surface", "planet1");
cues = cuesOf(prev3, next3, "ship1");
assert(cues.some((c) => c.cue === "land"), "holding->surface should yield land cue");

// Situation change: surface -> pad (dock).
const prev4 = makeState("surface", "planet1");
const next4 = makeState("pad", "base1");
cues = cuesOf(prev4, next4, "ship1");
assert(cues.some((c) => c.cue === "dock"), "surface->pad should yield dock cue");

// Situation change: pad -> holding (launch).
const prev5 = makeState("pad", "base1");
const next5 = makeState("holding", "planet1");
cues = cuesOf(prev5, next5, "ship1");
assert(cues.some((c) => c.cue === "launch"), "pad->holding should yield launch cue");

// Situation change: holding -> warp (warpout).
const prev6 = makeState("holding", "planet1");
const next6 = makeState("warp", "sector2");
cues = cuesOf(prev6, next6, "ship1");
assert(cues.some((c) => c.cue === "warpout"), "holding->warp should yield warpout cue");

// Situation change: warp -> holding (warpin).
const prev7 = makeState("warp", "sector2");
const next7 = makeState("holding", "planet1");
cues = cuesOf(prev7, next7, "ship1");
assert(cues.some((c) => c.cue === "warpin"), "warp->holding should yield warpin cue");

// Weld: pieces welded count increases.
const prev8 = makeState("space", null, [{ welded: false }]);
const next8 = makeState("space", null, [{ welded: true }]);
cues = cuesOf(prev8, next8, "ship1");
assert(cues.some((c) => c.cue === "weld"), "welded piece should yield weld cue");

// Fifty welds yield one Weld (not fifty).
const pieces50 = Array(50).fill({ welded: false });
const pieces51 = Array(49).fill({ welded: false }).concat([{ welded: true }]);
const prev50 = makeState("space", null, pieces50);
const next51 = makeState("space", null, pieces51);
cues = cuesOf(prev50, next51, "ship1");
const weldCount = cues.filter((c) => c.cue === "weld").length;
assert.strictEqual(weldCount, 1, "fifty welds should yield one Weld cue");

// Log growth.
const prevLog = makeState("space", null, [], ["old log"]);
const nextLog = makeState("space", null, [], ["old log", "new log"]);
cues = cuesOf(prevLog, nextLog, "ship1");
assert(cues.some((c) => c.cue === "log"), "log growth should yield log cue");

// Chat/crew lines.
const prevCrew = makeState("space", null, [], [], ["old chat"]);
const nextCrew = makeState("space", null, [], [], ["old chat", "new chat"]);
cues = cuesOf(prevCrew, nextCrew, "ship1");
assert(cues.some((c) => c.cue === "chat"), "crew growth should yield chat cue");

// UI cues.
assert(uiCue("select").cue === "select", "uiCue select");
assert(uiCue("accept").cue === "accept", "uiCue accept");
assert(uiCue("refuse").cue === "refuse", "uiCue refuse");
assert(uiCue("toast").cue === "toast", "uiCue toast");
assert(uiCue("zoomin").cue === "zoomin", "uiCue zoomin");
assert(uiCue("zoomout").cue === "zoomout", "uiCue zoomout");

console.log("cues-path: OK");
console.log(`  - situation changes yield correct cues`);
console.log(`  - baseline sync yields none`);
console.log(`  - fifty welds yield one Weld`);

// The goals cue reads the sim's goals state ({ tracks, of }), a step a key on the ship's track.
{
  const ship = { id: "ship1", name: "ONE", sectorIndex: 0, pieces: [], damage: 0 };
  const at = (steps) => ({ ships: [ship], log: [], crew: [], goals: { tracks: { ship1: steps }, of: {} } });
  assert.doesNotThrow(() => cuesOf(at({}), at({}), "ship1"), "the sim's goals shape does not throw");
  assert(cuesOf(at({ mine: 1 }), at({ mine: 1, found: 2 }), "ship1").some((c) => c.cue === "goal"), "a step done yields the goal cue");
  console.log("ok   goals cue reads { tracks, of }");
}

// Another player's dock in my sector is heard, marked other; one in a different sector is not.
{
  const me = { id: "me", name: "ME", sectorIndex: 0, pieces: [], damage: 0, pad: null, surface: null };
  const them = (pad, sectorIndex = 0) => ({ id: "them", name: "THEM", sectorIndex, pieces: [], damage: 0, pad: pad == null ? null : { structure: pad }, surface: null });
  const at = (t) => ({ ships: [me, t], structures: [{ id: 7, name: "B" }], log: [], crew: [], galaxy: { home: 0 } });
  const heard = cuesOf(at(them(null)), at(them(7)), "me").filter((c) => c.source === "other");
  assert(heard.length === 1 && heard[0].cue === "dock" && heard[0].ship === "them", "another player's dock is heard");
  assert(cuesOf(at(them(null, 1)), at(them(7, 1)), "me").every((c) => c.source !== "other"), "a dock in another sector is not");
  console.log("ok   other players' docks are heard in the sector");
}

// A batch that ends yields its product; one still running does not; a base by another name is not mine.
{
  const me = { id: "me", name: "ME", sectorIndex: 0, pieces: [] };
  const base = (left, out = "Iron ingot") => ({ id: 3, by: "OTHER", pieces: [{ block: "smelter", welded: true, batch: left == null ? null : { out, left } }] });
  const at = (b) => ({ ships: [me], structures: [b] });
  const made = productsOf(at(base(0.2)), at(base(null)), "me");
  assert(made.length === 1 && made[0].item === "Iron ingot" && made[0].mine === false, "a cleared batch yields its product, not mine");
  assert(productsOf(at(base(5)), at(base(4)), "me").length === 0, "a running batch yields none");
  assert(productsOf(at(base(0.2)), at(base(30, "Copper ingot")), "me")[0].item === "Iron ingot", "a replaced batch yields the one that ended");
  console.log("ok   products come from batches that end");
}

// The mining trip: the load coming onto the figure's back is a pickup, the figure home with it a drop.
{
  const ship = (figure) => ({ id: "me", name: "ME", sectorIndex: 0, pieces: [], damage: 0, figure });
  const at = (f) => ({ ships: [ship(f)], log: [], crew: [], galaxy: { home: 0 } });
  assert(cuesOf(at({ phase: "working", load: 0 }), at({ phase: "return", load: 1 }), "me").some((c) => c.cue === "pickup"), "load on the back is a pickup");
  assert(cuesOf(at({ phase: "return", load: 1 }), at(null), "me").some((c) => c.cue === "drop"), "the figure home is a drop");
  assert(!cuesOf(at({ phase: "going", load: 0 }), at(null), "me").some((c) => c.cue === "drop"), "a trip abandoned empty is no drop");
  console.log("ok   mining pickup and drop");
}
