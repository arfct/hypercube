// Sound chip: four voices (pulse1, pulse2, triangle, noise) on native Web Audio nodes.
// Cue programs from the demo's CUES table.

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// Build band-limited pulse waves for duties 12.5%, 25%, 50%, 75%.
export function buildWaves(ctx) {
  const WAVES = {};
  const N = 64;
  for (const duty of [0.125, 0.25, 0.5, 0.75]) {
    const re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 1; k < N; k++) { re[k] = Math.sin(2 * Math.PI * k * duty) / (Math.PI * k); im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (Math.PI * k); }
    WAVES[duty] = ctx.createPeriodicWave(re, im, { disableNormalization: false });
  }
  // 16-step triangle: the NES's, stepped, with no volume control.
  const tri = new Float32Array(32); for (let i = 0; i < 32; i++) tri[i] = (i < 16 ? 15 - i : i - 16) / 7.5 - 1;
  WAVES.tri = tableWave(ctx, tri);
  // Noise: looped buffers from the 15-bit and 7-bit LFSRs.
  WAVES.noise15 = lfsrBuffer(ctx, 15); WAVES.noise7 = lfsrBuffer(ctx, 7);
  return WAVES;
}

function tableWave(ctx, tab) { const N = 64, re = new Float32Array(N), im = new Float32Array(N), L = tab.length; for (let k = 1; k < N; k++) { let a = 0, b = 0; for (let i = 0; i < L; i++) { a += tab[i] * Math.cos(2 * Math.PI * k * i / L); b += tab[i] * Math.sin(2 * Math.PI * k * i / L); } re[k] = a * 2 / L; im[k] = b * 2 / L; } return ctx.createPeriodicWave(re, im); }

function lfsrBuffer(ctx, bits) {
  const n = 1 << 16, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let r = 0x7FFF;
  for (let i = 0; i < n; i++) { const bit = (r ^ (r >> 1)) & 1; r = (r >> 1) | (bit << 14); if (bits === 7) r = (r & ~0x40) | (bit << 6); d[i] = (r & 1) ? 0.6 : -0.6; }
  return buf;
}

// Degree strings: "1", "5+1" (octave up), "b5", "c3" (chord's third), "m1".. "m4" (motif note).
function degreeMidi(P, pos, s, baseOct) {
  s = String(s).trim(); let oct = baseOct, flat = 0;
  const m = /^([bc]?m?)(\d)([+-]\d)?$/.exec(s); if (!m) return 69;
  if (m[3]) oct += +m[3];
  let deg;
  if (m[1] === "c") deg = [0, 2, 4, 7][(+m[2] - 1) % 4];
  else if (m[1] === "m") deg = P.motif[(+m[2] - 1) % 4];
  else { deg = +m[2] - 1; if (m[1] === "b") flat = -1; }
  return scaleMidi(P, deg, oct) + flat;
}

function scaleMidi(P, degree, octave = 4) { return 12 * (octave + 1) + P.root + P.mode[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7); }

// One voice per channel: a new program on a channel cuts the one playing.
export const channels = { p1: null, p2: null, tri: null, noise: null };
export const musicChannels = { p1: null, p2: null, tri: null, noise: null };

export function playChip(ctx, prog, at, P, pos, outBus, WAVES, pan = 0, level = 1, chans = channels) {
  const ch = prog.ch, slot = prog.slot ?? ch, prev = chans[slot];
  if (prev) { try { prev.gain.gain.cancelScheduledValues(at); prev.gain.gain.setValueAtTime(0, at); prev.src.stop(at + 0.001); } catch {} }
  const env = ctx.createGain(), panner = ctx.createStereoPanner(); panner.pan.value = Math.round(pan); // hard left, centre, right
  env.connect(panner).connect(outBus);
  let src;
  const noteLen = (prog.len ?? 60) / 1000, notes = prog.notes ?? ["1"], total = noteLen * Math.max(1, notes.length);
  if (ch === "noise") {
    src = ctx.createBufferSource(); src.buffer = prog.mode === 7 ? WAVES.noise7 : WAVES.noise15; src.loop = true;
    const clock = prog.clock ?? 1; src.playbackRate.setValueAtTime(clock, at);
    if (prog.sweep) src.playbackRate.linearRampToValueAtTime(clock * 2 ** (prog.sweep / 12), at + total);
    if (prog.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = prog.lp; src.connect(f).connect(env); } else src.connect(env);
  } else {
    src = ctx.createOscillator(); src.setPeriodicWave(ch === "tri" ? WAVES.tri : WAVES[prog.duty ?? 0.5]);
    if (prog.midi != null) { src.frequency.setValueAtTime(mtof(prog.midi), at); }
    notes.forEach((d, i) => { const f = mtof(degreeMidi(P, pos, d, prog.oct ?? 4)); const t = at + i * noteLen; if (i === 0) src.frequency.setValueAtTime(f, t); else src.frequency.setValueAtTime(f, t); if (prog.sweep) src.frequency.exponentialRampToValueAtTime(f * 2 ** (prog.sweep / 12), t + noteLen); });
    src.connect(env);
  }
  // 4-bit envelope: start level 0..15, step every period/64 s, up or down.
  const mix = (ch === "tri" ? 0.5 : ch === "noise" ? 0.35 : 0.3) * level;
  const g = env.gain; g.cancelScheduledValues(at);
  const start = prog.env?.[0] ?? 12, dir = prog.env?.[1] ?? -1, period = prog.env?.[2] ?? 2;
  let lvl = start, t = at; const stepS = period / 64;
  g.setValueAtTime((lvl / 15) * mix, t);
  if (dir !== 0 && period > 0) { for (let s = 0; s < 32 && lvl > 0 && lvl < 15; s++) { lvl += dir; t += stepS; g.setValueAtTime((Math.max(0, Math.min(15, lvl)) / 15) * mix, t); } }
  const end = Math.max(at + total, dir !== 0 && lvl <= 0 ? t : at + total);
  g.setValueAtTime(0, end + 0.002);
  src.start(at); src.stop(end + 0.01);
  chans[slot] = { src, gain: env };
  src.onended = () => { if (chans[slot]?.src === src) chans[slot] = null; try { src.disconnect(); env.disconnect(); panner.disconnect(); } catch {} };
}

// Cue programs (the plan's table, as data).
export const CUES = [
  ["select", "Select", { ch: "p2", duty: 0.125, notes: ["5+2"], env: [8, -1, 1], len: 40 }, "ui"],
  ["accept", "Accept", { ch: "tri", notes: ["1", "5"], env: [9, -1, 2], len: 45 }, "ui"],
  ["refuse", "Refuse", { ch: "tri", notes: ["5-1", "b5-1"], env: [8, -1, 3], len: 70 }, "ui"],
  ["toast", "Toast flicker", { ch: "noise", mode: 7, clock: 0.6, notes: ["1", "1", "1"], env: [8, -1, 1], len: 16 }, "ui"],
  ["zoomin", "Zoom in", { ch: "p2", duty: 0.125, notes: ["1"], sweep: 12, env: [6, -1, 6], len: 500 }, "ui"],
  ["zoomout", "Zoom out", { ch: "p2", duty: 0.125, notes: ["1+1"], sweep: -12, env: [6, -1, 6], len: 500 }, "ui"],
  ["thrust", "Thrust", { ch: "noise", mode: 15, clock: 0.35, lp: 900, notes: ["1"], env: [10, -1, 8], len: 900 }, "world"],
  ["drive", "Drive", { ch: "noise", mode: 7, clock: 0.12, lp: 500, notes: ["1", "1", "1", "1"], env: [9, -1, 10], len: 250 }, "world"],
  ["arrive", "Arrive", { ch: "tri", notes: ["1-1"], env: [15, -1, 10], len: 800 }, "world", true],
  ["land", "Descend / Land", { ch: "p1", duty: 0.5, notes: ["1+1"], sweep: -12, env: [12, -1, 5], len: 500 }, "world", true],
  ["launch", "Launch / Undock", { ch: "p1", duty: 0.5, notes: ["1"], sweep: 12, env: [12, -1, 5], len: 500 }, "world"],
  ["dock", "Dock", { ch: "noise", mode: 15, clock: 0.5, notes: ["1", "1"], env: [12, -1, 1], len: 70 }, "world", true],
  ["warpout", "Warp out", { ch: "p1", duty: 0.25, notes: ["1"], sweep: 24, env: [10, -1, 12], len: 1500 }, "world"],
  ["warpin", "Warp in", { ch: "p1", duty: 0.25, notes: ["1+2"], sweep: -24, env: [10, -1, 12], len: 1500 }, "world"],
  ["mine", "Mine", { ch: "p2", duty: 0.25, notes: ["1", "1", "1", "1"], env: [10, -1, 1], len: 125 }, "world", true],
  ["weld", "Weld", { ch: "p2", duty: 0.125, notes: ["c2+1"], env: [12, -1, 2], len: 120 }, "world", true],
  ["break", "Break", { ch: "noise", mode: 7, clock: 0.5, sweep: -24, notes: ["1"], env: [14, -1, 4], len: 400 }, "world", true],
  ["hit", "Hit", { ch: "noise", mode: 15, clock: 1, notes: ["1"], env: [12, -1, 1], len: 50 }, "world"],
  ["found", "Found", { ch: "p1", duty: 0.25, notes: ["m1", "m2", "m3"], env: [12, -1, 6], len: 160, chord: true }, "ui", true],
  ["goal", "Goal", { ch: "p1", duty: 0.25, notes: ["m1", "m2", "m3", "m4"], env: [12, -1, 5], len: 200 }, "ui", true],
  ["log", "Log", { ch: "noise", mode: 7, clock: 0.6, notes: ["1", "1"], env: [4, -1, 1], len: 16 }, "ui"],
  ["chat", "Chat / Ping", { ch: "p2", duty: 0.5, notes: ["2+1"], env: [9, -1, 3], len: 90 }, "ui"],
  ["pickup", "Pickup", { ch: "tri", notes: ["1", "3", "5"], env: [9, -1, 2], len: 40 }, "world", true],
  ["drop", "Drop", { ch: "noise", mode: 15, clock: 0.4, lp: 700, notes: ["1"], env: [11, -1, 1.5], len: 60 }, "world", true],
  ["linklost", "Link lost", { ch: "p1", duty: 0.5, notes: ["5-1", "b5-1"], env: [9, -1, 4], len: 120 }, "ui"],
];

export const programs = Object.fromEntries(CUES.map(([id, , p]) => [id, structuredClone(p)]));

export function playCue(ctx, id, when, P, pos, bus, WAVES, pan = 0, level = 1) {
  if (when == null) when = ctx.currentTime + 0.01;
  const prog = programs[id], outBus = CUES.find((c) => c[0] === id)[3] === "ui" ? bus.ui : bus.world;
  if (prog.chord) { // Found: three channels at once
    playChip(ctx, { ...prog, notes: [prog.notes[0]], len: prog.len * 3 }, when, P, pos, outBus, WAVES, pan, level);
    playChip(ctx, { ...prog, ch: "p2", notes: [prog.notes[1]], len: prog.len * 3 }, when, P, pos, outBus, WAVES, pan, level);
    playChip(ctx, { ...prog, ch: "tri", notes: [prog.notes[2] + "-1"], len: prog.len * 3 }, when, P, pos, outBus, WAVES, pan, level);
  } else playChip(ctx, prog, when, P, pos, outBus, WAVES, pan, level);
  // Cues duck the music 3 dB for 150 ms.
  const g = bus.duck.gain; g.cancelScheduledValues(when); g.setValueAtTime(g.value, when); g.linearRampToValueAtTime(0.707, when + 0.01); g.linearRampToValueAtTime(1, when + 0.16);
}
