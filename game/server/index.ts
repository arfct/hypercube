// One Durable Object per world. The sim ticks in memory while anyone is connected; the state is
// one JSON document in DO storage, saved every few seconds and when the last socket closes.
// On start (first connect, or a wake after eviction) the gap since the last save is fast-forwarded.
import { routePartykitRequest, Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { createWorld, fastForward, findShip, spawnShip, setPilot, setDamping, act, upgradeState, step, log, DT, type WorldState, type Ship, type ShipMessage } from "../sim/index.js";
import { canSee } from "../sim/account.js";
import { crewmatesOf, refreshNames } from "../sim/access.js";
import { planetById, faceOf, surfaceKey, layoutOf } from "../sim/world.js";
import { revealedFor } from "../sim/fog.js";
import { CoopRelay } from "./coop.js";
import { handleApi, identifySocket, stripIdentity, handleOf, settingsOf, USER_HEADER, HANDLE_HEADER, type Env } from "./account.js";
// Agents over MCP (plan 53): the /mcp endpoint, and the world's side of a tool call.
import { handleMcp } from "./mcp.js";
// The OAuth 2.1 server agents sign in through (plan 53): metadata, register, authorize, token, revoke.
import { handleOAuth } from "./oauth.js";
import { agentCall, agentsAwake, agentHolds, foldAgents, VIA_AGENT, type AgentCall } from "./agent-world.js";
// The debug console (issue #195): a line typed at the back-tick terminal, run by sim/console.ts.
import { runConsole, CONSOLE_LINE_MAX } from "../sim/console.js";

// A connection's identity: the ship it flies, and for a signed-in socket the account the Worker
// verified (userId, handle) before routing here. A socket without one is refused at hello.
type ConnState = { name?: string; shipId?: string; userId?: string; handle?: string; lastInput?: number };
type Inbound = { type: "hello"; name: string } | { type: "handle" } | { type: "ping"; c?: number } | { type: "console"; line: string } | ShipMessage;
// Messages whose effect shows at once rather than at the next broadcast.
const BROADCAST_NOW = new Set(["land", "dock", "undock", "found", "extractor", "turn", "recolor", "pause", "transfer", "jettison", "unloadall", "loadfor", "access", "open", "rename", "trade", "job"]);

const TICK_MS = DT * 1000;
const BROADCAST_EVERY = 2;
const SAVE_MS = 5000;
const STORAGE_KEY = "world";
// A connection that sends no input (pings do not count) for IDLE_MS is closed with IDLE_CODE, so a
// tab left open cannot keep the world ticking; the client shows a rejoin and does not reconnect on its own.
const IDLE_MS = 10 * 60 * 1000, IDLE_CODE = 4000, IDLE_CHECK_EVERY = 250;
// Which account owns which ship in this world, by user id; kept beside the world, not in it, so
// user ids never go out in the state every client receives.
const OWNERS_KEY = "owners";
// Raising RESET_EPOCH wipes every world on its next start (a deploy restarts them all): the world,
// its owners, agents, chat and invites. Accounts and agents' OAuth grants live in D1 and are kept.
// Epoch 2: the ground start (plan 22): no hub, every ship a rover on the home planet.
// Epoch 3: face surfaces (plan 54): each surface is one face of its body, state v20.
// Epoch 4: plan 36 tech tree: Stone replaces Compound, new thruster tiers, ore placement.
const RESET_EPOCH = 7, EPOCH_KEY = "epoch";

export class World extends Server<Env> {
  static options = { hibernate: true };
  state!: WorldState;
  timer: ReturnType<typeof setInterval> | null = null;
  tickCount = 0;
  lastSave = 0;
  owners: Record<string, string> = {};
  // Pings, the chat and invites for the crew: server/coop.ts.
  coop = new CoopRelay({ state: () => this.state, storage: this.ctx.storage, changed: () => this.broadcastState(), connections: () => this.getConnections<ConnState>(), shipOf: (c) => this.shipOf(c as Connection<ConnState>) });

  async onStart() {
    if ((await this.ctx.storage.get<number>(EPOCH_KEY)) !== RESET_EPOCH) {
      await this.ctx.storage.deleteAll();
      await this.ctx.storage.put(EPOCH_KEY, RESET_EPOCH);
      console.log(`[${this.name}] reset to epoch ${RESET_EPOCH}`);
    }
    this.owners = (await this.ctx.storage.get<Record<string, string>>(OWNERS_KEY)) ?? {};
    await this.coop.load();
    const stored = await this.ctx.storage.get<WorldState>(STORAGE_KEY);
    const now = Date.now();
    if (stored) {
      this.state = stored;
      upgradeState(this.state);
      const lines = fastForward(this.state, (now - stored.savedAt) / 1000);
      if (lines.length) console.log(`[${this.name}] fast-forward: ${lines.join(" | ")}`);
    } else {
      this.state = createWorld(this.name, now);
    }
    // Plan 53, amended: the agent ships of before are folded into their players' ships, once.
    const folded = await foldAgents(this);
    if (folded.length) console.log(`[${this.name}] agent ships folded: ${folded.join(" | ")}`);
    await this.save();
  }

  async onConnect(conn: Connection<ConnState>, ctx: ConnectionContext) {
    this.ensureTicking();
    const userId = ctx.request.headers.get(USER_HEADER) ?? undefined, handle = ctx.request.headers.get(HANDLE_HEADER) ?? undefined;
    conn.setState({ ...(conn.state ?? {}), userId, handle, lastInput: Date.now() });
    conn.send(JSON.stringify({ type: "sync", state: this.stateFor(conn), log: this.state.log }));
  }

  async onMessage(conn: Connection<ConnState>, raw: WSMessage) {
    if (typeof raw !== "string") return;
    let msg: Inbound;
    try { msg = JSON.parse(raw); } catch { return; }
    this.ensureTicking();
    // The pong echoes the client's send time, from which it measures its round trip (docs/netcode.md).
    if (msg.type === "ping") { if (typeof msg.c === "number") conn.send(JSON.stringify({ type: "pong", c: msg.c })); return; }
    // A pose is the client reporting where its ship is (docs/netcode.md), not input: it does not keep an idle socket in.
    if (msg.type !== "pose") conn.setState({ ...(conn.state ?? {}), lastInput: Date.now() });
    if (msg.type === "hello") {
      const error = (text: string) => conn.send(JSON.stringify({ type: "error", text }));
      const { userId, handle } = conn.state ?? {};
      let ship: Ship;
      if (userId) {
        // Signed in: the handle is the ship's name and a typed name is ignored.
        if (!handle) return error("CHOOSE A HANDLE IN SETTINGS");
        ship = await this.shipFor(userId, handle);
        const settings = await settingsOf(this.env, userId).catch(() => null);
        if (settings) setDamping(ship, settings.damping);
      } else {
        // No guests: a socket without a verified session joins no ship.
        return error("SIGN IN TO PLAY");
      }
      conn.setState({ ...(conn.state ?? {}), name: ship.name, shipId: ship.id, lastInput: Date.now() });
      ship.online = true;
      conn.send(JSON.stringify({ type: "you", ship: ship.id, log: this.state.log }));
      this.coop.onConnect(conn);
      this.broadcastState();
      return;
    }
    // After the account's handle changes (renaming your ship), the socket's handle is read again and
    // the ship takes it at once, without a reconnect.
    if (msg.type === "handle") {
      const { userId } = conn.state ?? {};
      const handle = userId ? await handleOf(this.env, userId).catch(() => null) : null;
      if (!userId || !handle) return;
      const ship = await this.shipFor(userId, handle);
      conn.setState({ ...(conn.state ?? {}), handle, name: ship.name });
      this.broadcastState();
      return;
    }
    if (this.coop.handle(conn, msg as { type: string })) return;
    const ship = this.shipOf(conn);
    if (!ship) return;
    // A console line: the output goes back to this socket only; a cheat's log line reaches everyone
    // with the next broadcast. CONSOLE_CHEATS=off (wrangler.jsonc) keeps the cheats out of a world.
    if (msg.type === "console") {
      const line = typeof msg.line === "string" ? msg.line.slice(0, CONSOLE_LINE_MAX) : "";
      const owned = this.ownedIds(), mates = crewmatesOf(this.state, ship.id);
      const r = runConsole(this.state, ship, line, { cheats: this.env.CONSOLE_CHEATS !== "off", sees: (o) => canSee(ship.id, o, owned.has(o.id), mates.has(o.id)), say: (t) => this.agentSay(ship.id, t), ping: (kind, id) => this.agentPing(ship.id, kind, id) });
      conn.send(JSON.stringify({ type: "console", ok: r.ok, lines: r.lines }));
      if (r.changed) this.broadcastState();
      return;
    }
    // The refusal is the validator's reason, the same string the client's bar greys its action with (plan 44).
    const refusal = act(this.state, ship, msg);
    if (refusal) conn.send(JSON.stringify({ type: "error", text: refusal }));
    if (BROADCAST_NOW.has(msg.type)) this.broadcastState();
  }

  async onClose(conn: Connection<ConnState>) {
    const shipId = conn.state?.shipId;
    const remaining = [...this.getConnections<ConnState>()].filter((c) => c.id !== conn.id);
    if (shipId && !remaining.some((c) => c.state?.shipId === shipId)) {
      const ship = this.shipOf(conn);
      // An agent's lease keeps the ship online (plan 53); the stick lets go either way.
      if (ship) { if (!agentHolds(this, ship.id)) { ship.online = false; ship.lastSeen = this.state.t; } if (ship.pilot) setPilot(this.state, ship, false, 0, 0); }
    }
    if (remaining.length === 0 && !agentsAwake(this, Date.now())) await this.stopTicking();
  }

  shipOf(conn: Connection<ConnState>): Ship | undefined {
    const id = conn.state?.shipId;
    return id ? this.state.ships.find((s) => s.id === id) : undefined;
  }

  ownerOf(shipId: string): string | undefined {
    return Object.keys(this.owners).find((u) => this.owners[u] === shipId);
  }

  // The ship an account flies in this world. The first time, it claims an unowned ship already
  // named its handle (how a ship from before accounts passes to the account that takes its name) or spawns one.
  // After a handle change the account's ship is renamed here, on its next connect to each world.
  async shipFor(userId: string, handle: string): Promise<Ship> {
    let ship = this.owners[userId] ? this.state.ships.find((s) => s.id === this.owners[userId]) : undefined;
    if (!ship) {
      const named = findShip(this.state, handle);
      if (named && !this.ownerOf(named.id)) ship = named;
      ship ??= spawnShip(this.state, handle);
      this.owners[userId] = ship.id;
      await this.ctx.storage.put(OWNERS_KEY, this.owners);
    }
    if (ship.name !== handle) {
      const old = ship.name;
      ship.name = handle;
      log(this.state, `RENAMED: ${old} -> ${handle}`);
    }
    // Another account's ship still carrying this name (that account changed its handle and has
    // not been back) takes its owner's current handle now.
    for (const other of this.state.ships) {
      const owner = other.id !== ship.id && other.name === handle ? this.ownerOf(other.id) : undefined;
      if (!owner) continue;
      const theirs = await handleOf(this.env, owner).catch(() => null);
      if (theirs && theirs !== handle) { log(this.state, `RENAMED: ${other.name} -> ${theirs}`); other.name = theirs; }
    }
    refreshNames(this.state);
    return ship;
  }

  ensureTicking() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  async stopTicking() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.save();
    console.log(`[${this.name}] stored at t=${this.state.t.toFixed(1)}; ticking stopped`);
  }

  tick() {
    step(this.state, DT);
    if (++this.tickCount % BROADCAST_EVERY === 0) this.broadcastState();
    const now = Date.now();
    if (this.tickCount % IDLE_CHECK_EVERY === 0) {
      this.closeIdle(now);
      // Plan 53: with nobody connected the world ticks only while an agent's lease runs.
      if (!agentsAwake(this, now) && [...this.getConnections()].length === 0) void this.stopTicking();
    }
    if (now - this.lastSave > SAVE_MS) void this.save();
  }

  // Closing the last idle connection ends in onClose, which stops the tick loop and stores the world.
  closeIdle(now: number) {
    for (const c of this.getConnections<ConnState>()) {
      const last = c.state?.lastInput ?? 0;
      if (now - last > IDLE_MS) { console.log(`[${this.name}] idle: closing ${c.state?.name ?? c.id}`); c.close(IDLE_CODE, "idle"); }
    }
  }

  // The state as one viewer may see it: the world with only the ships canSee allows. The sim keeps
  // every ship, so docking, pads and orders treat hidden ships as before.
  stateFor(conn: Connection<ConnState>, owned = this.ownedIds()): WorldState {
    // A socket with no verified account (the sign-in gate's backdrop) sees the world but no ships.
    if (!conn.state?.userId) return { ...this.state, ships: [], surfaces: {} };
    const viewer = conn.state?.shipId, mates = viewer ? crewmatesOf(this.state, viewer) : new Set<string>();
    const ships = this.state.ships.filter((s) => canSee(viewer, s, owned.has(s.id), mates.has(s.id)));
    // Fog (plan 54): every ship's seen cells stay on the server; the viewer gets its crew's, merged,
    // for the surface its ship is on, as fog: { key, bits }.
    const surfaces = Object.fromEntries(Object.entries(this.state.surfaces).map(([k, s]) => [k, s.revealed ? { fields: s.fields, cleared: s.cleared, samples: s.samples } : s]));
    const ship = viewer ? this.state.ships.find((s) => s.id === viewer) : undefined, body = ship?.surface ? planetById(this.state, ship.surface) : undefined;
    const fog = ship && body ? (() => { const face = faceOf(ship, body), key = surfaceKey(body.id, face); return { key, bits: revealedFor(this.state, ship, key, layoutOf(this.state, body, face).side) }; })() : null;
    return { ...this.state, ships, surfaces, fog } as WorldState;
  }

  get worldStorage() { return this.ctx.storage; }
  // The ships accounts own, which canSee counts as signed in.
  ownedIds(): Set<string> { return new Set(Object.values(this.owners)); }
  // Whether a socket flies this ship now (plan 53: the agent leaves its online flag to the socket).
  connected(shipId: string): boolean { return [...this.getConnections<ConnState>()].some((c) => c.state?.shipId === shipId); }

  // A tool call from an agent over MCP, by RPC from the Worker after it verified the agent's OAuth token (plan 53).
  async agent(call: AgentCall) { return agentCall(this, call); }
  // The world chat for the agent, which has no socket: the player's name with the agent's mark; the relay's refusal comes back as the result.
  agentSay(shipId: string, text: string): string | null {
    let refusal: string | null = null;
    this.coop.say({ state: { shipId, via: VIA_AGENT }, send: (p: string) => { refusal = JSON.parse(p).text ?? null; } } as unknown as Connection<ConnState>, { type: "say", text });
    return refusal;
  }
  agentPing(shipId: string, kind: string, id: string): string | null {
    let refusal: string | null = null;
    this.coop.handle({ state: { shipId }, send: (p: string) => { refusal = JSON.parse(p).text ?? null; } } as unknown as Connection<ConnState>, { type: "mark", kind, id });
    return refusal;
  }

  // One payload per distinct set of visible ships (today everyone connected sees the same set, so one).
  broadcastState() {
    const owned = this.ownedIds(), payloads = new Map<string, string>();
    for (const conn of this.getConnections<ConnState>()) {
      // The fog is the viewer crew's (plan 54), so the payload is per viewer when it carries one.
      const state = this.stateFor(conn, owned), key = state.ships.map((s) => s.id).join(",") + (state.fog ? `|${conn.state?.shipId}` : "");
      let payload = payloads.get(key);
      if (!payload) { payload = JSON.stringify({ type: "tick", state }); payloads.set(key, payload); }
      conn.send(payload);
    }
  }

  async save() {
    this.state.savedAt = Date.now();
    this.lastSave = this.state.savedAt;
    await this.ctx.storage.put(STORAGE_KEY, this.state);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/") return Response.redirect(`${url.origin}/w/home`, 302);
    if (/^\/w\/[A-Za-z0-9_-]{1,32}$/.test(url.pathname)) return env.ASSETS.fetch(new Request(`${url.origin}/index.html`, request));
    const oauth = await handleOAuth(request, env);
    if (oauth) return oauth;
    const mcp = await handleMcp(request, env);
    if (mcp) return mcp;
    const api = await handleApi(request, env);
    if (api) return api;
    // A socket carries the account the session cookie verifies, as headers only the Worker sets.
    const routed = await routePartykitRequest(request, env, { onBeforeConnect: (req) => identifySocket(req, env), onBeforeRequest: (req) => stripIdentity(req) });
    return routed ?? env.ASSETS.fetch(request);
  },
};
