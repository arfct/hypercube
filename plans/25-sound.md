# Sound and music

Rewritten 2026-11-08: the first draft proposed synthesis only and a generic generative score. This draft fixes a theme (chip-era synthesis for the cues, minimalist ambient music from samples and synthesis), binds the two to one clock and one key, and takes its rules from measured prior art. The first draft is in git.

The game is silent. Landroid, whose look and rules the game takes, has no sound, and the page says nothing about it; [90-gaps.md](90-gaps.md) listed sound as "plan 25: a short palette in the Landroid register, or silence by choice". This plan takes the palette, in two registers that share one key and one clock:

- **Cues** in the voice of a 1989 handheld: four channels, hard duty cycles, 4-bit stepped envelopes, shift-register noise. Short, dry, immediate. Every cue repeats something the screen already shows, so the game stays playable muted.
- **Music** in the voice of the minimalists: arpeggiated cells of unequal length turning over each other, a slow harmonic cycle of three or four chords, long sampled and synthesized tones under them. Generated in the client as a pure function of the sector seed and sim time, so it is periodic, never stored, and the same for everyone in the sector at the same moment.

## Settled

- The look the sound has to match: Landroid's palette, the jgs7 consoles with their flicker, uppercase catalog lines, flat fills and 1 px lines ([AGENTS.md](../AGENTS.md), [20-style-and-rendering.md](20-style-and-rendering.md), [24-jgs-ui.md](24-jgs-ui.md)).
- The client is one browser page on every platform (plan 02), so sound is Web Audio in that page.
- The sim is a function of sim time with no new state for motion: bodies spin at a per-body rate from the seed (`pickSpin` in `game/sim/universe.ts`: a turn in 120 to 480 s, either way) and run circular orbits (plan 20); the innermost planet's year is two sim days (`game/sim/constants.ts`). The music takes the same form.
- What already exists: `demos/resources.html` plays oscillator beeps (`playBeep(freq, type, duration, gain)`). Nothing in `game/client` makes a sound.
- The demo exists: `demos/sound.html` (see `demos/README.md`) holds the chip, the cue table as programs, the score as a pure function and the sampler. Measured there: 72 sampled notes across eight instruments weigh 2.8 MB as Opus (the first draft's "under 1 MB" was wrong); all 72 decode as Opus in Chrome; `music(seed, 0, 3600, …)` is deterministic call to call and every note sits in the star's mode for the five classes tried; the music bus at its default volume renders at −28 LUFS integrated, which is a bed, not a track.
- Settings that change how the ship flies are per account; other settings stay on the device ([45-accounts.md](45-accounts.md), Proposed 4).
- Anything added pays by removing or simplifying something else (the page, section 05). Sound adds nothing to the screen beyond the Settings rows below.

## Prior art

Read for this plan; each row says what is taken and what is left.

| Source | What it does | Taken | Left |
|---|---|---|---|
| Game Boy APU (blargg's *Game Boy Sound Operation*; Pan Docs) | Two pulse channels with four duty settings (12.5, 25, 50, 75 %), a sweep unit on the first; a 32-step 4-bit wave channel; a noise channel from a 15-bit or 7-bit LFSR; 4-bit volume envelopes stepped at 64 Hz; length counters; panning hard left, centre or right | The whole cue voice: four channels, the duty set, stepped envelopes, the two noise modes, the sweep for slides, hard panning | The hardware's mixing quirks; the wave channel, which the music covers better |
| NES APU (nesdev wiki) | Two pulse, a 4-bit stepped triangle with no volume control, noise, 1-bit delta samples | The triangle as the bass voice of the Goal and Found cues | DPCM |
| Philip Glass (*Glassworks*, *Dancepieces*; the Notre Dame and Braşov analyses) | Additive process (a cell grows or shrinks by one note on repeat); cyclic rhythm, "wheels within wheels" (cells of different lengths repeated together); arpeggiated figures in eighths against triplets (3:2); a few chords in a slow cycle; the ensemble of organ, keyboards, winds | The cell structure, the 3:2, the chord cycle, the instrument set | Through-composed form, the operas' voices |
| Brian Eno, *Reflection* (2017) and *Bloom* (2008, with Peter Chilvers) | Rules with probabilities ("raise the pitch of one bell in fifty by seven semitones"), tuned over months, varied by time of day; long sampled bell tones in reverb | Rare rule-based deviations from the cycle; one rule per layer, each with a stated probability | Time of day (the game has sim time instead) |
| Endel (the Amazon Science and endel.io interviews, 2020 to 2022) | Soundscapes assembled from a pool of stems and synthesized layers; new elements only after time spent; a change of state moves the music a little, never a lot; tempo held near a resting heart rate; stability over variety | Layers that enter on dwell time, small moves on state change, a pulse near 60 to 72 | Biometrics, the wellness claims |
| Mini Metro (Rich Vreeland; the Designing Sound interview and the serialism talk) | Everything heard is a sample triggered by play, quantized to the game clock so objects share one rhythmic language; game data mapped to pitch, rhythm and duration; UI sounds from hundreds of randomized sine variations | World cues quantized to the music's grid; one key shared by cues and music | Total serialism; the per-city instrument sets |
| No Man's Sky (65daysofstatic) | A library of stems and sounds that recombine per place | Nothing new beyond Endel's rule | The band's library |
| Web Audio practice (Chris Wilson's *A tale of two clocks*; MDN's game audio and best-practice pages) | Schedule notes ahead on the audio clock from a short JavaScript timer (25 ms timer, 100 ms lookahead); suspend when hidden; on iOS, drop buffer references after use | All of it | `ScriptProcessorNode` |
| Safari's Audio Session API (MDN; WebKit bug 251532; a 2026 field test in the scoreview project) | With the default `auto`, iOS treats Web Audio as ambient and the silent switch mutes it; `navigator.audioSession.type = "playback"` ignores the switch but pauses other apps' audio; Safari 16.4 and later | The two modes as a setting | |

## One system

The rules that bind cues and music so they read as one thing:

1. **One key.** The sector's star picks the root and mode (below). Every cue is written in scale degrees and resolved against the current chord when it plays, so a Weld during the second chord of the cycle sounds the second chord's third.
2. **One clock.** The music is a function of sim time `t`. Cues caused by the player's own input play at once (feedback cannot wait); cues from the world (arrive, a drone's weld, a mine pulse, another ship) are quantized to the next eighth of the music's grid, as Mini Metro does. At 72 bpm an eighth is 417 ms, so the wait is under that.
3. **One motif.** The sector's seed makes one four-note motif. The music's melody layer is built from it; the Goal cue is the same four notes on a pulse channel; the Found cue is its first three as a chord.
4. **One space.** World cues and the music share one reverb send; UI cues are dry. The reverb is where the two registers meet: a chip ping into the same hall as the strings reads as the same world. A master gain after the compressor holds everything at half level (−6 dB): the sliders' top is a ceiling, not full scale.
5. **One dynamic.** Cues duck the music by 3 dB for 150 ms. The music never exceeds the cue bus at its default volumes (music 40, sound 70) and is mastered to a lower loudness than the cues, so the cues always read.
6. **One palette per tier.** Each zoom tier adds a layer and nothing else changes; the fade is the zoom's own morph (`MORPH_MS`, 500 ms). Warp pulls everything down to the drone, and arrival brings it back a layer at a time over the first minute (Endel's dwell rule).

## The engine

One module, `game/client/sound.js`, owns one `AudioContext`; the chip and the music generator are separate pure modules it drives.

- **Graph:** three buses (UI, world, music), a reverb send fed by world and music, a master compressor, the output. Each bus is one `GainNode`; the compressor keeps a burst of cues from clipping.
- **Scheduling:** one lookahead scheduler (a 25 ms `setInterval`, 100 ms ahead on `AudioContext.currentTime`) that both the chip and the music use. Nothing is started with a JavaScript timer alone.
- **The chip (`game/client/chip.js`):** four voices on native nodes, no `AudioWorklet`. Pulse: an `OscillatorNode` with a `PeriodicWave` per duty (band-limited, so it does not alias at high pitch); the envelope is a `GainNode` stepped with `setValueAtTime` every 1/64 s through 16 levels; the sweep is `frequency.setValueAtTime` per step. Wave: a `PeriodicWave` from a 32-sample table. Noise: two looped `AudioBuffer`s precomputed from the 15-bit and 7-bit LFSRs, played at the channel's clock rate. Triangle: a 16-step wavetable, not the ideal shape. One voice per channel, so a new cue on a channel cuts the one playing, as the hardware did; this is the rate limit, and a state message with fifty welds makes one Weld.
- **The sampler:** instruments are a few notes each, pitch-shifted with `playbackRate` within a fourth of a recorded note; a note is one `AudioBufferSourceNode` with an envelope gain and the buffer reference dropped on `ended` (the iOS leak). Files are AAC in `.m4a` and Opus in `.webm`, chosen by `canPlayType`; the set is loaded after the first state message, not before sign-in, and the music starts without it (the synthesized layers come first, the sampled ones join when decoded).
- **Pads and drones:** two to four detuned `OscillatorNode`s per voice (custom `PeriodicWave`s with a soft spectrum), a low-pass whose cutoff moves on a slow LFO (one cycle in 20 to 40 s), attack and release of 2 to 6 s, and a slow stereo drift. This is what the first draft lacked: the ambient layer is sustained, filtered and moving, not a held organ chord.
- **Reverb:** one `ConvolverNode` with an impulse response synthesized at load (exponentially decaying noise, 3 s, high-passed, a second shorter tail for early reflections) so no file is shipped and nothing needs crediting. A recorded response (OpenAIR, CC BY 4.0) is the fallback if the demo's listening check says the synthetic one is thin; the credit goes in `game/README.md`.
- **Unlock and visibility:** the context resumes on the first pointer, key or controller press; it suspends on `visibilitychange` to hidden and resumes on return, beside the handler at `main.js` line 201. On resume the scheduler restarts from the current `t`, which is why the music carries no state.
- **Space:** a world cue is panned by its source's screen x (the chip's hard left, centre, right, quantized, so it stays in character) and attenuated by distance from the frame centre; off screen is silent. UI cues are centred.
- **Budget:** at most 4 chip voices, 8 sampler voices, 3 pad voices and the convolver. Step 0 measures this on the oldest phone the group has.

## Where cues come from

Cues are derived, never sent: the server and the sim do not change. Three sources in the client:

1. **The player's own input and its answer.** `runAction` and the editor already either send a message or call `toast(reason)`. An accepted action plays its cue; a refusal plays the Refuse cue with the toast.
2. **The state diff.** A pure function `cuesOf(prev, next, myShipId)` in `game/client/cues.js` compares two states and returns cue ids with sources: the ship's situation from `situationOf` (`space`, `holding`, `pad`, `surface`, `warp`) changing, pieces welded or broken, goals completed, the log growing, damage counts rising. It is pure, so a script runs it over a sim run.
3. **The view.** Zoom steps and selection, from `applyView` and the selection code.

The first `sync` after a connect is a baseline and plays nothing: a reconnect must not replay a minute of events.

## The cues

Each cue is a row in a table of chip programs (`channel, duty, degrees, envelope, sweep, length`), tuned in the demo. Pitches are scale degrees; octave in brackets.

| Cue | Trigger | Program | Timing |
|---|---|---|---|
| Select | A tap or click selects something | Pulse 2, 12.5 %, degree 5[+2], envelope 8 falling in 4 steps | At once |
| Accept | An action is sent | Triangle, degrees 1 then 5, two 45 ms notes (the pulse version was abrasive on every tap) | At once |
| Refuse | A toast with a reason | Triangle, degree 5 then flat 5, falling, quiet | At once |
| Toast flicker | A toast or console line appears | Noise, 7-bit mode, three 16 ms ticks timed to the flicker | At once |
| Zoom | A zoom step's morph | Pulse 2, 12.5 %, a sweep up (in) or down (out) over `MORPH_MS` | At once |
| Thrust | Piloting, or flying under an order | Noise, 15-bit, low-passed; cutoff and level follow throttle | Loop |
| Drive | The rover moving on a surface | Noise, 7-bit, slower clock, a 4 Hz tremolo | Loop |
| Arrive | Situation becomes `holding` | Triangle, degree 1[-1], long envelope | Next eighth |
| Descend / Land | `holding` to `surface` or `pad` | Pulse 1 sweep down an octave, then a noise hit | Next eighth |
| Launch / Undock | `surface` or `pad` to `holding` or `space` | Pulse 1 sweep up an octave | At once |
| Dock | Situation becomes `pad` | Noise, two 15-bit hits, then triangle degree 1 | Next eighth |
| Warp out / in | Situation becomes `warp`, and leaves it | Pulse 1 sweep up two octaves over 1.5 s, music down to the drone; the mirror on arrival | At once |
| Pickup | The figure's load comes onto its back | Triangle, degrees 1 3 5, three 40 ms notes | Next eighth |
| Drop | The figure home, the ore into the hold | 15-bit noise under a 700 Hz low-pass, 60 ms | Next eighth |
| Mine | The beam or figure working a field | Pulse 2, 25 %, degree 1, one 1/32 pulse per unit collected | Next eighth |
| Weld | A piece is welded | Pulse 2, 12.5 %, the current chord's third, an octave per layer | Next eighth |
| Break | A piece falls back to a frame | Noise 7-bit, one long falling hit | Next eighth |
| Hit | Damage rises on the player's grid | Noise 15-bit, short | At once |
| Found | A base is founded | The motif's first three degrees as a chord: pulse 1, pulse 2, triangle | Next eighth |
| Goal | A goal on the track completes | The motif on pulse 1, 25 %, four 1/8 notes | Next eighth |
| Log | The away log grows, tab visible | Toast flicker at half level | At once |
| Chat / Ping | A crew line or ping arrives | Pulse 2, 50 %, degree 2[+1], one note | At once |
| Link lost | `LINK LOST, RECONNECTING` | Refuse an octave down | At once |

Other players' ships and figures play world cues only when on screen, at half level.

## Music

Superseded 2026-11-11 by [plan 66](66-music-v2.md), which redesigns the music (form, harmony, melody, palette, the game's inputs); this section records version 1 as built. The cues, the buses, the settings and the device behaviour in the rest of this plan stand.

A pure function `music(seed, t, tier, activity, machines)` in `game/client/score.js` returns the notes due in a window of sim time, and the sampler, pads and chip play them. There is no sequencer state, so two players in one sector hear the same bar, a reconnect resumes mid-phrase, and a test can list every note of an hour in milliseconds.

The music never stops and never restarts. It is one piece whose arguments change with where the player is and what is happening there; a change of tier, sector or machinery is a change of layers inside the running cycle, not a new track. The drone sits under everything at a level that is felt more than heard, a sixth of the pads' level at most, and it wanders: in segments of a quarter cycle it sits on the root, the fifth or the current chord's root, in octave 2 or 3, at a seeded level between a third and the whole of its ceiling, and one segment in five it is silent. The wine glass over it leaves above the system tier and sounds in half the segments.

**Key and tempo.** The star class (`StarClass`, O to M) picks the mode: O and B lydian, A and F ionian, G mixolydian, K dorian, M aeolian. The seed picks the root and a tempo from 44 to 58 bpm, under Endel's resting range of 60 to 76 so the pulse reads as breathing rather than walking. The pulse unit is the eighth.

**The cycle.** Three or four chords from the mode (I, vi, IV, V or their modal equivalents, seed-ordered), each held for 8 or 12 bars, so the harmonic cycle runs 32 to 48 bars: at 72 bpm, 107 to 160 s. This is the period. Over it, two or three arpeggio cells of unequal length (5, 7 and 8 eighths; one of them in triplets for the 3:2) repeat and drift against each other, Glass's wheels within wheels; the pattern realigns once per cycle. Additive process: every second cycle one cell gains or loses a note, chosen from the seed, so an hour of play is never the same two cycles running but is recognizably one piece.

**Silence.** Long silences are the rule. Each cell speaks for one repeat in six and rests the other five (crew voices one in four), and within a spoken repeat the seed picks a density from 0.4 to 0.6 of the steps. Over an hour at the planet tier the melodic voices sound in about a quarter of the bars (`score-path` asserts under a third). The drone and the machinery carry the rest; nothing fills a gap on purpose.

**Deviations.** One Eno rule per layer, each with its probability from the seed within a fixed range: a melody note an octave up in its own voice (1 in 40), a chord tone held through the change (1 in 6 changes). Nothing else varies.

**Layers by tier**, each entering with the zoom's morph and, after warp, one per minute of dwell:

| Tier | Layer added | Voice |
|---|---|---|
| Galaxy | Drone: root and fifth | Pads, plus the wine-glass sample held |
| System | Chord pad on the cycle | Pads |
| Planet | Arpeggio cells | Horn or reed, by seed (synthesized), in octave 3 |
| Base | A second cell voice, the 3:2 | The other of horn and reed |
| Ship | A soft pulse on the eighths while editing | A pulse channel at 12.5 %, low-passed, quiet |

**Tone.** Nothing in the music is bright. The pads are a 16-partial wave whose partials fall off as e^(−k/2.5), through a low-pass at 1.6× the fundamental swept ±0.6× by a 20 to 40 s LFO. The samples get a 30 ms attack ramp so the hammer is rounded. The chip in the music passes through a speaker filter, 120 Hz to 3.2 kHz at its most open, which is roughly what a television did to the NES. The whole music bus passes a low-pass at 3.2 kHz before the duck. The compressor is a leveller, not an effect: threshold −18 dB, knee 18, ratio 2.5:1, 20 ms attack. The sample build peak-normalizes every note to −3 dBFS before the instrument's balance gain, because the VCSL recordings sit at very different levels (the marimba's C4 at −30 dBFS, the piano's near −6); the first demo skipped this, and its cells were 30 dB under the pads, so everything measured and rendered before the fix heard the pads, the drone and the chip with the sampled voices nearly absent.

**Voices.** Bells, glockenspiel and chimes are reserved for arrivals; nothing periodic is struck, and nothing is bright. The cells, the crew lines and the product tones are two synthesized voices, chosen per seed for the first and second cell and swapped for the third, both in octave 3 (the horn's register; the third cell and composite products an octave up): a horn (harmonics falling as 1/k^2.2, two oscillators 4 cents apart, a low-pass that blooms from 1.1x to 2x the fundamental over a 150 ms attack and settles at 1.6x, no vibrato) and a reed (odd harmonics only, falling as 1/k^2.4, a low-pass at 2.2x, a 100 ms attack, a trace of vibrato after half a second). Both are muted, woodwinds at the back of the hall: the cells play at 0.35 and 0.25, the crew lines at 0.28, against the pads' 0.04. An earlier pair, a theremin and three detuned saws as strings, was abrasive: the saws' upper harmonics and the theremin's slide and vibrato. The marimba and vibraphone samples stay only for owner-written base tunes.

**Distance.** `distance` is 1 at a base or body and 0 in open space; it is a mix parameter, not a score input. The machinery's level follows distance^1.5 from silence in open space to full at the base, most of the change in the last half of the approach, and the chip's low-pass opens from 400 Hz to 3.2 kHz, so an approaching base is heard first as a muffled thud under the music and then as a rhythm. Machinery sounds from the planet tier for this reason, not only at the base.

**Crew.** Each crewmate present in the sector, up to three, adds a voice: the first cell's contour shifted one chord tone up per mate, at half the density, alternating between the two cell instruments, panned to a seeded side. Arrivals and departures are heard as a voice joining or leaving the piece; nothing announces them.

**Machinery.** Percussion only, no pitch: the chip's noise channel as kick on the 1 and 3, an anvil from two machines, hats from three, at double time for six seeds in ten. It plays only while a machine is processing: `machines` counts welded machine blocks with a batch that has time left and Power, so a finished batch waiting for room, or a dark one, is silent. The level follows distance^1.5 as before. The melodic register is left to the products.

**Products.** The melodic events are things being made. When a machine's batch ends, `productTune(P, item, stage)` plays on the next half beat (amended by [plan 62](62-block-status.md): the next eighth, the instant the block pulses): the item's name hashes to a scale degree, and a second note follows an eighth later (a third up for raw, a fifth for a material, an octave for a composite); one item in four is a single note. The tune is drawn from the current key, so an iron ingot at a base in Vega sounds like the same ingot in Kepler in the local mode. It uses the cell instruments at the music level, so it sits where the cells used to. Every grid in the player's sector is read, so another player's base is heard working, at 0.6 and panned to its side.

**Other players.** Docks, launches, landings and warps by other ships in the sector play their world cue at 0.6, quantized to the eighth and panned by the x difference (±20 000 units to full). Their products play the same way. What they build or weld is not heard.

**Drone.** The drone has its own path inside the ambience bus: a low-pass that opens from 300 Hz to 2.4 kHz with speed (0 to 1 of `CRAFT_SPEED_LIMIT`, surface or space), a gain that rises to 1.8x, and a 5.5 Hz tremolo whose depth grows with speed on a burning thruster and is zero on an ion drive; the ion drive also lifts the drone an octave. Both move over about a second (`setTargetAtTime`, 0.8 s).

**Transitions as cover.** Dock, undock, land, launch and warp are the loud world cues, and the score's inputs change at the cue's loudest point (dock at 120 ms into the clank, warp at the end of the out-sweep, before the in-sweep). The ear takes the shift in the music as part of the event, the way a film cut lands on a sound. Warp also changes seed and star, so the key changes under the cover; the pads and drone re-strike in the new key on the first bar after, and nothing else is reset. The zoom morph does the same for the layer changes between tiers without a cue, with the layer fading over the morph's duration.

**Arrivals.** Every place has a bell signature, `signature(key, kind, place)`, pure: the place's name seeds the notes, drawn from the current key, so a place sounds the same on every visit and a return is recognized before the name is read. The kind picks the instrument, count and pace. A system (after warp-in): tubular bells, three or four notes of the tonic triad in octaves 3 and 4, one per beat, the root last. A planet (zooming to it): glockenspiel, four stepwise notes from the mode in octave 5, one per eighth. A base (dock or land, after the clank): hand chimes, three notes in octave 4 a beat apart (a step or a leap from the first, then a fourth or fifth up or the first again); one base in five has two, unless the owner has written one (next section). A material field (entering it): glockenspiel, two notes an octave apart a sixteenth apart, soft; the smallest thing that is still a place. Signatures wait for the next beat (two eighths, at least 350 ms away) and land on it. They have their own path, past the music's tone low-pass and into its reverb, at 2.4× the cells' level (a chime peaks at 0.056 against the whole music's 0.07); and while one plays the rest of the music dips to −12 dB, ramping down over the beat of waiting and back over two seconds after the last note, so the bells are heard as the piece marking the arrival and not as one more voice in it. Measured in the demo: a rest-only tune dips the rest of the music to a quarter and it returns over the following three seconds. A signature plays once, on arrival, and the bells, chimes and glockenspiel are heard at no other time: they are the sound of a transition, and anything else that rang would blur that (the first demo had the glockenspiel in the cells' octave-up deviation and brought the signature back as a motif; both are out). Samples: VCSL Tubular Bells 2 (11 notes) and Hand Chimes (7 notes), which bring the set to 72 notes and 2.8 MB as Opus.

**A base's own tone.** A base's owner can replace its seeded signature with a tune in ABC notation (abcnotation.com, the standard for folk tune books, so the owner can paste from one), stored on the base beside its name (a string, 80 characters at most, validated by the same parser on the server). Two conventions: the tune is written as if the key were C and is transposed to the system's root, so it stays inside the piece; and the unit note is the eighth. `C D E F G A B` is the octave from middle C, `c d e f g a b` the one above, `'` up an octave, `,` down; `^f` sharp, `_b` flat (`f#` and `bb` are accepted); a number multiplies the length and `/` halves it; `z` rests; `[ceg]` strikes together, four notes at most; bar lines are ignored; an instrument name and a colon first, from `bells`, `chimes`, `glock`, `marimba`, `vibes`; twelve eighths at most. Example: `chimes: C G z c2 [Eg]`. A tune cannot be out of time or longer than six beats, which is what keeps it from being a doorbell; it can leave the mode (a `^f` in a mixolydian system), which is the owner's to hear. The editor in the base's settings (plan 23) offers the seeded signature written out in ABC as the starting point and plays the tune on the next beat against the music, ducked as above. Verified in the demo: the seeded signature survives a round trip; the example sounds at different pitches in two systems; `c ^f d | _B, z/ c'/ C,2` parses to the expected six pitches and times; the parser rejects an unknown instrument, a thirteenth eighth, a stray letter, a zero length, a five-note chord and an empty string with a message.

**Lead-in, and the wrap.** The song's clock is sim time, shared: every player in a sector is at the same bar. What is local is how a player enters and leaves it. On start, and on return from the background, the song joins at a bar line at least a bar away, with a lead-in till then: the drone's root and the fifth as pads rising over the wait, so the song is heard starting up rather than cut into. When the tab goes to the background or the window loses focus (another window or app in front) the song ends rather than fades: the cells play to the next bar line (at least two eighths away), a cadence on the tonic lands there (the triad as a pad over two bars, the root on the cell voice for a bar and a half, the drone's root an octave below) while the song gain closes under it in 80 ms, and once the cadence has rung out the audio context suspends. UI and world cues keep playing until then. On return, from either, the lead-in begins once the cadence has rung out.

**Activity.** `activity` is 0 while holding or docked and 1 while flying or building, smoothed over 20 s; it scales the number of cells sounding (one at rest, all at 1) and nothing else, so a long wait thins rather than stops. After 10 minutes with no input the music fades to the drone; the next input brings it back a layer a minute.

**The instruments.** All from the Versilian Community Sample Library (CC0; `sgossner/VCSL` on GitHub, which has these folders): Grand Piano (Steinway B), Marimba, Vibraphone, Pipe Organ, Wine Glasses, Glockenspiel for the planet and field signatures, Tubular Bells 2 and Hand Chimes for the system and base signatures. Four notes per octave over two octaves per instrument, one velocity, encoded at 48 kbit/s Opus: on the order of 150 KB per instrument, under 1 MB for the set, to be confirmed by the build script. The script that cuts, trims and encodes them from the VCSL repository is committed (`game/scripts/build-samples.mjs`), so a change of instrument is a change of list.

## Settings

Device settings in localStorage beside the other device settings, not account settings:

- **Sound** volume, 0 to 100, default 50.
- **Music** volume, 0 to 100, default 50.
- **Ambience**, 0 to 100, default 50: the pads, the drone and the glass on their own bus under the music volume, so a player who wants the cells and the machinery without the floor can have that. 50 is the demo's level; 100 is twice it (the gain is 2·(v/100)²).
- **Play on silent** (iOS only, shown when `navigator.audioSession` exists), off by default: sets the session type to `playback` instead of `ambient`.

Zero on both volumes closes the context, so a muted game does no audio work. The rows go in the Settings dialog. No key is proposed: `M` is Mode (drive or fly) in plan 38's table and in `main.js`.

## Open

1. Whether the chip is native nodes (above) or an `AudioWorklet` running a register-level emulation.
2. Whether the music is a function of sim time (above) or of each client's own clock.
3. Whether sound and music are on by default.
4. Whether the volumes move to the account.
5. Whether other players' events are heard.
6. How the game behaves under the iPhone's silent switch.
7. Whether world cues are quantized to the grid or played at once.
8. Which instruments, and whether the pads are synthesized or sampled too.
9. What else the sim drives in the music. Candidates, each a small function of state already on the client:
   - **Orbit as metre.** A body's orbital phase (plan 10) sets where in the cycle the chord changes land, so a planet's music turns with the planet; a moon's conjunction is a cadence.
   - **Cargo and fuel as register.** Full holds pull the cells down an octave; low fuel leaves out the second cell. The player hears the state without a meter.
   - **Day and night on a surface base.** The surface day clock (plan 31's, which the Extractor runs on) swaps the cell voice at dawn and dusk: marimba by day, vibraphone by night, over a bar.
   - **The chip's duty as health.** The ship pulse at 12.5 % when whole widens to 50 % as hull damage rises: the sound gets hollow and flat before the player reads the number.
   - **Discovery.** Founding a base or a first landing on a body plays the place's signature twice, the second time an octave up; the only time the music reacts to the player as a player.
   - **Silence as a cue.** A failed state (out of fuel, stranded) drops everything to the drone over 4 s. Silence after an hour of music is the loudest sound available.

## Proposed

1. Native nodes. They give the duty set, the stepped envelope and the LFSR noise, which is what the ear recognizes, with band-limited oscillators and no worklet module to load on a cold start; the worklet is the fallback if the demo's listening check finds the native version too clean.
2. Sim time. It costs nothing (the sim already runs on it), gives crewmates one piece, survives a reconnect, and makes the score testable from the sim alone.
3. Both on, at the defaults above, starting on the first gesture.
4. No. Volume depends on the room and the device, not the person (plan 45, Proposed 4).
5. Yes, on screen only, at half level.
6. Ambient by default: the switch mutes the game and the player's own music keeps playing under it. The Play on silent setting is for players who want the music over the switch; it pauses other apps, which is why it is opt-in.
7. Quantized, world cues only. Input cues play at once; a world event is a bar of the piece, not a reply to the player.
8. The six above, synthesized pads under them. The pads are the one place synthesis beats a sample: they have to move for minutes without a loop point.
9. Machinery, transitions as cover, distance and crew (above) are in the demo. Of the remaining candidates, take discovery and silence: each is one input the client already has and one parameter in the engine, and each tells the player something. Orbit as metre, cargo and fuel, day and night and duty as health are deferred: they are good ideas whose inputs are not on the client yet or whose meaning the player would have to learn.

## Order of work

0. **Measure.** On iOS Safari, Android Chrome, desktop Chrome and Safari: the unlock on first gesture; the silent switch under `ambient` and `playback`; the context after a tab switch and after the phone locks; whether an installed web app differs; the CPU of the full voice budget on the oldest phone the group has; Opus and AAC decode. Results replace the unverified rows below.
1. **Demo.** `demos/sound.html`, built: the chip with every cue on a button and its program editable in place; the score with pickers for star class, seed, tier and activity and a readout of the current bar, chord and cells; a meter. The group picks by ear; each pick rewrites the tables here.
2. **Engine and UI cues.** `sound.js`, `chip.js`, the Settings rows, Select, Accept, Refuse, Toast flicker, Zoom.
3. **World cues.** `cues.js` with `cuesOf`, the loops, quantization, and the script below.
4. **Score.** `score.js` from the demo, the pads, the samples and their build script, the layers by tier.

## Depends on

- Plan 24 for the toast and console flicker the Toast cue is timed to.
- Plan 38 for the Settings dialog; plan 43 for `situationOf`; plan 44 for the action validators whose reasons trigger Refuse.
- Plans 40, 51 and 52 for damage, the zoom tiers and the goals track; plan 13 for sim time.

## Unverified

- Opus in `.webm` decoding in iOS Safari (AAC is the fallback either way).
- `navigator.audioSession` in an installed web app on iOS, and on Android Chrome, where it is not implemented.
- The CPU budget on a phone, until step 0 reports numbers (the sample size is measured; see Settled).
- Whether the machinery riff reads as Powerhouse or as a metronome; the 60 s dock walkthrough rendered from the demo is the first listen, and the riff's shape and the anvil's level are picks to make by ear.
- The music's effect: whether 60 to 76 bpm with cells of 5, 7 and 8 reads as Glass or as wallpaper is the demo's question, not this plan's.

## Exit test

1. `demos/sound.html` plays every cue in the table and the score for each star class and tier, and is published with the other demos.
2. `game/scripts/cues-path.mjs` in `npm test`: runs `cuesOf` over a sim run of three seeds and asserts that every situation change yields its cue exactly once, a reconnect's first sync yields none, fifty welds in one message yield one Weld, and no cue fires for another player's ship off screen.
3. `game/scripts/score-path.mjs` in `npm test`: `music(seed, t, …)` is deterministic (two calls agree note for note over an hour), the harmonic cycle's period equals the chord lengths times the tempo, every note is in the star's mode, and the cells realign once per cycle.
4. In the game, on one phone and one desktop: with both volumes at zero no `AudioContext` is running; with sound on, one session from the first ore to the first flight plays Accept, Refuse, Mine, Weld, Launch and Goal at the moments the screen shows them, and two tabs in one sector show the same bar number in the demo's readout.
