# Music v2: one continuous piece with form, a wider palette, and AI kept offline

Written 2026-11-11, from a request to plan a second version of the music: look at best practice and at AI-driven techniques including Endel and the latest models, drop the constraint to chip tunes, build on the capabilities already added, and make a better continuous dynamic music engine that is a pleasure to listen to. A design and a build order; no game code changed with it. Supersedes the Music section of [plan 25](25-sound.md); plan 25's cues, buses, settings and device behaviour stay. Builds on plan 41 (the lane graph), plan 51 (zoom tiers), plan 62 (pulses on the music's grid), plan 63 (orders) and plan 40 (hazards).

## Summary

The engine keeps what works: one piece per sector on a clock every player shares, the key and tempo from the star, layers that follow the zoom, the lead-in on arrival and the cadence on leaving. What changes is the writing of the notes and the palette. Measured on the current score, seven to eight melodic intervals in ten are leaps of a third or more, under four in a hundred are steps, and the median run of notes is two or three: that is why it reads as tones and not as music. Version 2 writes phrases instead of gated cells: a theme per sector, stated, answered and varied over a 16-bar period that ends in a cadence, inside a slow form of sections (still, drift, work, travel, arrival, alarm) that the game's state selects and that change only on bar and phrase lines. The harmony and the theme stay a pure function of the sector and the time, so two players in one sector are always in the same bar of the same chord; the section changes which layers and phrases sound, never the harmony.

The palette widens past the horn and the reed: harp, kalimba and soft percussion from the CC0 libraries the build script already cuts from, a bowed voice kept for arrivals, a bed of air and texture under the drone, and the chip kept for cues only (since superseded: [plan 67](67-event-sounds.md) moves the cues off the chip too). Loudness, brightness, dynamics, melodic shape and repetition get targets that a script measures on offline renders, beside a listening protocol of an hour.

On AI: no neural model generates audio at run time, in the browser or from a server. Read today, the in-browser options are a 5.63 GB download for a desktop GPU or an open-weights model that needs an Apple Silicon Mac; the cloud option is an experimental streaming API with a watermark and no published price; and none of them keeps two players on the same bar. Endel, by its own account, is an algorithm arranging stems that people made. AI is used where it is cheap and checkable: offline, to draft unpitched texture stems under a licence that grants the output, vetted by ear and shipped as Opus like any other sample, and as an aid in writing a book of themes. The engine's note list is the hook for a real-time model later, with five conditions that would reopen it.

## What exists

Read from the code at `origin/main` 064fbaa. The plan extends this; it does not restart it.

| Piece | Where | State |
|---|---|---|
| Graph: UI, world and music buses; song, ambience, drone, chip and bells paths; one convolver with a synthesized 3 s response; compressor (−18 dB, 2.5:1); master at 0.5 | `sound.js`, `buildGraph` | Kept |
| Scheduler: 25 ms timer, 120 ms ahead on the audio clock | `sound.js`, `tick` | Kept |
| Shared clock: wall seconds since midnight UTC, the same for every player | `sound.js`, `resyncSim` | Kept, changed to absolute time (below) |
| Piece per sector: mode from the star class, root, tempo 44 to 58, three or four chords of 8 or 12 bars, three cells of 5, 7 and 8 steps, a four-note motif | `score.js`, `piece` | Mode and tempo kept; the rest rewritten |
| Notes as a pure function of the piece and a time window | `score.js`, `music` | Kept as the contract; rewritten inside |
| Voices: synthesized horn and reed in octave 3; pads of three detuned oscillators; a wandering drone that follows speed and thruster | `sound.js`, `playVoice`, `playPadNote`, `setDrive` | Kept, pads made persistent |
| Samples: 46 notes (marimba, vibraphone, glass, glockenspiel, tubular bells, hand chimes), 1.9 MB as Opus in WebM, cut from VCSL by `demos/sound/build-samples.mjs` | `game/client/sound/samples` | Kept, extended |
| Arrival signatures, owner tunes in ABC, product tones, machinery percussion, crew voices | `score.js` | Signatures, tunes and products kept; machinery and crew rewritten |
| Lead-in to a bar line on start and return; cadence and suspend on blur or hidden | `sound.js`, `startSong`, `wrapSong` | Kept |
| Inputs from the game: seed, star class, tier, activity, machines, crew, distance, speed, thruster | `main.js`, `window.exoSound` | Kept, six added |
| The demo with URL state, the Wrap button, `renderOffline` and `renderVoice` | `demos/sound.html` | Kept as the test bed |

Four things found while reading, each fixed in phase 0:

1. **The melodic writing is leaps.** Over an hour at the planet tier on six seeds (`piece` and `music` run in Node): 71 to 82 % of the intervals between consecutive notes are three semitones or more, 0.4 to 3.9 % are steps of one or two, the rest repeat the note; a run of notes less than a bar apart has a median of 2 to 3 notes; the melodic voices sound in 23 to 30 % of bars; the longest silence is 84 to 115 s. The cells index chord tones at random and a gate drops about half the steps, so no phrase survives. The seed's motif is used by the Goal and Found cues only; the music never plays it.
2. **The day repeats and the drone stops at midnight UTC.** Song time is wall seconds modulo 86,400. A day is a whole number of bars at every whole tempo (360 times the tempo), so the bar grid survives the wrap, but every index hashed with the seed restarts, so each day's music is the previous day's, and `live.droneUntil` is left holding a time near 86,400 that the new day's clock does not reach until the song is restarted. By the code the drone is silent from 00:00 UTC (16:00 Pacific standard time) until the player leaves the tab and returns. Read from the code, not reproduced.
3. **The game ships Opus only.** The loader falls back to `.m4a` when WebM Opus cannot play, and `game/client/sound/samples` holds 46 `.webm` files and no `.m4a`. A browser without WebM Opus gets the synthesized voices and no samples. Whether any current iPhone is in that case is unverified (plan 25 left it so).
4. **The demo is a second copy of the engine.** `demos/sound.html` defines its own `piece`, `music` and graph (821 lines) and imports nothing from `game/client`; the Pages workflow copies `demos/*.html` only. Changes have to be made twice.

## Thesis: what a pleasure to listen to means here

Five properties, each with something a script or a listener can check.

1. **It can be ignored.** The music is a bed under a game someone plays for hours, often with their own audio beside it. It never asks for attention: bounded loudness, nothing bright, nothing sudden that the game did not cause. Endel's founder, quoting Brian Eno, puts it as ambient music being "as ignorable as it is interesting" (the Apple newsroom interview).
2. **It rewards attention.** When the player does listen there is a tune: a theme that belongs to the sector, phrases that begin and end, a cadence. This is what version 1 lacks.
3. **It does not tire.** No constant pulse, no constant high-frequency content, level that moves, and silence used by the phrase. Whether high-frequency content causes fatigue was not found in a study read for this plan; it is mixing practice and is marked so.
4. **It neither loops nor wanders.** Two bounds: the same eight bars do not come back exactly within half an hour, and the theme does come back, in some form, within three minutes.
5. **It belongs to the place and the moment.** A sector is recognised by its key and theme; a change in what the player is doing is heard as a musical event on a bar line, not as a crossfade.

### Proxies

Measured by `game/scripts/music-measure.mjs` (phase 0): the score-level rows in Node from the note list, the audio rows from `renderOffline` in headless Chrome, with loudness by ITU-R BS.1770 as `ffmpeg`'s `ebur128` filter reports it. Every target is Proposed and unmeasured until phase 0 writes the first column in full.

| Proxy | Property | Version 1 | Target, Proposed |
|---|---|---|---|
| Integrated loudness of the music bus at default volumes | 1 | −28 LUFS (plan 25, measured in the demo) | −26 LUFS, within 2 |
| Integrated loudness of the whole mix in a busy base scene | 1 | unknown | −20 to −16 LUFS |
| True peak of the whole mix | 1 | unknown | at or under −1 dBTP |
| Loudness range of the music over an hour | 3 | unknown | 6 to 12 LU |
| Crest factor of the music bus in 3 s windows, median | 3 | unknown | set in phase 0 from the reference render |
| Share of music-bus energy above 4 kHz | 3 | unknown (the bus has a 3.2 kHz low-pass) | under 2 % |
| Spectral centroid of the music bus, median and 95th percentile | 3 | unknown | set in phase 0 from the reference render |
| Intervals of one or two semitones in the line | 2 | 0.4 to 3.9 % | at least 50 % |
| Intervals of three semitones or more in the line | 2 | 71 to 82 % | at most 35 %, over a fifth at most 10 % |
| Median run of line notes less than a bar apart | 2 | 2 to 3 notes | 6 or more |
| Phrases whose last note is a chord tone on a strong beat | 2 | not applicable (no phrases) | all |
| Bars with the line sounding, by section | 3 | 23 to 30 % at the planet tier | still under 10 %, drift 25 to 35 %, work 40 to 55 %, travel under 15 % |
| Longest stretch of any pulse layer without a bar of rest | 3 | unbounded (the ship pulse and the machinery never rest) | 16 bars |
| Shortest distance between two identical 8-bar windows of the line | 4 | unknown; the day repeats at 24 h | 30 min or more |
| Longest gap between two statements of the theme in work | 4 | never stated | 3 min or less |
| Section changes that land on a bar or phrase line | 5 | not applicable | all |
| Two clients in one sector report the same bar and chord | 5 | same bar (demo readout) | same bar and chord, in any two sections |

The loudness figures need care. The published game targets are for the whole programme, not the music: the Game Audio Network Guild's mix recommendation is −24 LUFS for consoles and −16 LUFS for portable games, Sony's earlier ASWG-R001 gave −18 for portables (both as cited in Tim Reichert's survey, not read in the original), and the EBU's streaming supplement to R 128 allows a distribution level between −20 and −16 LUFS. A request for music at −18 to −16 LUFS would put the bed at the level of a whole portable mix. The proposal keeps the music 8 to 10 LU under the mix, which is where version 1 already sits.

### Listening protocol

Proposed. The measure script cannot hear a wrong note, so a person does, on renders that do not depend on their play:

- **Material.** A parameter trace recorded from a real hour of play (`window.exoSound` sampled each second) replayed through `renderOffline` into one-hour files, for three sectors of different star classes, version 1 and version 2 at matched loudness.
- **Conditions.** A phone speaker, earbuds and laptop speakers, each for a full hour, while doing something else.
- **Marks.** At any moment the listener notes one of: turned it down, muted it, heard it loop, heard a wrong note, noticed a change that did not fit. At 20, 40 and 60 minutes: could you hum the theme.
- **Pass.** No mute; no loop heard before 40 minutes; at most two wrong-note marks in the hour; the theme hummed by the 40-minute check; version 2 preferred to version 1 in a blind pair of ten-minute excerpts.

## Prior art

Read for this plan on 2026-11-11; plan 25's table stands for the chip hardware, Glass and the Web Audio clock. Each row says what is taken and what is left.

| Source | What it does | Taken | Left |
|---|---|---|---|
| Endel (Amazon Science interview, Amazon's and Apple's features) | Soundscapes "composed through artificial intelligence, which combines melodies and stems" from a sound library; for the Grimes collaboration the artist "submitted audio building blocks for the algorithm", stems of chords and vocals. Inputs: time of day and location to place the listener on a circadian curve and an ultradian one (loops of roughly 110 minutes), weather, natural light, heart rate, and in one soundscape movement and pace. A prolonged spike in heart rate moves the tempo. The first compositions used the pentatonic scale and simple ratios (the octave 2:1, the fifth 3:2) and are kept simple on purpose | A slow curve as an input; stems made by people under an arranging algorithm; consonant, simple material; the device's hour as an input to the mix | Biometrics, the wellness claims, the patent |
| Endel's evidence (Haruvi and others, 2022, *Frontiers in Computational Neuroscience*) | 62 adults, four one-hour sessions at home with an EEG headband; personalised soundscapes raised reported focus over silence (p = 0.008), playlists did not; the tasks ran in Arctop's app | Nothing: it tests focus, not pleasure | |
| Brian Eno, *Music for Airports* (1978) | Tape loops of unequal length ("twenty-three-and-a-half seconds ... twenty-five-and-seven-eighths ... twenty-nine-and-fifteen-sixteenths") that are "not likely to come back into sync again" (the 1996 talk, as quoted by Ian Baxter) | The texture stems: a few loops of lengths with no common measure, so the bed never repeats | Loops for the notes; the score needs a shared clock |
| Brian Eno and Peter Chilvers, *Reflection* (2017) | Materials and a mode, patterned by rules, then weeks of listening and tuning the rules ("a lot like gardening"); in the app the rules change with the hour: "the harmony is brighter in the morning", and in the early hours "newly introduced conditions thin the notes out and slow everything" | Listening as the third stage, with a protocol; the hour thinning and darkening the mix | The hour changing harmony or tempo: two players' hours differ |
| Mini Metro (Rich Vreeland's postmortem) | "No loops or recorded pieces of music"; samples triggered by game data on one clock with subdivisions; events "fanned out" in sixteenths so they do not all sound at once; each city configures keys, grooves and an optional kick | One grid for everything (already taken); fanning simultaneous products across the eighths | Play as the only source of notes: this game has long stretches with no events |
| Hyper Light Drifter (Rich Vreeland's postmortem) | A composed score, written at the piano for the feeling of each region; synth patches built from scratch and shaped "to give them movement and make them feel alive"; dynamic layers added to pieces for intensity | A written theme per place; timbres that move | Linear tracks |
| No Man's Sky (Paul Weir's interview on Pulse) | Pulse is "a glorified random file player" controlling sets of sounds from gameplay: instruments are collections of variations on a canvas with rules for how often each may play, pitch, pan and volume; 24 sets of soundscapes cut from a band's recorded album; mixed to EBU R 128 | Rules of rate and rest per instrument; a loudness standard | A recorded library: tens of megabytes this game does not have |
| Ape Out (Matt Boch's interview) | A sampled drum kit (seven velocities, twelve round robins) played from MIDI clips; a variational autoencoder generated more clips from the composer's own performances offline; at run time an algorithm picks clips by intensity, density and similarity, and hits get harder at once while the next clip waits for its turn | AI offline to multiply written material, rules at run time; an immediate change of dynamics while the structural change waits for the bar | Drums as the whole score |
| Journey (Austin Wintory's score, as described in the game's article) | One theme stands for the player and is transformed across the whole game; the music changes with the player's actions inside a composed arc | One theme per sector, varied, not one theme per layer | An orchestra |
| Wwise and FMOD (Audiokinetic's interactive music pages; FMOD's forum on transition regions) | The vocabulary: vertical re-orchestration (layers in and out over a fixed timeline), horizontal re-sequencing (which segment plays next), transitions quantised to a bar, a beat or a cue, stingers ("brief musical phrases that are superimposed and mixed over the currently playing music"), states and continuous parameters, ducking by side chain. Wwise's own figure: an hour of composed music for thirty hours of play | The vocabulary and the rule that structure changes on boundaries | The tools: a web client has neither, and the engine here already schedules on the audio clock |

No Endel work with Brian Eno was found: Eno's *Bloom* is cited by Endel's makers as the inspiration. The collaborations found are Grimes (*AI Lullaby*, 2020), Plastikman, Miguel, Arca, James Blake (*Wind Down*, 2022), a 2019 distribution deal with Warner for 20 albums and an agreement with Universal (search result only). On the "AI" claim: every description read has an algorithm choosing and arranging human-made stems and synthesized layers from context inputs; none describes a neural network generating audio. Endel's founder writes of feeding listener data and artist stems "into a generative AI model" as something to imagine, not as the product. A patent application titled for "automatic composition" appeared in search results and was not read.

## Architecture

Three time scales, each a pure function except the middle one's choice of section.

| Scale | Unit | Length at 44 to 58 bpm | Decided by |
|---|---|---|---|
| Surface | note, beat, bar | a bar is 5.45 to 4.14 s | the phrase plan |
| Period | 4-bar phrase, 16-bar period, 4-period group | 21.8 to 16.6 s; 87 to 66 s; 5 min 49 s to 4 min 25 s | `plan(P, period)`: seed and period index |
| Form | section | at least 8 bars | the game's state, through a small state machine |

```js
// score.js, version 2 (pure, importable by Node)
plan(P, period)             // { chords: [{ deg, fn }], phrases, variant }
notes(P, section, t0, t1)   // [{ t, layer, voice, midi, dur, gain, pan }]
// sound.js
render(list, from, to)      // today: Web Audio voices. The hook for any other renderer.
```

**The shared score.** `plan` depends on the sector and the time only. Harmony, theme, phrase boundaries and the variant in force are therefore the same for every player in the sector. `section` is local to a player and selects, from that one plan, which layers sound and which phrases the line takes. Two players in different sections hear different orchestrations of the same chord in the same bar. This is vertical re-orchestration for everything shared and horizontal choice only inside what the plan already contains.

**The clock.** Absolute time (Unix seconds) in place of seconds since midnight, with tempos kept whole so a bar is 240 / tempo seconds exactly. Period and group indices then run on for the life of the sector and no day repeats. Players' device clocks differ; whether the client should take the server's clock for this was not checked.

### Layers

| Layer | Content | Sounds in | Shared or local |
|---|---|---|---|
| 0 Bed | The drone (kept, with its speed filter and tremolo), air, texture stems | Always, with seeded rests | Notes shared, mix local |
| 1 Harmony | Three pad voices, voice-led through the period's chords | System tier and in | Shared |
| 2 Figure | An accompaniment figure on the chord: the old cells' job, now bound to the pad's voicing | Planet tier and in; work and travel | Shared |
| 3 Line | The theme and its phrases; crew voices answer | Planet tier and in; by section | Shared |
| 4 Pulse | Machinery percussion while machines run; a travel pulse | Work near a base; travel | Local |
| 5 Events | Arrival signatures, product tones, discovery, the cadence on leaving, alarm | On the event, on the grid | Local |

The tier stays a ceiling, as in plan 25: galaxy hears layer 0, system adds 1, planet adds 2 and 3, base and ship add 4.

### Sections

| Section | Entered when | Layers | Line | Character |
|---|---|---|---|---|
| Still | No input for 10 minutes, or the galaxy tier | 0, and 1 at half level | One phrase in eight, alone | The floor. Plan 25's fade to the drone, kept |
| Drift | Holding, in orbit, parked; low activity | 0, 1, 3 | One phrase in three | The default |
| Work | On a surface or at a base with activity over 0.5, or a machine running | 0 to 4 | One phrase in two, crew answering | The fullest texture |
| Travel | Flying under an order for 8 s or more | 0, 1, 2 as an ostinato, 4 | Withheld | Tension by absence: the theme is saved for the arrival |
| Arrival | For one period after arrive, dock, land or warp-in | All | Every phrase: the theme whole, the bowed voice | The release |
| Alarm | Danger over 0.5 | 0 with the filter closed, 1 as a pedal with a suspended fourth, a low pulse | Stops | By subtraction; there is no combat music |
| Warp | Situation is warp | 0 only | None | The pivot between keys |

A section holds for at least 8 bars (33 to 44 s) before another change, alarm and warp excepted (Proposed).

### Transitions

Structure changes on musical boundaries; level and filter changes are immediate. The wait is covered by an immediate change of dynamics, as Ape Out does.

| Change | Lands on | Longest wait at 44 bpm | At once, to cover the wait |
|---|---|---|---|
| A layer in or out (tier, activity) | The next bar line, faded over that bar | 5.5 s | The zoom's own morph |
| Section to section | The next phrase line if it is under two bars away, otherwise the next bar line with the sounding phrase finishing | 10.9 s | Level moves toward the new section's over 2 s |
| Arrival | The signature on the next beat, as now; the theme on the next bar line | 1.4 s; 5.5 s | The world cue |
| Alarm in | The next beat; the line fades in 200 ms | 1.4 s | The Hit cue; the bed's filter closes |
| Alarm out | The next phrase line, with a cadence | 21.8 s | The filter opens over 4 s |
| Warp | The end of the out-sweep, as now; the new key on the first bar after the in-sweep | a bar | The warp cue |
| Leaving the tab | The next bar line at least two eighths away, cadence, suspend, as now | 5.5 s plus two bars of ring | |

### Parameters the game feeds

| Parameter | Range | From | Changes |
|---|---|---|---|
| `seed`, `starClass` | string; O to M | `state.sector` (now) | Key, mode, tempo, theme, palette picks |
| `depth` | 0 and up | Lanes from the home sector, `galaxyOf` in `sim/galaxy.ts` (new) | The root (below) |
| `tier` | 0 to 4 | The view (now) | The ceiling on layers |
| `situation` | none, space, holding, surface, pad, warp | `situationOf` in `view-state.js` (new to the music) | The section |
| `activity` | 0 to 1, smoothed over 20 s | Input and orders (now) | Density inside a section; still after 10 minutes |
| `progress` | 0 to 1 | The current leg of an order, plan 63 (new) | Travel's build: the figure's register and level rise with it, and the arrival lands at 1 |
| `danger` | 0 to 1 | Damage rate and hazard exposure, plan 40 (new) | Under 0.5 it closes the tone filter; over 0.5, alarm |
| `machines`, `distance` | count; 0 to 1 | Grids in the sector (now) | Machinery percussion and its level and filter |
| `speed`, `thruster` | 0 to 1; none, fuel, ion | The ship (now) | The drone's filter, level and tremolo; the gate for travel |
| `crew` | 0 to 3 | Ships in the sector (now) | Answering voices |
| `idle` | seconds | Last input (new) | Still |
| `hour` | 0 to 24 | The device's clock (new) | The mix only: from 22:00 to 06:00 the tone low-pass falls from 3.2 kHz to 2.2 kHz and the music bus by 3 dB, over an hour at each end (Proposed). Never the notes |

Neither `progress` nor `danger` exists as a value today: the sim holds an order's legs and their seconds, and hit points per block, and the client code that would reduce them to one number each is not written. Their smoothing is tuned in the demo.

## Harmony

**Mode.** The star class picks the mode, as now: O and B lydian, A and F ionian, G mixolydian, K dorian, M aeolian. These five are neighbours: each differs from the next by one note.

**Root.** Version 1 draws the root from the seed, so a warp between neighbours can land a tritone away. Proposed: the home sector keeps its seeded root, and a sector's root is the home root moved a fifth for each lane between it and home (`root = home + 7 × depth mod 12`). Two sectors joined by a lane are then at the same depth or one apart, so their roots are the same or a fifth apart. Counted in key signatures, a lane changes the scale by the depth step (0 or 1) plus the mode step (0 to 4): five notes at the very most, none or one between stars of one mode. Every warp is a move to a near key, and the route home is heard as a return.

**The pivot.** During warp only layer 0 sounds. The drone moves, over the out-sweep, to a pitch that is in both scales (the new root when it is in the old scale, otherwise the new fifth), holds it through the warp, and the pads enter on the new tonic at the first bar after the in-sweep. This is the transition as cover of plan 25 with the note chosen.

**The period.** Sixteen bars, four chords of four bars (a chord lasts 16.6 to 21.8 s; version 1 held one for 33 to 65 s). Chords are drawn by function from a table per mode, so each mode keeps its colour:

| Mode | Tonic | Subdominant | Dominant |
|---|---|---|---|
| Lydian | I, vi | II, iii | V |
| Ionian | I, vi | IV, ii | V |
| Mixolydian | I, vi | IV, ii | ♭VII, v |
| Dorian | i, ♭III | IV, ii | ♭VII, v |
| Aeolian | i, ♭III | iv, ♭VI | ♭VII, v |

A period is two 8-bar halves. The first ends open, on a dominant or subdominant chord; the second ends closed, on the tonic. Within that, the seed and the period index pick the chords: tonic first, no chord twice running, the last pair a cadence. A group is four periods, A A′ B A″: B starts on the other tonic-function chord (the relative), which is the contrast without leaving the scale. In still and drift the pads re-strike only the notes that change between chords, so the same harmony is heard moving half as often.

**Voice leading.** Three persistent pad voices. At each chord change every voice moves to the nearest tone of the new chord, common tones are held, and no voice moves more than two scale steps; with three voices this is a search over 27 candidates. Version 1 struck root, third and fifth in fixed octaves at every change.

## Melody

Grammar for the form, a first-order table for proposals, constraints to choose: no model is involved, and the result is the same on every device.

**The theme.** Two bars, per sector. Candidates are drawn from the seed (16 of them, Proposed), each a walk over scale degrees with a rhythm from a short table of cells that end on a long note: a step with probability 0.7, a third with 0.2, a larger leap with 0.1. Each candidate is scored by rules and the best is the theme: starts on a tone of the tonic chord; range within a ninth; one highest note, sounded once; every leap larger than a third left by a step the other way; chord tones on the strong beats; ends on degree 2 or 5. The first three notes of the theme replace `P.motif`, so the Goal and Found cues play the tune the music plays.

**The theme book.** The stronger source is writing. `parseTune` already reads ABC, so a theme can be a line of text. Proposed: a book of 40 themes, eight per mode, drafted by hand or with a language model, each passed through the same rule score and then kept or cut by ear in the demo. A sector takes a theme from its mode's eight by seed and transposes it to its root; the generated theme is the fallback when the book is absent. The book is 40 lines in the repo.

**The phrase.** Four bars: the theme, then an answer. In the first half of a period the answer ends open (degree 2 or 5 over the dominant or subdominant chord); in the second it ends closed (degree 1 or 3 over the tonic). Notes on strong beats are moved to the nearest chord tone of the bar's chord; notes between may pass through the mode.

**Variation.** Each group applies one operator to the theme, chosen by seed and group index, and the A′ and A″ periods use it: the same contour a chord tone higher or lower; inversion about the first note; the first half only, twice; double length at half the notes; passing tones added between steps of a third; one note of the rhythm displaced by an eighth. This generalises plan 25's additive process. A statement of the plain theme opens every group, which is what bounds the gap between statements.

**Silence.** By the phrase, never by the note. A phrase either sounds whole or rests whole, at the section's rate (the table above), and one period in a group has no line at all.

**Crew.** With no crewmate the line plays theme and answer. With one, the crewmate's voice takes the answer, on the other of horn and reed, panned to their side; a second and third double long notes a third or a sixth below. An arrival is heard as the tune becoming a conversation; version 1 added a second gated contour.

**Products and tunes.** Product tones keep their rule and resolve to the nearest chord tone. Simultaneous products fan out across the following eighths. Owner tunes in ABC stay arrival signatures (Open 11).

## Palette

Not constrained to the chip. Sources are synthesis, the two CC0 libraries, and vetted texture stems. Both libraries are by Versilian Studios: VCSL (already used) and VSCO 2 Community Edition (CC0-1.0 on GitHub; folders for strings, woodwinds, brass, keys and percussion).

| Layer | Version 1 | Version 2, Proposed | Source |
|---|---|---|---|
| Bed | Pad drone; wine glass | The drone, kept; air (band-passed noise through two slow filters); up to four texture stems of unequal length | Synthesis; stems, see AI below |
| Harmony | Three detuned oscillators a note, rebuilt each chord | The same wave on three persistent voices; a viola-section sustain under it at the base tier | Synthesis; VSCO 2 CE, Viola Section (sustains not checked) |
| Figure | Horn or reed cells | Concert harp by day, kalimba or marimba by seed, vibraphone from 22:00 | VCSL: Concert Harp, Kalimba; in the set: marimba, vibraphone |
| Line | Horn, reed | Horn and reed, kept; a bowed voice for the arrival statement only | Synthesis; VSCO 2 CE, Cello Section |
| Pulse | Chip noise as kick, anvil and hat; a chip pulse at the ship tier | Frame drum, a low tom and a shaker, low-passed, resting one bar in eight; the ship pulse becomes the figure | VCSL: Frame Drum, Tom |
| Events | Bells, chimes, glockenspiel | Kept | In the set |
| Cues | The chip | Kept, all 21 | `chip.js` |

Also: a feedback delay of three eighths on the figure (one `DelayNode`, a gain and a low-pass); the convolver kept as the only reverb. The piano stays out (plan 25: its attack is too hard). The rule that nothing in the music is bright stays, and bells, chimes and glockenspiel stay reserved for arrivals.

## AI's place

Read on 2026-11-11. The question for each option is whether it can make the music at run time in a browser game, and if not, whether its output can ship.

| Option | What it is | Cost read | Output licence | Verdict |
|---|---|---|---|---|
| Lyria RealTime (Gemini API, `lyria-realtime-exp`) | A cloud model streaming instrumental music over a WebSocket, steered by weighted text prompts, bpm, scale and density | 48 kHz stereo 16-bit PCM: 192,000 bytes a second, 691 MB an hour for each player before base64. A change of bpm or scale needs a context reset, "a hard transition". The model name carries `exp`; output is "always watermarked". The pricing page read has no entry for it | Governed by the API's terms; not read | No. One stream per player, no shared bar, a hard cut at every key change, unknown price |
| Magenta RealTime 2 | Open-weights live model, 2.4 billion or 230 million parameters, 40 ms frames, control latency of about 200 ms as its authors publish it, controlled by text, audio and MIDI | The small model runs in real time on any Apple Silicon Mac through MLX; the base needs an M3 Pro or M2 Max or better. No browser build from its authors. A community ONNX distillation (35.7 million parameters in the generator) claims 105.9 MB in two files and 12 ms a frame on WebGPU; untested | Code Apache 2.0; version 1's weights CC BY 4.0; version 2's weights licence not read | Not now. The one to watch: it takes MIDI, so it could render this engine's notes |
| ACE-Step 1.5 in the browser (`ai-music-js`) | A full generation model on ONNX Runtime Web and WebGPU | 5.63 GB download at the standard setting, 8.00 GB at high; desktop Chrome or Edge with WebGPU; tested by its author on an M4 Max with 64 GB; its author says browser listening qualification is still required | MIT; the model card states commercial use and licensed training data | No at run time. Usable offline for stems |
| Stable Audio 3.0 (Small, Medium) | Open-weights instrumental models; Small generates up to two minutes, Medium over six | Runs on consumer GPUs, a MacBook Pro M4 included, by its maker's account; no browser build; no vocals | "You own your outputs" under the Community License below 1 million dollars of annual revenue; trained on licensed data, by its maker's account | Yes, offline, for texture stems |
| Stable Audio Open, and Open Small | 47 s at 44.1 kHz stereo; Small is 341 million parameters, 11 s of audio in under 8 s on a phone's Arm CPU | A native Arm build, not a browser one; Open is 1.1 billion parameters | Community License; trained on Creative Commons audio from Freesound and the Free Music Archive | Offline only, and superseded by 3.0 |
| MusicGen | Text-to-music, trained on licensed stock music | Not assessed | Weights CC BY-NC 4.0 | No: non-commercial weights |
| Suno, Udio | Hosted song generators | Subscription | Suno: paid plans grant commercial use, but "you generally are not considered the owner"; Udio disabled downloads in October 2025 | No |
| Producer.ai (formerly Riffusion) | Hosted | Not read | Not read | No |
| Magenta.js (MusicRNN, MusicVAE) | Small note-level models on TensorFlow.js, 5.6 to 68 MB a checkpoint | A runtime and a checkpoint to download; results depend on the device's arithmetic | Apache 2.0 | No at run time: a rule set is smaller and identical on every device. The offline use is Ape Out's |
| Tone.js | A Web Audio framework with a transport | 336,893 bytes minified, 76,599 gzipped at version 15.1.22 (Bundlephobia) | MIT | Not needed: the scheduler exists, and a stateful transport is the opposite of a score that is a function of time |
| Elementary | Declarative audio graphs in JavaScript | Not measured | MIT | Not needed |

Three reasons hold across the neural rows. **Size and reach:** the in-browser paths found run from 105.9 MB (a community distillation, untested) to 5.63 GB, and want a GPU, against a music set of 1.9 MB, and phones are the weakest case. **The shared clock:** a sampled model gives each player different audio, so "the same bar for everyone in the sector" would need one server stream per sector, relayed. **Licence:** the United States Copyright Office's 2025 report holds that material generated wholly by AI is not copyrightable and that prompts alone do not make an author; hosted services grant use, not ownership, and change their terms.

**What AI is used for.**

1. **Texture stems, offline.** Unpitched or single-pitch sustained material only: air, room tone, bowed metal, tape hiss, a held tone. Generated with a model whose licence grants the output (Stable Audio 3.0 Small or Medium, or ACE-Step 1.5), then treated like any sample: trimmed, loudness-normalised, encoded to Opus by `build-samples.mjs`. Nothing with a rhythm, a chord or a tune comes from a model, because a stem with a tempo and a key baked in cannot follow twelve roots and fifteen tempos; the score supplies those. Each file gets a row in `game/client/sound/PROVENANCE.md`: model, version, prompt, seed, date, licence, and who listened. A stem is cut if a tune, a voice or a recognisable recording can be heard in it. Recorded CC0 textures are the alternative and need no model.
2. **The theme book.** A language model drafts themes in ABC; the parser and the rule score reject most; a person keeps the ones that sound right. The shipped artifact is text a person approved.
3. **The hook.** `render(list, from, to)` takes the note list. A model that renders notes as sound, as Magenta RealTime 2 does from MIDI, could stand behind it as a timbre while the score keeps the clock and the key.

**What is not done.** No cloud model streaming to players. No model shipped to the browser. No Suno or Udio output. No training on anything.

**Conditions that would reopen run-time generation**, all five: open weights whose licence grants shipped output; faster than real time in a browser on a mid-range phone; a download under 100 MB (Proposed); conditioning on notes or chords, so the shared score still decides what is played; control latency under a bar.

## Budget and devices

Every number in the right-hand column is Proposed; phase 0 measures the left on the oldest phone the group has.

| Thing | Version 1 | Budget |
|---|---|---|
| Nodes for one horn note; one pad note | 7; 10 (read from `playVoice` and `playPadNote`) | Pads become 3 persistent voices, built once |
| Live nodes at the base tier | unknown; a three-note pad chord is 30 nodes, 60 while the last chord releases | 160 |
| Sources sounding at once | plan 25: 4 chip, 8 sampler, 3 pad | 24 |
| Convolvers | 1, 3 s stereo | 1 |
| Music download | 1.9 MB, 46 files | 5 MB in three groups, each optional: the current set, the new voices (1.5 MB), textures (1.5 MB) |
| Decoded sample memory | unknown | 40 MB |
| CPU | unknown | An offline render of 60 s of the work section finishes in 6 s on the test phone |

The memory row sets the texture format. Web Audio decodes to 32-bit floats at the context rate, so a 47 s stereo stem at 48 kHz is 47 × 48,000 × 2 × 4 = 18.0 MB, and four are 72 MB. Mono stems of 30 s or less are 5.8 MB each, 23 MB for four, placed in stereo by panning two with different lengths. Streaming them through an `<audio>` element would cost no decoded memory, but a media element may change how iOS classes the page's audio session, which is unverified; buffers are the default. At 64 kbit/s a 30 s stem is 240 kB.

Mobile Safari:

- **The audio session.** `navigator.audioSession.type` is `ambient` by default and `playback` under the Play on silent setting, as built. MDN lists the property as experimental with limited availability.
- **Interruption.** An `AudioContext` can enter the `interrupted` state from outside the page (a call, a lid closing). Version 1 handles visibility and focus only. Version 2 listens for `statechange` and treats a return to `running` as a return to the tab: lead-in to the next bar line.
- **Background.** Web Audio does not play in the background on iOS (WebKit bug 220879). Whether the page lives long enough after a switch for the cadence to sound is unverified; the wrap is best effort there.
- **Decoding.** Each file is decoded once and kept; WebKit bug 230192 records a crash from repeated decode-and-assign.

**Lead-in and lead-out.** Kept as built, with two changes: the lead-in joins at a phrase line when one is under two bars away, so the song starts at the start of something; and the leaving cadence is the period's own closing pair of chords, voice-led by the pad voices, in place of a struck tonic triad.

## What stays from plan 25

The chip and all 21 cues; cue sources and `cuesOf`; the three buses, the duck and the bell dip; one key, one clock and one reverb for cues and music; world cues quantised to the eighth; arrival signatures and owner tunes in ABC; product tones on the half beat with the block's pulse (plan 62); the drone's response to speed and thruster; distance as a mix parameter; the Sound, Music and Ambience volumes and Play on silent; the context closed at zero volume; sound derived in the client with no server change.

What goes: the cells as the melodic voice; the seed-ordered chord cycle of 8 or 12 bars; the per-note gate as the source of silence; the chip in the music; the root drawn from the seed alone.

## Sources

Read 2026-11-11 unless marked.

- Endel: https://www.amazon.science/latest-news/the-science-behind-endels-ai-powered-soundscapes ; https://www.aboutamazon.com/news/devices/creating-a-new-world-of-personalized-music-through-ai ; https://www.apple.com/newsroom/2021/05/endel-app-creator-on-the-power-of-endless-ambient-music/ ; https://endel.zendesk.com/hc/en-us/articles/360009524520-How-Real-Time-Inputs-Work (search result only) ; https://www.musicbusinessworldwide.com/yes-ai-is-the-future-of-music-but-not-in-the-way-youd-think/ ; https://en.wikipedia.org/wiki/Endel_(app) ; https://www.universalmusic.com/endel-and-universal-music-group-to-create-ai-powered-artist-driven-functional-music-designed-to-support-listener-wellness/ (search result only) ; https://patents.justia.com/assignee/endel-sound-gmbh (search result only)
- Haruvi and others, 2022: https://pmc.ncbi.nlm.nih.gov/articles/PMC8829886/
- Eno: https://www.ianbaxter.net/words/incommensurable.html ; http://www.peterchilvers.com/?p=137
- Rich Vreeland: https://disasterpeace.com/blog/mini-metro.postmortem ; https://disasterpeace.com/blog/hld.postmortem.html
- No Man's Sky: https://www.asoundeffect.com/no-mans-sky-sound-procedural-audio ; https://www.gdcvault.com/play/1024067/The-Sound-of-No-Man
- Ape Out: https://musictech.com/features/interviews/ape-out-matt-boch-game-soundtrack/
- Journey: https://en.wikipedia.org/wiki/Journey_(2012_video_game)
- Wwise and FMOD: https://www.audiokinetic.com/en/public-library/2024.1.0_8598/?source=Help&id=understanding_interactive_music ; https://www.audiokinetic.com/en/public-library/2024.1.0_8598/?source=Help&id=using_stingers ; https://qa.fmod.com/t/choosing-a-different-transition-depending-on-which-beat-of-the-measure-im-at/24188/4 (search result only) ; the terms vertical re-orchestration and horizontal re-sequencing as used in https://etd.ohiolink.edu/acprod/odb_etd/ws/send_file/send?accession=ouhonors1340112710&disposition=inline (search result only)
- Loudness: https://tim-reichert.com/your-game-is-too-loud ; https://tech.ebu.ch/files/live/sites/tech/files/shared/r/r128s2v2_0.pdf (search result only)
- Lyria RealTime: https://ai.google.dev/gemini-api/docs/realtime-music-generation ; https://ai.google.dev/gemini-api/docs/pricing
- Magenta RealTime: https://magenta.withgoogle.com/magenta-realtime-2 ; https://magenta.github.io/magenta-realtime/models.html ; https://magenta.withgoogle.com/magenta-realtime ; https://huggingface.co/google/magenta-realtime ; https://huggingface.co/JustACluelessKidAtSchool/magenta-rt-2-qad-onnx
- ACE-Step: https://huggingface.co/ACE-Step/Ace-Step1.5 ; https://github.com/Emb1ter/ai-music-js
- Stability: https://stability.ai/news-updates/meet-stable-audio-3-the-model-family-built-for-artistic-experimentation-with-open-weight-models ; https://stability.ai/license ; https://stability.ai/news-updates/stability-ai-and-arm-release-stable-audio-open-small-enabling-real-world-deployment-for-on-device-audio-control ; https://info.stability.ai/attributions ; https://arxiv.org/abs/2407.14358 ; https://stability.ai/explainers/stable-audio-vs-competitors-licensing-export-rights-and-self-hosting-compared
- MusicGen: https://github.com/facebookresearch/audiocraft/blob/main/model_cards/MUSICGEN_MODEL_CARD.md
- Suno, Udio, Producer.ai: https://digitalmusicnews.com/2025/12/22/suno-warner-music-deal-changes ; https://digitalmusicnews.com/2025/10/31/udio-downloads-disabled-umg-deal ; https://www.latimes.com/entertainment-arts/business/story/2026-09-21/ai-music-licensing-deals-labels-artists-who-benefits ; https://www.spinmagazine.com/2025/07/say-hello-to-producer-ai-the-latest-dimension-of-ai-song-creation/ (search result only)
- Copyright: https://blogs.loc.gov/copyright/2025/02/inside-the-copyright-offices-report-copyright-and-artificial-intelligence-part-2-copyrightability/
- Libraries: https://github.com/magenta/magenta-js/blob/master/music/checkpoints/README.md ; https://bundlephobia.com/package/tone ; https://github.com/elemaudio/elementary/blob/main/LICENSE.md ; https://www.elementary.audio/docs
- Samples: https://github.com/sgossner/VCSL ; https://github.com/sgossner/VSCO-2-CE
- Web Audio and Safari: https://padenot.github.io/web-audio-perf/ ; https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type ; https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state ; https://bugs.webkit.org/show_bug.cgi?id=220879 ; https://bugs.webkit.org/show_bug.cgi?id=230192

## Unverified

- Whether high-frequency content or a constant pulse causes listening fatigue: no study was read; both are treated as mixing practice.
- The Game Audio Network Guild and ASWG-R001 loudness figures, read in a secondary survey; the EBU streaming range, read in a search result.
- Lyria RealTime's price (absent from the pricing page read) and the terms that govern its output.
- Magenta RealTime 2's weights licence; the community ONNX conversion's sizes and speeds, which are its own claims.
- ACE-Step 1.5's statements about its training data and Stable Audio 3.0's about licensed data and laptop speed, which are their makers' own; Suno's download caps, read in a competitor's comparison.
- Endel's patent and its "automatic composition" application, not read; whether any part of Endel's engine is a learned model; Endel's help-centre page on real-time inputs and its agreement with Universal, seen in search results only.
- The affiliations of the authors of the 2022 focus study.
- Producer.ai's terms.
- That VSCO 2 CE's viola and cello folders hold sustained notes long enough to loop.
- WebM Opus decoding on current iPhones; the audio session of a page that plays an `<audio>` element; whether the leaving cadence sounds on iOS before the page is suspended.
- The drone stopping at midnight UTC: read from the code, not reproduced.
- Dwarf Fortress's music system was not read.
- Every target and budget marked Proposed.

## Open

Each with a Proposed default; the plan is written as if the defaults are taken.

1. Whether a player's section changes the notes or only which of the shared notes sound. **Proposed:** shared harmony and theme for everyone in the sector; the section selects layers and phrases.
2. Whether the clock stays seconds since midnight UTC or becomes absolute time. **Proposed:** absolute time, whole tempos, so the music never repeats by the day.
3. Whether a sector's root comes from its seed or from its distance from home along the lanes. **Proposed:** a fifth per lane from the home sector's root, so every warp is to a near key.
4. Whether themes are generated by rules alone or taken from a written book. **Proposed:** a book of 40 themes in ABC, eight per mode, drafted by hand or with a language model and kept by ear, with the generated theme as the fallback.
5. Whether the chip leaves the music. **Proposed:** yes; the chip is for cues, machinery becomes soft sampled percussion that rests one bar in eight, and the palette gains harp, kalimba, a viola sustain and a bowed voice for arrivals.
6. Whether any AI-generated audio ships. **Proposed:** texture stems only (unpitched or one held pitch), made offline with a model whose licence grants the output, each listed in a provenance file; no model at run time, in the browser or from a server.
7. Whether the device's time of day is an input. **Proposed:** yes, to the mix only (darker and 3 dB lower from 22:00 to 06:00), never to the notes.
8. The loudness targets. **Proposed:** the music bus at −26 LUFS within 2 at default volumes, the whole mix at −20 to −16 LUFS in a busy scene, true peak at or under −1 dBTP.
9. The budgets. **Proposed:** 5 MB of music download in three optional groups, 40 MB decoded, 160 live nodes, 24 sources.
10. Whether the music reacts to danger at all. **Proposed:** yes, by subtraction: the line stops, the filter closes, the harmony holds a pedal; no combat music.
11. Whether a base owner's ABC tune becomes the line's theme while docked there. **Proposed:** not in this version; it stays the arrival signature.
12. Who listens, and the pass rule. **Proposed:** two listeners, an hour each on a phone speaker and on earbuds; pass as written under the listening protocol.

If 1 to 6 are taken they are one entry in [docs/decisions.md](../docs/decisions.md), the next number being 19.

## Phases

The demo page is the test bed. Each phase ends with something the demo shows and a script asserts; `score-path.mjs` grows with each.

A first demo of the engine exists at `demos/music-v2.html`, self-contained and separate from `game/client`.

The game port exists: `game/client/music.js`, `engine.js`, `cueset.js` and `sound.js` are the demo's engine as modules, fed by the game's state; `game/README.md`, Sound, has the mapping.

| Phase | Built | The demo shows | Exit test |
|---|---|---|---|
| 0 Measure and mend | `game/scripts/music-measure.mjs`; the demo importing `game/client` modules in place of its copy; absolute time; the `.m4a` set or a decision to drop the fallback; device checks | A Measure button that prints the proxies for the current settings | The script prints the proxy table for version 1 on six seeds and the numbers replace every "unknown" above. `score-path` asserts that notes and the drone are continuous across 00:00 UTC. Opus and the `interrupted` state are reported from one iPhone and one Android phone |
| 1 Harmony and form | `plan`, the chord tables, voice-led persistent pads, roots by depth, the section state machine, the transition rules | Pickers for section and depth; a readout of group, period, phrase, chord and function; a Trace box that replays a recorded parameter trace | Over 24 hours on six seeds: every chord is in its mode's table, every period ends on a tonic chord, no pad voice moves more than two scale steps. For any two sections at one time the chord is the same. Every section change in a replayed trace is scheduled on a bar or phrase line. For every lane in three galaxies the two keys differ by five notes or fewer |
| 2 The line | The theme rules, the theme book and its loader, phrases, the variation operators, crew answers, the motif taken from the theme | A theme audition: the 16 candidates with their scores, and the book's eight for the mode, each on a button | The interval, run, phrase-ending, repeat and theme-return rows of the proxy table hold on six seeds over an hour. Every book entry parses and passes the rule score. A blind pair of ten-minute renders against version 1 |
| 3 Palette and mix | The new samples through `build-samples.mjs`, the bed's air, the delay, the percussion, the bowed arrival voice, the mix to the loudness targets | A live count of nodes and sources; solo for each layer | The loudness, peak, range and spectrum rows hold for each section on three seeds. The sample set is within the download and memory budgets. The node and source counts stay within budget for ten minutes of work. The CPU row is reported from the test phone |
| 4 The game | The six new inputs in `main.js`; arrival, travel and alarm wired to `situationOf`, orders and hazards; the lead-in on a phrase line; the cadence from the period; the `statechange` handler; plan 62's pulse scheduler on the new grid | Nothing new | A headless driver walks land, mine, weld, launch, an order to another body, dock and warp, and asserts the sequence of sections and that each change is on a bar line. Two signed-in tabs in one sector report the same bar and chord while in different sections. The listening protocol, passed |
| 5 Texture stems | `PROVENANCE.md`, the stems through the build script, the loop mixer | A switch for the bed with and without stems | Every shipped stem has a provenance row. The proxy table still holds. A blind pair, bed with and without, chosen by ear |

Phases 0 to 2 change no audio asset. Phase 5 is optional and can be dropped without touching the rest.

## Risks

- A theme heard for hours can wear. The book, the six operators and the rate of whole-phrase rests are the controls; the protocol's loop mark is the test.
- Rules for melody produce correct and dull lines. The book exists for this reason.
- Waiting for a phrase line can make the music feel late. The immediate change of level and filter covers the wait; the longest waits are in the transitions table.
- Roots by depth give every sector at one depth the same root. The mode, the tempo and the theme still differ; if sectors blur, the fallback is depth plus a seeded choice of the root or its relative.
- More voices cost CPU on phones, and nothing here is measured on one.
- A licence that grants AI output today can change. The provenance file records the terms at the time of generation, and a stem can be replaced by a recorded one.

## Depends on

Plan 25 (the engine and the cues), plan 41 (the lane graph for roots), plan 51 (tiers), plan 43 (`situationOf`), plan 63 (orders, for `progress`), plan 40 (hazards and damage, for `danger`), plan 62 (pulses share the music's grid), plan 13 (the clocks).

## What would reopen it

- A model that meets all five conditions under AI's place: run-time rendering moves behind `render`.
- The listening protocol failing on the theme (loop marks before 40 minutes on more than one sector): the shared theme per sector gives way to a pool per sector.
- Players in one sector not being heard together in practice (no voice chat, no co-presence): the shared score constraint can go, and sections may then change harmony and tempo.
- Phase 0 finding the CPU budget already spent on the test phone: the palette shrinks before anything is added.
- A decision that the game makes revenue above the Community License's threshold, or a change in any model's terms: the stems are regenerated or replaced with recordings.
