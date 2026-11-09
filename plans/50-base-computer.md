# Cores

Amended 2026-11-08 (playtest decision): the Core's tier no longer gates welding. What a crew may weld is what it has learned with Data ([56-research.md](56-research.md)), on any grid, ship or base, whatever the Core's tier or Power; learning is per crew, so a second base of the crew builds what the first could. The tier keeps one job: what a base's Core runs. A machine whose stage is above the Core's tier pauses (dark), and while a higher Core is dark the base works at Mk.1, so its machines above Mk.1 pause with it (`economy.ts`). The Core blocks stay learnable blocks at their prices. The picker no longer leaves blocks above the built tier out of the drawer, and the weld no longer answers NEEDS A CORE; drones' standing orders still need a Mk.2 (plan 17). This supersedes "allows the next band of technology on its grid" below and the rung gate in Settled.

Amended 2026-11-08: the Core panel shows the crew's Data and its firsts, and the Computer reads Records from the pool ([56-research.md](56-research.md)).

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md) sets five tiers, one per stage, with a Computer Mk.5 (Mk.2 2 U/s, Mk.3 5, Mk.4 8, Mk.5 10; the Lithium upkeep moves to Mk.5); a block's stage replaces its rung. The picker already leaves blocks above the grid's built tier out of the drawer.

Every grid has one Core: a base's Computer, a ship's Cockpit. The Core is the grid's AI. It runs the grid's automation, holds the grid's settings (trade prices, drone behaviour, later scripts), decides who may use and edit the grid, and is the one place an agent connecting over MCP talks to. Cores come in tiers: the Mk.1 Core is cheap and powers itself, and each higher tier draws Power (and may take other resources) and allows the next band of technology on its grid. This plan adds the Computer block, makes the Core unique on every grid, sets the tiers, and replaces the hub's flag.

"Core" is the generic name; Computer and Cockpit are the base and ship Cores.

## Settled

- **One Core per grid.** A base has exactly one Computer and a ship exactly one Cockpit. Placing a second Core on a grid moves the first at once: the old one is deleted and its resources become the new one, which stands welded where it was placed, so the grid is never without a Core. A move at the same tier costs nothing.
- **The Core stays.** The last welded Core on a grid cannot be ground (`THE COMPUTER STAYS`, `THE COCKPIT STAYS`).
- **Every base has one.** Founding a base lays a welded Mk.1 Computer at the founding cell, paid as the founding is now (plan 16). There is no hub Computer (2026-11-03, plan 22's ground start): every Computer is on a base a player founded. Old worlds get one on load.
- **No Core, no automation.** A base whose Computer is gone (an old world before load, or after damage under plan 40) runs no machines and takes no dock: `NO COMPUTER`.
- **The flag goes.** The hub is marked by its Computer and its label.
- **The ship's Cockpit is its Core in every respect**, with the same panel and the same settings for the ship (drone behaviour while the owner is away, who may use the ship).
- **A coreless base can be claimed.** Once access exists (plan 23), the first to weld a Core on a base that has none owns it.
- **The model.** The Computer is drawn as a sphere between two plates, with a screen on the top plate in the cyan line colour.
- **Mk.1 powers itself.** The Mk.1 Computer and Cockpit draw nothing and never go dark, so a dark base can always be reached and repaired. The Mk.1 Computer is cheap: 2 Aluminum ingot, 1 Glass. The Mk.1 Cockpit keeps its cost in plan 47, because it also carries the Kit, the cargo and a battery.
- **v1 as built.** The hub's Computer stands on the foundation against the middle of the hub block's +y face (cell 6, 8, layer 1), since the block fills every layer; found lays the welded Computer in place of the old free founding frame; old worlds (state v9) get one on the lowest free layer of the first welded piece's column, else the first piece's, else the grid centre's, skipping a column with a Pad or Extractor, and the hub at its new-world cell; a moved Core carries the Kit's batch, the charge and a pause; a coreless base keeps its Power running and only its machines stop; docking at the hub by drifting into it is not gated, only Dock and pad settling. Your ship's Cockpit opens the same panel, by tapping it while editing the ship or from the More menu's Computer row at the ship level: the ship's name, its Core and its machines (the Kit) with their pause switches; access and drones are base settings and stay off the ship's panel until the sim has ship versions of them.

## Tiers

A block's rung (plan 36) sets the Core tier its grid needs before the block can be welded. A frame can be placed at any tier; the weld is refused with `NEEDS A CORE MK.2`. Higher tiers draw Power and go dark like any consumer under plan 48's dispatch; a dark Core works at Mk.1, so the blocks above Mk.1 on its grid go dark with it and nothing else does. Every number below is a proposal until a playthrough.

| Tier | Base Core | Ship Core | Cost (base, proposed) | Draws | Allows on its grid |
|---|---|---|---|---|---|
| Mk.1 | Computer | Cockpit | 2 Aluminum ingot, 1 Glass | nothing | R0 and R1 blocks: armor, Pads, Storage, Solar, Furnace, Battery, Generator, Extractor, Chemistry Lab |
| Mk.2 | Computer Mk.2 | Cockpit Mk.2 | 4 Aluminum ingot, 2 Copper ingot, 2 Glass | 2 U/s | R2 blocks: Heavy armor, Drill, Refinery, Ion thruster |
| Mk.3 | Computer Mk.3 | Cockpit Mk.3 | 4 Steel, 2 Titanium ingot, 2 Carbide | 5 U/s | R3 blocks: Reactor, Large battery, Thruster Mk2 |
| Mk.4 | Computer Mk.4 | Cockpit Mk.4 | 4 Steel, 2 Alloy, 1 Isotope | 10 U/s, and 1 Lithium ingot a day | R4 and R5 blocks: Foundry, Warp drive, Dock, Beacon (plans 36, 49) |

Upgrading is rebuilding: weld a higher-tier Core and it replaces the old one, paying the new cost and returning the old one's cost to the pool. Downgrading works the same way, and blocks above the new tier go dark, not away. The ship Cores' costs follow the base column plus the Cockpit's own cost, and are set when they are built.

Tiers also bound what the Core's settings can do, so the climb is felt in automation as well as blocks: Mk.1 pauses machines; Mk.2 runs standing haul orders and one drone (plan 17); Mk.3 sets trade prices and runs several drones (plans 33, 49); Mk.4 runs scripts. The MCP surface reads any tier and acts only within the Core's tier. As built (plan 17's Built in v1), Mk.1 also runs one drone on one-trip orders, so a new base can try a drone before it climbs; the Computer panel's Drones section reads the tier through `coreTier()`.

## What the Core will hold

Each is a later plan's; this plan names the Core as its home, so no other block or menu takes the role.

| Setting | Plan | From tier |
|---|---|---|
| Machine pause and priorities | 46 | Mk.1 |
| Access: owner, crew, who may dock, edit, take from the pool | 23 | Mk.1 |
| Drone and standing-order behaviour | 17 | Mk.2 |
| Trade prices and what the base sells | 33, 49 | Mk.3 |
| Scripts | later | Mk.4 |
| The MCP surface: an agent acts on the grids whose Cores grant it | [53](53-agents.md) | any, within the tier |

The Core's panel is one sheet, opened by tapping the Core while editing or from the overflow at a base. In v1 it shows the base's name, its owner and its machines with their pause switches.

Mk.3 and higher Computers will add cameras and remote control: the one exception to plan 51's rule that you see only your ship's place and its parents, opening a remote base's tier from anywhere. Not built.

## Built in v1

The Computer block, uniqueness and moving, the last-Core rule, a Computer on every base, `NO COMPUTER`, no flag, and the panel; and the base tiers (`game/sim/cores.ts`):

- **The blocks.** Computer Mk.2, Mk.3 and Mk.4 are catalog rows in plan 47 at the costs and draws of the table above. Each is unlocked by welding the block below it in the climb: Mk.2 by a Chemistry Lab, Mk.3 by a Refinery, Mk.4 by a Computer Mk.3. Their own rungs are R1, R2 and R3, so each is welded on a grid one tier below it.
- **The gate.** A weld is refused with `NEEDS A CORE MK.2` (or MK.3, MK.4) when the grid works below the block's rung; the frame may still be laid, and the figure leaves it waiting (`FIGURE: 1 WAITING: NEEDS A CORE MK.2`). The picker shows the same reason.
- **Upgrading and downgrading** is placing a Computer of another tier: it is welded at once where it was placed (the move rule of PR #107), its cost drawn from the pool then the cargo, the old Core's cost returned to the pool first, and the log reads `<SHIP> SET <BASE>'S CORE TO COMPUTER MK.2`. A Core of the same tier still moves for nothing.
- **Power.** A higher Core draws its U/s while it stands (plan 48's consumers table) and is served before every other consumer, so it is the last to go dark. While it is dark the base works at Mk.1: its consumers above Mk.1 (a Refinery, a Drill on a docked ship) go dark with it, producers and stores never, so a base can always power its Core back up. The Computer's panel reads `CORE: MK.2`, or `MK.2 DARK, WORKS AT MK.1`.
- **Ships.** There are no Cockpit tiers in v1. A ship's own blocks take the tier of the base it is docked at, which works as a shipyard: a Drill or an Ion thruster (R2) is welded on a ship docked at a Computer Mk.2, a Thruster Mk2 at a Mk.3. Once welded they keep working away from it.
- **No hub.** Every Core belongs to a player's base, so who may upgrade one is plan 23's access (crew build); Proposed 3 is closed.
- **Not built:** Mk.4's Lithium a day (Proposed 1); the automation bounds per tier (drones read `coreTier(structure)` from `cores.ts`). The Isotope that Mk.4 costs comes from an NPC Depot's Exotic row (plans 33 and 49, built).

## Open

1. Whether a higher tier takes resources beyond Power (Mk.4's Lithium is the one proposed).
2. Whether the tier gate counts the block's rung or a per-block tier column in plan 47.
3. Closed: there is no hub Computer.

## Proposed

1. Only Mk.4, so the upkeep arrives with the reactor economy that can pay it.
2. The rung, so plan 47 needs no new column.
3. Closed with the hub.

## Depends on

- Plan 47 for blocks and costs; plan 48 for Power; plan 36 for rungs; plan 23 for bases and access; plans 17, 33, 46 and 49 for the settings the Core holds; plan 40 for damage.

## Exit test

- A new world has no Computer until a player founds a base; a founded base has one.
- Placing and welding a second Computer on a base removes the first at no cost; grinding the last one is refused with `THE COMPUTER STAYS`. The same for a ship's Cockpit.
- An old world loads with a Computer on every base.
- With tiers built: a Refinery frame on a Mk.1 base is refused its weld with `NEEDS A CORE MK.2`; after a Computer Mk.2 is welded and powered it welds; cutting the base's Power darkens the Refinery and not the Computer's Mk.1 functions.
