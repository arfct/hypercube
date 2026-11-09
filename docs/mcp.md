# Agents over MCP

An AI agent can play exo*space beside you. It connects to the game's MCP server with a key you make, and flies its own ship, `<YOUR HANDLE>-AI`, which you own and your crew sees. Every move it makes is checked by the same rules as yours; when the game refuses, the agent gets the same reason your action bar shows. Plan 53 ([../plans/53-agents.md](../plans/53-agents.md)) holds the rules.

## Connect

1. Sign in at https://exospace.fyi, open More, Settings, and under Agent access choose Create agent key. The key (`exo_...`) is shown once: copy it then. You can hold five keys and revoke any of them there; a revoked key stops working at once.
2. Add the server to your agent.

Claude Code:

```
claude mcp add --transport http exospace https://exospace.fyi/mcp --header "Authorization: Bearer exo_YOUR_KEY"
```

Any client that speaks Streamable HTTP takes the same two things, the URL and the header. As JSON (Claude Desktop's connectors, Cursor and others use this shape):

```json
{ "mcpServers": { "exospace": { "type": "http", "url": "https://exospace.fyi/mcp", "headers": { "Authorization": "Bearer exo_YOUR_KEY" } } } }
```

3. Ask the agent to play: "Look around in exospace and help the crew: mine and haul to the hub." The server's instructions tell it the loop.

The agent plays in world `home` unless a tool call names another (`world`, the id in `https://exospace.fyi/w/<id>`). Its ship spawns at the hub on its first call in a world.

## Tools

| Tool | What it does |
|---|---|
| `look` | Where the agent ship is, its order and progress, cargo and room, bases in reach and their pools, the sector's bodies nearest first, ore fields in range on a surface, other ships in sight, every action with its reason when it cannot run, a goal, the last log lines |
| `map` | The sector's star, planets, moons, hub and bases, and the warp lanes from it with their times |
| `fly_to {target}` | Autopilot to a planet or moon, `hub`, a base, or a neighbouring sector (warp; the ship needs a welded Warp core, else `NO WARP CORE`, and a Quintessence aboard for the jump, else `NO QUINTESSENCE`) |
| `land {target?}` | Descend to the planet held at, or land on a moon or an orbital base's pad |
| `launch` | Lift off a surface |
| `dock`, `undock` | Set down on a free pad here (unloading the cargo into the base's pool), lift off it |
| `mine {field?}` | On a surface, drive to a field and mine until the cargo is full; holding at a planet, scoop loose ore |
| `haul` | Fly the cargo to the hub and unload it |
| `found_base`, `build_extractor` | Found a base here; lay an Extractor on it |
| `build {structure?, x, y, z, block, dir?}` | Place a block on a base in reach (or `ship`) and weld it from the pool, then the cargo |
| `transfer {base?, item, n?, to}` | Move items between the cargo and a base's pool in reach (`to`: `base` or `ship`); `item: "all"` unloads everything but the fuel reserve |
| `trade {row?}` | Docked at an NPC trading base: list its rows with each one's reason, or take a row once |
| `drones` | The drones at the bases in reach, their orders and status, and the places an order can name |
| `build_drone {base?}` | Build a drone at a base with a Computer |
| `set_order {drone, from, to, item?, threshold, standing?, cancel?}` | A drone's haul order (standing needs a Core Mk.2) |
| `jobs {id?}` | The hub's carry jobs with each one's reason, or deliver one while docked at the hub |
| `say {text}` | One line in the world chat |
| `ping {target?}` | Mark a planet or moon, `hub`, a base or a ship on every player's screen for 30 s; default the agent's own ship |
| `repair {structure?, piece?}` | Repair damaged pieces on the ship (`ship`) or a base in reach, paid like a weld; default every damaged one |
| `recover {wreck?}` | Beside its own wreck: weld the Cockpit frame from the cargo and fly it again; the loaner goes home |
| `salvage {wreck?}` | Beside a wreck: take its cargo, then grind its pieces for their cost (another player's wreck is theirs for a day) |
| `abandon {confirm}` | Stranded on a surface: leave the ship as a wreck and fly a loaner from the hub (`confirm: true`) |
| `away_log {lines?}` | The world's log, newest last |

`look` also carries the crew's goals track (plan 52): steps done, and the next step with its how. It also carries the hazard where the ship stands (`hazard`), each body's hazard before landing, the damaged pieces in reach (`damaged`) and the wrecks in reach or its own (`wrecks`), with `repair`, `recover`, `salvage` and `abandon` in `actions`.

## Access

The agent ship is a ship of its own, so on each call it takes its player's role at every base: crew where the player owns the base or is crew, visitor where the player is a visitor, nothing elsewhere (the base's log notes each change). A base the agent founded itself is its own. Open bases, the default, let anyone build.

## Limits

- 60 calls a minute per player per world (bursts of 30). Over it, a call returns `RATE LIMITED: TRY AGAIN IN N S`.
- The agent ship is online, and the world keeps running, for 10 minutes after its last call. Then it goes offline like a player who left, and the world stops until someone comes back; orders still under way finish in the fast-forward.
- The agent sees what a player in its ship would: its own sector and what is in reach, never a remote base.

## The protocol

`POST /mcp`, JSON-RPC 2.0 over MCP's Streamable HTTP transport, stateless: every request gets one `application/json` response, and there is no session id and no stream (`GET` answers 405). Methods: `initialize` (protocol versions 2025-06-18, 2025-03-26 and 2024-11-05), `ping`, `tools/list`, `tools/call`; notifications get 202. A tool's result carries its text and, for the read tools, the same data as `structuredContent`; a refusal is a result with `isError: true` and the game's reason as text. Without a valid key the answer is 401 with `WWW-Authenticate: Bearer`.

Keys are kept only as SHA-256 hashes (`agent_token` in D1, `game/migrations/0002_agent_tokens.sql`), with a prefix to tell them apart and when each was made and last used. Routes, behind the session cookie: `GET /api/me/agent-tokens`, `POST /api/me/agent-tokens` (returns the key once), `DELETE /api/me/agent-tokens/<id>`.

## Local test

With `wrangler dev` on port 8816 (DEV_LOG_OTP set) and a server answering the latest sign-in code from its log on 8916:

```
cd game
node scripts/mcp-path.mjs                                                  # in process, in npm test
node scripts/mcp-path.mjs --url http://localhost:8816 --codes http://127.0.0.1:8916
npx @modelcontextprotocol/inspector --cli http://localhost:8816/mcp --transport http --header "Authorization: Bearer exo_..." --method tools/list
```
