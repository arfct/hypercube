# Sectors and bodies

## Settled

- A sector is a star system generated from one seed by Landroid's `Universe.kt`: star class O to M, 1 to 10 planets, Keplerian orbits (page section 06).
- No global map. A sector exists once the first ship enters it, so the server stores seeds and changes, never terrain (page section 04; decision log in [docs/decisions.md](../docs/decisions.md)).
- Planets and stars are cubes. A planet's side comes from its radius; each of its six faces is a large-grid build surface, with gravity toward the centre, so a planet has six surface layers (plan 20). A star is one cube in its class color (decision 6; page section 05, Bodies).
- A planet is one cube, not cells, drawn by its own routine (decision 12): it is the block cube flipped vertically, axis vertical, three faces meeting at the top point, poles at the top and bottom points. Bodies and grids are never drawn in one figure at one scale. The surface layer shows a face as a grid; the body itself is never subdivided. Rings, where a planet has them, are a square around the midline between the poles, in the plane perpendicular to the axis. Moons are cubes oriented the same way as their planet, with their own six faces and square orbit.
- Richness and Habitability, 0 to 15 each, from exo*planets (page section 05).
- The discovered-sector map is the union of everyone's flights, one per base (page section 03).

![Fig. P1. A planet stands on a corner; its ring and its moon's orbit are squares](img/planet.svg)

## Open

1. How sectors connect. The page says "multiple sectors by jump" (section 08, v1) and the map in FIG. 02 draws sectors as a graph. What a jump costs, where jump points sit, and whether the graph is generated from the world seed or grown as ships explore are undefined.
2. What a planet's top face holds before anyone lands: "a ruin, a signal, a nest" (section 05). How often, and what each does.
3. Asteroids and wrecks give ore (section 05, Resource 01). Whether asteroids are bodies in `Universe.kt`'s sense (orbiting, generated) or loose objects.
4. Whether exo*planets reads the same seeds (page question 08).

## Proposed

1. The sector graph is generated from the world seed: each sector has a fixed set of neighbours, and a jump is a warp, ordered at the sector map, available only to a ship with T6 thrusters (plan 12) and from the sector's edge. Explored sectors are the subgraph anyone has entered. Nothing is stored for an unvisited neighbour but its seed.
2. One in three planets holds one feature, chosen by the sector's seed from the Namer's tables. v0 has none; v1 adds the three the page names.
3. Asteroids are a belt per sector, generated like planets but with no landing; the Extractor beam breaks ore off them.
4. Yes, as a read-only outer zoom; see plan 03.

## Depends on

- Plan 03 for the state format and what "changes" to a sector are.
- Spike S1 for the port of `Universe.kt`.

## Exit test

- A sector viewer in the S4 renderer: enter a seed, see the system drawn as cubes and orbits at the map zoom, with names from the Namer.
- The 50-seed fixture from S1 passing.
- A written definition of the sector graph and of the three planet features, in this file, replacing the proposals above.
