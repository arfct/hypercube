// Event cues v2 (plan 67): the cue ids (version 1's 25, then scrap and rock), rewritten for repetition, and the limiter that plays them. Ported from
// demos/music-v2.html. sound.js calls makeCues once for the live graph; scripts/cues-path.mjs drives it on a stub.
import { hash32, mulberry, mtof, sm, degMidi, isChordTone, chordAt, PANS } from "./music.js";
import { voice, synth, ended } from "./engine.js";

// ---------- event sounds (plan 67) ----------
// The 25 cue ids of version 1's chip cues and the two added since (scrap, rock), rewritten for repetition. Two families. Ticks are what happens often: short, soft,
// unpitched or held to the key's root and fifth, each with variants, a little random pitch and level, a cooldown, and a level
// that settles as the cue repeats. Gestures are what happens rarely and with a change in the music: pitched from the piece's
// key, chord and theme, in the music's own voices. Bells, chimes and glockenspiel stay with the arrival signatures.
export const dbg = (d) => 10 ** (d / 20);
export const fold = (m, lo, hi) => { while (m < lo) m += 12; while (m > hi) m -= 12; return m; };
export const lpTo = (E, out, f, q = 0.5) => { const b = E.ctx.createBiquadFilter(); b.type = "lowpass"; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; };
// A grain of noise through a filter that may sweep. With `rel` the envelope is a swell (in, hold, out); without, a decay.
export function grain(E, t, out, { f = 2000, f1 = null, q = 1.2, type = "bandpass", dur = 0.03, g = 0.2, atk = 0.003, rel = null, off = 0 }) {
  const ctx = E.ctx, src = ctx.createBufferSource(), bq = ctx.createBiquadFilter(), env = ctx.createGain();
  src.buffer = E.noise; src.loop = true; bq.type = type; bq.Q.value = q; bq.frequency.setValueAtTime(f, t); if (f1) bq.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(g, t + atk);
  if (rel) { env.gain.setValueAtTime(g, t + dur - rel); env.gain.linearRampToValueAtTime(0, t + dur); } else env.gain.setTargetAtTime(0, t + atk, Math.max(0.002, (dur - atk) / 4));
  src.connect(bq).connect(env).connect(out); src.start(t, off % 1.9); src.stop(t + dur + 0.03);
  ended(E, src, 3, [src, bq, env]);
}
// A sine that may glide, with a decay: the body of a thump or a tip.
export function blip(E, t, out, { f = 440, f1 = null, dur = 0.06, g = 0.2, atk = 0.004 }) {
  const ctx = E.ctx, o = ctx.createOscillator(), env = ctx.createGain();
  o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(g, t + atk); env.gain.setTargetAtTime(0, t + atk, Math.max(0.002, (dur - atk) / 4));
  o.connect(env).connect(out); o.start(t); o.stop(t + dur + 0.03); ended(E, o, 2, [o, env]);
}
// The warp: the pad's wave on two oscillators gliding between two pitches under a low-pass, with a swell.
export function sweep(E, t, out, { f0, f1, dur, g, atk, rel }) {
  const ctx = E.ctx, lp = ctx.createBiquadFilter(), env = ctx.createGain(); lp.type = "lowpass"; lp.Q.value = 0.6;
  lp.frequency.setValueAtTime(f0 * 2.2, t); lp.frequency.exponentialRampToValueAtTime(f1 * 2.2, t + dur);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(g, t + atk); env.gain.setValueAtTime(g, t + dur - rel); env.gain.linearRampToValueAtTime(0, t + dur);
  const oscs = [-5, 5].map((c) => { const o = ctx.createOscillator(); o.setPeriodicWave(E.waves.pad); o.detune.value = c; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(lp); o.start(t); o.stop(t + dur + 0.05); return o; });
  lp.connect(env).connect(out); ended(E, oscs[0], 4, [lp, env, ...oscs]);
}
export const chordMidi = (x, off, lo, hi) => { const root = fold(sm(x.P, x.c, 3), lo, hi); return root + sm(x.P, x.c + off, 3) - sm(x.P, x.c, 3); };
// Each cue: its bus, class (tick, gesture or loop), priority (3 a change of state, 2 an answer to the player, 1 a tick),
// `gain` in dB (set by measuring each cue alone, see exoCues.measure), `cooldown` in seconds, `variants`, `cents` and `db` of
// random spread, `again` [window s, dB down for each repeat inside it, the most it falls], `quant` (now or the next eighth),
// `duck` (dB the music dips), `est` (the rate read from the game's code) and `busy` (events in the busy minute of the mix render).
export const CUES = {
  select:   { label: "Select", bus: "ui", cls: "tick", pri: 1, gain: -17, cooldown: 0.06, variants: 4, cents: 60, db: 1.5, again: [0.6, 2, 8], quant: "now", est: "10 to 30 / min, 3 / s in a run", busy: 20,
    play: (x) => { grain(x.E, x.t, x.out, { f: [2100, 2500, 1900, 2300][x.v] * x.rate, q: 1.6, dur: 0.028, g: 0.5, off: x.r() }); blip(x.E, x.t, x.out, { f: 990 * x.rate, f1: 760 * x.rate, dur: 0.035, g: 0.18 }); return 0.06; } },
  accept:   { label: "Accept", bus: "ui", cls: "tick", pri: 2, gain: -12, cooldown: 0.08, variants: 3, cents: 8, db: 1, again: [0.8, 2.5, 7.5], quant: "now", est: "4 to 12 / min", busy: 10,
    play: (x) => { voice(x.E, "kalimba", fold(sm(x.P, [0, 4, 0][x.v], 3), 55, 68) + x.cents / 100, x.t, 0.07, 0.5, x.out, 0, { atk: 0.004, rel: 0.14 }); return 0.25; } },
  refuse:   { label: "Refuse", bus: "ui", cls: "tick", pri: 2, gain: 12, cooldown: 0.35, variants: 2, cents: 50, db: 1, again: [2, 3, 9], quant: "now", est: "0 to 3 / min, 5 / s when a refused button is hammered", busy: 2,
    play: (x) => { const lp = lpTo(x.E, x.out, 700), r0 = [0.66, 0.62][x.v] * x.rate; voice(x.E, "perc", 2, x.t, 0.05, 0.6, lp, 0, { rate: r0, rel: 0.09 }); if (x.n < 2) voice(x.E, "perc", 2, x.t + 0.12, 0.05, 0.45, lp, 0, { rate: r0 * 0.88, rel: 0.09 }); return 0.32; } },
  toast:    { label: "Toast", bus: "ui", cls: "tick", pri: 1, gain: -13, cooldown: 0.25, variants: 3, cents: 80, db: 1.5, again: [3, 3, 9], quant: "now", est: "2 to 8 / min", busy: 5,
    play: (x) => { const f = [2600, 2300, 2900][x.v] * x.rate; grain(x.E, x.t, x.out, { f, f1: f * 0.65, dur: 0.04, g: 0.35, off: x.r() }); grain(x.E, x.t + 0.045, x.out, { f: f * 0.9, f1: f * 0.6, dur: 0.04, g: 0.24, off: x.r() }); return 0.1; } },
  zoomin:   { label: "Zoom in", bus: "ui", cls: "tick", pri: 1, gain: -15, cooldown: 0.18, variants: 2, cents: 60, db: 1, again: [1.5, 2, 6], quant: "now", group: "zoom", voices: 1, est: "4 to 10 / min, 4 in 2 s on the wheel", busy: 3,
    play: (x) => { const f = [420, 470][x.v] * x.rate; grain(x.E, x.t, x.out, { f, f1: f * 2.5, q: 0.9, dur: 0.5, g: 0.3, atk: 0.09, rel: 0.25, off: x.r() }); return 0.5; } },
  zoomout:  { label: "Zoom out", bus: "ui", cls: "tick", pri: 1, gain: -16.5, cooldown: 0.18, variants: 2, cents: 60, db: 1, again: [1.5, 2, 6], quant: "now", group: "zoom", voices: 1, est: "4 to 10 / min, 4 in 2 s on the wheel", busy: 3,
    play: (x) => { const f = [1050, 1170][x.v] * x.rate; grain(x.E, x.t, x.out, { f, f1: f / 2.5, q: 0.9, dur: 0.5, g: 0.3, atk: 0.09, rel: 0.25, off: x.r() }); return 0.5; } },
  found:    { label: "Found", bus: "ui", cls: "gesture", pri: 3, gain: -10, cooldown: 4, variants: 1, cents: 0, db: 0, again: [0, 0, 0], quant: "eighth", duck: 2, est: "a few a session", busy: 0,
    play: (x) => { voice(x.E, "harp", fold(sm(x.P, 0, 2), 36, 47), x.t, 2.5, 0.5, x.out, 0); x.P.theme.slice(0, 3).forEach((n, i) => voice(x.E, "harp", degMidi(x.P, n.deg), x.t + 0.07 * (i + 1), 2.5, 0.42, x.out, PANS[i + 1])); return 3; } },
  goal:     { label: "Goal", bus: "ui", cls: "gesture", pri: 3, gain: -7.5, cooldown: 6, variants: 1, cents: 0, db: 0, again: [0, 0, 0], quant: "eighth", duck: 2, est: "11 a world, most in the first half hour", busy: 1,
    play: (x) => { const step = x.P.eighth / 2; x.P.theme.slice(0, 4).forEach((n, i) => { let d = n.deg; if (i === 3 && !isChordTone(d, x.c)) d = isChordTone(d - 1, x.c) ? d - 1 : d + 1; let m = degMidi(x.P, d) + 12; if (m > 86) m -= 12;
      voice(x.E, "marimba", m, x.t + i * step, 1.2, i === 3 ? 0.5 : 0.42, x.out, [-0.2, 0.1, -0.1, 0.2][i]); if (i === 3) voice(x.E, "harp", m - 12, x.t + i * step, 2.5, 0.35, x.out, 0); }); return 3 * step + 2.5; } },
  log:      { label: "Log", bus: "ui", cls: "tick", pri: 1, gain: -12, cooldown: 1, variants: 3, cents: 80, db: 1.5, again: [10, 3, 12], quant: "now", mask: 0.4, est: "1 to 6 / min", busy: 4,
    play: (x) => { grain(x.E, x.t, x.out, { f: [1500, 1700, 1350][x.v] * x.rate, q: 2, dur: 0.022, g: 0.3, off: x.r() }); return 0.04; } },
  chat:     { label: "Chat / Ping", bus: "ui", cls: "tick", pri: 2, gain: -12, cooldown: 1.5, variants: 2, cents: 6, db: 1, again: [10, 3, 9], quant: "now", est: "0 to 5 / min", busy: 2,
    play: (x) => { voice(x.E, "kalimba", fold(sm(x.P, [4, 1][x.v], 4), 62, 74) + x.cents / 100, x.t, 0.25, 0.5, x.out, 0, { atk: 0.004, rel: 0.4 }); return 0.7; } },
  linklost: { label: "Link lost", bus: "ui", cls: "gesture", pri: 3, gain: -16, cooldown: 10, variants: 1, cents: 0, db: 0, again: [60, 6, 12], quant: "now", est: "rare; again on every failed reconnect", busy: 0,
    play: (x) => { synth(x.E, "reed", sm(x.P, 4, 3), x.t, 0.26, 0.5, x.out); synth(x.E, "reed", sm(x.P, 0, 3), x.t + 0.3, 0.5, 0.5, x.out); return 1.1; } },
  thrust:   { label: "Thrust", bus: "world", cls: "loop", pri: 1, gain: -28.5, est: "held while piloting or under an order", busy: 6 },
  drive:    { label: "Drive", bus: "world", cls: "loop", pri: 1, gain: -24.5, est: "held while the rover moves", busy: 10 },
  screech:  { label: "Screech", bus: "world", cls: "loop", pri: 1, gain: -30, est: "held while driving with no Wheels and moving", busy: 10 },
  arrive:   { label: "Arrive", bus: "world", cls: "gesture", pri: 3, gain: -9, cooldown: 2, variants: 1, cents: 0, db: 0, again: [0, 0, 0], quant: "now", duck: 2, est: "0.2 to 1 / min", busy: 0,
    play: (x) => { const m = chordMidi(x, 0, 36, 47); [m, m + sm(x.P, x.c + 4, 3) - sm(x.P, x.c, 3), m + 12].forEach((n, i) => voice(x.E, "harp", n, x.t + 0.11 * i, 3, 0.5 - 0.07 * i, x.out, [-0.2, 0.2, 0][i])); return 3.3; } },
  land:     { label: "Descend / Land", bus: "world", cls: "gesture", pri: 3, gain: -7, cooldown: 2, variants: 1, cents: 0, db: 0, again: [0, 0, 0], quant: "now", duck: 2, est: "0.1 to 0.5 / min", busy: 0,
    play: (x) => { voice(x.E, "marimba", chordMidi(x, 4, 55, 66), x.t, 0.5, 0.45, x.out, -0.15); voice(x.E, "marimba", chordMidi(x, 0, 55, 66), x.t + 0.15, 0.9, 0.5, x.out, 0.15); voice(x.E, "perc", 0, x.t + 0.3, 0.12, 0.5, lpTo(x.E, x.out, 500), 0, { rate: 0.7, rel: 0.2 }); return 1.3; } },
  launch:   { label: "Launch / Undock", bus: "world", cls: "gesture", pri: 3, gain: -6.5, cooldown: 2, variants: 1, cents: 0, db: 0, again: [0, 0, 0], quant: "now", duck: 2, est: "0.1 to 0.5 / min", busy: 1,
    play: (x) => { grain(x.E, x.t, x.out, { f: 300, f1: 1400, q: 0.8, dur: 0.6, g: 0.25, atk: 0.3, rel: 0.25, off: x.r() }); voice(x.E, "marimba", chordMidi(x, 0, 48, 59), x.t, 0.5, 0.5, x.out, -0.15); voice(x.E, "marimba", chordMidi(x, 4, 48, 59), x.t + 0.13, 0.9, 0.45, x.out, 0.15); return 1.2; } },
  dock:     { label: "Dock", bus: "world", cls: "gesture", pri: 3, gain: -6.5, cooldown: 2, variants: 2, cents: 30, db: 0, again: [20, 3, 9], quant: "now", duck: 2, est: "0.1 to 0.5 / min; more when driving over pads", busy: 1,
    play: (x) => { voice(x.E, "perc", 0, x.t, 0.12, 0.7, lpTo(x.E, x.out, 600), 0, { rate: [0.8, 0.76][x.v] * x.rate, rel: 0.2 }); voice(x.E, "perc", 2, x.t + 0.085, 0.05, 0.4, lpTo(x.E, x.out, 1800), 0.1, { rate: 1.1 * x.rate, rel: 0.08 }); return 0.5; } },
  warpout:  { label: "Warp out", bus: "world", cls: "gesture", pri: 3, gain: -16, cooldown: 3, variants: 1, cents: 0, db: 0, again: [0, 0, 0], quant: "now", duck: 2, est: "under 0.1 / min", busy: 0,
    play: (x) => { const f0 = mtof(fold(sm(x.P, 0, 3), 48, 59)); sweep(x.E, x.t, x.out, { f0, f1: f0 * 2, dur: 1.5, g: 0.3, atk: 0.6, rel: 0.25 }); grain(x.E, x.t, x.out, { f: 250, f1: 2200, q: 0.8, dur: 1.5, g: 0.22, atk: 0.9, rel: 0.2, off: x.r() }); return 1.5; } },
  warpin:   { label: "Warp in", bus: "world", cls: "gesture", pri: 3, gain: -15.5, cooldown: 3, variants: 1, cents: 0, db: 0, again: [0, 0, 0], quant: "now", duck: 2, est: "under 0.1 / min", busy: 0,
    play: (x) => { const f0 = mtof(fold(sm(x.Q, 0, 3), 48, 59)); sweep(x.E, x.t, x.out, { f0: f0 * 2, f1: f0, dur: 1.5, g: 0.3, atk: 0.15, rel: 0.9 }); grain(x.E, x.t, x.out, { f: 2200, f1: 250, q: 0.8, dur: 1.5, g: 0.22, atk: 0.15, rel: 0.9, off: x.r() }); return 1.5; } },
  mine:     { label: "Mine", bus: "world", cls: "tick", pri: 1, gain: 11.5, cooldown: 0.05, variants: 4, cents: 40, db: 1.5, again: [5, 1.5, 6], quant: "eighth", est: "30 / min while scooping (one unit each 2 s), with the item's tone", busy: 10,
    play: (x) => { voice(x.E, "perc", 2, x.t, 0.03, 0.5, lpTo(x.E, x.out, 1500), 0, { rate: [1.3, 1.36, 1.42, 1.33][x.v] * x.rate, rel: 0.06 }); return 0.12; } },
  pickup:   { label: "Pickup", bus: "world", cls: "tick", pri: 1, gain: -6.5, cooldown: 0.05, variants: 2, cents: 40, db: 1.5, again: [6, 1.5, 6], quant: "eighth", est: "15 to 35 / min while the figure collects", busy: 15,
    play: (x) => { voice(x.E, "perc", 3 + x.v, x.t, 0.04, 0.45, x.out, -0.1, { rate: 1.1 * x.rate, rel: 0.06 }); return 0.12; } },
  drop:     { label: "Drop", bus: "world", cls: "tick", pri: 1, gain: -9, cooldown: 0.05, variants: 3, cents: 40, db: 1.5, again: [6, 1.5, 6], quant: "eighth", est: "15 to 35 / min while the figure collects", busy: 15,
    play: (x) => { voice(x.E, "perc", 0, x.t, 0.05, 0.5, lpTo(x.E, x.out, 500), 0.1, { rate: [1.5, 1.62, 1.4][x.v] * x.rate, rel: 0.1 }); return 0.18; } },
  rock:     { label: "Rock", bus: "world", cls: "tick", pri: 1, gain: -13, cooldown: 0.05, variants: 3, cents: 8, db: 1.5, again: [6, 1.5, 6], quant: "eighth", est: "15 to 35 / min while the figure collects; one for each rock cleared", busy: 15,
    play: (x) => { voice(x.E, "perc", 0, x.t, 0.06, 0.6, lpTo(x.E, x.out, 800), -0.1, { rate: [1.0, 0.92, 1.08][x.v], rel: 0.1 }); grain(x.E, x.t, x.out, { f: [2600, 2200, 3000][x.v], q: 1.4, dur: 0.02, g: 0.16, off: x.r() });
      voice(x.E, "marimba", fold(sm(x.P, [0, 4, 0][x.v], 2), 43, 54) + x.cents / 100, x.t, 0.06, 0.3, x.out, -0.1, { rel: 0.12 }); return 0.25; } },
  scrap:    { label: "Scrap", bus: "world", cls: "tick", pri: 2, gain: -10.5, cooldown: 0.12, variants: 3, cents: 50, db: 1, again: [1.5, 2, 8], quant: "now", est: "0 to 10 / min; 5 / s when a line of pieces is deleted", busy: 3,
    play: (x) => { const f = [1700, 2100, 1400][x.v] * x.rate; voice(x.E, "perc", 1, x.t, 0.05, 0.5, lpTo(x.E, x.out, 900), 0, { rate: [0.9, 0.84, 0.96][x.v] * x.rate, rel: 0.1 }); grain(x.E, x.t + 0.015, x.out, { f, f1: f * 0.2, q: 1.1, dur: 0.16, g: 0.32, atk: 0.012, off: x.r() }); return 0.26; } },
  weld:     { label: "Weld", bus: "world", cls: "tick", pri: 1, gain: -12, cooldown: 0.05, variants: 2, cents: 6, db: 1, again: [2.5, 1.5, 6], quant: "eighth", est: "5 to 20 / min while building; one a state at most", busy: 12,
    play: (x) => { const k = [2, 4, 7, 4][x.n % 4]; voice(x.E, "marimba", chordMidi(x, k, 55, 66) + x.cents / 100, x.t, 0.12, 0.5, x.out, [-0.15, 0.15][x.v], { rel: 0.25 }); grain(x.E, x.t, x.out, { f: 3400, q: 2, dur: 0.015, g: 0.06, off: x.r() }); return 0.45; } },
  break:    { label: "Break", bus: "world", cls: "tick", pri: 2, gain: -14.5, cooldown: 0.5, variants: 2, cents: 60, db: 1, again: [4, 3, 9], quant: "eighth", est: "0 to 2 / min on a hazard", busy: 1,
    play: (x) => { voice(x.E, "perc", 0, x.t, 0.15, 0.7, lpTo(x.E, x.out, 500), 0, { rate: [0.55, 0.5][x.v] * x.rate, rel: 0.25 }); grain(x.E, x.t, x.out, { type: "lowpass", f: 1400, f1: 250, q: 0.7, dur: 0.38, g: 0.3, atk: 0.006, off: x.r() }); return 0.5; } },
  hit:      { label: "Hit", bus: "world", cls: "tick", pri: 2, gain: -16, cooldown: 0.3, variants: 2, cents: 80, db: 1, again: [3, 3, 12], quant: "now", est: "0 today (ship.damage is never set); 1 / s on a hazard if wired to block damage", busy: 3,
    play: (x) => { const f = [120, 108][x.v] * x.rate; blip(x.E, x.t, x.out, { f, f1: f * 0.46, dur: 0.11, g: 0.7 }); if (x.n < 1) grain(x.E, x.t, x.out, { type: "lowpass", f: 900, q: 0.7, dur: 0.04, g: 0.3, off: x.r() }); return 0.15; } },
};
export const CUE_IDS = Object.keys(CUES), CUE_VOICES = 6, TICKS_PER_S = 8, SECTION_TRIM = { arrival: -3, alarm: -4 };
// The cue engine for one graph. `env` gives the song's base (song time less audio time), the piece, the piece a warp is going
// to, the section at an audio time and whether the song has led out. Every decision is made on the time the cue is asked for, so
// a list of times can be scheduled ahead (the burst, the offline renders) and gives the same result as playing it live.
export function makeCues(E, env) {
  const ctx = E.ctx, r = mulberry(hash32("cues")), st = {}, C = { voices: [], ticks: [], last: null, lastLoud: -Infinity, loops: {}, counts: { asked: 0, played: 0, dropped: 0 } };
  if (!E.noise) { const n = 2 * ctx.sampleRate, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), q = mulberry(23); for (let i = 0; i < n; i++) d[i] = q() * 2 - 1; E.noise = buf; }
  const eighthAfter = (P, t) => Math.ceil((env.base() + t + 0.02) / P.eighth - 1e-9) * P.eighth - env.base();
  C.state = (id) => st[id] ??= { last: -Infinity, n: 0, bag: [], v: -1, asked: 0, played: 0, dropped: 0 };
  C.fire = (id, { at = null, level = 1, pan = 0 } = {}) => {
    const spec = CUES[id]; if (!spec || spec.cls === "loop") return null;
    const s = C.state(id), now = at ?? ctx.currentTime + 0.005, P = env.piece(), t = spec.quant === "eighth" ? eighthAfter(P, now) : now;
    const res = { id, asked: now, at: t, wait: t - now, played: false, reason: null };
    s.asked++; C.counts.asked++; C.last = res;
    const drop = (why) => { res.reason = why; s.dropped++; C.counts.dropped++; return res; };
    if (t - s.last < spec.cooldown - 1e-6) return drop(spec.quant === "eighth" && t - s.last < 1e-6 ? "SAME EIGHTH" : "COOLDOWN");
    if (spec.mask && t - C.lastLoud < spec.mask) return drop("MASKED BY A LOUDER CUE");
    if (spec.cls === "tick" && spec.bus === "world" && env.away?.()) return drop("THE SONG HAS LED OUT");
    C.ticks = C.ticks.filter((x) => x > t - 1);
    if (spec.pri === 1 && C.ticks.length >= TICKS_PER_S) return drop("TICK BUDGET");
    // Voices: a cue's own oldest goes first; past the total, the oldest of the lowest priority at or under this one's.
    C.voices = C.voices.filter((v) => v.end > t);
    const steal = (v) => { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.012); C.voices.splice(C.voices.indexOf(v), 1); res.stole = v.id; };
    const group = spec.group ?? id, own = C.voices.filter((v) => v.group === group);
    if (own.length >= (spec.voices ?? 2)) steal(own[0]);
    else if (C.voices.length >= CUE_VOICES) { const c = C.voices.filter((v) => v.pri <= spec.pri).sort((a, b) => a.pri - b.pri || a.t - b.t)[0]; if (!c) return drop("NO VOICE FREE"); steal(c); }
    s.n = t - s.last < spec.again[0] ? s.n + 1 : 0;
    if (!s.bag.length) { s.bag = Array.from({ length: spec.variants }, (_, i) => i); for (let i = s.bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]; } if (spec.variants > 1 && s.bag[s.bag.length - 1] === s.v) s.bag.unshift(s.bag.pop()); }
    const v = s.bag.pop(), cents = (r() * 2 - 1) * spec.cents, db = (r() * 2 - 1) * spec.db, againDb = -Math.min(spec.again[2], spec.again[1] * s.n);
    const secDb = spec.pri === 1 ? SECTION_TRIM[env.section(t)] ?? 0 : 0;
    const g = ctx.createGain(); g.gain.value = dbg(spec.gain + db + againDb + secDb) * level;
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(E[spec.bus]); } else g.connect(E[spec.bus]);
    const dur = spec.play({ E, P, Q: env.target?.() ?? P, t, out: g, v, n: s.n, c: chordAt(P, Math.floor((env.base() + t) / P.bar + 1e-9)).deg, cents, rate: 2 ** (cents / 1200), r });
    C.voices.push({ id, group, pri: spec.pri, t, end: t + dur, g });
    if (spec.duck) { const d = E.cueDuck.gain; d.setTargetAtTime(dbg(-spec.duck), t, 0.015); d.setTargetAtTime(1, t + 0.2, 0.25); }
    if (spec.pri >= 2) C.lastLoud = t; if (spec.pri === 1) C.ticks.push(t);
    s.last = t; s.v = v; s.played++; C.counts.played++;
    return Object.assign(res, { played: true, variant: v + 1, variants: spec.variants, cents, db, againDb, repeat: s.n, secDb, voices: C.voices.length, ticks: C.ticks.length });
  };
  // The loops are states, not events: one voice each, in over 150 ms and out over 400 ms, never retriggered.
  C.loop = (id, on, at = ctx.currentTime) => {
    const spec = CUES[id], L = C.loops[id]; if (!spec || spec.cls !== "loop") return;
    if (!on) { if (L) { L.g.gain.cancelScheduledValues(at); L.g.gain.setTargetAtTime(0, at, 0.13); L.src.forEach((x) => x.stop(at + 0.9)); delete C.loops[id]; } return; }
    if (L) return;
    const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), all = [src]; src.buffer = E.noise; src.loop = true; lp.type = "lowpass"; lp.Q.value = 0.7;
    g.gain.setValueAtTime(0, at); g.gain.setTargetAtTime(dbg(spec.gain), at, 0.05);
    if (id === "thrust") { lp.frequency.value = 420; src.connect(lp).connect(g); }
    // The screech (issue 187): hull on ground, noise through a narrow band near 2.4 kHz and a sawtooth squeal whose
    // pitch wobbles at 7 Hz, both chopped by a 13 Hz stutter.
    else if (id === "screech") {
      const bp = ctx.createBiquadFilter(), saw = ctx.createOscillator(), sawG = ctx.createGain(), wob = ctx.createOscillator(), wobD = ctx.createGain(), chop = ctx.createGain(), stut = ctx.createOscillator(), stutD = ctx.createGain();
      bp.type = "bandpass"; bp.frequency.value = 2400; bp.Q.value = 6;
      saw.type = "sawtooth"; saw.frequency.value = 1150; sawG.gain.value = 0.12; wob.frequency.value = 7; wobD.gain.value = 90; wob.connect(wobD).connect(saw.frequency);
      chop.gain.value = 0.7; stut.type = "square"; stut.frequency.value = 13; stutD.gain.value = 0.3; stut.connect(stutD).connect(chop.gain);
      src.connect(bp).connect(chop); saw.connect(sawG).connect(chop); chop.connect(g);
      [saw, wob, stut].forEach((o) => { o.start(at); all.push(o); });
    }
    else { lp.frequency.value = 260; const trem = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(); trem.gain.value = 0.65; lfo.frequency.value = 4; depth.gain.value = 0.35; lfo.connect(depth).connect(trem.gain); lfo.start(at); all.push(lfo); src.connect(lp).connect(trem).connect(g); }
    g.connect(E.world); src.start(at); C.loops[id] = { g, src: all };
  };
  return C;
}
