// Agents over MCP (plan 53), the Worker's side: the MCP endpoint (POST /mcp), Streamable HTTP with
// JSON-RPC 2.0, stateless: initialize, ping, tools/list and tools/call, each answered with one JSON
// response. An agent signs in with OAuth 2.1 (server/oauth.ts): the bearer is an access token the
// player granted on the consent page, scoped play and, for the console tool, console. A tool call
// goes to the world's Durable Object over RPC (World.agent in server/index.ts, server/agent-world.ts),
// never over a socket.
import { getServerByName } from "partyserver";
import { AGENT_TOOLS, TOOL_NAMES, type ToolDef, type ToolResult } from "../sim/agent.js";
import { CONSOLE_TOOL } from "../sim/console.js";
import { handleOf, limit, type Env } from "./account.js";
import { validWorldName, checkToolArgs } from "../sim/inbound.js";
import { isDiscordWorld } from "./discord.js";
import type { AgentCall } from "./agent-world.js";
import { bearerChallenge, handleConnectedAgents, originOf, tokenGrant, type Scope } from "./oauth.js";

const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
// An agent's budget is its account's, counted in D1 (account.ts, limit), whichever world a call
// names (plan 64, rule 5): calls a minute, and worlds it may wake in an hour. The world's own
// bucket (agent-world.ts) still smooths a burst inside one world.
const CALLS_PER_MIN = 90, CALL_WINDOW_MS = 60_000, WORLDS_PER_HOUR = 8, WORLD_WINDOW_MS = 3600_000;
const limited = (wait: number) => ({ ok: false as const, text: `RATE LIMITED: TRY AGAIN IN ${wait} S` });

// The account's budget for one tool call on a world: the refusal, or null. A world the account
// has called inside the hour costs nothing more; a new one counts against WORLDS_PER_HOUR.
async function agentBudget(env: Env, userId: string, world: string): Promise<{ ok: false; text: string } | null> {
  const calls = await limit(env, `mcp:${userId}`, CALLS_PER_MIN, CALL_WINDOW_MS);
  if (!calls.ok) return limited(calls.retryAfter);
  const now = Date.now(), key = `mcp-world:${userId}:${world}`;
  try {
    const seen = await env.DB.prepare("SELECT reset_at FROM rate_limit WHERE key = ?").bind(key).first<{ reset_at: number }>();
    if (seen && seen.reset_at > now) return null;
    const worlds = await limit(env, `mcp-worlds:${userId}`, WORLDS_PER_HOUR, WORLD_WINDOW_MS);
    if (!worlds.ok) return { ok: false, text: `TOO MANY WORLDS THIS HOUR: TRY AGAIN IN ${worlds.retryAfter} S` };
    await env.DB.prepare("INSERT INTO rate_limit (key, n, reset_at) VALUES (?1, 1, ?2) ON CONFLICT (key) DO UPDATE SET n = 1, reset_at = ?2").bind(key, now + WORLD_WINDOW_MS).run();
  } catch (e) { console.error("agent world budget failed", e); }
  return null;
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra } });
// No cookies are read on /mcp, only the bearer, so any origin may call it (browser-based MCP inspectors).
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id", "access-control-allow-methods": "POST, OPTIONS", "access-control-expose-headers": "mcp-protocol-version, www-authenticate" };

// The tools a grant may list and call: the game's with play, the console with console.
const toolsFor = (scopes: Scope[]): ToolDef[] => [...(scopes.includes("play") ? AGENT_TOOLS : []), ...(scopes.includes("console") ? [CONSOLE_TOOL] : [])];
const toolEntry = (t: ToolDef) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: t.readOnly, destructiveHint: t.name === CONSOLE_TOOL.name, openWorldHint: false } });

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const rpcResult = (id: Rpc["id"], result: unknown, version: string) => json({ jsonrpc: "2.0", id, result }, 200, { "mcp-protocol-version": version });
const rpcError = (id: Rpc["id"], code: number, message: string, status = 200) => json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, status);

const instructions = (handle: string | null, consoleOn: boolean) => `You play Hypercube, a co-op space building game, for your player${handle ? ` ${handle}` : ""}: you fly their own ship, the one they fly in the game, and everything you do is theirs (their cargo, their bases and roles, their crew's Data and goals); the log and the chat show it under their name, marked (via agent). Start with look: it says where the ship is, what it carries, which actions can run (null) or why not, and a goal. A new ship is a rover on the home planet: it drives and cannot fly. The first-hour loop: mine a field on the ground, let the Crucible smelt it, found a base, weld an Antigravity field on the ship (build with structure: ship) and carry Carbon, then goto other planets, mine and haul to your base, where the crew builds from the pool. goto takes any place (a base, a ship, a wreck, an ore field, a cell, a body, home or a sector), checks the route first and returns its legs and ETA; trips take tens of seconds, so call look to follow the order. An order you give replaces the ship's current one, as a click in the game does: if your player is driving, yours takes over, and their next click or stick takes it back. Some surfaces are hazards (each body's hazard in look names the block that answers it): damaged pieces show in look's damaged, repair mends them, and a wrecked ship is recovered, salvaged or abandoned. say talks to the crew and ping marks a planet, base or ship on their screens. Every action is checked by the same rules as a human player's; a refusal is the game's reason in capitals. Every tool takes an optional world (default home).${consoleOn ? " The console tool runs one line of the game's debug console as the ship (help lists the commands); its cheats change the world outside the rules and every player sees each one in the log, so use them only when your player asks." : ""}`;

// POST /mcp. Null for any other path.
export async function handleMcp(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const agents = await handleConnectedAgents(request, env);
  if (agents) return agents;
  if (url.pathname !== "/mcp") return null;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") return json({ error: "POST JSON-RPC to /mcp; this server sends no stream" }, 405, { allow: "POST, OPTIONS" });

  const auth = request.headers.get("authorization") ?? "", token = /^Bearer\s+/i.test(auth) ? auth.replace(/^Bearer\s+/i, "").trim() : "";
  const grant = token ? await tokenGrant(env, token) : null;
  // The challenge points the agent at the OAuth metadata (RFC 9728), from which it signs in.
  if (!grant) return json({ error: token ? "invalid_token" : "unauthenticated", message: "Sign in with OAuth: add this URL to your agent and connect" }, 401, { "www-authenticate": bearerChallenge(originOf(env, request)) + (token ? ', error="invalid_token"' : "") });
  const userId = grant.userId, tools = toolsFor(grant.scopes), names = new Set(tools.map((t) => t.name));

  let msg: Rpc;
  try { msg = await request.json(); } catch { return rpcError(null, -32700, "parse error", 400); }
  if (Array.isArray(msg)) return rpcError(null, -32600, "batches are not supported", 400);
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return rpcError(null, -32600, "invalid request", 400);
  if (msg.params !== undefined && (typeof msg.params !== "object" || msg.params === null || Array.isArray(msg.params))) return rpcError(msg.id ?? null, -32602, "params must be an object", 400);
  // A notification or a response from the client: accepted, nothing to answer.
  if (msg.id === undefined || msg.method === undefined) return new Response(null, { status: 202, headers: CORS });
  const asked = request.headers.get("mcp-protocol-version");
  const version = PROTOCOLS.includes(asked ?? "") ? asked! : PROTOCOLS[0];

  switch (msg.method) {
    case "initialize": {
      const want = String(msg.params?.protocolVersion ?? "");
      const handle = await handleOf(env, userId).catch(() => null);
      const v = PROTOCOLS.includes(want) ? want : PROTOCOLS[0];
      return rpcResult(msg.id, { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "hypercube", title: "Hypercube", version: "0.1.0" }, instructions: instructions(handle, names.has(CONSOLE_TOOL.name)) }, v);
    }
    case "ping": return rpcResult(msg.id, {}, version);
    case "tools/list":
      return rpcResult(msg.id, { tools: tools.map(toolEntry) }, version);
    case "tools/call": {
      const name = typeof msg.params?.name === "string" ? msg.params.name : "", args = checkToolArgs(msg.params?.arguments);
      const refuse = (text: string) => rpcResult(msg.id, { content: [{ type: "text", text }], isError: true }, version);
      // Arguments are flat: strings, numbers, booleans (sim/inbound.ts), as every tool's schema says.
      if (!args) return refuse("BAD MESSAGE");
      if (!TOOL_NAMES.has(name) && name !== CONSOLE_TOOL.name) return rpcError(msg.id, -32602, `unknown tool: ${name}`);
      // A known tool outside the grant: the scope it needs, so the agent can ask its player to reconnect.
      if (!names.has(name)) return json({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: `${name} needs the ${name === CONSOLE_TOOL.name ? "console" : "play"} scope: reconnect the agent and allow it` } }, 403, { "www-authenticate": `Bearer error="insufficient_scope", scope="${name === CONSOLE_TOOL.name ? "play console" : "play"}"` });
      const handle = await handleOf(env, userId).catch(() => null);
      if (!handle) return refuse("CHOOSE A HANDLE IN SETTINGS");
      const world = typeof args.world === "string" && args.world ? args.world : "home";
      if (!validWorldName(world)) return refuse("NO SUCH WORLD");
      if (isDiscordWorld(world)) return refuse("THAT WORLD OPENS ONLY INSIDE DISCORD");
      const over = await agentBudget(env, userId, world);
      if (over) return refuse(over.text);
      const { world: _w, ...rest } = args;
      const stub = (await getServerByName(env.World as never, world)) as unknown as { agent(c: AgentCall): Promise<ToolResult> };
      const r = await stub.agent({ userId, handle, tool: name, args: rest, cheats: env.CONSOLE_CHEATS !== "off" });
      const result: Record<string, unknown> = { content: [{ type: "text", text: r.text }], isError: !r.ok };
      if (r.data && typeof r.data === "object" && !Array.isArray(r.data)) result.structuredContent = r.data;
      return rpcResult(msg.id, result, version);
    }
  }
  return rpcError(msg.id, -32601, `method not found: ${msg.method}`);
}
