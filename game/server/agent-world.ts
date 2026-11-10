// The world's side of agents over MCP (plan 53). The Worker verifies the agent's OAuth token and calls the
// world's Durable Object over RPC (World.agent); here the call finds or spawns the account's agent
// ship, keeps it online and the world ticking for a lease after the call, applies the rate, and
// runs the tool in sim/agent.ts, which acts through the same act() a socket's messages go through.
import { spawnShip, log, setPilot, type WorldState, type Ship } from "../sim/index.js";
import { runTool, agentShipName, mirrorAccess, type ToolResult } from "../sim/agent.js";
import { canSee } from "../sim/account.js";
import { crewmatesOf } from "../sim/access.js";
import { runConsoleTool, CONSOLE_TOOL } from "../sim/console.js";
import { checkToolArgs, BAD_MESSAGE } from "../sim/inbound.js";

// cheats: whether the console tool may run the cheats here (CONSOLE_CHEATS on this deploy).
export type AgentCall = { userId: string; handle: string; tool: string; args: Record<string, unknown>; cheats?: boolean };

// What the World exposes to this module; kept as an interface so index.ts only adds hooks.
export interface AgentHost {
  state: WorldState;
  agents: Record<string, string>;
  owners: Record<string, string>;
  // The world chat (server/coop.ts) for a ship with no socket: the refusal, or null.
  agentSay(shipId: string, text: string): string | null;
  // A ping (server/coop.ts) for a ship with no socket: the refusal, or null.
  agentPing(shipId: string, kind: string, id: string): string | null;
  readonly worldStorage: DurableObjectStorage;
  ensureLoaded(): Promise<void>;
  ensureTicking(): void;
  broadcastState(): void;
  ownedIds(): Set<string>;
  // A cheat ran at the console: told to the other players and logged (server/index.ts).
  cheatUsed(ship: Ship, text: string, agent: boolean): void;
}

// Which account's agent flies which ship in this world, by user id; beside the world like owners.
export const AGENTS_KEY = "agents";
// An agent ship is online, and the world ticks with nobody connected, this long after its last call.
export const AGENT_LEASE_MS = 10 * 60 * 1000;
// 60 calls a minute per account per world: a bucket of 30, one more each second. The account's
// budget across worlds is counted in D1 by the Worker before the call reaches here (server/mcp.ts).
const RATE_BURST = 30, RATE_PER_S = 1;

const leases = new WeakMap<AgentHost, Map<string, number>>();
const buckets = new WeakMap<AgentHost, Map<string, { n: number; at: number }>>();
const leaseOf = (w: AgentHost) => { let m = leases.get(w); if (!m) leases.set(w, (m = new Map())); return m; };
const bucketOf = (w: AgentHost) => { let m = buckets.get(w); if (!m) buckets.set(w, (m = new Map())); return m; };

export async function loadAgents(w: AgentHost): Promise<void> {
  w.agents = (await w.worldStorage.get<Record<string, string>>(AGENTS_KEY)) ?? {};
  // A lease does not survive the object; every agent ship comes online again with its next call.
  const ids = new Set(Object.values(w.agents));
  for (const s of w.state.ships) if (ids.has(s.id)) s.online = false;
}

export function agentShipIds(w: AgentHost): Set<string> { return new Set(Object.values(w.agents)); }

// The account's agent ship in this world: a rover set down beside its player's ship on the home planet
// (else at the landing site) on the first call (plan 22), renamed after a handle change.
async function agentShip(w: AgentHost, userId: string, handle: string): Promise<Ship> {
  const name = agentShipName(handle);
  let ship = w.agents[userId] ? w.state.ships.find((s) => s.id === w.agents[userId]) : undefined;
  if (!ship) {
    const player = w.state.ships.find((s) => s.id === w.owners[userId]) ?? null;
    ship = spawnShip(w.state, name, player, player?.crew?.crewId ?? null);
    w.agents[userId] = ship.id;
    await w.worldStorage.put(AGENTS_KEY, w.agents);
  }
  if (ship.name !== name) { log(w.state, `RENAMED: ${ship.name} -> ${name}`); ship.name = name; }
  return ship;
}

function take(w: AgentHost, userId: string, now: number): number {
  const m = bucketOf(w), b = m.get(userId) ?? { n: RATE_BURST, at: now };
  b.n = Math.min(RATE_BURST, b.n + ((now - b.at) / 1000) * RATE_PER_S); b.at = now;
  m.set(userId, b);
  if (b.n < 1) return Math.ceil((1 - b.n) / RATE_PER_S);
  b.n -= 1;
  return 0;
}

export async function agentCall(w: AgentHost, call: AgentCall): Promise<ToolResult> {
  const now = Date.now();
  const wait = take(w, call.userId, now);
  if (wait) return { ok: false, text: `RATE LIMITED: TRY AGAIN IN ${wait} S` };
  // The arguments cross the same boundary as a socket's message (sim/inbound.ts) before a tool reads them.
  const args = checkToolArgs(call.args);
  if (!args || typeof call.tool !== "string") return { ok: false, text: BAD_MESSAGE };
  await w.ensureLoaded();
  const ship = await agentShip(w, call.userId, call.handle);
  const was = ship.online;
  ship.online = true; ship.lastSeen = w.state.t;
  leaseOf(w).set(call.userId, now + AGENT_LEASE_MS);
  w.ensureTicking();
  if (w.owners[call.userId]) mirrorAccess(w.state, w.owners[call.userId], ship);
  const owned = w.ownedIds();
  const mates = crewmatesOf(w.state, ship.id);
  const env = { sees: (o: Ship) => canSee(ship.id, o, owned.has(o.id), mates.has(o.id)), say: (text: string) => w.agentSay(ship.id, text), ping: (kind: string, id: string) => w.agentPing(ship.id, kind, id) };
  // The console tool (the console scope, checked by the Worker) runs a line as the agent ship, as the back-tick terminal does.
  let result: ToolResult;
  try {
    result = call.tool === CONSOLE_TOOL.name ? runConsoleTool(w.state, ship, args, { ...env, cheats: call.cheats !== false }) : runTool(w.state, ship, call.tool, args, env);
  } catch (e) {
    // A tool never takes the world down with it: the throw is logged and the agent is refused.
    console.error(`[agent] ${call.tool} threw`, e);
    result = { ok: false, text: BAD_MESSAGE, broadcast: true };
  }
  if (result.cheat) w.cheatUsed(ship, result.cheat, true);
  if (result.broadcast || !was) w.broadcastState();
  return result;
}

// Called from the world's idle check: agents past their lease go offline. True while any agent is awake.
export function agentsAwake(w: AgentHost, now: number): boolean {
  const m = leaseOf(w);
  let awake = false;
  for (const [userId, until] of m) {
    if (until > now) { awake = true; continue; }
    m.delete(userId);
    const ship = w.state.ships.find((s) => s.id === w.agents[userId]);
    if (ship) { ship.online = false; ship.lastSeen = w.state.t; if (ship.pilot) setPilot(w.state, ship, false, 0, 0); }
  }
  return awake;
}
