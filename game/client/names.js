// The client's one call for an item's name (plan 71, workstream E): the sim's nameFor (sim/names.ts) over what the
// crew knows, held once per state message. An item the crew has found is written plain, in capitals as the interface
// writes material names; one it has heard of, or that the place itself shows (a field on the ground, a trade row), in
// Enigma's phonemic script as the table spells it, never upper-cased: `Kɑɑpɚɹ ooɹ`. Only the Materials tab lists an
// item the crew has never met, as its riddle (client/catalog.js itemRows).
//
// The pure half takes the knowledge (`know`, sim knowledgeOf) so scripts read the same words; the bound half reads
// the newest state through bindNames, for the places that hold no state (a row's text, a toast).
import { ITEMS, itemOf, knowledgeOf, named, spokenName } from "./sim/index.js";
import { cellsOf } from "@arfct/system-ascii";

const up = (s) => String(s).toUpperCase();
const esc = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Item names in running text: as written (Copper ore) and in capitals (COPPER ORE), longest first, whole words.
const BY_TEXT = new Map(ITEMS.flatMap((i) => [[i.name, i.name], [up(i.name), i.name]]));
const NAMES = new RegExp(`\\b(${[...BY_TEXT.keys()].sort((a, b) => b.length - a.length).map(esc).join("|")})\\b`, "g");

/** The columns a text takes on the cell grid: an accent shares its letter's cell, so never `.length`. */
export const cols = (s) => cellsOf(String(s)).length;

/**
 * An item's name as a place writes it: { text, state, veiled }. Found: the plain name, in capitals unless o.plain.
 * Not found: the phonemic name, whatever the state, since a name that is written is spoken at the least. state is
 * the crew's (riddle, heard, known); o.met says the place itself shows the thing (a field on the ground, a trade
 * row), which is then heard, never a riddle. With no knowledge (no state yet, a script) every name is plain.
 */
export function shown(know, name, o = {}) {
  const plain = o.plain ? name : up(name);
  if (!know || !itemOf(name)) return { text: plain, state: "known", veiled: false };
  const state = named(know, name, !!o.met).state;
  return state === "known" ? { text: plain, state, veiled: false } : { text: spokenName(name), state, veiled: true };
}
/** The text alone. */
export const nameOf = (know, name, o) => shown(know, name, o).text;
/**
 * Running text with every item the crew has not found written in the script: `COLLECT STONE 1/3` reads
 * `COLLECT Stoʊn 1/3`. Known names are left as they stand; o.up raises them (the interface's capitals).
 */
export function veilText(know, text, o = {}) {
  if (typeof text !== "string" || !text) return text;
  return text.replace(NAMES, (m) => { const name = BY_TEXT.get(m), n = shown(know, name, { plain: true }); return n.veiled ? n.text : o.up ? up(m) : m; });
}
/** An ore's short name, as the planet's entry lists it (Copper for Copper ore): the phonemic name loses its last word too. */
export function shortOre(know, name) {
  const n = shown(know, name, { plain: true, met: true });
  return / ore$/.test(name) ? n.text.split(" ").slice(0, -1).join(" ") : n.text;
}

// The script's words, so capitals can be kept off them: a phonemic name is written as the table spells it.
const SPOKEN = new Set(ITEMS.flatMap((i) => spokenName(i.name).normalize("NFC").split(" ")));
const spoken = (w) => SPOKEN.has(w.replace(EDGE, "").normalize("NFC"));
const EDGE = /^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu;
/** Whether a text holds a word of the script. */
export const hasSpoken = (text) => String(text).split(/\s+/).some(spoken);
/**
 * A text in capitals, as the interface writes its lines, with the script's words left as they are:
 * `Go to Kɑɑpɚɹ ooɹ field 2` reads `GO TO Kɑɑpɚɹ ooɹ FIELD 2`. Use it wherever a line that may name an item is raised.
 */
export function upper(text) {
  const s = String(text ?? "");
  return s.split(/(\s+)/).map((w) => (spoken(w) ? w : w.toUpperCase())).join("");
}

// ---- bound to the newest state ----
let src = null, at = null, ship = null, held = null;
/** o.state(): the newest world state or null; o.me(): your ship or null; o.guide(): its guide (optional). */
export function bindNames(o) { src = o; at = null; held = null; }
/** What your crew knows now, worked out once per state message; null with no state (every name then reads plain). */
export function knowNow() {
  const s = src?.state?.() ?? null, me = src?.me?.() ?? null;
  if (!s || !me) return null;
  if (s !== at || me.id !== ship) { at = s; ship = me.id; held = knowledgeOf(s, me, src.guide ? src.guide() ?? null : undefined); }
  return held;
}
/** An item's name as written now: capitals when found, the script when not. */
export const itemName = (name, o) => nameOf(knowNow(), name, o);
/** An item's state now: riddle, heard or known. */
export const itemState = (name) => { const k = knowNow(); return k ? named(k, name).state : "known"; };
/** Running text as written now. */
export const veil = (text, o) => veilText(knowNow(), text, o);
/**
 * Writes a line into an element the stylesheet raises to capitals (a button, a menu row, a world label): with a word
 * of the script in it the capitals are written here and the element's own transform is turned off for it.
 */
export function setLabel(el, text) {
  const spoken = hasSpoken(text);
  el.textContent = spoken ? upper(text) : text;
  el.style.textTransform = spoken ? "none" : "";
}
