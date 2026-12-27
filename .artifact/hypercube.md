---
title: "Hypercube"
date: 2026-10
status: wip
category: game
tags: [game, web, multiplayer]
url: https://hypercube.fyi
media:
  - src: home-base.png
    caption: A base on the home planet, with one player's rover on its pad and another's collecting copper ore from the field behind
    alt: Three-quarter view of a dark tiled plain with a wireframe base of cubes, sloped walls and a dome, a small rover on a pad beside it, a second rover on an orange field, a green field at the right, and text in the top corners naming the planet, a checklist and two crew online
  - src: rover-build.png
    caption: The rover in build mode, beside the build window's Motion tab
    alt: Close-up of a small wheeled rover made of blocks, with round engines at the rear and sloped panels along its sides, next to a panel listing engines with their thrust, fuel and cost
  - src: planet.png
    caption: Sagittarius Omega 5, a truncated icosahedron, with its moon, an octahedron, on its orbit
    alt: A faceted ball of pentagons and hexagons drawn in thin lavender lines on a starfield, circled by a faint orbit with a small pink octahedron on it
  - src: system.png
    caption: The home system from above, with the star at the centre, six planets on their orbits and an NPC depot beside the outermost
    alt: Concentric faint circles on a starfield, a green polyhedron at the centre and small pink and lavender polyhedra on the rings, one labelled OLM DEPOT
credits: [dsandler, alcor]
unconfirmed: [date, status]
---

On a planet's surface in Hypercube, the ground is one face of the planet's solid. It is a square map of 256 by 256 cells, laid out from the world's seed and the planet's type and set inside the outline of the face, with the rest of the polyhedron drawn beneath it so the adjacent faces fall away past each edge. In the first image the face belongs to a truncated icosahedron. A base stands in the middle of it, built of cubes, slopes and sphere-octant corners under a domed roof; one player's rover is parked on its pad, and a second player's rover is collecting copper ore from a field behind it.

The game grew from a proposal page of October 2026 for a drop-in co-op space game, drawn from Dan Sandler's design documents, Bolo and Space Engineers, with Landroid, the Android 14/15 easter egg, as its engine. Ships and bases are three layers of cells, each holding a cube, slope, corner or inner corner in a straight, convex or concave profile, and the build window lists each block with what it does and what it costs. A crew starts with one rover on its home planet and works through 23 checklist steps to a warp core, mining ore, leaving machines to refine it and welding blocks from what they make; a scripted crew of three takes about two hours. The view is one continuous zoom, from the rover's own grid in the second image out through its planet and system, in the third and fourth, to a galaxy of 50 sectors generated from one seed.

Each sector has its own piece of music, its tempo and theme taken from the sector's seed and its bars counted from the Unix epoch, so every player in a sector hears the same chord at the same moment. When the last player leaves, the server stores the world and stops its clock; the next to connect finds it fast-forwarded by the time that passed. AI agents play through an MCP endpoint, signed in as their player and flying that player's ship. The game runs in a browser at hypercube.fyi, after signing in with an email code, Google or Apple.

TypeScript, JavaScript, Three.js, Cloudflare Workers, Durable Objects, D1. 2026.
