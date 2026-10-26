# exo*space, game v0

The page's v0 toy (section 08) on the map layer, plus piloting. One sector from one seed, a WebSocket server that runs the sim on a Cloudflare Durable Object, a Three.js client that draws it in the page's look. Two people connect, send ships to planets, build an Extractor, watch ore spill, scoop it, haul it to the hub. The view is one nested zoom of one scene (plan 20, decisions 13 to 15): system, planet, face, with the hub as a station focus.

## Play

https://exo-space.arfct.workers.dev

Open it in two tabs (or two browsers). The root redirects to `/w/home`; any `/w/<id>` is its own world, generated from the id as the seed. Each tab asks for a name once and keeps it in localStorage; two tabs with two names are two ships in one sector. The same name in two tabs is one ship seen twice.

The zoom path. The map opens at the system level: the star, the planets on their faded circular orbits, the hub, ships as marks. Tap a planet (or wheel in, or pinch out over it, or press +) and the camera tweens down to the planet level, that planet large and centred with what orbits it: ore, the extractor, ships. Tap it again (wheel, pinch, +) for the face level: the body is replaced by its surface, a 12 x 12 grid on the face that was nearest to up at that moment, with the face's own polygon as its edge. Tap your docked ship twice, or wheel in over the hub, for the station focus: the hub large with the ships docked at it. Zoom out (wheel, pinch in, the Zoom out button, Escape, or -) reverses each step; a station returns to the level it was entered from. Every step is one continuous move of the same orthographic camera, 550 ms, interruptible; nothing turns on the way in or out, so north keeps its screen direction. One finger or the mouse drags to pan at any level; the next step recentres.

The view controls, off the path: Rotate left and Rotate right (Q and E) turn the camera a quarter about the focus in a 350 ms tween; Tilt (T) toggles the elevation between 30 and 60 degrees; View from below (B, in the More menu) looks up from underneath. In the builder the same three buttons replace the earlier View N, E, S, W, which sat next to the slope's own N, E, S, W and were taken for them.

### Controls

One strip at the bottom holds the common buttons as Material Symbols Sharp icons at weight 100 (Apache 2.0, loaded from Google Fonts with `font-display: block` and an `icon_names` subset so no icon shows as text), icon-only at every width with the name in the `aria-label` and the `title`; the strip scrolls sideways rather than wrapping. The order buttons appear in the strip only while they apply (landed at a planet without an extractor, near ore, carrying cargo); the rest sit behind the More button (`more_horiz`) on the right, a popover above it in the page's palette that closes on a choice, a tap outside or Escape, with the keyboard shortcut in a dim tag on each row. The active state is chartreuse, disabled is dim. The builder keeps its text piece picker in a row of its own above the strip.

| Action | Icon | Where | Shortcut |
|---|---|---|---|
| Pilot (take the stick) | `rocket_launch` | map strip | W, A, D |
| Zoom to ship | `center_focus_strong` | map strip, while the ship is selected | |
| Zoom out | `zoom_out` | map strip | Escape, - |
| Rotate left | `rotate_left` | map and builder strips | Q |
| Rotate right | `rotate_right` | map and builder strips | E |
| Tilt | `3d_rotation` | map and builder strips | T |
| Build extractor | `precision_manufacturing` | map strip, landed at a planet without one | |
| Scoop ore | `front_loader` | map strip, near loose ore | |
| Haul cargo to hub | `local_shipping` | map strip while carrying cargo, else the map menu | |
| Damping: on/off | `speed`, filled when on | map menu | F |
| Cockpit view | `explore` | map menu | Z |
| View from below | `flip` | map menu | B |
| Return ship to hub | `home` | map menu | |
| Show away log | `history` | map menu | L |
| Open the surface builder | `architecture` | map menu | |
| Roof off | `roofing` | builder strip | R |
| Delete tool (tap or drag) | `delete` | builder strip | X |
| Undo | `undo` | builder strip | Z |
| Add 10 metal | `add` | builder menu | |
| Clear the site | `delete` | builder menu | |
| Back to the map | `map` | builder menu | |
| More | `more_horiz` | both strips, right end | |

Every name is checked against the Material Symbols metadata (`fonts.google.com/metadata/icons`); a new one is checked there, not taken from memory.

What to click:

1. Tap your ship (cyan label), then a planet. The autopilot launches, flies and lands. The planet's catalog entry appears top left once it is discovered. (A tap on a planet with no ship selected zooms to it instead.)
2. Landed at a planet, press Build Extractor. A cyan cube with a flag appears beside the planet and ore (peach cubes) starts spilling, one chunk per minute per Richness point, drifting outward.
3. Tap an ore chunk after selecting your ship, or press Scoop here while near that planet. The ship chases chunks until its cargo is full (20) or none are left.
4. Press Haul (in the strip while the ship carries cargo, in the More menu otherwise). The ship flies home, docks, and unloads; `HUB:` in the catalog counts the pile. Return docks without unloading.
5. Pilot takes the stick: A/D or arrows turn, W, up or space thrust, the three on-screen buttons do the same on a touch screen, and one finger (or the mouse button) dragged on the view boosts along the drag: the heading snaps to the drag direction, thrust is the drag length over 80 px, release is no thrust. Two fingers pan the camera from the ship; a pinch or the wheel zooms the cockpit continuously. The camera morphs to the cockpit, an overhead perspective (60 degrees) that follows the ship with north up: the tilt is the only rotation, the ship turns under a fixed frame and the heading line says where W will push. Cockpit (Z) gives that view without the stick. Escape hands the ship back and the camera morphs back to the level you were at. Thrust while docked or landed launches; a slow touch on a planet lands, a fast one bounces; drifting slowly near the hub docks.
6. Tap to navigate: while piloting, a tap on a planet, ore or the hub hands the ship to the autopilot (go, scoop or haul), which runs it to the speed limit and brakes to arrive; the stick drops, the cockpit stays, the telemetry shows TGT, EXE and ETA, the target wears a dashed square. The first key or drag takes the stick back.
7. Damping (F, in the More menu): on, a ship that is not thrusting slows at 0.5 per second of its speed and comes to rest; off, it coasts. It is a field of the ship on the server, so every tab reads the same DAMP line; the default is on.
8. Show away log (L, in the More menu) opens the history. New log lines show top right for 3 s and go; nothing stays on screen uninvited.
9. Close both tabs, wait, and come back: the fast-forward's lines show for 3 s and sit in the Log.

The telemetry follows Landroid's catalog format: STAR, CLASS, RADIUS, MASS, BODIES, the hub pile and the VIEW; one BODY block per discovered planet with TYPE, ATMO, FAUNA, FLORA, RICH; the ship block with the autopilot's TGT, EXE and ETA lines, ALT, THR, HDG, POS, VEL, DAMP, CARGO.

## Surface builder

https://exo-space.arfct.workers.dev/build.html, linked from the map's More menu. One player, local state only (localStorage), no server. Pick a piece (cube, slope, corner, inner corner), a profile (straight, convex, concave), a low side, a color and a layer, then tap a cell on a 12 by 12 large grid: a chartreuse dashed frame appears. The figure (a chartreuse square at the pad with the flag) takes one Metal from the pool, zips to the frame at 2 cells a second, welds for 0.4 s and returns, one load a trip, in Bolo's four states (plan 14); the pool starts at 20, Add 10 metal (in the More menu) refills it, a frame further than 10 cells from the pad waits as out of range. Tapping a frame takes it back; tapping a welded piece grinds it and returns its Metal. Roof off (R) lifts layer 3 as frames by 2.4 cells, the page's FIG. 03 treatment. Undo (Z) steps back through the last 50 taps, refills and clears; a load the figure is carrying for an undone frame goes home without a refund, since the restored pool already holds it. Rotate left, Rotate right (Q and E) turn the view a quarter in a 350 ms tween; Tilt (T) toggles 30 and 60 degrees of elevation. Taps snap on the 3 x 3 subgrid of plan 21 and v0 places the whole cell; the subcell lattice shows in the cell under the pointer. Verified on the deployed URL in headless Chrome with the Canvas renderer: six taps, two welds in nine seconds, the pool counting down, view E with the roof off; with the Three.js renderer, every piece and profile drawn, frames dashed, view E and the figure's trip.

## Run locally

```
cd game
npm install
npm run dev        # builds the sim into client/sim and bundles the client into client/dist, then wrangler dev on http://localhost:8787
```

Checks: `npm run check` (tsc for server and sim, node --check on every client file, the esbuild bundle), `node scripts/check-pieces.mjs` (every piece kind and profile built in Node), `node scripts/check-polyhedra.mjs` (all 25 body solids built with their face counts), `node scripts/sim-run.mjs <seed>` (the whole loop headless: go, build, spill, scoop, haul, fast-forward), `node scripts/probe-ws.mjs ws://localhost:8787` (two Node sockets counting ticks), `node scripts/two-tabs.mjs http://localhost:8787 /w/test out` (two headless Chrome tabs: one orders, one pilots, screenshots both), `node scripts/zoom-path.mjs <origin> /w/<id> out` (one headless tab driven by emulated touches down the zoom path, through the morph, a turn and a tilt, the damping toggle, a drag to boost and a tap to navigate, with a screenshot at each step and the camera sampled mid-move), `node scripts/shot.mjs <origin> <path> out.png [w] [h] [js]` (one headless tab, console and exceptions printed, a JS expression run before the shot; `CHROME_FLAGS="--disable-frame-rate-limit --disable-gpu-vsync"` unthrottles requestAnimationFrame for the bench). A touchEnd dispatched in the same instant as its touchStart reaches no pointer event in headless Chrome; the drivers hold a tap for 60 ms.

The first request to a fresh `wrangler dev` takes tens of seconds on a loaded machine; later ones are fast.

## Deploy

```
cd game
npm run deploy     # builds the sim and the client bundle, then wrangler deploy
```

`wrangler.jsonc` names the Worker `exo-space` on the Artifact account, serves `client/` as static assets with the Worker in front (`run_worker_first`, so `/w/<id>` serves `index.html` and `/parties/world/<id>` reaches the Durable Object), and declares the `World` class as a SQLite-backed Durable Object (`new_sqlite_classes`). No custom domain. Deployed 2026-10-26 from this branch; the URL above is the workers.dev one wrangler printed. A world stored by the earlier build is upgraded on load: ships get `damping`, bodies get their shape and spin from a fresh generation of the seed, and ships landed at a planet are re-seated on the planet's circular-orbit position.

## How it is built

- `sim/` is TypeScript with no Node or DOM APIs, shared by server and client. `tsc -p sim` emits ES modules into `client/sim/`, which is committed; CI rebuilds it and fails on a diff. `universe.ts` generates the sector and gives every planet's position as a function of time; `world.ts` holds the state, `step()` for one tick, orders, the autopilot and `fastForward()`.
- `server/index.ts` is one `World extends Server` from `partyserver` per world id, `hibernate: true`. The state is one JSON document under the key `world` in DO storage. While anyone is connected a `setInterval` steps the sim at 20 Hz (`DT` 0.05 s) and broadcasts the full state at 10 Hz; it saves every 5 s. When the last socket closes it saves and clears the interval. `onStart` (first connect, or any wake after eviction) loads the document and fast-forwards by the wall-clock gap since `savedAt`, then logs the lines. Clients ping every 5 s so a wake after hibernation restarts the loop; the gap, at most a few seconds, is fast-forwarded like any other.
- Fast-forward is closed-form past 120 s (below that it ticks): orbits are a function of time, an Extractor's spill is rate times elapsed (capped per planet, the newest chunks kept), ore drift and loss are a function of birth time, and an order in flight completes if its estimated arrival has passed (the ship is placed at the target, the build, scoop or unload applied) or is left in place and reported as still under way.
- Protocol, JSON over the socket. Client to server: `hello {name}`, `order {kind: go|build|scoop|haul|return, target?}`, `pilot {on, turn, thrust, aim?, damping?}` (`aim` is a heading the stick asks for directly, the drag to boost; `damping` sets the ship's field), `ping`. Server to client: `sync {state, log}` on connect, `you {ship}` after hello, `tick {state}` at 10 Hz, `error {text}`. The server is authoritative; the client extrapolates positions by velocity for up to 250 ms between ticks.
- `client/render/` is the renderer, below. `client/main.js` and `client/build.js` draw with it and are bundled by esbuild into `client/dist/` (git-ignored, built by `dev`, `deploy` and CI); the Worker serves `client/` as static assets, so the bundle is what the browser loads. The client's own code stays plain ES modules importing `three`.
- Identity: a name in localStorage, no accounts, no secret. Anyone with the URL can type any name.

## Renderer

`client/render/` draws the world with Three.js 0.185 (WebGL) in the page's look: faces are flat fills in the two dark shades with no lights (one `MeshBasicMaterial` per shade, polygon offset so lines sit on top), edges are one-pixel lines in the piece's colour, the background is eigengrau, and labels are HTML in IBM Plex Mono placed by projecting world points. Modelled on size.fyi's `scene.ts`: the two cameras at one distance, the projection morph, and the grid shader.

- Pieces (`pieces.js`): the page's height field, `topSurface(kind, dir, profile)` for box, slope, corner and inner corner in straight, convex and concave, closed into a solid by walls as on the page. Each (kind, dir, profile) is built once into triangles by shade, crease lines (faces more than 25 degrees apart) and contour hairlines (every second curve facet at 35 percent); `mergePieces()` lays any list of pieces into one geometry, so a station is three draw calls (faces, lines, contours) plus one for dashed frames, rebuilt only when a piece changes. Silhouette lines of curved faces are view-dependent and are not drawn; the contours carry the curve.
- Bodies (`polyhedra.js`, decision 15): each body is one of 25 solids named in the sim's `SHAPES` table, the five Platonic, ten Archimedean from their vertex coordinates and the ten Catalan duals of those (dual vertex = face normal over plane distance, hulled again), built once each as the convex hull (Three's `ConvexHull`) of the point set, coplanar triangles merged into polygon faces so the edges are the polygon's and not the triangulation's, unit circumradius, one vertex turned to point down so the body stands on its point. Faces take the page's shade by normal at build time, so the shading rides with the body as it spins (no lighting). `place(x, y, z, r)` sets the circumradius; `spin(a)` turns it about its axis; `spinAt(body, t)` in the sim gives the angle from the per-body rate and time, so there is no spin state. The pink ring is the body's own midline cross-section scaled out by 1.5 (`midlineSection()`: every edge crossing z = 0 gives a point, sorted by angle), so it has as many sides as the body has there: cube 6, octahedron 4, icosahedron 10; `scripts/check-rings.mjs` prints the count per shape. Orbits are `circle()`, 96 segments, lavender at 28 percent. The ship is the page's three-layer `ship()` as pieces, built once and turned with its heading.
- The face approximation: the face level draws the surface as a flat 12 x 12 grid on the ground plane, centred on the planet and moving with it, with the outline of the face whose normal was nearest to up when the level was entered (its loop projected to the ground at the spin of that moment, frozen for the stay), and hides the body. The grid is a square whatever the face's shape, north keeps its screen direction, and a ship the sim has landed at the planet's rim sits near the grid's edge. The real face would be tilted to the camera; this is the compromise plan 20 names.
- Cameras (`camera.js`): an orthographic camera for the map (azimuth 45 + 90k degrees, elevation 30 or, tilted, 60; from below, minus 30) and a perspective camera (vertical fov 40) for the cockpit at 60 degrees elevation at the same azimuth, north up, following the ship. Both stand at the same distance from the centre, `halfH / tan(fov / 2)`, so a projection switch is a tilt and a lens change. A zoom step, a quarter turn or a tilt is a tween of the pose (centre, azimuth, elevation, half-height; the half-height geometric) over 550 or 350 ms with an ease-in-out cubic, starting from the pose on screen so a new step interrupts the last mid-way. The projection switch is size.fyi's morph over 500 ms: the camera dollies out 50x toward the orthographic limit while the lens narrows, `fov = 2 atan(halfH / d)`, so every frame is a real perspective projection, and the orthographic camera takes over at the end. Where size.fyi interpolates 1/d and the half-height linearly, here both are interpolated geometrically, because the game's switch also zooms about ten times and linear steps put an 85 degree lens mid-way. Reduced motion makes every move a cut.
- The sky (`starfield.js`): Landroid has none (its VisibleUniverse draws only a world grid on Eigengrau), so this is the game's addition. Stars are at infinity: a pan moves them not at all; a zoom magnifies the sky about the screen centre; Rotate, Tilt and the pilot morph turn it 1:1 with the camera; it fades out between the planet and face framings. It is one full-screen quad under a `ShaderMaterial` (GLSL 3, depth test and write off), drawn before the world with `autoClear` off. Uniforms: `basis` (mat3, the camera's right, up and back axes, copied each frame), `fov` (radians: the real lens in the cockpit; in the orthographic views a synthetic `2 atan(halfH / D)` with D five system-level half-heights over tan 20 degrees, so the system level sees 8.3 degrees; over the morph the lens runs geometrically from the synthetic value to the cockpit's 40 so the ends meet with no step), `resolution` (device pixels), `seed` (uint from the world seed), `opacity`, `dpr`, `weights[13]`. The fragment builds the pixel's ray from its NDC, the lens and the basis, maps it to a cube face and a tangent-angle cell grid, and hashes (face, cell, octave, seed) with a PCG hash for a star: present with probability 0.35, offset inside the cell, bin (15 percent Eigengrau4 at alpha 0.9, 35 percent at 0.5, half Eigengrau3 solid, radii 1, 0.75 and 0.5 CSS px). The star is projected to pixels and shaded by a half-pixel smoothstep, a crisp one to two pixel dot at any zoom; the 2 x 2 cells nearest the ray are checked, so a star within a pixel of a face seam can be clipped on one side. Density holds across zoom by octaves: 13 grids of 48, 96, 192, ... cells per face edge, each star fixed in direction; an octave's weight follows its mean star spacing on screen, full from 48 CSS px up, thinning along `(4 (spacing / 48)^2 - 1) / 3` down to half that (the share that keeps the count per screen area constant between octaves), gone past 16 times the target; each star has its own arrival threshold from its hash, so new stars arrive dim one by one and a bright star stays bright. Thirteen octaves cover the zoom from the system level to the planet level on a 390 x 844 phone (half-height ratio about 300, lens 0.03 degrees); the desktop path needs ten. Measured on seed a at 1200 x 800 with the world hidden: 6.9, 5.8, 6.0 and 4.3 stars per 200 x 200 device pixels at the system, planet, station and cockpit views; a pan at the system and planet levels left every star in place; a zoom, a turn and the morph changed the set; the frame before the projection swap and the cockpit frame after it shared every star.
- The system grid is Landroid's: Eigengrau2 lines per cell with every tenth heavier; WebGL draws one-pixel lines, so the weight is opacity (the tenth at full, the rest at 45 percent), under the flashlight fade.
- Labels: HTML, placed per frame, with a priority (your ship 3, planets 2, other ships 1); after each render a pass hides any label whose box would come within 6 px of a higher one's, and a planet label hides when its box would sit on another body. Under 480 px of width a label is clipped to 72 px with an ellipsis.
- Body sizes: a body is drawn at its world circumradius with a 22 px floor, capped so no two can meet on screen at any orbit phase: the gaps between adjacent orbits are taken in screen pixels along the ground's depth axis (foreshortened by sin of the elevation, the tightest direction); each planet may take 0.4 of the smallest gap it touches, the star 0.5 of the innermost orbit, the hub cube 0.55 of its clearance from the outermost; when the cap bites the floor drops to 6 px (12 px for the hub). With orbits at least five cells apart the cap never bites a world-sized body. At 390 px of width every body of a six-planet system sits at the 6 px floor: two bodies on adjacent orbits aligned along the view direction then need 12 px of foreshortened gap, which the 20 cells of the smallest systems do not give at 30 degrees of elevation, so on a phone two such bodies can still touch in that alignment; the system level frames 1.2 extents of half-width on narrow screens (0.8 of half-height on wide ones) to give them room.
- Vertical scale: a real camera at 30 degrees draws a unit of height at cos 30 of a unit of ground, 22.0 px per 36 x 18 tile, where the page's figures use ZH = 20; blocks are 10 percent taller than on the page. The page's 20 would need the camera at 38 degrees for the verticals and 30 for the ground, which one camera cannot do.
- Grids (`grid.js`): a lattice is line segments under size.fyi's shader: a screen-space flashlight centred on the subject (the ship in the cockpit, else the frame centre) that is full at the centre and gone past the viewport edge, plus the near fade; the facing cull stays available for walls. The 3 x 3 subcell lattice (plan 21) is drawn in the current cell while driving and under the pointer in the builder.
- Lines are one device pixel, which on a 2x display is half a CSS pixel: thinner than the page's one CSS pixel with its glow.

### Frames per second

`?bench=N` on the map lays N mixed pieces (the four kinds, the three profiles, the four colours) in three layers beside the hub and, after a one second warm-up, counts frames for five seconds, printing `BENCH: N BLOCKS, F FPS, D MS DRAW/FRAME` to the console, the toast and the catalog; `window.__bench` holds the numbers. `D` is the CPU time of the render call, not GPU time. Headless Chrome throttles requestAnimationFrame to about 12 fps, so the bench runs it unthrottled (`CHROME_FLAGS` above), where fps is the full cost of a frame.

| Blocks | Three.js, headed Chrome, M4 | Three.js, headless unthrottled, M4 | Canvas 2D (S4, headed, M4) |
|---|---|---|---|
| 100 | 60 fps, 0.27 to 0.32 ms draw | 187 to 243 fps, 2.5 to 3.8 ms draw | 108 blocks: 60 fps |
| 500 | 60 fps, 0.23 to 0.24 ms draw | 247 to 253 fps, 2.4 to 2.5 ms draw | 507 blocks: 34 to 38 fps |
| 2000 | 60 fps, 0.27 to 0.29 ms draw | 178 to 242 fps, 2.7 to 4.5 ms draw | 2028 blocks: 11 fps |

Headed Chrome is vsync-capped at 60. Two runs each, measured 2026-10-26 on the deployed URL at 1220 x 839, device pixel ratio 1 (headed, the gate overlay up) and on localhost at 1200 x 800, ratio 2 (headless, with wrangler dev running on the same machine, which is the spread). Not measured on a phone.

## What works

Verified on the deployed URL with two headless Chrome tabs and two Node sockets (the first build): two names get two ships at the hub and both tabs receive the same state at 10 Hz; click ship then planet launches, flies, lands and discovers the planet; the away log shows the fast-forward lines after both tabs close. Verified headless in `scripts/sim-run.mjs` on three seeds: build, spill, scoop, haul, and a three-hour fast-forward with an order in flight. Verified on the deployed URL on 2026-10-26 with `scripts/zoom-path.mjs` (emulated touches, 1200 x 800), every screenshot looked at: a tap on a planet tweens to the planet level (mid-move sampled: orthographic, azimuth 45, elevation 30, half-height 37 to 0.85 cells) and a tap again to the face level (the grid and the face's quad outline, the body hidden); a pinch steps back out, one level per pinch; a second tap on the docked ship frames the hub as a station and Zoom out returns to the system; Rotate right tweens the azimuth 45 to 135 (sampled at 64 mid-way) and Tilt the elevation 30 to 60; Pilot morphs to the cockpit with the azimuth constant at 45 and the elevation 30 to 60 (sampled at 30.5, 39.4, 58.4, 60), a real perspective at every sample (0.9 degrees of lens at 5,254 cells out to 40 at 11); damping on, a ship thrust to 2,050 reads 509 three seconds after release; damping off, 3,001 reads 3,023; a one-finger drag boosts (heading snapped to the drag, thrust 100 percent) and the release reads thrust 0; a tap on a planet from the stick drops the stick, engages the autopilot (TGT, EXE CHASING, ETA 17 S) and the ship reached the speed limit braking toward it, landing there in the next run; leaving the cockpit morphs back to the system level. The builder's Rotate right tapped on the deployed page: a screenshot before (VIEW N, the pad upper left) and after (VIEW E, azimuth sampled at 102 mid-tween then 135, the pad lower left). A 390 x 844 shot: planet labels elided to 72 px with an ellipsis, overlapping labels hidden (one planet label and the ship's shown of six). `check-polyhedra.mjs`: all 25 solids with the face counts of plan 10's table. Starfield, circular orbits, spinning polyhedra and the heavier tenth grid line seen in the system shots.

## What does not yet

- No Refiner, no station building, no accounts, no fuel, no jump: v0 as the page scopes it.
- One world per Durable Object with every ship ever named in it; nothing is ever deleted.
- Ore spilled while nobody is connected is capped at 24 loose chunks per planet, and chunks drift out of range after about ten minutes, so a long absence leaves only the newest chunks.
- A fast-forward of 120 s or less replays ticks and may complete an order the closed form would not, and vice versa; the two paths are not reconciled.
- Cost: a world with anyone connected is awake the whole time (the interval keeps it from hibernating, unverified). Plan 03's arithmetic applies; nothing has been metered.

## Not verified

- A real phone's touch on the 40 px icon buttons and the sideways scroll of the strip; the controls were looked at in headless Chrome at 390 x 844 and 1200 x 800 (map and builder, menu closed and open) on seeds a, b and c, where no two bodies met and no label sat on another body.
- The sky's cost on a phone GPU: 13 octaves times 4 cells per pixel, most octaves skipped by weight.
- Scoop and Haul through the browser buttons (only through the sim headless and the socket protocol). Build Extractor through its button is verified on localhost: the cyan cube with its flag beside the planet and peach chunks drifting out, seen in the pilot camera.
- A real phone: the gestures are verified with emulated touches in headless Chrome, not fingers; the frame rate on a phone; the stick buttons.
- Panning while a zoom tween runs (the pan is applied through the follow, which the tween reads live; not exercised).
- Two-finger pan and pinch in the cockpit (coded, not driven; the one-finger boost and the keyboard are).
- The ETA against a flight's real duration (shown and plausible, 17 s for the flight in the run; not timed).
- The face level on a planet with a landed ship and an extractor at the same time; an orbit line crossing the face grid is drawn through it.
- A stored world's upgrade on the live `home` world beyond the re-seating code path (run on the worlds made during the test, which had no landed ships).
- The renderer on a 1x display and in Safari or Firefox; only Chrome on an M4 has been looked at.
- A free orbit of the camera (size.fyi's OrbitControls) is not implemented; the views are the zoom path, the quarter turns, the tilt, below, and the cockpit.
- A multi-hour absence on the deployed Durable Object (the headless test covers three hours in the sim; the live world has only been left for minutes).
- Whether the Durable Object hibernates with an interval running, and what the dashboard bills for a day with a tab left open.
- Two tabs in the same browser profile are two sockets; a tab put in the background stops drawing until it returns (requestAnimationFrame), the state keeps arriving.

## Where the code departs from the plans

- Plan 03: no event log, only the snapshot; fast-forward estimates arrival instead of solving the flight. State is one JSON document in DO storage with no R2 backup. Identity is a bare name with no device key.
- Plan 10: planet count is 3 to 6, planet radius 300 to 2000 (Landroid: 1 to 10, 50 to 2000), so every body is visible at the map. The hub sits outside the outermost orbit instead of at the origin, because the star occupies the origin in Landroid's generator and a hub inside it is unreachable; this also keeps a docked ship out of the star's well. No moons, no sector graph. Orbits are spaced at least 20000 units (five cells) apart and the innermost at least four star radii out, by sorted uniforms over the range less the gaps, so six orbits lie nearly evenly in a system round the largest star. Bodies have a 22 px floor on their radius at the map so a small planet stays a mark, capped by the orbit gaps on screen (renderer section).
- Plan 12: no levels, no vehicles, no fixed-structure collision beyond the star, the planets and the hub cube. Ships pass through each other, as the plan says.
- Plan 13: one clock. The sim runs at wall clock whether or not anyone pilots; there is no map speed. The damping drag (0.5 per second while not thrusting, per ship, on by default) is added to Landroid's physics; with it off the flight is Landroid's. The autopilot is a proportional controller with gravity fed forward and a waypoint round the star, not a port of Landroid's strategies; its telemetry keeps Landroid's three lines plus the ETA, which ignores gravity and the star detour.
- Plan 02: the renderer is Three.js on WebGL, not Canvas 2D (the plan's option A as amended by this branch). Capacitor and Tauri shells are still untested.
- Plan 20: the cockpit camera keeps north up (the plan's proposal 5 as rewritten) with a 40 degree lens rather than a narrow one. The sector map level does not exist (one sector). The station focus is only the hub; extractors are not a focus. A zoom step is one per wheel notch (100 units of delta, accumulated) and per pinch past a ratio of 1.5, with a 300 ms cooldown; there is no continuous zoom outside the cockpit. The vertical scale is 10 percent taller than the page's figures (renderer section).
- Plan 21 and 14: no building on the map beyond the Extractor, which costs nothing. The surface builder is a separate local page with no thirds, no components, no symmetry, no tap-and-hold; corners take one compass point and use it and the next one clockwise as their low sides; the figure cannot be lost.
- Plan 31: the Extractor spills one ore per minute per Richness point (the page says per hour) so a session shows ore; ore drifts outward at a constant rate and is lost past a radius, as proposed.
- Plan 32: the hub pile is one number; cargo is one number capped at 20; no Storage blocks, no docking pools.
- Namer: a small word bag in Landroid's shape (constellation plus suffix, letter and number; TYPE, ATMO, FAUNA, FLORA from descriptor bags), not Landroid's lists in full, and not its RNG.

## Keys

Shortcuts are physical key positions (`KeyboardEvent.code`), not characters, so WASD, Q and E sit in the same place on Dvorak and AZERTY as on QWERTY. The shortcut tags in the More menu read the layout's own letter for each position through `navigator.keyboard.getLayoutMap()` where the browser has it (Chromium), and show the QWERTY letter elsewhere.

## Builder gestures

Building attaches to the face that was tapped: the ray from the pointer walks the cells it crosses, the first occupied cell is the hit and the cell before it is where the new piece goes; a tap on nothing lands on the picked layer's plane. Click and drag lays a straight run of pieces from the first cell to the pointer at the first cell's height. Delete is its own tool (the `delete` button, X): a tap removes the piece under the pointer, a drag removes a run. The figure moves 4 cells a second.
