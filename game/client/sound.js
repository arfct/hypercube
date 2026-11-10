// Sound engine: AudioContext, buses, scheduler, unlock, visibility, volumes.
import { buildWaves, playChip, playCue, programs, channels, musicChannels, CUES } from "./chip.js";
import { piece, position, chordChanges, music, chordTones, scaleMidi, unit, signature, parseTune, productTune } from "./score.js";

let ctx = null, bus = {}, reverb, comp, analyser, WAVES = {};
let samples = {}, manifest = null, codec = null;
let playing = false, schedUntil = 0, timer = null;
const LOOKAHEAD = 0.12, TICK = 25;
let simBase = 0, offset = 0;

// Build the audio graph.
export function buildGraph(ctx) {
  comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 2.5; comp.attack.value = 0.02; comp.release.value = 0.4;
  analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
  // The master: everything leaves at half level (-6 dB), so the sliders' top is a comfortable ceiling rather than full scale.
  const master = ctx.createGain(); master.gain.value = 0.5;
  comp.connect(analyser).connect(master).connect(ctx.destination);
  bus = {};
  for (const b of ["ui", "world", "music"]) { bus[b] = ctx.createGain(); bus[b].connect(comp); }
  // Music tone control and bell duck.
  bus.duck = ctx.createGain(); bus.music.disconnect();
  bus.tone = ctx.createBiquadFilter(); bus.tone.type = "lowpass"; bus.tone.frequency.value = 3200; bus.tone.Q.value = 0.4;
  bus.bellDuck = ctx.createGain();
  bus.music.connect(bus.tone).connect(bus.bellDuck).connect(bus.duck).connect(comp);
  // Chip path with speaker filter.
  bus.chip = ctx.createGain(); const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 60;
  bus.chipLp = ctx.createBiquadFilter(); bus.chipLp.type = "lowpass"; bus.chipLp.frequency.value = 3200; bus.chipLp.Q.value = 0.5;
  // The song: everything periodic (cells, chip, pads, drone) passes through one gain the wrap closes at the cadence.
  bus.song = ctx.createGain(); bus.song.connect(bus.music);
  bus.chip.connect(hp).connect(bus.chipLp).connect(bus.song);
  // Ambience: the pads, the drone and the glass, under their own slider (0 to 100, 50 is the demo's level).
  bus.ambience = ctx.createGain(); bus.ambience.connect(bus.song);
  // The drone has its own path inside the ambience: a low-pass that opens with the ship's speed, a gain that rises with it,
  // and a tremolo whose depth a fuel thruster sets (an ion drive is steady). setDrive moves them.
  bus.droneLp = ctx.createBiquadFilter(); bus.droneLp.type = "lowpass"; bus.droneLp.frequency.value = 300; bus.droneLp.Q.value = 0.7;
  bus.drone = ctx.createGain(); bus.droneTrem = ctx.createGain(); bus.droneTrem.gain.value = 1;
  const trem = ctx.createOscillator(), tremG = ctx.createGain(); trem.frequency.value = 5.5; tremG.gain.value = 0; trem.connect(tremG).connect(bus.droneTrem.gain); trem.start();
  bus.tremDepth = tremG;
  bus.drone.connect(bus.droneLp).connect(bus.droneTrem).connect(bus.ambience);
  // Reverb.
  reverb = ctx.createConvolver(); reverb.buffer = syntheticIR(ctx, 3.0); const rg = ctx.createGain(); rg.gain.value = 0.35; reverb.connect(rg).connect(comp);
  bus.world.connect(reverb); bus.music.connect(reverb);
  // Bells path.
  bus.bells = ctx.createGain(); bus.bells.connect(bus.duck); bus.bells.connect(reverb);
  WAVES = buildWaves(ctx);
}

// Synthetic reverb impulse response.
function syntheticIR(ctx, seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds), buf = ctx.createBuffer(2, n, sr);
  const r = mulberry(7);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const x = (r() * 2 - 1); lp += 0.02 * (x - lp); const env = Math.exp(-3.2 * i / n) + 0.6 * Math.exp(-40 * i / n); d[i] = (x - lp) * env * 0.5; } }
  return buf;
}

const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Set volumes from localStorage.
export function setVolumes() {
  if (!ctx) return;
  const soundVol = +(localStorage.getItem("exo.sound") ?? 50);
  const musicVol = +(localStorage.getItem("exo.music") ?? 50);
  const dbToGain = (v) => v <= 0 ? 0 : (v / 100) ** 2;
  const ui = dbToGain(soundVol), mu = dbToGain(musicVol);
  bus.ui.gain.value = ui; bus.world.gain.value = ui; bus.music.gain.value = mu * 0.9;
  const amb = +(localStorage.getItem("exo.ambience") ?? 50); bus.ambience.gain.value = amb <= 0 ? 0 : 2 * (amb / 100) ** 2;
  if (bus.bells) bus.bells.gain.value = mu * 0.9;
}

// Listen for volume changes.
export function watchVolumes() {
  const observer = new MutationObserver(() => setVolumes());
  observer.observe(document.body, { subtree: true, childList: true });
  window.addEventListener("storage", (e) => { if (e.key === "exo.sound" || e.key === "exo.music") setVolumes(); });
}

// Sim time: seconds since midnight UTC.
export function resyncSim() { simBase = (Date.now() / 1000) % 86400 + offset - ctx.currentTime; }
export function simTime(audioAt) { return simBase + audioAt; }
// The song's clock is sim time, shared: every player in a sector is at the same bar. Only the lead-in and the lead-out
// (the wrap) are local to a player.
const songTime = (audioAt) => simTime(audioAt);

// Create/resume context on first gesture.
export async function unlockAudio() {
  if (ctx) { if (ctx.state !== "running") ctx.resume(); return ctx.state === "running"; }
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
  // Read-only state for scripts (shot.mjs reads it through the page).
  Object.defineProperty(window, "exoAudio", { get: () => ({ state: ctx.state, playing, samples: Object.values(samples).reduce((a, s) => a + s.notes.length, 0), schedUntil, input: window.exoSound, cue, arrive, product, setDrive, wrap: wrap ? { at: wrap.at } : null, songTime: songTime(ctx.currentTime), schedFrom: schedUntil, song: bus.song?.gain.value, wrapSong, unwrapSong, droneLp: bus.droneLp?.frequency.value, droneGain: bus.drone?.gain.value, trem: bus.tremDepth?.gain.value }) });
  if (navigator.audioSession) { try { navigator.audioSession.type = localStorage.getItem("exo.silent") === "true" ? "playback" : "ambient"; } catch {} }
  buildGraph(ctx);
  setVolumes();
  await ctx.resume();
  // Load samples after context is ready.
  loadSamples().catch(() => {});
  return true;
}

// Load samples from game/client/sound/samples/.
async function loadSamples() {
  const a = document.createElement("audio");
  codec = a.canPlayType('audio/webm; codecs="opus"') ? "webm" : a.canPlayType("audio/mp4") ? "m4a" : null;
  if (!codec) return false;
  try { manifest = await (await fetch("/sound/samples/manifest.json")).json(); } catch (e) { return false; }
  let n = 0;
  for (const [inst, spec] of Object.entries(manifest)) {
    samples[inst] = { loop: spec.loop, notes: [] };
    await Promise.all(Object.entries(spec.notes).map(async ([name, midi]) => {
      try { const ab = await (await fetch(`/sound/samples/${inst}/${encodeURIComponent(name)}.${codec}`)).arrayBuffer(); samples[inst].notes.push({ midi, buf: await ctx.decodeAudioData(ab) }); n++; } catch (e) { console.warn("sample load", inst, name, e); }
    }));
    samples[inst].notes.sort((x, y) => x.midi - y.midi);
  }
  return n > 0;
}

// Play a sample, or one of the synthesized voices.
export function playSample(inst, midi, at, dur, gain, outBus, pan = 0) {
  if (inst === "horn" || inst === "reed") return playVoice(inst, midi, at, dur, gain, outBus, pan);
  const s = samples[inst]; if (!s || !s.notes.length) return; // Fall back to pad note if sample missing.
  if (pan) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; pn.connect(outBus); outBus = pn; }
  let best = s.notes[0]; for (const n of s.notes) if (Math.abs(n.midi - midi) < Math.abs(best.midi - midi)) best = n;
  const src = ctx.createBufferSource(); src.buffer = best.buf; src.playbackRate.value = 2 ** ((midi - best.midi) / 12); src.loop = !!s.loop;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + (s.loop ? 1.5 : 0.03));
  const rel = s.loop ? 2.5 : 0.25, end = at + dur;
  g.gain.setValueAtTime(gain, end); g.gain.linearRampToValueAtTime(0, end + rel);
  src.connect(g).connect(outBus); src.start(at); src.stop(end + rel + 0.05);
  src.onended = () => { try { src.disconnect(); g.disconnect(); } catch {}; src.buffer = null; };
}

// The periodic voices, synthesized and muted, as woodwinds at the back of the hall: nothing bright, nothing struck.
// Horn: a wave whose harmonics fall as 1/k^2.2, two oscillators 4 cents apart, through a low-pass that blooms from 1.1x
// to 2x the fundamental over a 150 ms attack and settles at 1.6x, no vibrato. Reed: odd harmonics only, falling as
// 1/k^2.4 (the hollow clarinet register), a low-pass at 2.2x, a 100 ms attack, a trace of vibrato after half a second.
// Both sit in octave 3.
let hornWave, reedWave;
function playVoice(inst, midi, at, dur, gain, outBus, pan = 0) {
  if (!hornWave) {
    const n = 12, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = 1 / k ** 2.2; hornWave = ctx.createPeriodicWave(re, im);
    const re2 = new Float32Array(n), im2 = new Float32Array(n); for (let k = 1; k < n; k += 2) im2[k] = 1 / k ** 2.4; reedWave = ctx.createPeriodicWave(re2, im2);
  }
  const f = mtof(midi), env = ctx.createGain(), panner = ctx.createStereoPanner(); panner.pan.value = pan;
  const end = at + dur, horn = inst === "horn", atk = horn ? 0.15 : 0.1, rel = horn ? 0.4 : 0.25, peak = gain * (horn ? 0.8 : 0.7);
  env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(peak, at + atk); env.gain.setValueAtTime(peak, end); env.gain.linearRampToValueAtTime(0, end + rel);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = horn ? 0.8 : 0.5;
  if (horn) { lp.frequency.setValueAtTime(f * 1.1, at); lp.frequency.linearRampToValueAtTime(f * 2, at + atk); lp.frequency.exponentialRampToValueAtTime(f * 1.6, at + 0.5); } else lp.frequency.value = f * 2.2;
  const vib = ctx.createOscillator(), vibG = ctx.createGain(); vib.frequency.value = 4.5; vibG.gain.setValueAtTime(0, at); vibG.gain.linearRampToValueAtTime(horn ? 0 : f * 0.003, at + 0.5);
  const oscs = (horn ? [-4, 4] : [0]).map((c) => {
    const o = ctx.createOscillator(); o.setPeriodicWave(horn ? hornWave : reedWave); o.detune.value = c; o.frequency.value = f;
    vib.connect(vibG).connect(o.frequency); o.connect(lp); return o;
  });
  lp.connect(env).connect(panner).connect(outBus); vib.start(at);
  oscs.forEach((o) => { o.start(at); o.stop(end + rel + 0.05); });
  oscs[0].onended = () => { [vib, vibG, env, panner, lp].forEach((n) => { try { n.stop?.(); } catch {} try { n.disconnect(); } catch {} }); oscs.forEach((o) => { try { o.disconnect(); } catch {} }); };
}

// Pads: detuned custom waves through a slowly moving low-pass.
let padWave;
function playPadNote(midi, at, dur, gain, outBus, slow = true) {
  if (!padWave) { const re = new Float32Array(16), im = new Float32Array(16); for (let k = 1; k < 16; k++) im[k] = (1 / k) * (k % 2 ? 1 : 0.35) * Math.exp(-k / 2.5); padWave = ctx.createPeriodicWave(re, im); }
  const f = mtof(midi), env = ctx.createGain(), filt = ctx.createBiquadFilter(); filt.type = "lowpass"; filt.Q.value = 0.7;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 1 / (20 + 20 * mulberry(hash32("pad" + midi))()); lfoG.gain.value = f * 0.6; lfo.connect(lfoG).connect(filt.frequency); filt.frequency.value = f * 1.6; lfo.start(at);
  const pan = ctx.createStereoPanner(); const panLfo = ctx.createOscillator(); panLfo.frequency.value = 1 / 31; const panG = ctx.createGain(); panG.gain.value = 0.4; panLfo.connect(panG).connect(pan.pan); panLfo.start(at);
  const atk = slow ? 3 : 0.5, rel = slow ? 5 : 1, end = at + dur;
  env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(gain, at + atk); env.gain.setValueAtTime(gain, end); env.gain.linearRampToValueAtTime(0, end + rel);
  filt.connect(env).connect(pan).connect(outBus);
  const oscs = [-7, 0, 6].map((c) => { const o = ctx.createOscillator(); o.setPeriodicWave(padWave); o.frequency.value = f; o.detune.value = c; o.connect(filt); o.start(at); o.stop(end + rel + 0.1); return o; });
  oscs[0].onended = () => { [env, filt, pan, lfo, lfoG, panLfo, panG].forEach((n) => { try { n.stop?.(); } catch {} try { n.disconnect(); } catch {} }); };
}

const hash32 = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// Schedule music ahead on the audio clock.
const live = { padsUntil: 0, droneUntil: 0 };

function scheduleMusic(P, from, to, tier, activity, machines = 0, crew = 0, distance = 1) {
  const s0 = songTime(from), s1 = songTime(to);
  bus.chipLp.frequency.setTargetAtTime(400 + 2800 * distance, from, 0.5);
  const machGain = Math.pow(Math.max(0, distance), 1.5);
  for (const n of music(P, s0, s1, tier, activity, machines, crew)) {
    const at = from + (n.t - s0), gain = n.layer === 10 ? n.gain * machGain : n.gain;
    if (n.inst === "chip") playChip(ctx, n.prog ?? { ch: "p2", duty: 0.125, notes: ["1"], oct: 2, env: [3, -1, 2], len: n.dur * 1000 }, at, P, position(P, n.t), bus.chip, WAVES, 0, n.prog ? gain : 0.6, musicChannels);
    else playSample(n.inst, n.midi, at, n.dur, gain, bus.song, n.pan ?? 0);
  }
  // Pads on the chord changes (system tier and up); the drone (every tier) is the root two octaves down and a glass on the fifth, re-struck every half cycle.
  if (tier >= 1) for (const c of chordChanges(P, s0, s1)) { const at = from + (c.t - s0), tones = chordTones(P, c.chord); tones.slice(0, 3).forEach((deg, i) => playPadNote(scaleMidi(P, deg, i === 0 ? 3 : 4), at, c.until - c.t, 0.04, bus.ambience)); live.padsUntil = c.until; }
  if (tier >= 1 && live.padsUntil < s0) { const pos = position(P, s0), span = P.barsPer * P.bar * P.eighth, until = (Math.floor(s0 / span) + 1) * span; chordTones(P, pos.chord).slice(0, 3).forEach((deg, i) => playPadNote(scaleMidi(P, deg, i === 0 ? 3 : 4), from, until - s0, 0.04, bus.ambience, false)); live.padsUntil = until; }
  // The drone wanders: in segments of a quarter cycle it sits on the root, the fifth or the current chord's root, in octave 2 or 3, at a
  // level the seed picks between a third and the whole of its ceiling, and one segment in five it is silent, so the floor is not a fixed hum.
  if (live.droneUntil < s0) {
    const span = P.cycleEighths * P.eighth / 4, seg = Math.floor(s0 / span), until = (seg + 1) * span;
    const pick = unit(P.seed, "droneDeg", seg), deg = pick < 0.5 ? 0 : pick < 0.8 ? 4 : chordTones(P, position(P, s0).chord)[0];
    // An ion drive lifts the drone an octave; a fuel thruster keeps it low.
    const oct = (drive.thruster === "ion" ? 3 : unit(P.seed, "droneOct", seg) < 0.7 ? 2 : 3), lvl = 0.012 * (0.33 + 0.67 * unit(P.seed, "droneLvl", seg));
    if (unit(P.seed, "droneRest", seg) >= 0.2) playPadNote(scaleMidi(P, deg, oct), from, until - s0, lvl, bus.drone, live.droneUntil !== 0);
    if (tier <= 1 && unit(P.seed, "glass", seg) < 0.5) playSample("glass", scaleMidi(P, deg === 4 ? 0 : 4, 4), from, until - s0, 0.05, bus.ambience);
    live.droneUntil = until;
  }
}

function tick() {
  resyncSim();
  const tier = window.exoSound?.tier ?? 2, activity = window.exoSound?.activity ?? 1;
  const machines = window.exoSound?.machines ?? 0, crew = window.exoSound?.crew ?? 0, distance = window.exoSound?.distance ?? 1;
  const now = ctx.currentTime, from = Math.max(schedUntil, now), to = Math.min(now + LOOKAHEAD, wrap ? wrap.at : Infinity);
  if (to <= from) return;
  const P = currentPiece();
  setDrive(window.exoSound?.speed ?? 0, window.exoSound?.thruster ?? "none");
  scheduleMusic(P, from, to, tier, activity, machines, crew, distance);
  schedUntil = to;
}

let _piece = null, _key = "";
function currentPiece() { const seed = window.exoSound?.seed ?? "LIBRA", cls = window.exoSound?.starClass ?? "G"; const key = seed + "|" + cls; if (key !== _key) { _piece = piece(seed, cls); _key = key; } return _piece; }

export function setPlaying(on) {
  playing = on;
  if (on) { setVolumes(); startSong(); }
  else { clearInterval(timer); timer = null; clearWrap(); bus.music.gain.setTargetAtTime(0, ctx.currentTime, 0.4); }
}

// The song joins the shared clock at a bar line at least `after` audio time and a bar away, with a lead-in from now to
// that line: the drone root and the fifth as pads rising over the wait, so the song is heard starting up rather than
// cut into. The song gain opens on the bar line; the schedule and the pads' and drone's memory clear there.
function startSong(after = ctx.currentTime) {
  resyncSim(); const P = currentPiece(), bar = P.bar * P.eighth, now = ctx.currentTime, lead = Math.max(now + 0.05, after);
  const atAudio = now + (Math.ceil((songTime(lead) + bar) / bar) * bar - songTime(now));
  playPadNote(scaleMidi(P, 0, 2), now + 0.02, atAudio - now, 0.012, bus.music, true);
  playPadNote(scaleMidi(P, 4, 3), now + 0.02, atAudio - now, 0.03, bus.music, true);
  schedUntil = atAudio; live.padsUntil = 0; live.droneUntil = 0;
  bus.song.gain.cancelScheduledValues(0); bus.song.gain.setValueAtTime(0, now); bus.song.gain.setValueAtTime(1, atAudio - 0.01);
  if (!timer) timer = setInterval(tick, TICK); tick();
}

// The wrap: when the tab goes to the background the song ends rather than fades. The cells play to the next bar line (at
// least two eighths away), the song gain closes there in 80 ms under a cadence on the tonic (the triad as a pad over two
// bars, the root on the cell voice for a bar and a half, the drone root an octave below), and once that has rung out the context
// suspends. If the tab comes back, the lead-in starts once the cadence has rung out and the song joins the shared bar.
let wrap = null; // { at (audio time of the cadence), suspendTimer }
function clearWrap() { if (wrap?.suspendTimer) clearTimeout(wrap.suspendTimer); wrap = null; }
function wrapSong() {
  if (!playing || wrap) return;
  const P = currentPiece(), bar = P.bar * P.eighth; resyncSim();
  const now = songTime(ctx.currentTime), at = ctx.currentTime + ((Math.floor((now + 2 * P.eighth) / bar) + 1) * bar - now);
  wrap = { at, suspendTimer: null };
  bus.song.gain.setValueAtTime(1, at); bus.song.gain.setTargetAtTime(0, at, 0.08);
  chordTones(P, 0).slice(0, 3).forEach((deg, i) => playPadNote(scaleMidi(P, deg, i === 0 ? 3 : 4), at, 2 * bar, 0.05, bus.music, false));
  playSample(P.voices.cell, scaleMidi(P, 0, 3), at, 1.5 * bar, 0.7, bus.music);
  playPadNote(scaleMidi(P, 0, 2), at, 2 * bar, 0.012, bus.music, false);
  wrap.suspendTimer = setTimeout(() => { if (wrap && away()) { clearInterval(timer); timer = null; ctx.suspend(); } }, (at - ctx.currentTime + 2 * bar + 1.5) * 1000);
}
function unwrapSong() {
  const w = wrap; clearWrap();
  const P = currentPiece(), bar = P.bar * P.eighth;
  const resume = ctx.state === "running" ? Promise.resolve() : ctx.resume();
  // The lead-in starts once the cadence has rung out (two bars after it landed), and the song joins the shared bar after that.
  resume.then(() => startSong(w.at + 2 * bar));
}

// A chip cue now (the player's own input) or at an audio time (world cues, quantized by the caller).
export function cue(id, when = null, { pan = 0, level = 1 } = {}) {
  if (!ctx || ctx.state !== "running" || !(id in programs)) return;
  if (+(localStorage.getItem("exo.sound") ?? 50) <= 0) return;
  const P = currentPiece();
  playCue(ctx, id, when, P, position(P, songTime(when ?? ctx.currentTime)), bus, WAVES, pan, level);
}

// The drone follows the ship: speed 0..1 opens the low-pass from 300 Hz to 2.4 kHz and lifts the level to 1.8x; a
// fuel thruster adds a tremolo whose depth grows with speed; an ion drive has none.
const drive = { speed: 0, thruster: "none" };
export function setDrive(speed, thruster) {
  if (!ctx) return;
  speed = Math.max(0, Math.min(1, speed || 0)); drive.speed = speed; drive.thruster = thruster;
  const t = ctx.currentTime;
  bus.droneLp.frequency.setTargetAtTime(300 + 2100 * speed, t, 0.8);
  bus.drone.gain.setTargetAtTime(1 + 0.8 * speed, t, 0.8);
  bus.tremDepth.gain.setTargetAtTime(thruster === "fuel" ? 0.35 * speed : 0, t, 0.8);
}

// A product made by a machine (plan 25): its tone pair, in the music's voices, panned and scaled for another player's
// base. Quiet by the music volume, like the cells. at: the wall time (seconds) the block pulses, from pulse.js's
// scheduler (plan 62: the next half beat), so tone and pulse share one instant; without it, the next eighth.
export function product(item, stage = "material", { pan = 0, level = 1, at = null } = {}) {
  if (!ctx || ctx.state !== "running" || !playing) return;
  const P = currentPiece(), when = at == null ? nextEighth() : audioAt(at), tune = productTune(P, item, stage);
  for (const n of tune.notes) playSample(tune.inst, n.midi, when + n.t, n.dur, tune.gain * level, bus.music, pan);
}
// A wall time (seconds, Date.now() / 1000) on the audio clock; song time is wall time mod a day (resyncSim).
export function audioAt(wall) { return ctx ? ctx.currentTime + (wall - Date.now() / 1000) : 0; }
// The next eighth of the music's grid, as an audio time (world cues wait for it).
export function nextEighth() { if (!ctx) return 0; const P = currentPiece(); resyncSim(); const now = songTime(ctx.currentTime), next = Math.ceil((now + 0.02) / P.eighth) * P.eighth; return ctx.currentTime + (next - now); }

// Visibility handling.
// Away is a hidden tab or a window without focus (another app or window in front); either wraps the song, and
// coming back from either leads it in again.
const away = () => document.hidden || !document.hasFocus();
export function handleVisibility() {
  if (!ctx) return;
  if (!playing) { if (away()) ctx.suspend(); else ctx.resume(); return; }
  if (away()) wrapSong(); else if (wrap) unwrapSong();
}

// Arrivals: bell signatures.
const BELL_LIFT = 2.4, BELL_DIP = 0.25, BELL_LEAD = 0.35, BELL_RELEASE = 2.0;

function playTune(sig, atAudio, P) {
  const last = sig.notes.reduce((a, n) => Math.max(a, n.t), 0), end = atAudio + last + (P?.eighth ?? 0.6);
  const g = bus.bellDuck.gain; g.cancelScheduledValues(atAudio - BELL_LEAD); g.setValueAtTime(g.value, atAudio - BELL_LEAD);
  g.linearRampToValueAtTime(BELL_DIP, atAudio); g.setValueAtTime(BELL_DIP, end); g.linearRampToValueAtTime(1, end + BELL_RELEASE);
  for (const n of sig.notes) playSample(sig.inst, n.midi, atAudio + n.t, n.dur, sig.gain * BELL_LIFT, bus.bells);
}

function nextBeat(P) { resyncSim(); const now = songTime(ctx.currentTime), beat = P.eighth * 2, next = Math.ceil((now + BELL_LEAD) / beat) * beat; return ctx.currentTime + (next - now); }

export async function arrive(kind, place, tune = null) {
  if (!ctx) await unlockAudio();
  if (!playing) setPlaying(true);
  const P = currentPiece(), at = nextBeat(P);
  // Parse custom tune or use seeded signature.
  let sig;
  try { if (tune) sig = parseTune(tune, P); else sig = signature(P, kind, place); }
  catch (e) { sig = signature(P, kind, place); }
  playTune(sig, at, P);
  return at;
}

export { signature, parseTune };
