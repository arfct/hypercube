# The planet surface

A planet's surface is a second flight plane: the same ship, the same stick, the same orders, on ground laid out from the planet's seed and type. Structures stand at fixed surface coordinates. Ore lies in fields. This plan names what the surface shares with space, what it adds, and how a ship moves between the two. It supersedes the landing model in plans 13 and 21 (a landing into the gravity well, a Landing Pad to set down on) and the descent-into-edit-mode sketch of 2026-10-26.

## Settled

- Four levels, one path (plan 20): system, planet, surface, structure. The surface is the third level of the zoom path for that planet, entered from the planet's space and left back to it. Structure view is a branch from either space or the surface, as the station focus already is.
- Flight is the same on both planes. Thrust, turn, damping, the speed limit, drag-to-boost, tap to navigate, the autopilot's full-speed-and-brake profile (plan 13) and the orders go, scoop, haul, build and return all work on the surface as in space. The one physical difference: no gravity wells on the surface; the ground is flat and level under the ship. Plan 12's collision rule holds on both planes: a ship bumps into fixed structures and passes through other ships and bodies.
- Ships never collide with a body in space (decision 16). A ship arrives at a planet by entering its space, a radius round the body, and holds there. A go order ends in the planet's space.
- Descent and liftoff are a command, not a crash. In a planet's space, Enter (or the Descend button) takes the ship down; on the surface, Enter (or Launch) lifts it back to the planet's space. Each is one zoom-path step with the camera (plan 20): the tween to the surface framing, no rotation, the ship drawn on the ground where it came down. The ship keeps its heading; it arrives on the surface at rest at the point under its position in space, mapped to surface coordinates.
- Coordinates. The surface is a square plane of cells, side S per planet type, in the same cell units as structures and the hub (plan 21). The map between a ship's position in the planet's space and a surface point is fixed per planet: the angle round the planet picks the longitude, the depth into the planet's space the latitude, so descending from the same approach lands you at the same place, and the surface does not turn with the body's spin (the spin is a look, decision 15).
- Structures are anchored to coordinates. In space a structure is anchored to the planet's space (it orbits with the planet, as the hub does with the star); on the surface it is anchored to a surface cell. A planet's space holds at most one structure per crew; the surface holds any number. A structure is a grid (plan 32): a pool, blocks on the three layers, frames waiting to be welded.
- Near a structure, in space or on the surface, you can go to it: Enter the structure view (the station focus). Structure view holds the edit tool. Outside structure view there is nothing to build except the act of founding a structure: on the surface, Found (or the same button in a planet's space when that crew has none there) places a one-cell frame at the ship's position and makes a structure of it.
- Editing is in structure view only, behind the Edit tool in the strip: the picker row of rendered pieces, attach to the face tapped, drag a run, Delete as its own tool, Undo (plan 21). The figure (plan 14) welds from the ship's pool: it runs ship to frame to ship, one load a trip, and the ship must be within its range of the structure for welding to proceed. Anyone in the crew can edit any crew structure; the server validates every place and delete.
- Mining on the surface (plan 31). Ore lies in fields the seed lays down. A ship over a field with Scoop held takes ore into its cargo at the hand rate; an Extractor founded on a field takes it at the Extractor rate and spills it beside itself for scooping or for a drone later. Hauling to a structure or the hub unloads into that grid's pool as now.
- The layout comes from the seed and the planet type. Everything about a surface is a function of (world seed, planet id): its side, the ore fields, the rock that blocks flight at level 0, the flats. The server stores only what players change: structures and the ore taken.

## Open

1. The planet types and what each lays down. Landroid's star classes and planet descriptions (TYPE, ATMO, FAUNA, FLORA lines) are the vocabulary; which of them decide ore kinds, rock density and the side of the plane.
2. Whether rock is passable at lift level 1 (hover) and above, per plan 12's lift tiers, or always blocks at this stage.
3. How many ore fields a surface has and how fast a field runs out, in hand scoops and Extractor hours.
4. Whether the surface wraps at its edges, stops at a wall, or fades to the planet's space (flying off the edge as a liftoff).
5. Whether the hub counts as a structure in the star's space under the same rules (one per crew) or stays the special case it is now.
6. Where a second ship descending to the same planet appears, and whether two ships can see each other on the surface (they share the plane; the question is the camera, which follows your own ship).

## Proposed

1. Four types to start, picked per planet from Landroid's planet description by a table in the sim: rocky (dense rock, two ore kinds, side 48), desert (sparse rock, one rich field, side 64), ice (flats, rock in ridges, one ore kind plus water for fuel later, side 48), volcanic (rock in rings round vents, rare ore in the vents, side 32). The star's own surface has no plane; a star's space holds the hub.
2. Rock blocks at every lift level until thrusters give lift 4; then it is passable. For the first build rock blocks and there is no lift.
3. Three to six fields per surface, by type, each with 60 to 240 ore at the hand rate of one per 2 s scooping and the Extractor's rate from plan 31; a field runs out and the seed does not refill it.
4. A wall: the plane stops at its edge and the ship slides along it. Liftoff is only the command.
5. Yes: the hub is the crew's structure in the star's space, founded for them at world creation, so the one-per-crew rule has no exception.
6. A ship descends to the point its approach maps to; both ships are drawn, and labels name them; each client's camera follows its own ship.

## Depends on

- Plan 12 for movement, plan 13 for the autopilot and ETA, plan 20 for the zoom path and the camera, plan 21 for pieces and the edit gesture, plan 14 for the figure, plan 31 for ore rates, plan 32 for pools, plan 03 for what the server stores and how it fast-forwards an Extractor on a surface while nobody is there.
- Decision 16 (no collision with bodies; arrival is entering a planet's space).

## Exit test

- A ship ordered to a planet arrives in its space and holds without touching the body; the log says it arrived, not that it landed.
- Enter in the planet's space puts the ship on the surface at rest, the camera tweened to the surface framing with no rotation; Enter again lifts it back; both tabs on the world see it move.
- The same planet lays out the same rock and fields in two worlds with the same seed and differently in two worlds with different seeds.
- Scooping over a field raises cargo at the hand rate and lowers the field; an Extractor founded on a field spills ore beside itself while the tab is closed, by fast-forward.
- Found on the surface makes a structure at the ship's position; Enter near it opens structure view; the Edit tool shows the picker; a frame laid there is welded by the figure running ship to frame to ship and appears in the second tab.
- A ship flying into rock stops; a ship flying into another ship does not.
