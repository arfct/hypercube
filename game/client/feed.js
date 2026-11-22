// The feed of your own acts (plan 71, Proposed 5), pure: what happened to you between two states, written as lines
// that show at the bottom left with the log's new lines for FEED_MS and go. The events are the ones the sounds are
// played from (client/cues.js, plan 67). They are local and never stored, so the world's log does not fill with one
// player's welds. No DOM: importable by node tests (scripts/feed-path.mjs).
import { weldedOf, gatheredOf, productsOf } from "./cues.js";
import { blockOf, machineOf } from "./sim/index.js";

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
// The line under it while Data is unread: what has to happen for it to count (plan 56: read where the ship sets down).
export const UNREAD_HOW = "READ AT A BASE WITH A COMPUTER";

// An event's line.
export function lineOf(e) {
  if (e.kind === "weld") return `WELDED ${e.n > 1 ? e.n + " " : ""}${up(e.name)}`;
  if (e.kind === "gather") return `+${e.n} ${up(e.item)}`;
  if (e.kind === "product") return `${up(e.name)}: +${e.n} ${up(e.item)}`;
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
 *   { kind: "first", item, n, logged }     the crew's first of an item; its line is the log's own, so it is not shown twice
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
  for (const line of newLogLines(prev.log, next.log)) { const m = FIRST_RE.exec(line); if (m) out.push({ kind: "first", item: m[1], n: Number(m[2]), logged: true, text: line }); }
  for (const e of out) e.text = lineOf(e);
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
      }
    },
    /** Adds new lines of the world's log at `now`. skip(line) leaves one out (the player's own sample, which the feed words better). */
    log(lines, now, skip = null) { live(now); for (const text of lines) if (!skip?.(text)) rows.push({ key: null, text: String(text), until: now + ms, fresh: true, log: true, id: seq++ }); },
    /** The lines showing at `now`, oldest first: [{ text, fresh, log }]. fresh is true once, for a line new or added to since the last call. */
    lines(now) { const out = live(now).slice(-max).map((r) => ({ text: r.text, fresh: r.fresh, log: !!r.log })); for (const r of rows) r.fresh = false; return out; },
    /** When the next line goes, or null with none showing. */
    nextExpiry(now) { const l = live(now); return l.length ? Math.min(...l.map((r) => r.until)) : null; },
    clear() { rows = []; },
  };
}
