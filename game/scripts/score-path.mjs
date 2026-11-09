// Test score.js: music(seed, ...) deterministic note-for-note over an hour; every note in the star's mode; no bells/glock/chimes in music().

import { piece, music, productTune, parseTune } from "../client/score.js";
import assert from "assert/strict";

const SEED = "LIBRA";
const STAR_CLASS = "G";
const P = piece(SEED, STAR_CLASS);

// music() should be deterministic.
const t0 = 0;
const t1 = 3600; // one hour

const notes1 = music(P, t0, t1, 2, 1, 0, 0);
const notes2 = music(P, t0, t1, 2, 1, 0, 0);

assert.strictEqual(notes1.length, notes2.length, "music() should be deterministic");
for (let i = 0; i < notes1.length; i++) {
  const n1 = notes1[i], n2 = notes2[i];
  assert.strictEqual(n1.t, n2.t, `note ${i} t should match`);
  assert.strictEqual(n1.inst, n2.inst, `note ${i} inst should match`);
  if (n1.midi != null) assert.strictEqual(n1.midi, n2.midi, `note ${i} midi should match`);
  assert.strictEqual(n1.dur, n2.dur, `note ${i} dur should match`);
  assert.strictEqual(n1.gain, n2.gain, `note ${i} gain should match`);
}

// Every note in the star's mode.
const MODE = P.mode; // array of scale degrees [0, 2, 4, 7] for lydian
for (const n of notes1) {
  if (n.midi == null) continue; // chip cues don't have midi
  const deg = n.midi - P.root;
  // Check if degree is in mode (within one octave)
  const degInOctave = ((deg % 12) + 12) % 12;
  const inMode = MODE.some((d) => degInOctave === d);
  assert(inMode, `note ${n.midi} (deg=${deg}, degInOctave=${degInOctave}) should be in mode (root=${P.root}, mode=[${MODE}])`);
}

// No bells/glock/chimes in music() output.
const FORBIDDEN = ["bells", "glock", "chimes", "piano", "marimba", "vibes", "organ"]; // struck voices are for arrivals and owner tunes only
for (const n of notes1) {
  assert(!FORBIDDEN.includes(n.inst), `music() should not use ${n.inst}`);
}

console.log("score-path: OK");
console.log(`  - ${notes1.length} notes over one hour`);
console.log(`  - all in mode [${MODE}]`);
console.log(`  - no bells/glock/chimes`);

// Machinery is percussion only (no pitched note on layer 10), and nothing plays with no machine running.
{
  const withM = music(P, 0, 600, 3, 1, 3, 0), none = music(P, 0, 600, 3, 1, 0, 0);
  assert(withM.filter((n) => n.layer === 10).length > 0 && withM.filter((n) => n.layer === 10).every((n) => n.prog?.ch === "noise"), "machinery is percussion only");
  assert(none.every((n) => n.layer !== 10), "no machinery without a running machine");
  console.log("ok   machinery is percussion, only while processing");
}

// Silence is the rule: over an hour at the planet tier the melodic voices sound in fewer than a third of the bars.
{
  const bars = new Set(); const bar = P.bar * P.eighth;
  for (const n of music(P, 0, 3600, 2, 1, 0, 0)) if (n.layer !== 10 && n.inst !== "chip") bars.add(Math.floor(n.t / bar));
  const share = bars.size / Math.ceil(3600 / bar);
  assert(share < 1 / 3, `melodic voices should sound in under a third of the bars, got ${share.toFixed(2)}`);
  console.log(`ok   melodic voices sound in ${(share * 100).toFixed(0)}% of bars`);
}

// A product's tune: deterministic per item, one or two notes, in mode.
{
  const a = productTune(P, "Iron ingot", "material"), b = productTune(P, "Iron ingot", "material"), c = productTune(P, "Copper ingot", "material");
  assert.deepStrictEqual(a, b, "a product's tune is deterministic");
  assert(a.notes.length >= 1 && a.notes.length <= 2, "one or two notes");
  assert(a.notes[0].midi !== c.notes[0].midi || a.notes.length !== c.notes.length, "two items differ");
  const pairs = ["Iron ore", "Copper ore", "Stone", "Glass", "Ceramic", "Resin", "Carbon", "Zinc ingot"].map((i) => productTune(P, i).notes.length);
  assert(pairs.filter((n) => n === 2).length >= pairs.length / 2, "usually a pair");
  console.log("ok   product tunes: deterministic, usually a pair");
}

// Every pitched periodic note is a theremin or strings, for every star class.
{
  for (const cls of ["O", "B", "A", "F", "G", "K", "M"]) for (const n of music(piece("VEGA", cls), 0, 1800, 3, 1, 0, 2)) if (n.inst !== "chip") assert(n.inst === "theremin" || n.inst === "strings", `${cls}: ${n.inst}`);
  const pt = productTune(P, "Iron ingot"); assert(pt.inst === "theremin" || pt.inst === "strings", "product tones use the periodic voices");
  console.log("ok   periodic voices are theremin or strings");
}

// A base's tune in ABC parses: notes, rests, lengths, a chord, an octave mark.
{
  const P = piece("LIBRA", "G"), tune = parseTune("bells: C z G2 z c/ [ceg] c'", P);
  assert.equal(tune.inst, "bells"); assert.ok(tune.notes.length >= 6, "notes parsed"); assert.ok(tune.notes.every((n) => Number.isFinite(n.midi)), "every note has a pitch");
  assert.throws(() => parseTune("piano: C", P), "the piano is not a tune voice");
  console.log("ok   ABC tunes parse");
}
