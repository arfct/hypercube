// The lore the player meets (plan 71, workstream G; plan 11's reveal schedule), pure, so node tests read the same words
// (scripts/feed-path.mjs, scripts/check-catalog.mjs). Three things:
//   Riddles that stay (Proposed 11). A riddle is the catalog's hint, one line in the Reader's voice. It is the dim
//   last line of a learned block's row and of a found item's, the title a row shows on hover, and a line of the feed
//   the first time the crew makes or finds the item (under the log's FIRST line) or learns the block (under LEARNED).
//   What resolves an unfound item's riddle (Proposed 9): the line a riddle row carries beside it.
//   The introduction (the owner's ask of 2026-11-22): the first text of a new universe, `stranded on <planet>` and the
//   climb in three stages, shown once per universe per device (client/intro.js). How to play opens with the same
//   words (client/goals.js), so the player reads one story.
import { ITEMS, BLOCKS, RECORDS, recordLine, crewOf } from "./sim/index.js";

const ITEM_BY_UPPER = new Map(ITEMS.map((i) => [i.name.toUpperCase(), i]));
const BLOCK_BY_ID = new Map(BLOCKS.map((b) => [b.id, b]));

// ---- riddles ----
/** An item's riddle by its name (any case), or a block's by its id; null for neither. */
export function riddleOf(thing) {
  const key = String(thing ?? "");
  return ITEM_BY_UPPER.get(key.toUpperCase())?.hint ?? BLOCK_BY_ID.get(key)?.hint ?? null;
}
/** A row's hover title: the name, then its riddle. */
export function hoverLine(name, riddle) { return riddle ? `${name}: ${riddle}` : String(name); }
/** The crew's firsts added between two states, as item names: what the crew made or found for the first time. */
export function newFirsts(prev, next, shipId) {
  if (!prev?.crews || !next?.crews || !shipId) return [];
  const was = new Set(crewOf(prev, shipId)?.firsts ?? []), mine = crewOf(next, shipId);
  // A ship that changed crews between the states reads its new crew's whole list: that is a baseline, not a first.
  if (!mine || crewOf(prev, shipId)?.id !== mine.id) return [];
  return mine.firsts.filter((n) => !was.has(n));
}
const FIRST_RE = /^FIRST (.+): \+\d+ DATA$/;
/** The item a log line `FIRST COPPER INGOT: +100 DATA` names, or null. */
export function firstItem(line) { const m = FIRST_RE.exec(String(line)); return m ? ITEM_BY_UPPER.get(m[1])?.name ?? null : null; }

// ---- Records ----
const RECORD_LINES = new Set(RECORDS.map(recordLine));
/** Whether a log line is a Record's text (sim/research.ts prints one when a base's Computer reads a Record). */
export const isRecordLine = (line) => RECORD_LINES.has(String(line));
// A long line stays on screen long enough to read: this much per character, never less than the feed's own time.
export const READ_MS_PER_CHAR = 70;

// ---- the introduction ----
// The frame's title: plan 11's name for the first stage.
export const INTRO_TITLE = "LANDFALL";
// Where the player is and what they are reaching for, in the first two lines (plan 71, Proposed 10).
export const introOpening = (planet) => `You are stranded on ${planet || "this world"}. The way off is up: a base, then the mountains, then the stars.`;
// The story, after the opening and before the climb (the owner's ask of 2026-11-22): why there is a way here and none
// back, in the Chronicle's facts. Each sentence is from lore/: the Wind and what the Library kept (history.md, The
// Wind; the-art.md, "the making of things by recipe"), the throw and what it carries (history.md, W1580; the-firmament.md,
// The throw), the Ledger, the rim and the Founding (powers.md; history.md, Now), no throw home and the Earth's lamp
// (history.md, The quiet: W1790, ten years before the book's W1800), the Athanor and its expeditions (the-firmament.md;
// history.md). Names a first-timer has not met are said in the sentence that brings them.
export const INTRO_STORY = [
  "The Library of Alexandria never burned. The wind turned, the fire stopped at the palace wall, and nothing the Library had copied was lost. What it kept was the Art: the making of things by recipe.",
  "The Art reached the sky. Quintessence, found above the Moon and burned in a vessel with a ship inside it, puts the ship beside another star. That is a throw, and it carries no more than a small ship and a rover.",
  "The Ledger runs the throw-yards. It landed your crew on the rim of the Firmament, the stars the throw reaches, to found a House. No throw goes home: it would take more quintessence than any House has gathered, and the Earth's lamp stopped answering ten years ago.",
  "A red-gold glow stands in your sky, toward the centre: the Athanor. Four expeditions have gone toward it, and two came back.",
];
// How to play's shorter story: the circumstance in two sentences.
export const HOWTO_STORY = "The Ledger landed your crew here with a rover, and no throw goes home. Everything else is made here.";
// The climb in three stages, each a heading and one line of means. goals: the ladder's steps each covers
// (sim/goals.ts GOALS, in order; scripts/check-catalog.mjs fails when a step is in none or in two).
export const CLIMB = [
  { n: 1, head: "Create shelter", means: "Mine the ground; the rover's Crucible makes glass and ceramic, and a base's Furnace smelts metal.", goals: ["sensor", "mine", "smelt", "found", "power", "furnace", "refine", "learn", "thruster", "lab", "mk2"] },
  { n: 2, head: "Climb the edge range", means: "A Flight engine flies over the mountains at this face's edge.", goals: ["flight", "cross", "propellant", "mk3"] },
  { n: 3, head: "To the stars", means: "Launch to orbit and the moon, then warp out of the system.", goals: ["orbit", "moon", "fabricator", "mk4", "leave", "trade", "drone", "mk5", "warp"] },
];
export const INTRO_DISMISS = { fine: "Press any key to begin.", coarse: "Tap to begin." };
// Under every page but the last.
export const INTRO_NEXT = { fine: "Press any key to go on.", coarse: "Tap to go on." };

/** Text cut into lines of n columns at most, at spaces. */
export function wrapTo(text, n) {
  const out = []; let line = "";
  for (const w of String(text).split(" ")) { if (line && line.length + 1 + w.length > n) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
  if (line) out.push(line);
  return out;
}
/** The climb as a text region's lines: each stage's heading, then its means indented under it. */
export function climbLines(cols) {
  const out = [];
  for (const s of CLIMB) {
    out.push([[`${s.n} `, "flag"], [s.head, "accent"]]);
    for (const l of wrapTo(s.means, Math.max(10, cols - 2))) out.push([["  " + l, "dim"]]);
  }
  return out;
}
const flatOf = (l) => (typeof l === "string" ? l : l.map((r) => r[0]).join(""));
/**
 * The introduction as pages for a frame `cols` wide and `rows` tall inside (Infinity: the story on one page). The
 * opening and the story fill the first pages, a paragraph never cut where a page holds it whole; the climb is the last
 * page, so its three stages are read together. Each page ends on a blank line and the line that says how to go on,
 * with the page's number where there is more than one. planet: the world's name for the body the crew stands on.
 */
export function introPages(planet, cols, rows = Infinity, { coarse = false } = {}) {
  const para = (t, role) => wrapTo(t, cols).map((l) => [[l, role]]);
  const room = Math.max(4, rows - 2), pages = [];
  let page = [];
  const flush = () => { if (page.length) pages.push(page); page = []; };
  for (const block of [para(introOpening(planet), "accent"), ...INTRO_STORY.map((t) => para(t, "dim"))]) {
    if (page.length && page.length + 1 + block.length > room) flush();
    if (page.length) page.push("");
    // A paragraph taller than a page runs over to the next.
    for (const l of block) { if (page.length >= room) flush(); page.push(l); }
  }
  flush();
  for (const l of climbLines(cols)) { if (page.length >= room) flush(); page.push(l); }
  flush();
  return pages.map((lines, i) => {
    const last = i === pages.length - 1, how = (last ? INTRO_DISMISS : INTRO_NEXT)[coarse ? "coarse" : "fine"];
    return [...lines, "", [[how, "flag"], ...(pages.length > 1 ? [[" ".repeat(Math.max(1, cols - how.length - `${i + 1}/${pages.length}`.length)) + `${i + 1}/${pages.length}`, "dim"]] : [])]];
  });
}
/** The whole introduction as one plain text, as a screen reader and a script read it: every page, in order. */
export function introText(planet, opts) {
  const [story, climb] = introPages(planet, 400, Infinity, opts);
  return [...story.slice(0, -2), "", ...climb].map(flatOf).join("\n").replace(/ +\d\/\d$/, "");
}
/** One page's plain text. */
export const pageText = (lines) => lines.map(flatOf).join("\n");

// Shown once per universe per device: the key is the universe's id (plan 70: its join code, or a name from before codes).
export const introKey = (world) => `exo.intro.${world}`;
/**
 * Whether this device has still to show a universe's introduction. recent: the universes the device had opened before
 * this load (universes.js, exo.universes). A universe opened before the introduction existed is one the player has
 * seen, and is marked so; a new one is marked pending until the introduction is dismissed, so a tab closed on it
 * shows it again.
 */
export function introDue(world, store, recent = []) {
  const key = introKey(world);
  let v = null;
  try { v = store.getItem(key); } catch { return false; }
  if (v === null) { v = recent.includes(world) ? "1" : "0"; try { store.setItem(key, v); } catch { /* private mode: shown each load */ } }
  return v !== "1";
}
export function introSeen(world, store) { try { store.setItem(introKey(world), "1"); } catch { /* private mode */ } }
