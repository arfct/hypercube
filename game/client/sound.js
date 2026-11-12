// Sound, the live side (plans 25, 66, 67): the AudioContext, the settings, the song's life on the shared clock (lead-in,
// sections, arrivals, a change of sector, the lead-out when the tab is left) and the cues. The score is music.js, the
// graph and the scheduler engine.js, the cue set cueset.js; demos/music-v2.html is the reference this was ported from.
//
// What the game feeds, through window.exoSound (main.js writes it five times a second; place() writes the sector):
//   seed, starClass, depth   the sector: tempo and theme, the mode, the root (a fifth for each lane from home)
//   warp                     the ship is in warp: the song has led out and a pivot note holds until it arrives
//   section                  still, drift, work, travel or alarm, from sectionOf (music.js has the table)
//   tier                     0 galaxy, 1 system, 2 planet, 3 base and closer: the ceiling on the layers
//   activity, progress       0 to 1: density inside a section; how far along the order's leg (travel rises with it)
//   machines, crew           running machines at the base in reach, other ships in the sector, each 0 to 3
import { piece, plan, phrase, signature, parseTune, productTune, sm, mtof, NAMES, roman, newSong, sectionAt, joinLine, layerLevel, LAYERS, mixOf, nightAmount, depthOf } from "./music.js";
import { makeEngine, loadSamples, sampleInfo, sampled, sched, voice, padNote, playSignature } from "./engine.js";
import { CUES, makeCues, dbg } from "./cueset.js";
import { galaxyOf } from "./sim/index.js";

let ctx = null, E = null, S = null, cues = null, mix = null;
let playing = false, timer = null, schedUntil = 0, pending = null, lastSection = "drift", wanted = null, systemPlace = null, leadNote = null;
const LOOKAHEAD = 0.4, TICK = 50;

// ---------- the game's inputs ----------
const X = () => window.exoSound ?? {};
const inputs = () => { const x = X(); return { tier: Math.max(0, Math.min(3, x.tier ?? 1)), act: x.activity ?? 0.5, mach: Math.min(3, x.machines ?? 0), crew: Math.min(3, x.crew ?? 0), progress: Math.max(0, Math.min(1, x.progress ?? 0)), texture: true }; };
const sectionWanted = () => X().section ?? "still";
let _piece = null;
function currentPiece() { const x = X(), seed = String(x.seed ?? "LIBRA"), cls = x.starClass ?? "G", depth = x.depth ?? 0, key = `${seed}|${cls}|${depth}`; if (!_piece || _piece.asked !== key) { _piece = piece(seed, cls, depth); _piece.asked = key; } return _piece; }
// Where the music is: the ship's sector, or the one its warp is going to, so the pivot note can lean toward the new key.
export function place(state, me) {
  if (!state?.galaxy) return;
  const g = galaxyOf(state.seed, state.galaxy.count);
  const i = me?.warp ? +me.warp.to : me?.sectorIndex ?? g.home, sec = g.sectors?.[i] ?? g.sectors?.[g.home];
  window.exoSound = { ...window.exoSound, seed: sec?.seed ?? "LIBRA", starClass: sec?.cls ?? "G", depth: depthOf(g, i), warp: !!me?.warp };
}

// ---------- the clock ----------
// Song time is Unix seconds, so every player in a sector is in the same bar; nothing wraps at midnight. A song keeps
// the offset between the wall clock and the audio clock it was started with (S.base).
const wall = () => (performance.timeOrigin + performance.now()) / 1000;
const baseNow = () => (S ? S.base : wall() - ctx.currentTime);
const horizonE = () => (S.base + Math.max(ctx.currentTime, schedUntil)) / S.P.eighth;
// A wall time (seconds, Date.now() / 1000) on the audio clock.
export function audioAt(wallSeconds) { return ctx ? ctx.currentTime + (wallSeconds - Date.now() / 1000) : 0; }
// The next eighth of the music's grid, as an audio time.
export function nextEighth() { if (!ctx) return 0; const P = S?.P ?? currentPiece(), b = baseNow(); return Math.ceil((b + ctx.currentTime + 0.02) / P.eighth) * P.eighth - b; }
// An AudioParam stopped where it is at `t`, ready for a new ramp.
function hold(param, t) { if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t); else { const v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t); } }

// ---------- settings ----------
// localStorage: exo.sound, exo.music, exo.ambience (0 to 100, default 50) and exo.distance (0 to 100, default 0).
const num = (key, d) => { const v = parseFloat(localStorage.getItem(key) ?? d); return Number.isFinite(v) ? v : d; };
export function setVolumes() {
  if (!E) return;
  const now = ctx.currentTime;
  mix = mixOf({ music: num("exo.music", 50), sound: num("exo.sound", 50), ambience: num("exo.ambience", 50), distance: num("exo.distance", 0), night: nightAmount(new Date()) });
  E.music.gain.setTargetAtTime(mix.music, now, 0.05); E.rootBus.gain.setTargetAtTime(mix.music, now, 0.05); E.cues.gain.setTargetAtTime(mix.cues, now, 0.05);
  E.tone.frequency.setTargetAtTime(mix.tone, now, 0.3); E.rg.gain.setTargetAtTime(mix.reverb, now, 0.3);
  // Ambience: the bed (drone, air, glass) and the pads, under the music's level.
  E.L.bed.mute.gain.setTargetAtTime(mix.ambience, now, 0.1); E.L.harmony.mute.gain.setTargetAtTime(mix.ambience, now, 0.1);
}

// ---------- start ----------
export async function unlockAudio() {
  if (ctx) { if (ctx.state !== "running" && !away()) ctx.resume(); return ctx.state === "running"; }
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
  if (navigator.audioSession) { try { navigator.audioSession.type = localStorage.getItem("exo.silent") === "true" ? "playback" : "ambient"; } catch {} }
  E = makeEngine(ctx, true); cues = makeCues(E, cueEnv); setVolumes();
  // A context interrupted from outside the page (a call, a lid) is treated as leaving the tab: lead in again when it runs.
  let interrupted = false;
  ctx.onstatechange = () => { if (ctx.state === "interrupted") interrupted = true; else if (ctx.state === "running" && interrupted) { interrupted = false; if (playing && !wrapState) beginSong(); } };
  // Read-only state for scripts (shot.mjs reads it through the page).
  Object.defineProperty(window, "exoAudio", { configurable: true, get: telemetry });
  window.addEventListener("storage", (e) => { if (e.key?.startsWith("exo.")) setVolumes(); });
  setInterval(setVolumes, 60000);          // the night mix follows the device's clock
  await ctx.resume();
  // The game plays from here on stand-ins; the sampled voices take over as their files arrive.
  loadSamples(ctx).catch(() => {});
  return true;
}
export function setPlaying(on) {
  if (!ctx) return;
  playing = on;
  if (on) { clearWrap(); setVolumes(); beginSong(); return; }
  clearInterval(timer); timer = null; clearWrap(); const now = ctx.currentTime;
  for (const g of [E.songGate.gain, E.bedGate.gain, ...E.pads.map((p) => p.g.gain)]) { g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.35); }
  S = null; pending = null;
}

// ---------- the song ----------
// The lead-in: the bed rises at once with a held fifth, and the song joins the shared clock on a line (the next phrase
// line when that is under two bars away, otherwise the next bar line). On the first start and on every return.
function beginSong(after = 0) {
  const P = currentPiece(), now = ctx.currentTime, t0 = Math.max(now + 0.05, after), base = wall() - now;
  const joinE = joinLine(P, base + t0), joinA = joinE * P.eighth - base, sec = sectionWanted();
  // Nothing from before the lead-out comes back: the layers get new entries, and the old drone and lead-in note fade.
  E.freshVoices();
  for (const d of [...E.drones, leadNote]) if (d) { d.env.gain.cancelScheduledValues(now); d.env.gain.setTargetAtTime(0, now, 0.2); d.stop?.(now + 2); }
  E.drones = [];
  S = newSong(P, base, joinE, sec, inputs()); S.bedFrom = t0; schedUntil = t0; pending = null; lastSection = wanted = sec;
  hold(E.away.gain, now); E.away.gain.setTargetAtTime(1, t0, 0.15);
  E.bedGate.gain.cancelScheduledValues(t0); E.bedGate.gain.setTargetAtTime(1, t0, Math.max(0.3, (joinA - t0) / 3));
  E.songGate.gain.cancelScheduledValues(t0); E.songGate.gain.setValueAtTime(0, t0); E.songGate.gain.setValueAtTime(1, Math.max(t0, joinA - 0.01));
  E.pads.forEach((p) => { p.g.gain.cancelScheduledValues(t0); p.g.gain.setValueAtTime(0, t0); });
  leadNote = padNote(E, sm(P, 4, 3), t0, Math.max(0.5, joinA - t0 - 1), 0.03, E.L.bed.in, false);
  if (X().warp) leaveKey(P);              // back in the tab mid-warp: the pivot holds until the ship arrives
  if (!timer) timer = setInterval(tick, TICK); tick();
}
function tick() {
  if (!S || !playing || wrapState || ctx.state !== "running") return;
  const now = ctx.currentTime, x = X();
  if (S.next && Math.max(schedUntil, now) >= S.next.outA) { S = S.next.song; pending = null; }
  if (!S.next) {
    const Q = currentPiece();
    if (!S.warp && (x.warp || Q.key !== S.P.key)) leaveKey(Q);
    if (S.warp && !x.warp) joinKey(Q);
  }
  followSection();
  const from = Math.max(schedUntil, now), to = now + LOOKAHEAD; if (to <= from) return;
  sched(E, S, from, to, inputs()); schedUntil = to;
}

// ---------- sections ----------
// A change of section lands on a line. Alarm lands on the next beat; anything else on the next phrase line when that is
// under two bars away, otherwise on the next bar line; a section holds eight bars before the next change, alarm excepted.
function requestSection(sec) {
  if (!S || !playing || wrapState || S.stopE != null) return;
  const eH = horizonE() + 0.5; S.timeline = S.timeline.filter((x) => x.e <= eH); S.revert = null;
  const cur = sectionAt(S, eH);
  if (sec === cur.sec) { pending = null; return; }
  let e, kind;
  if (sec === "alarm") { e = Math.ceil(eH / 2) * 2; kind = "beat"; }
  else {
    const ph = Math.ceil(eH / 32) * 32, br = Math.ceil(eH / 8) * 8;
    if (ph - eH < 16 || cur.sec === "alarm") { e = ph; kind = "phrase line"; } else { e = br; kind = "bar line"; }
    if (cur.sec !== "alarm" && cur.e > -Infinity && e < cur.e + 64) { e = Math.ceil((cur.e + 64) / 8) * 8; kind = "bar line, after the 8-bar hold"; }
  }
  S.timeline.push({ e, sec }); pending = { sec, e, kind };
  // Arrival lasts a period and then gives way to the section the game's state asks for.
  if (sec === "arrival") { const rv = { e: Math.ceil((e + 128) / 32) * 32, sec: lastSection }; S.timeline.push(rv); S.revert = rv; }
  else lastSection = sec;
}
// The section the game asks for (window.exoSound.section) is followed here. During an arrival it only changes what the
// arrival gives way to; alarm is the exception and cuts in.
function followSection() {
  const want = sectionWanted();
  if (S.revert && (S.base + ctx.currentTime) / S.P.eighth >= S.revert.e) S.revert = null;
  if (want === wanted || S.stopE != null) return;
  wanted = want;
  if (S.revert && want !== "alarm") { S.revert.sec = want; lastSection = want; return; }
  requestSection(want);
}

// ---------- arrivals ----------
// A place's bells on the next beat (its owner's ABC tune when the base has one), then the arrival section for a period.
// A system's bells wait for the new key: after a warp they ring as the new piece joins (joinKey).
export async function arrive(kind, place, tune = null) {
  if (!ctx || !playing || !S || wrapState || ctx.state !== "running") return null;
  if (kind === "system" && !S.next && (S.warp || currentPiece().key !== S.P.key)) { systemPlace = place; return null; }
  const P = S.P; let sig;
  try { sig = tune ? parseTune(tune, P) : signature(P, kind, place); } catch { sig = signature(P, kind, place); }
  requestSection("arrival");
  const beat = 2 * P.eighth, at = Math.ceil((S.base + ctx.currentTime + 0.4) / beat) * beat - S.base;
  playSignature(E, P, sig, at);
  return at;
}

// ---------- a change of sector ----------
// Leaving: the song leads out on its next bar line and the drone moves to a pitch both keys share (the new root when
// the old scale has it, otherwise the new fifth), held alone for as long as the warp lasts.
function leaveKey(Q) {
  const old = S, P = old.P, outE = (Math.floor((horizonE() + 2) / 8) + 1) * 8, outA = outE * P.eighth - old.base;
  old.stopE = outE; old.bedFrom = Infinity;
  const scale = P.mode.map((x) => (P.root + x) % 12), pivot = Q.key === P.key ? P.root : scale.includes(Q.root) ? Q.root : (Q.root + 7) % 12;
  for (const d of E.drones) { d.env.gain.cancelScheduledValues(outA); d.env.gain.setTargetAtTime(0, outA, 0.8); }
  const note = padNote(E, 36 + pivot, Math.max(ctx.currentTime, outA - 1), 1800, 0.016, E.droneLp, true);
  E.songGate.gain.setTargetAtTime(0, outA, 0.6); E.pads.forEach((p) => p.g.gain.setTargetAtTime(0, outA, 0.7));
  old.warp = { outA, pivot, note };
}
// Arriving: the new piece joins on its own line, no sooner than the warp-in cue's 1.5 s and the lead-out's ring, with
// the system's bells and, from the system tier in, the arrival section.
function joinKey(Q) {
  const old = S, P = old.P, w = old.warp, now = ctx.currentTime;
  const inE = joinLine(Q, old.base + Math.max(now + 1.5, w.outA + Math.max(1.5 * P.bar, 5))), inA = inE * Q.eighth - old.base;
  w.note.env.gain.cancelScheduledValues(inA); w.note.env.gain.setTargetAtTime(0, inA + Q.bar, 1.5); w.note.stop(inA + Q.bar + 10);
  E.songGate.gain.setValueAtTime(1, inA - 0.01);
  const inp = inputs(), after = sectionWanted(), song = newSong(Q, old.base, inE, inp.tier >= 1 ? "arrival" : after, inp);
  song.bedFrom = inA;
  if (inp.tier >= 1) { const rv = { e: Math.ceil((inE + 128) / 32) * 32, sec: after }; song.timeline.push(rv); song.revert = rv; }
  lastSection = wanted = after;
  playSignature(E, Q, signature(Q, "system", systemPlace ?? Q.seed), inA); systemPlace = null;
  old.next = { song, outA: w.outA, inA, pivot: w.pivot };
}

// ---------- leaving the tab: the lead-out, in under a second ----------
// Away is a hidden tab or a window without focus. The notes stop at once (nothing more is scheduled), the music closes
// in about 150 ms under one soft note on the root that is gone within half a second, and the context suspends when that
// note ends: about 0.5 s after the event, 1.0 s at the latest. Coming back resumes and leads in on the shared clock.
const WRAP = { CLOSE: 0.05, ROOT: 0.45, SUSPEND_MS: 520 };
let wrapState = null;      // { at (audio time), t0 (performance.now), timer, suspendedMs }
const away = () => document.hidden || !document.hasFocus();
function clearWrap() { if (wrapState?.timer) clearTimeout(wrapState.timer); wrapState = null; }
function wrapSong() {
  if (!playing || wrapState || !S) return;
  const now = ctx.currentTime, t0 = performance.now(), P = S.P;
  clearInterval(timer); timer = null;
  hold(E.away.gain, now); E.away.gain.setTargetAtTime(0, now, WRAP.CLOSE);
  // The gates close with it, so the return's lead-in starts from silence.
  for (const g of [E.songGate.gain, E.bedGate.gain]) { g.cancelScheduledValues(now); g.setTargetAtTime(0, now, WRAP.CLOSE); }
  for (const id of Object.keys(cues.loops)) cues.loop(id, false, now);
  // The soft root: the pad's wave, two oscillators, in over 40 ms and out by 0.45 s.
  const f = mtof(sm(P, 0, 3)), env = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = f * 1.6; lp.Q.value = 0.7;
  env.gain.setValueAtTime(0, now); env.gain.linearRampToValueAtTime(0.04, now + 0.04); env.gain.setTargetAtTime(0, now + 0.08, 0.09); env.gain.setValueAtTime(0, now + WRAP.ROOT);
  const oscs = [-5, 5].map((c) => { const o = ctx.createOscillator(); o.setPeriodicWave(E.waves.pad); o.frequency.value = f; o.detune.value = c; o.connect(lp); o.start(now); o.stop(now + WRAP.ROOT + 0.01); return o; });
  lp.connect(env).connect(E.rootBus);
  const w = wrapState = { at: now, t0, timer: null, suspendedMs: null };
  // Suspend when the root has ended. The oscillator's own `ended` comes from the audio thread, so a hidden tab's slowed
  // timers cannot delay it; the timer is the second line.
  const done = () => { for (const n of [...oscs, lp, env]) { try { n.disconnect(); } catch {} } if (wrapState !== w || w.suspendedMs != null || !away()) return; clearTimeout(w.timer); ctx.suspend().then(() => { w.suspendedMs = performance.now() - t0; }); };
  oscs[0].onended = done; w.timer = setTimeout(done, WRAP.SUSPEND_MS);
}
function unwrapSong() {
  clearWrap();
  (ctx.state === "running" ? Promise.resolve() : ctx.resume()).then(() => { if (playing && !wrapState) beginSong(); });
}
export function handleVisibility() {
  if (!ctx) return;
  if (!playing) { if (away()) ctx.suspend(); else ctx.resume(); return; }
  if (away()) wrapSong(); else if (wrapState) unwrapSong();
}

// ---------- cues ----------
const cueEnv = { base: baseNow, piece: () => S?.P ?? currentPiece(), target: () => currentPiece(), away: () => !!wrapState,
  section: (t) => (S ? sectionAt(S, Math.floor((S.base + t) / S.P.eighth)).sec : sectionWanted()) };
// A cue by id (cueset.js has the 27). `when` is an audio time, or null for now; the cue's own row says whether it then
// waits for the next eighth, so callers pass null. pan and level are for another player's cues.
export function cue(id, when = null, { pan = 0, level = 1 } = {}) {
  if (!cues || ctx.state !== "running" || !CUES[id] || CUES[id].cls === "loop") return null;
  if (num("exo.sound", 50) <= 0) return null;
  // A toast usually comes with the accept or refuse of what it reports: it yields to one fired in the same turn.
  if (id === "toast" && when == null) { setTimeout(() => { if (ctx.state === "running" && ctx.currentTime - cues.lastLoud > 0.08) cues.fire("toast", { pan, level }); }, 0); return null; }
  const r = cues.fire(id, { at: when, pan, level });
  // The arrive cue is the pickup to the arrival section, which lands on its line.
  if (r?.played && id === "arrive" && level === 1) requestSection("arrival");
  return r;
}
// The two held cues, thrust and drive: states, not events. Safe to call every frame.
export function loop(id, on) {
  if (!cues || CUES[id]?.cls !== "loop") return;
  const want = !!on && ctx.state === "running" && !wrapState && num("exo.sound", 50) > 0;
  if (!!cues.loops[id] !== want) cues.loop(id, want);
}
// A material tone (plan 25's products): an item mined or made, its tone pair (music.js, productTune), panned and scaled
// for another player's base. at: the wall time (seconds) the block pulses, from pulse.js's scheduler, so tone and pulse
// share one instant; without it, the next eighth, where the world's ticks land. It is an event sound: its level is the
// Sound slider's and it does not wait for the song. The same item twice on one eighth is one sound, and an item that
// repeats inside AGAIN[0] seconds steps down AGAIN[1] dB a time to AGAIN[2], as a tick does.
const AGAIN = [12, 2, 8], made = { asked: 0, played: 0, dropped: 0, last: null }, madeBy = new Map();
export function product(item, stage = "material", { pan = 0, level = 1, at = null } = {}) {
  made.asked++;
  const drop = (reason) => { made.dropped++; made.last = { item, stage, played: false, reason }; return made.last; };
  if (!ctx) return drop("NO CONTEXT");
  if (ctx.state !== "running") return drop("CONTEXT " + ctx.state.toUpperCase());
  if (wrapState) return drop("THE SONG HAS LED OUT");
  if (num("exo.sound", 50) <= 0) return drop("SOUND AT 0");
  const P = S?.P ?? currentPiece(), when = Math.max(ctx.currentTime, at == null ? nextEighth() : audioAt(at)), tune = productTune(P, item, stage);
  const s = madeBy.get(item) ?? { last: -Infinity, n: 0 };
  if (when - s.last < P.eighth - 0.01) return drop("SAME EIGHTH");
  s.n = when - s.last < AGAIN[0] ? s.n + 1 : 0; s.last = when; madeBy.set(item, s);
  const againDb = -Math.min(AGAIN[2], AGAIN[1] * s.n), g = tune.gain * level * dbg(againDb);
  for (const n of tune.notes) voice(E, tune.inst, n.midi, when + n.t, n.dur, g, E.products, pan);
  made.played++; made.last = { item, stage, played: true, inst: tune.inst, midi: tune.notes.map((n) => n.midi), wait: +(when - ctx.currentTime).toFixed(3), level, againDb };
  return made.last;
}

// ---------- telemetry (window.exoAudio) ----------
function telemetry() {
  const P = S?.P ?? currentPiece(), s = ctx && S ? S.base + ctx.currentTime : Date.now() / 1000, e = s / P.eighth, bar = Math.floor(e / 8), per = Math.floor(bar / 16), k = Math.floor((bar - per * 16) / 4), pl = plan(P, per), c = pl.chords[k];
  const t = { state: ctx.state, playing, key: `${NAMES[P.root]} ${P.modeName}`, tempo: P.tempo, seed: P.seed, cls: P.cls, depth: P.depth, songTime: s, bar, beat: Math.floor((((e % 8) + 8) % 8) / 2) + 1, period: per, phrase: k + 1, chord: roman(P, c.deg), chords: pl.chords.map((x) => roman(P, x.deg)),
    samples: sampleInfo.notes, sampleState: sampleInfo.state, sampled: sampled(), input: X(), mix, schedUntil, schedFrom: schedUntil,
    params: E && { music: E.music.gain.value, tone: E.tone.frequency.value, reverb: E.rg.gain.value, cues: E.cues.gain.value, away: E.away.gain.value, songGate: E.songGate.gain.value, bedGate: E.bedGate.gain.value },
    wrap: wrapState ? { at: wrapState.at, suspendedMs: wrapState.suspendedMs } : null, nodes: E?.nodes, voices: E?.voices,
    cues: cues && { ...cues.counts, last: cues.last && { id: cues.last.id, played: cues.last.played, reason: cues.last.reason, wait: cues.last.wait }, loops: Object.keys(cues.loops) },
    products: { ...made }, cue, loop, arrive, product, wrapSong, unwrapSong, handleVisibility };
  if (S && ctx) {
    const sec = sectionAt(S, Math.floor(e)).sec, st = S.st;
    Object.assign(t, { section: sec, wanted, tier: st.inp.tier, join: { e: S.joinE, bar: S.joinE / 8, onPhraseLine: S.joinE % 32 === 0, onBarLine: S.joinE % 8 === 0, at: S.joinE * P.eighth, in: +Math.max(0, S.joinE * P.eighth - s).toFixed(2) },
      pending: pending && pending.e > e ? { section: pending.sec, in: +(pending.e * P.eighth - s).toFixed(1), on: pending.kind } : null, sectionChanges: st.changes,
      layers: LAYERS.filter((n) => n === "events" || layerLevel(n, sec, st.inp.tier) > 0), lineSounding: st.lon && sec !== "alarm", phraseOp: st.lon ? phrase(P, Math.floor(bar / 4)).op : null,
      warp: S.warp ? { pivot: NAMES[S.warp.pivot], leadOut: +(S.warp.outA - ctx.currentTime).toFixed(1), joins: S.next ? +(S.next.inA - ctx.currentTime).toFixed(1) : null, to: S.next ? `${NAMES[S.next.song.P.root]} ${S.next.song.P.modeName}` : null } : null,
      driftMs: Math.round((wall() - (S.base + ctx.currentTime)) * 1000) });
  }
  return t;
}

export { signature, parseTune };
