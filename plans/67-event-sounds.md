# Event sounds: cues written for repetition and for the music's states

Written 2026-11-11, from the owner's request: "let's revisit the event sounds. Think about how often they happen, and make sure they're appropriate for repetition as well as for the music state changes." The cues in the game are still the Game Boy-era chip programs of [plan 25](25-sound.md); the music is being rewritten without the chip ([plan 66](66-music-v2.md)), and the owner found v1's navigation cues abrasive. This plan replaces the synthesis and the playback rules of every cue and keeps every cue's name. It is built in the listening demo only, [demos/music-v2.html](../demos/music-v2.html), under Events. Nothing in `game/client` has changed. Nobody has listened to it: the numbers below are from offline renders, and the judgement of whether it is pleasant is the owner's.

## Summary

There are 25 cue ids in `game/client/chip.js` (the request spoke of 21; the table has grown since, pickup and drop with plan 54 among them). Read from the code, they fall in two groups by how often they happen. Some answer every tap or every unit of work and can fire tens of times a minute. Others mark a change of situation, happen less than once a minute and coincide with a change in the music.

The first group becomes **ticks**: 20 to 130 ms, soft, unpitched or held to the key's root and fifth, each with two to four variants, a little random pitch and level, a cooldown, and a level that settles as the cue repeats. The second becomes **gestures**: pitched from the piece's key, current chord and theme, played in the music's own voices (harp, marimba, kalimba, reed), so that an arrival cue is the first notes of the arrival music and not a separate object on top of it. The chip is retired from the cues; plan 66's line "the chip kept for cues only" is superseded by this plan.

Measured in a 60 s offline render of a busy minute at a base (109 cues asked, 102 played), the UI bus sits 8.8 LU and the world bus 10.8 LU under the music bus, and the whole mix peaks at -5.8 dBFS.

## How often each cue happens

Rates are estimated from the code paths, not from recorded play. The sim ticks at 20 Hz (`DT = 0.05`); the server broadcasts state every second tick (`BROADCAST_EVERY = 2`) and at once after some actions, and `cuesOf(prev, next)` in `game/client/cues.js` emits at most one of each cue per pair of states, so no state-diff cue can exceed 10 a second and each is in practice bounded by what the sim does.

Eight ids have a program but no caller in the client today: select, toast, zoomin, zoomout, found, linklost, mine, and the thrust and drive loops (the ship's sound is the drone under `setDrive`). Their rates are what they would be if wired to the action their name says, and they are the reason this matters: select is the cue the owner would hear most.

| Cue | Bus | Trigger | Per minute in play (estimated from code) | Coincides with a music change |
|---|---|---|---|---|
| select | ui | a tap on a cell, row or tab (unwired) | 10 to 30; 3 a second in a run | no |
| accept | ui | an action ran: `runAction`, found, sample (3 call sites) | 4 to 12 | no |
| refuse | ui | an action refused, or a server error (2 call sites) | 0 to 3; 5 a second when a refused button is hammered | no |
| toast | ui | `toast()` (unwired; about 50 call sites in the client) | 2 to 8, often with a refuse | no |
| zoomin, zoomout | ui | a zoom step (unwired) | 4 to 10; 4 in 2 s on the wheel | yes: the layers follow the zoom over the 500 ms morph |
| found | ui | a base founded (unwired) | a few a session | yes: tier and section change |
| goal | ui | a goal step done | 11 a world, most in the first half hour | no; the music plays on |
| log | ui | the log grew | 1 to 6; usually with the cue for what was logged | no |
| chat | ui | a crew line | 0 to 5 | no |
| linklost | ui | the socket closed (unwired) | rare; again on every failed reconnect | yes: the song leads out |
| thrust, drive | world | held (unwired; the drone does this today) | continuous while moving | travel section |
| arrive | world | situation becomes holding | 0.2 to 1 | yes: arrival section |
| land | world | holding to surface | 0.1 to 0.5 | yes: arrival bells for a planet |
| launch | world | pad or surface to space | 0.1 to 0.5 | yes: leaves work for drift or travel |
| dock | world | situation becomes pad | 0.1 to 0.5; more when driving over pads | yes: arrival bells for a base |
| warpout | world | situation becomes warp | under 0.1 | yes: lead-out, pivot note |
| warpin | world | situation leaves warp | under 0.1 | yes: the new key joins |
| mine | world | a unit scooped into the hold | 30 while scooping, one unit each 2 s | no |
| pickup, drop | world | the figure turns home with a load; the figure is home | 15 to 35 each while the figure collects | no |
| rock | world | the figure reaches its rock or deposit and sets to work | 15 to 35 while the figure collects; one for each rock cleared | no |
| scrap | world | something of the player's deleted: a piece or frame taken off a grid, cargo jettisoned, a wreck salvaged, the ship abandoned | 0 to 10; 5 a second when a line of pieces is deleted | no |
| material tone | world | an item reaches the hold (scoop, collect, the figure's haul) or a machine's batch ends | 30 while scooping; 2 to 12 at a working base | no |
| weld | world | a piece welded | 5 to 20 while building | no |
| break | world | a piece broke | 0 to 2 on a hazard | alarm section |
| hit | world | `ship.damage` rose | 0 today (nothing in the sim sets `ship.damage`); 1 a second on a hazard if wired to block damage | alarm section |

Other players' docks, launches, landings and warps in the same sector play the same cues at 0.6 of the level, panned; with four ships at a base that multiplies the situation cues by a few, not by tens.

## Principles for repetition

The practice is the one Wwise and FMOD build in (random and sequence containers, randomised pitch and volume, playback limits with priorities, virtual voices), scaled down to one small engine, `makeCues` in the demo.

1. **Variants without immediate repeats.** Each tick has two to four variants drawn from a shuffled bag; a new bag never starts with the variant that ended the last. A variant changes the filter frequency, the sample or the note, not only the pitch.
2. **A little randomness.** Unpitched ticks move up to 40 to 80 cents and 1 to 1.5 dB each time; pitched ticks move 6 to 8 cents so they stay in tune with the music; gestures do not move at all.
3. **A cooldown per cue.** From 50 ms (select) to 10 s (linklost). A cue asked for inside its cooldown is dropped, not queued: a queue plays the sound after the reason for it has passed.
4. **First time and again.** Each cue has a window; a repeat inside it is lower by a step up to a floor (select: 2 dB a repeat inside 0.6 s, to -8 dB; hit: 3 dB inside 3 s, to -12 dB). The first is information, the tenth is texture. Refuse also loses its second knock when repeated, and a run of welds climbs through chord tones so a run reads as one phrase and not one note eight times.
5. **A budget for ticks.** At most eight priority 1 cues in any second across both buses.
6. **Priorities and voice stealing.** Six cue voices in all, two per cue (zoom in and out share one). Past that, the oldest voice of the lowest priority at or under the new cue's is faded in 12 ms; a tick never steals from a gesture. Priority 3 is a change of state, 2 an answer to the player, 1 a tick.
7. **Masking.** Log is dropped within 0.4 s after any priority 2 or 3 cue, since the log line it reports is the event that cue just announced.
8. **Loops are states.** Thrust and drive are one voice each, in over 150 ms, out over 400 ms, never retriggered.
9. **Silence is allowed.** World ticks are dropped while the song has led out (a hidden tab). In the arrival and alarm sections ticks are trimmed 3 and 4 dB, so the section is heard.

## Palette

Mixed, decided by frequency.

- **Ticks are key-neutral or root and fifth.** Select is a 28 ms band of noise with a soft sine tip; toast and log are noise flicks; mine, pickup and drop are the frame drum, shaker and hand tap already in the samples, low-passed; refuse is two dull knocks; hit is a sine thump. None has a pitch that can clash with a chord, and little of their energy is above 4 kHz (0.5 % of each cue bus in the busy minute). Accept and chat are single kalimba notes on the root, fifth or second; weld is a marimba chord tone.
- **Rock is the one tick with a place in the key.** A frame-drum knock and a chip of noise over a low marimba root or fifth (G2 to F#3), so a string of rocks reads with the pulse. It sounds as the figure sets to work; the pickup follows about a second later when the load comes up.
- **Scrap is unpitched and is not refuse.** One dull knock on the high drum and a 160 ms band of noise falling from about 1.7 kHz to a fifth of that: something let go. Refuse is two knocks on the UI bus and means no; scrap is one, on the world bus, and means gone. Three variants (the sweep starts at 1.7, 2.1 or 1.4 kHz), a 120 ms cooldown, and 2 dB down a repeat inside 1.5 s to -8 dB, so a line of pieces deleted is a run that settles. It plays at once, not on the eighth: it answers a tap. A piece, a wreck and an abandoned ship sound when the state confirms them, since each can be refused; jettison sounds as it is sent, since its row is only live when the sim allows it.
- **Material tones name the item.** Plan 25's product tones, kept: an item's own scale degree and, for three items in four, a second note an eighth later (a third up for a raw, a fifth for a material, an octave for a composite). They are struck and belong to no layer of the song: marimba for what is mined, vibes for what is made, the first note between C4 and C5. They were the line's horn and reed in octave 3, under the music's level and tone filter, which put them inside the pads and under the Music slider. They now run on the cue bus under the Sound slider, do not wait for the song, and step down 2 dB a repeat inside 12 s to -8 dB. A scooped unit or a haul sounds its item's tone on the eighth with the mine or drop tick; a machine's tone sounds with its block's pulse.
- **Gestures are in the music's voices and key.** Arrive is a harp root, fifth and octave of the chord sounding at that moment. Land and launch are a marimba fifth and root, falling and rising. Goal is the first four notes of the sector's theme on marimba, the last moved to a chord tone and doubled by harp; found is the first three notes rolled on harp over a bass root. These keep plan 25's "one motif" rule. Warp out rises an octave from the root on the pad's wave; warp in falls to the root of the key being arrived at. Link lost is the reed, fifth to root, quiet: plan 25's tritone was an alarm for something the player cannot act on.
- **Bells, chimes, glockenspiel and glass stay out of the cues.** They are the arrival signatures and the texture bed of plan 66; a cue in the same timbre would spend them.
- **Why not keep the chip at a low level.** A pulse wave at 12.5 % duty has most of its energy in harmonics the v2 music deliberately leaves empty (it measures under 0.01 % of its energy above 4 kHz here), so a chip cue is audible at any level and reads as a different product. The identity plan 25 wanted from the chip now comes from the theme and the key.

## Cues and the music's states

- **One clock.** UI cues play at once. World ticks (mine, pickup, drop, weld, break) wait for the next eighth of the piece, at most 268 ms at 56 bpm, so work falls into the pulse; two of the same cue on the same eighth are one sound. Situation cues play at once, as in the game today.
- **The cue is the pickup to the section.** Arrive sounds at once on the current chord; the arrival section then starts on its bar line, so the cue covers the wait that the bar line imposes. Dock and land are the mechanical contact, followed by the place's bell signature on the next beat. The cue and the stinger are two parts of one gesture rather than two sounds for one event.
- **Warp.** Warp out starts with the lead-out; warp in is timed to end as the new key joins, and is pitched to the new key.
- **Alarm.** The alarm section carries the danger. Hit and break are short low thumps that recede as they repeat; they do not escalate. A hazard heard as ten identical hits is the failure this plan is written against.
- **Lead-out and lead-in.** UI cues keep playing while the song is led out; world ticks stop; gestures play.
- **Ducking.** Only gestures duck the music: 2 dB, in over 15 ms, back over about 0.5 s. Ticks never duck; at tens a minute the duck itself would be a pulse in the music. Plan 25 ducked 3 dB for every cue.
- **Space.** UI cues are dry. World cues also send to the music's reverb at 0.3, plan 25's "one space" rule.

## Loudness

Plan 25 mastered the cues above the music. Here the frequent ones sit under it. Peaks of a single cue, alone: gestures at about -15 dBFS, answers to the player (accept, refuse, chat, weld, break, hit) at -20 to -24, ticks at -21 to -34, loops at -33.

Plan 66's targets are the music bus at -26 LUFS within 2 and a busy mix at -20 to -16 LUFS. The music bus measures -24.3 here. The mix measures -24.1, under the target: the cues add 0.2 LU to it, by design, and the demo has no product tones or machines, which is what a busy base adds in the game. The mix target is not met by this render and should not be met by raising the cues.

## Measured

All from `demos/music-v2.html` in headless Chrome, 48 kHz, seed LIBRA, star G, D mixolydian, 56 bpm. Loudness is the page's own BS.1770-style estimate (K-weighted, gated), not a certified meter. Length is first to last sample within 40 dB of the cue's own peak, with the world bus's reverb.

Each cue alone, and a burst of ten asked in two seconds:

| Cue | Class | Peak dBFS | Length s | Burst: played | Per s | Burst peak dBFS | Last one, dB | Dropped by |
|---|---|---|---|---|---|---|---|---|
| select | tick | -29.9 | 0.04 | 10 | 5 | -27.7 | -8 | none |
| accept | tick | -23.4 | 0.20 | 10 | 5 | -23.4 | -7.5 | none |
| refuse | tick | -22.2 | 0.26 | 5 | 2.5 | -22.2 | -9 | 5 cooldown |
| toast | tick | -30.3 | 0.09 | 5 | 2.5 | -29.7 | -9 | 5 cooldown |
| zoomin | tick | -30.2 | 0.49 | 10 | 5 | -32.5 | -6 | none (one voice, each steals the last) |
| zoomout | tick | -30.0 | 0.49 | 10 | 5 | -30.0 | -6 | none |
| found | gesture | -15.6 | 2.79 | 1 | 0.5 | -15.6 | 0 | 2 same eighth, 7 cooldown |
| goal | gesture | -15.7 | 3.50 | 1 | 0.5 | -15.7 | 0 | 2 same eighth, 7 cooldown |
| log | tick | -34.1 | 0.02 | 2 | 1 | -32.6 | -3 | 8 cooldown |
| chat | tick | -24.0 | 0.62 | 2 | 1 | -24.0 | -3 | 8 cooldown |
| linklost | gesture | -21.4 | 1.04 | 1 | 0.5 | -21.4 | 0 | 9 cooldown |
| thrust | loop | -33.4 | held | | | | | |
| drive | loop | -33.8 | held | | | | | |
| arrive | gesture | -15.3 | 3.45 | 1 | 0.5 | -15.3 | 0 | 9 cooldown |
| land | gesture | -15.8 | 1.30 | 1 | 0.5 | -15.8 | 0 | 9 cooldown |
| launch | gesture | -15.7 | 1.39 | 1 | 0.5 | -15.7 | 0 | 9 cooldown |
| dock | gesture | -16.1 | 0.32 | 1 | 0.5 | -16.1 | 0 | 9 cooldown |
| warpout | gesture | -14.6 | 2.54 | 1 | 0.5 | -14.6 | 0 | 9 cooldown |
| warpin | gesture | -15.0 | 2.49 | 1 | 0.5 | -15.0 | 0 | 9 cooldown |
| mine | tick | -23.0 | 0.09 | 4 | 2 | -22.9 | -4.5 | 6 same eighth |
| pickup | tick | -25.0 | 0.13 | 4 | 2 | -23.8 | -4.5 | 6 same eighth |
| drop | tick | -21.2 | 0.17 | 4 | 2 | -21.2 | -4.5 | 6 same eighth |
| rock | tick | -21.9 | 0.33 | 4 | 2 | -21.9 | -4.5 | 6 same eighth |
| scrap | tick | -21.4 | 0.63 | 10 | 5 | -20.9 | -8 | none |
| weld | tick | -24.2 | 1.28 | 4 | 2 | -24.2 | -4.5 | 6 same eighth |
| break | tick | -19.7 | 0.37 | 4 | 2 | -19.7 | -9 | 6 same eighth |
| hit | tick | -19.9 | 0.52 | 5 | 2.5 | -19.9 | -12 | 5 cooldown |

World ticks play 4 of 10 because an eighth at 56 bpm is 0.536 s; at a faster tempo more would pass.

Mine, pickup and drop are 5 dB over their first measure (-28.0, -29.9, -26.2): at those levels a haul was not heard in play. The rows for mine, pickup, drop, rock and scrap, and the material tones, were measured in the game's modules, whose master is 6 dB under the demo's, and are given here at the demo's level; in the game each is 6 dB lower. A material tone alone peaks at -15 to -18 dBFS on this scale (marimba pair 1.7 to 2.0 s, vibes pair 2.6 to 2.8 s), between the answers and the gestures. The busy minute below predates these changes.

The busy minute: 60 s of the work section at the base tier, with a dock and its bells at 6 s, thrust for 5 s and drive for 10 s, a goal at 40 s, a launch at 55 s, and per minute 20 select, 10 accept, 2 refuse, 5 toast, 3 of each zoom, 5 log, 2 chat, 10 mine, 15 pickup and drop, 12 weld, 1 break, 3 hit at seeded random times. Rendered four times from one schedule: the mix, and each bus alone through the same compressor.

| Bus | Integrated | Peak | Against the music |
|---|---|---|---|
| Mix | -24.1 LUFS | -5.8 dBFS | +0.2 LU |
| Music | -24.3 LUFS | -7.0 dBFS | |
| UI | -33.1 LUFS | -13.2 dBFS | -8.8 LU |
| World | -35.1 LUFS | -13.1 dBFS | -10.8 LU |

109 asked, 102 played, 7 dropped (log 1, pickup 1, drop 3, weld 1, mine 1: same eighth, masking or the tick budget). The cue buses are sparse, so their integrated figure is dominated by the few gestures; it is a bound, not a description of how loud a tick seems.

## Unverified

- Nobody has heard it. Whether the ticks are pleasant, whether select is audible enough on a phone speaker, and whether the gestures read as part of the music are listening questions.
- Every rate in the frequency table is read from code paths, not logged from play.
- The rates of the eight unwired cues assume a wiring that does not exist yet.
- The LUFS figures are the demo's estimate and were not checked against a reference meter. Peaks are sample peaks, not true peaks.
- The demo was driven in headless desktop Chrome only; no Safari, no phone.

## Open

1. Wire select, toast and zoom at all? **Proposed:** select and zoom yes, at these levels; toast no (it nearly always follows a refuse or an accept, which already sounded).
2. Hit has no source: `ship.damage` is never set. **Proposed:** drive it from block damage when the alarm section lands in the game.
3. Should mine, pickup and drop be silent while the pulse layer plays, leaving the music's percussion to carry the work? **Proposed:** try it in the listening pass; the trims per section are the place for it.

## Phases

1. Done: the demo's Events panel, the measures above.
2. The owner listens; levels and variants are adjusted from that.
3. Port with Music v2 (plan 66, phase of the game port): `makeCues` replaces `playCue` in `game/client/chip.js` behind `sound.cue(id, when, { pan, level })`, which keeps its signature, so `cuesOf` and the call sites do not change.

The game port exists: `game/client/cueset.js` behind `sound.cue` and `sound.loop`, with select, toast, zoomin, zoomout, found, linklost, mine, rock, scrap, thrust and drive wired; hit stays unwired. Nothing in the game is called a blueprint or can be forgotten: a learned block stays learned. The nearest thing is an unwelded frame, and deleting one is a scrap.

## Depends on

Plan 66 (the piece, its sections, the samples), plan 25 (the cue names and the one-system rules this keeps: one key, one clock, one motif, one space).
