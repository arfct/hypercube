# The player is a builder, not an avatar

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

## Summary

The player's body in the world is their ship. A small figure leaves it to build, repair or fetch, and comes back; while it is out, it is a cursor with a travel time, not a character. Without a ship, at a Workshop or a bench, the figure can move on its own over a short range, so a crew can build its first vehicle; the player still taps to build, and the figure zips to and fro bringing nearby resources to the frame. This is Bolo's builder (the LGM, "little green man") transposed from a tank to a ship, with a jetpack in place of legs. It answers page question 03 (nobody walks the passageways: the figure works outside the hull) and changes one proposal in the decisions list: the welder is the figure, not the ship's beam.

This plan does not cover the ship itself (plan 22) or what can be built (plan 21).

![Fig. F1. The figure zips loads from the nearest source to a frame off the grid](img/figure.svg)

## How Bolo did it

From the MacBolo manual ([archived copy](https://web.archive.org/web/20070518053532/http:/bishop.mc.duke.edu/bolo/guides/bolomanual)), the rec.games.bolo FAQ ([part 2](http://www.faqs.org/faqs/games/bolo-faq/part2/)), and WinBolo's `lgm.c` and `lgm.h` ([kippandrew/winbolo](https://github.com/kippandrew/winbolo), 1,998 lines in `lgm.c`):

- The player drives a tank. Building is a mode plus a click on the map: "A man will leave the tank, run to the square, build the required object, and return to the tank." Five modes: farm trees, build road or bridge, build building or boat, place or repair pillbox, lay mine.
- The man is a state machine with three states, `IDLE` (in the tank), `GOING`, `RETURN`, and a build wait at the destination (`LGM_BUILD_TIME` 20 ticks; the sim runs every 20 ms, so 0.4 s). One order at a time. A new click while he is out is refused or replaces the order; he carries the resources for that one job (`numTrees`, `numMines` on the request).
- Resources are the tank's inventory, spent when the order is accepted: half a tree for a road or wall, one tree for a pillbox, five for a boat. Repair costs up to a tree depending on damage, and works on anyone's pillbox.
- The man is killable. "If the man gets shot by another player while outside the tank, you will not be able to build any more. A new man will be parachuted in for you, but this may take several minutes." He parachutes to where the tank was, not where he died. In WinBolo, `isDead` drives `lgmParchutingIn`, and a dead tank cancels his orders (`lgmTankDied`); if the tank dies while he is returning he waits until it is back (`deathWait`).
- Everything he does is also visible to others: the man on the map is a tell, and FAQ strategy is mostly about where not to send him.

What this buys Bolo: the tank never stops being the player, building has a travel cost without a second character to control, and the man is a thing the opponent can take from you.

## Settled

- The build queue. The figure skips frames it cannot build yet (short of materials) and builds the rest, nearest first. It carries up to 4 units of material a trip and builds as many frames as that load covers in one trip; a frame dearer than a load goes alone. It loads at the closest source that pays the trip: the ship, or a block of the base (its Storage blocks, else its welded blocks) when the base's pool alone covers it, closest by the path from where the figure stands plus the way on to the trip's first frame. The trip's frames are queued nearest-next from that source. With a load spent and frames left, it goes straight to the closest source for the next trip, and home to the ship only when nothing is left. Building draws on the base's pool first, then the ship's cargo.

- Every player owns a ship, flown by the Autopilot or by hand (page section 03; plan 22).
- The interior is where systems sit and damage lands; nobody walks it (plan 22, proposal 3, now by this plan).
- A ship is a small factory: with ore in its cargo it lays frames and welds Tier 1 structures (section 03).
- Cargo scoops ore by flying through it (section 05).
- The figure's trips are two kinds in the game (plan 16): welding, from the ship to a frame and back with one load from the cargo or the structure's pool, an animation of the tab that holds the Edit tool that commits each weld to the server; and mining, from the ship to a deposit tapped within 24 cells and back with four ore at one per 2 s, stepped by the sim so every tab sees it. It is drawn as the 3 by 4 block figure of point 7 with a pink head, the palette having no red.

## The model

1. **The ship is the player.** Camera, orders, hull, cargo, death: all the ship's. There is no second body with its own hit points on the map screen.
2. **The figure is an order.** Build, weld, grind, repair, fetch: each is a click (or an order from the map) that sends the figure out on a jetpack from the ship to the target, does the work, and returns. One figure, one job at a time, Bolo's three states plus `WORKING`.
3. **Range and travel.** The figure flies at a fixed speed along a path through the free cells, up and over or round the side of any piece, frame or welded, never through one, and stops at the free cell closest to the piece it works on (`client/figpath.js`); the order is refused past a radius from its anchor. The anchor is the ship when the player has one, and the figure's own position when they do not. The ship stays where it is, so building far away means moving the ship first. Travel time is the cost of building at a distance, as in Bolo, and the reason to park well.
4. **Resources are fetched when the frame is off the grid.** A frame on a grid is paid from that grid's pool with no trip (plan 32). A frame on no grid, or on a different grid from the resources, is paid by the figure carrying loads from the nearest source in range, one load per trip: the ship's cargo, a Storage, loose ore on the ground. The frame finishes when enough loads have arrived. The player taps once; the trips are the figure's.
5. **Fetching.** The figure brings back one thing at a time: a dropped component, a piece of a wreck, an item on a planet's face. Bulk ore is scooped by the ship, not the figure. This keeps the Cargo block meaningful and makes "pick up" a short trip.
6. **Loss.** The figure can be hit by the same threat that hits hulls. A lost figure means no building until a new one is issued at the home Bay or by a Workshop, after a delay. It respawns at the ship's position, as Bolo's man does. The ship dying cancels the figure's orders; if the ship dies while the figure is returning, it waits for the loaner.
7. **The figure's look.** Bolo's little green man drawn in cubes: a 3 by 4 figure of blocks, each one sixth of a small grid cube, a red head block over a green bar of three (arms and shoulders), one green body block below, and two green feet at the corners with a gap between. It stands four blocks tall, two thirds of a small cube (halved from a third of a small cube a block, which read as too big beside the pieces). Flat fills and 1 px edges like every block; it carries its load as one more block on its back. It turns to face the way it walks, easing over about 0.15 s, on a base grid, at the ship level and on a surface.
7. **Seen by everyone.** The figure is drawn for every player, so a crewmate can see what is being built and where. The away log reports what a figure did ("welded Solar Wing #2 to the hub" is the figure's line).
8. **Piloting and the figure.** At the map, the figure is an order like any other. Zoomed in, the figure's trip is drawn in real time and the pilot can cancel it by moving the ship out of range, which recalls it.
9. **Light movement without a ship.** A player with no ship (a new player at the home Bay, a crew building its first vehicle at a Workshop, a pilot whose ship is a wreck) is the figure alone. It moves by tap within a small radius of a Bay, Workshop or Landing Pad, with the jetpack, slowly, and can build and fetch there. It cannot leave the base, scoop, fight or carry more than one load. The first thing it builds is a ship, and then the ship is the player again. This is the one case where the figure is a character, and it is kept small so it does not become one.

## Open

1. The welder. The page says the ship's Extractor beam is also the welder (section 05), so a ship needs no seventh block. This plan says the figure welds. One has to go.
2. Whether the figure is drawn inside the ship when idle, or not at all.
3. Whether the figure's speed, range and respawn delay are constants or upgrades (a Workshop refit).
5. How far "light movement" reaches: the module's cell, the base, or anywhere on a planet's face.
4. Whether two players' figures can work the same frame, as two Bolo men could repair the same pillbox.

## Proposed

1. The figure welds and grinds; the beam breaks ore off asteroids and nothing else. "A ship is a small factory" stays true because the ship carries the cargo and the figure. The decisions list's "the ship's extractor beam is also its welder" is withdrawn by this plan, pending the group.
2. Not drawn when idle. The ship is the player.
3. Constants in v0.5: range 6 large cells, speed 2 cells a second, respawn 60 s of sim time. Refits are a v1 question.
4. Yes. Anyone can weld anyone's frame (page section 07) applies to figures; two figures on one frame finish it twice as fast.
5. The base's connected grid plus the figure's range beyond its edge, and on a planet, the same from a Landing Pad. Not the open sector. A figure that has nothing to anchor to is recalled to the nearest Bay.

## Depends on

- Plan 21 for frames, welding and grinding.
- Plan 22 for the ship's cargo and death.
- Plan 40 for what can hit the figure.
- Plan 13 for how a figure's trip plays under the two clocks.
- [../sources/bolo-reference.md](../sources/bolo-reference.md) for the numbers to mirror from WinBolo and Orona (both GPL, read for numbers, never copied).

## Exit test

- In the S2 world: click a frame within range, the figure flies out, welds for the frame's cost in cargo, returns; click out of range, the order is refused with the range shown.
- A figure lost to a threat, the ship unable to build, a new figure issued after the delay at the ship's position, all in the away log.
- A fetch: a wreck piece carried back to the ship one trip at a time, while the ship scoops ore by flying through it.
- A new player with no ship: the figure at the home Bay taps a ship frame on the Workshop bench (a new grid, not the station's), zips between the station's Storage and the frame until it is welded, and boards the result.
- Proposal 1 confirmed or reversed by the group, and the page's Extractor beam card and decisions.md updated to match.
