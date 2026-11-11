# Agents over MCP

Amended 2026-11-10, later: the agent flies its player's own ship, not a `<HANDLE>-AI` ship beside it, and `goto` is a tool; Which ship, Goto and the tools table have the rules, and Open 1 is settled.

Amended 2026-11-10 (plan 64): an agent's calls are also counted per account across worlds, and each console cheat an agent runs is told to the other players in the world ([64-evaluation-fixes.md](64-evaluation-fixes.md)).

Amended 2026-11-10: agents sign in with OAuth instead of a key from Settings, and the debug console is a tool (`console`, its own scope); Who it acts for and the tools table have the rules.

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

A player can let an AI agent play as them. The agent connects to the game's MCP endpoint, signs in as the player with OAuth, and flies the player's own ship. Every move the agent makes is a message the sim validates exactly as it validates a human's. This fills the MCP row plan 50 leaves for later.

## Settled

- **Where an agent connects.** One endpoint, `POST /mcp` on the game's Worker: MCP's Streamable HTTP transport, JSON-RPC 2.0, stateless (no session id, no server-sent stream). Methods: `initialize`, `ping`, `tools/list`, `tools/call`; notifications are accepted with 202. A `GET` is refused with 405, since the server sends nothing unasked.
- **Who it acts for.** The player, through OAuth 2.1 (amended 2026-11-10; the agent keys made in Settings before are no longer accepted). The agent adds the MCP URL, is answered 401 with a pointer to the metadata, registers, and sends the player through the browser: the game's sign-in, then a consent page listing the scopes, then back to the agent with a code it trades with PKCE for tokens. A grant acts as the account that allowed it and nothing wider (the agent rule of the Artifact Primer: a credential bound to one person and one capability). Two scopes: `play`, the game's tools, and `console`, the debug console as the player's ship, cheats included while the deploy allows them; an agent that names none is offered both. D1 stores only SHA-256 hashes of codes and tokens. Settings, Agent access lists the connected agents; disconnecting revokes every token the agent holds, and its next call is refused with 401. The server is ported from Menagerie's, which Claude Code, Muse and ChatGPT already sign in through; docs/mcp.md, Sign-in, has the endpoints.
- **Which ship.** The player's own (amended 2026-11-10; the agent flew a second ship, `<HANDLE>-AI`, before). Each call acts on the ship `owners` maps the account to in that world, spawned as on a first visit if there is none. Its cargo, goals track, Data, crew and roles are the player's, so there is no role mirror. Log lines a call adds that name the ship, and the agent's chat lines, carry ` (via agent)` after the player's name.
- **Who drives.** An agent order replaces the ship's current order and its queue, as a click in the client does, including one the player gave; the player's next click or stick takes it back. Nothing locks the ship to either. The tool descriptions and the server instructions say so.
- **The agent ships from before.** On each world's first start with this version, `foldAgents` (`server/agent-world.ts`) reads the old `agents` map and folds each agent ship into its player's (`foldAgentShip`, `sim/agent.ts`): its cargo and the cost of every block welded beyond the starter rover's go to the player's ship as room allows, then to the player's newest base with a Computer, and only past that over the ship's capacity, so nothing is lost; its bases, pieces and wrecks become the player's; it leaves its crew; the ship is removed and the map deleted. A player with no ship in that world takes the agent ship as theirs.
- **Same rules as a human.** Every action tool is one or more of the socket's own messages passed through `act()` in `sim/world.ts`, and its refusal is the validator's string (`CARGO FULL`, `FLY INTO X'S SPACE TO LAND ON Y`). The read tools (look, map, away log) report what the state holds about the agent's ship and its sector, the same as the client's telemetry, nothing remote (plan 51).
- **Visibility.** The player's ship is online for 10 minutes after the agent's last call, unless a socket flies it then, so the crew sees it by plan 03's `canSee` rule; while it is online the world keeps ticking with nobody connected, then stops and stores as when the last socket closes.
- **Rate.** 60 calls a minute per account per world (a bucket of 30 refilled at one a second); a call over the rate is refused with `RATE LIMITED` and the seconds to wait.

## Tools

| Tool | Does | Through |
|---|---|---|
| `look` | The ship (where, order and its progress, cargo and room, fuel), the bases in reach with their pools, the bodies of the sector nearest first, the fields in range on a surface, other ships in sight, every action with its reason when it cannot run, the next goal, the last log lines | read |
| `map` | The sector (star, bodies, moons, the hub, every base with its planet) and the warp lanes from it with their times | read |
| `goto {target?, x?, y?, field?, risk?}` | A base, a ship, a wreck, an ore field or a cell on this face, a planet or moon (flies and lands), `home` or a neighbouring sector, checked first (see Goto); returns the legs and the ETA | `order move / go / return / warp`, `land` |
| `fly_to {target}` | Kept for callers: a planet or moon by id or name, `home`, a base (on the ship's surface it drives there), or a neighbouring sector by name or index | `order go / return / warp` |
| `land {target?}` | Descend to the planet held at, or land on a body or an orbital base's pad in this space | `land {on: true}` |
| `launch` | Lift off a surface | `land {on: false}` |
| `dock`, `undock` | Set down on a free pad here (unloads at the hub), lift off it | `dock`, `undock` |
| `mine {field?}` | On a surface, drive to the field (the nearest with ore by default) and mine it; holding at a planet, scoop its loose ore | `order scoop` |
| `haul` | Fly the cargo to the hub and unload it | `order haul` |
| `found_base`, `build_extractor` | Found a base here; lay an Extractor on it | `found`, `extractor` |
| `build {structure, x, y, z, block, ...}` | Place a frame on a base in reach (or the ship) and weld it from the pool, then the cargo; a weld that cannot be paid takes the frame back | `place`, `weld`, `remove` |
| `transfer {base?, item, n?, to}` | Between the cargo and a pool in reach; `all` unloads | `transfer`, `unloadall` (plan 32) |
| `trade {row?}` | Docked at an NPC base: the rows with each one's reason, or take one | read, `trade` (plan 33) |
| `drones`, `build_drone {base?}`, `set_order {drone, from, to, ...}` | The drones in reach and their places; build one; give or cancel its order | read, `drone`, `standing` (plan 17) |
| `jobs {id?}` | The hub's carry jobs with each one's reason, or deliver one | read, `job` (plan 34) |
| `say {text}` | One line in the world chat | the chat relay, with its rate |
| `away_log {lines?}` | The world's log, newest last | read |
| `console {line}` | One line of the debug console as the player's ship: help, status, the cheats (tp, give, take, unlock, fix, unstuck, time), every tool above; each cheat is logged for the world. Needs the `console` scope | `runConsole` (`sim/console.ts`) |

`look` carries the crew's goals track (plan 52), and `actions.goto`: `null` while the ship can move, else the reason.

## Goto

One entry point for driving, flying, landing and warping (`planGoto`, `sim/agent.ts`). Before it orders anything it checks the route and refuses in the game's capitals:

- The same face: `drivePlan` (`sim/world.ts`) finds the path on the surface grid with the drive's own pathfinder; when there is none it finds it again with structures, then rock, lifted, and names what cuts the place off (`NO PATH: STRUCTURES CUT IT OFF (<NAMES>)`, `NO PATH: ROCK CUTS IT OFF (CLEAR A WAY OR FLY)`, `NO PATH: THE RANGE CUTS IT OFF`). A ship, a wreck or a field is reached at the nearest open cell within two of it; a base at its door, arriving inside its area.
- Another body: `canGo`'s checks (`NO FLIGHT ENGINE`, `NO CARBON`, ...), the launch reach off a moon, and the hazard: a surface the ship has no answer to refuses with the block that answers it unless `risk: true`. The order carries `land`, so the ship lands when it arrives in the body's space.
- Another sector: `NO LANE TO <SECTOR>`, then `NO WARP CORE`, then `canGo`.

The result is the legs (`undock`, `drive`, `launch`, `cross`, `fly`, `land`, `dock`, `warp`) with seconds each, from `driveSeconds`, `flightSeconds` and `warpSeconds`, and their sum as the ETA, `null` when a leg cannot be timed ahead.

## Open

1. Whether an agent may fly the player's own ship while the player is away. Settled 2026-11-10: it always flies the player's ship; see Which ship and Who drives.
2. How the Core's tier and grants (plan 50) bound an agent once access (plan 23) exists.
3. Whether an agent's grant is scoped to one world.
4. Whether the rate should depend on the tool (reads cheaper than actions).
5. OAuth 2.1 sign-in for agents that support it, instead of a pasted key. Settled 2026-11-10: OAuth only, see Who it acts for.

## Proposed

1. Settled: the player's own ship; the log's ` (via agent)` tells the crew who did what.
2. An agent acts as its player at every grid, and only up to the tier of the grid's Core.
3. No: a grant is the player's, valid in every world the player can play, and every tool takes an optional `world` (default `home`).
4. Not yet: one rate until play shows an agent starved or a world flooded.
5. Settled: OAuth only, ported from Menagerie's server; keys are gone.

## Depends on

- [45-accounts.md](45-accounts.md) for the account a grant belongs to; [03-server-and-state.md](03-server-and-state.md) for the world's Durable Object and `canSee`; [44-action-bar.md](44-action-bar.md) for the validators; [50-base-computer.md](50-base-computer.md) for the Core as the agent's seat; [23-bases-and-membership.md](23-bases-and-membership.md) for grants.

## Exit test

- `node scripts/mcp-path.mjs` (in `npm test`): in-process, the player's ship looks, goes to a base on its surface as a rover and arrives inside its area, is refused a walled-off cell (NO PATH and the structure), another planet without a flight engine, a sector with no lane and one without a Warp core, goes to another planet in one order and lands, flies to a planet, lands, mines a field and sees its cargo rise, with a refused action returning the validator's string; an agent ship from before folds into its player's ship with nothing lost and is gone from the world.
- `node scripts/mcp-path.mjs --url http://localhost:8816 --codes http://127.0.0.1:8916`: against a local Worker, the OAuth sign-in as an MCP client does it (401 challenge, metadata, registration, the sign-in redirect, consent, PKCE exchange), then `initialize`, `tools/list`, `look`, `fly_to`, `land`, `mine` over HTTP and the cargo seen rising, the `console` tool and a play-only grant refused it, refresh rotation, and a disconnected agent refused with 401.
- A real MCP client (Claude Code with `claude mcp add --transport http`) lists the tools and calls `look`.
