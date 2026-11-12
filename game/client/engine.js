// The Music v2 engine (plan 66): one audio graph for a context, live or offline, its voices, and the scheduler that
// plays a song (music.js) eighth by eighth. Ported from demos/music-v2.html. Nothing here reads the DOM or the game;
// sound.js owns the context, the settings and the song's life.
import { mulberry, unit, mod, mtof, pcOf, degMidi, sm, isChordTone, chordAt, padTarget, phrase, lineOn, lineRate, LAYERS, layerLevel, ceiling, sectionAt, FIG, OST, PANS, TEX_PERIODS } from "./music.js";

// ---------- samples ----------
// Loaded after the context starts, an instrument at a time, never in the way of the first sound: until an instrument's
// files are all in (or with no files at all) its voice is the synthesized stand-in below.
const SAMPLES = {};
export const sampleInfo = { state: "not loaded", codec: null, notes: 0, bytes: 0 };
const LOAD_ORDER = ["perc", "kalimba", "harp", "marimba", "viola", "glass", "chimes", "bells", "glock", "vibes"];
let samplesReady = null;
export function loadSamples(decoder, base = "/sound/samples/") {
  return samplesReady ??= (async () => {
    const a = document.createElement("audio"), codec = a.canPlayType('audio/webm; codecs="opus"') ? "webm" : a.canPlayType("audio/mp4") ? "m4a" : null;
    sampleInfo.codec = codec; if (!codec) { sampleInfo.state = "no codec"; return; }
    let manifest; try { const r = await fetch(base + "manifest.json"); if (!r.ok) throw new Error(r.status); manifest = await r.json(); } catch { sampleInfo.state = "none found"; return; }
    sampleInfo.state = "loading";
    const names = Object.keys(manifest).sort((x, y) => (LOAD_ORDER.indexOf(x) + 99) % 99 - (LOAD_ORDER.indexOf(y) + 99) % 99);
    for (const inst of names) {
      const spec = manifest[inst], notes = [];
      await Promise.all(Object.entries(spec.notes).map(async ([name, midi]) => {
        try { const r = await fetch(`${base}${inst}/${encodeURIComponent(name)}.${codec}`); if (!r.ok) throw new Error(r.status); const ab = await r.arrayBuffer(); sampleInfo.bytes += ab.byteLength; notes.push({ midi, buf: await decoder.decodeAudioData(ab) }); sampleInfo.notes++; } catch (e) { console.warn("sample", inst, name, String(e)); }
      }));
      notes.sort((x, y) => x.midi - y.midi);
      if (notes.length === Object.keys(spec.notes).length) SAMPLES[inst] = { loop: spec.loop, loopStart: spec.loopStart, loopEnd: spec.loopEnd, notes };
    }
    sampleInfo.state = "loaded";
  })();
}
export const sampled = () => Object.keys(SAMPLES);

// ---------- the engine: one graph for a context, live or offline ----------
// The master: everything leaves at half level (-6 dB), as in version 1, so the sliders' middle is half of the demo's level.
export const MASTER = 0.5, PAD_LEVEL = 0.05, PRODUCT_LEVEL = 0.3;
// Each layer's trim, set by rendering the layers one at a time (exoMusic.layerLoudness) so that the whole sits near -26 LUFS
// with the line a little over the harmony and the bed and pulse under both.
export const LAYER_TRIM = { bed: 0.6, harmony: 0.2, figure: 0.42, line: 0.16, counter: 0.14, pulse: 0.8, events: 0.3 };
export const TRIM = { harp: 1.0, kalimba: 1.0, marimba: 1.0, viola: 1.0, perc: 1.0, glass: 1.0, bells: 1.0, chimes: 1.0, glock: 1.0 };
export function makeEngine(ctx, live) {
  const E = { ctx, live, nodes: 0, voices: 0, L: {}, drones: [] };
  const N = (n) => { E.nodes++; return n; }, G = (v = 1) => { const g = N(ctx.createGain()); g.gain.value = v; return g; };
  const LP = (f, q = 0.5) => { const b = N(ctx.createBiquadFilter()); b.type = "lowpass"; b.frequency.value = f; b.Q.value = q; return b; };
  const comp = N(ctx.createDynamicsCompressor()); comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 2.5; comp.attack.value = 0.02; comp.release.value = 0.4;
  E.master = G(MASTER); E.music = G(1); E.cueDuck = G(1);
  // `away` closes the music in the lead-out; `rootBus` carries the lead-out's one soft note past it, at the music's own level.
  E.away = G(1); E.rootBus = G(1); E.music.connect(E.away).connect(E.cueDuck).connect(comp).connect(E.master).connect(ctx.destination); E.rootBus.connect(E.cueDuck);
  // Event sounds (plan 67): a UI bus, dry, and a world bus that also feeds the music's reverb; both under one level, beside the music.
  E.cues = G(1); E.ui = G(1); E.world = G(1); E.ui.connect(E.cues); E.world.connect(E.cues); E.cues.connect(comp);
  // Everything but the bells passes one gentle low-pass, the tone, and a gain the bells dip while they ring.
  E.tone = LP(3200, 0.4); E.duck = G(1); E.tone.connect(E.duck).connect(E.music);
  E.revIn = G(1); E.reverb = N(ctx.createConvolver()); E.reverb.buffer = syntheticIR(ctx, 3); E.rg = G(0.35); E.duck.connect(E.revIn); E.revIn.connect(E.reverb); E.reverb.connect(E.rg).connect(E.music); E.world.connect(G(0.3)).connect(E.revIn);
  E.bells = G(1); E.bells.connect(E.music); E.bells.connect(E.revIn);
  // Two gates: the song (every layer that follows the score) and the bed. The lead-in opens the bed first; the lead-out closes the song on a cadence.
  E.songGate = G(live ? 0 : 1); E.songGate.connect(E.tone);
  E.bedLp = LP(3200, 0.5); E.bedGate = G(live ? 0 : 1); E.bedLp.connect(E.bedGate).connect(E.tone);
  for (const name of LAYERS) {
    const L = E.L[name] = { in: G(LAYER_TRIM[name]), mute: G(1), level: G(name === "events" || name === "bed" ? 1 : 0) };
    L.mute.connect(L.level).connect(name === "bed" ? E.bedLp : name === "events" ? E.bells : E.songGate);
    if (name === "figure") {            // a feedback delay of three eighths on the figure; the time is set by the piece
      E.delay = N(ctx.createDelay(3)); const fb = G(0.32), wet = G(0.3), dl = LP(1800); L.in.connect(L.mute); L.in.connect(E.delay); E.delay.connect(dl).connect(fb).connect(E.delay); dl.connect(wet).connect(L.mute);
    } else if (name === "pulse") L.in.connect(LP(5000, 0.6)).connect(L.mute);
    else L.in.connect(L.mute);
  }
  // Notes enter a layer through its `v`. The return from a lead-out replaces every `v`, so a note that was still
  // sounding when the context was suspended is not heard when it resumes. The bed's own sources are permanent.
  E.freshVoices = () => {
    if (E.tex) { try { E.tex.disconnect(); } catch {} E.tex = ctx.createGain(); E.tex.connect(E.L.bed.in); }
    // The reverb too: a new convolver has no tail of what was sounding before.
    try { E.reverb.disconnect(); E.revIn.disconnect(); } catch {} const buf = E.reverb.buffer; E.reverb = ctx.createConvolver(); E.reverb.buffer = buf; E.revIn.connect(E.reverb); E.reverb.connect(E.rg);
    for (const name of LAYERS) if (name !== "bed") { const L = E.L[name]; if (L.v) { try { L.v.disconnect(); } catch {} E.nodes--; } L.v = G(1); L.v.connect(L.in); }
  };
  E.freshVoices(); E.L.bed.v = E.L.bed.in;
  // Material tones (plan 25's products): struck voices under their own low-pass, on the cues' level (the Sound
  // slider) with the world bus's send to the reverb, outside the song's gate. PRODUCT_LEVEL is set by rendering a tone alone.
  E.products = G(PRODUCT_LEVEL); E.products.connect(LP(3200, 0.4)).connect(E.cues); E.products.connect(G(0.3)).connect(E.revIn);
  // Waves: the horn's harmonics fall as 1/k^2.2; the reed has odd harmonics only, falling as 1/k^2.4; the pad is a soft hollow wave.
  const wave = (f, n = 16) => { const re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = f(k); return ctx.createPeriodicWave(re, im); };
  E.waves = { horn: wave((k) => 1 / k ** 2.2, 12), reed: wave((k) => (k % 2 ? 1 / k ** 2.4 : 0), 12), pad: wave((k) => (1 / k) * (k % 2 ? 1 : 0.35) * Math.exp(-k / 2.5)) };
  // The drone's own path: a low-pass that opens with progress in travel.
  E.droneLp = LP(300, 0.7); E.droneLp.connect(E.L.bed.in);
  // Air: looped noise through a band-pass and a low-pass, each moved by a slow oscillator of a different period.
  { const len = 4 * ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), r = mulberry(11); let b = 0; for (let i = 0; i < len; i++) { b += 0.05 * ((r() * 2 - 1) - b); d[i] = b * 4; }
    for (let i = 0; i < 2400; i++) { const w = i / 2400; d[i] = d[i] * w + d[len - 2400 + i] * (1 - w); }
    const src = N(ctx.createBufferSource()); src.buffer = buf; src.loop = true; src.loopEnd = (len - 2400) / ctx.sampleRate;
    const bp = N(ctx.createBiquadFilter()); bp.type = "bandpass"; bp.frequency.value = 480; bp.Q.value = 0.5; const lp = LP(1600); E.air = G(0.05);
    const lfo = (hz, depth, param) => { const o = N(ctx.createOscillator()), g = G(depth); o.frequency.value = hz; o.connect(g).connect(param); o.start(); };
    lfo(1 / 41, 190, bp.frequency); lfo(1 / 29, 0.02, E.air.gain); lfo(1 / 53, 500, lp.frequency);
    src.connect(bp).connect(lp).connect(E.air).connect(E.L.bed.in); src.start(); }
  E.tex = G(1); E.tex.connect(E.L.bed.in);
  // The pads: three voices built once. Each is three detuned oscillators through a low-pass that follows the pitch.
  E.pads = [-0.4, 0.05, 0.4].map((pan, i) => {
    const filt = LP(400, 0.7), g = G(0), p = N(ctx.createStereoPanner()); p.pan.value = pan;
    const lfo = N(ctx.createOscillator()), lfoG = G(0); lfo.frequency.value = 1 / (23 + 9 * i); lfo.connect(lfoG).connect(filt.frequency); lfo.start();
    const oscs = [-7, 0, 6].map((c) => { const o = N(ctx.createOscillator()); o.setPeriodicWave(E.waves.pad); o.detune.value = c; o.frequency.value = 220; o.connect(filt); o.start(); return o; });
    filt.connect(g).connect(p).connect(E.L.harmony.in);
    return { oscs, filt, g, lfoG };
  });
  // mode: "first" jumps to the pitch and swells from nothing; "move" dips, glides and swells; "swell" re-swells a held note.
  E.setPad = (i, midi, at, mode) => {
    const p = E.pads[i], f = mtof(midi); at = Math.max(at, 0);
    if (mode === "first") { p.oscs.forEach((o) => o.frequency.setValueAtTime(f, at)); p.filt.frequency.setValueAtTime(f * 1.7, at); p.lfoG.gain.setValueAtTime(f * 0.5, at); p.g.gain.setTargetAtTime(PAD_LEVEL, at, 1.0); return; }
    p.g.gain.setTargetAtTime(PAD_LEVEL * (mode === "move" ? 0.45 : 0.72), Math.max(0, at - 0.3), 0.12);
    if (mode === "move") { p.oscs.forEach((o) => o.frequency.setTargetAtTime(f, at, 0.03)); p.filt.frequency.setTargetAtTime(f * 1.7, at, 0.2); p.lfoG.gain.setTargetAtTime(f * 0.5, at, 0.2); }
    p.g.gain.setTargetAtTime(PAD_LEVEL, at + 0.03, 0.9);
  };
  return E;
}
// An exponentially decaying noise burst, high-passed, with a shorter early tail: no file, nothing to credit.
export function syntheticIR(ctx, seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds), buf = ctx.createBuffer(2, n, sr), r = mulberry(7);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const x = r() * 2 - 1; lp += 0.02 * (x - lp); d[i] = (x - lp) * (Math.exp(-3.2 * i / n) + 0.6 * Math.exp(-40 * i / n)) * 0.5; } }
  return buf;
}
export const ended = (E, src, k, nodes) => { E.voices++; E.nodes += k; src.onended = () => { E.voices--; E.nodes -= k; for (const n of nodes) { try { n.disconnect(); } catch {} } }; };

// Horn and reed, as woodwinds at the back of the hall: the horn's low-pass blooms over a 150 ms attack, the reed has a trace of vibrato.
export function synth(E, inst, midi, at, dur, gain, dest, pan = 0) {
  const ctx = E.ctx, f = mtof(midi), env = ctx.createGain(), panner = ctx.createStereoPanner(); panner.pan.value = pan;
  const horn = inst === "horn", atk = horn ? 0.15 : 0.1, rel = horn ? 0.4 : 0.25, peak = gain * (horn ? 0.8 : 0.7), end = Math.max(at + dur, at + atk);
  env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(peak, at + atk); env.gain.setValueAtTime(peak, end); env.gain.linearRampToValueAtTime(0, end + rel);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = horn ? 0.8 : 0.5;
  if (horn) { lp.frequency.setValueAtTime(f * 1.1, at); lp.frequency.linearRampToValueAtTime(f * 2, at + atk); lp.frequency.exponentialRampToValueAtTime(f * 1.6, at + 0.5); } else lp.frequency.value = f * 2.2;
  const vib = ctx.createOscillator(), vibG = ctx.createGain(); vib.frequency.value = 4.5; vibG.gain.setValueAtTime(0, at); vibG.gain.linearRampToValueAtTime(horn ? 0 : f * 0.003, at + 0.5);
  const oscs = (horn ? [-4, 4] : [0]).map((c) => { const o = ctx.createOscillator(); o.setPeriodicWave(horn ? E.waves.horn : E.waves.reed); o.detune.value = c; o.frequency.value = f; vib.connect(vibG).connect(o.frequency); o.connect(lp); return o; });
  lp.connect(env).connect(panner).connect(dest); vib.start(at); vib.stop(end + rel + 0.05);
  oscs.forEach((o) => { o.start(at); o.stop(end + rel + 0.05); });
  ended(E, oscs[0], 5 + oscs.length, [vib, vibG, env, panner, lp, ...oscs]);
}
// A sustained pad note, slow in and out: the drone, the lead-in and the pivot.
export function padNote(E, midi, at, dur, gain, dest, slow = true) {
  const ctx = E.ctx, f = mtof(midi), env = ctx.createGain(), filt = ctx.createBiquadFilter(); filt.type = "lowpass"; filt.Q.value = 0.7; filt.frequency.value = f * 1.6;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 1 / (20 + 20 * unit("pad", "lfo", midi)); lfoG.gain.value = f * 0.6; lfo.connect(lfoG).connect(filt.frequency);
  const atk = slow ? 3 : 0.6, rel = slow ? 5 : 1.5, end = Math.max(at + dur, at + atk);
  env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(gain, at + atk); env.gain.setValueAtTime(gain, end); env.gain.linearRampToValueAtTime(0, end + rel);
  filt.connect(env).connect(dest);
  const oscs = [-7, 0, 6].map((c) => { const o = ctx.createOscillator(); o.setPeriodicWave(E.waves.pad); o.frequency.value = f; o.detune.value = c; o.connect(filt); o.start(at); o.stop(end + rel + 0.1); return o; });
  lfo.start(at); lfo.stop(end + rel + 0.1);
  ended(E, oscs[0], 7, [env, filt, lfo, lfoG, ...oscs]);
  return { env, end: end + rel, stop: (t) => { for (const o of [...oscs, lfo]) { try { o.stop(t); } catch {} } } };
}
export function sampler(E, inst, midi, at, dur, gain, dest, pan = 0, { atk, rel, rate = 1 } = {}) {
  const ctx = E.ctx, s = SAMPLES[inst];
  if (!s || !s.notes.length) return standIn(E, inst, midi, at, dur, gain, dest, pan);
  let best = s.notes[0]; for (const n of s.notes) if (Math.abs(n.midi - midi) < Math.abs(best.midi - midi)) best = n;
  const src = ctx.createBufferSource(); src.buffer = best.buf; src.playbackRate.value = rate * 2 ** ((midi - best.midi) / 12);
  if (s.loop) { src.loop = true; if (s.loopEnd) { src.loopStart = s.loopStart; src.loopEnd = s.loopEnd; } }
  const a = atk ?? (s.loop ? 1.5 : 0.004), r = rel ?? (s.loop ? 2.5 : 0.3), end = Math.max(at + dur, at + a), g = ctx.createGain();
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.setValueAtTime(gain, end); g.gain.linearRampToValueAtTime(0, end + r);
  const nodes = [src, g]; let out = g;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; nodes.push(p); }
  src.connect(g); out.connect(dest); src.start(at); src.stop(end + r + 0.05);
  ended(E, src, nodes.length, nodes);
}
// With no sample files beside the page: a plucked triangle for the struck voices, a sine thump for the drum, the reed for the bowed ones.
export function standIn(E, inst, midi, at, dur, gain, dest, pan) {
  if (inst === "viola" || inst === "glass") return synth(E, "reed", midi, at, dur, gain * 0.8, dest, pan);
  const ctx = E.ctx, perc = inst === "perc"; if (perc && midi > 2) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), f = perc ? [70, 130, 170][midi] : mtof(midi), len = perc ? 0.18 : Math.min(2.5, Math.max(0.6, dur));
  o.type = perc ? "sine" : "triangle"; o.frequency.setValueAtTime(perc ? f * 1.6 : f, at); if (perc) o.frequency.exponentialRampToValueAtTime(f, at + 0.06);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain * 0.6, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, at + len);
  o.connect(g).connect(dest); o.start(at); o.stop(at + len + 0.05); ended(E, o, 2, [o, g]);
}
export function voice(E, inst, midi, at, dur, gain, dest, pan = 0, o = {}) {
  at = Math.max(at, 0);
  if (inst === "horn" || inst === "reed") return synth(E, inst, midi, at, dur, gain, dest, pan);
  return sampler(E, inst, midi, at, dur, gain * (TRIM[inst] ?? 1), dest, pan, o);
}

export const BELL_GAIN = 1.2;
export function playSignature(E, P, sig, at) {
  const last = sig.notes.reduce((a, n) => Math.max(a, n.t), 0), end = at + last + P.eighth, g = E.duck.gain, t0 = Math.max(0, at - 0.35);
  g.cancelScheduledValues(t0); g.setTargetAtTime(0.4, t0, 0.1); g.setTargetAtTime(1, end, 0.7);
  for (const n of sig.notes) voice(E, sig.inst, n.midi, at + n.t, n.dur, sig.gain * BELL_GAIN, E.L.events.v);
}

export function sched(E, S, from, to, inputs) {
  const P = S.P, st = S.st, s0 = S.base + from, s1 = S.base + to, now = E.ctx.currentTime;
  if (st.nextE == null) st.nextE = Math.ceil(s0 / P.eighth - 1e-6);
  schedBed(E, S, from, to, inputs);
  let e = st.nextE;
  for (; e * P.eighth < s1; e++) {
    if (e < S.joinE || (S.stopE != null && e >= S.stopE)) continue;
    const a = e * P.eighth - S.base, late = a < now - 0.03, bar = Math.floor(e / 8), slot = e - bar * 8, sec = sectionAt(S, e).sec;
    // Latch: a section lands where the timeline put it (a bar, phrase or beat line); the other inputs land on bar lines.
    if (slot === 0 || sec !== st.sec) {
      const first = st.sec == null; if (!first && sec !== st.sec) st.changes++;
      st.sec = sec; if (slot === 0 || first) Object.assign(st.inp, inputs);
      const at = Math.max(a, now);
      for (const name of LAYERS) if (name !== "events") E.L[name].level.gain.setTargetAtTime(layerLevel(name, sec, st.inp.tier), at, first ? 0.02 : sec === "alarm" && (name === "line" || name === "counter") ? 0.07 : P.bar / 4);
      E.bedLp.frequency.setTargetAtTime(sec === "alarm" ? 420 : 3200, at, sec === "alarm" ? 0.3 : 1.3);
      E.delay.delayTime.setValueAtTime(3 * P.eighth, at);
      const v = padTarget(P, bar, sec);
      if (!st.padV || v.some((m, i) => m !== st.padV[i])) {
        const quiet = sec === "still" || sec === "drift";
        v.forEach((m, i) => E.setPad(i, m, at, !st.padV ? "first" : m !== st.padV[i] ? "move" : quiet ? "hold" : "swell"));
        st.padV = v;
        // At the base tier a viola section holds the chord under the pads until the chord changes.
        if (st.inp.tier >= 3 && sec !== "alarm" && sec !== "still" && !late) { let b = bar + 1; while (b < bar + 8 && !padTarget(P, b, sec).some((m, i) => m !== v[i])) b++; v.forEach((m, i) => voice(E, "viola", m, a, (b - bar) * P.bar - 1.2, 0.03, E.L.harmony.v, [-0.3, 0, 0.3][i], { atk: 1.8, rel: 2.6 })); }
      }
    }
    E.droneLp.frequency.setTargetAtTime(sec === "travel" ? 300 + 900 * inputs.progress : 300, Math.max(a, now), 0.8);
    if (late) { const q = Math.floor(bar / 4); if (st.lq !== q) { st.lq = q; st.lon = false; } continue; }
    // The line: a phrase is decided at its first eighth and then sounds whole, alarm excepted.
    const q = Math.floor(bar / 4), pe = e - q * 32;
    if (st.lq !== q) { st.lq = q; st.lsec = sec; st.lon = pe === 0 && st.inp.tier >= 2 && lineOn(P, q, lineRate(sec, st.inp.act)); }
    if (st.lon && sec !== "alarm") { const ph = phrase(P, q); for (const n of ph.notes) if (n.e === pe) lineNote(E, P, st, ph, n, a, q); }
    if (st.inp.tier >= 2) figure(E, P, st, e, bar, slot, a, sec, inputs.progress);
    if (st.inp.tier >= ceiling("pulse", sec)) pulse(E, P, st, bar, slot, a, sec, inputs.progress);
  }
  st.nextE = e;
}
export function lineNote(E, P, st, ph, n, a, q) {
  const arrival = st.lsec === "arrival", crew = st.inp.crew, theme = n.role === "theme";
  const inst = theme ? (arrival ? "viola" : P.voices.line) : crew >= 1 ? P.voices.answer : P.voices.line, layer = theme || crew < 1 ? "line" : "counter";
  const at = Math.max(0, a + 0.012 + (unit(P.seed, "hum", q * 64 + n.e) - 0.5) * 0.016);             // a few milliseconds of give
  const shape = 0.78 + 0.22 * (ph.hi === ph.lo ? 1 : (n.deg - ph.lo) / (ph.hi - ph.lo));               // the higher notes of a phrase a little stronger
  const dur = n.len * P.eighth * 0.95, g = (theme ? 0.4 : 0.34) * shape, bowed = inst === "viola";
  voice(E, inst, degMidi(P, n.deg), at, bowed ? dur - 0.12 : dur, bowed ? g * 0.75 : g, E.L[layer].v, theme ? -0.15 : 0.3, bowed ? { atk: 0.16, rel: 0.45 } : {});
  // With a second crewmate, and in arrival, long notes are doubled a third or a sixth below by the other voice.
  if ((crew >= 2 || arrival) && n.len >= 4) { const c = ph.chord, d = isChordTone(n.deg - 2, c) ? n.deg - 2 : isChordTone(n.deg - 5, c) ? n.deg - 5 : n.deg - 2; voice(E, theme ? P.voices.answer : P.voices.line, degMidi(P, d), at + 0.02, dur, g * 0.55, E.L.counter.v, theme ? 0.4 : -0.4); }
}
// The figure plays the pads' own voicing: a harp pattern in work and arrival, a rolled chord on the changes in drift and
// arrival, and in travel an ostinato on kalimba or marimba that rises and grows with progress.
export function figure(E, P, st, e, bar, slot, a, sec, progress) {
  const v = st.padV; if (!v || sec === "still" || sec === "alarm") return;
  const pool = [36 + pcOf(P, chordAt(P, bar).deg), v[0], v[1], v[2], v[0] + 12], out = E.L.figure.v;
  if (sec === "travel") { if (mod(bar, 8) === 7) return; const x = OST[slot]; voice(E, P.ostinato, pool[x] + (x && progress > 0.6 ? 12 : 0) + (x ? 0 : 12), a, 1.2, (0.26 + 0.3 * progress) * (slot % 4 === 0 ? 1 : 0.8), out, PANS[x]); return; }
  const roll = slot === 0 && mod(bar, 4) === 0 && (sec === "arrival" || (sec === "drift" && unit(P.seed, "roll", bar) < 0.75));
  if (roll) pool.slice(0, 4).forEach((m, i) => voice(E, "harp", m, a + i * 0.085, 4, 0.42 - 0.05 * i, out, PANS[i]));
  if (sec === "drift" || roll) return;
  if (mod(bar, 4) !== 0 && unit(P.seed, "figrest", bar) < 0.25) return;                         // a bar of rest, one in four, never where the chord changes
  const x = FIG[Math.floor(unit(P.seed, "fig", Math.floor(bar / 16)) * FIG.length)][slot];
  if (x < 0 || (slot !== 0 && unit(P.seed, "thin", e) > 0.5 + 0.5 * st.inp.act)) return;        // activity thins it
  voice(E, "harp", pool[x], a, 3.5, slot === 0 ? 0.42 : 0.33, out, PANS[x]);
}
// Percussion in place of the chip's noise: a frame drum and a shaker, resting one bar in eight.
export function pulse(E, P, st, bar, slot, a, sec, progress) {
  if (mod(bar, 8) === 7) return;
  // Hits at 1.5x the first draft and through a 5 kHz low-pass rather than 1.5 kHz: the machines were inaudible under the pads.
  const hit = (i, g, rate = 1) => voice(E, "perc", i, a, 0.9, g * 1.5, E.L.pulse.v, [0, -0.2, 0.2, 0.35, -0.35][i], { rate }), m = st.inp.mach;
  if (sec === "alarm") { if (slot % 2 === 0) hit(0, slot === 0 ? 0.5 : 0.32, 0.88); return; }
  if (sec === "travel") { if (slot === 0 || slot === 4) hit(0, slot === 0 ? 0.42 : 0.3); if (progress > 0.5 && slot % 2 === 1) hit(slot % 4 === 1 ? 3 : 4, 0.14); return; }
  if ((sec !== "work" && sec !== "arrival") || m < 1) return;
  if (slot === 0) hit(0, 0.45); else if (slot === P.kick) hit(0, 0.28);
  if (m >= 2) { if (slot === 2) hit(1, 0.26); if (slot === 6) hit(2, 0.24); }
  if (m >= 3 && slot % 2 === 1) hit(slot % 4 === 1 ? 3 : 4, slot === 7 ? 0.18 : 0.13);
}
// The bed: a drone that wanders in 8-bar segments (root, fifth or the chord's root; one segment in five silent), air, and three
// glass loops whose periods have no common measure, so the texture never lines up the same way twice.
export function schedBed(E, S, from, to, inputs) {
  const P = S.P, st = S.st, s0 = S.base + from, s1 = S.base + to;
  if (to <= S.bedFrom) return; from = Math.max(from, S.bedFrom, 0);
  if (st.droneUntil <= s0 + 1e-6) {
    const span = 8 * P.bar, seg = Math.floor(s0 / span + 1e-9), until = (seg + 1) * span, pick = unit(P.seed, "droneDeg", seg);
    const deg = pick < 0.5 ? 0 : pick < 0.8 ? 4 : chordAt(P, Math.floor(s0 / P.bar)).deg, oct = unit(P.seed, "droneOct", seg) < 0.7 ? 2 : 3;
    if (unit(P.seed, "droneRest", seg) >= 0.2) E.drones.push(padNote(E, sm(P, deg, oct), from, until - s0, 0.012 * (0.33 + 0.67 * unit(P.seed, "droneLvl", seg)), E.droneLp, st.droneUntil !== 0));
    st.droneUntil = until; E.drones = E.drones.filter((d) => d.end > from);
  }
  if (inputs.texture) TEX_PERIODS.forEach((T, k) => {
    const n = Math.ceil(s0 / T); if (n * T >= s1 || n === st.tex[k]) return; st.tex[k] = n;
    const u = unit(P.seed, "tex" + k, n); if (u < 0.3) return;
    voice(E, "glass", sm(P, u < 0.65 ? 0 : 4, k === 2 ? 5 : 4), from + (n * T - s0), 6, 0.04, E.tex, [-0.5, 0.5, 0][k], { atk: 2.5, rel: 2.5 });
  });
}
