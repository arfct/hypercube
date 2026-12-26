# Bolo: the numbers to mirror

Driving and click-to-harvest in Hypercube follow Bolo. The reference implementations are WinBolo (John Morrison's C port, GPL v2, the one Stuart Cheshire endorsed; `kippandrew/winbolo` on GitHub) and Orona (a browser rewrite in CoffeeScript written against WinBolo, GPL v2, `stephank/orona`). Both are cloned at `/Volumes/code/_ref/` for reading. Both are GPL, so the game copies numbers and behaviour, never code. WinBolo 2.0 (2026, GPL v3) and PyBolo (closed source) also exist and were not read.

Files: `winbolo/src/bolo/tank.c`, `tank.h`, `bolo_map.h`, `lgm.c`, `lgm.h`, `backend.h`; `orona/src/objects/tank.coffee`, `builder.coffee`.

## Units and clock

- 50 game ticks a second (a 20 ms timer; WinBolo halves it to 10 ms for aiming resolution). Speeds below are per 20 ms tick.
- 256 world units per map tile (`TANK_SHIFT_MAPSIZE 8`). A tank is one tile; the man is a 3 by 4 sprite (`LGM_SIZE_X 3`, `LGM_SIZE_Y 4`).
- Angles in brads, 256 to the circle (`BRADIANS_MAX 256`); 16 drawn facings.

## Driving (`tankTurn`, `tankAccel`, `tankMove`)

| Quantity | Value |
|---|---|
| Top speed by terrain, units a tick | road 16, grass 12, forest 6, swamp, crater, rubble, river 3, building and pillbox 0, boat 16, friendly base 16 |
| Accelerate | +0.25 a tick while the key is held, capped at the terrain's top speed |
| Brake | 0.25 a tick while the key is held, floor 0 |
| Coast | no change; the tank keeps its speed with no key held |
| Auto-slowdown | a per-player option: when on and no key is held, 0.25 a tick (`TANK_AUTOSLOW_SPEED`); off, the tank coasts |
| Over the terrain cap | sheds 0.25 a tick until under it |
| Turn rate by terrain, brads a tick | road, grass, boat 1; forest, deep sea 0.5; swamp, crater, rubble, river 0.25; building 0 |
| Turn speed-up | the first 10 ticks of a turn run at half rate, both directions |
| Full circle | 256 ticks at 1 brad a tick, 5.1 s |
| Obstacles | movement checked per axis 64 units ahead; a blocked axis does not move and the other keeps sliding; fully blocked, speed drops 1 unit a tick (`TANK_WALL_SLOW_DOWN`) |
| On a solid under the tank | nudged off by 1 unit an axis a tick, speed minus 1 |
| Tank on tank | nudged apart 1 unit an axis a tick |
| Hit by a shell | slides 16 units a tick for 7 ticks in the shell's direction (`TANK_SLIDE`, `TANK_SLIDE_TICKS`); a hit tank bumps 7 |

The owner's damping toggle is Bolo's auto-slowdown option: on, the vehicle slows when no key is held; off, it coasts.

## The man (`lgmAddRequest`, `lgmMoveAway`, `lgmDoWork`, `lgmReturn`)

| Quantity | Value |
|---|---|
| One request at a time | a new order is taken only while the man is in the tank |
| Launch condition | the tank stands on terrain the man can walk, or is on a boat |
| Walking speed by terrain, units a tick | road, grass, boat, friendly base 16; forest 8; swamp, crater, rubble 4; river, deep sea, building 0 |
| Path | a straight line to the target, per-axis blocking as the tank; if both axes block, he turns back |
| Range | none; he walks any distance and the tank can drive off, he returns to wherever the tank is now |
| Arrival | within 16 units of the target (`LGM_MIN_GOAL`, `LGM_MAX_GOAL`, a sixteenth of a tile) |
| Harvest | a click on a forest tile: on arrival the tile becomes grass and he carries 4 trees (`LGM_GATHER_TREE`) |
| Work pause | 20 ticks at the target after the job (`LGM_BUILD_TIME`, 0.4 s) |
| Return | walks back to the tank's current position; the trees join the tank's stock, max 40 |
| Costs in trees | road 2, building 2, repair 1, boat 20, new pillbox 4, pillbox repair 1 per step, mine 1 (and one of the tank's mines) |
| Death | parachutes back in at 3 units a tick |

The blessed square: the man may enter the target tile even when it is solid, so he can build on a wall he could not walk through.

## Mapping to Hypercube

- Cell = Bolo tile. The surface's rock is Bolo's building (speed 0) for driving and passable for flight; flats are grass; fields are forest, the thing you click to harvest.
- Driving: accelerate 0.25 and brake 0.25 of a cell a second scaled to our tick, coast by default, damping as the auto-slowdown option; turn 1/256 of a circle a tick with the 10-tick half-rate start.
- The figure: speed 16 units a tick is one cell in 16 ticks, 3.1 cells a second; plan 16 proposes 4. Arrival within a sixteenth of a cell; 0.4 s at the deposit; back to the ship wherever it has moved to; one job at a time, launched only from the ship.
- Click to harvest: a tap on a deposit is Bolo's click on a forest tile; a load of 4 is Bolo's 4 trees.
