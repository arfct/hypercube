# The galaxy

The galaxy is the zoom path's outermost level: a map of sectors, each a star system, laid out from the world seed on a plane and joined by warp lanes. Zooming out of the system view shows the current sector as one star among its neighbours; zooming in on a sector enters it, and that is how a ship warps. The galaxy answers the open question in [10-sectors-and-bodies.md](10-sectors-and-bodies.md) (how sectors connect) with one structure, and gives the tech tree's R4 and R5 ([36-tech-tree.md](36-tech-tree.md)) their map.

This plan covers the layout, the lanes, the view, the warp, what the server stores and what the map shows. It does not cover what a sector holds (plan 10), fuel (plan 13) or the lore of the regions (plan 11).

## Settled

- The zoom path has a sixth, outermost level, galaxy, above system: galaxy, system, planet, surface, structure, ship. The View menu lists it; + and − step to it; a pinch out at the system level reaches it. Projection overhead (elevation 90, north up), perspective like every level ([20-style-and-rendering.md](20-style-and-rendering.md)).
- A sector exists once the first ship enters it; the server stores seeds and changes, never terrain (plan 10). The galaxy adds nothing stored for an unvisited sector but its position and its lanes, both derived from the world seed.
- A warp needs T6 thrusters and is ordered from the galaxy map or the Go menu, costs fuel by the lane, and is taken from the sector's edge (plans 10, 12, 36).
- Every player in a world shares one galaxy; the explored part is the union of everyone's flights (plan 10).

## Layout

The galaxy is a plane of sectors in a disc, generated from the world seed:

- **Positions.** Sectors are points from a blue-noise sample of the disc (Poisson disc, minimum spacing one lane unit), so no two are on top of each other and the field reads as a star map, denser toward the centre by a radial density falloff. The count is fixed per world: 200 proposed, enough that a crew at R5 has seen a tenth of it.
- **Home.** The world's home sector is the one nearest the disc's edge in a seeded direction, so every crew starts at the rim and the galaxy's interior is the far side the tech tree needs. Regions (plan 36) are the annuli inward: the rim ring, the middle, the core.
- **Lanes.** Sectors are joined by the relative neighbourhood graph of the positions (two sectors are joined if no third is closer to both than they are to each other), which gives each sector two to five lanes, no crossings, and a connected graph with long detours round gaps, so a route is a choice. A lane's length in lane units is its fuel cost at T6.
- **Names and classes.** Each sector's seed is the world seed hashed with its index; its star class comes from that seed (plan 10), so the map can show a sector's class before anyone has entered it: the colour of the dot is the class colour, which is what a crew reads to decide where to go for a planet type (plan 36's access section).

## The view

| Thing | Drawn as |
|---|---|
| A sector | A dot in its star class colour; the current sector ringed in chartreuse; the home sector flagged; a visited sector a filled dot, an unvisited one an outline |
| A lane | A faded line (lavender at 0.28, as orbits) between two sectors; the lanes from the current sector at full; a lane only ships with T6 can take, dashed until the crew has T6 |
| Ships | Your ship as its mark at its sector; other players' ships as marks; a ship in warp as a mark moving along the lane |
| Bases | A small station mark beside a sector that holds one of the crew's bases (plan 23); NPC bases, once known, as pink marks |
| Labels | One, as at every level: the selected sector or else the current one, name and class; the rest on tap |
| The frame | Centred on the current sector at the system level's half-height times the lane unit, so the neighbours are in view; pan and pinch move and zoom it within the disc; the sky behind it at the galaxy lens |

Telemetry at the galaxy level: SECTOR (the current), CLASS, LANES (count), the selected sector's name, class, distance in lane units and fuel, and whether it has been visited. The large button reads WARP TO <name> when a lane from the current sector to the selected one exists and the ship can take it, else the reason (NEEDS T6, NO LANE, FUEL 12 / 8).

## Warp

- Zooming in on a sector that is not the current one (a tap on it, then Zoom in or the large button) orders the warp if the ship can take the lane; the view stays at the galaxy level with the ship's mark moving along the lane for the warp's duration, then zooms into the new sector as the system level. Zooming in on the current sector is the ordinary step down.
- A warp takes the ship to the sector's edge first (an ordinary move at the system layer, autopilot), then along the lane at a fixed duration per lane unit (10 s proposed, sim time, so the fast-forward rule of plan 15 applies to a warp like any move), arriving at the edge of the new sector nearest the lane.
- Fuel: the lane's length in units, from the ship's fuel (plan 13); a ship short of fuel cannot order it.
- Cargo and pieces travel with the ship; the away log reports the warp as `WARP: <from> -> <to>`.

## Server and state

- The world state gains `galaxy`: the sector count, the positions and lanes are not stored (derived from the seed on both sides by one shared function in `sim/galaxy.ts`), only the set of visited sector indices and, per visited sector, its state as now.
- A sector not yet entered has no Durable Object state; the first ship's arrival generates it from its seed as the home sector was generated. The clocks rule of plan 13 (a sector runs at the map speed unless someone pilots in it) holds per sector.
- The galaxy view needs nothing from the server but the visited set and the ships' sector and warp progress, which the state already carries per ship once `sector` and `warp` fields are added.

## Open

1. The count and the disc: 200 sectors in a disc, or fewer in a smaller disc for v1 (50) with the count a world setting.
2. Whether lanes are the relative neighbourhood graph (two to five lanes, as proposed) or the Gabriel graph (denser) or a Delaunay subset.
3. The warp's time per lane unit and whether a warp can be interrupted.
4. Whether the galaxy level is reachable before the crew has T6 (as a map to plan by, proposed) or only once a warp is possible.
5. Regions' boundaries: annuli by radius (proposed) or clusters by a second seed.

## Proposed

1. 50 for v1 as a world setting, 200 the default once the far side has content.
2. The relative neighbourhood graph.
3. 10 s a lane unit, not interruptible.
4. Reachable from the start, read-only until T6: a crew plans before it can go.
5. Annuli: rim, middle, core, at radii 1, 0.6 and 0.3 of the disc.

## Depends on

- Plan 10 for sectors and their seeds; plan 03 for the state and the Durable Object per world.
- Plan 12 for T6 and plan 13 for fuel and the clocks.
- Plan 20 for the zoom path and the projection table; plan 39 for the sky at the galaxy lens.
- Plan 36 for what the regions hold.

## Exit test

- Zoom out of the system level reaches the galaxy, with the current sector ringed, its neighbours' lanes at full and their classes shown as colours; Zoom in on the current sector returns to the system level star for star.
- The galaxy of a seed is the same on two clients and on the server (positions, lanes, classes), checked by `scripts/check-galaxy.mjs` on three seeds.
- A ship with T6 and fuel warps to a neighbour: the mark runs the lane in the stated time, the new sector is generated on arrival, the second tab sees the ship there, and the away log has the line.
- A ship without T6 sees the lanes dashed and the large button reading NEEDS T6.
