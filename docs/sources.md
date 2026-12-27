# Hypercube sources

What the design draws on, and whose it is.

## Documents by people in the group

These are private, so this page gives the credit and not the text.

- **Dan Sandler**: *Spacecube Ho!*, *Stardle ☄*, *exo\*planets* and *game idea post-its*. The design takes from them ships built out of harvested resources, sectors generated on first visit, the Richness and Habitability scales, and co-op without homework.
- ***Tea in Space: Block Builder***: the block system. Mitered cubes, stretched pieces, shared components on a grid, per-face color and the building tools.

## Landroid

The Android 14/15 spaceship easter egg, AOSP, Apache 2.0, collected in [hushenghao/AndroidEasterEggs](https://github.com/hushenghao/AndroidEasterEggs). Supplies the seeded universe (`Universe.kt`), flight physics (`Physics.kt`), names (`Namer.kt`), the Autopilot that became the command layer, the screensaver that became the spectator view, and the visual style.

## Resource demo

`demos/resources.html`, a playable sketch generated in Google AI Studio, added 2026-10-25. Its Attractor works differently from the intended one; [demos/README.md](../demos/README.md) describes what the code does.

## Outside games

- **Bolo** (Stuart Cheshire, Macintosh, 1987): the zoomed-in piloting layer. The driving and builder numbers from WinBolo and Orona are in [../sources/bolo-reference.md](../sources/bolo-reference.md).
- **Space Engineers** (Keen Software House): large and small grids, frame and weld, grinding, blueprints, projectors, connectivity.
- **FTL** (Subset Games): one interior deck of rooms and passageways, seen with the roof off; damage that lands in a room.
- **Valheim**: drop-in persistent dedicated server among friends; a grave run after death; world resets.
- **Star Control 2**: piloted combat as a separate real-time instance from the map, cited as one answer to the two-clock question.
