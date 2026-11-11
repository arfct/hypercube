# Agents over MCP

Amended 2026-11-10 (plan 64): an agent's ship is set down beside its player's ship on the home planet, or at the home landing site when the player's ship is elsewhere, not "at the hub" as Settled's Which ship says below. An agent's calls are also counted per account across worlds, and each console cheat an agent runs is told to the other players in the world ([64-evaluation-fixes.md](64-evaluation-fixes.md)).

Amended 2026-11-10: agents sign in with OAuth instead of a key from Settings, and the debug console is a tool (`console`, its own scope); Who it acts for and the tools table have the rules.

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

A player can let an AI agent play beside them. The agent connects to the game's MCP endpoint and signs in as the player with OAuth, and flies a second ship the player owns, named `<HANDLE>-AI`, so the human and the agent play side by side and the crew sees both. Every move the agent makes is a message the sim validates exactly as it validates a human's. This fills the MCP row plan 50 leaves for later.

## Settled

- **Where an agent connects.** One endpoint, `POST /mcp` on the game's Worker: MCP's Streamable HTTP transport, JSON-RPC 2.0, stateless (no session id, no server-sent stream). Methods: `initialize`, `ping`, `tools/list`, `tools/call`; notifications are accepted with 202. A `GET` is refused with 405, since the server sends nothing unasked.
- **Who it acts for.** The player, through OAuth 2.1 (amended 2026-11-10; the agent keys made in Settings before are no longer accepted). The agent adds the MCP URL, is answered 401 with a pointer to the metadata, registers, and sends the player through the browser: the game's sign-in, then a consent page listing the scopes, then back to the agent with a code it trades with PKCE for tokens. A grant acts as the account that allowed it and nothing wider (the agent rule of the Artifact Primer: a credential bound to one person and one capability). Two scopes: `play`, the game's tools, and `console`, the debug console as the agent ship, cheats included while the deploy allows them; an agent that names none is offered both. D1 stores only SHA-256 hashes of codes and tokens. Settings, Agent access lists the connected agents; disconnecting revokes every token the agent holds, and its next call is refused with 401. The server is ported from Menagerie's, which Claude Code, Muse and ChatGPT already sign in through; docs/mcp.md, Sign-in, has the endpoints.
- **Which ship.** The agent flies its own ship, not the player's: the first call in a world spawns `<HANDLE>-AI` at the hub, owned by the account beside its own ship, kept in the world's `agents` map in DO storage (never in the broadcast state, like `owners`). A human and their agent are then two ships in one crew: the human can mine while the agent hauls, and either can see the other. A handle change renames the agent ship on the agent's next call.
- **Same rules as a human.** Every action tool is one or more of the socket's own messages passed through `act()` in `sim/world.ts`, and its refusal is the validator's string (`CARGO FULL`, `FLY INTO X'S SPACE TO LAND ON Y`). The read tools (look, map, away log) report what the state holds about the agent's ship and its sector, the same as the client's telemetry, nothing remote (plan 51).
- **Visibility.** An agent ship counts as signed in, and is online for 10 minutes after its last call, so the crew sees it by plan 03's `canSee` rule; while it is online the world keeps ticking with nobody connected, then stops and stores as when the last socket closes.
- **Rate.** 60 calls a minute per account per world (a bucket of 30 refilled at one a second); a call over the rate is refused with `RATE LIMITED` and the seconds to wait.

## Tools

| Tool | Does | Through |
|---|---|---|
| `look` | The ship (where, order and its progress, cargo and room, fuel), the bases in reach with their pools, the bodies of the sector nearest first, the fields in range on a surface, other ships in sight, every action with its reason when it cannot run, the next goal, the last log lines | read |
| `map` | The sector (star, bodies, moons, the hub, every base with its planet) and the warp lanes from it with their times | read |
| `fly_to {target}` | A planet or moon by id or name, `hub`, a base, or a neighbouring sector by name or index | `order go / return / warp` |
| `land {target?}` | Descend to the planet held at, or land on a body or an orbital base's pad in this space | `land {on: true}` |
| `launch` | Lift off a surface | `land {on: false}` |
| `dock`, `undock` | Set down on a free pad here (unloads at the hub), lift off it | `dock`, `undock` |
| `mine {field?}` | On a surface, drive to the field (the nearest with ore by default) and mine it; holding at a planet, scoop its loose ore | `order scoop` |
| `haul` | Fly the cargo to the hub and unload it | `order haul` |
| `found_base`, `build_extractor` | Found a base here; lay an Extractor on it | `found`, `extractor` |
| `build {structure, x, y, z, block, ...}` | Place a frame on a base in reach (or the agent ship) and weld it from the pool, then the cargo; a weld that cannot be paid takes the frame back | `place`, `weld`, `remove` |
| `transfer {base?, item, n?, to}` | Between the cargo and a pool in reach; `all` unloads | `transfer`, `unloadall` (plan 32) |
| `trade {row?}` | Docked at an NPC base: the rows with each one's reason, or take one | read, `trade` (plan 33) |
| `drones`, `build_drone {base?}`, `set_order {drone, from, to, ...}` | The drones in reach and their places; build one; give or cancel its order | read, `drone`, `standing` (plan 17) |
| `jobs {id?}` | The hub's carry jobs with each one's reason, or deliver one | read, `job` (plan 34) |
| `say {text}` | One line in the world chat | the chat relay, with its rate |
| `away_log {lines?}` | The world's log, newest last | read |
| `console {line}` | One line of the debug console as the agent ship: help, status, the cheats (tp, give, take, unlock, fix, unstuck, time), every tool above; each cheat is logged for the world. Needs the `console` scope | `runConsole` (`sim/console.ts`) |

`look` carries the crew's goals track (plan 52). On each call the agent ship takes its player's role at every base (owner as crew), so it acts as a member of the bases its player is a member of (Proposed 2, built for access; the Core tier bound waits on plan 50's tiers reaching the MCP).

## Open

1. Whether an agent may fly the player's own ship while the player is away.
2. How the Core's tier and grants (plan 50) bound an agent once access (plan 23) exists.
3. Whether an agent's grant is scoped to one world.
4. Whether the rate should depend on the tool (reads cheaper than actions).
5. OAuth 2.1 sign-in for agents that support it, instead of a pasted key. Settled 2026-11-10: OAuth only, see Who it acts for.

## Proposed

1. Not in v1: one agent ship per account per world keeps the two apart, and the crew can tell who did what from the log.
2. An agent acts as a member of the grids its player is a member of, and only up to the tier of the grid's Core; the agent ship's own Cockpit is its Core.
3. No: a grant is the player's, valid in every world the player can play, and every tool takes an optional `world` (default `home`).
4. Not yet: one rate until play shows an agent starved or a world flooded.
5. Settled: OAuth only, ported from Menagerie's server; keys are gone.

## Depends on

- [45-accounts.md](45-accounts.md) for the account a grant belongs to; [03-server-and-state.md](03-server-and-state.md) for the world's Durable Object and `canSee`; [44-action-bar.md](44-action-bar.md) for the validators; [50-base-computer.md](50-base-computer.md) for the Core as the agent's seat; [23-bases-and-membership.md](23-bases-and-membership.md) for grants.

## Exit test

- `node scripts/mcp-path.mjs` (in `npm test`): in-process, an agent ship spawned for a handle looks, flies to a planet, lands, mines a field and sees its cargo rise, with a refused action returning the validator's string.
- `node scripts/mcp-path.mjs --url http://localhost:8816 --codes http://127.0.0.1:8916`: against a local Worker, the OAuth sign-in as an MCP client does it (401 challenge, metadata, registration, the sign-in redirect, consent, PKCE exchange), then `initialize`, `tools/list`, `look`, `fly_to`, `land`, `mine` over HTTP and the cargo seen rising, the `console` tool and a play-only grant refused it, refresh rotation, and a disconnected agent refused with 401.
- A real MCP client (Claude Code with `claude mcp add --transport http`) lists the tools and calls `look`.
