# exo*space, game v0

The page's v0 toy (section 08) on the map layer, plus piloting. One sector from one seed, a WebSocket server that runs the sim on a Cloudflare Durable Object, a Three.js client that draws it in the page's look. Two people connect, send ships to planets, build an Extractor, watch ore spill, scoop it, haul it to the hub.

## Play

https://exo-space.arfct.workers.dev

Open it in two tabs (or two browsers). The root redirects to `/w/home`; any `/w/<id>` is its own world, generated from the id as the seed. Each tab asks for a name once and keeps it in localStorage; two tabs with two names are two ships in one sector. The same name in two tabs is one ship seen twice.

What to click:

1. Click your ship (cyan label), then a planet. The autopilot launches, flies and lands. The planet's catalog entry appears top left once it is discovered.
2. Landed at a planet, press Build Extractor. A cyan cube with a flag appears beside the planet and ore (peach cubes) starts spilling, one chunk per minute per Richness point, drifting outward.
3. Click an ore chunk, or press Scoop here while near that planet. The ship chases chunks until its cargo is full (20) or none are left.
4. Press Haul to hub. The ship flies home, docks, and unloads; `HUB:` in the catalog counts the pile. Return docks without unloading.
5. Pilot takes the stick: A/D or arrows turn, W, up or space thrust, the three on-screen buttons do the same on a touch screen. The camera morphs to the driving view, an overhead perspective that follows the ship heading-up; Zoom (or Z) gives that view without the stick. Escape hands the ship back and the camera returns to the nearest compass view. View N, E, S, W (Q and E turn) look at the sector from each side; Below (B) looks up at it from underneath; the wheel zooms a compass view. Thrust while docked or landed launches; a slow touch on a planet lands, a fast one bounces; drifting slowly near the hub docks.
6. Close both tabs, wait, and come back: the away log (top right) lists what the fast-forward produced.

The telemetry follows Landroid's catalog format: STAR, CLASS, RADIUS, MASS, BODIES and the hub pile; one BODY block per discovered planet with TYPE, ATMO, FAUNA, FLORA, RICH; the ship block with the autopilot's TGT and EXE lines, ALT, THR, HDG, POS, VEL, CARGO.

## Surface builder

https://exo-space.arfct.workers.dev/build.html, linked from the map's Surface builder button. One player, local state only (localStorage), no server. Pick a piece (cube, slope, corner, inner corner), a profile (straight, convex, concave), a low side, a color and a layer, then tap a cell on a 12 by 12 large grid: a chartreuse dashed frame appears. The figure (a chartreuse square at the pad with the flag) takes one Metal from the pool, zips to the frame at 2 cells a second, welds for 0.4 s and returns, one load a trip, in Bolo's four states (plan 14); the pool starts at 20, +10 metal refills it, a frame further than 10 cells from the pad waits as out of range. Tapping a frame takes it back; tapping a welded piece grinds it and returns its Metal. Roof off (R) lifts layer 3 as frames by 2.4 cells, the page's FIG. 03 treatment. View N, E, S, W (Q and E turn) are the four compass views of plan 20, a cut between them, not a tween. Taps snap on the 3 x 3 subgrid of plan 21 and v0 places the whole cell; the subcell lattice shows in the cell under the pointer. Verified on the deployed URL in headless Chrome with the Canvas renderer: six taps, two welds in nine seconds, the pool counting down, view E with the roof off; with the Three.js renderer, every piece and profile drawn, frames dashed, view E and the figure's trip.

## Run locally

```
cd game
npm install
npm run dev        # builds the sim into client/sim and bundles the client into client/dist, then wrangler dev on http://localhost:8787
```

Checks: `npm run check` (tsc for server and sim, node --check on every client file, the esbuild bundle), `node scripts/check-pieces.mjs` (every piece kind and profile built in Node), `node scripts/sim-run.mjs <seed>` (the whole loop headless: go, build, spill, scoop, haul, fast-forward), `node scripts/probe-ws.mjs ws://localhost:8787` (two Node sockets counting ticks), `node scripts/two-tabs.mjs http://localhost:8787 /w/test out` (two headless Chrome tabs: one orders, one pilots, screenshots both), `node scripts/shot.mjs <origin> <path> out.png [w] [h] [js]` (one headless tab, console and exceptions printed, a JS expression run before the shot; `CHROME_FLAGS="--disable-frame-rate-limit --disable-gpu-vsync"` unthrottles requestAnimationFrame for the bench).

The first request to a fresh `wrangler dev` takes tens of seconds on a loaded machine; later ones are fast.

## Deploy

```
cd game
npm run deploy     # builds the sim and the client bundle, then wrangler deploy
```

`wrangler.jsonc` names the Worker `exo-space` on the Artifact account, serves `client/` as static assets with the Worker in front (`run_worker_first`, so `/w/<id>` serves `index.html` and `/parties/world/<id>` reaches the Durable Object), and declares the `World` class as a SQLite-backed Durable Object (`new_sqlite_classes`). No custom domain. Deployed 2026-10-25 from this branch; the URL above is the workers.dev one wrangler printed.

## How it is built

- `sim/` is TypeScript with no Node or DOM APIs, shared by server and client. `tsc -p sim` emits ES modules into `client/sim/`, which is committed; CI rebuilds it and fails on a diff. `universe.ts` generates the sector and gives every planet's position as a function of time; `world.ts` holds the state, `step()` for one tick, orders, the autopilot and `fastForward()`.
- `server/index.ts` is one `World extends Server` from `partyserver` per world id, `hibernate: true`. The state is one JSON document under the key `world` in DO storage. While anyone is connected a `setInterval` steps the sim at 20 Hz (`DT` 0.05 s) and broadcasts the full state at 10 Hz; it saves every 5 s. When the last socket closes it saves and clears the interval. `onStart` (first connect, or any wake after eviction) loads the document and fast-forwards by the wall-clock gap since `savedAt`, then logs the lines. Clients ping every 5 s so a wake after hibernation restarts the loop; the gap, at most a few seconds, is fast-forwarded like any other.
- Fast-forward is closed-form past 120 s (below that it ticks): orbits are a function of time, an Extractor's spill is rate times elapsed (capped per planet, the newest chunks kept), ore drift and loss are a function of birth time, and an order in flight completes if its estimated arrival has passed (the ship is placed at the target, the build, scoop or unload applied) or is left in place and reported as still under way.
- Protocol, JSON over the socket. Client to server: `hello {name}`, `order {kind: go|build|scoop|haul|return, target?}`, `pilot {on, turn, thrust}`, `ping`. Server to client: `sync {state, log}` on connect, `you {ship}` after hello, `tick {state}` at 10 Hz, `error {text}`. The server is authoritative; the client extrapolates positions by velocity for up to 250 ms between ticks.
- `client/render/` is the renderer, below. `client/main.js` and `client/build.js` draw with it and are bundled by esbuild into `client/dist/` (git-ignored, built by `dev`, `deploy` and CI); the Worker serves `client/` as static assets, so the bundle is what the browser loads. The client's own code stays plain ES modules importing `three`.
- Identity: a name in localStorage, no accounts, no secret. Anyone with the URL can type any name.

## Renderer

`client/render/` draws the world with Three.js 0.185 (WebGL) in the page's look: faces are flat fills in the two dark shades with no lights (one `MeshBasicMaterial` per shade, polygon offset so lines sit on top), edges are one-pixel lines in the piece's colour, the background is eigengrau, and labels are HTML in IBM Plex Mono placed by projecting world points. Modelled on size.fyi's `scene.ts`: the two cameras at one distance, the projection morph, and the grid shader.

- Pieces (`pieces.js`): the page's height field, `topSurface(kind, dir, profile)` for box, slope, corner and inner corner in straight, convex and concave, closed into a solid by walls as on the page. Each (kind, dir, profile) is built once into triangles by shade, crease lines (faces more than 25 degrees apart) and contour hairlines (every second curve facet at 35 percent); `mergePieces()` lays any list of pieces into one geometry, so a station is three draw calls (faces, lines, contours) plus one for dashed frames, rebuilt only when a piece changes. Silhouette lines of curved faces are view-dependent and are not drawn; the contours carry the curve.
- Bodies (`bodies.js`): one cube standing on its point, as the page's `body()`, with the pink square ring at the centre height; the ship is the page's three-layer `ship()` as pieces, built once and turned with its heading.
- Cameras (`camera.js`): an orthographic camera for the compass views (azimuth 45 + 90k degrees, elevation 30, which gives the page's 2:1 tile; View N puts north at the far side like the page's figures) and the from-below view (elevation minus 30), and a perspective camera (vertical fov 40) for driving at 60 degrees elevation, heading-up, following the ship. Both stand at the same distance from the centre, `halfH / tan(fov / 2)`, so a projection switch is a rotation and a lens change. The switch is size.fyi's morph over 500 ms: the camera dollies out 50x toward the orthographic limit while the lens narrows, `fov = 2 atan(halfH / d)`, so every frame is a real perspective projection, and the orthographic camera takes over at the end. Where size.fyi interpolates 1/d and the half-height linearly, here both are interpolated geometrically, because the game's switch also zooms about ten times and linear steps put an 85 degree lens mid-way. Reduced motion makes it a cut. A quarter turn between compass views is a cut (plan 20, proposal 2).
- Vertical scale: a real camera at 30 degrees draws a unit of height at cos 30 of a unit of ground, 22.0 px per 36 x 18 tile, where the page's figures use ZH = 20; blocks are 10 percent taller than on the page. The page's 20 would need the camera at 38 degrees for the verticals and 30 for the ground, which one camera cannot do.
- Grids (`grid.js`): the ground lattice of large cells is line segments under size.fyi's shader: a screen-space flashlight centred on the subject (the ship, else the hub) that is full at the centre and gone past the viewport edge, plus the near fade; the facing cull stays available for walls. The 3 x 3 subcell lattice (plan 21) is drawn in the current cell while driving and under the pointer in the builder.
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

Verified on the deployed URL with two headless Chrome tabs and two Node sockets: two names get two ships at the hub and both tabs receive the same state at 10 Hz; click ship then planet launches, flies, lands and discovers the planet; the pilot toggle launches a ship with W and turns with D; the cockpit zoom follows the piloted ship; the away log shows the fast-forward lines after both tabs close. Verified headless in `scripts/sim-run.mjs` on three seeds: build, spill, scoop, haul, and a three-hour fast-forward with an order in flight. Verified on the deployed URL with the Three.js renderer: two worlds drawn (bodies on their points, square orbits, the hub with its flag, ships turned to their headings, trails), View S and the from-below view, the morph to the pilot camera sampled frame by frame (orthographic, then a real perspective from 0.8 degrees of lens at 5,300 cells out to 40 degrees at 11 cells), click ship then planet, two tabs with one piloting, and the builder's taps, welds, view E and roof off.

## What does not yet

- No Refiner, no station building, no accounts, no fuel, no jump: v0 as the page scopes it.
- One world per Durable Object with every ship ever named in it; nothing is ever deleted.
- Ore spilled while nobody is connected is capped at 24 loose chunks per planet, and chunks drift out of range after about ten minutes, so a long absence leaves only the newest chunks.
- A fast-forward of 120 s or less replays ticks and may complete an order the closed form would not, and vice versa; the two paths are not reconciled.
- Cost: a world with anyone connected is awake the whole time (the interval keeps it from hibernating, unverified). Plan 03's arithmetic applies; nothing has been metered.

## Not verified

- Scoop here and Haul to hub through the browser buttons (only through the sim headless and the socket protocol). Build Extractor through its button is verified on localhost: the cyan cube with its flag beside the planet and peach chunks drifting out, seen in the pilot camera.
- Touch buttons on a phone, on either page; pinch zoom (only the wheel zooms) and the frame rate on a phone.
- The renderer on a 1x display and in Safari or Firefox; only Chrome on an M4 has been looked at.
- A free orbit of the camera (size.fyi's OrbitControls) is not implemented; the views are the four compass views, below, and the pilot camera.
- A multi-hour absence on the deployed Durable Object (the headless test covers three hours in the sim; the live world has only been left for minutes).
- Whether the Durable Object hibernates with an interval running, and what the dashboard bills for a day with a tab left open.
- Two tabs in the same browser profile are two sockets; a tab put in the background stops drawing until it returns (requestAnimationFrame), the state keeps arriving.

## Where the code departs from the plans

- Plan 03: no event log, only the snapshot; fast-forward estimates arrival instead of solving the flight. State is one JSON document in DO storage with no R2 backup. Identity is a bare name with no device key.
- Plan 10: planet count is 3 to 6, planet radius 300 to 2000 (Landroid: 1 to 10, 50 to 2000), so every body is visible at the map. The hub sits outside the outermost orbit instead of at the origin, because the star occupies the origin in Landroid's generator and a hub inside it is unreachable; this also keeps a docked ship out of the star's well. No moons, no sector graph.
- Plan 12: no levels, no vehicles, no fixed-structure collision beyond the star, the planets and the hub cube. Ships pass through each other, as the plan says.
- Plan 13: one clock. The sim runs at wall clock whether or not anyone pilots; there is no map speed. A linear drag of 2 percent per second is added to Landroid's physics so a piloted ship settles. The autopilot is a proportional controller with gravity fed forward and a waypoint round the star, not a port of Landroid's strategies; its telemetry keeps Landroid's three lines.
- Plan 02: the renderer is Three.js on WebGL, not Canvas 2D (the plan's option A as amended by this branch). Capacitor and Tauri shells are still untested.
- Plan 20: the driving camera is the overhead perspective the plan proposes (60 degrees, heading-up) with a 40 degree lens rather than a narrow one, and the switch to it is a morph, not a cut (the quarter turn between compass views is still a cut). The underside view is offered at the system layer too, where the plan proposes surface and orbit only. The vertical scale is 10 percent taller than the page's figures (renderer section). Square orbits keep Keplerian timing as proposed.
- Plan 21 and 14: no building on the map beyond the Extractor, which costs nothing. The surface builder is a separate local page with no thirds, no components, no symmetry, no tap-and-hold; corners take one compass point and use it and the next one clockwise as their low sides; the figure cannot be lost.
- Plan 31: the Extractor spills one ore per minute per Richness point (the page says per hour) so a session shows ore; ore drifts outward at a constant rate and is lost past a radius, as proposed.
- Plan 32: the hub pile is one number; cargo is one number capped at 20; no Storage blocks, no docking pools.
- Namer: a small word bag in Landroid's shape (constellation plus suffix, letter and number; TYPE, ATMO, FAUNA, FLORA from descriptor bags), not Landroid's lists in full, and not its RNG.
