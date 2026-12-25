# Bases and membership

Amended 2026-11-08: [57-crews.md](57-crews.md) makes the crew a record in the state; a base's owner becomes its crew, and per-base members are visitors and guests from other crews.

Amended 2026-11-03: there is no hub. Every base is player-made, founded from a rover on the home planet or later from a ship; the world builds nothing ([22-ships.md](22-ships.md), The ground start). Mentions of the hub below are history: it is no longer a base, a pad or an exception to access.

## Settled

- Bases are shared; anyone online can add to one. No vote, no queue (page section 03).
- Two kinds: the station, large-grid blocks free-floating or in orbit, joined by one deck of passageways; planet bases on a planet's top face, Landing Pad first (section 03).
- The Bay: one per player, the only module with an owner. A ship parks there; cargo sits there until moved to the pile (section 03 and 05).
- The pile is one stockpile per base, the sum of its Storage. One discovered-sector map per base (section 03).
- Membership is many-to-many with one home base: your crew, your away log (section 03).
- Power: Solar Wings a little, Reactors a lot; over demand the newest module goes dark (section 05).
- Threat is drawn to a growing base (section 05); Turrets are Tier 2.
- Flying over a base. In space a ship flies at level 4 (plan 12): one cell above a base's three layers, so it passes over a base, or the hub, as it passes in front of a planet, and nothing pushes it out. Near a base it is drawn at that height and away from one it settles to the plane. Setting down on a pad it moves to hover over the pad, then descends onto it; lifting off it rises first.
- Landing pads. A structure (and the hub) can carry Landing Pad pieces (plan 21). When a ship enters a structure's space or arrives at a base, it prefers a free pad over holding beside the structure: it sets down on one and keeps its cargo aboard; Unload all moves it into the pool, and welding from the ship draws on cargo and pool together (plan 32). Pads are not owned: the choice leans each player toward the pad they last used at that base and away from the pad another player last used there, else any free one; the base records per player name the last pad they used (`lastPad` in the world state). A ship lifting off, launching or descending leaves its pad. The hub starts with two pads, either side of its block.

## Open

1. What the first base is. The page's v0.5 is "station grid with Tier 1 modules, one bay per player, Refiner and Workshop" (section 08) and says nothing about who lays the first block or where.
2. What a base's boundary is for the pile, Power and membership: the connected grid, a radius, a named thing.
3. Whether a planet base and the station are one base (one pile) or two.
4. How someone joins a base, and whether leaving is a thing.
5. Whether the station moves (it is "free-floating or in orbit").
6. What "the newest module goes dark" means when two modules finish in the same second.

## Proposed

1. Superseded: the world starts with no base. The first base is the one a player founds on the home planet's surface (or later in orbit); home is the home planet and its landing site.
2. A base is a connected large grid. Pile, Power and membership are properties of the grid. Cutting a grid in two makes two bases, each with the Storage and Bays on its side. How resources move within and between grids is plan 32.
3. Two bases, two piles. Hauling between them is an order (haul). That is what the Landing Pad and the haul order are for.
4. You join a base by welding onto it; the first weld adds you to its crew and log. Leaving is deleting your Bay. Home is a setting with a default of the first base you welded.
5. The station does not move in v0.5. Orbit is a v1 question with its own cost (every module's position changes every tick).
6. Darkness goes by weld-complete time; ties by placement order. The log names the module.

## Access and crew

What a group needs to play one world together: who may use a base, who is on and where, a way to point, a way to talk, a record of who built what, and a link that brings a friend in. Access lives at the base's Core (plan 50). This section replaces Proposed 4 for v1: joining is the owner's choice or an invite link, not a weld.

### Settled (v1 as built)

- **Owner, members, open.** A base's owner is the ship that founded it (by ship id, so a handle change keeps it). The owner sets members, each with a role, and an "open to all" switch. Roles: crew docks, builds (place, weld, grind, turn, pause) and takes from the pool; a visitor only docks. With the base open, everyone is crew. The hub has no owner and is always open. `sim/access.ts` holds the rules; the sim's validators (`canDock`, `canLand`, `canEdit`) use them, so the action bar greys what the server refuses.
- **Taking from the pool** means building from it, a ship edit drawing on its docked base, and a Haul's end unloading into it. A visitor's Haul keeps its cargo; a visitor's ship edit draws on its own cargo only.
- **The Core panel** shows your role, the open switch and the members; for the owner the switch and each member are buttons (a member's row steps crew, visitor, off), and every player in view who is not a member has an Add row that makes them crew.
- **Messages** (new types only): `access {structure, member, role}` with role `crew`, `visitor` or null, and `open {structure, on}`; refused with `ONLY <OWNER> SETS ACCESS`, `THE HUB IS OPEN TO ALL`. Refusals for others: `<BASE> IS CLOSED` (dock, land), `NOT CREW AT <BASE>`, `VISITORS DO NOT BUILD AT <BASE>`.
- **Visibility.** `canSee` (plan 03) gains one case: a crewmate (a ship that shares a base with the viewer as owner or member, not through "open") stays visible while offline, parked where it was left.
- **Contribution.** A weld at a base the welder does not own (the hub included) makes a log line, `<NAME> WELDED <N> <BLOCK> AT <BASE>`; a run of one block by one ship at one base folds into one line with the count.
- **The crew panel** (P, or the overflow's Crew row; shown by default once another player is in view, the choice kept per browser) is a text region under the top-left console: `CREW: <N> ONLINE`, then one line a ship you can see, yours first: name, where (the base or hub it is docked at, the body it is on or holding at, the lane, with another sector's name leading) and what it is doing, the first that holds of AWAY, WARPING, BUILDING (a place or weld in the last 20 s of sim time, `ship.builtAt`), MINING, FLYING or HAULING on an order, FLYING or DRIVING on the stick, DOCKED, HOLDING, LANDED.
- **Pings.** G (or the overflow's Ping row) pings the selection (a body, the hub, a base, ore or a ship; a field pings its planet), or your own ship when nothing is selected. The server relays it to everyone online (`mark {kind, id}`, at most one a second a player) and keeps nothing; each client draws a pulsing ring and `PING <NAME>` at the thing for 30 s in the sender's colour (one of the five line colours by ship id, `playerColor`). A player's next ping replaces their last.
- **World chat.** / (or the overflow's Chat row) opens a line at the bottom left; Enter sends (`say {text}`), Escape closes. The server cleans the line (printable, single spaces, at most 120 characters), allows 5 lines in 10 s a player (`SLOW DOWN: FIVE LINES IN TEN SECONDS`), keeps the last 50 in the Durable Object's storage beside the world (not in the state) and relays each to everyone online (`chat {line}`); a connection gets the kept lines after hello (`chatlog`). The crew panel shows the newest 6 under the crew, the name in the sender's colour, wrapped; P collapses both, and a line arriving while the panel is closed shows as a toast.
- **Invite links.** The owner's Core panel has Invite link (copied, and shown in the panel to copy by hand where the clipboard is refused) and New invite link (a fresh code; the old one stops working). A link is `/w/<world>?join=<code>`; opened, the gate signs in as usual, then the client asks the server what the code joins (`invitecheck`) and offers `<OWNER> INVITES YOU TO <BASE> AS CREW` with Not now and Join as crew; joining (`join`) makes the player crew at that base, logs `<NAME> JOINED <BASE> AS CREW` and takes the code out of the address bar. Codes are 12 characters, one a base, kept by the server beside the world and never in the state; an unknown one reads `THAT INVITE HAS EXPIRED`.
- **Layout.** The crew panel sits under the top-left console and under the goals panel while that shows.
- **State.** v12 adds `access` to every structure but the hub; an older world's bases get their founder's ship as owner and open to all on load, so nothing changes for a world in play.

### Proposed

7. A new base starts open to all, so a group plays as before until an owner closes it.

### Open

7. Whether a visitor may unload into a base on purpose (a gift), and whether crew may take from a base's pool into the ship's cargo by hand (plan 32's transfer).
8. Whether a crew role can set access (an officer role), and how ownership passes when the owner leaves for good.
9. Whether the chat is per world or per crew, and moderation: blocking, reporting, who can clear it (plan 90, Privacy and moderation).

## Depends on

- Plan 50 for the base Computer: one core per grid, which holds access and the grid's settings.

- Plan 47 for the block catalog (costs, capacity, Power, unlocks); plans 46 and 48 for materials and Power.

- Plan 44 for the action bar, the meaning of a tap, docking at a pad and the one kind of extractor.

- Plan 21 for the large grid and welding.
- Plan 31 for Power rates; plan 32 for the pile.
- Plan 15 for the away log per base.
- Spike S7 for who a crew member is.

## Exit test

- Access: `scripts/coop-path.mjs` (in `npm test`): a base closed by its owner refuses another player's dock and edit; as a visitor that player docks, keeps the cargo and cannot build; as crew docks, unloads and builds; the hub stays open; welds at the base are logged by name with a count; an old world gains access on load.

- Three people on the S2 world: a hub, three Bays, Storage, a Solar Wing, the Power budget shown and one module going dark when a fourth is welded.
- A planet base with a Landing Pad and an Extractor, its own pile, and a haul order moving ore to the station.
- A base cut in two by grinding a passageway, and two piles appearing.
