// The feed of your own acts (plan 71, Proposed 5), pure: what happened to you between two states, written as lines
// that show at the bottom left with the log's new lines for FEED_MS and go. The events are the ones the sounds are
// played from (client/cues.js, plan 67). They are local and never stored, so the world's log does not fill with one
// player's welds. No DOM: importable by node tests (scripts/feed-path.mjs).
import { weldedOf, gatheredOf, productsOf } from "./cues.js";
import { blockOf, machineOf, researchOf as crewResearch, researchLeft } from "./sim/index.js";
import { riddleOf, newFirsts, READ_MS_PER_CHAR } from "./lore.js";

// How long a line of the feed, and a new line of the log, stays on screen.
export const FEED_MS = 6000;
// The lines on screen at once: the newest.
export const FEED_MAX = 6;

const up = (s) => String(s).toUpperCase();
const FIRST_RE = /^FIRST (.+): \+(\d+) DATA$/;
// The log's lines added between two states. The log is a window that can slide, so the old one's tail is found in the new.
export function newLogLines(was, now) {
  const a = was ?? [], b = now ?? [];
  // Appended to or slid along, the new log begins with a tail of the old one: the longest such tail is what was kept.
  for (let keep = Math.min(a.length, b.length); keep > 0; keep--) {
    let same = true;
    for (let i = 0; i < keep && same; i++) same = a[a.length - keep + i] === b[i];
    if (same) return b.slice(keep);
  }
  return b.slice();
}

// What a data readout says wherever Data is shown (plan 71, Proposed 7): the crew's Data, and beside it what the
// ship has gathered from samples and not yet read at a base.
export function dataReadout(data, unread = 0) { return `${data}${unread > 0 ? ` (+${unread} UNREAD)` : ""}`; }
// The ship's telemetry line (plan 72, Proposed 11): DATA 120 +25, the second number the unread.
export function dataLine(data, unread = 0) { return `DATA ${data ?? 0}${unread > 0 ? ` +${unread}` : ""}`; }
// The crew's research under way (the sim's researchOf: { block, t0, t1 }, plan 72, Decision 1) by the ship's id, and
// what the Guide window's head reads while it runs, from the sim's researchLeft: RESEARCHING FURNACE 0:42.
const shipOf = (state, shipId) => (state?.crews && shipId ? state.ships?.find((s) => s.id === shipId) ?? { id: shipId } : null);
export function researchOf(state, shipId) { const ship = shipOf(state, shipId); return ship ? crewResearch(state, ship) : null; }
export function researchLine(state, shipId) {
  const r = researchOf(state, shipId);
  if (!r) return null;
  const left = Math.ceil(researchLeft(state, shipOf(state, shipId)));
  return `RESEARCHING ${up(blockOf(r.block)?.name ?? r.block)} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}
// The line under it while Data is unread: what has to happen for it to count (plan 56: read where the ship sets down).
export const UNREAD_HOW = "READ AT A BASE WITH A COMPUTER";

// An event's line.
export function lineOf(e) {
  if (e.kind === "weld") return `WELDED ${e.n > 1 ? e.n + " " : ""}${up(e.name)}`;
  if (e.kind === "gather") return `+${e.n} ${up(e.item)}`;
  if (e.kind === "product") return `${up(e.name)}: +${e.n} ${up(e.item)}`;
  if (e.kind === "learn") return `LEARNED ${up(e.name)}`;
  if (e.kind === "sample") return `SAMPLE: +${e.n} DATA UNREAD, READ AT A BASE`;
  return e.text ?? "";
}

/**
 * The events of the player's own acts between two states, each with its line as `text`:
 *   { kind: "weld", block, name, n }       frames this tab's figure welded (opts.welds: the ids it sent), and pieces
 *                                          the player laid already welded (a Core placed over a Core)
 *   { kind: "gather", item, n }            what the figure brought home or the scoop took in
 *   { kind: "product", block, name, item, n }  what a machine of the player's made
 *   { kind: "sample", n }                  a sample's Data, carried unread
 *   { kind: "learn", block, name }         the crew's research ended (plan 72, Decision 1): LEARNED FURNACE
 *   { kind: "first", item, n, logged }     the crew's first of an item; its line is the log's own, so it is not shown twice
 * A learn, and a first that is your own crew's, carries `lore`: the thing's riddle (client/lore.js; plan 71, Proposed
 * 11), written under its line the one time it happens.
 * The first state and a resync (opts.type "sync") are a baseline and give none; another player's weld gives none.
 */
export function feedOf(prev, next, myShipId, { type = "tick", welds = null } = {}) {
  if (!prev?.ships || !next?.ships || type === "sync" || !myShipId) return [];
  const was = prev.ships.find((s) => s.id === myShipId), me = next.ships.find((s) => s.id === myShipId);
  if (!was || !me) return [];
  const out = [];
  for (const w of weldedOf(prev, next, myShipId, welds)) out.push({ kind: "weld", block: w.block, name: blockOf(w.block).name, n: w.n });
  for (const g of gatheredOf(prev, next, myShipId)) out.push({ kind: "gather", item: g.item, n: g.n });
  for (const p of productsOf(prev, next, myShipId)) if (p.mine) out.push({ kind: "product", block: p.block, name: machineOf(p.block)?.name ?? blockOf(p.block).name, item: p.item, n: p.n ?? 1 });
  if (!!was.loaner === !!me.loaner && (me.unread ?? 0) > (was.unread ?? 0)) out.push({ kind: "sample", n: (me.unread ?? 0) - (was.unread ?? 0) });
  // Research that was under way and is not now, with its time run out: learned.
  { const r0 = researchOf(prev, myShipId), r1 = researchOf(next, myShipId);
    if (r0 && (!r1 || r1.block !== r0.block || r1.t0 !== r0.t0) && (next.t ?? 0) >= (r0.t1 ?? Infinity) - 1e-6) out.push({ kind: "learn", block: r0.block, name: blockOf(r0.block)?.name ?? r0.block, n: 1, lore: riddleOf(r0.block) }); }
  const firsts = new Map(newFirsts(prev, next, myShipId).map((n) => [n.toUpperCase(), n]));
  for (const line of newLogLines(prev.log, next.log)) { const m = FIRST_RE.exec(line); if (m) out.push({ kind: "first", item: m[1], n: Number(m[2]), logged: true, text: line, ...(firsts.has(m[1]) ? { lore: riddleOf(m[1]) } : {}) }); }
  for (const e of out) e.text = e.logged ? e.text : lineOf(e);
  return out;
}

// The lines on screen: the feed's own and the log's new ones, each for `ms` from when it was last added to. Events of
// one kind and thing that arrive while their line is still up add to it (`+1 STONE` three times reads `+3 STONE`), so
// a run of welds or a scoop is one line. `now` values are milliseconds on any one clock.
export function createFeed({ ms = FEED_MS, max = FEED_MAX } = {}) {
  let rows = [], seq = 0;
  const live = (now) => { rows = rows.filter((r) => r.until > now); return rows; };
  const keyOf = (e) => `${e.kind}|${e.block ?? ""}|${e.item ?? ""}`;
  return {
    /** Adds events from feedOf at `now`. A logged event (a first) is the log's to show. */
    push(events, now) {
      for (const e of events) {
        if (e.logged) continue;
        const key = keyOf(e), r = live(now).find((x) => x.key === key);
        if (r && e.kind !== "sample") { r.event = { ...r.event, n: r.event.n + e.n }; r.text = lineOf(r.event); r.until = now + ms; r.fresh = true; }
        else rows.push({ key, event: { ...e }, text: lineOf(e), until: now + ms, fresh: true, id: seq++ });
        if (e.lore) rows.push({ key: null, text: e.lore, until: now + ms, fresh: true, lore: true, id: seq++ });
      }
    },
    /**
     * Adds new lines of the world's log at `now`. skip(line) leaves one out (the player's own sample, which the feed
     * words better). lore(line): a riddle to write under the line (your crew's first of an item), or null. A line too
     * long to read in `ms` (a Record's text) stays READ_MS_PER_CHAR per character.
     */
    log(lines, now, skip = null, lore = null) {
      live(now);
      for (const line of lines) {
        if (skip?.(line)) continue;
        const text = String(line), until = now + Math.max(ms, text.length * READ_MS_PER_CHAR), under = lore?.(text) ?? null;
        rows.push({ key: null, text, until, fresh: true, log: true, id: seq++ });
        if (under) rows.push({ key: null, text: under, until, fresh: true, lore: true, id: seq++ });
      }
    },
    /** The lines showing at `now`, oldest first: [{ text, fresh, log, lore }]. fresh is true once, for a line new or added to since the last call. lore: a riddle, drawn dim. */
    lines(now) { const out = live(now).slice(-max).map((r) => ({ text: r.text, fresh: r.fresh, log: !!r.log, lore: !!r.lore })); for (const r of rows) r.fresh = false; return out; },
    /** When the next line goes, or null with none showing. */
    nextExpiry(now) { const l = live(now); return l.length ? Math.min(...l.map((r) => r.until)) : null; },
    clear() { rows = []; },
  };
}
