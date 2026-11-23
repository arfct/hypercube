// The feed of your own acts (plan 71, Proposed 5; client/feed.js), pure: from pairs of states, a weld, a figure's load,
// a product, a sample and a first each give one line with the right count; the first state, a resync and another
// player's weld give none; the lines stay six seconds and a run of one kind is one line.
import assert from "assert/strict";
import { feedOf, lineOf, createFeed, newLogLines, dataReadout, FEED_MS, FEED_MAX } from "../client/feed.js";
import { weldedOf, productsOf } from "../client/cues.js";
import { riddleOf, newFirsts, firstItem, hoverLine, isRecordLine, READ_MS_PER_CHAR, CLIMB, INTRO_STORY, introText, introPages, pageText, introDue, introSeen, introKey } from "../client/lore.js";
import { RECORDS, recordLine } from "../client/sim/records.js";

const ME = "me";
// A minimal state: my ship (ME, named ACE) on a surface, another player's (BEE), one base of mine.
function world({ pieces = [], items = {}, unread = 0, figure = null, order = null, base = [], log = [], loaner = false } = {}) {
  return {
    ships: [
      { id: ME, name: "ACE", sectorIndex: 0, surface: "p1", pieces, items, unread, figure, order, loaner },
      { id: "bee", name: "BEE", sectorIndex: 0, surface: "p1", pieces: [], items: {} },
    ],
    structures: [{ id: 7, by: "ACE", name: "ACE 1", pieces: base, items: {} }],
    log,
  };
}
const frame = (id, block, welded, by = "ACE") => ({ id, block, welded, by, x: 0, y: 0, z: 0 });
const texts = (events) => events.map((e) => e.text);

// A weld this tab's figure sent: one line naming the block; two of a kind in one diff: one line with the count.
{
  const a = world({ pieces: [frame("s1", "sensor", false)] }), b = world({ pieces: [frame("s1", "sensor", true)] });
  const one = feedOf(a, b, ME, { welds: new Set(["s1"]) });
  assert.deepEqual(texts(one), ["WELDED MATERIAL SENSOR"]);
  assert(one[0].kind === "weld" && one[0].block === "sensor" && one[0].n === 1);
  const a2 = world({ base: [frame("a1", "armor", false), frame("a2", "armor", false), frame("f1", "furnace", false)] }), b2 = world({ base: [frame("a1", "armor", true), frame("a2", "armor", true), frame("f1", "furnace", true)] });
  assert.deepEqual(texts(feedOf(a2, b2, ME, { welds: new Set(["a1", "a2", "f1"]) })).sort(), ["WELDED 2 LIGHT ARMOR", "WELDED FURNACE"]);
  console.log("ok   a weld gives one line with its block and count");
}
// Another player's weld gives none: a frame of mine their figure welded, a frame of theirs, a piece of theirs laid welded.
{
  const a = world({ base: [frame("a1", "armor", false), frame("b1", "armor", false, "BEE")] });
  const b = world({ base: [frame("a1", "armor", true), frame("b1", "armor", true, "BEE"), frame("b2", "computer2", true, "BEE")] });
  assert.deepEqual(feedOf(a, b, ME, { welds: new Set() }), []);
  assert.deepEqual(feedOf(a, b, ME), []);
  // A piece of mine that arrives welded (a Core laid over a Core) is mine without a weld message.
  const c = world({ base: [frame("a1", "armor", false), frame("k2", "computer2", true)] });
  assert.deepEqual(texts(feedOf(a, c, ME, { welds: new Set() })), ["WELDED COMPUTER MK.2"]);
  // A base that was not there before (founded with its Computer) says nothing here: founding has its own line.
  const none = { ...world(), structures: [] };
  assert.deepEqual(weldedOf(none, world({ base: [frame("k1", "computer", true)] }), ME, new Set()), []);
  console.log("ok   another player's weld gives none");
}
// A figure's load: the figure came home with 3 Stone.
{
  const a = world({ items: { Stone: 1 }, figure: { phase: "return", load: 3, ore: "Stone", task: "rock" } }), b = world({ items: { Stone: 4 } });
  const e = feedOf(a, b, ME);
  assert.deepEqual(texts(e), ["+3 STONE"]);
  assert(e[0].kind === "gather" && e[0].item === "Stone" && e[0].n === 3);
  // The scoop: one unit under a scooping order.
  const s0 = world({ items: { "Copper ore": 2 }, order: { exe: "SCOOPING" } }), s1 = world({ items: { "Copper ore": 3 }, order: { exe: "SCOOPING" } });
  assert.deepEqual(texts(feedOf(s0, s1, ME)), ["+1 COPPER ORE"]);
  // A transfer from a base is not a gather.
  assert.deepEqual(feedOf(world({ items: {} }), world({ items: { Stone: 5 } }), ME), []);
  console.log("ok   a figure's load and a scoop give one line with the count");
}
// A product: my Furnace's batch of 1 ends; a Refinery's batch of 2; the Crucible on my ship; another player's base gives none.
{
  const mach = (block, batch) => ({ id: "m1", block, welded: true, batch, x: 0, y: 0, z: 0, by: "ACE" });
  const a = world({ base: [mach("furnace", { out: "Copper ingot", n: 1, left: 0.1 })] }), b = world({ base: [mach("furnace", null)] });
  const e = feedOf(a, b, ME);
  assert.deepEqual(texts(e), ["FURNACE: +1 COPPER INGOT"]);
  assert(e[0].kind === "product" && e[0].n === 1 && productsOf(a, b, ME)[0].n === 1);
  assert.deepEqual(texts(feedOf(world({ base: [mach("refinery", { out: "Iron ingot", n: 2, left: 0.1 })] }), world({ base: [mach("refinery", { out: "Iron ingot", n: 2, left: 6 })] }), ME)), ["REFINERY: +2 IRON INGOT"]);
  assert.deepEqual(texts(feedOf(world({ pieces: [mach("cockpit", { out: "Glass", n: 1, left: 0.1 })] }), world({ pieces: [mach("cockpit", null)], items: { Glass: 1 } }), ME)), ["CRUCIBLE: +1 GLASS"]);
  const theirs = (batch) => ({ ...world(), structures: [{ id: 9, by: "BEE", pieces: [mach("furnace", batch)], items: {} }] });
  assert.deepEqual(feedOf(theirs({ out: "Copper ingot", n: 1, left: 0.1 }), theirs(null), ME), []);
  console.log("ok   a product gives one line with its machine and count");
}
// A sample: 25 unread Data; reading it at a base (unread falls) says nothing here, the log has SAMPLES READ.
{
  const e = feedOf(world({ unread: 10 }), world({ unread: 35 }), ME);
  assert.deepEqual(texts(e), ["SAMPLE: +25 DATA UNREAD, READ AT A BASE"]);
  assert(e[0].kind === "sample" && e[0].n === 25);
  assert.deepEqual(feedOf(world({ unread: 35 }), world({ unread: 0 }), ME), []);
  // A wrecked ship's loaner starts at 0: no line either way.
  assert.deepEqual(feedOf(world({ unread: 0 }), world({ unread: 5, loaner: true }), ME), []);
  console.log("ok   a sample gives one line with its Data");
}
// A first: the log's own line, once, with the item and its worth, marked as the log's to show.
{
  const a = world({ log: ["x"] }), b = world({ log: ["x", "FIRST COPPER INGOT: +100 DATA", "ACE docked"] });
  const e = feedOf(a, b, ME);
  assert(e.length === 1 && e[0].kind === "first" && e[0].item === "COPPER INGOT" && e[0].n === 100 && e[0].logged && e[0].text === "FIRST COPPER INGOT: +100 DATA");
  // A log that slid: the old tail is found, and only what follows is new.
  assert.deepEqual(newLogLines(["a", "b", "c"], ["b", "c", "d"]), ["d"]);
  assert.deepEqual(newLogLines(["a", "b"], ["a", "b"]), []);
  assert.deepEqual(newLogLines([], ["a"]), ["a"]);
  assert.deepEqual(newLogLines(["a", "a"], ["a", "a", "a"]), ["a"]);
  console.log("ok   a first gives one event with its worth, and is the log's line");
}
// Lore (plan 71, Proposed 11): a first that is your own crew's carries the item's riddle, written under the log's
// line; another crew's first carries none; a learn carries the block's riddle under LEARNED; the riddle is never
// written twice, and a Record's text stays long enough to read.
{
  const crews = (firsts, research = null) => [{ id: "c1", name: "ACES", members: [ME], firsts, research, data: 0, known: [] }, { id: "c2", name: "BEES", members: ["bee"], firsts: [], data: 0, known: [] }];
  const FIRST = "FIRST COPPER INGOT: +100 DATA", RIDDLE = "The current's road, poured.";
  const a = { ...world({ log: [] }), crews: crews([]) }, b = { ...world({ log: [FIRST] }), crews: crews(["Copper ingot"]) };
  const e = feedOf(a, b, ME);
  assert(e.length === 1 && e[0].logged && e[0].lore === RIDDLE && riddleOf("Copper ingot") === RIDDLE && riddleOf("COPPER INGOT") === RIDDLE, "your crew's first carries its riddle");
  assert.deepEqual(newFirsts(a, b, ME), ["Copper ingot"]);
  assert(firstItem(FIRST) === "Copper ingot" && firstItem("ACE docked") === null);
  const theirs = { ...world({ log: [FIRST] }), crews: crews([]) };
  assert(feedOf(a, theirs, ME)[0].lore === undefined, "another crew's first carries none");
  assert.deepEqual(newFirsts(null, b, ME), [], "the first state is a baseline");
  // On screen: the riddle under the log's line, once, for as long as the line.
  const f = createFeed(), under = (l) => (l === FIRST ? RIDDLE : null);
  f.log([FIRST, "ACE docked"], 0, null, under);
  let l = f.lines(10);
  assert.deepEqual(l.map((x) => [x.text, x.lore]), [[FIRST, false], [RIDDLE, true], ["ACE docked", false]]);
  assert(f.lines(5999).length === 3 && f.lines(6001).length === 0);
  // A learn: LEARNED FURNACE, then the Furnace's riddle.
  const r = { block: "furnace", t0: 0, t1: 30 };
  const la = { ...world(), crews: crews([], r), t: 29 }, lb = { ...world(), crews: crews([], null), t: 30 };
  const le = feedOf(la, lb, ME);
  assert(le.length === 1 && le[0].kind === "learn" && le[0].lore === riddleOf("furnace") && riddleOf("furnace") === "The first fire: two become one.");
  f.clear(); f.push(le, 0);
  assert.deepEqual(f.lines(10).map((x) => [x.text, x.lore]), [["LEARNED FURNACE", false], [riddleOf("furnace"), true]]);
  assert(hoverLine("Furnace", riddleOf("furnace")) === "Furnace: The first fire: two become one." && hoverLine("Furnace", null) === "Furnace");
  // A Record's text (sim/records.ts) is a line of the log: it stays READ_MS_PER_CHAR per character.
  const rec = recordLine(RECORDS[0]);
  assert(isRecordLine(rec) && !isRecordLine("RECORD READ: +500 DATA") && rec.length * READ_MS_PER_CHAR > FEED_MS);
  f.clear(); f.log(["RECORD READ: +500 DATA", rec], 0);
  assert.deepEqual(f.lines(FEED_MS + 1).map((x) => x.text), [rec]);
  assert(f.lines(rec.length * READ_MS_PER_CHAR + 1).length === 0);
  console.log("ok   a first and a learn write the riddle under their line, once; a Record's text stays to be read");
}
// The introduction (the owner's ask of 2026-11-22): the planet's name in the first sentence, the three stages in
// order, once per universe per device.
{
  const text = introText("CUS-3"), flat = text.replace(/\s+/g, " ");
  assert(/^You are stranded on CUS-3\. The way off is up\. /.test(flat), flat.slice(0, 120));
  const at = ["The Library of Alexandria never burned.", "1 Create shelter", "2 Climb the edge range", "3 To the stars"].map((h) => text.indexOf(h));
  assert(at.every((i) => i > 0) && at[0] < at[1] && at[1] < at[2] && at[2] < at[3], "the story, then the three stages, in order");
  assert(/Press any key to begin\.$/.test(text) && /Tap to begin\.$/.test(introText("CUS-3", { coarse: true })));
  const words = text.split(/\s+/).length;
  assert(words >= 95 && words <= 125, `the story and the climb, about 110 words: ${words}`);
  assert(/The rover's Crucible refines ore\. A base's Furnace smelts metal\./.test(flat) && /A Flight engine flies over them\./.test(flat) && /orbit, then the moon, then fold away\./.test(flat) && !/Kit|Mk2|[Tt]hrow|[Ww]arp/.test(flat), "the stages carry their facts, in the names as they are now");
  assert(CLIMB.length === 3 && CLIMB.every((s) => s.means.split(". ").length <= 2 && s.means.split(" ").length <= 11), "each stage's means is two short sentences at most");
  // Paged to the screen: one page where the whole text fits; else no line past the columns, no page past the rows,
  // every paragraph once, the climb whole on the last page. The first page opens on the goal; each says how to go on.
  const all = (pages) => pages.map(pageText).join("\n").replace(/\s+/g, " ");
  for (const [cols, rows] of [[56, 38], [35, 31], [35, 40], [35, 20], [28, 24], [35, 12]]) {
    const pages = introPages("CUS-3", cols, rows), n = pages.length;
    assert(pages.every((p) => p.length <= Math.max(6, rows) && p.every((l) => (typeof l === "string" ? l : l.map((r) => r[0]).join("")).length <= cols)), `every page inside ${cols} x ${rows}`);
    assert(pageText(pages[0]).startsWith("You are stranded on CUS-3."), "the goal opens the first page");
    const last = pageText(pages.at(-1));
    if (rows >= 20) assert(["1 Create shelter", "2 Climb the edge range", "3 To the stars"].every((h) => last.includes(h)) && (n === 1 || !/Library/.test(last)), `the climb is whole on the last page (${cols} x ${rows})`);
    assert(pages.every((p, i) => (n === 1 ? /Press any key to begin\.$/ : new RegExp(i === n - 1 ? `Press any key to begin\\. +${i + 1}/${n}$` : `Press any key to go on\\. +${i + 1}/${n}$`)).test(pageText(p))), "each page says how to go on, and its number where there are more");
    for (const t of [...INTRO_STORY, ...CLIMB.map((c) => c.means)]) assert(all(pages).split(t.replace(/\s+/g, " ").slice(0, 24)).length === 2, `every paragraph once at ${cols} x ${rows}`);
  }
  assert(introPages("CUS-3", 56, 38).length === 1 && introPages("CUS-3", 35, 40).length === 1 && introPages("CUS-3", 35, 20).length === 2, "one page where it fits, the climb on a second where it does not");
  const store = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; })();
  assert(introDue("abcdef", store, []) === true && introDue("abcdef", store, ["abcdef"]) === true, "a new universe is due until dismissed, a reload included");
  introSeen("abcdef", store);
  assert(introDue("abcdef", store, []) === false && store.getItem(introKey("abcdef")) === "1");
  assert(introDue("home", store, ["home"]) === false, "a universe this device opened before the introduction existed is seen");
  assert(introDue("qwerty", store, ["home"]) === true, "another universe is its own");
  console.log("ok   the introduction names the planet and the three stages, and is due once per universe");
}
// The first state and a resync give none.
{
  const a = world({ pieces: [frame("s1", "sensor", false)], unread: 0 }), b = world({ pieces: [frame("s1", "sensor", true)], unread: 25, log: ["FIRST STONE: +10 DATA"] });
  assert.deepEqual(feedOf(null, b, ME, { welds: new Set(["s1"]) }), []);
  assert.deepEqual(feedOf(a, b, ME, { type: "sync", welds: new Set(["s1"]) }), []);
  assert.deepEqual(feedOf(a, b, null, { welds: new Set(["s1"]) }), []);
  assert(feedOf(a, b, ME, { welds: new Set(["s1"]) }).length === 3);
  console.log("ok   the first state and a resync give none");
}
// The lines on screen: six seconds each, a run of one kind is one line, a first is not shown twice, at most FEED_MAX.
{
  assert(FEED_MS === 6000);
  const f = createFeed(), ev = (kind, o) => { const e = { kind, ...o }; e.text = lineOf(e); return e; };
  f.push([ev("gather", { item: "Stone", n: 1 })], 0);
  assert.deepEqual(f.lines(10).map((l) => l.text), ["+1 STONE"]);
  f.push([ev("gather", { item: "Stone", n: 2 })], 2000);
  f.push([ev("weld", { block: "sensor", name: "Material sensor", n: 1 })], 2500);
  let l = f.lines(2600);
  assert.deepEqual(l.map((x) => x.text), ["+3 STONE", "WELDED MATERIAL SENSOR"]);
  assert(l.every((x) => x.fresh) && f.lines(2700).every((x) => !x.fresh), "a line is fresh once");
  assert.deepEqual(f.lines(5999).map((x) => x.text), ["+3 STONE", "WELDED MATERIAL SENSOR"], "three seconds is not the end");
  assert.deepEqual(f.lines(7999).map((x) => x.text), ["+3 STONE", "WELDED MATERIAL SENSOR"], "a line added to stays six seconds from then");
  assert.deepEqual(f.lines(8001).map((x) => x.text), ["WELDED MATERIAL SENSOR"]);
  assert(f.nextExpiry(8001) === 8500 && f.lines(8500).length === 0 && f.nextExpiry(8500) === null);
  // A first's event is the log's line: pushed as an event it adds nothing; the log's line shows six seconds.
  f.push([{ kind: "first", item: "COPPER INGOT", n: 100, logged: true, text: "FIRST COPPER INGOT: +100 DATA" }], 9000);
  assert(f.lines(9001).length === 0);
  f.log(["FIRST COPPER INGOT: +100 DATA", "ACE took a sample on TERRA (25 unread)"], 9000, (t) => t.startsWith("ACE took a sample on "));
  assert.deepEqual(f.lines(14999).map((x) => x.text), ["FIRST COPPER INGOT: +100 DATA"]);
  assert(f.lines(15001).length === 0);
  // Two samples are two lines (each names its own Data); more lines than FEED_MAX keeps the newest.
  f.clear(); f.push([ev("sample", { n: 25 })], 0); f.push([ev("sample", { n: 10 })], 100);
  assert(f.lines(200).length === 2);
  f.log(Array.from({ length: 9 }, (_, i) => `line ${i}`), 300);
  l = f.lines(400);
  assert(l.length === FEED_MAX && l[l.length - 1].text === "line 8");
  console.log("ok   lines stay six seconds, a run is one line, a first is the log's");
}
// The Data readout (Proposed 7): unread beside the Data wherever it is written.
{
  assert(dataReadout(120, 25) === "120 (+25 UNREAD)" && dataReadout(120, 0) === "120" && dataReadout(0) === "0");
  console.log("ok   the Data readout names what is unread");
}
console.log("feed-path: all ok");
