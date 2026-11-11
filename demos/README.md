# Demos

Playable sketches that test one piece of the design. They are not the proposal, and where a demo and the page disagree, the page is current. Each demo is a single HTML file, served by Pages beside the page.

## `sound.html`: the chip and the score (plan 25)

Live at https://arfct.github.io/exo-space/demos/sound.html. The listening demo for [plans/25-sound.md](../plans/25-sound.md): a four-channel chip on native Web Audio nodes with every cue from the plan's table on a button and its program editable in place, and the score `music(seed, t, tier, activity)` with pickers for star class, seed, tier and activity and a readout of the key, the cycle, the bar and the cells. Sim time is stood in by the wall clock (seconds since midnight UTC), so two tabs with one seed show the same bar. Samples are cut from the Versilian Community Sample Library (CC0) by `sound/build-samples.mjs` into `sound/samples/` (Opus and AAC; the source wavs are not committed). `window.exoSound.renderOffline(seconds, { tier, activity, cues })` renders an excerpt offline for tests and listening.

## `music-v2.html`: the continuous score (plan 66)

The listening demo for [plans/66-music-v2.md](../plans/66-music-v2.md), self-contained and separate from `game/client`. One piece for each sector (seed, star class, lanes from home) on absolute time, so two tabs with the same settings are in the same bar: 16-bar periods of four chords by function with voice-led pads, a two-bar theme chosen by rule from 32 seeded candidates and stated, answered and varied in four-bar phrases, and the sections still, drift, work, travel, arrival and alarm landing on bar or phrase lines under a zoom ceiling. Horn, reed and pads are synthesized; harp, kalimba, frame drum and shaker come from the Versilian Community Sample Library and the viola section from VSCO 2 Community Edition (both CC0), cut by `sound/build-samples.mjs`. The Measure panel renders offline and prints loudness, spectrum and the line's interval and repetition figures beside the plan's targets; `window.exoMusic` exposes `piece`, `plan`, `phrase`, `scoreStats`, `render` and `layerLoudness` for scripts.

## `resources.html`: the resource chain on a planet

Live at https://arfct.github.io/exo-space/demos/resources.html. Generated in Google AI Studio and committed unchanged on 2026-10-25.

You fly a lander with planet gravity (arrow keys or WASD, Space to deploy; touch buttons on phones), buy structures at Storage, and drop them on the surface. The starter base is two T1 Extractors, a T2 Extractor, an Attractor, a Refiner and Storage, in that order along the surface.

How the chain works in the code:

| Piece | Behaviour |
|---|---|
| T1 Extractor | Throws one ore every 3.2 s, up and to a random side. |
| T2 Extractor | Throws one ore every 1.8 s, 1.4 times as fast. |
| Attractor | Accelerates every airborne ore within 380 units toward its own position, harder the closer it is (`(1 − d / 380) × 260`). Ore that comes within 16 units is absorbed. |
| Refiner | No behaviour of its own. Ore an Attractor absorbs pays 1 credit, 2 if a Refiner stands within 0.12 rad of the Attractor, and 6 if Storage also stands within 0.12 rad of that Refiner. A beam is drawn between them. |
| Storage | Required within 0.15 rad to buy a structure. |

The Attractor does not match the intended design. It is a point of attraction beside the Extractors, so their ore arcs overhead toward it and appears to drop into the Refiner next door. In the code, ore only ever enters the Attractor; the Refiner and Storage add a credit bonus for standing nearby, and no ore moves through them. The page's own definition, "pulls loose ore in its radius into adjacent Storage", is also unreviewed (see [decisions.md](../docs/decisions.md), "Proposed by the page, not decided").

## `starfield.html`: the sky camera of plan 39

Live at https://arfct.github.io/exo-space/demos/starfield.html. Written for [plans/39-starfield.md](../plans/39-starfield.md); standalone WebGL 2, no dependencies.

One sky camera with a pose per view: System and Planet keep the camera at S on the three-quarter axis, D system radii from the sun, and only turn and zoom; Follow ship puts it above the ship looking down with the cockpit's 40 degree lens; a tap on a planet or the ship, or the buttons, tween the pose. Stars sit on one to three shells (4, 10 and 25 radii) and the octaves are magnitude bands with the limit set by the lens, so the count per screen area holds across zoom and the bright stars stay bright. The sun, orbits, planets and ship are drawn through the same camera, so the world and the sky can be checked against each other: a pan turns the sky by the camera's turn, a zoom spreads it about the target, a move of the ship drifts the near shell against the far. Toggles: Stars infinity (the default and the plan's choice: the camera's position moves nothing, only its turn) or shells (the depth that was tried and dropped, kept for comparison); Follow pinned (the default: the camera sits at a fixed point D out on the follow axis and turns to track the ship as the system camera tracks a planet, with the planet level's kind of lens, so the ship's motion moves the sky) or riding (the camera travels with the ship close above it with the cockpit's lens: a translation, so the sky stays put). Sliders: shells (how many), D, density (the system level's limit magnitude), follow tilt (90 overhead, down to 30, which is the system axis and so no turn), ramp (the magnitudes over which a star comes up to its brightness, on a smoothstep; half the ramp is added to the limit so a longer ramp dims rather than removes). The HUD's SKY line reads the sky's turn rate in degrees and screens a second. The HUD's MOVE line reports what the last move did to the sky: the camera's turn in degrees, the near shell's parallax, the lens ratio. `?seed=` picks the field.

## `rotation.html`: the rotation controls of plan 42

Live at https://arfct.github.io/exo-space/demos/rotation.html. Written for [plans/42-rotation.md](../plans/42-rotation.md); standalone, Three.js from unpkg.

One asymmetrical piece in its cell (a wedge, low side toward west, with a cyan fin on its north end and a peach block at its low edge) so every one of the 24 quarter-turn orientations looks different. W and S pitch, A and D yaw, Q and E roll, Backquote resets, Z undoes; each turn animates over 120 ms. Camera axes (the default) take pitch from the camera's right and roll from its forward, both snapped to the grid; at the 45 degree views the two grid axes tie, and the demo breaks the tie toward the axis clockwise of the camera's right, which the HUD names (PITCH: ABOUT N-S). World axes fixes pitch to east-west and roll to north-south for comparison. The arrows and View buttons turn the view a quarter and T steps the tilt (30, 60, 90), so the frame rule can be tried at every view. The tile bottom right is the touch control: a swipe across yaws, up or down pitches, a swipe round its edge or a two-finger twist rolls, a quarter per 32 px or per 45 degrees of arc, the axis locked by the first 12 px; a long press resets. The HUD reads the orientation index and where the piece's top, low side and fin point. The page draws on demand: a frame runs only while a turn or a view move is in flight, so an idle tab costs no CPU.


## `jgs-ui.html`: the HUD in the jgs font, plan 24

Written for [plans/24-jgs-ui.md](../plans/24-jgs-ui.md); standalone, with jgs5, jgs7 and jgs9 converted from the TTFs into `fonts/jgs/` (SIL OFL 1.1, Adel Faure, `OFL.txt` beside them).

Draws the three panels of the HUD mock (SYSTEM, AUTOPILOT ENGAGED, FLIGHT TELEMETRY), a map label and a row of buttons into one 46 × 35 cell grid over a stand-in world of grid lines and orbits, with a Canvas 2D blitter that rasterizes each glyph once at its native size, thresholds it to 1 bit and draws it at an integer device-pixel scale. Panel fills are snapped to the frame's stroke; titles and the map label carry a one-pixel halo in the world colour. DOCK, SCAN and LAND activate and show in the LAST readout, AUTO toggles, WARP is disabled; input goes through transparent `<button>` elements over each hit rect, grown to 44 px on coarse pointers and 24 px on fine ones. Live at https://arfct.github.io/exo-space/demos/jgs-ui.html. Pickers: face (jgs5, jgs7, jgs9, whose frame glyphs the demo builds from one-pixel strokes, and the vector face `jgs_Font`, drawn antialiased at any scale), scale (1 to 3 in halves; the bitmap faces round to whole device pixels per font pixel), scale, the `─` substitution (off shows jgs7's misaligned line), panel fill (opaque, translucent, none), title protection (halo, chip, plain), the spaces around the title (none by default, or both sides), halo on world text, and a toggle that outlines the hit rects. The demo scrolls in its own box: drag with a finger or the mouse, from anywhere, including from a button, which then releases without acting. The rasterizer runs at page load with `fillText`; the plan replaces it with an atlas built from the font outlines.

## `face-surfaces.html`: surfaces as the body's faces

A prototype for surfaces that match their face in shape and size; standalone, no dependencies. The solids are baked from `game/client/render/polyhedra.js` by `node game/scripts/build-face-demo.mjs` (rerun it after a change to the solids or the sim's shape list).

Each card shows one shape standing on its pole vertex, with the pole axis, the chosen face and its neighbours, and the face as a map at true size: cells from the body's radius at one scale (a cube of radius 1150 has 65,536), the neighbours unfolded flat across their shared edges and dimmed. Coordinates are centred on the face's area centroid with north toward the pole; the tetrahedron's top face is square to the pole axis, so its north falls back to the prime meridian. A border range runs along every edge, 7 percent of the radius in cells (3 to 20), its depth and height from 3D noise sampled on the body, so a range matches on both sides of an edge; each edge has one pass, placed by a hash of the edge's two vertices so both faces agree. Interior rock is the same noise at a coarser scale. Ore fields stay clear of the range by its widest reach plus their radius and 2 cells. A base asked for beside the first edge (dashed) slides inward until its 12 by 12 cells are on the face and clear (solid). Shapes whose faces differ by more than 4 times in area are left out of the picker and listed. Buttons: radius (moon 60, 300, 1150, 2000), neighbours, passes; each card picks a shape and steps through its faces. `?shape=a,b&face=n,m&r=&only=&fit=` set the cards for screenshots.
