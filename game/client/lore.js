// The lore the player meets (plan 71, workstream G; plan 11's reveal schedule), pure, so node tests read the same words
// (scripts/feed-path.mjs, scripts/check-catalog.mjs). Three things:
//   Riddles that stay (Proposed 11). A riddle is the catalog's hint, one line in the Reader's voice. It is the dim
//   last line of a learned block's row and of a found item's, the title a row shows on hover, and a line of the feed
//   the first time the crew makes or finds the item (under the log's FIRST line) or learns the block (under LEARNED).
//   What resolves an unfound item's riddle (Proposed 9): the line a riddle row carries beside it.
//   The introduction: one dialog of two tabs, Guide and How to play, shown once per universe per device
//   (client/intro.js).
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
// The words of the introduction's two tabs (client/intro.js draws them): Guide, the story and then the climb, and How
// to play. Each fact stands in one tab only. The story names a thing of the setting only where the same sentence says what it is.
export const INTRO_TABS = [["guide", "Guide"], ["howto", "How to play"]];
export const introStory = (planet) => [
  `You are stranded on ${planet || "this world"}.`,
  "The Library of Alexandria never burned, and eighteen centuries on it sends crews to settle the worlds of other stars. Yours is one of them.",
  "You arrived by a fold: one burn of a rare fuel that puts a small ship beside another star. It carried your crew and a rover.",
  "That fold went one way, and no fuel came with you for another. Build a shelter, then a ship that can fold, from what this world holds.",
];
// The climb in three stages, each a heading and what it takes. goals: the ladder's steps each covers
// (sim/goals.ts GOALS, in order; scripts/check-catalog.mjs fails when a step is in none or in two).
export const CLIMB = [
  { n: 1, head: "Build a base", means: "Your vehicle's Crucible refines ore. A base's Furnace smelts metal for a field that lifts you.", goals: ["sensor", "mine", "smelt", "found", "power", "furnace", "refine", "learn", "thruster", "lab", "mk2"] },
  { n: 2, head: "Fly over the mountains", means: "Mountains ring this flat face of the planet. A Flight engine crosses them. Then make launch fuel.", goals: ["flight", "cross", "propellant", "mk3"] },
  { n: 3, head: "Reach the stars", means: "Launch to orbit and land on the moon. Reach the other planets, then fold to another star.", goals: ["orbit", "moon", "fabricator", "mk4", "leave", "trade", "drone", "mk5", "warp"] },
];
export const GUIDE_NOTE = {
  fine: "The two lines at the top left of the screen always name your next step and what to do now. Click one to open it. K opens the Guide, which lists every step.",
  coarse: "The two lines at the top left of the screen always name your next step and what to do now. Tap one to open it. The Guide button on the bottom bar lists every step.",
};
// How to play: [key or gesture, what it does], only what a player would not find alone (the owner, 2026-12-27): no row
// for the wheel, a pinch or how to leave a screen. A finger's version names buttons and gestures, never a key.
export const HOWTO = {
  fine: [
    ["WASD", "Drive. Hold Shift to drive fast."],
    ["Double-click", "The ground, to drive there. A rock, to harvest it for Stone."],
    ["C", "Collect ore from the nearest field."],
    ["I", "Inventory. Turn an ore's switch on there and the Crucible refines it."],
    ["V", "Build mode, once you hold Stone."],
    ["M", "The map of the land around you."],
  ],
  coarse: [
    ["Drag", "One finger on the ground drives that way. Two fingers pan the view."],
    ["Double-tap", "The ground, to drive there. A rock, to harvest it for Stone."],
    ["Collect", "The button at the bottom right collects ore from the nearest field."],
    ["Ore switch", "In the inventory. Turn an ore's switch on and the Crucible refines it."],
    ["Inventory", "On a phone it is in the top row of the Guide window."],
    ["Edit", "Bottom left, once you hold Stone. Build mode."],
  ],
};
const KEY_COLS = 14;

/** Text cut into lines of n columns at most, at spaces. */
export function wrapTo(text, n) {
  const out = []; let line = "";
  for (const w of String(text).split(" ")) { if (line && line.length + 1 + w.length > n) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
  if (line) out.push(line);
  return out;
}
/** Where a crew is on the climb, from sim/goals.ts goalsFor's answer (or null): per stage { done, total, now }, now the next step's title in the stage it falls in. */
export function climbProgress(view) {
  const steps = view?.steps ?? [], next = steps[view?.next ?? -1];
  return CLIMB.map((s) => ({ done: steps.filter((x) => x.done && s.goals.includes(x.id)).length, total: s.goals.length, now: next && s.goals.includes(next.id) ? next.title : null }));
}
/** One tab's text region lines, `cols` wide. o: { planet, coarse, goals (goalsFor's answer) }. */
export function introLines(tab, cols, { planet = "", coarse = false, goals = null } = {}) {
  const n = Math.max(10, cols), way = coarse ? "coarse" : "fine";
  const para = (t, role, indent = "") => wrapTo(t, n - indent.length).map((l) => [[indent + l, role]]);
  if (tab === "guide") {
    const at = climbProgress(goals), out = introStory(planet).flatMap((t, i) => [...para(t, i ? "dim" : "accent"), ""]);
    CLIMB.forEach((s, i) => {
      const p = at[i], tally = `${p.done}/${p.total}`, head = `${s.n} ${s.head}`;
      out.push([[`${s.n} `, "flag"], [s.head, "accent"], [" ".repeat(Math.max(1, n - head.length - tally.length)) + tally, "dim"]], ...para(s.means, "dim", "  "));
      if (p.now) out.push(...para(`Now: ${p.now}`, "flag", "  "));
      out.push("");
    });
    return [...out, ...para(GUIDE_NOTE[way], "dim")];
  }
  const out = [];
  for (const [k, t] of HOWTO[way]) wrapTo(t, Math.max(10, n - KEY_COLS)).forEach((l, i) => out.push([[(i ? "" : k).padEnd(KEY_COLS), "flag"], [l, "dim"]]));
  return out;
}
/** Lines as plain text. */
export const linesText = (lines) => lines.map((l) => (typeof l === "string" ? l : l.map((r) => r[0]).join(""))).join("\n");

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
