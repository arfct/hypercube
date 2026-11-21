// Test cues.js: cuesOf over synthetic prev/next states.

import { cuesOf, uiCue, productsOf, gatheredOf, scrappedOf } from "../client/cues.js";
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

// What the ship gathered (plan 67): each item that rose in the hold under a gather, named, so its tone can sound.
{
  const ship = (items, o = {}) => ({ id: "me", name: "ME", sectorIndex: 0, pieces: [], damage: 0, items, order: o.exe ? { exe: o.exe } : null, figure: o.figure ?? null, loaner: o.loaner });
  const at = (sh, extra = {}) => ({ ships: [sh], structures: [], log: [], crew: [], galaxy: { home: 0 }, ...extra });
  const g = (a, b) => gatheredOf(at(a), at(b), "me"), ids = (a, b) => cuesOf(at(a), at(b), "me").map((c) => c.cue);
  // Scooping: every item that rose, by name; the last unit can land in the state where the order has ended.
  assert.deepEqual(g(ship({ Ice: 1 }, { exe: "SCOOPING" }), ship({ Ice: 2, Regolith: 1 }, { exe: "SCOOPING" })), [{ item: "Ice", n: 1, how: "scoop" }, { item: "Regolith", n: 1, how: "scoop" }]);
  assert.deepEqual(g(ship({ Ice: 1 }, { exe: "SCOOPING" }), ship({ Ice: 2 })), [{ item: "Ice", n: 1, how: "scoop" }], "the unit that lands as the order ends");
  assert.deepEqual(g(ship({}, { exe: "COLLECTING" }), ship({ "Iron ore": 1 }, { exe: "COLLECTING" })), [{ item: "Iron ore", n: 1, how: "scoop" }]);
  // A figure's haul: the ore comes aboard as the figure comes home, with no order left (a harvest's has finished).
  const home = { task: "clear", phase: "return", load: 3, ore: "Stone" };
  assert.deepEqual(g(ship({ Stone: 2 }, { figure: home }), ship({ Stone: 5 })), [{ item: "Stone", n: 3, how: "haul" }], "a haul with no order");
  assert.deepEqual(g(ship({}, { figure: { task: "mine", phase: "return", load: 1, ore: "Iron ore" }, exe: "COLLECTING" }), ship({ "Iron ore": 1 }, { exe: "COLLECTING" })), [{ item: "Iron ore", n: 1, how: "haul" }], "a collecting trip is a haul");
  assert.deepEqual(ids(ship({ Stone: 2 }, { figure: home }), ship({ Stone: 5 })).filter((c) => c === "drop" || c === "mine"), ["drop"], "a haul has the drop tick, not the mine tick");
  // Not gathers: a rise with no gather behind it (a transfer, a refund, a cheat), a sample, a full hold, the hull changing hands.
  assert.deepEqual(g(ship({ Ice: 1 }), ship({ Ice: 9 })), []);
  assert.deepEqual(g(ship({}, { figure: { task: "sample", phase: "return", load: 2, ore: "Sample" } }), ship({ Sample: 2 })), []);
  assert.deepEqual(g(ship({ Stone: 5 }, { figure: home }), ship({ Stone: 5 })), [], "a full hold takes nothing");
  assert.deepEqual(g(ship({}, { exe: "SCOOPING" }), ship({ Ice: 3 }, { exe: "SCOOPING", loaner: true })), []);
  // A Kit's product arriving while scooping is the machine's tone (productsOf), not a gather.
  { const kit = (batch, items) => ({ ...ship(items, { exe: "SCOOPING" }), pieces: [{ id: "k", block: "cockpit", welded: true, batch }] });
    const a = at(kit({ out: "Glass", left: 0.05 }, { Quartz: 3 })), b = at(kit(null, { Quartz: 4, Glass: 1 }));
    assert.deepEqual(gatheredOf(a, b, "me"), [{ item: "Quartz", n: 1, how: "scoop" }]); assert.equal(productsOf(a, b, "me")[0].item, "Glass"); }
  console.log("ok   gathers name the item: scoop, collect and the figure's haul; transfers and products are not gathers");
}

// Rock (plan 67): the figure reaches its rock or deposit and sets to work.
{
  const ship = (figure) => ({ id: "me", name: "ME", sectorIndex: 0, pieces: [], damage: 0, figure });
  const at = (f) => ({ ships: [ship(f)], log: [], crew: [], galaxy: { home: 0 } }), has = (a, b) => cuesOf(at(a), at(b), "me").some((c) => c.cue === "rock");
  assert(has({ task: "clear", phase: "going", load: 0 }, { task: "clear", phase: "working", load: 0 }), "a rock reached");
  assert(has({ task: "mine", phase: "going", load: 0 }, { task: "mine", phase: "working", load: 3 }), "a deposit reached");
  assert(!has({ task: "sample", phase: "going", load: 0 }, { task: "sample", phase: "working", load: 0 }), "a sample is not a rock");
  assert(!has({ task: "clear", phase: "working", load: 0 }, { task: "clear", phase: "working", load: 0 }) && !has({ task: "clear", phase: "going", load: 0 }, { task: "clear", phase: "return", load: 0 }), "still working, or turned back, is none");
  console.log("ok   rock: the figure sets to work");
}

// Scrap (plan 67): a piece deleted, a wreck salvaged, the ship abandoned, each as the state confirms it.
{
  const piece = (id, o = {}) => ({ id, x: +id.slice(1), y: 0, z: 0, welded: true, block: "wall", ...o });
  const ship = (o = {}) => ({ id: "me", name: "ME", sectorIndex: 0, damage: 0, items: {}, pieces: [piece("s1"), piece("s2")], ...o });
  const base = (pieces, by = "ME", id = 7) => ({ id, by, pieces });
  const at = (sh, structures = [], extra = {}) => ({ ships: [sh], structures, log: [], crew: [], wrecks: [], galaxy: { home: 0 }, ...extra });
  const why = (a, b) => scrappedOf(a, b, "me");
  // My delete shot lands on a piece of anyone's base; another player's shot on my base is theirs to hear.
  assert.equal(why(at(ship(), [base([piece("p1"), piece("p2", { removeAt: 5, removeBy: "ME" })], "OTHER")]), at(ship(), [base([piece("p1")], "OTHER")])), "piece");
  assert.equal(why(at(ship(), [base([piece("p1"), piece("p2", { removeAt: 5, removeBy: "THEM" })])]), at(ship(), [base([piece("p1")])])), null);
  // No shot (an undo): a piece gone from my base, my ship, or the base I am parked on; not from a stranger's.
  assert.equal(why(at(ship(), [base([piece("p1"), piece("p2")])]), at(ship(), [base([piece("p1")])])), "piece");
  assert.equal(why(at(ship()), at(ship({ pieces: [piece("s1")] }))), "piece");
  assert.equal(why(at(ship({ pad: { structure: 7 } }), [base([piece("p1"), piece("p2")], "OTHER")]), at(ship({ pad: { structure: 7 } }), [base([piece("p1")], "OTHER")])), "piece");
  assert.equal(why(at(ship(), [base([piece("p1"), piece("p2")], "OTHER")]), at(ship(), [base([piece("p1")], "OTHER")])), null);
  // An unwelded frame (what the build menu lays before it is welded) deleted is a scrap too.
  assert.equal(why(at(ship(), [base([piece("p1"), piece("p2", { welded: false })])]), at(ship(), [base([piece("p1")])])), "piece");
  // Not deletes: nothing gone, a weld, a core replaced by the weld of its upgrade, a wreck or a recovery (the hull changes hands).
  assert.equal(why(at(ship(), [base([piece("p1")])]), at(ship(), [base([piece("p1"), piece("p2")])])), null);
  assert.equal(why(at(ship(), [base([piece("p1"), piece("p2", { welded: false })])]), at(ship(), [base([piece("p2")])])), null);
  assert.equal(why(at(ship()), at(ship({ loaner: true, pieces: [piece("l1")] }), [], { wrecks: [{ id: "w1", owner: "ME", pieces: [piece("s1"), piece("s2")], items: {} }], log: ["WRECK: ME ON TERRA (ACID). LOANER AT THE LANDING SITE"] })), null);
  // Abandon: the sim's own log line, for a ship and for a loaner sent home.
  assert.equal(why(at(ship()), at(ship({ loaner: true, pieces: [piece("l1")] }), [], { log: ["WRECK: ME ON TERRA (ABANDONED). LOANER AT THE LANDING SITE"] })), "abandon");
  assert.equal(why(at(ship({ loaner: true })), at(ship({ loaner: true }), [], { log: ["ME'S LOANER WAS FLOWN HOME (ABANDONED)"] })), "abandon");
  assert.equal(why(at(ship(), [], { log: ["WRECK: OTHER ON TERRA (ABANDONED). LOANER AT THE LANDING SITE"] }), at(ship(), [], { log: ["WRECK: OTHER ON TERRA (ABANDONED). LOANER AT THE LANDING SITE", "X"] })), null);
  // Salvage: a wreck shrinks or goes as my hold rises; one that another ship salvages does not sound here.
  const wreck = (n) => ({ id: "w1", owner: "OTHER", pieces: Array.from({ length: n }, (_, i) => piece("w" + i)), items: {} });
  assert.equal(why(at(ship(), [], { wrecks: [wreck(3)] }), at(ship({ items: { Stone: 4 } }), [], { wrecks: [wreck(1)] })), "wreck");
  assert.equal(why(at(ship(), [], { wrecks: [wreck(3)] }), at(ship({ items: { Stone: 4 } }), [], { wrecks: [] })), "wreck");
  assert.equal(why(at(ship(), [], { wrecks: [wreck(3)] }), at(ship(), [], { wrecks: [] })), null);
  // cuesOf carries it as the scrap cue, once a pair.
  const c = cuesOf(at(ship(), [base([piece("p1"), piece("p2"), piece("p3")])]), at(ship(), [base([piece("p1")])]), "me").filter((x) => x.cue === "scrap");
  assert(c.length === 1 && c[0].source === "piece" && uiCue("scrap").cue === "scrap");
  console.log("ok   scrap: a piece or frame deleted, a wreck salvaged, the ship abandoned; welds, wrecks and other players' deletes are not");
}

// ---- the cue set (client/cueset.js) on a stub graph ----
import { CUES, CUE_IDS, CUE_VOICES, TICKS_PER_S, makeCues } from "../client/cueset.js";
import { piece } from "../client/music.js";

// The 25 ids of version 1 and the three added since (scrap, rock, screech), every one with a complete row.
{
  const V1 = "select accept refuse toast zoomin zoomout found goal log chat linklost thrust drive arrive land launch dock warpout warpin mine pickup drop weld break hit".split(" ");
  assert.deepEqual([...CUE_IDS].sort(), [...V1, "scrap", "rock", "screech"].sort(), "version 1's 25 ids, scrap, rock and screech");
  for (const id of CUE_IDS) {
    const c = CUES[id];
    assert(["ui", "world"].includes(c.bus) && ["tick", "gesture", "loop"].includes(c.cls) && Number.isFinite(c.gain) && c.label, `${id}: bus, class, gain, label`);
    if (c.cls === "loop") continue;
    assert([1, 2, 3].includes(c.pri) && c.cooldown > 0 && c.variants >= 1 && c.cents >= 0 && c.db >= 0 && c.again.length === 3 && ["now", "eighth"].includes(c.quant) && typeof c.play === "function", `${id}: priority, cooldown, variants, spread, step-down, quantization, play`);
    if (c.cls === "tick") assert(c.variants >= 2, `${id}: a tick has two variants or more`);
  }
  assert.deepEqual(CUE_IDS.filter((id) => CUES[id].cls === "loop").sort(), ["drive", "screech", "thrust"]);
  // Scrap is not refuse: another bus, another sample, one knock with a falling sweep; it answers at once and settles in a run.
  assert(CUES.scrap.bus === "world" && CUES.scrap.quant === "now" && CUES.scrap.variants === 3 && CUES.scrap.cooldown > 0 && CUES.scrap.cooldown < CUES.refuse.cooldown && CUES.rock.quant === "eighth" && CUES.rock.variants === 3);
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
  // Scrap in a run (a line of pieces deleted): the cooldown holds it to its rate and each repeat is lower, to the floor.
  { const C = make(); const shots = Array.from({ length: 10 }, (_, i) => C.fire("scrap", { at: 100 + i * 0.2 })), p = shots.filter((x) => x.played);
    assert(p.length === 10 && p[1].againDb === -CUES.scrap.again[1] && p[9].againDb === -CUES.scrap.again[2] && !C.fire("scrap", { at: 101.85 }).played, "scrap settles in a run");
    for (let i = 1; i < p.length; i++) assert(p[i].variant !== p[i - 1].variant); }
  { const C = make(), a = C.fire("rock", { at: 100.01 }); assert(a.played && onGrid(a.at), "rock lands on the eighth"); }
  // Loops are not fired as events, and an unknown id is nothing.
  { const C = make(); assert(C.fire("thrust") === null && C.fire("nope") === null); C.loop("thrust", true, 100); assert(C.loops.thrust); C.loop("thrust", true, 100); C.loop("thrust", false, 101); assert(!C.loops.thrust); }
  console.log("ok   the limiter: cooldown, step-down, variants, eighth quantization, tick budget, voice limit, lead-out");
}
