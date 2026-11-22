// Enigma's notation (arfct/enigma, NOTATION.md) as a pure function (plan 71, workstream E): what turns eSpeak NG's
// output for a text, IPA with stress ticks and length colons (`kˈɑːpɚɹ ˈoːɹ`), into the phonemic script the game
// writes a heard name in (`Kɑɑpɚɹ ooɹ`). Ported from Enigma's app.js at its defaults: sparse accents, doubled long
// vowels, capitals and clause punctuation restored, numerals verbatim, script theta. No engine here: the caller
// gives the engine's lines (scripts/build-names.mjs runs it; the tests give fixtures).
//
// The rules, numbered as NOTATION.md's table:
//   1 a primary tick on a word's first vowel is unwritten        hˈoʊld -> hoʊld
//   2 a later primary tick is an acute on its vowel run's first   ɐɡˈoʊ -> ɐɡóʊ
//   3 a secondary tick is a grave, always                         ˌɪntɚ -> ɪ̀ntɚ
//   4 a length colon doubles the vowel, the echo lowercase        tɹˈuːθs -> tɹuuϑs
//   5 the source's capitals are restored on the first base letter
//   6 clause punctuation is restored from the source
//   7 a standalone numeral is carried through verbatim
//   9 theta is the script form ϑ (capital ϴ)
// (8, hover titles, is the page's and has no part in a string.)

const ACUTE = "\u0301", GRAVE = "\u0300";
/** eSpeak's vowel inventory, for finding a stressed nucleus (NOTATION.md, Implementation constraints). */
export const VOWELS = "iɪyʏeøɛœæaɶɑɒɔoʊuʉɨᵻᵿʌəɚɜɝɐɞɤ";
const V = VOWELS + VOWELS.toUpperCase();
const VOWEL_RUN = `[${V}ː˞]+`;
const PRIMARY = new RegExp(`ˈ(${VOWEL_RUN})`, "g"), SECONDARY = new RegExp(`ˌ(${VOWEL_RUN})`, "g");
const ANY_VOWEL = new RegExp(`[${V}]`), TICKS = /[ˈˌ]/g;
const LONG = new RegExp(`([${V}])([\\u0300-\\u036F]*)ː`, "g");

// The accent goes on the first character of the vowel run (the nucleus of a diphthong).
const mark = (run, accent) => { const c = [...run]; return c[0] + accent + c.slice(1).join(""); };

/** Rules 1 to 3 on one word: sparse accents for the stress ticks. */
export function applyStress(word) {
  return word
    .replace(PRIMARY, (_, run, at, whole) => (ANY_VOWEL.test(whole.slice(0, at)) ? mark(run, ACUTE) : run))
    .replace(SECONDARY, (_, run) => mark(run, GRAVE))
    .replace(TICKS, "");
}
/** Rule 4: a long vowel is written twice; the echo is lowercase and carries no accent. */
export function applyLength(word) {
  return word.replace(LONG, (_, vowel, marks) => vowel + marks + vowel.toLowerCase());
}
// The ticks are modifier letters (Lm): a first-letter rule that does not skip them raises the tick, which does nothing.
const baseLetter = (ch) => /\p{L}/u.test(ch) && !/\p{Lm}/u.test(ch);
/** Rule 5 on one word: its first base letter raised. */
export function capitalise(word) {
  const c = [...word], i = c.findIndex(baseLetter);
  if (i < 0) return word;
  c[i] = c[i].toUpperCase();
  return c.join("");
}
/** Rule 9. Capitalising can have raised θ to Θ first, so both cases are replaced. */
export const scriptTheta = (word) => word.replace(/θ/g, "ϑ").replace(/Θ/g, "ϴ");
/** One word of the engine's output in the notation: stress, then length, then theta. */
export const notateWord = (word) => scriptTheta(applyLength(applyStress(word)));

// ---- clauses: the engine splits its output at clause punctuation and drops the marks ----
const DECIMAL_POINT = /(\d)\.(?=\d)/g, DECIMAL_STANDIN = "\uE000";
const NUMBER_TOKEN = /(^|[\s“”"'‘’([{])(\d(?:[\d.,]*\d)?)(?=[\s.,:;?!…—–”"’')\]}]|$)/g;
const SEPARATOR = /((?:[.,:;?!…—–]|\uE001[^\uE001]*\uE001)+)/g;
const SPEAKABLE = /[\p{L}\p{N}]/u, CAPITALISED = /^[^\p{L}]*\p{Lu}/u;
const OPENING = /^[\s“”"'‘’([{¿¡]*([“"'‘([{¿¡]+)/, CLOSING = /([”"'’)\]}]+)[\s]*$/;
const separatorText = (s) => s.replace(/\uE001([^\uE001]*)\uE001/g, (_, numeral) => " " + numeral.split(DECIMAL_STANDIN).join("."));

/** Rule 7, before the engine: a standalone numeral is replaced with a clause break, so nothing is spoken for it. */
export const silenceNumbers = (text) => text.replace(NUMBER_TOKEN, "$1;");

/** The source's clauses as the engine will split them: each { before, after, words }. */
export function clausePunctuation(text) {
  const parts = text.replace(NUMBER_TOKEN, "$1\uE001$2\uE001").replace(DECIMAL_POINT, `$1${DECIMAL_STANDIN}`).split(SEPARATOR);
  const clauses = [];
  let insideQuote = false, pending = "";
  for (let i = 0; i < parts.length; i += 2) {
    const body = parts[i] || "", separator = separatorText(parts[i + 1] || "");
    if (!SPEAKABLE.test(body)) {
      const insert = body.trim() + separator;
      if (clauses.length) clauses[clauses.length - 1].after += insert; else pending += insert;
      continue;
    }
    let before = (body.match(OPENING) || ["", ""])[1] || "";
    if (pending) { before = `${pending.trim()} ${before}`; pending = ""; }
    const after = (body.match(CLOSING) || ["", ""])[1] || "";
    if (insideQuote && before.startsWith('"') && clauses.length) { clauses[clauses.length - 1].after += '"'; before = before.slice(1); }
    for (const ch of body) if (ch === '"') insideQuote = !insideQuote;
    clauses.push({ before, after: after + separator, words: body.trim().split(/\s+/).filter((w) => SPEAKABLE.test(w)).map((w) => w.split(DECIMAL_STANDIN).join(".")) });
  }
  // A closing quote whose opener fell inside a clause is dropped.
  let unclosed = 0;
  for (const c of clauses) {
    for (const ch of c.before) if (ch === '"') unclosed++;
    c.after = [...c.after].filter((ch) => { if (ch !== '"') return true; if (unclosed === 0) return false; unclosed--; return true; }).join("");
  }
  if (!clauses.length && pending.trim()) clauses.push({ before: pending.trim(), after: "", words: [] });
  return clauses;
}

/**
 * A source text and the engine's lines for it (one per clause, from `silenceNumbers(source)`) as the notation.
 * Capitals are word for word only where a clause's word counts agree (the engine runs function words together);
 * otherwise only the clause's first word is raised. Where the clause counts disagree nothing of the source can be
 * placed, and the lines are joined bare.
 */
export function notate(source, lines) {
  const punct = clausePunctuation(source);
  let out = lines.length || !punct.length ? lines : [""];
  const aligned = punct.length === out.length;
  out = out.map((line, i) => {
    const clause = aligned ? punct[i] : null, src = clause ? clause.words : [];
    let words = line.split(" ").filter(Boolean);
    if (clause && words.length && src.length) {
      if (src.length === words.length) words = words.map((w, j) => (CAPITALISED.test(src[j]) ? capitalise(w) : w));
      else if (CAPITALISED.test(src[0])) words[0] = capitalise(words[0]);
    }
    const text = words.map(notateWord).join(" ");
    if (!clause) return text;
    return clause.before + text + (/^[—–]/.test(clause.after) ? ` ${clause.after}` : clause.after);
  });
  return out.join(" ").trim();
}
