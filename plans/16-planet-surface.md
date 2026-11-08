# The planet surface

A planet's surface is a second flight plane: the same ship, the same stick, the same orders, on ground laid out from the planet's seed and type. Structures stand at fixed surface coordinates. Ore lies in fields. This plan names what the surface shares with space, what it adds, and how a ship moves between the two. It supersedes the landing model in plans 13 and 21 (a landing into the gravity well, a Landing Pad to set down on) and the descent-into-edit-mode sketch of 2026-10-26.

## Settled

- Every player starts on the surface (2026-11-03): a rover at the home planet's landing site, which drives and cannot fly until it carries a Thruster ([22-ships.md](22-ships.md), The ground start). Driving needs Wheels or a thruster; the fly mode needs usable thrust.

- Four levels, one path (plan 20): system, planet, surface, structure. The surface is the third level of the zoom path for that planet, entered from the planet's space and left back to it. Structure view is a branch from either space or the surface, as the station focus already is.
- Flight is the same on both planes. Thrust, turn, damping, the speed limit, drag-to-boost, tap to navigate, the autopilot's full-speed-and-brake profile (plan 13) and the orders go, scoop, haul, build and return all work on the surface as in space. The one physical difference: no gravity wells on the surface; the ground is flat and level under the ship. Plan 12's collision rule holds on both planes: a ship bumps into fixed structures and passes through other ships and bodies.
- Ships never collide with a body in space (decision 16). A ship arrives at a planet by entering its space, a radius round the body, and holds there. A go order ends in the planet's space. The radius is 2.5 body radii, entered at a relative speed under 600; the autopilot brakes to 2 radii and a fast-forward or a liftoff settles there (game constants).
- Descent and liftoff are a command, not a crash. In a planet's space, Enter (or the Descend button) takes the ship down; on the surface, Enter (or Launch) lifts it back to the planet's space. Each is one zoom-path step with the camera (plan 20): the tween to the surface framing, no rotation, the ship drawn on the ground where it came down. The ship keeps its heading; it arrives on the surface at rest at the point under its position in space, mapped to surface coordinates.
- Coordinates. The surface is a square plane of cells, side S per planet type, in the same cell units as structures and the hub (plan 21). The map between a ship's position in the planet's space and a surface point is fixed per planet: the angle round the planet picks the longitude, the depth into the planet's space the latitude, so descending from the same approach lands you at the same place, and the surface does not turn with the body's spin (the spin is a look, decision 15).
- The surface is one face of the body's solid. The face is the solid's top face (the face whose normal points most nearly up with the body standing on its point), and the ground's outline is that face's polygon: a pentagon on a dodecahedron, a triangle on an octahedron or an icosahedron, a kite on a deltoidal solid. The sim's map stays the square of S cells; the face polygon is sized and turned so the square fits inside it with the least scale, the planet's centre at the face's centroid, and the square's wall stays as a dim hairline inside the outline (the ship stops there). Ground between the wall and the outline is drawn but not reachable. Near the surface the body's solid is drawn scaled and turned so this face lies just under the ground (a twentieth of a surface cell below it), its edges on the outline, so the adjacent faces fall away beyond each edge in the body's line colour (plan 20; `client/render/faceground.js`, `scripts/faceground-path.mjs`). Clipping the sim's map to the face polygon is not done: it would move rock, fields and stored structures.
- Structures are anchored to coordinates. In space a structure is anchored to the planet's space (it orbits with the planet, as the hub does with the star); on the surface it is anchored to a surface cell. A planet's space holds at most one structure per crew; the surface holds any number. A structure is a grid (plan 32): a pool, blocks on the three layers, frames waiting to be welded.
- Near a structure, in space or on the surface, you can go to it: Enter the structure view (the station focus). Structure view holds the edit tool. Outside structure view there is nothing to build except the act of founding a structure: on the surface, Found (or the same button in a planet's space when that crew has none there) places a one-cell frame at the ship's position and makes a structure of it.
- Editing is in structure view only, behind the Edit tool in the strip: the picker row of rendered pieces, attach to the face tapped, drag a run, Delete as its own tool, Undo (plan 21). The figure (plan 14) welds from the ship's pool: it runs ship to frame to ship, one load a trip, and the ship must be within its range of the structure for welding to proceed. Anyone in the crew can edit any crew structure; the server validates every place and delete.
- Mining on the surface (plan 31). Ore lies in fields the seed lays down. A ship over a field with Scoop held takes ore into its cargo at the hand rate; an Extractor founded on a field takes it at the Extractor rate and spills it beside itself for scooping or for a drone later. Hauling to a structure or the hub unloads into that grid's pool as now.
- Driving and flight on the surface, one stick. A ship on the surface is in one of two modes, switched by a key or button: driving (on the ground, turns slowly, accelerates hard, bumps into rock and structures) or flight (lifted, turns fast, accelerates softly, passes over rock but not through structures). The controls are the same in both; only the turn rate, the acceleration and what the ship collides with change. Plan 12's lift tiers decide which modes a ship has; the first build gives every ship both.
- The figure (plan 14) is Bolo's builder drawn in cubes: a 3 by 4 figure of blocks each one third of a small grid cube, a red head over a green bar of arms and shoulders, a green body block, two green feet with a gap between. A tap on a resource sends the figure there: it runs from the ship to the deposit, mines a load, and runs it back to the ship's cargo; a tap on a structure sends it to work there. The figure is the miner by hand and the welder; a Scoop over a field is the ship doing the same job faster and coarser.
- Ores follow Astroneer's table (public, well known; the names are Astroneer's, the mapping to our types is ours): six planet-specific ores, each on two planet types, each type carrying a primary and a secondary, and a smelter turning each ore into its metal. Universal deposits lie on every surface.
- Units are Bolo's, taken as ours ([sources/bolo-reference.md](../sources/bolo-reference.md)): the surface sim runs on a 50 Hz tick (20 ms) for driving and the figure; a cell is 256 world units and positions on the surface are integers in those units; headings are brads, 256 to the circle, drawn at the brad (Bolo's 16 facings were its sprite sheet); a surface is 256 by 256 cells like a Bolo map, the seed laying its features inside that (the 32 to 64 of the proposal is replaced). Driving accelerates 0.25 units a tick with the key held and brakes 0.25, coasts with no key, and the damping toggle is Bolo's auto-slowdown, 0.25 a tick when on and no key held; terrain caps: flats 12, rock 0 when driving, a road 16 if one is laid (none yet); a turn is 1 brad a tick on flats, the first 10 ticks of a turn at half rate; obstacles are checked per axis 64 units ahead, a blocked axis stops and the other slides, fully blocked sheds 1 unit a tick. The figure walks 16 units a tick on flats, arrives within 16 units, takes four and pauses 20 ticks at the deposit, and returns to wherever the ship is. Flight over the surface keeps the same tick and units with a cap of 16 and no rock (a proposal). Space keeps Landroid's units and tick; the conversion happens at descent and liftoff.
- The layout comes from the seed and the planet type. Everything about a surface is a function of (world seed, planet id): its side, the ore fields, the rock that blocks flight at level 0, the flats. The server stores only what players change: structures and the ore taken.

## Ores and planet types

| Planet type | Primary ore | Secondary ore | On every surface |
|---|---|---|---|
| Terran (rocky) | Zinc ore | Copper ore | Compound, Resin, Clay, Quartz, Aluminum ore, Graphite |
| Arid (desert) | Copper ore | Tungsten ore | the same |
| Tundra (ice) | Titanium ore | Iron ore | the same |
| Exotic (volcanic) | Lithium ingot | Titanium ore | the same |
| Moon, terran | Tungsten ore | Zinc ore | the same, no Resin |
| Moon, exotic | Iron ore | Lithium ingot | the same, no Resin |

| Ore | Metal (smelter) | Used first for |
|---|---|---|
| Aluminum ore | Aluminum ingot | frames and plates |
| Zinc ore | Zinc ingot | wiring, the constructor's first parts |
| Copper ore | Copper ingot | power blocks, Attractor coils |
| Tungsten ore | Tungsten ingot | Extractor and Miner heads |
| Iron ore | Iron ingot | heavy frames, Turrets |
| Titanium ore | Titanium ingot | hull plates, thruster tiers |
| Lithium ingot | (as is) | batteries |
| Clay, Quartz | Ceramic, Glass | Refiner lining, Solar |
| Compound, Resin, Graphite | (as is) | welding stock, fuel later |

The six types map onto Landroid's planet descriptions by a table in the sim (plan 10 names the vocabulary); moons take the moon types, on a surface 128 cells a side with two sets of fields ([18-moons.md](18-moons.md)). A metal is in the mined class until the smelter makes it, then fabricated (plan 30).

## Open

1. Which words in Landroid's planet descriptions (TYPE, ATMO, FAUNA, FLORA lines) pick the planet type, and the rock density and side of the plane per type.
2. Whether rock is passable at lift level 1 (hover) and above, per plan 12's lift tiers, or always blocks at this stage.
3. How many ore fields a surface has and how fast a field runs out, in hand scoops and Extractor hours.
4. Whether the surface wraps at its edges, stops at a wall, or fades to the planet's space (flying off the edge as a liftoff).
5. Closed: there is no hub (plan 22, The ground start).
7. The figure's mining rate by hand against the Scoop and the Extractor (plan 31), and how far from the ship it will run.
8. The first structure chain: what the refinery, the smelter and the constructor each take and give, and what they cost to found.
6. Where a second ship descending to the same planet appears, and whether two ships can see each other on the surface (they share the plane; the question is the camera, which follows your own ship).

## Proposed

1. Four types to start, picked per planet from Landroid's planet description by a table in the sim: rocky (dense rock, two ore kinds, side 48), desert (sparse rock, one rich field, side 64), ice (flats, rock in ridges, one ore kind plus water for fuel later, side 48), volcanic (rock in rings round vents, rare ore in the vents, side 32). The star's own surface has no plane; a star's space holds the hub.
2. Rock blocks at every lift level until thrusters give lift 4; then it is passable. For the first build rock blocks and there is no lift.
3. Three to six fields per surface, by type, each with 60 to 240 ore at the hand rate of one per 2 s scooping and the Extractor's rate from plan 31; a field runs out and the seed does not refill it.
4. A wall: the plane stops at its edge and the ship slides along it. Liftoff is only the command.
5. Closed: no structure is founded for anyone; every base is a player's.
6. A ship descends to the point its approach maps to; both ships are drawn, and labels name them; each client's camera follows its own ship.
7. By hand: one ore per 2 s at the deposit, four per trip, the figure runs 4 cells a second and will go 24 cells from the ship; the Scoop takes one per 2 s over a field without leaving the ship; the Extractor runs on the day clock (plan 31). The driving ship turns at a third of the flight rate and accelerates at twice it.
   Amended (Collect): the Scoop order is called Collect. The ship parks within 2 cells of the field and the figure walks back and forth, one ore a trip, a trip at most every 2 s over the Drills, so the rate is the Scoop's. All mining on a surface is the figure's: holding Scoop over a field no longer mines it (an automatic miner returns later as equipment), and C sends Collect.
8. Three structures, founded from the ship's pool as one-cell frames and grown with the edit tool: a Refinery (ore in, cleaned ore out, the chain's first step as on the page), a Smelter (one ore in, its metal out, by the table above, 10 s a unit), a Constructor (metals and stock in, blocks and parts out, by a short recipe table: a frame of 2 Aluminum ingot, a Solar of 1 Glass and 1 Copper ingot, an Extractor head of 2 Tungsten ingot, a Thruster of 2 Titanium ingot and 1 Lithium ingot). Each costs 4 Aluminum ingot and 2 Compound to found; the hub starts with enough for one of each.

## Depends on

- Plan 37 for the archaic names of ores in the ground and the symbols beside them.

- Plan 12 for movement, plan 13 for the autopilot and ETA, plan 20 for the zoom path and the camera, plan 21 for pieces and the edit gesture, plan 14 for the figure, plan 31 for ore rates, plan 32 for pools, plan 03 for what the server stores and how it fast-forwards an Extractor on a surface while nobody is there.
- Decision 16 (no collision with bodies; arrival is entering a planet's space).
- [../sources/bolo-reference.md](../sources/bolo-reference.md) for the numbers to mirror from WinBolo and Orona (both GPL, read for numbers, never copied).

## Exit test

- A ship ordered to a planet arrives in its space and holds without touching the body; the log says it arrived, not that it landed.
- Enter in the planet's space puts the ship on the surface at rest, the camera tweened to the surface framing with no rotation; Enter again lifts it back; both tabs on the world see it move.
- The same planet lays out the same rock and fields in two worlds with the same seed and differently in two worlds with different seeds.
- Scooping over a field raises cargo at the hand rate and lowers the field; an Extractor founded on a field spills ore beside itself while the tab is closed, by fast-forward.
- Driving into rock stops the ship; flying over it does not; both stop at a structure. The mode shows in the telemetry.
- A tap on a deposit sends the figure out and back with a load; cargo rises by the load; Zinc ore lies on a terran planet and Titanium ore on a tundra one, by the table, and neither on the other.
- Ore hauled to the hub, smelted into metal, and a frame constructed from it and laid in a structure, through the structures' own panels.
- Found on the surface makes a structure at the ship's position; Enter near it opens structure view; the Edit tool shows the picker; a frame laid there is welded by the figure running ship to frame to ship and appears in the second tab.
- A ship flying into rock stops; a ship flying into another ship does not.
