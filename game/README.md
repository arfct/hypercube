# exo*space, game v0

The page's v0 toy (section 08) on the map layer, plus piloting. One sector from one seed, a WebSocket server that runs the sim on a Cloudflare Durable Object, a canvas client that draws it with the page's isometric renderer. Two people connect, send ships to planets, build an Extractor, watch ore spill, scoop it, haul it to the hub.

## Play

https://exo-space.arfct.workers.dev

Open it in two tabs (or two browsers). The root redirects to `/w/home`; any `/w/<id>` is its own world, generated from the id as the seed. Each tab asks for a name once and keeps it in localStorage; two tabs with two names are two ships in one sector. The same name in two tabs is one ship seen twice.

What to click:

1. Click your ship (cyan label), then a planet. The autopilot launches, flies and lands. The planet's catalog entry appears top left once it is discovered.
2. Landed at a planet, press Build Extractor. A cyan cube with a flag appears beside the planet and ore (peach cubes) starts spilling, one chunk per minute per Richness point, drifting outward.
3. Click an ore chunk, or press Scoop here while near that planet. The ship chases chunks until its cargo is full (20) or none are left.
4. Press Haul to hub. The ship flies home, docks, and unloads; `HUB:` in the catalog counts the pile. Return docks without unloading.
5. Pilot takes the stick: A/D or arrows turn, W, up or space thrust, the three on-screen buttons do the same on a touch screen. The camera zooms to follow the ship; Zoom (or Z) toggles that view without the stick. Escape hands the ship back. Thrust while docked or landed launches; a slow touch on a planet lands, a fast one bounces; drifting slowly near the hub docks.
6. Close both tabs, wait, and come back: the away log (top right) lists what the fast-forward produced.

The telemetry follows Landroid's catalog format: STAR, CLASS, RADIUS, MASS, BODIES and the hub pile; one BODY block per discovered planet with TYPE, ATMO, FAUNA, FLORA, RICH; the ship block with the autopilot's TGT and EXE lines, ALT, THR, HDG, POS, VEL, CARGO.

## Surface builder

https://exo-space.arfct.workers.dev/build.html, linked from the map's Surface builder button. One player, local state only (localStorage), no server. Pick a piece (cube, slope, corner, inner corner), a profile (straight, convex, concave), a low side, a color and a layer, then tap a cell on a 12 by 12 large grid: a chartreuse dashed frame appears. The figure (a chartreuse square at the pad with the flag) takes one Metal from the pool, zips to the frame at 2 cells a second, welds for 0.4 s and returns, one load a trip, in Bolo's four states (plan 14); the pool starts at 20, +10 metal refills it, a frame further than 10 cells from the pad waits as out of range. Tapping a frame takes it back; tapping a welded piece grinds it and returns its Metal. Roof off (R) lifts layer 3 as frames by 2.4 cells, the page's FIG. 03 treatment. View N, E, S, W (Q and E turn) are the four compass views of plan 20, a cut between them, not a tween. Verified on the deployed URL in headless Chrome: six taps, two welds in nine seconds, the pool counting down, view E with the roof off.

## Run locally

```
cd game
npm install
npm run dev        # builds the sim into client/sim, then wrangler dev on http://localhost:8787
```

Checks: `npm run check` (tsc for server and sim, node --check on every client file), `node scripts/sim-run.mjs <seed>` (the whole loop headless: go, build, spill, scoop, haul, fast-forward), `node scripts/probe-ws.mjs ws://localhost:8787` (two Node sockets counting ticks), `node scripts/two-tabs.mjs http://localhost:8787 /w/test out` (two headless Chrome tabs: one orders, one pilots, screenshots both).

The first request to a fresh `wrangler dev` takes tens of seconds on a loaded machine; later ones are fast.

## Deploy

```
cd game
npm run deploy     # builds the sim, then wrangler deploy
```

`wrangler.jsonc` names the Worker `exo-space` on the Artifact account, serves `client/` as static assets with the Worker in front (`run_worker_first`, so `/w/<id>` serves `index.html` and `/parties/world/<id>` reaches the Durable Object), and declares the `World` class as a SQLite-backed Durable Object (`new_sqlite_classes`). No custom domain. Deployed 2026-10-25 from this branch; the URL above is the workers.dev one wrangler printed.

## How it is built

- `sim/` is TypeScript with no Node or DOM APIs, shared by server and client. `tsc -p sim` emits ES modules into `client/sim/`, which is committed; CI rebuilds it and fails on a diff. `universe.ts` generates the sector and gives every planet's position as a function of time; `world.ts` holds the state, `step()` for one tick, orders, the autopilot and `fastForward()`.
- `server/index.ts` is one `World extends Server` from `partyserver` per world id, `hibernate: true`. The state is one JSON document under the key `world` in DO storage. While anyone is connected a `setInterval` steps the sim at 20 Hz (`DT` 0.05 s) and broadcasts the full state at 10 Hz; it saves every 5 s. When the last socket closes it saves and clears the interval. `onStart` (first connect, or any wake after eviction) loads the document and fast-forwards by the wall-clock gap since `savedAt`, then logs the lines. Clients ping every 5 s so a wake after hibernation restarts the loop; the gap, at most a few seconds, is fast-forwarded like any other.
- Fast-forward is closed-form past 120 s (below that it ticks): orbits are a function of time, an Extractor's spill is rate times elapsed (capped per planet, the newest chunks kept), ore drift and loss are a function of birth time, and an order in flight completes if its estimated arrival has passed (the ship is placed at the target, the build, scoop or unload applied) or is left in place and reported as still under way.
- Protocol, JSON over the socket. Client to server: `hello {name}`, `order {kind: go|build|scoop|haul|return, target?}`, `pilot {on, turn, thrust}`, `ping`. Server to client: `sync {state, log}` on connect, `you {ship}` after hello, `tick {state}` at 10 Hz, `error {text}`. The server is authoritative; the client extrapolates positions by velocity for up to 250 ms between ticks.
- `client/iso.js` is the page's renderer lifted from `index.html` with three additions (`view()`, `size()`, and `flush()` clearing its queue). Bodies use the page's `body()`; the hub is a cube with the page's `flag()`; ships are the page's `ship()` at a small scale; orbits are squares drawn with `path()`; selection and the order target are chartreuse dashed squares.
- Identity: a name in localStorage, no accounts, no secret. Anyone with the URL can type any name.

## What works

Verified on the deployed URL with two headless Chrome tabs and two Node sockets: two names get two ships at the hub and both tabs receive the same state at 10 Hz; click ship then planet launches, flies, lands and discovers the planet; the pilot toggle launches a ship with W and turns with D; the cockpit zoom follows the piloted ship; the away log shows the fast-forward lines after both tabs close. Verified headless in `scripts/sim-run.mjs` on three seeds: build, spill, scoop, haul, and a three-hour fast-forward with an order in flight.

## What does not yet

- No Refiner, no station building, no accounts, no fuel, no jump: v0 as the page scopes it.
- One world per Durable Object with every ship ever named in it; nothing is ever deleted.
- The ship model does not turn with its heading; a hairline shows the heading and a peach line the thrust.
- Ore spilled while nobody is connected is capped at 24 loose chunks per planet, and chunks drift out of range after about ten minutes, so a long absence leaves only the newest chunks.
- A fast-forward of 120 s or less replays ticks and may complete an order the closed form would not, and vice versa; the two paths are not reconciled.
- Cost: a world with anyone connected is awake the whole time (the interval keeps it from hibernating, unverified). Plan 03's arithmetic applies; nothing has been metered.

## Not verified

- Build Extractor, Scoop here and Haul to hub through the browser buttons (only through the sim headless and the socket protocol).
- Touch buttons on a phone, on either page.
- A multi-hour absence on the deployed Durable Object (the headless test covers three hours in the sim; the live world has only been left for minutes).
- Whether the Durable Object hibernates with an interval running, and what the dashboard bills for a day with a tab left open.
- Two tabs in the same browser profile are two sockets; a tab put in the background stops drawing until it returns (requestAnimationFrame), the state keeps arriving.

## Where the code departs from the plans

- Plan 03: no event log, only the snapshot; fast-forward estimates arrival instead of solving the flight. State is one JSON document in DO storage with no R2 backup. Identity is a bare name with no device key.
- Plan 10: planet count is 3 to 6, planet radius 300 to 2000 (Landroid: 1 to 10, 50 to 2000), so every body is visible at the map. The hub sits outside the outermost orbit instead of at the origin, because the star occupies the origin in Landroid's generator and a hub inside it is unreachable; this also keeps a docked ship out of the star's well. No moons, no sector graph.
- Plan 12: no levels, no vehicles, no fixed-structure collision beyond the star, the planets and the hub cube. Ships pass through each other, as the plan says.
- Plan 13: one clock. The sim runs at wall clock whether or not anyone pilots; there is no map speed. A linear drag of 2 percent per second is added to Landroid's physics so a piloted ship settles. The autopilot is a proportional controller with gravity fed forward and a waypoint round the star, not a port of Landroid's strategies; its telemetry keeps Landroid's three lines.
- Plan 20: the cockpit is the same dimetric camera scaled up and following the ship, not the overhead perspective camera; no compass views on the map. Square orbits keep Keplerian timing as proposed.
- Plan 21 and 14: no building on the map beyond the Extractor, which costs nothing. The surface builder is a separate local page with no thirds, no components, no symmetry, no tap-and-hold; corners take one compass point and use it and the next one clockwise as their low sides; the figure cannot be lost.
- Plan 31: the Extractor spills one ore per minute per Richness point (the page says per hour) so a session shows ore; ore drifts outward at a constant rate and is lost past a radius, as proposed.
- Plan 32: the hub pile is one number; cargo is one number capped at 20; no Storage blocks, no docking pools.
- Namer: a small word bag in Landroid's shape (constellation plus suffix, letter and number; TYPE, ATMO, FAUNA, FLORA from descriptor bags), not Landroid's lists in full, and not its RNG.
