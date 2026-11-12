// Cuts the demo's sample set from the Versilian Community Sample Library (CC0, github.com/sgossner/VCSL):
// a few notes per instrument, trimmed, faded and encoded to Opus (.webm) and AAC (.m4a), with a
// manifest the page reads. Run: node demos/sound/build-samples.mjs  (needs ffmpeg on PATH or FFMPEG set)
// Plan 25: a change of instrument is a change of the list below.
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "samples");
const RAW = "https://raw.githubusercontent.com/sgossner/VCSL/master/";
const VSCO = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/";
const FFMPEG = process.env.FFMPEG || "ffmpeg";

// instrument -> { dir, files: { note: filename }, seconds (trim), gain (dB) }
const SET = {
  marimba: { dir: "Idiophones/Struck Idiophones/Marimba", seconds: 3, gain: -3,
    files: { C2: "Marimba_hit_Outrigger_C2_med_01.wav", G2: "Marimba_hit_Outrigger_G2_med_01.wav", F3: "Marimba_hit_Outrigger_F3_med_01.wav", C4: "Marimba_hit_Outrigger_C4_med_01.wav", G4: "Marimba_hit_Outrigger_G4_med_01.wav", F5: "Marimba_hit_Outrigger_F5_med_01.wav", C6: "Marimba_hit_Outrigger_C6_med_01.wav" } },
  vibes: { dir: "Idiophones/Struck Idiophones/Vibraphone/Soft Mallets", seconds: 5, gain: -2,
    files: { F2: "Vibes_soft_F2_v1_rr1_Main.wav", A2: "Vibes_soft_A2_v1_rr1_Main.wav", C3: "Vibes_soft_C3_v1_rr2_Main.wav", E3: "Vibes_soft_E3_v1_rr2_Main.wav", G3: "Vibes_soft_G3_v1_rr1_Main.wav", B3: "Vibes_soft_B3_v1_rr1_Main.wav", D4: "Vibes_soft_D4_v1_rr1_Main.wav", F4: "Vibes_soft_F4_v1_rr1_Main.wav", A4: "Vibes_soft_A4_v1_rr1_Main.wav", C5: "Vibes_soft_C5_v1_rr1_Main.wav", E5: "Vibes_soft_E5_v1_rr1_Main.wav" } },
  glass: { dir: "Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow", seconds: 8, gain: -6, loop: true,
    files: { "D#4": "glass1_D#4_Slow_1_Main.wav", "F#4": "glass2_F#4_Slow_1_Main.wav", "A#4": "glass3_A#4_Slow_1_Main.wav", D5: "glass4_D5_Slow_2_Main.wav" } },
  glock: { dir: "Idiophones/Struck Idiophones/Glockenspiel", seconds: 4, gain: -8,
    files: { G4: "glock_soft_G4_01.wav", C5: "glock_soft_C5_02.wav", G5: "glock_soft_G5_01.wav", C6: "glock_soft_C6_01.wav", G6: "glock_soft_G6_01.wav", C7: "glock_soft_C7_03.wav" } },
  // Arrival signatures (plan 25, Arrivals): tubular bells for a system, hand chimes for a base.
  bells: { dir: "Idiophones/Struck Idiophones/Tubular Bells 2", seconds: 8, gain: -6,
    files: { C4: "TB_hit_C4_v2_1.wav", D4: "TB_hit_D4_v2_1.wav", E4: "TB_hit_E4_v2_1.wav", F4: "TB_hit_F4_v2_2.wav", G4: "TB_hit_G4_v2_1.wav", A4: "TB_hit_A4_v2_1.wav", B4: "TB_hit_B4_v2_1.wav", C5: "TB_hit_C5_v2_1.wav", D5: "TB_hit_D5_v2_2.wav", E5: "TB_hit_E5_v2_1.wav", F5: "TB_hit_F5_v2_2.wav" } },
  chimes: { dir: "Idiophones/Struck Idiophones/Hand Chimes", seconds: 6, gain: -6,
    files: { C4: "sus_C4_r01_main.wav", E4: "sus_E4_r01_main.wav", "G#4": "sus_G#4_r01_main.wav", C5: "sus_C5_r01_main.wav", E5: "sus_E5_r01_main.wav", "G#5": "sus_G#5_r01_main.wav", C6: "sus_C6_r01_main.wav" } },
  // Music v2 (plan 66, Palette): the figure's harp and kalimba, a bowed sustain, and soft percussion.
  // Build these alone with: node demos/sound/build-samples.mjs harp kalimba viola perc
  harp: { dir: "Chordophones/Composite Chordophones/Concert Harp", seconds: 5, gain: -4, trimStart: true, fade: 1.5,
    files: { A2: "KSHarp_A2_mf1.wav", E3: "KSHarp_E3_mf1.wav", B3: "KSHarp_B3_mf1.wav", F4: "KSHarp_F4_mf1.wav", C5: "KSHarp_C5_mf1.wav", G5: "KSHarp_G5_mf1.wav" } },
  // The Tanzanian kalimba is not tuned to equal temperament and its file names are an octave under the sound, so each
  // tine carries its measured pitch (the strongest partial, to a twentieth of a semitone) and the page retunes from that.
  kalimba: { dir: "Idiophones/Plucked Idiophones/Kalimba, Tanzania", seconds: 1.8, gain: -5, trimStart: true, fade: 0.6,
    tune: { G2: 55.5, "C#3": 60.55, G3: 67.15 },
    files: { G2: "MBira3_pluck_Main_G2_k15_50_100_rr2.wav", "C#3": "MBira3_pluck_Main_C#3_k16_50_100_rr2.wav", G3: "MBira3_pluck_Main_G3_k6_50_100_rr2.wav" } },
  // VSCO 2 Community Edition (CC0, github.com/sgossner/VSCO-2-CE): the viola section's vibrato sustains, cut to a
  // three-second crossfaded loop. Its files name the octaves one below scientific pitch (its C2 is the viola's open C, C3).
  viola: { raw: VSCO, dir: "Strings/Viola Section/susvib", gain: -6, loop: true, octave: 1, xloop: { start: 1.5, len: 3, xfade: 1 },
    files: { G2: "ViolaEns_susvib_G2_v1_1.wav", D3: "ViolaEns_susvib_D3_v1_1.wav", A3: "ViolaEns_susvib_A3_v1_1.wav", E4: "ViolaEns_susvib_E4_v1_1.wav", B4: "ViolaEns_susvib_B4_v1_1.wav" } },
  perc: { dir: "", seconds: 1.5, gain: -4, trimStart: true, fade: 0.4, unpitched: true,
    files: { low: "Membranophones/Struck Membranophones/Frame Drum/HDrumL_HitMuted_v2_rr1_Sum.wav", high: "Membranophones/Struck Membranophones/Frame Drum/HDrumS_HitMuted_v2_rr1_Sum.wav", hand: "Membranophones/Struck Membranophones/Frame Drum/HDrumS_Hand_v1_rr1_Sum.wav", shakeA: "Idiophones/Struck Idiophones/Shaker, Small/Mid_ShakerLowFaster_Down_rr1.wav", shakeB: "Idiophones/Struck Idiophones/Shaker, Small/Mid_ShakerLowFaster_Up_rr1.wav" } },
};

const NOTE = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const midi = (name) => { const m = /^([A-G]#?)(-?\d)$/.exec(name); return 12 * (+m[2] + 1) + NOTE[m[1]]; };

// With instrument names as arguments only those are built and the rest of the manifest is kept, so adding a voice does not
// fetch the whole set again (the source wavs are not committed).
const only = process.argv.slice(2);
const manifestPath = join(OUT, "manifest.json");
mkdirSync(OUT, { recursive: true });
const manifest = only.length && existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
let total = 0;
for (const [inst, spec] of Object.entries(SET)) {
  if (only.length && !only.includes(inst)) continue;
  mkdirSync(join(OUT, inst), { recursive: true });
  manifest[inst] = { loop: !!spec.loop, notes: {} };
  // A seamless loop keeps a quarter second of continuous sound either side of the loop region, so the page can loop
  // between two points inside the buffer and a codec's padding at the edges does not matter.
  const lp = spec.xloop;
  if (lp) { manifest[inst].loopStart = 0.25; manifest[inst].loopEnd = 0.25 + lp.len; }
  let index = 0;
  for (const [note, file] of Object.entries(spec.files)) {
    const url = (spec.raw ?? RAW) + encodeURI(spec.dir ? `${spec.dir}/${file}` : file).replace(/#/g, "%23").replace(/,/g, "%2C");
    const wav = join(OUT, inst, `${note}.wav`);
    if (!existsSync(wav)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      writeFileSync(wav, Buffer.from(await res.arrayBuffer()));
    }
    // VCSL wavs are recorded at very different levels (the marimba's C4 peaks at -30 dBFS), so each note is peak-normalized
    // to -3 dBFS first and the instrument's gain is a balance on top of that.
    // The start is cut where the sound first comes within 36 dB of its own peak, so a quiet recording is not cut away whole.
    const whole = spawnSync(FFMPEG, ["-hide_banner", "-i", wav, "-af", "volumedetect", "-f", "null", "-"]).stderr.toString();
    const head = spec.trimStart ? `silenceremove=start_periods=1:start_threshold=${(+(/max_volume:\s*(-?[\d.]+) dB/.exec(whole)?.[1] ?? 0) - 36).toFixed(1)}dB,` : "";
    const region = lp ? `atrim=${lp.start}:${lp.start + lp.len + lp.xfade}` : `${head}atrim=0:${spec.seconds}`;
    const det = spawnSync(FFMPEG, ["-hide_banner", "-i", wav, "-af", `${region},volumedetect`, "-f", "null", "-"]).stderr.toString();
    const peak = +(/max_volume:\s*(-?[\d.]+) dB/.exec(det)?.[1] ?? 0);
    const vol = `volume=${(-3 - peak + spec.gain).toFixed(2)}dB,aresample=48000`;
    let filter;
    if (lp) {
      // The loop region is [start + xfade, start + len + xfade); its last `xfade` seconds are crossfaded into the `xfade`
      // seconds before it, so the end of the region runs on into its own start.
      const s = lp.start, x = lp.xfade, L = lp.len;
      filter = ["-filter_complex", `[0:a]atrim=${s + x - 0.25}:${s + L + x},asetpts=PTS-STARTPTS[a];[0:a]atrim=${s}:${s + x + 0.25},asetpts=PTS-STARTPTS[b];[a][b]acrossfade=d=${x}:c1=qsin:c2=qsin,${vol}`];
    } else {
      const fade = spec.fade ?? (spec.loop ? 0.5 : 0.8);
      filter = ["-af", `${head}atrim=0:${spec.seconds},afade=t=out:st=${spec.seconds - fade}:d=${fade},${vol}`];
    }
    for (const [ext, args] of [["webm", ["-c:a", "libopus", "-b:a", "48k", "-vbr", "on"]], ["m4a", ["-c:a", "aac", "-b:a", "64k"]]]) {
      const out = join(OUT, inst, `${note}.${ext}`);
      execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-i", wav, "-ac", "1", ...filter, ...args, out]);
      total += statSync(out).size;
    }
    // Unpitched sets (spec.unpitched) are numbered in order; pitched notes take their MIDI number, moved by spec.octave
    // where a library names its octaves differently.
    manifest[inst].notes[note] = spec.unpitched ? index++ : spec.tune?.[note] ?? midi(note) + 12 * (spec.octave ?? 0);
  }
  console.log(inst, Object.keys(spec.files).length, "notes");
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
console.log(`encoded ${(total / 1024).toFixed(0)} KB (both codecs)`);
