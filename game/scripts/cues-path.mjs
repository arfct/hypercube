// Test cues.js: cuesOf over synthetic prev/next states.

import { cuesOf, uiCue } from "../client/cues.js";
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
