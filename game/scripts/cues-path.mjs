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

// Found and mine (plan 67): a base of mine that was not there; a unit into the hold under a scooping order.
{
  const ship = (items, exe) => ({ id: "me", name: "ME", sectorIndex: 0, pieces: [], damage: 0, items, order: exe ? { exe } : null });
  const at = (sh, structures = []) => ({ ships: [sh], structures, log: [], crew: [], galaxy: { home: 0 } });
  const has = (a, b, id) => cuesOf(a, b, "me").some((c) => c.cue === id);
  assert(has(at(ship({})), at(ship({}), [{ id: 1, by: "ME", pieces: [] }]), "found"), "my new base is a found");
  assert(!has(at(ship({})), at(ship({}), [{ id: 1, by: "OTHER", pieces: [] }]), "found"), "another player's is not");
  assert(!has(at(ship({}), [{ id: 1, by: "ME", pieces: [] }]), at(ship({}), [{ id: 1, by: "ME", pieces: [] }]), "found"), "a base that was there is not");
  assert(has(at(ship({ Ice: 1 }, "SCOOPING")), at(ship({ Ice: 2 }, "SCOOPING")), "mine"), "a unit scooped is a mine tick");
  assert(!has(at(ship({ Ice: 1 }, "SCOOPING")), at(ship({ Ice: 1 }, "SCOOPING")), "mine") && !has(at(ship({ Ice: 1 })), at(ship({ Ice: 2 })), "mine"), "no unit, or no scooping order, is none");
  console.log("ok   found and mine come from the state diff");
}

// ---- the cue set (client/cueset.js) on a stub graph ----
import { CUES, CUE_IDS, CUE_VOICES, TICKS_PER_S, makeCues } from "../client/cueset.js";
import { piece } from "../client/music.js";

// The 25 ids of version 1, every one with a complete row.
{
  const V1 = "select accept refuse toast zoomin zoomout found goal log chat linklost thrust drive arrive land launch dock warpout warpin mine pickup drop weld break hit".split(" ");
  assert.deepEqual([...CUE_IDS].sort(), [...V1].sort(), "the same 25 ids");
  for (const id of CUE_IDS) {
    const c = CUES[id];
    assert(["ui", "world"].includes(c.bus) && ["tick", "gesture", "loop"].includes(c.cls) && Number.isFinite(c.gain) && c.label, `${id}: bus, class, gain, label`);
    if (c.cls === "loop") continue;
    assert([1, 2, 3].includes(c.pri) && c.cooldown > 0 && c.variants >= 1 && c.cents >= 0 && c.db >= 0 && c.again.length === 3 && ["now", "eighth"].includes(c.quant) && typeof c.play === "function", `${id}: priority, cooldown, variants, spread, step-down, quantization, play`);
    if (c.cls === "tick") assert(c.variants >= 2, `${id}: a tick has two variants or more`);
  }
  assert.deepEqual(CUE_IDS.filter((id) => CUES[id].cls === "loop").sort(), ["drive", "thrust"]);
  console.log(`ok   the cue table: ${CUE_IDS.length} ids, each with bus, class, priority, cooldown, variants and step-down`);
}

// The limiter. The stub answers every Web Audio call with itself; the decisions are what is tested.
{
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : any), apply: () => any, set: () => true });
  const P = piece("LIBRA", "G");
  const make = (away = false) => {
    const ctx = { currentTime: 100, sampleRate: 48000, createGain: () => any, createBiquadFilter: () => any, createOscillator: () => any, createBufferSource: () => any, createStereoPanner: () => any, createBuffer: () => any };
    const E = { ctx, nodes: 0, voices: 0, noise: any, ui: any, world: any, cues: any, cueDuck: { gain: any }, waves: any, L: {} };
    return makeCues(E, { base: () => 1.7e9, piece: () => P, target: () => P, section: () => "drift", away: () => away });
  };
  const onGrid = (t) => Math.abs((1.7e9 + t) / P.eighth - Math.round((1.7e9 + t) / P.eighth)) < 1e-6;
  // Cooldown: a second ask inside it is dropped, one after it plays.
  { const C = make(), cd = CUES.accept.cooldown; const a = C.fire("accept", { at: 100 }), b = C.fire("accept", { at: 100 + cd / 2 }), c = C.fire("accept", { at: 100 + cd + 0.01 });
    assert(a.played && !b.played && b.reason === "COOLDOWN" && c.played, "cooldown"); assert.deepEqual(C.counts, { asked: 3, played: 2, dropped: 1 }); }
  // Step-down on repeat: each repeat inside the window is quieter, to a floor; a pause resets it.
  { const C = make(), [win, step, floor] = CUES.accept.again, cd = CUES.accept.cooldown + 0.01; let t = 100; const dbs = [];
    for (let i = 0; i < 8; i++) { dbs.push(C.fire("accept", { at: t }).againDb); t += cd; }
    assert(dbs[0] === 0 && dbs[1] === -step && dbs.every((d, i) => i === 0 || d <= dbs[i - 1]) && Math.min(...dbs) >= -floor, `step-down ${dbs}`);
    assert(C.fire("accept", { at: t + win + 1 }).againDb === 0, "a pause resets the step-down"); }
  // Variants: never the same one twice running.
  { const C = make(); let last = 0, t = 100; for (let i = 0; i < 30; i++) { const r = C.fire("toast", { at: t }); t += CUES.toast.cooldown + 0.01; assert(r.played && r.variant !== last, "no variant twice running"); last = r.variant; assert(Math.abs(r.cents) <= CUES.toast.cents && Math.abs(r.db) <= CUES.toast.db); } }
  // World ticks wait for the next eighth; two in one eighth are one.
  { const C = make(), a = C.fire("mine", { at: 100.01 }), b = C.fire("mine", { at: 100.02 });
    assert(CUES.mine.quant === "eighth" && a.played && onGrid(a.at) && a.wait >= 0 && a.wait <= P.eighth + 1e-6, "a tick lands on the eighth"); assert(!b.played && b.reason === "SAME EIGHTH"); }
  // The tick budget and the voice limit.
  { const C = make(), ticks = CUE_IDS.filter((id) => CUES[id].pri === 1 && CUES[id].cls === "tick" && CUES[id].quant === "now" && !CUES[id].mask); let played = 0, budget = 0;
    for (let i = 0; i < 40; i++) { const r = C.fire(ticks[i % ticks.length], { at: 100 + i * 0.02 }); if (r.played) played++; else if (r.reason === "TICK BUDGET") budget++; assert(C.voices.length <= CUE_VOICES, "the voice limit"); }
    assert(played <= TICKS_PER_S && played > 0, `at most ${TICKS_PER_S} ticks in a second (${played}, ${budget} over budget)`); }
  // Priority: with every voice taken by gestures, a tick finds none; a gesture still plays over ticks.
  { const C = make(), big = CUE_IDS.filter((id) => CUES[id].pri === 3); assert(big.length >= 3, "priority 3 cues exist");
    const lows = CUE_IDS.filter((id) => CUES[id].pri === 1 && CUES[id].cls === "tick" && CUES[id].quant === "now" && !CUES[id].mask);
    lows.slice(0, CUE_VOICES).forEach((id, i) => C.fire(id, { at: 100 + i * 0.001 }));
    const g = C.fire(big[0], { at: 100.01 }); assert(g.played, "a gesture plays when the ticks hold the voices"); }
  // The lead-out: world ticks are silent while the song has led out; the interface still answers.
  { const C = make(true), w = C.fire("mine", { at: 100 }), u = C.fire("accept", { at: 100 }); assert(!w.played && w.reason === "THE SONG HAS LED OUT" && u.played, "away"); }
  // Loops are not fired as events, and an unknown id is nothing.
  { const C = make(); assert(C.fire("thrust") === null && C.fire("nope") === null); C.loop("thrust", true, 100); assert(C.loops.thrust); C.loop("thrust", true, 100); C.loop("thrust", false, 101); assert(!C.loops.thrust); }
  console.log("ok   the limiter: cooldown, step-down, variants, eighth quantization, tick budget, voice limit, lead-out");
}
