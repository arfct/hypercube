// Pure music score: piece(seed, cls), music(P, t0, t1, tier, activity, machines, crew), signature(P, kind, place), parseTune(text, P), productTune(P, item, stage)
// No AudioContext, no DOM - importable by node tests.

const hash32 = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const unit = (seed, tag, i) => mulberry(hash32(`${seed}|${tag}|${i}`))();
const shuffle = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const MODES = { lydian: [0, 2, 4, 6, 7, 9, 11], ionian: [0, 2, 4, 5, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10] };
const MODE_OF = { O: "lydian", B: "lydian", A: "ionian", F: "ionian", G: "mixolydian", K: "dorian", M: "aeolian" };
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// The piece for one sector: everything derived once from (seed, class).
export function piece(seed, cls) {
  const r = mulberry(hash32(seed + "|" + cls));
  const mode = MODES[MODE_OF[cls]];
  const root = Math.floor(r() * 12);
  const tempo = 44 + Math.floor(r() * 15);           // 44..58 bpm
  const density = 0.4 + r() * 0.2;                   // share of a cell's steps that sound: 0.4..0.6
  const eighth = 30 / tempo;                          // seconds per eighth
  const pool = [0, 5, 3, 4];                          // degrees (0-based): I vi IV V
  const n = 3 + (r() < 0.5 ? 1 : 0);
  const chords = shuffle(r, pool.slice(0, n));
  if (chords[0] !== 0) { const i = chords.indexOf(0); [chords[0], chords[i]] = [chords[i], chords[0]]; }
  const barsPer = r() < 0.5 ? 8 : 12;
  const bar = 8;                                      // eighths per bar (4/4)
  const cycleEighths = chords.length * barsPer * bar;
  // Cells: lengths 5, 7, 8 in eighths; the third runs in triplet eighths (3:2). Each is a contour over chord tones.
  const contour = (len) => Array.from({ length: len }, () => Math.floor(r() * 4));   // index into chord tones across an octave: 0..3 = root,3rd,5th,root+8
  const cells = [{ len: 5, grid: 2, shape: contour(9) }, { len: 7, grid: 2, shape: contour(9) }, { len: 8, grid: 3, shape: contour(10) }];
  const motif = shuffle(r, [0, 2, 4, 1]); // four scale degrees
  // The periodic voices are bowed or sung, never struck: bells, glockenspiel and chimes are reserved for arrivals.
  const voices = r() < 0.5 ? { cell: "horn", second: "reed" } : { cell: "reed", second: "horn" };
  // The machinery riff: eight eighths, stepwise from the chord root within a fifth, one chromatic passing tone, the root on the downbeat.
  const riff = [{ d: 0 }]; let d = 0;
  for (let k = 1; k < 8; k++) { d = Math.max(0, Math.min(4, d + (r() < 0.5 ? 1 : -1) * (r() < 0.8 ? 1 : 2))); riff.push({ d, flat: false }); }
  // Use mode degrees instead of chromatic passing tones to stay in key.
  const flatIdx = 3 + Math.floor(r() * 3);
  riff[flatIdx].d = (riff[flatIdx - 1]?.d ?? 0) + 1; // step up within mode
  // One to three of the eight steps rest (never the downbeat), so a statement is five to seven notes; a block states it once, one in four twice.
  for (let n = 1 + Math.floor(r() * 3), guard = 0; n > 0 && guard < 20; guard++) { const k = 1 + Math.floor(r() * 7); if (!riff[k].rest) { riff[k].rest = true; n--; } }
  const machDouble = r() < 0.6;
  return { seed, cls, mode, modeName: MODE_OF[cls], root, tempo, density, eighth, chords, barsPer, bar, cycleEighths, cells, motif, voices, riff, machDouble, crewPan: [0.7, -0.7, 0.3].map((x) => x * (0.8 + 0.2 * r())) };
}

export const scaleMidi = (P, degree, octave = 4) => 12 * (octave + 1) + P.root + P.mode[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);
export const chordTones = (P, chordDeg) => [0, 2, 4, 7].map((o) => chordDeg + o);   // scale degrees of the triad plus the octave

// Where the piece is at sim time t.
export function position(P, t) {
  const e = Math.floor(t / P.eighth);
  const cycle = Math.floor(e / P.cycleEighths), inCycle = e - cycle * P.cycleEighths;
  const chordIdx = Math.floor(inCycle / (P.barsPer * P.bar));
  return { e, cycle, inCycle, chordIdx, chord: P.chords[chordIdx], bar: Math.floor(inCycle / P.bar), barInChord: Math.floor((inCycle % (P.barsPer * P.bar)) / P.bar) };
}

// Additive process: every second cycle a cell gains or loses a note, from the seed, within two of its length (bounded, O(1) in the cycle).
export const cellLen = (P, ci, cycle) => { const step = Math.floor(cycle / 2); const d = step === 0 ? 0 : Math.floor(unit(P.seed, "add" + ci, step) * 5) - 2; return Math.max(3, Math.min(P.cells[ci].shape.length, P.cells[ci].len + d)); };

// The notes due in [t0, t1): { t, inst, midi, dur, gain, layer }. Pure.
// Machinery is percussion only, and only while a machine is processing (the caller counts those): no pitch, so
// the melodic register stays free for the product tones.
function machinery(P, i, pos, tones, step, machines) {
  const out = [], t = i * step, k8 = ((i % 8) + 8) % 8, beat = k8 % 2 === 0, dbl = P.machDouble;
  // Percussion on the eighth grid: kick on 1 and 3 from one machine; anvil on 1, 3 and the and of 4 from two; hat from three (off-beats, or every eighth at double time).
  if (k8 === 0 || k8 === 4) out.push({ t, inst: "chip", prog: { ch: "noise", slot: "kick", mode: 15, clock: 0.12, lp: 320, notes: ["1"], env: [15, -1, 1.2], len: 70 }, gain: 1.3, layer: 10 });
  if (machines >= 2 && (k8 === 0 || k8 === 4 || k8 === 7)) out.push({ t, inst: "chip", prog: { ch: "noise", slot: "anvil", mode: 15, clock: 0.45, lp: 1800, notes: ["1"], env: [15, -1, 1.5], len: 90 }, gain: 1.2, layer: 10 });
  if (machines >= 3 && (dbl || !beat)) out.push({ t, inst: "chip", prog: { ch: "noise", slot: "hat", mode: 7, clock: 1.2, notes: ["1"], env: [8, -1, 1], len: 30 }, gain: dbl && beat ? 0.5 : 0.8, layer: 10 });
  return out;
}

export function music(P, t0, t1, tier, activity, machines = 0, crew = 0) {
  const out = [];
  const grids = [{ g: 2, step: P.eighth }, { g: 3, step: P.eighth * 2 / 3 }];
  for (const { g, step } of grids) {
    const i0 = Math.ceil(t0 / step), i1 = Math.ceil(t1 / step);
    for (let i = i0; i < i1; i++) {
      const t = i * step, pos = position(P, t);
      const tones = chordTones(P, pos.chord);
      P.cells.forEach((cell, ci) => {
        if (cell.grid !== g) return;
        const layerNeeded = ci === 0 ? 2 : 3;       // planet adds cell 0; base adds cells 1 and 2
        if (tier < layerNeeded) return;
        // activity thins: at 0 only cell 0 sounds, at 1 all
        if (ci > 0 && activity < (ci === 1 ? 0.34 : 0.67)) return;
        const len = cellLen(P, ci, pos.cycle);
        const k = ((i % len) + len) % len;
        const rep = Math.floor(i / len);
        if (unit(P.seed, "say" + ci, rep) > 1 / 6) return;                     // a cell speaks one repeat in six and is silent the rest: long silences are the rule
        if (unit(P.seed, "gate" + ci, i) > P.density * (ci === 0 ? 1 : 0.7)) return;  // most steps are rests: the cell is a contour the ear completes
        if (unit(P.seed, "bar", Math.floor(t / (P.bar * P.eighth))) < 1 / 6) return;  // one bar in six, every cell rests together
        const toneIdx = cell.shape[k];
        let m = scaleMidi(P, tones[toneIdx], ci === 2 ? 4 : 3);           // the horn's register
        if (unit(P.seed, "oct" + ci, i) < 1 / 40) m += 12;                      // one note an octave up
        const inst = ci === 0 ? P.voices.cell : ci === 1 ? P.voices.second : "horn";
        out.push({ t, inst, midi: m, dur: step * 0.95, gain: ci === 0 ? 0.35 : 0.25, layer: ci });
      });
      // Crew: one voice per crewmate present, the first cell's contour shifted a chord tone up per mate, sparse, panned to where they are.
      if (g === 2 && tier >= 2) for (let c = 1; c <= Math.min(3, crew); c++) {
        const len = cellLen(P, 0, pos.cycle), k = ((i % len) + len) % len;
        if (unit(P.seed, "crewSay" + c, Math.floor(i / len)) > 1 / 4) continue;  // a crewmate's voice, one repeat in four
        if (unit(P.seed, "crew" + c, i) > P.density * 0.5) continue;
        if (unit(P.seed, "bar", Math.floor(t / (P.bar * P.eighth))) < 1 / 6) continue;
        out.push({ t, inst: c % 2 ? P.voices.second : P.voices.cell, midi: scaleMidi(P, tones[(P.cells[0].shape[k] + c) % 4], 3), dur: step * 0.95, gain: 0.28, pan: P.crewPan[c - 1], layer: 20 + c });
      }
      // Machinery, when any runs. From the planet tier so a base's rhythm is heard on approach; the scheduler scales it by distance.
      if (g === 2 && tier >= 2 && machines > 0) out.push(...machinery(P, i, pos, tones, step, machines));
      // Ship tier: a pulse channel on the eighths, low and quiet.
      if (g === 2 && tier >= 4 && i % 2 === 0) out.push({ t, inst: "chip", midi: scaleMidi(P, tones[0], 2), dur: step * 0.5, gain: 0.08, layer: 9 });
    }
  }
  return out;
}

// A product made by a machine: each item has a tone, usually a pair. The first note is the item's own scale degree
// (its name hashed), the second follows at the next eighth: a third up for raw, a fifth for a material, an octave for a
// composite, and one item in four is a single note. Resolved against the chord playing when it sounds.
export function productTune(P, item, stage = "material", t = 0) {
  const u = (k) => unit("item", item, k), deg = Math.floor(u(1) * 7), oct = stage === "composite" ? 4 : 3;
  const up = stage === "raw" ? 2 : stage === "composite" ? 7 : 4, single = u(2) < 1 / 4;
  const inst = u(3) < 0.5 ? P.voices.cell : P.voices.second;
  const notes = [{ t, midi: scaleMidi(P, deg, oct), dur: P.eighth * 3 }];
  if (!single) notes.push({ t: t + P.eighth, midi: scaleMidi(P, deg + up, oct), dur: P.eighth * 3 });
  return { inst, gain: 0.8, notes };
}

// Chord changes in [t0, t1) for the pads: { t, chord, until }.
export function chordChanges(P, t0, t1) {
  const span = P.barsPer * P.bar * P.eighth, out = [];
  for (let k = Math.ceil(t0 / span); k * span < t1; k++) { const pos = position(P, k * span + 1e-6); out.push({ t: k * span, chord: pos.chord, until: (k + 1) * span }); }
  return out;
}

// Arrivals: each place has a bell signature.
export function signature(P, kind, place) {
  const u = (i) => unit(place, "sig" + kind, i), e = P.eighth, triad = [0, 2, 4];
  if (kind === "system") { const n = 3 + (u(0) < 0.5 ? 1 : 0), seq = Array.from({ length: n - 1 }, (_, i) => triad[Math.floor(u(i + 1) * 3)]); seq.push(0); return { inst: "bells", gain: 0.5, notes: seq.map((d, i) => ({ t: i * e * 2, midi: scaleMidi(P, d, i === n - 1 ? 3 : 3 + (u(i + 9) < 0.5 ? 1 : 0)), dur: 6 })) }; }
  if (kind === "planet") { let d = Math.floor(u(0) * 7); return { inst: "glock", gain: 0.45, notes: [0, 1, 2, 3].map((i) => { if (i) d = Math.max(0, Math.min(9, d + (u(i) < 0.5 ? -1 : 1) * (u(i + 4) < 0.7 ? 1 : 2))); return { t: i * e, midi: scaleMidi(P, d, 5), dur: 3 }; }) }; }
  // base: three notes for most (one in five has two): a step or leap from the first, then a fifth or fourth up or back to the first, a beat apart.
  if (kind === "base") { const d = Math.floor(u(0) * 7), two = u(1) < 0.2, d2 = d + (u(2) < 0.5 ? 1 : -1) * (u(3) < 0.6 ? 1 : 2), d3 = u(4) < 0.4 ? d : d + (u(5) < 0.5 ? 4 : 3); const degs = two ? [d, d3] : [d, d2, d3]; return { inst: "chimes", gain: 0.5, notes: degs.map((x, i) => ({ t: i * e * 2, midi: scaleMidi(P, x, 4), dur: 5 })) }; }
  const d = Math.floor(u(0) * 7), o = u(1) < 0.5 ? 5 : 6; return { inst: "glock", gain: 0.3, notes: [{ t: 0, midi: scaleMidi(P, d, o), dur: 2 }, { t: e / 2, midi: scaleMidi(P, d, o + 1), dur: 2 }] };
}

// ABC notation parser for base arrival tones.
const TUNE_INST = { bells: 0.5, chimes: 0.5, glock: 0.45, marimba: 0.5, vibes: 0.5 }; // no piano: its attack is too hard for this music
const ABC_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parseTune(text, P) {
  let inst = "chimes", body = text.trim();
  const m = /^([a-z]{3,})\s*:\s*/i.exec(body); if (m) { if (!(m[1].toLowerCase() in TUNE_INST)) throw new Error(`no instrument "${m[1]}"`); inst = m[1].toLowerCase(); body = body.slice(m[0].length); }
  body = body.replace(/\|/g, " ");
  const re = /\[[^\]]*\]\d*(?:\/\d*)?|[\^_=]*[A-Ga-gz][#b]?[,']*\d*(?:\/\d*)?|\S+/g;
  const tokens = body.match(re) ?? [];
  if (tokens.length === 0) throw new Error("empty");
  const lengthOf = (str) => { const r = /(\d*)(\/(\d*))?$/.exec(str); let n = r[1] ? +r[1] : 1; if (r[2]) n /= r[3] ? +r[3] : 2; if (!(n > 0)) throw new Error(`bad length in "${str}"`); return n; };
  const pitch = (tok) => {
    const r = /^([\^_=]*)([A-Ga-g])([#b]?)([,']*)$/.exec(tok); if (!r) throw new Error(`bad note "${tok}"`);
    let acc = 0; for (const c of r[1]) acc += c === "^" ? 1 : c === "_" ? -1 : 0; if (r[3] === "#") acc += 1; if (r[3] === "b") acc -= 1;
    let oct = r[2] === r[2].toLowerCase() ? 5 : 4; for (const c of r[4]) oct += c === "'" ? 1 : -1;
    return 12 * (oct + 1) + ABC_PC[r[2].toUpperCase()] + acc + P.root;        // written in C, sounded at the system's root
  };
  const notes = []; let t = 0;
  for (const tok of tokens) {
    const core = tok.replace(/\d*(\/\d*)?$/, ""), len = lengthOf(tok) * P.eighth;
    if (/^z$/i.test(core)) { t += len; continue; }
    const parts = core.startsWith("[") ? (core.slice(1, core.lastIndexOf("]")).match(/[\^_=]*[A-Ga-g][#b]?[,']*/g) ?? []) : [core];
    if (parts.length === 0) throw new Error(`empty chord "${tok}"`); if (parts.length > 4) throw new Error(`more than 4 notes in "${tok}"`);
    for (const part of parts) notes.push({ t, midi: pitch(part), dur: Math.max(2, len * 2) });
    t += len;
    if (t > 12 * P.eighth + 1e-6) throw new Error("longer than 12 eighths");
  }
  return { inst, gain: TUNE_INST[inst], notes };
}

// The seeded signature written back in ABC.
export function tuneOf(sig, P) {
  const NAMES_ABC = ["C", "^C", "D", "^D", "E", "F", "^F", "G", "^G", "A", "^A", "B"];
  const tok = (midi) => { const rel = midi - P.root, oct = Math.floor(rel / 12) - 1, pc = ((rel % 12) + 12) % 12; let n = NAMES_ABC[pc]; if (oct >= 5) { n = n.toLowerCase(); n += "'".repeat(oct - 5); } else n += ",".repeat(Math.max(0, 4 - oct)); return n; };
  const steps = sig.notes.map((n) => Math.round(n.t / P.eighth)), out = [];
  const byStep = new Map(); sig.notes.forEach((n, i) => byStep.set(steps[i], [...(byStep.get(steps[i]) ?? []), n.midi]));
  const last = Math.max(...steps);
  for (let k = 0; k <= last; k++) {
    const ms = byStep.get(k); if (!ms) { const prev = out[out.length - 1]; if (prev && /^z(\d*)$/.test(prev)) { out[out.length - 1] = "z" + ((+RegExp.$1 || 1) + 1); } else out.push("z"); continue; }
    out.push(ms.length > 1 ? `[${ms.map(tok).join("")}]` : tok(ms[0]));
  }
  return `${sig.inst}: ${out.join(" ")}`;
}
