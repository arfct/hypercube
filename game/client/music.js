// The score of Music v2 (plan 66), pure: no AudioContext, no DOM, importable by node tests (scripts/score-path.mjs).
// Ported from demos/music-v2.html. One piece for each sector on absolute time: the bar is 240 / tempo seconds counted
// from the Unix epoch, so two players in one sector are in the same bar of the same chord.

// ---------- seeded rng ----------
export const hash32 = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const unit = (seed, tag, i) => mulberry(hash32(`${seed}|${tag}|${i}`))();
export const mod = (a, n) => ((a % n) + n) % n;

// ---------- theory ----------
export const MODES = { lydian: [0, 2, 4, 6, 7, 9, 11], ionian: [0, 2, 4, 5, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10] };
export const MODE_OF = { O: "lydian", B: "lydian", A: "ionian", F: "ionian", G: "mixolydian", K: "dorian", M: "aeolian" };
// Chords by function, as scale degrees from 0 (plan 66, Harmony). The second tonic chord is the relative, where the B period starts.
export const FUNCS = { lydian: { T: [0, 5], S: [1, 2], D: [4] }, ionian: { T: [0, 5], S: [3, 1], D: [4] }, mixolydian: { T: [0, 5], S: [3, 1], D: [6, 4] }, dorian: { T: [0, 2], S: [3, 1], D: [6, 4] }, aeolian: { T: [0, 2], S: [3, 5], D: [6, 4] } };
export const FN_NAME = { T: "TONIC", S: "SUBDOMINANT", D: "DOMINANT" };
export const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
export const HOME_ROOT = 2;                 // the home sector's root, D. A sector's root is a fifth further for each lane from home.
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export const nn = (m) => NAMES[mod(m, 12)] + (Math.floor(m / 12) - 1);
export const pcOf = (P, deg) => (P.root + P.mode[mod(deg, 7)]) % 12;
export const degMidi = (P, deg) => P.tonic + 12 * Math.floor(deg / 7) + P.mode[mod(deg, 7)];
export const sm = (P, deg, oct) => 12 * (oct + 1) + P.root + P.mode[mod(deg, 7)] + 12 * Math.floor(deg / 7);
export const isChordTone = (deg, c) => { const d = mod(deg - c, 7); return d === 0 || d === 2 || d === 4; };
export const roman = (P, c) => { const third = mod(P.mode[mod(c + 2, 7)] - P.mode[c], 12), d = P.mode[c] - MODES.ionian[c]; return (d < 0 ? "♭" : d > 0 ? "♯" : "") + (third === 4 ? ROMAN[c] : ROMAN[c].toLowerCase()); };
export const scaleIndex = (P, m) => { const r = m - P.root; return 7 * Math.floor(r / 12) + P.mode.indexOf(mod(r, 12)); };

// Three pad voices move to the nearest tones of the next chord: every candidate within two scale steps (four semitones) of
// each voice is tried, the cost is the distance moved, and a voicing that drops a chord tone or crosses voices is penalised.
// `toward` adds the distance to the voicing that follows, so the chord before the tonic is chosen to resolve well.
export function lead(P, prev, c, toward = null, sus = false) {
  const pcs = (sus ? [c, c + 3, c + 4] : [c, c + 2, c + 4]).map((d) => pcOf(P, d));
  const opts = prev.map((p) => { for (const reach of [4, 7]) { const o = []; for (let m = p - reach; m <= p + reach; m++) if (m >= 48 && m <= 74 && pcs.includes(mod(m, 12))) o.push(m); if (o.length) return o; } return [p]; });
  let best = prev, bc = Infinity;
  for (const a of opts[0]) for (const b of opts[1]) for (const d of opts[2]) {
    const v = [a, b, d];
    let cost = Math.abs(a - prev[0]) + Math.abs(b - prev[1]) + Math.abs(d - prev[2]) + 14 * (3 - new Set(v.map((m) => mod(m, 12))).size);
    if (a >= b || b >= d) cost += 10;
    if (d - a > 16) cost += 4;
    if (toward) for (let i = 0; i < 3; i++) { const m = Math.abs(v[i] - toward[i]); cost += m + (m > 4 ? 20 : 0); }
    if (cost < bc) { bc = cost; best = v; }
  }
  return best;
}

// ---------- the theme ----------
// Rhythm cells in eighths. A theme is one first-bar cell and one second-bar cell; every second-bar cell ends on a long note
// that starts on beat 3, so a phrase always ends on a strong beat.
export const BAR1 = [[2, 2, 2, 2], [3, 1, 2, 2], [2, 1, 1, 4], [4, 2, 2], [3, 1, 4], [2, 2, 4], [2, 2, 3, 1], [1, 1, 2, 2, 2], [4, 3, 1], [2, 2, 1, 1, 2]];
export const BAR2 = [[2, 2, 4], [3, 1, 4], [1, 1, 2, 4], [4, 4], [2, 1, 1, 4], [1, 3, 4]];
export const cellNotes = (cell, e0) => { let e = e0; return cell.map((len) => { const n = { e, len }; e += len; return n; }); };
// 32 candidates from the seed: a walk over scale degrees (a step 7 times in 10, a third 2 in 10, a wider leap 1 in 10, and a
// leap is always left by a step the other way), scored by the rules of plan 66; the best is the sector's theme.
export function makeTheme(seed, cls) {
  let best = null;
  for (let c = 0; c < 32; c++) {
    const r = mulberry(hash32(`${seed}|${cls}|theme|${c}`));
    const notes = [...cellNotes(BAR1[Math.floor(r() * BAR1.length)], 0), ...cellNotes(BAR2[Math.floor(r() * BAR2.length)], 8)];
    let d = [0, 2, 4, 0, 2, -3][Math.floor(r() * 6)], dir = r() < 0.6 ? 1 : -1, leapt = 0;
    notes[0].deg = d;
    for (let i = 1; i < notes.length; i++) {
      let step;
      if (leapt) { step = -Math.sign(leapt); leapt = 0; }
      else { if (r() > 0.65) dir = -dir; const u = r(), size = u < 0.7 ? 1 : u < 0.9 ? 2 : r() < 0.6 ? 3 : 4; step = dir * size; if (size > 2) leapt = step; }
      d += step; notes[i].deg = d;
    }
    const degs = notes.map((n) => n.deg), hi = Math.max(...degs), lo = Math.min(...degs), n = degs.length;
    let s = 0;
    s -= 5 * Math.max(0, hi - lo - 8);                                             // range within a ninth
    s += degs.filter((x) => x === hi).length === 1 ? 3 : -2;                       // one highest note, sounded once
    s += hi - lo >= 3 ? 1 : -3;
    notes.forEach((x) => { if (x.e % 4 === 0) s += isChordTone(x.deg, 0) ? 1.5 : -1.5; });   // tonic chord tones on the strong beats
    const end = mod(degs[n - 1], 7); s += end === 4 ? 4 : end === 1 ? 3 : -4;      // ends on degree 5 or 2: open, so the answer has somewhere to go
    s += Math.abs(degs[n - 1] - degs[n - 2]) === 1 ? 1.5 : 0;
    if (leapt) s -= 3;                                                             // a leap with no note left to recover it
    const peak = degs.indexOf(hi) / (n - 1); s += peak > 0.25 && peak < 0.8 ? 1.5 : 0;
    s -= Math.max(0, hi - 7) + Math.max(0, -4 - lo);
    s += new Set(degs).size >= 4 ? 1 : -2;
    s += n >= 6 && n <= 8 ? 1 : 0;
    let stepwise = 0, leaps = 0; for (let i = 1; i < n; i++) { const dd = Math.abs(degs[i] - degs[i - 1]); if (dd === 1) stepwise++; else if (dd > 2) leaps++; }
    s += 7 * stepwise / (n - 1) - 2.5 * Math.max(0, leaps - 1);                    // mostly by step, one leap at most
    if (!best || s > best.score) best = { notes, score: s, candidate: c };
  }
  return best;
}

// ---------- the piece: everything derived once from the sector ----------
export function piece(seed, cls, depth = 0) {
  seed = String(seed).trim().toUpperCase() || "LIBRA"; cls = MODE_OF[cls] ? cls : "G"; depth = Math.max(0, Math.round(+depth) || 0);
  const r = mulberry(hash32(seed + "|" + cls)), modeName = MODE_OF[cls], mode = MODES[modeName];
  const root = mod(HOME_ROOT + 7 * depth, 12), tempo = 44 + Math.floor(r() * 15), eighth = 30 / tempo;
  const P = { key: `${seed}|${cls}|${depth}`, seed, cls, depth, modeName, mode, root, tempo, eighth, bar: 8 * eighth, tonic: root >= 6 ? 48 + root : 60 + root };
  P.voices = r() < 0.5 ? { line: "horn", answer: "reed" } : { line: "reed", answer: "horn" };
  P.ostinato = r() < 0.5 ? "kalimba" : "marimba";
  P.kick = r() < 0.5 ? 3 : 5;
  // The home voicing: the tonic triad in close position from the first chord tone at or above E3, in an inversion the seed picks.
  const inv = Math.floor(r() * 3), pcs = [0, 2, 4].map((d) => pcOf(P, d)); let m = 52; P.home = [];
  for (let i = 0; i < 3; i++) { const pc = pcs[(i + inv) % 3]; while (mod(m, 12) !== pc) m++; P.home.push(m); m++; }
  P.sus = lead(P, P.home, 0, null, true);
  const th = makeTheme(seed, cls); P.theme = th.notes; P.themeScore = th.score; P.themeCandidate = th.candidate;
  P.memo = { plan: new Map(), phrase: new Map(), voicing: new Map() };
  return P;
}

// The plan for one period: four chords of four bars and what the line does. A function of the sector and the period index only.
export const OPS = ["shift", "invert", "half", "augment", "passing", "displace"], VARIANT = ["A", "A′", "B", "A″"];
export function plan(P, per) {
  let pl = P.memo.plan.get(per); if (pl) return pl;
  const grp = Math.floor(per / 4), pi = per - grp * 4, F = FUNCS[P.modeName], u = (k) => unit(P.seed, "plan" + k, per), pick = (a, x) => a[Math.floor(x * a.length)];
  const c0 = pi === 2 || (pi === 1 && u(0) < 0.35) ? F.T[1] : 0;                    // B starts on the relative; A′ sometimes does
  const c1fn = u(1) < 0.6 ? "D" : "S", c1 = pick(F[c1fn], u(2));                    // the first half ends open
  const c2fn = c1fn === "D" ? "S" : "D"; let c2 = pick(F[c2fn], u(3)); if (c2 === c1 || c2 === c0) c2 = F[c2fn].find((x) => x !== c1 && x !== c0) ?? c2;
  pl = { per, grp, pi, variant: VARIANT[pi], chords: [{ deg: c0, fn: "T" }, { deg: c1, fn: c1fn }, { deg: c2, fn: c2fn }, { deg: 0, fn: "T" }],
    silent: pi === 1 + Math.floor(unit(P.seed, "silent", grp) * 3),                 // one period in a group has no line
    op: OPS[Math.floor(unit(P.seed, "op", grp) * OPS.length)] };
  P.memo.plan.set(per, pl); return pl;
}
// The pads' four voicings for a period. Every period ends on the home voicing, so the leading never needs the past.
export function voicing(P, per) {
  let v = P.memo.voicing.get(per); if (v) return v;
  const c = plan(P, per).chords, v0 = c[0].deg === 0 ? P.home : lead(P, P.home, c[0].deg), v1 = lead(P, v0, c[1].deg), v2 = lead(P, v1, c[2].deg, P.home);
  v = [v0, v1, v2, P.home]; P.memo.voicing.set(per, v); return v;
}
export const chordAt = (P, bar) => plan(P, Math.floor(bar / 16)).chords[Math.floor(mod(bar, 16) / 4)];
export const padTarget = (P, bar, sec) => sec === "alarm" ? P.sus : voicing(P, Math.floor(bar / 16))[Math.floor(mod(bar, 16) / 4)];

// ---------- phrases ----------
// The six operators of plan 66, each on a copy of the theme. `alt` is the A″ form, so A′ and A″ differ.
export function vary(th, op, alt, u) {
  const t = th.map((n) => ({ ...n })), d0 = t[0].deg;
  if (op === "shift") t.forEach((n) => { n.deg += alt ? -2 : 2; });
  else if (op === "invert") t.forEach((n) => { n.deg = 2 * d0 + (alt ? 1 : 0) - n.deg; });
  else if (op === "half") { const a = t.filter((n) => n.e < 8); return a.concat(a.map((n) => ({ ...n, e: n.e + 8, deg: n.deg + (alt ? -1 : 1) }))); }
  else if (op === "augment") t.forEach((n) => { n.e *= 2; n.len *= 2; });
  else if (op === "passing") {
    const out = [];
    t.forEach((n, i) => { const nx = t[i + 1];
      if (nx && Math.abs(nx.deg - n.deg) === 2 && n.len >= 2) out.push({ ...n, len: n.len - 1 }, { e: n.e + n.len - 1, len: 1, deg: (n.deg + nx.deg) / 2 });
      else if (alt && nx && n.len >= 4 && nx.deg !== n.deg) out.push({ ...n, len: n.len - 1 }, { e: n.e + n.len - 1, len: 1, deg: n.deg + (nx.deg > n.deg ? -1 : 1) });
      else out.push(n); });
    return out;
  } else if (op === "displace") { const c = t.map((_, i) => i).filter((i) => i > 0 && t[i].len >= 2 && t[i].e % 8 !== 0); if (c.length) { const i = c[Math.floor(u * c.length)]; t[i].e += 1; t[i].len -= 1; t[i - 1].len += 1; } }
  return t;
}
// The answer: the theme's first bar a step or two away, then a stepwise close on a chosen degree. `vi` walks 30 forms
// (five transpositions, approach from above or below, three closing rhythms) so that consecutive periods never share one.
export function answer(P, th, c, k, vi) {
  const s = [1, -1, 2, 0, -2][vi % 5], above = Math.floor(vi / 5) % 2 === 0;
  const first = th.filter((n) => n.e < 8), last = th[th.length - 1], out = first.map((n) => ({ e: n.e + 16, len: n.len, deg: n.deg + s, role: "answer" }));
  const jump = out[0].deg - last.deg; if (jump > 3) out.forEach((n) => { n.deg -= 7; }); else if (jump < -4) out.forEach((n) => { n.deg += 7; });
  const own = th.filter((n) => n.e >= 8 && n.e < 16).map((n) => n.len), cells = [], seen = new Set();
  for (const cell of [own, [2, 2, 4], [4, 4], [1, 1, 2, 4], [3, 1, 4]]) { const key = cell.join(); if (cell.reduce((a, b) => a + b, 0) === 8 && cell[cell.length - 1] >= 4 && !seen.has(key)) { seen.add(key); cells.push(cell); } }
  const cell = cells[Math.floor(vi / 10) % 3];
  // Where it ends: the last phrase of a period closes on the tonic's root (one time in three its third); the others end open, on
  // degree 2 or 5 where the chord has it, otherwise on the chord's third or fifth.
  let g;
  if (k === 3) g = vi % 3 === 0 ? 2 : 0;
  else { const open = k === 0 ? [] : [1, 4].filter((d) => isChordTone(d, c)); g = open.length ? open[vi % open.length] : mod(c + (vi % 2 ? 2 : 4), 7); }
  let x = out[out.length - 1].deg, o = mod(g - x, 7); if (o > 3) o -= 7; const T = x + o;
  let e = 24;
  cell.forEach((len, i) => {
    const rem = cell.length - 1 - i, ok = (y) => y !== x && Math.abs(T - y) <= rem && (rem - Math.abs(T - y)) % 2 === 0;
    const dir = T > x ? 1 : T < x ? -1 : above ? 1 : -1;
    const steps = [x + 1, x - 1].filter(ok), wide = [x + 2 * dir, x - 2 * dir, x + 3 * dir].filter(ok);
    x = steps.length === 2 ? (above ? x + 1 : x - 1) : steps.length ? steps[0] : wide.length ? wide[0] : rem === 0 ? T : x + dir;
    out.push({ e, len, deg: x, role: "answer" }); e += len;
  });
  return out;
}
// Notes that start on beats 1 and 3 move to the nearest tone of the bar's chord, by a step, in whichever direction leaves the
// smaller leaps. The downbeat, a long note and the phrase's last note must move; a short note on beat 3 may stay as a passing
// tone when moving it would repeat a neighbour or open a leap.
export function fit(notes, c, skip) {
  const f = (d) => (d === 0 ? 2.5 : d === 1 ? 0 : d === 2 ? 1 : 3);
  notes.forEach((n, i) => {
    if (skip(n) || n.e % 4 !== 0 || isChordTone(n.deg, c)) return;
    const pv = notes[i - 1], nx = notes[i + 1], must = n.e % 8 === 0 || n.len >= 4 || !nx; let best = n.deg, bc = must ? Infinity : 1.2;
    for (const x of [n.deg - 1, n.deg + 1]) { if (!isChordTone(x, c)) continue; const cost = (pv ? f(Math.abs(x - pv.deg)) : 0) + (nx ? f(Math.abs(nx.deg - x)) : 0); if (cost < bc) { bc = cost; best = x; } }
    n.deg = best;
  });
}
// Phrase q (four bars, counted from the epoch): the theme in the form the plan gives it, then the answer. Pure.
export function phrase(P, q) {
  let ph = P.memo.phrase.get(q); if (ph) return ph;
  const per = Math.floor(q / 4), k = q - per * 4, pl = plan(P, per), c = pl.chords[k].deg;
  let op = "plain", th = P.theme.map((n) => ({ ...n }));
  if (k > 0 && pl.pi === 2) { op = "relative"; const rel = pl.chords[0].deg > 3 ? pl.chords[0].deg - 7 : pl.chords[0].deg; th.forEach((n) => { n.deg += rel; }); }
  else if (k > 0 && pl.pi % 2 === 1) { op = pl.op; th = vary(th, op, pl.pi === 3, unit(P.seed, "disp", pl.grp * 2 + (pl.pi === 3 ? 1 : 0))); }
  th.forEach((n) => { n.role = "theme"; });
  const literal = k === 0 && c === 0;                       // the first phrase of a period over the tonic is the theme as written
  let notes = op === "augment" ? th : th.concat(answer(P, th, c, k, mod(per * 7 + k * 11, 30)));
  fit(notes, c, (n) => literal && n.role === "theme");
  const degs = notes.map((n) => n.deg), hi = Math.max(...degs), lo = Math.min(...degs), sh = hi > 10 ? -7 : lo < -6 ? 7 : 0;
  if (sh) notes.forEach((n) => { n.deg += sh; });
  ph = { q, per, k, chord: c, op, stated: k === 0, notes, hi: hi + sh, lo: lo + sh };
  P.memo.phrase.set(q, ph); return ph;
}
// How many phrases the line takes, by section. The first phrase of a period has a low threshold, so it is the one that
// sounds when little does; the share of the others rises with the rate. One period in a group is silent, arrival excepted.
export const lineRate = (sec, act) => sec === "work" ? 0.5 + 0.12 * act : ({ still: 0.1, drift: 0.37, arrival: 1 })[sec] ?? 0;
export function lineOn(P, q, rate) {
  if (rate >= 1) return true; if (rate <= 0) return false;
  const per = Math.floor(q / 4), k = q - per * 4; if (plan(P, per).silent) return false;
  return rate > (k === 0 ? 0.25 * unit(P.seed, "say", per) : 0.25 + 0.75 * unit(P.seed, "sayq", q));
}

// ---------- score measures (no audio): the proxies of plan 66 that the note list answers ----------
export function scoreStats(P, { section = "work", activity = 1, bar0 = 0, seconds = 3600 } = {}) {
  const q0 = Math.floor(bar0 / 4), nq = Math.ceil(seconds / P.bar / 4), rate = lineRate(section, activity);
  const notes = [], stated = [], byBar = new Map(), barsOn = new Set(); let ends = 0, endsOk = 0;
  for (let q = q0; q < q0 + nq; q++) {
    if (!lineOn(P, q, rate)) continue;
    const ph = phrase(P, q);
    for (const n of ph.notes) { const e = q * 32 + n.e, m = degMidi(P, n.deg), b = Math.floor(e / 8); notes.push({ e, m }); byBar.set(b, (byBar.get(b) ?? "") + `${e - b * 8}:${n.len}:${m} `); for (let x = b; x <= Math.floor((e + n.len - 1) / 8); x++) barsOn.add(x); }
    const last = ph.notes[ph.notes.length - 1]; ends++; if (last.e % 4 === 0 && isChordTone(last.deg, ph.chord)) endsOk++;
    if (ph.stated) stated.push(q * 4);
  }
  const hist = { unison: 0, step: 0, third: 0, fourthFifth: 0, wider: 0 }, runs = []; let run = 1;
  for (let i = 1; i < notes.length; i++) {
    const d = Math.abs(notes[i].m - notes[i - 1].m); hist[d === 0 ? "unison" : d <= 2 ? "step" : d <= 4 ? "third" : d <= 7 ? "fourthFifth" : "wider"]++;
    if (notes[i].e - notes[i - 1].e < 8) run++; else { runs.push(run); run = 1; }
  }
  if (notes.length) runs.push(run); runs.sort((a, b) => a - b);
  const n = Math.max(1, notes.length - 1), bars = nq * 4, minutes = (b) => b * P.bar / 60;
  // The nearest pair of identical 8-bar windows of the line. A window counts when the line sounds in four or more of its bars
  // (a whole phrase); a window that holds only the two bars of the theme is the same every time by design.
  const seen = new Map(); let repeat = Infinity, windows = 0;
  for (let b = q0 * 4; b + 8 <= q0 * 4 + bars; b++) { let key = "", cnt = 0; for (let x = b; x < b + 8; x++) { key += (byBar.get(x) ?? "") + "|"; if (barsOn.has(x)) cnt++; } if (cnt < 4) continue; windows++; const was = seen.get(key); if (was != null) repeat = Math.min(repeat, b - was); seen.set(key, b); }
  let gap = 0; for (let i = 1; i < stated.length; i++) gap = Math.max(gap, stated[i] - stated[i - 1]);
  let padSt = 0, padSteps = 0, tableOk = true, closeOk = true; const F = FUNCS[P.modeName], all = new Set([...F.T, ...F.S, ...F.D]);
  for (let per = Math.floor(q0 / 4); per < Math.floor(q0 / 4) + Math.ceil(nq / 4); per++) {
    const v = voicing(P, per), c = plan(P, per).chords; if (c.some((x) => !all.has(x.deg))) tableOk = false; if (c[3].deg !== 0) closeOk = false;
    for (let i = 0; i < 4; i++) { const a = i === 0 ? P.home : v[i - 1]; for (let j = 0; j < 3; j++) { padSt = Math.max(padSt, Math.abs(v[i][j] - a[j])); padSteps = Math.max(padSteps, Math.abs(scaleIndex(P, v[i][j]) - scaleIndex(P, a[j]))); } }
  }
  return { section, activity, minutes: +(minutes(bars)).toFixed(1), notes: notes.length, hist, steps: hist.step / n, leaps: (hist.third + hist.fourthFifth + hist.wider) / n, wide: hist.wider / n, unison: hist.unison / n,
    medianRun: runs.length ? runs[Math.floor(runs.length / 2)] : 0, phraseEnds: ends ? endsOk / ends : 1, phrases: ends, barsWithLine: barsOn.size / bars,
    repeatMin: repeat === Infinity ? null : +minutes(repeat).toFixed(1), windows, themeGapMin: stated.length > 1 ? +minutes(gap).toFixed(1) : null, statements: stated.length,
    padMoveSemitones: padSt, padMoveSteps: padSteps, chordsInTable: tableOk, periodsCloseOnTonic: closeOk, pulseRunBars: 7 };
}

// ---------- arrivals: each place has a bell signature (kept from plan 25) ----------
export function signature(P, kind, place) {
  const u = (i) => unit(place, "sig" + kind, i), e = P.eighth, triad = [0, 2, 4];
  if (kind === "system") { const n = 3 + (u(0) < 0.5 ? 1 : 0), seq = Array.from({ length: n - 1 }, (_, i) => triad[Math.floor(u(i + 1) * 3)]); seq.push(0); return { inst: "bells", gain: 0.5, notes: seq.map((d, i) => ({ t: i * e * 2, midi: sm(P, d, i === n - 1 ? 3 : 3 + (u(i + 9) < 0.5 ? 1 : 0)), dur: 6 })) }; }
  if (kind === "planet") { let d = Math.floor(u(0) * 7); return { inst: "glock", gain: 0.45, notes: [0, 1, 2, 3].map((i) => { if (i) d = Math.max(0, Math.min(9, d + (u(i) < 0.5 ? -1 : 1) * (u(i + 4) < 0.7 ? 1 : 2))); return { t: i * e, midi: sm(P, d, 5), dur: 3 }; }) }; }
  const d = Math.floor(u(0) * 7), two = u(1) < 0.2, d2 = d + (u(2) < 0.5 ? 1 : -1) * (u(3) < 0.6 ? 1 : 2), d3 = u(4) < 0.4 ? d : d + (u(5) < 0.5 ? 4 : 3);
  return { inst: "chimes", gain: 0.5, notes: (two ? [d, d3] : [d, d2, d3]).map((x, i) => ({ t: i * e * 2, midi: sm(P, x, 4), dur: 5 })) };
}

// ---------- the song: one piece on the shared clock, scheduled eighth by eighth ----------
// Song time is Unix seconds. Everything structural is on the eighth grid, counted from the epoch: e = song time / eighth,
// a bar is 8 eighths, a phrase 32, a period 128, a group 512.
export const LAYERS = ["bed", "harmony", "figure", "line", "counter", "pulse", "events"];
export const SECTIONS = ["still", "drift", "work", "travel", "arrival", "alarm"], TIERS = ["GALAXY", "SYSTEM", "PLANET", "BASE"];
export const MIX = {
  still:   { bed: 1.0, harmony: 0.5, figure: 0.6, line: 0.85, counter: 0.85, pulse: 0 },
  drift:   { bed: 1.0, harmony: 1.0, figure: 0.7, line: 1.0, counter: 1.0, pulse: 0 },
  work:    { bed: 1.0, harmony: 1.0, figure: 1.0, line: 1.0, counter: 1.0, pulse: 1.0 },
  travel:  { bed: 1.1, harmony: 0.8, figure: 1.0, line: 1.0, counter: 1.0, pulse: 0.8 },
  arrival: { bed: 1.0, harmony: 1.0, figure: 0.9, line: 0.85, counter: 0.8, pulse: 1.0 },
  alarm:   { bed: 0.9, harmony: 0.7, figure: 0, line: 0, counter: 0, pulse: 0.9 },
};
// The zoom is a ceiling: galaxy hears the bed, system adds harmony, planet the figure and the line, base the pulse.
export const ceiling = (name, sec) => name === "bed" ? 0 : name === "harmony" ? 1 : name === "pulse" ? (sec === "travel" || sec === "alarm" ? 2 : 3) : 2;
export const layerLevel = (name, sec, tier) => tier >= ceiling(name, sec) ? MIX[sec][name] : 0;
export const FIG = [[0, -1, 2, 3, -1, 2, 1, -1], [0, 2, -1, 3, 2, -1, 1, 2], [0, -1, 1, 2, 3, -1, 2, -1], [0, 1, 2, -1, 3, 2, -1, 1], [0, -1, 2, 3, -1, 4, 3, 2], [0, -1, -1, 2, 3, -1, 2, -1]];
export const OST = [0, 2, 1, 2, 3, 2, 1, 2], PANS = [0, -0.3, 0.1, 0.35, 0.2], TEX_PERIODS = [23.5, 25.875, 29.9375];

export function newSong(P, base, joinE, sec, inputs) {
  return { P, base, joinE, stopE: null, bedFrom: -Infinity, timeline: [{ e: -Infinity, sec }], next: null, revert: null,
    st: { nextE: null, sec: null, padV: null, lq: null, lon: false, lsec: sec, droneUntil: 0, tex: [0, 0, 0], inp: { ...inputs }, changes: 0 } };
}
export const sectionAt = (S, e) => { let s = S.timeline[0]; for (const x of S.timeline) if (x.e <= e) s = x; return s; };
// Where the song joins: the next phrase line when it is under two bars away, otherwise the next bar line, never under two eighths away.
export function joinLine(P, s) { const e = s / P.eighth + 2, ph = Math.ceil(e / 32) * 32, br = Math.ceil(e / 8) * 8; return ph - e < 16 ? ph : br; }

// ---------- owner tunes and products (kept from plan 25) ----------
// A material tone: an item mined or made. Each item has a tone, usually a pair. The first note is the item's own scale
// degree (its name hashed), the second follows at the next eighth: a third up for raw, a fifth for a material, an octave
// for a composite, and one item in four is a single note. Struck, in voices the song's line never uses, so it is heard as
// an event and not as two more notes of the melody: marimba for what is mined, vibes for what is made, the first note between
// C4 and C5 (the vibes are sampled to E5). Plan 25 had it in the line's own horn and reed in octave 3, where it sat inside the music.
export function productTune(P, item, stage = "material", t = 0) {
  const u = (k) => unit("item", item, k), deg = Math.floor(u(1) * 7);
  const up = stage === "raw" ? 2 : stage === "composite" ? 7 : 4, single = u(2) < 1 / 4;
  const inst = stage === "raw" ? "marimba" : "vibes";
  const low = sm(P, deg, 4) > 72 ? 3 : 4;                 // the first note from C4 to C5 in any key, the second no higher than C6
  const notes = [{ t, midi: sm(P, deg, low), dur: P.eighth * 3 }];
  if (!single) notes.push({ t: t + P.eighth, midi: sm(P, deg + up, low), dur: P.eighth * 3 });
  return { inst, gain: inst === "vibes" ? 0.42 : 0.8, notes };     // the vibes ring longer and louder than the marimba: evened by rendering each alone
}

// A base's arrival tune in ABC, written by its owner: it replaces the seeded signature when the base is reached.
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
    return 12 * (oct + 1) + ABC_PC[r[2].toUpperCase()] + acc + P.root;        // written in C, sounded at the sector's root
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

// ---------- the game's inputs ----------
// The tempo alone, for the block pulses (plan 62), which share the music's grid with sound off.
export const tempoOf = (seed, cls) => 44 + Math.floor(mulberry(hash32((String(seed).trim().toUpperCase() || "LIBRA") + "|" + (MODE_OF[cls] ? cls : "G")))() * 15);

// Lanes from the home sector to sector `index` (plan 41's lane graph), the piece's depth: the root moves a fifth a lane.
const depths = new WeakMap();
export function depthOf(galaxy, index) {
  if (!galaxy?.lanes || index == null) return 0;
  let d = depths.get(galaxy);
  if (!d) {
    d = new Map([[galaxy.home, 0]]); const queue = [galaxy.home];
    while (queue.length) { const i = queue.shift(); for (const l of galaxy.lanes) { const j = l[0] === i ? l[1] : l[1] === i ? l[0] : null; if (j != null && !d.has(j)) { d.set(j, d.get(i) + 1); queue.push(j); } } }
    depths.set(galaxy, d);
  }
  return d.get(index) ?? 0;
}

// The section the game's state asks for. Arrival is not here: it is an event (arrive, dock, land, warp in) that holds
// for one period and then gives way to what this returns.
//
// | Section | Game state                                                                                              |
// |---------|---------------------------------------------------------------------------------------------------------|
// | alarm   | danger over 0.5: the ship on a hazardous surface with a piece exposed (0.6 and up with the damage)       |
// | still   | the galaxy view, no ship yet (the gate), in warp, or no input for 10 minutes                             |
// | travel  | in open space and moving (an order under way, or thrust held) for 8 s or more                            |
// | work    | on a surface, on a pad or beside a base, with activity over 0.5 (build mode, the figure out, a mining    |
// |         | or driving order, input in the last 20 s) or a machine running there                                     |
// | drift   | everything else: holding over a planet, parked, coasting                                                 |
// | arrival | (event) one period after the arrive cue, a dock, a landing or a warp in, then back to the row above      |
export function sectionOf({ tier = 1, place = "none", travelFor = 0, activity = 0, machines = 0, atBase = false, danger = 0, idle = 0 } = {}) {
  if (danger > 0.5) return "alarm";
  if (tier <= 0 || place === "none" || place === "warp" || idle >= 600) return "still";
  if (place === "space" && travelFor >= 8) return "travel";
  if ((place === "surface" || place === "pad" || atBase) && (activity > 0.5 || machines > 0)) return "work";
  return "drift";
}

// The night mix on the device's clock: 0 by day, 1 from 23:00 to 05:00, rising through the hour from 22:00 and falling
// through the hour to 06:00. It moves the mix only, never the notes.
export function nightAmount(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  return h >= 23 || h < 5 ? 1 : h >= 22 ? h - 22 : h < 6 ? 6 - h : 0;
}

// The settings as gains and filter settings. Sound and Music run 0 to 100 with 50 as the demo's level (the master then
// halves everything). Night: the tone filter falls from 3.2 kHz to 2.2 kHz and the music 3 dB. Distance (0 to 100): the
// music as if from another room; at the far end 12 dB lower, the tone filter closed to 300 Hz, the reverb return up from
// 0.35 to 0.9. The cues are untouched by both: they are in this room.
export function mixOf({ music = 50, sound = 50, ambience = 50, distance = 0, night = 0 } = {}) {
  const lvl = (v) => (v > 0 ? (Math.min(100, v) / 50) ** 2 : 0), d = Math.max(0, Math.min(1, distance / 100)), n = Math.max(0, Math.min(1, night));
  return { music: lvl(music) * 10 ** (-3 * n / 20) * 10 ** (-12 * d / 20), cues: lvl(sound), ambience: ambience > 0 ? (Math.min(100, ambience) / 50) ** 1.5 : 0,
    tone: 3200 * (2200 / 3200) ** n * (300 / 3200) ** d, reverb: 0.35 + 0.55 * d };
}
