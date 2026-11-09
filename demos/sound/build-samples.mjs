// Cuts the demo's sample set from the Versilian Community Sample Library (CC0, github.com/sgossner/VCSL):
// a few notes per instrument, trimmed, faded and encoded to Opus (.webm) and AAC (.m4a), with a
// manifest the page reads. Run: node demos/sound/build-samples.mjs  (needs ffmpeg on PATH or FFMPEG set)
// Plan 25: a change of instrument is a change of the list below.
import { mkdirSync, writeFileSync, existsSync, statSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "samples");
const RAW = "https://raw.githubusercontent.com/sgossner/VCSL/master/";
const FFMPEG = process.env.FFMPEG || "ffmpeg";

// instrument -> { dir, files: { note: filename }, seconds (trim), gain (dB) }
const SET = {
  piano: { dir: "Chordophones/Zithers/Grand Piano, Steinway B/Sus", seconds: 7, gain: 0,
    files: Object.fromEntries(["C2", "E2", "G#2", "C3", "E3", "G#3", "C4", "E4", "G#4", "C5", "E5", "G#5", "C6"].map((n) => [n, `JHPiano_Sus_Close_${n}_vl2_rr1.wav`])) },
  marimba: { dir: "Idiophones/Struck Idiophones/Marimba", seconds: 3, gain: -3,
    files: { C2: "Marimba_hit_Outrigger_C2_med_01.wav", G2: "Marimba_hit_Outrigger_G2_med_01.wav", F3: "Marimba_hit_Outrigger_F3_med_01.wav", C4: "Marimba_hit_Outrigger_C4_med_01.wav", G4: "Marimba_hit_Outrigger_G4_med_01.wav", F5: "Marimba_hit_Outrigger_F5_med_01.wav", C6: "Marimba_hit_Outrigger_C6_med_01.wav" } },
  vibes: { dir: "Idiophones/Struck Idiophones/Vibraphone/Soft Mallets", seconds: 5, gain: -2,
    files: { F2: "Vibes_soft_F2_v1_rr1_Main.wav", A2: "Vibes_soft_A2_v1_rr1_Main.wav", C3: "Vibes_soft_C3_v1_rr2_Main.wav", E3: "Vibes_soft_E3_v1_rr2_Main.wav", G3: "Vibes_soft_G3_v1_rr1_Main.wav", B3: "Vibes_soft_B3_v1_rr1_Main.wav", D4: "Vibes_soft_D4_v1_rr1_Main.wav", F4: "Vibes_soft_F4_v1_rr1_Main.wav", A4: "Vibes_soft_A4_v1_rr1_Main.wav", C5: "Vibes_soft_C5_v1_rr1_Main.wav", E5: "Vibes_soft_E5_v1_rr1_Main.wav" } },
  organ: { dir: "Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet", seconds: 6, gain: -4, loop: true,
    files: Object.fromEntries(["C2", "D#2", "F#2", "A2", "C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5"].map((n) => [n, `NT5_Man3Quiet_${n}_rr1.wav`])) },
  glass: { dir: "Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow", seconds: 8, gain: -6, loop: true,
    files: { "D#4": "glass1_D#4_Slow_1_Main.wav", "F#4": "glass2_F#4_Slow_1_Main.wav", "A#4": "glass3_A#4_Slow_1_Main.wav", D5: "glass4_D5_Slow_2_Main.wav" } },
  glock: { dir: "Idiophones/Struck Idiophones/Glockenspiel", seconds: 4, gain: -8,
    files: { G4: "glock_soft_G4_01.wav", C5: "glock_soft_C5_02.wav", G5: "glock_soft_G5_01.wav", C6: "glock_soft_C6_01.wav", G6: "glock_soft_G6_01.wav", C7: "glock_soft_C7_03.wav" } },
  // Arrival signatures (plan 25, Arrivals): tubular bells for a system, hand chimes for a base.
  bells: { dir: "Idiophones/Struck Idiophones/Tubular Bells 2", seconds: 8, gain: -6,
    files: { C4: "TB_hit_C4_v2_1.wav", D4: "TB_hit_D4_v2_1.wav", E4: "TB_hit_E4_v2_1.wav", F4: "TB_hit_F4_v2_2.wav", G4: "TB_hit_G4_v2_1.wav", A4: "TB_hit_A4_v2_1.wav", B4: "TB_hit_B4_v2_1.wav", C5: "TB_hit_C5_v2_1.wav", D5: "TB_hit_D5_v2_2.wav", E5: "TB_hit_E5_v2_1.wav", F5: "TB_hit_F5_v2_2.wav" } },
  chimes: { dir: "Idiophones/Struck Idiophones/Hand Chimes", seconds: 6, gain: -6,
    files: { C4: "sus_C4_r01_main.wav", E4: "sus_E4_r01_main.wav", "G#4": "sus_G#4_r01_main.wav", C5: "sus_C5_r01_main.wav", E5: "sus_E5_r01_main.wav", "G#5": "sus_G#5_r01_main.wav", C6: "sus_C6_r01_main.wav" } },
};

const NOTE = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const midi = (name) => { const m = /^([A-G]#?)(-?\d)$/.exec(name); return 12 * (+m[2] + 1) + NOTE[m[1]]; };

mkdirSync(OUT, { recursive: true });
const manifest = {};
let total = 0;
for (const [inst, spec] of Object.entries(SET)) {
  mkdirSync(join(OUT, inst), { recursive: true });
  manifest[inst] = { loop: !!spec.loop, notes: {} };
  for (const [note, file] of Object.entries(spec.files)) {
    const url = RAW + encodeURI(`${spec.dir}/${file}`).replace(/#/g, "%23").replace(/,/g, "%2C");
    const wav = join(OUT, inst, `${note}.wav`);
    if (!existsSync(wav)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      writeFileSync(wav, Buffer.from(await res.arrayBuffer()));
    }
    // VCSL wavs are recorded at very different levels (the marimba's C4 peaks at -30 dBFS), so each note is peak-normalized
    // to -3 dBFS first and the instrument's gain is a balance on top of that.
    const det = spawnSync(FFMPEG, ["-hide_banner", "-i", wav, "-af", `atrim=0:${spec.seconds},volumedetect`, "-f", "null", "-"]).stderr.toString();
    const peak = +(/max_volume:\s*(-?[\d.]+) dB/.exec(det)?.[1] ?? 0);
    const fade = spec.loop ? 0.5 : 0.8;
    const af = `atrim=0:${spec.seconds},afade=t=out:st=${spec.seconds - fade}:d=${fade},volume=${(-3 - peak + spec.gain).toFixed(2)}dB,aresample=48000`;
    for (const [ext, args] of [["webm", ["-c:a", "libopus", "-b:a", "48k", "-vbr", "on"]], ["m4a", ["-c:a", "aac", "-b:a", "64k"]]]) {
      const out = join(OUT, inst, `${note}.${ext}`);
      execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-af", af, ...args, out]);
      total += statSync(out).size;
    }
    manifest[inst].notes[note] = midi(note);
  }
  console.log(inst, Object.keys(spec.files).length, "notes");
}
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(`encoded ${(total / 1024).toFixed(0)} KB (both codecs)`);
