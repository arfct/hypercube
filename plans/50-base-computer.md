# The base computer

Every grid has one core: a ship's Cockpit, a base's Computer. The core is the grid's AI. It runs the grid's automation, holds the grid's settings (trade prices, drone behaviour, later scripts), decides who may use and edit the grid, and is the one place an agent connecting over MCP talks to. This plan adds the Computer block, makes the core unique on every grid, and replaces the hub's flag with it.

## Settled

- **One core per grid.** A base has exactly one Computer and a ship exactly one Cockpit. Placing a second core on a grid moves the first: the old one is removed when the new one is welded, and its cost goes to the new one, so a move costs nothing. A frame for the new one does not touch the old.
- **The core stays.** The last welded core on a grid cannot be ground (`THE COMPUTER STAYS`, `THE COCKPIT STAYS`).
- **Every base has one.** Founding a base lays a welded Computer at the founding cell, paid as the founding is now (plan 16). The hub starts with one at its centre. Old worlds get one on load at each base's first welded cell, or its first cell, welded.
- **No core, no automation.** A base whose Computer is gone (only possible in an old world before load, or after damage under plan 40) runs no machines and takes no dock: `NO COMPUTER`. Machines are the core's automation, so the rule reads from the core.
- **The flag goes.** The hub is marked by its Computer and its label; the chartreuse flag over it is removed.
- **The block.** Computer: base grid, cube, 4 Aluminum ingot, 2 Glass, 1 Copper ingot is the proposed cost, but the starting one is free; no Power draw in v1; drawn as a console (a desk with a raised screen) in the block-model style.

## What the core will hold

Each is a later plan's; this plan only names the core as its home, so no other block or menu takes the role.

| Setting | Plan | Shown where |
|---|---|---|
| Machine pause and priorities | 46 | the Computer's panel |
| Trade prices and what the base sells | 33, 49 | the Computer's panel |
| Drone and standing-order behaviour | 17 | the Computer's panel |
| Access: owner, crew, who may dock, edit, take from the pool | 23 | the Computer's panel |
| Scripts | later | the Computer's panel |
| The MCP surface: an agent acts on the grids whose cores grant it | later | none (server) |

The Computer's panel is one sheet opened by tapping the Computer while editing, or from the overflow at a base; in v1 it shows the base's name, owner and the machines with their pause switches.

## Open

1. Whether a ship's Cockpit holds the same settings for the ship (drone behaviour when the owner is away, access to the ship).
2. Whether a base that loses its Computer to damage becomes claimable by whoever welds a new one.
3. Whether the Computer draws Power and goes dark with the rest.

## Proposed

1. Yes: the Cockpit is the ship's core in every respect, with the same panel.
2. Yes, once access exists: the first to weld a core on a coreless base owns it.
3. Not in v1, so a dark base can still be reached and repaired.

## Depends on

- Plan 47 for blocks and costs; plan 23 for bases and access; plans 17, 33, 46 and 49 for the settings the core holds; plan 40 for damage.

## Exit test

- A new world's hub has one Computer and no flag; a founded base has one.
- Placing and welding a second Computer on a base removes the first, at no cost; grinding the last one is refused with `THE COMPUTER STAYS`.
- The same for a ship's Cockpit.
- An old world loads with a Computer on every base.
