# Plans

One plan per subject. A plan is a repo document that settles a question or lays out the work for one area of the game, written for someone who was not in the conversation. Status (what is done, who is doing it) lives in GitHub issues, not here. Numbers are grouped by tens; a group's first plan is the one the rest of the group depends on.

## 0x Foundations

| # | Plan | What it settles |
|---|---|---|
| 01 | [Tech spikes](01-tech-spikes.md) | The fixed stack points (Durable Objects via PartyServer, Landroid's rules ported, the page's renderer) and eight spikes with exit tests. |
| 02 | [Rendering layer](02-rendering-layer.md) | How one game is drawn on iOS, Android, desktop and web; TypeScript + Canvas first, Kotlin Multiplatform as fallback. |
| 03 | [Server and state](03-server-and-state.md) | One Durable Object per world, alive only while someone is connected, fast-forward on wake; event log plus snapshot; identity. |

## 1x World and play

| # | Plan | What it settles |
|---|---|---|
| 10 | [Sectors and bodies](10-sectors-and-bodies.md) | Generation from a seed; planets, moons and stars as spinning polyhedra from the seed on circular orbits, every face a build surface; the sector graph and warp. |
| 11 | [Lore and worldbuilding](11-lore.md) | The setting, proposed: the Library of Alexandria never burned, the Art is true and never became chemistry, the Earth is a solid of 1002 faces that passes for a sphere, quintessence is the only fuel between stars, the age of exploration went to the sky from 1488, and Foundings are thrown to the rim of a region of stars (name open) whose centre glows with the Athanor; what each plan's rule means in the world; seven foundation steps; the licensing survey. The lore and its figures are in [`lore/`](../lore/README.md). |
| 12 | [Movement](12-movement.md) | A 2D plane with levels 0, 1, 4, orbit, system and warp set by thruster tiers T1 to T6; mass sets mobility; collide with fixed grids, pass through moving ones; a damping setting per ship; drag to boost, two fingers to pan, tap to navigate. |
| 13 | [Flight and the two clocks](13-flight-and-clocks.md) | Autopilot as the command layer, piloting as the zoom, how sim time and wall clock meet, fuel and range; a navigation target flown at full speed with a brake and an ETA. |
| 14 | [The player is a builder](14-player-builder.md) | Bolo's builder transposed: the ship is the player; a jetpack figure goes out to build, fetch and repair; light movement without a ship. |
| 15 | [Session and the away log](15-session-and-away-log.md) | Drop in and out, orders that outlast a session, the generated log, the spectator view. |
| 16 | [The planet surface](16-planet-surface.md) | A second flight plane under the same rules, laid out from the seed and the planet type; structures at fixed coordinates; descent and liftoff as commands; mining in fields. |
| 17 | [Drones and standing orders](17-drones-and-standing-orders.md) | A drone is a small grid with a Drone core (R4, a Culture); one standing order (haul, mine, trade, job) as data with source, destination, items, threshold and keep, run on the day clock in closed form; drawn in lavender with its route on selection; lost to threat as a wreck; the log lines and the messages. |
| 18 | [Moons](18-moons.md) | Zero to two moons per planet from the seed by its size, inside the planet's space, on orbits of one to two days; a moon is a body with a smaller surface (128 a side, the moon ores of plan 16, no exotic) you land on and found bases on; from a planet's space the landing destinations are the planet, its moons and its orbital bases' pads, and nothing from elsewhere. |

## 2x Building and the look

| # | Plan | What it settles |
|---|---|---|
| 20 | [Style and rendering](20-style-and-rendering.md) | Rotate, tilt and underside controls, roof off, faded circular orbits and spinning polyhedral bodies with a starfield behind, underside in space, squares everywhere, one nested zoom path (system, planet, face, the station as a branch) under one perspective camera with one rotation, select-then-tap construction. |
| 21 | [Blocks and building](21-blocks-and-building.md) | Pieces and profiles, the 3 × 3 × 3 subgrid and thirds, the two grids, three layers, frame and weld, the editor, components. |
| 22 | [Ships](22-ships.md) | The six ship blocks, cargo, one ship per player, death and the wreck, vehicles; the ground start: no hub, every player a rover (Cockpit, Cargo, Wheels) at one landing site on a terran home planet, flight earned by welding a Thruster. |
| 23 | [Bases and membership](23-bases-and-membership.md) | Station and planet bases, all of them player-made (no hub), Bays, Power budget, many-to-many membership with one home. |
| 24 | [A cell-grid UI in the jgs font](24-jgs-ui.md) | The HUD as a grid of cells in jgs7: tokens, seven components, a Canvas 2D renderer over a 1-bit glyph atlas at an integer device scale with a per-face glyph substitution table (jgs7's `─` is a pixel low); panel fills snapped to the frame stroke and one-pixel halos for titles and text on the world; buttons through transparent native buttons with 44 px touch targets; the system moved to arfct/system-ascii, and the game's consoles, away log, toast and tips are drawn through it with its flicker. |
| 25 | [Sound and music](25-sound.md) | Cues in a Game Boy-era chip voice (four channels, duty cycles, 4-bit stepped envelopes, LFSR noise) on native Web Audio nodes; music in the minimalist register (arpeggio cells of unequal length, a slow chord cycle, sampled piano, marimba, vibraphone, organ and glasses from VCSL over synthesized pads) as a pure function of the sector seed, sim time, zoom tier, running machinery, distance and crew present, continuous across transitions; one key, one clock, one motif and one reverb bind the two; volumes on the device. |

## 3x Economy

| # | Plan | What it settles |
|---|---|---|
| 30 | [Resources](30-resources.md) | Four classes: mined, fabricated, earned, traded. No cash. Fuel returns. |
| 31 | [Mining](31-mining.md) | The ore chain and the Attractor; ore kinds; Miners and drones on the day clock, hand mining at session speed. |
| 32 | [Storage and logistics](32-storage-and-logistics.md) | Bases and ships are grids; items pool by kind within a grid; capacity from Cargo and Storage; docking joins pools and Power. |
| 33 | [Trading](33-trading.md) | Goods for goods at fixed NPC rates, taken row by row while docked; standing opens rows, never rates; exotics only from trade and quests; drones run routes. |
| 34 | [Quests](34-quests.md) | Carry jobs at the home depot as built (three open, bring N of an item for goods); generated carry, fetch and rush jobs paid in goods; standing 0 to 10 per crew per base; no blueprint chains (research, plan 56, replaced them); a hand-culled library later. |
| 35 | [Tech progression](35-tech-progression.md) | Four layers (raw, material, composite, block) from Astroneer and Space Engineers; machines refine on their own; a block unlocks when its prerequisite is welded; the catalogs are the source of truth, mirrored in `game/sim/catalog.ts`. |
| 36 | [The tech tree](36-tech-tree.md) | Five stages, each a Computer tier and a wider reach: the landing face (Stone, Resin, Copper, Quartz, Iron), the home planet's other faces by flight (Aluminum, Zinc, Lead turned to Gold in the Alembic), its orbit and moon (Tungsten, Silver, Titanium by the Fabricator), the system by Thruster Mk3, the galaxy by trade; thrusters as reach gates; the picker lists only what the grid's Computer allows. |
| 37 | [Alchemy](37-alchemy.md) | Modern names with one alchemical symbol each (Noto Sans Symbols): the rules for choosing, the full set with code points, raw in lavender and material in the text colour. |
| 38 | [Input](38-input.md) | The control scheme per level for touch, keyboard and mouse, and game controllers: the standard-mapping buttons, the cursor cell for editing without a pointer, glyph prompts, detection by polling, what each scheme cannot do and its fallback. |
| 39 | [The starfield](39-starfield.md) | One sky camera with a pose per level: fixed outside the system and turning and zooming for the system and planet views, pinned on the follow axis and tracking the ship when following it; stars at infinity, so only a turn or the lens moves them; brightness normalized across zoom by a magnitude limit from the lens. |

## 4x Conflict

| # | Plan | What it settles |
|---|---|---|
| 40 | [Threat, damage and hazards](40-threat.md) | Hit points per block; a shot as a ray striking the top piece of the first column it meets; breach, repair by welding, the wreck and the loaner; hazards per planet type answered by carried blocks; one threat in v1; Turrets and the Gun; the log lines. |
| 41 | [The galaxy](41-galaxy.md) | The outermost zoom level: sectors laid out from the world seed on a disc, joined by warp lanes (the relative neighbourhood graph); the view, the warp as a zoom in on a neighbour, what the server stores. |
| 42 | [Rotation in the editor](42-rotation.md) | A full orientation per piece (24 quarter-turn rotations); W/S pitch, A/D yaw, Q/E roll in the camera's frame snapped to the grid, on the hovered piece or the pick; a touch preview tile turned by swipes; the controller mapping. |
| 43 | [View states](43-view-states.md) | The client's view as one record with a legality rule, reconciled against the ship's situation on every state message; one function for the main act and its label; a random walk through the states that checks the invariants. |
| 44 | [One action bar](44-action-bar.md) | The same ten actions at every level (plan 59 moved Found to the build window), greyed with the server's own reason when unavailable; docking at a pad as an action; one kind of extractor; a tap that only selects. |
| 45 | [Accounts](45-accounts.md) | Email-code sign-in, a handle that is the ship's name in every world, per-account settings from one whitelist; no guests; what a handle change does to ships. |
| 46 | [Materials](46-materials.md) | Raw ores, materials and composites with their symbols; the Kit, Furnace, Refinery and Chemistry Lab with yields, times and Power; the rule a machine uses to pick its next batch. |
| 47 | [Blocks](47-blocks.md) | The block catalog for ships and bases: cost, grid, shape, Power, what each does and what unlocks it; capacity; the starter ship; moving old worlds. |
| 48 | [Power](48-power.md) | U and U/s; solar by distance from the star, batteries, generators and reactors burning fuel by draw; dispatch order; newest-first darkness. |
| 49 | [NPC bases](49-npc-bases.md) | A generated, undamageable grid in one sector in three, always one a lane from home; Depots, Works and Archives by region; the catalog entry; trade tables from five shapes with standing gates; the Isotope, Lattice and Culture. |
| 50 | [Cores](50-base-computer.md) | One Core per grid (a base's Computer, a ship's Cockpit), unique, moved by rebuilding; Mk.1 cheap and self-powered, Mk.2 to Mk.5 drawing Power and setting which machines a base runs (what may be welded is what the crew has learned, plan 56), upgraded by placing the higher Computer; the home of settings, access and the MCP surface; replaces the hub's flag. |
| 51 | [Zoom and sight](51-zoom-and-sight.md) | Five zoom tiers (galaxy, system, planet, base, ship) of three stops each that the wheel, pinch and buttons step through; the path from the ship's situation only, so you see your ship's place and its parents and nothing remote (`NOT HERE`); one base tier for every base; landing as a camera move that keeps the ship in frame. |
| 52 | [First session](52-first-session.md) | The checklist: 23 steps from the first ore on the ground, through the first Thruster and orbit, to the first warp, each with one line of how, completed from the sim's state and shared by a crew per base, in a compact jgs7 panel; a How to play sheet; no tutorial screens. |
| 53 | [Agents over MCP](53-agents.md) | An agent plays as its player over MCP (Streamable HTTP at `/mcp`, stateless), signed in with OAuth; it flies the player's own ship, and `goto` checks a route before it orders it; every action tool is a socket message through the sim's validators; the tools, the rate and the visibility. |
| 54 | [Face surfaces](54-face-surfaces.md) | A surface is its body's face at true shape: solids with faces under 4 times apart in area, pole-aligned face coordinates from the area centroid, a mountain range with one pass along every edge, interior rock the builder clears, figures that path round rock, fog of war revealed by ships, figures and bases; shipped with a world reset (`RESET_EPOCH` 3, state v20). |
| 55 | [Face crossing](55-face-crossing.md) | A ship flying with a Flight thruster that reaches its face's edge comes out on the face across it at the same point of the body, heading turned across the fold; orders to another face cross one edge at a time; a `cross` message for scripts and agents; driving, T1 flight and figures still stop at the edge. |
| 56 | [Research](56-research.md) | Data per player, pooled across a crew, from firsts, surface samples that regrow, and Records from wrecks, ruins and Archives; a block past the starter set is learned in the picker at a price by stage; replaces the weld-once unlock and blueprints; no research screen or machine. |
| 57 | [Crews](57-crews.md) | A crew is a record in the state with a starter planet of its own; a ship arriving by invite joins that crew and planet, without one the world's default crew (for now the only one); bases, Data, known blocks, standing, fog and visited sectors live on the crew, goals stay per player; replaces the per-base owner and the crewmates joined at read time. |
| 58 | [The build window](58-build-menu.md) | While editing, one row above the base toolbar: Select, the window (9-grid), the recents with the current block first; Colour (a sphere) and Orientation stacked above it; one window with icon tabs along its bottom (Structure, Supply, Materials, Refinement, Power, Motion, Systems) and the tab's variants above: Structure as the cube's row over a grid of the other shapes, the rest as lists of what each block provides and takes to build, one row per Computer; an unlearned block shows a riddle in place of its details; All, off by default, adds what cannot be built now; absorbs the catalog sheet. |
| 59 | [Zoom detents and build mode](59-zoom-detents-and-build-mode.md) | No button depends on the zoom; zoom continuous within a tier with a detent at each end, so only a zoom that starts at an end steps tiers; overhead everywhere except build mode, which tilts to three-quarter and shows the grid; the cockpit goes; the build window's Base/Ship switch and Place base. |
| 60 | [The base's area, parking and zoom on the vehicle](60-base-area-and-parking.md) | Zooming in always goes to the vehicle, through the base tier only when parked; a base's functions work inside a circle whose radius grows with its Computer's tier, its perimeter drawn while inside; Dock is Park on a surface. |
| 61 | [Vehicle mass, speed and encumbrance](61-vehicle-mass.md) | Surface speeds half again as fast; a ship's mass in kilograms from its blocks (1 m cubes) and its cargo (20 L units by bulk density), one mass for driving and flight; each Wheel carries 350 kg, and past that mass costs acceleration (to 50%) and top speed (to 80%); thrusters pay in acceleration only; SPEED in km/h and mass in tonnes in the top readout. |
| 62 | [Block status](62-block-status.md) | Cargo and Storage bins show the grid's pool dealt over them as trays of item-coloured cubes whose floor rises to the rim when full; machines and the Condenser breathe faintly while running and pulse (a scale and a flash in the product's colour) on the next half beat after producing, the same instant as the product's tone, from one scheduler on the music's tempo; reduced motion keeps the flash only. |
| 63 | [Autopilot orders](63-autopilot-orders.md) | The target decides the order (Move, Harvest rock, Harvest field, Follow, Go to a base); a plain double-click replaces, Shift + double-click (double-tap and hold on touch) appends to a queue of up to 8 kept in the sim; follow never ends on its own; the current leg drawn solid along the path, queued legs dashed with a numbered square at each end; the rock marker is its cell's square; the adjacent-rock bug was the second tap's one-cell slop. |
| 64 | [Evaluation fixes](64-evaluation-fixes.md) | The findings of an evaluation of the sim, client, server and code health at one commit, merged and checked against the code; six workstreams on separate branches (the test runner and deploy gate, server rules, state stored by surface with an upgrade test, the trade loop and unattended labs and away fuel, client and phone fixes, the README and records); eight decisions, seven taken and one open (the length of stage 5); built on one branch, with a Built section of what landed, the measured numbers and what was not verified; the large refactors sketched as a later phase. |
| 65 | [Rendering and zoom](65-rendering-and-zoom.md) | Measured: a frame costs about 1.6 ms of script and under 1 ms of GPU at every tier, so the renderer is not the bottleneck; stay on WebGL, with the conditions that reopen WebGPU (a spike had it equal or slower); the seven seams between tiers named with timings; visibility driven by one zoom line instead of tier flags, one object per thing at every zoom, the ground kept with its body's face; a five-phase order starting with changes that alter nothing on screen. Built 2026-11-11, all five phases: a surface frame's script time 1.4 to 0.9 ms, surface to planet and back 991 KB of uploads to none, no bare frame and nothing switched after the camera stops, a step's length by its distance, three drawables, the scene in `render/scene.js`; `scripts/zoom-capture.mjs` asserts the exit test and the frame strips are in `plans/img/65/`. |
| 66 | [Music v2](66-music-v2.md) | The music's second version: the shared clock, the star's mode and the layers by zoom stay; gated cells give way to a theme per sector in 16-bar periods with cadences, sections (still, drift, work, travel, arrival, alarm) chosen by the game's state and changed on bar lines, roots a fifth apart per warp lane, and a palette past the chip. Targets for loudness, spectrum, melodic shape and repetition are measured by script beside an hour's listening protocol. No neural model runs at run time; AI is offline, for vetted texture stems and for drafting a book of themes. Supersedes plan 25's Music section. |
| 67 | [Event sounds](67-event-sounds.md) | The 25 cues rewritten for repetition and for the music's states, names kept. Rates per cue read from the code; frequent cues become soft unpitched ticks with variants, random pitch and level, cooldowns, a level that settles on repeats and a budget of eight a second; rare cues become gestures in the music's voices, key, chord and theme, so the arrival cue is the pickup to the arrival section. The chip leaves the cues. Built in the demo only; measured: UI 8.8 LU and world 10.8 LU under the music in a busy minute. Not listened to. Supersedes plan 25's cue table. |
| 68 | [The game UI in system-ascii](68-ascii-ui.md) | Every border, window, menu and component in the client drawn in arfct/system-ascii by its HTML renderer (`renderDOM`, pixel-identical to the Canvas renderer in the bitmap faces, no stroke break in jgs-vector), the Canvas renderer deprecated; jgs-vector at scale 1.25 labelled 100%; Material Symbols as cell blocks; 44 px buttons and rows kept; the surfaces by type with the component and PR for each; two system-ascii PRs then six client PRs ending with IBM Plex Mono removed. Supersedes plan 24's rule that menus and dialogs stay HTML. |

## 9x Meta

| # | Plan | What it settles |
|---|---|---|
| 69 | [The HUD of 2026-11-15](69-hud-2026-11-15.md) | Bare bar buttons over a gradient to the screen's bottom; Crew and Chat as windows, the away log as Chat's Log tab and the newest chat at the bottom left; planet names as SO-5; Autopilot On / Off; Ship status as the inventory's Ship tab; the build window's options menu (Show all, Roof off); a radar for the Material sensor. |
| 70 | [Universes](70-universes.md) | A universe is named by a six-letter join code, its world's name and seed, at `/w/<title>-<code>` with its home star's name as the title (`/w/cuckoo-upsilon-s-826-abcdef`); a code without its title redirects to it; Settings' Universe section copies the link, shows the code, joins by a code or a pasted link, starts a new universe under a random code and lists the recent ones; the gate names the universe; worlds named before codes keep their names; no protection. |
| 71 | [The playtest of 2026-11-22](71-playtest-2026-11-22.md) | A playtest with an outside designer, read against the code: eight bugs with their causes, every note triaged, and eight workstreams: the zoom on leaving and the pinned base, one block per pick and a feed of your own acts, the guide's why and next act on the main screen, a Guide window for goals, materials and research outside build mode, undiscovered names in a phonemic script, the camera control, lore that stays, the music's palette. The eight decisions are taken. Built: A, B, C, D, E, F and H's demo (the plan's Built section); G is not built. |
| 72 | [The second playtest of 2026-11-22](72-playtest-2026-11-22b.md) | A second session the same day, played on a build older than plan 71's merges: twelve bugs with their causes, every note triaged as fixed by plan 71, built as designed, against a settled rule or new, and four workstreams that share almost no file: the build session (Undo per session with Redo, a ghost that asks the sim's rules first, the Cockpit's allowed box), the sim (the autopilot's brake, lines for a full hold, the Kit, timed research, where a landing sets down) where the autopilot can be sent (fields on other faces, Scan or Go, Launch, the Data count) and the launch (ships drawn in space, the face on lift-off, the first launch's count). The seven decisions are taken. Built, with plan 71's workstream E, in one PR (the plan's Built section). |
| 73 | [exo*space as a Discord Activity](73-discord-activity.md) | The game inside a Discord call: the voice channel is the universe, a signed ticket stands in for the cookie, and players fly under their Discord names |
| 90 | [Gaps](90-gaps.md) | What has no plan yet, and which gaps block which exit tests. |

## Decisions the plans leave to the group

Each plan is written as if the proposal is taken; these are the ones that change the page or an earlier decision. The page states all of them as proposals since its rewrite (decision 17 in [docs/decisions.md](../docs/decisions.md)); a rejected row edits its card.

| Decision | Where | What changes if taken |
|---|---|---|
| Reopen three cut-list items: more than one ore, cash or trade (as goods for goods, no cash), fuel | 30, 13 | Page section 09; section 05 rewritten in four cards. |
| Six build faces per planet, not one | 10, 20 | Decision 6; the page's Bodies card. |
| Square orbits, rings and ranges | 20 | The page's "one cue that says isometric"; `ring()` in `index.html`; AGENTS.md. |
| The figure welds; the beam only mines | 14 | The page's Extractor beam card; the decisions list. |
| Warp is thruster tier T6 | 12 | Nothing on the page; plans 10 and 35 already follow. |
| Vehicles are in | 12, 22 | Nothing on the page; reverses an earlier proposal. |
| No hub: every player starts as a ground rover on one home planet, and every base is player-made | 22, 23, 36, 52 | The page's station card and FIG. 01 caption ("the hub and its two Pads"), the away-log sample line, and the v0 step that docks ships at the hub. |
| A name for the fabricated class ("Parts" is the placeholder) | 30 | Plans 33 to 35. |
| Reopen "Research and artifacts" from the cut list: blocks learned with Data per crew (taken, decision 18; the page edit lands with the code) | 56 | Page section 09 and the lede's loop line; plan 35's Settled unlock rule; plan 47's unlock column. |
| The setting: the unburned Library, the true Art, the faceted Earth, the voyages and the Athanor | 11 | The page's setting block (section 10) stops being a proposal and the lede gains a clause; the Isotope becomes Quintessence in plans 37, 46, 49 and the catalog; the Namer gains culture bags. |

## Figures

Diagrams live in `plans/img/` as SVG in the page's style and are generated by `plans/img/build.mjs` (`node plans/img/build.mjs`). Each is referenced from its plan; a change to a rule changes the script, not the image.

## How a plan is written

Each game-area plan (10 to 40) has the same sections, so the set can be read across:

1. **Settled.** What the page and [docs/decisions.md](../docs/decisions.md) already fix, with links. A plan does not reopen these without naming the input that changed.
2. **Open.** The questions the plan has to answer, numbered. The page's own open questions (section 10) are cited by their number there.
3. **Proposed.** A default for each open question, labeled as a proposal until the group decides.
4. **Depends on.** Other plans whose answers this one needs.
5. **Exit test.** What has to be runnable or written for the area to count as defined. Every plan ends in something that can be played or diffed, not a document alone.

The foundation plans (01 to 03) are decision records: options argued as their advocates would, a decision where one is made, and what would reopen it. A plan that is reframed is rewritten in place with a dated line under its title saying what changed; git keeps the old draft.

## Reading order

01, 02, 03 first; every other exit test needs a sim and a renderer. Then 10, 12, 13 and 20, which are the v0 toy (page section 08). Then 21 to 23 and 14, 15 for v0.5, with 38 for the controls once a second scheme matters. The 3x economy and 40 are v1 and after.

## Rules that apply to every plan

- Names appear only as document authors ([AGENTS.md](../AGENTS.md)).
- Anything added to the design pays by removing or simplifying something else (the page, section 05).
- A platform, cost or legal fact that has not been measured or read in full is marked unverified.
