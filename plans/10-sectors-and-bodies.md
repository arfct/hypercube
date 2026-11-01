# Sectors and bodies

## Settled

- A sector is a star system generated from one seed by Landroid's `Universe.kt`: star class O to M, 1 to 10 planets, Keplerian orbits (page section 06).
- No global map. A sector exists once the first ship enters it, so the server stores seeds and changes, never terrain (page section 04; decision log in [docs/decisions.md](../docs/decisions.md)).
- Planets, moons and stars are polyhedra (decision 15, replacing the cube of decisions 6 and 12): each body takes one regular or semi-regular solid from the seed, its circumradius from its radius, and every face is a large-grid build surface with gravity toward the centre, so a planet has as many surface layers as faces (plan 20). A star is one polyhedron in its class color. The weights below make most bodies land under 24 faces.

  | Faces | Solids |
  |---|---|
  | 4 to 12 | tetrahedron, cube, octahedron, dodecahedron, rhombic dodecahedron |
  | 14 to 20 | cuboctahedron, truncated octahedron, truncated cube, icosahedron |
  | 24 to 32 | tetrakis hexahedron, triakis octahedron, deltoidal icositetrahedron, rhombicuboctahedron, truncated cuboctahedron, rhombic triacontahedron, icosidodecahedron, truncated icosahedron, truncated dodecahedron |
  | 48 to 120 | disdyakis dodecahedron, pentakis dodecahedron, triakis icosahedron, deltoidal hexecontahedron, rhombicosidodecahedron, truncated icosidodecahedron, disdyakis triacontahedron |

- A body is one solid, not cells, drawn by its own routine: it stands on a vertex, spins about its vertical axis at a per-body rate from the seed, and is projected like every block. Bodies and grids are never drawn in one figure at one scale. The surface layer shows a face as a grid; the body itself is never subdivided. Rings, where a planet has them, follow the body's midline cross-section scaled out, so a ring has as many sides as the body has there (a cube on its point six, an octahedron four). Moons take their planet's family and orientation, with their own faces and orbit; which planets have them, their sizes, orbits and surfaces are [18-moons.md](18-moons.md).
- Orbits are circles at the radius `Universe.kt` gives, drawn as faded lines (decision 15; plan 20); they run in days, not at its speed (plan 13).
- Richness and Habitability, 0 to 15 each, from exo*planets (page section 05).
- The discovered-sector map is the union of everyone's flights, one per base (page section 03).
- Sectors connect by the galaxy of [41-galaxy.md](41-galaxy.md), built: a disc of sectors from the world seed, lanes by the relative neighbourhood graph, a warp as a zoom in on a neighbour, a sector generated from the world seed with its index on the first arrival (its planet ids carry the sector, `s<index>p1`).

![Fig. P1. A planet stands on a corner; its ring and its moon's orbit are squares](img/planet.svg)

## Open

1. Settled by plan 41 (built). The page says "multiple sectors by jump" (section 08, v1) and the map in FIG. 02 draws sectors as a graph. What a jump costs, where jump points sit, and whether the graph is generated from the world seed or grown as ships explore are undefined.
2. What a planet's top face holds before anyone lands: "a ruin, a signal, a nest" (section 05). How often, and what each does.
3. Asteroids and wrecks give ore (section 05, Resource 01). Whether asteroids are bodies in `Universe.kt`'s sense (orbiting, generated) or loose objects.
4. Whether exo*planets reads the same seeds (page question 08).

## Proposed

1. Drawn in [41-galaxy.md](41-galaxy.md): sectors on a disc from the world seed, lanes by the relative neighbourhood graph, the warp as a zoom in on a neighbour. The earlier proposal: the sector graph is generated from the world seed: each sector has a fixed set of neighbours, and a jump is a warp, ordered at the sector map, available only to a ship with T6 thrusters (plan 12) and from the sector's edge. Explored sectors are the subgraph anyone has entered. Nothing is stored for an unvisited neighbour but its seed.
2. One in three planets holds one feature, chosen by the sector's seed from the Namer's tables. v0 has none; v1 adds the three the page names. NPC bases are not features: they are generated grids, one sector in three ([49-npc-bases.md](49-npc-bases.md)); a ruin or signal is a place a job sends a crew (plan 34).
3. Asteroids are a belt per sector, generated like planets but with no landing; the Extractor beam breaks ore off them.
4. Yes, as a read-only outer zoom; see plan 03.

## Depends on

- Plan 03 for the state format and what "changes" to a sector are.
- Spike S1 for the port of `Universe.kt`.

## Exit test

- A sector viewer in the S4 renderer: enter a seed, see the system drawn as polyhedra on circular orbits at the map zoom, spinning, with names from the Namer; `node scripts/check-polyhedra.mjs` in `game/` building all 25 solids with the face counts of the table.
- The 50-seed fixture from S1 passing.
- A written definition of the sector graph and of the three planet features, in this file, replacing the proposals above.
