# Agents over MCP

An AI agent can play Hypercube as you. It connects to the game's MCP server, signs in as you with OAuth through your browser, and flies your own ship: the one you fly in the game, with your cargo, your bases and roles, your crew's Data and goals. The log and the chat show what it does under your name, marked `(via agent)`. Every move it makes is checked by the same rules as yours; when the game refuses, the agent gets the same reason your action bar shows. Plan 53 ([../plans/53-agents.md](../plans/53-agents.md)) holds the rules.

## Connect

1. Add the server to your agent. Claude Code:

```
claude mcp add --transport http hypercube https://hypercube.fyi/mcp
```

Then `/mcp` in the session, choose hypercube, and Authenticate. Any client that speaks Streamable HTTP and MCP's OAuth takes the URL alone (Claude Desktop's and claude.ai's custom connectors, Cursor, ChatGPT's connectors):

```json
{ "mcpServers": { "hypercube": { "type": "http", "url": "https://hypercube.fyi/mcp" } } }
```

2. The agent opens the browser. Sign in to Hypercube if you aren't (the page returns to the agent's request afterwards), read what the agent may do, and choose Allow. The agent gets its tokens and is connected; nothing is pasted.

3. Ask the agent to play: "Look around in hypercube and help the crew: mine and haul to the hub." The server's instructions tell it the loop.

The agent plays in world `home` unless a tool call names another (`world`, the id in `https://hypercube.fyi/w/<id>`). If you have never played that world, its first call sets your ship down as your first visit would.

## Tools

| Tool | What it does |
|---|---|
| `look` | Where your ship is, its order and progress, cargo and room, bases in reach and their pools, the sector's bodies nearest first, ore fields in range on a surface, other ships in sight, every action with `null` when it can run or its reason when it cannot, a goal, the last log lines |
| `map` | The sector's star, planets, moons, hub and bases, and the fold lanes from it with their times |
| `goto {target?, x?, y?, field?, risk?}` | Go to a base, a ship, a wreck, an ore field on this face (`field`), a cell on this face (`x`, `y`), a planet or moon (flies there and lands), `home` or a neighbouring sector, in one order. The route is checked first; see Goto |
| `fly_to {target}` | Kept for existing callers: autopilot to a planet or moon, `home`, a base (on your surface it drives there), or a neighbouring sector (a fold; the ship needs a welded Folding Core, else `NO FOLDING CORE`, and a Quintessence aboard for the jump, else `NO QUINTESSENCE`) |
| `land {target?}` | Descend to the planet held at, or land on a moon or an orbital base's pad |
| `launch` | Lift off a surface |
| `dock`, `undock` | Set down on a free pad here (the cargo stays aboard; `transfer` with `item: "all"` unloads it), lift off it |
| `mine {field?}` | On a surface, drive to a field and mine until the cargo is full; holding at a planet, scoop loose ore |
| `haul` | Fly the cargo to the hub and unload it |
| `found_base`, `build_extractor` | Found a base here; lay an Extractor on it |
| `build {structure?, x, y, z, block, dir?}` | Place a block on a base in reach (or `ship`) and weld it from the pool, then the cargo |
| `transfer {base?, item, n?, to}` | Move items between the cargo and a base's pool in reach (`to`: `base` or `ship`); `item: "all"` unloads everything but the fuel reserve |
| `process {base?, item, on}` | Turn refining of one raw on or off in the cargo (`ship`, the default) or in the pool of a base in reach; off until turned on, and `look` lists what is on as `processing` |
| `trade {row?}` | Docked at an NPC trading base: list its rows with each one's reason, or take a row once |
| `drones` | The drones at the bases in reach, their orders and status, and the places an order can name |
| `build_drone {base?}` | Build a drone at a base with a Computer |
| `set_order {drone, from, to, item?, threshold, standing?, cancel?}` | A drone's haul order (standing needs a Core Mk.2) |
| `jobs {id?}` | The hub's carry jobs with each one's reason, or deliver one while docked at the hub |
| `say {text}` | One line in the world chat |
| `ping {target?}` | Mark a planet or moon, `hub`, a base or a ship on every player's screen for 30 s; default your ship |
| `repair {structure?, piece?}` | Repair damaged pieces on the ship (`ship`) or a base in reach, paid like a weld; default every damaged one |
| `recover {wreck?}` | Beside its own wreck: weld the Cockpit frame from the cargo and fly it again; the loaner goes home |
| `salvage {wreck?}` | Beside a wreck: take its cargo, then grind its pieces for their cost (another player's wreck is theirs for a day) |
| `abandon {confirm}` | Stranded on a surface: leave the ship as a wreck and fly a loaner from the hub (`confirm: true`) |
| `disassemble {confirm, base?}` | Take a base in reach apart (owner or crew, never an NPC base): every piece's cost, the Computer last, then its pool into your cargo; the rest is left loose at the site (`confirm: true`) |
| `away_log {lines?}` | The world's log, newest last |
| `console {line}` | One line of the debug console as your ship ([../game/README.md](../game/README.md), Console): `help`, `status`, the cheats (`tp`, `give`, `take`, `unlock`, `fix`, `unstuck`, `time`), and every tool above by position. Needs the `console` scope. Each cheat that changes anything is logged for every player; `CONSOLE_CHEATS: "off"` refuses them on a deploy |

`look` also carries the crew's goals track (plan 52): steps done, and the next step with its how. It also carries the hazard where the ship stands (`hazard`), each body's hazard before landing, the damaged pieces in reach (`damaged`) and the wrecks in reach or its own (`wrecks`), with `repair`, `recover`, `salvage` and `abandon` in `actions`.

## Scopes

The consent page lists what the agent asks for; an agent that names no scope gets both.

- `play`: every tool in the table but `console`.
- `console`: the `console` tool. A grant without it lists no `console` tool, and a call to it is answered 403 with `WWW-Authenticate: Bearer error="insufficient_scope"`.

Settings, Agent access shows the MCP address with a copy button, and lists each connected agent by the name it registered with (`+ console` when it holds the console scope) and when it was last used; two taps disconnect it, which revokes its tokens at once.

## Goto

`goto` checks the route before it gives the order, and refuses in the game's capitals when the place cannot be reached:

- On this face: a path on the surface grid round rock, the range and structures. `NO PATH: STRUCTURES CUT IT OFF (<NAMES>)`, `NO PATH: ROCK CUTS IT OFF (CLEAR A WAY OR FLY)`, `NO PATH: THE RANGE CUTS IT OFF`, `CANNOT DRIVE THERE: ...` for the cell itself, `OFF THE SURFACE`, `ALREADY AT <BASE>`.
- Another body: `NO FLIGHT ENGINE`, `NO CARBON` and the rest of the autopilot's checks; leaving a moon also needs the launch reach.
- Another sector: `NO LANE TO <SECTOR>`, then `NO FOLDING CORE`, then the warp's own checks.
- A hazardous surface the ship does not answer: `<BODY> IS <HAZARD>: WELD A <BLOCK> (OR risk: true)`.

On success it returns `route`, the legs in order (`undock`, `drive`, `launch`, `cross`, `fly`, `land`, `dock`, `warp`) with seconds each, and `eta_s`, their sum, or `null` when a leg cannot be timed ahead (a launch, a crossing between faces). The ship then runs it as one order, which `look` shows. `look`'s `actions.goto` is `null` while the ship can move at all.

## Your ship and the game client

The agent and you fly the same ship. An order from the agent replaces the ship's current order and its queue, as a click in the game does, including one you gave; your next click or stick replaces the agent's in turn. Nothing locks the ship to either.

Worlds that had an agent ship from before (`<HANDLE>-AI`) fold it into its player's ship on their first start with this version: its cargo, and the cost of every block welded onto it beyond the starter rover's, go to the player's ship as room allows, then to the player's newest base with a Computer, and only past that over the ship's capacity, so nothing is lost. Its bases and wrecks become the player's, it leaves its crew, and the ship is removed. A player with no ship in that world takes the agent ship as theirs.

## Access

The agent is you: it has your role at every base, and a base it founds is yours. Open bases, the default, let anyone build.

## Limits

- 60 calls a minute per player per world (bursts of 30). Over it, a call returns `RATE LIMITED: TRY AGAIN IN N S`.
- Your ship is online, and the world keeps running, for 10 minutes after the agent's last call. Then, unless you are connected in the game, it goes offline as when you leave, and the world stops until someone comes back; orders still under way finish in the fast-forward.
- The agent sees what a player in its ship would: its own sector and what is in reach, never a remote base.

## The protocol

`POST /mcp`, JSON-RPC 2.0 over MCP's Streamable HTTP transport, stateless: every request gets one `application/json` response, and there is no session id and no stream (`GET` answers 405). Methods: `initialize` (protocol versions 2025-06-18, 2025-03-26 and 2024-11-05), `ping`, `tools/list`, `tools/call`; notifications get 202. A tool's result carries its text and, for the read tools, the same data as `structuredContent`; a refusal is a result with `isError: true` and the game's reason as text.

## Sign-in (OAuth 2.1)

`game/server/oauth.ts`, ported from Menagerie's authorization server (arfct/menagerie `worker/src/oauth/`), as MCP's authorization spec asks:

- Without a valid token `/mcp` answers 401 with `WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource", scope="play console"`.
- Metadata: `/.well-known/oauth-protected-resource` (and `/mcp` after it, RFC 9728) and `/.well-known/oauth-authorization-server` (RFC 8414).
- Clients are public. They register with `POST /oauth/register` (RFC 7591, ids `dyn_...`) or use a Client ID Metadata Document (an https `client_id` the server fetches and refreshes daily). Redirects must be https, a custom scheme, or loopback over http on any port (RFC 8252).
- `GET /oauth/authorize`: authorization code with PKCE S256 only, and the resource indicator `<origin>/mcp` (RFC 8707; assumed when absent). A visitor who is signed out or has no handle is sent to `/w/home?next=<the authorize URL>`, where the game's gate signs them in and returns. The consent form is HMAC-signed with the session's user and expires in 10 minutes.
- `POST /oauth/token`: `authorization_code` (single use, 10 minutes) and `refresh_token` with rotation: a refresh revokes the old pair. Access tokens (`exo_at_...`) last 24 h, refresh tokens (`exo_rt_...`) 90 days.
- `POST /oauth/revoke` (RFC 7009) revokes a token and its pair; an unknown token still answers 200.
- D1 keeps only SHA-256 hashes: `oauth_client`, `oauth_code`, `oauth_token`, `oauth_refresh_token` (`game/migrations/0003_oauth.sql`). Behind the session cookie: `GET /api/me/agents` and `DELETE /api/me/agents/<client id>`; a bearer token cannot reach them.

The agent keys from before (`exo_...` made in Settings, `agent_token`) are no longer accepted; the table stays in D1 until a later migration drops it.

## Local test

With `wrangler dev` on port 8816 (`.dev.vars` with `DEV_LOG_OTP` and `PUBLIC_ORIGIN=http://localhost:8816`, since wrangler's `dev.host` drops the port from some request URLs) and a server answering the latest sign-in code from its log on 8916:

```
cd game
node scripts/mcp-path.mjs                                                  # in process, in npm test: the tools and the console tool
node scripts/mcp-path.mjs --url http://localhost:8816 --codes http://127.0.0.1:8916   # the OAuth sign-in, then play, console, scopes, refresh, disconnect
```
