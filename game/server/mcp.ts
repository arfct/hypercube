// Agents over MCP (plan 53), the Worker's side: the agent keys a player makes in Settings
// (/api/me/agent-tokens) and the MCP endpoint (POST /mcp), Streamable HTTP with JSON-RPC 2.0,
// stateless: initialize, ping, tools/list and tools/call, each answered with one JSON response.
// A key is a bearer token; D1 keeps only its SHA-256 hash. A tool call goes to the world's Durable
// Object over RPC (World.agent in server/index.ts, server/agent-world.ts), never over a socket.
import { getServerByName } from "partyserver";
import { AGENT_TOOLS, TOOL_NAMES, agentShipName, type ToolResult } from "../sim/agent.js";
import { sessionUser, handleOf, type Env } from "./account.js";
import type { AgentCall } from "./agent-world.js";

const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_KEYS = 5;
const KEY_PREFIX = "exo_";
const WORLD_RE = /^[A-Za-z0-9_-]{1,32}$/;

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra } });
// No cookies are read on /mcp, only the bearer key, so any origin may call it (browser-based MCP inspectors).
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id", "access-control-allow-methods": "POST, OPTIONS", "access-control-expose-headers": "mcp-protocol-version" };

async function sha256(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function newKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return KEY_PREFIX + btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// The account a key belongs to, or null. Marks the key used.
export async function keyUser(env: Env, key: string): Promise<string | null> {
  if (!key.startsWith(KEY_PREFIX) || key.length > 100) return null;
  const hash = await sha256(key);
  const row = await env.DB.prepare("SELECT id, user_id FROM agent_token WHERE hash = ?").bind(hash).first<{ id: string; user_id: string }>();
  if (!row) return null;
  await env.DB.prepare("UPDATE agent_token SET last_used_at = ? WHERE id = ?").bind(Date.now(), row.id).run();
  return row.user_id;
}

// /api/me/agent-tokens: list, create (the key returned once), revoke. Null for any other path.
async function handleKeys(request: Request, env: Env, path: string): Promise<Response | null> {
  if (path !== "/api/me/agent-tokens" && !path.startsWith("/api/me/agent-tokens/")) return null;
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "sign in first" }, 401);
  if (path === "/api/me/agent-tokens" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, prefix, created_at, last_used_at FROM agent_token WHERE user_id = ? ORDER BY created_at").bind(user.id).all();
    return json({ tokens: results });
  }
  if (path === "/api/me/agent-tokens" && request.method === "POST") {
    const n = await env.DB.prepare("SELECT count(*) AS n FROM agent_token WHERE user_id = ?").bind(user.id).first<{ n: number }>();
    if ((n?.n ?? 0) >= MAX_KEYS) return json({ error: `at most ${MAX_KEYS} agent keys: revoke one first` }, 409);
    const key = newKey(), id = crypto.randomUUID(), prefix = key.slice(0, KEY_PREFIX.length + 6), now = Date.now();
    await env.DB.prepare("INSERT INTO agent_token (id, user_id, hash, prefix, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, user.id, await sha256(key), prefix, now).run();
    return json({ id, prefix, created_at: now, token: key }, 201);
  }
  const m = /^\/api\/me\/agent-tokens\/([A-Za-z0-9-]{1,64})$/.exec(path);
  if (m && request.method === "DELETE") {
    const r = await env.DB.prepare("DELETE FROM agent_token WHERE id = ? AND user_id = ?").bind(m[1], user.id).run();
    return r.meta.changes ? json({ ok: true }) : json({ error: "not found" }, 404);
  }
  return json({ error: "not found" }, 404);
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const rpcResult = (id: Rpc["id"], result: unknown, version: string) => json({ jsonrpc: "2.0", id, result }, 200, { "mcp-protocol-version": version });
const rpcError = (id: Rpc["id"], code: number, message: string, status = 200) => json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, status);

const instructions = (handle: string | null) => `You play exo*space, a co-op space building game, as ${handle ? agentShipName(handle) : "your player's agent ship"}, a ship your player owns beside their own. Start with look: it says where you are, what you carry, which actions can run (null) or why not, and a goal. Your ship starts as a rover on the home planet: it drives and cannot fly. The first-hour loop: mine a field on the ground, let the Kit smelt it, found a base, weld a Thruster on your ship (build with structure: ship) and carry Carbon, then fly_to other planets, land, mine and haul to your base, where the crew builds from the pool. Flights take tens of seconds: call look to follow an order. Some surfaces are hazards (each body's hazard in look names the block that answers it): damaged pieces show in look's damaged, repair mends them, and a wrecked ship is recovered, salvaged or abandoned. say talks to the crew and ping marks a planet, base or ship on their screens. Every action is checked by the same rules as a human player's; a refusal is the game's reason in capitals. Every tool takes an optional world (default home).`;

// POST /mcp. Null for any other path.
export async function handleMcp(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const keys = await handleKeys(request, env, url.pathname);
  if (keys) return keys;
  if (url.pathname !== "/mcp") return null;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") return json({ error: "POST JSON-RPC to /mcp; this server sends no stream" }, 405, { allow: "POST, OPTIONS" });

  const auth = request.headers.get("authorization") ?? "", key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const userId = key ? await keyUser(env, key) : null;
  if (!userId) return json({ error: "an agent key from Settings, Agent access, as Authorization: Bearer <key>" }, 401, { "www-authenticate": 'Bearer realm="exospace"' });

  let msg: Rpc;
  try { msg = await request.json(); } catch { return rpcError(null, -32700, "parse error", 400); }
  if (Array.isArray(msg)) return rpcError(null, -32600, "batches are not supported", 400);
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return rpcError(null, -32600, "invalid request", 400);
  // A notification or a response from the client: accepted, nothing to answer.
  if (msg.id === undefined || msg.method === undefined) return new Response(null, { status: 202, headers: CORS });
  const asked = request.headers.get("mcp-protocol-version");
  const version = PROTOCOLS.includes(asked ?? "") ? asked! : PROTOCOLS[0];

  switch (msg.method) {
    case "initialize": {
      const want = String(msg.params?.protocolVersion ?? "");
      const handle = await handleOf(env, userId).catch(() => null);
      const v = PROTOCOLS.includes(want) ? want : PROTOCOLS[0];
      return rpcResult(msg.id, { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "exospace", title: "exo*space", version: "0.1.0" }, instructions: instructions(handle) }, v);
    }
    case "ping": return rpcResult(msg.id, {}, version);
    case "tools/list":
      return rpcResult(msg.id, { tools: AGENT_TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: t.readOnly, openWorldHint: false } })) }, version);
    case "tools/call": {
      const name = String(msg.params?.name ?? ""), args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      if (!TOOL_NAMES.has(name)) return rpcError(msg.id, -32602, `unknown tool: ${name}`);
      const handle = await handleOf(env, userId).catch(() => null);
      if (!handle) return rpcResult(msg.id, { content: [{ type: "text", text: "CHOOSE A HANDLE IN SETTINGS" }], isError: true }, version);
      const world = typeof args.world === "string" && args.world ? args.world : "home";
      if (!WORLD_RE.test(world)) return rpcResult(msg.id, { content: [{ type: "text", text: "NO SUCH WORLD" }], isError: true }, version);
      const { world: _w, ...rest } = args;
      const stub = (await getServerByName(env.World as never, world)) as unknown as { agent(c: AgentCall): Promise<ToolResult> };
      const r = await stub.agent({ userId, handle, tool: name, args: rest });
      const result: Record<string, unknown> = { content: [{ type: "text", text: r.text }], isError: !r.ok };
      if (r.data && typeof r.data === "object" && !Array.isArray(r.data)) result.structuredContent = r.data;
      return rpcResult(msg.id, result, version);
    }
  }
  return rpcError(msg.id, -32601, `method not found: ${msg.method}`);
}
