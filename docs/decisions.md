# exo*space design decisions, 2026-10-25

The record of one working session that turned a daily-turn proposal into the current exo*space page. Each entry gives the decision, the reason given, and what would reopen it.

## Summary

exo*space is a drop-in co-op basebuilder, not a daily-turn game. Every player owns a ship; bases are shared. Ships are ordered at the map and piloted when zoomed in. Everything is built from mitered cubes in three layers, Space Engineers outside and FTL inside, and the world is drawn isometric in Landroid's line style. Dan Sandler's daily-turn 4X, exo*planets, is a separate game on the same engine. Decisions 1 through 12 below were made by people in the group on 2026-10-25; 13 to 15 on 2026-10-26, after the first build of the game. The list under "Proposed by the page, not decided" was filled in by the page author and has not been reviewed.

## The starting point was a daily-turn co-op design

The brief: the group loves basebuilding; build something the group can basebuild together, along the lines of a Lunatic Fringe or Escape Velocity server, and "2D Space Engineers, a little". The inputs were Dan's four documents (see [sources.md](sources.md)) and an existing synthesis page with its research note. That page proposed one shared base per crew, one build vote per player per day, one scout per player, a nightly turn, and 30-turn seasons.

Of Dan's four documents, only Stardle was readable through the Docs connector; the other three returned permission denied. The research note in `sources/` quotes all four and stands in for the three.

## Decisions

1. **The daily turn is retired.** Turn-based cooperation is not fun unless each person has their own stuff to play with; one shared base with one vote is "Betrayal at House on the Hill with only one token". It should be drop-in, drop-out, like Valheim. The 4X is not the basebuilding game, and the same graphics engine can serve both. Reopens if the group wants a game played in five minutes a day; that game is exo*planets.
2. **Command by default, pilot by choice.** The basebuilder runs on a non-real-time scale like an RTS; you send a ship to get ore without piloting it; zooming in to first-person piloting gives you space Bolo. This made Landroid's Autopilot the main controller and its touch flight the zoomed-in one. Reopens if the two clocks cannot coexist in one world (open question 01 on the page).
3. **Blocks come from the Block Builder doc; the look is isometric line art.** The Tea in Space: Block Builder doc came in with the question of how an isometric 2D space world would look with vector assets and occlusion, Vectrex-like, as Landroid is. The page adopted the doc's mitered vertices, components, tools and per-face color, and a painter's-order renderer that fills faces with background shades so nearer faces hide farther lines.
4. **The illustration was replaced by drawn blocks.** The hero illustration was rejected as not realistic. The page now draws its hero from the same block rules it describes, and pulls in Space Engineers building: frame then weld, grind to salvage, blueprints and projectors, symmetry.
5. **The page describes only the current proposal.** Asked for twice: drop the chat references, then drop all references to prior discussions. History lives in this file.
6. **There are space bases and planet bases; planets and stars are cubes.** A planet's top face is a build surface. A star is a single cube.
7. **Bases are large grid; ships and vehicles are small grid.** After Space Engineers.
8. **A ship is a small factory; resources are scooped; refining gates the next tier.** A ship builds extractors, extractors release resources you must scoop up, and later you need refiners and reactors to make materials for telescopes, landing pads, storage and attractors.
9. **Ships and bases have three layers, with one FTL-style interior.** Space Engineers-like ships but more like FTL; only one interior layer; the top layer pops off to look inside; all passageways are 2D.
10. **All three layers are full cubes.** A correction to the first version of decision 9: the bottom layer is foundation, wheels or thrusters; walls are 1 × 1 × 1; a thinner or angled piece still occupies its whole cube. The same correction asked for the page's prose to be condensed, which cut it from 4,981 words to 2,785.
11. **Pieces come straight, convex or concave, and the renderer draws all three.** Convex and concave pieces are supported too. The page already listed the Block Builder's four vertex treatments but drew only straight slopes. The renderer now builds every piece as a height field, in slope, corner and inner-corner kinds with each profile. FIG. 04 shows the nine. In FIG. 01 the hub roof is straight with quarter-cone corners, the workshop roof is convex, concave fillets join the corridors to the hub, and the planet's top edges and corners are convex. No reopening condition was given.
12. **A planet is one cube standing on its point; orbits and rings are squares; bodies and grids are never drawn together.** (The cube and the square orbit are superseded by decision 15; the rule that bodies and grids never share a figure at one scale stands.) Planets, moons and stars are drawn by their own routine as a single cube with its body diagonal vertical, projected with the page's own dimetric projection, poles at the top and bottom vertices, not built from cells. The page's camera sits at 32.5° elevation and a top face of a cube on its point has its normal at 35.3°, so with a top face toward the viewer the cube reads as a flat square; the default turn shows two upper faces and one lower face instead. Drawing a body beside a base at the same scale read as a block, so the hero and the ship figure lost their bodies and FIG. 04 holds only bodies.
13. **The views are one nested zoom, not separate modes.** The system view is the outermost: the star, the planets on their square orbits, stations and ships as marks. Zooming in (wheel, pinch, or a tap on a planet) goes to the planet, large and centred with what orbits it; zooming in again goes to a face of the planet, the surface grid on that face; a station tapped in orbit is a focus of its own, reached the same way. Each step is one continuous camera move under the same orthographic projection, a scale and a translate of one scene, no cut; zooming out reverses it, and north keeps its screen direction all the way in and out. The first build had the system map, the pilot camera and the builder as three separate screens, which read as three games. Plan 20 holds the path. Reopens if a level needs its own projection (a face seen square-on, say), which would make that step a cut.
14. **The one rotation is the tilt into the pilot camera.** Switching into navigation goes from the isometric view to an overhead perspective in one dolly-and-fov morph, the camera tilting from 30 to 60 degrees of elevation under a constant azimuth, so the pilot camera keeps north up rather than heading up; leaving it morphs back to the orthographic framing of the level the player was at. Nothing else on the zoom path turns. Rotate left, rotate right (a quarter turn each, the camera orbiting the focus in a short tween), tilt (30 or 60 degrees) and the underside flip are explicit controls and are not on the path; they replaced the four compass buttons, which doubled the slope's own N, E, S, W buttons in the builder. Taken because every added rotation is a place the player loses north, and one is the fewest that gives a driving view. Reopens if heading-up proves necessary for piloting on a phone, which would make the pilot camera a second rotation and a continuous one.
15. **Orbits are circles drawn faded; bodies are polyhedra that spin.** Orbits are circles at Landroid's radius and speed, drawn as faded lines (Landroid draws them in half-alpha cyan), not squares; the sim's position is an angle on the circle. Planets, moons and stars are regular or semi-regular polyhedra picked per body from the seed among the Platonic, Archimedean and Catalan solids up to 120 faces, weighted so most have fewer than 24, with flat dark faces and 1 px edges, no lighting; each spins about its own axis at a rate from the seed and runs its orbit, both derived from sim time. The face level frames the face nearest to up when it is entered. Bodies and grids still never share a figure at one scale. Replaces the orbit and cube parts of decisions 6 and 12; the page's Bodies card and figures follow when the page is next edited. Reopens if the polyhedra read as noise at the system level, which would narrow the set. A ring follows its body's midline cross-section, scaled out, so it has as many sides as the body has at the midline: a cube on its point six, an octahedron four, an icosahedron ten; the square ring of decision 12 goes with the cube.

## Proposed by the page, not decided

These fill gaps the decisions left. Each is a reasonable default, and none has been put to the group.

- Storage is Tier 1, though the notebook lists it with the sophisticated structures. A planet base needs somewhere to put scooped ore before a Refiner exists.
- One small-grid cell is a third of a large-grid cell.
- Ships use a 12-cell grid, from the Block Builder doc's list of 6, 8, 9, 12 and 16.
- The ship's extractor beam is also its welder, so a ship needs no seventh block type to build.
- Passageways are the connectivity rule: a system works only while a passageway joins its room to the cockpit.
- One ship per player. Ship death leaves a wreck, recovered with a loaner.
- Two resources only: Metal, as ore or refined, and Power.
- Telescope reveals a sector without flying there; Attractor pulls loose ore into adjacent Storage. The notebook names both without defining them.
- No PvP. Threat is environmental.
- v0 is two ships, one sector, one server, with state in one JSON file.

## Open questions

Section 10 of the page holds eight: how the map clock and the cockpit clock meet; whether loose ore drifts away; whether anyone walks the passageways; an 8- or 12-cell grid; ships per player; server language; ship death; and whether exo*planets can share the server as an outer zoom level. The first decides the server's architecture and is the v0 toy's stated job.

The next change to the page starts from decision 12 and the list above, not from the daily-turn draft.
