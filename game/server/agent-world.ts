// The world's side of agents over MCP (plan 53). The Worker verifies the agent's OAuth token and calls the
// world's Durable Object over RPC (World.agent); here the call acts on the player's own ship (the one
// their socket flies; spawned as on a first connect if they never played this world), keeps it online
// and the world ticking for a lease after the call, applies the rate, and runs the tool in
// sim/agent.ts, which acts through the same act() a socket's messages go through. What the agent
// does is the player's: log lines from the call carry " (via agent)", and so does its chat name.
import { setPilot, type WorldState, type Ship } from "../sim/index.js";
import { runTool, foldAgentShip, type ToolResult } from "../sim/agent.js";
import { canSee } from "../sim/account.js";
import { crewmatesOf } from "../sim/access.js";
import { runConsoleTool, CONSOLE_TOOL } from "../sim/console.js";
import { checkToolArgs, BAD_MESSAGE } from "../sim/inbound.js";

// cheats: whether the console tool may run the cheats here (CONSOLE_CHEATS on this deploy).
export type AgentCall = { userId: string; handle: string; tool: string; args: Record<string, unknown>; cheats?: boolean };

// What the World exposes to this module; kept as an interface so index.ts only adds hooks.
export interface AgentHost {
  state: WorldState;
  owners: Record<string, string>;
  // The account's ship here, spawned or renamed as on a socket's hello (World.shipFor).
  shipFor(userId: string, handle: string): Promise<Ship>;
  // Whether a socket flies this ship now: then its online flag and stick are the socket's.
  connected(shipId: string): boolean;
  // The world chat (server/coop.ts) for the agent: the refusal, or null.
  agentSay(shipId: string, text: string): string | null;
  // A ping (server/coop.ts) for the agent: the refusal, or null.
  agentPing(shipId: string, kind: string, id: string): string | null;
  readonly worldStorage: DurableObjectStorage;
  ensureLoaded(): Promise<void>;
  ensureTicking(): void;
  broadcastState(): void;
  ownedIds(): Set<string>;
  // A cheat ran at the console: told to the other players and logged (server/index.ts).
  cheatUsed(ship: Ship, text: string, agent: boolean): void;
}

// Where the agent ships of before lived (user id -> ship id); read once to fold them, then deleted.
export const AGENTS_KEY = "agents";
// The ship is online, and the world ticks with nobody connected, this long after the agent's last call.
export const AGENT_LEASE_MS = 10 * 60 * 1000;
// 60 calls a minute per account per world: a bucket of 30, one more each second. The account's
// budget across worlds is counted in D1 by the Worker before the call reaches here (server/mcp.ts).
const RATE_BURST = 30, RATE_PER_S = 1;
// The mark on what the agent does, beside the player's name in the log and the chat.
export const VIA_AGENT = " (via agent)";

const leases = new WeakMap<AgentHost, Map<string, number>>();
const buckets = new WeakMap<AgentHost, Map<string, { n: number; at: number }>>();
const leaseOf = (w: AgentHost) => { let m = leases.get(w); if (!m) leases.set(w, (m = new Map())); return m; };
const bucketOf = (w: AgentHost) => { let m = buckets.get(w); if (!m) buckets.set(w, (m = new Map())); return m; };

// Plan 53, amended 2026-11-10: the agent flies its player's ship, so the agent ships from before
// (<HANDLE>-AI) are folded into their players' ships on the world's first start with this code:
// cargo and fitted blocks to the player's ship or base, bases and wrecks to the player, the ship removed.
// A player with no ship here takes the agent ship as their own.
export async function foldAgents(w: AgentHost): Promise<string[]> {
  const old = await w.worldStorage.get<Record<string, string>>(AGENTS_KEY);
  if (!old) return [];
  const lines: string[] = [];
  let owners = false;
  for (const [userId, shipId] of Object.entries(old)) {
    const agent = w.state.ships.find((s) => s.id === shipId);
    if (!agent) continue;
    const player = w.owners[userId] ? w.state.ships.find((s) => s.id === w.owners[userId]) ?? null : null;
    lines.push(foldAgentShip(w.state, agent, player));
    if (!player) { w.owners[userId] = agent.id; agent.online = false; owners = true; }
  }
  if (owners) await w.worldStorage.put("owners", w.owners);
  await w.worldStorage.delete(AGENTS_KEY);
  return lines;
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
  const ship = await w.shipFor(call.userId, call.handle);
  const was = ship.online;
  ship.online = true; ship.lastSeen = w.state.t;
  leaseOf(w).set(call.userId, now + AGENT_LEASE_MS);
  w.ensureTicking();
  const owned = w.ownedIds();
  const mates = crewmatesOf(w.state, ship.id);
  const env = { sees: (o: Ship) => canSee(ship.id, o, owned.has(o.id), mates.has(o.id)), say: (text: string) => w.agentSay(ship.id, text), ping: (kind: string, id: string) => w.agentPing(ship.id, kind, id) };
  // The lines this call adds to the world's log that name the ship are marked as the agent's.
  const before = w.state.log.length, last = w.state.log[before - 1];
  // The console tool (the console scope, checked by the Worker) runs a line as the ship, as the back-tick terminal does.
  let result: ToolResult;
  try {
    result = call.tool === CONSOLE_TOOL.name ? runConsoleTool(w.state, ship, args, { ...env, cheats: call.cheats !== false }) : runTool(w.state, ship, call.tool, args, env);
  } catch (e) {
    // A tool never takes the world down with it: the throw is logged and the agent is refused.
    console.error(`[agent] ${call.tool} threw`, e);
    result = { ok: false, text: BAD_MESSAGE, broadcast: true };
  }
  // The toast reads as the log line does: the player's name with the agent's mark.
  if (result.cheat) w.cheatUsed(ship, result.cheat + VIA_AGENT.toUpperCase(), true);
  markAgentLines(w.state, ship, before, last);
  if (result.broadcast || !was) w.broadcastState();
  return result;
}

// The log is capped, so the new lines are found from the last line before the call.
function markAgentLines(state: WorldState, ship: Ship, before: number, last: string | undefined): void {
  const from = last !== undefined && state.log[before - 1] !== last ? state.log.lastIndexOf(last) + 1 : before;
  const name = ship.name.toUpperCase(), mark = VIA_AGENT.toUpperCase();
  for (let i = from; i < state.log.length; i++) if (state.log[i].includes(name) && !state.log[i].endsWith(mark)) state.log[i] += mark;
}

// Called from the world's idle check: leases past their time end. True while any agent is awake.
// A ship no socket flies goes offline like a player who left; one a socket flies stays the socket's.
export function agentsAwake(w: AgentHost, now: number): boolean {
  const m = leaseOf(w);
  let awake = false;
  for (const [userId, until] of m) {
    if (until > now) { awake = true; continue; }
    m.delete(userId);
    const ship = w.state.ships.find((s) => s.id === w.owners[userId]);
    if (ship && !w.connected(ship.id)) { ship.online = false; ship.lastSeen = w.state.t; if (ship.pilot) setPilot(w.state, ship, false, 0, 0); }
  }
  return awake;
}
// Whether the agent's lease keeps this account's ship online (a socket closing leaves it online then).
export function agentHolds(w: AgentHost, shipId: string, now = Date.now()): boolean {
  for (const [userId, until] of leaseOf(w)) if (until > now && w.owners[userId] === shipId) return true;
  return false;
}
