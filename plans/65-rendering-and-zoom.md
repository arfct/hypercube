# Rendering and zoom: what it costs, WebGPU, and one continuous path

Written 2026-11-10, from a request to look at the 3D rendering, zooming and transitions: whether WebGPU would perform better, and how to make what is drawn simpler and more connected from one level to the next. An evaluation and a build order; no game code changed with it. Builds on plan 20 (one scene, one camera, the zoom path), plan 39 (the sky), plan 59 (detents, build mode) and plan 60 (zoom goes to the vehicle).

Amended 2026-11-21: a move that changes the camera's elevation (overhead to the three-quarter view on landing or in build mode, a tilt) takes at least 250 ms plus 6 ms a degree, 610 ms for overhead to 30 degrees, with the elevation on a sine ease, so it peaks at 154 degrees a second where it peaked at 490 to 602; and the load's warm-up draws every hidden object once into one pixel of the canvas, so build mode's first frame no longer links a shader and uploads 130 KB (`client/render/camera.js` `tiltMs`, `client/render/index.js` `compile`; `scripts/zoom-capture.mjs` captures build mode from the overhead ship tier in orbit).

## Summary

The renderer is not the bottleneck and WebGPU would not make it faster. A frame costs about 1.6 ms of script and under 1 ms of GPU against an 11.1 ms budget, at every tier and through every transition. In a spike, three's WebGPU renderer was equal or slower than its WebGL renderer in every case but one. The recommendation is to stay on WebGL and revisit when a condition below is met.

What needs work is continuity. The scene is already one scene under one camera, but what is visible is switched by tier, so things pop: the ground disappears on the first frame of a zoom out, the screen is bare for a quarter of a second in both directions between planet and surface, and the ground arrives a quarter of a second after the camera has stopped. The proposal is to drive visibility from the zoom itself, keep one object per thing, and stop rebuilding the surface on every return.

## How it was measured

- The client at origin/main 337acde, built unchanged apart from one line exposing the view to the profiler, against a local server. Headed Chrome 157 on a Mac with an Apple M5 Ultra and a 90 Hz display. GPU acceleration confirmed from the WebGL renderer string (`ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Ultra)`) and the WebGPU adapter (`apple, metal-3`).
- 600 frames at each tier, and 2.5 s from the trigger of each transition, at 1280 x 800 (DPR 1) and 390 x 844 (DPR 2, a 780 x 1688 buffer). Per frame: the interval, the time inside the frame callback, GPU time from `EXT_disjoint_timer_query_webgl2`, draw calls, triangles and buffer uploads counted at the GL calls, and heap growth.
- The world: one sector, a surface base of 161 pieces, an 8-piece vehicle beside it, one depot in space. A larger world would cost more; nothing here measures that.
- Every frame interval is the display's (median 11.1 ms), so the costs below are the script and GPU milliseconds, not the interval. Runs with the frame limit off were discarded: frames were submitted without being presented, and a shader compile read as 1.9 s that takes 35 ms with the limit on.

## The system as built

One `THREE.Scene`, one perspective camera whose lens follows the frame's half-height (`render/camera.js`), a second scene and camera for the sky, and three render calls a frame (sky, world, then an overlay layer after a depth clear). World units are the system's; the frame's half-height runs from 0.057 at the vehicle to 15,000 at the galaxy, 18 doublings. About 300 objects exist (66 meshes, 235 line objects) and 20 to 32 are visible, 127 at the galaxy; 112 to 126 geometries, 8 to 10 shader programs, at most one texture (the fog), 18 to 44 HTML labels.

| Tier | Half-height | Draw calls | Triangles | Line segments | Script ms (median, p95) | GPU ms | Uploads a frame |
|---|---|---|---|---|---|---|---|
| Galaxy | 6,000 | 93 | 1,182 | 1,126 | 1.6, 2.0 | 0.29 | 12 buffers, 3.1 KB |
| System | 446 | 37 | 2,258 | 2,243 | 1.6, 2.1 | 0.27 | none |
| Planet | 19.1 | 20 | 2,074 | 1,742 | 1.5, 2.4 | 0.54 | 2 buffers, 3.0 KB |
| Surface | 0.54 | 28 | 16,680 | 15,170 | 1.6, 2.0 | 0.24 | 5 buffers, 3.3 KB |
| Ship, on a surface | 0.057 | 27 | 16,678 | 15,170 | 1.6, 2.4 | 0.11 | 5 buffers, 3.3 KB |
| Build mode, a base | 0.34 | 31 | 16,680 | 17,446 | 1.7, 2.1 | 0.81 | 5 buffers, 3.3 KB |
| Planet, ship in orbit | 19.1 | 27 | 3,218 | 2,622 | 0.3, 0.4 | 0.53 | |
| Ship, in orbit | 4.0 | 15 | 3,162 | 2,596 | 0.3, 0.4 | 0.73 | |

At 390 x 844 the counts are the same (100 draw calls at the galaxy), script 1.4 to 2.2 ms, GPU 0.14 to 0.99 ms. With Chrome's 4x CPU throttle on, script is 2.4 to 2.6 ms median, 4.2 ms p95, 6.9 ms worst. No real phone was measured.

Every step between tiers is one tween of the camera pose over 500 ms (`MORPH_MS`), whatever the distance: galaxy to vehicle, a 100,000 times zoom, takes the same 500 ms as planet to system. A zoom inside a tier eases over 120 ms. Nothing is reloaded and no scene is swapped; what changes is which objects are visible, decided each frame from the tier (`galaxyOn`, `systemOff`, `orbitsOn`, `hiddenBody`, `settled`, `asGrid` in `main.js`).

| Transition | Worst frame, script ms | Largest upload | What switches, and when |
|---|---|---|---|
| Ship to surface, and back | 2.6, 3.1 | 3 KB | Nothing. One zoom, about 110 ms. |
| Surface to planet | 2.8 | 3 KB | Ground, base and vehicle go on the first frame and the surface's geometry is disposed. The body shows from about 280 ms. |
| Planet to surface | 11.9 | 775 KB | The body goes at about 220 ms. The ground is rebuilt and shown at about 740 ms, 250 ms after the camera stopped at 489 ms. |
| Planet to system | 3.0 | under 10 KB | Orbits and the other planets arrive in three steps between 256 and 322 ms. |
| System to planet | 2.8 | 5 KB | The same three steps removed, 178 to 244 ms. |
| System to galaxy | 3.7 | 8 KB | Galaxy objects are on from the first frame (129 draw calls with both drawn); the system is switched off at 511 ms, the frame after the camera stops. |
| Galaxy to system | 2.8 | none | The galaxy goes on the first frame. |
| Ship to build mode, and back | 3.4, 4.9 | 522 KB | About 520 KB of geometry is rebuilt each way (which object was not traced). Beside a base the frame moves to the base. |
| Galaxy to ship | 5.5 | 775 KB | All of the above; ground at about 845 ms. |
| Quarter turn, tilt | 2.8, 3.0 | 3 KB | Nothing. |

Frame intervals through all of these: median 11.1 ms, p95 12.0 to 13.1 ms, worst 15.1 ms. The one long frame found is the first time a surface is shown after a load, 34.8 ms, most likely its shader compiling (with the frame limit off the profile puts that time in `getProgramInfoLog`).

## Findings

1. **The frame has nine tenths of its budget spare.** The main thread is 9 percent busy at the surface tier. A renderer change cannot buy a visible gain here.
2. **Half the script time on a surface is one button.** In a 5 s profile at the surface tier, 231 ms of 457 ms busy is `extractorCell` (`sim/world.ts`), reached from `canBuildExtractor` in `barActions` (`client/actions.js`), which runs every frame to decide whether Extract is grey. It scans the base's grid against every piece, so it grows with the base. That is about 0.5 ms a frame, and the reason a frame costs 1.6 ms on a surface and 0.3 ms in orbit. Next are label layout (`getBoundingClientRect`, 20 ms) and three's matrix updates (13 ms).
3. **The surface is thrown away on every zoom out and rebuilt on every return:** 775 KB of geometry and a 12 ms frame (17 ms throttled).
4. **Rings, trails and outlines are rewritten every frame.** Their vertices are recomputed in world units: 56 line buffers a frame at the galaxy (a 24-point ring per sector), of which 12 are uploaded, and 6 on a surface, 5 uploaded. A unit circle under a transform uploads nothing.
5. **About 170 to 250 KB of short-lived objects a frame** (the anchors map, spread arrays, mapped trails), 15 to 22 MB a second. Collection took 8 to 10 ms in 5 s, so this is tidiness, not a fault.
6. **Draw calls are low because pieces are already merged** per structure and shade. Pieces are not the cost; about 9,400 of the surface's 16,680 triangles are the rock and fog that arrive with the ground.
7. Found on the way: the debug hook `__dbg("galaxy")` throws (`galaxyZoom is not defined`).

## The seams

Frame strips of each transition were captured at both sizes and are kept with the evaluation, not in the repo (Open 6).

| # | Where | What is seen |
|---|---|---|
| 1 | Surface to planet | The ground, the base and the vehicle vanish on the first frame. The screen holds only stars for about 290 ms. The body then appears face-on as a square and turns to its resting pose after the camera has stopped. |
| 2 | Planet to surface | The body goes at about 220 ms and the frame is bare. The base shows at about 490 ms, is gone at 580 and 660 ms, rises from flat at 740 ms; fog, then the ground, arrive after it. Confirmed by two capture methods. The cause of the base going and coming back was not found. |
| 3 | System to galaxy | The system shrinks to a point and is cut on the frame the camera stops. Coming back, the galaxy is cut on the first frame instead: the two directions differ. |
| 4 | Planet to system | Orbits and planets are added in three visible steps mid-tween. |
| 5 | Planet to ship, in orbit | The body is swapped for an outline ring and the ship's arrow mark for its block grid, both at about 256 ms. |
| 6 | Ship to build mode beside a base | The frame leaves the vehicle for the base. |
| 7 | Every step | One 500 ms tween for any distance, so the long steps read as cuts. |

The design already intends 1 and 2 to be continuous: the surface is a face of the body, and the body is posed into that face as the camera closes (`render/faceground.js`). The seams come from the gates round it: the surface exists only while the tier is the surface, and the ground waits for the face blend to pass 0.98, which trails the camera on its own 150 ms ease.

## WebGPU

three is 0.185.1 and ships `WebGPURenderer` (`three/webgpu`). What the client uses that would not port: two `ShaderMaterial`s, the grid's fading lines (`render/grid.js`) and the sky (`render/starfield.js`, GLSL 3), which would be rewritten as node materials. No `onBeforeCompile`, no `EffectComposer`, no wide-line materials. Everything else is `MeshBasicMaterial`, `LineBasicMaterial`, one `LineDashedMaterial` and one `DataTexture`.

The spike (outside the repo): a base of N whole-cell pieces with edge lines, a 128 x 128 surface patch with about 2,700 rock boxes and its grid, and 6,000 stars as points, drawn three ways, under three's WebGL renderer, its WebGPU renderer, and that renderer's WebGL 2 fallback. Script time is the render call; GPU time is the timer query or WebGPU's timestamp query. 1280 x 800, median of 600 frames.

| Scene | Draw calls | WebGL script, GPU ms | WebGPU script, GPU ms | WebGPU renderer on WebGL 2 |
|---|---|---|---|---|
| 300 pieces, merged (as the game draws) | 9 | 0.1, 0.16 | 0.3, 0.19 | 0.3, 0.41 |
| 3,000 pieces, merged | 9 | 0.0, 0.18 | 0.2, 0.23 | 0.1, 0.46 |
| 30,000 pieces, merged (360,000 triangles) | 9 | 0.2, 0.44 | 0.4, 0.48 | 0.3, 0.84 |
| 300 pieces, an object each | 605 | 1.1, 0.19 | 1.6, 0.25 | 1.8, 0.58 |
| 3,000 pieces, an object each | 6,005 | 3.9, 0.44 | 5.4, 0.56 | 6.5, 6.57 |
| 30,000 pieces, instanced | 7 | 0.2, 0.75 | 0.4, 0.55 | 0.3, 1.43 |
| 300 merged, at 390 x 844 DPR 2 | 9 | 0.2, 0.51 | 0.4, 0.83 | 0.4, 2.05 |

At 30,000 pieces the base covers the patch, so that row draws no rock. An earlier run of the 6,005-call case gave WebGL 3.6 ms and WebGPU 13.1 ms with dropped frames, so that row varies between runs; WebGL was ahead both times. WebGPU won one cell, GPU time for 30,000 instances. The added bundle is 307 KB minified, 99 KB gzipped, on a client of 1,229 KB (363 KB gzipped).

Browser support, from the gpuweb implementation status page and not tested on devices: Chrome 113 on desktop and 121 on Android 12 and later (ARM, Qualcomm, Intel GPUs); Safari 26 on macOS and iOS 26; Firefox on Windows and macOS only. An iPhone below iOS 26 would get the WebGL 2 fallback, which measured 2 to 2.5 times the GPU time of the renderer in use now. three's manual still calls `WebGPURenderer` experimental.

**Recommendation: wait.** There is no time to win, the fallback path is slower than today's, and the cost is two shader rewrites, a check of every line type under the new renderer (line loops, dashes, the layered depth clear and the fog texture were not tried in the spike), and 99 KB. Reopen when one of these is true: three drops the experimental label; a feature needs compute (fog or particles on the GPU); or draw calls pass about 1,000 a frame for a reason instancing cannot fix.

## Proposed

1. **One zoom line.** The zoom is one number, the log of the half-height, 18 doublings from vehicle to galaxy. A tier is a named range on it. Plan 59's detents stay as stops on the line.
2. **Visibility comes from the zoom, not the tier.** Each kind of object has a band on the line and fades in and out over half a doubling at its ends: orbits, the other planets, the galaxy's lanes, labels. This replaces the six tier flags, removes the stepped arrivals (seam 4) and makes both directions the same (seam 3).
3. **One object per thing at every zoom.** A ship is its block grid, drawn no smaller than a mark and crossing to the mark below about 12 px. A base the same. A body is the one solid on its vertex at every zoom, as now; in orbit at the ship tier it keeps its swap to the outline ring, timed so the ring and the ship's grid arrive without a pop (Settled 3).
4. **The ground belongs to the body's face.** It is present, at the cells the crew has seen, for the whole descent and the whole ascent, fading with the face blend instead of waiting for it. The surface last shown is kept, not disposed.
5. **A step's length follows its distance:** about 60 ms a doubling, between 200 and 900 ms.
6. **Three drawables, not twelve.** `render/index.js` makes twelve kinds of object (station, body, circle, trail, loop, box, outline, flag, square, polyline, lattice, subcell). They become solids (pieces and bodies through one pipeline, rock instanced), strokes (one polyline with dash, fade and pixel width, rings as a unit circle under a transform) and labels. One line style, so a hairline is the same hairline at every level.
7. **Interface work leaves the frame.** The bar's actions are computed when the state or the selection changes; label sizes are cached.

All of it keeps the rules: whole-cell pieces, three layers, a body as a single solid on a vertex, orbits as circles. No floating origin is proposed: the vehicle is drawn about 165 units from the origin at a step of 0.015 with no jitter visible in the captures, and the galaxy is already placed relative to the current sector.

## Order of work

| Phase | What is built | What it removes |
|---|---|---|
| 0 | Bar actions on state change; cached label sizes; unit-circle rings; keep the last surface; compile the surface's shader at load | The per-frame `extractorCell` (about a third of a surface frame), 5 to 12 uploads a frame, the 775 KB rebuild on every return, the 35 ms first frame |
| 1 | The ground shown through the descent and the ascent; the base's disappearance found and fixed; the galaxy faded both ways | Seams 1, 2 and 3; the `settled` gate |
| 2 | The zoom line, bands and fades; step length by distance | The six tier flags; seams 4 and 7 |
| 3 | One object per thing: ship and base level of detail, the ring swap in orbit timed with the grid, rock instanced | Seam 5's pop; the separate mark and grid objects |
| 4 | Three drawables; the scene code moved out of `main.js` (3,525 lines) into `render/` | Nine object factories |

Phase 0 changes nothing on screen and can land first. Phases 1 and 2 each end with the frame strips recaptured.

## Risks

- `main.js` is being edited on other branches; phase 0 lands after they merge.
- Fades need transparency, and transparent lines over filled faces sort by object. The offset fills and line order need checking at each band edge.
- Showing the ground earlier shows information earlier. It shows only seen cells, as now.
- Reduced motion must still cut, with no fades.
- Tests read `morphing`, `faceBlend` and `settled` through the debug hook and will need the new names.
- Every number here is from one fast desktop GPU. A phone could put the cost elsewhere, most likely in fill at DPR 2.

## Settled

1. A wheel or a pinch stops at each tier's end, as plan 59 Settled 3 has it; zooming straight through the tiers is left out for now. The step's frames are still made continuous.
2. A step's length is set by how far it zooms (Proposed 5), not a fixed 500 ms.
4. Build mode beside a base frames the base when building the base; building the vehicle stays on the vehicle.
5. WebGPU waits, on the three conditions for reopening.
6. Frame strips may go in `plans/img/`.
3. In orbit at the ship tier the body keeps its outline ring (Proposed 3's fade is not built); only the swap's timing is smoothed so the ring and the ship's grid arrive without a pop.

## Not measured

A real phone or any other GPU; Safari and Firefox; a world with many bases, players or sectors; a warp between sectors; landing and pad docking; the builder figure and shots; memory over a long session; the spike's line loops, dashed lines, layered depth clear and fog texture under WebGPU.

## Depends on

Plan 20 (the scene, the camera, the zoom path), plan 39 (the sky), plan 54 (fog and seen cells), plan 59 (detents and build mode), plan 60 (zoom goes to the vehicle), plan 02 (the renderer decision, which this does not reopen).

## Exit test

- A capture script in `scripts/` that records the per-frame timeline and a frame strip of every transition at 1280 x 800 and 390 x 844.
- In that timeline: nothing becomes visible or hidden after the camera has stopped; no frame between planet and surface draws neither the body nor the ground; surface to planet and back uploads under 50 KB.
- The surface tier's script time is at or under 1.0 ms median on the machine above.

## Built

2026-11-11, on the branch `render-phases`, the five phases in order, one or two commits each. Numbers are from `game/scripts/zoom-capture.mjs` on an Apple M5 Ultra, Chrome headed on a 90 Hz display with the frame limit on and `prefers-reduced-motion: no-preference` emulated, real clock, 600 frames a tier, at 1280 x 800 (DPR 1) and 390 x 844 (DPR 2, emulated on the same machine). "Before" is `main` at `adc76ba` with only the capture hook added. The world differs from run to run (a new seed each), so a step's length moves by a frame or two with the planet's size. The frame strips of every step, before and after, are in `plans/img/65/` (`before-*.png`, `after-*.png`: the top row 1280 x 800, the bottom 390 x 844).

| Phase | Built |
|---|---|
| 0 | The bar's actions are worked out when what they read changes (the state received, the selection, the focus, the mode), not each frame, which takes `extractorCell` out of the frame. A label's size is read when its text or the type's size changes. Rings, squares, the block outline and orbit trails are unit shapes under a transform; a polyline with nothing to draw uploads nothing; a ship's trail is rewritten only when it has a new point. The surface last shown is kept hidden instead of disposed. Every material in the scene is compiled at load. `__dbg("galaxy")` no longer throws. |
| 1 | The ground (fill, lattice, edge, rock, fog, fields, bases, vehicles) is drawn for as long as the body is turned into its face at all, its opacity following the turn and whole by half of it; the turn is a function of the frame alone, so nothing changes after the camera stops, and the `settled` gate is gone. The base going and coming back on the way down had one cause: the body, while turning, was drawn in the same pass as the ground, and its faces hid the base on some frames. The body now draws in a pass of its own under the world while it turns. The galaxy and the system cross-fade on the zoom line, the same out as in. |
| 2 | `render/zoom.js`: the zoom as one number, an edge in the middle of the gap between two tiers' framings with a fade of at most half a doubling, and a band per kind (the galaxy; the system; the planets' orbits; the moons' orbits; the close band). The orbits no longer arrive in steps. A step's length is 60 ms a doubling, between 200 and 900 ms; build mode's tilt takes at least a turn's 350 ms. Under reduced motion every opacity is whole or nothing and every step is a cut. |
| 3 | Your ship is one solid at every zoom: a mark of its own pieces far off, the same pieces on its grid at the ship tier, its place, turn and size blended between the two across the close band; the separate grid object is gone. In a planet's space the body gives way to its outline ring over the same fade (Settled 3). Rock is one unit box drawn once per block. A base was already one object at every zoom and is unchanged. Also out of the frame: the key of a grid's pieces (once per state), the screen-reader text of the telemetry (written on change), the measuring of the top-left column (on resize). |
| 4 | Three drawables: `view.solid()` (`render/solids.js`), `view.stroke()` (`render/strokes.js`), `view.label()` (`render/labels.js`); the twelve factories are gone and `render/index.js` is 159 lines (the renderer, the passes, the fades). The map's scene and its frame are in `render/scene.js` (1,154 lines); `main.js` is 2,670 lines, from 3,766. |

| Measure | Before | After |
|---|---|---|
| Script time a frame at the surface tier, median (p95), 1280 x 800 | 1.4 ms (2.0) | 0.9 ms (1.3) |
| The same at 390 x 844 | 1.6 ms (2.1) | 0.9 ms (1.4) |
| Script time, median, ship, planet, system, galaxy, 1280 x 800 | 1.5, 1.3, 1.3, 1.5 ms | 0.9, 0.8, 0.8, 0.9 ms |
| Uploaded to the GPU, surface to planet and back | 991 KB (181 out, 810 back) | 0 KB |
| Uploaded during a zoom inside the surface tier, a turn, a tilt | 124 to 174 KB each | 0 KB |
| Uploaded, system to galaxy; galaxy to the vehicle | 420 KB; 792 KB | 5 KB; 0 KB |
| Uploaded entering build mode on a base; leaving it | 709 KB; 584 KB | 132 KB; 0 KB |
| Frames between planet and surface drawing neither body nor ground | 13 out, 11 back (12 and 14 at 390 x 844) | 0 |
| Things shown or hidden after the camera stopped | planet to surface: ground and rock, 233 ms after; system to galaxy: the star, planets, bodies, depot and moon orbits, a frame after | none in any step |
| Worst frame's script time, planet to surface | 9.3 ms | 1.5 ms |
| Step length: zoom inside the surface tier; surface to planet; planet to system; system to galaxy; galaxy to vehicle | 133; 517; 517; 517; 517 ms | 133; 233 to 317; 300 to 433; 233 to 250; 900 to 917 ms |
| Worst frame of the first load, 1280 x 800; 390 x 844 | 25.5; 47.5 ms | 24.6; 43.3 ms |

The exit test, as `zoom-capture.mjs` asserts it (it exits non-zero otherwise): nothing becomes visible or hidden after the camera has stopped, in any of the 16 steps at either size; no frame between planet and surface draws neither the body nor the ground; surface to planet and back uploads 0 KB at both sizes; the surface tier's script time is 0.9 ms median at both sizes (headed, frame limit on; over four runs it was 0.8 to 0.9 ms at 1280 x 800 and 0.9 to 1.0 ms at 390 x 844, which is at the limit, not clear of it); under reduced motion each of 12 steps is a cut, the camera still and nothing part drawn two frames later. `npm test` is 59 files (57 fast, 2 slow), `npm run test:live` 3, with `scripts/zoom-path.mjs` added for the zoom line's arithmetic.

Not done, or not as proposed:

- Two booleans derived from the bands remain in the frame (`galaxyOn`, the galaxy's band over a half; `systemOff`, the system's band at nothing) where a thing has two forms rather than an opacity: the ship's mark at the galaxy's scale, labels, picking anchors. `orbitsOn`, `settled`, `asGrid` and the tier test behind `hiddenBody` are gone.
- Entering build mode on a base still uploads about 130 KB in one frame of 18 ms at 1280 x 800: the base's pieces are rebuilt with their frames and the picker opens. It was not looked into.
- The first load's worst frame is not better at 390 x 844 (43 ms); compiling the materials at load moved no cost that the capture can see there.
- `render/scene.js` and `main.js` import each other: the scene reads 67 of the app's bindings (the state, the focus, the selection, the edit tool's objects, the frame's other steps such as the telemetry and the gamepad) and writes 6 through setters, and `main.js` imports 65 names back. The frame loop moved whole; splitting input and telemetry out of `draw()` and narrowing what the scene reads is left.
- A line's pixel width is still WebGL's one pixel; strokes have no width option.
- Labels do not fade: a label shows from half of its thing's opacity.
- Proposed 3's "crossing to the mark below about 12 px" is built as a blend across the close band, not a pixel threshold.
- Not measured: a real phone, Safari, Firefox, headless timings (headless Chrome throttles frames; the capture's timings are headed), a warp, landing and docking.
