// One Durable Object per world. The sim ticks in memory while a signed-in player with a ship is
// connected or an agent's lease runs; the state is kept in DO storage through server/store.ts (one
// value for the world and one per surface), saved every few seconds and when the last player leaves. The world is loaded on the first
// connection that may play (or an agent's call), not when the object starts: on load the gap since
// the last save is fast-forwarded. Plan 64 (workstream B) sets who may hold a world open, what a
// message may be and what a failed save does; its rules are cited below by number.
import { routePartykitRequest, Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { createWorld, fastForward, findShip, spawnShip, setPilot, setDamping, upgradeState, NewerStateError, STATE_VERSION, step, log, DT, type WorldState, type Ship } from "../sim/index.js";
import { canSee } from "../sim/account.js";
import { crewmatesOf, refreshNames } from "../sim/access.js";
import { crewOf } from "../sim/crew.js";
import { planetById, faceOf, surfaceKey, layoutOf } from "../sim/world.js";
import { revealedFor } from "../sim/fog.js";
import { seenOres } from "../sim/names.js";
// The boundary a message crosses before the sim sees it, and the rule for a world's name (rules 2 and 3).
import { parseInbound, actChecked, validWorldName, BAD_MESSAGE, type Checked } from "../sim/inbound.js";
import { worldFromPath, worldPath } from "../sim/worldname.js";
import { CoopRelay } from "./coop.js";
import { DISCORD_FRAME_HOSTS, discordPage, handleDiscord, handleDiscordFonts, isDiscordLaunch, isDiscordWorld, readTicket } from "./discord.js";
import { handleApi, identifySocket, fromOwnOrigin, handleOf, settingsOf, sessionLive, cleanupAccounts, USER_HEADER, HANDLE_HEADER, SESSION_HEADER, type Env } from "./account.js";
// Agents over MCP (plan 53): the /mcp endpoint, and the world's side of a tool call.
import { handleMcp } from "./mcp.js";
// The OAuth 2.1 server agents sign in through (plan 53): metadata, register, authorize, token, revoke.
import { handleOAuth, cleanupOAuth } from "./oauth.js";
import { agentCall, agentsAwake, agentHolds, foldAgents, VIA_AGENT, type AgentCall } from "./agent-world.js";
// The debug console (issue #195): a line typed at the back-tick terminal, run by sim/console.ts.
import { runConsole, CONSOLE_LINE_MAX } from "../sim/console.js";
// Where the state is stored, and what a refused save does (rule 10).
import { loadWorld, WorldSaver } from "./store.js";

// A connection's identity: the account the Worker verified before routing here (userId, handle, and
// the session's id, read again while the socket is open), and after hello the ship it flies. at is
// when it connected. A socket without a verified account is the sign-in gate's: it is sent the
// backdrop once and nothing after, and nothing it sends counts as input (rule 1).
type ConnState = { name?: string; shipId?: string; userId?: string; handle?: string; sessionId?: string; at?: number };
// What the world keeps per connection in memory: when it last sent input, its message budget, when
// it was last told it is over budget, and when it last had its handle read again.
type Meter = { lastInput: number; tokens: number; at: number; warned: number; handleAt: number };
// Messages whose effect shows at once rather than at the next broadcast.
const BROADCAST_NOW = new Set(["land", "unstuck", "dock", "undock", "found", "extractor", "turn", "recolor", "pause", "recipe", "transfer", "jettison", "unloadall", "loadfor", "process", "access", "open", "rename", "trade", "job"]);

const TICK_MS = DT * 1000;
const BROADCAST_EVERY = 2;
const SAVE_MS = 5000;
// The tick steps by the wall-clock time that has passed (rule 11): a late callback steps up to this
// many times to catch up, and what is still owed after that is dropped and counted.
const MAX_CATCH_UP_STEPS = 5;
// A player's connection that sends no input (pings and poses do not count) for IDLE_MS is closed
// with IDLE_CODE, so a tab left open cannot keep the world ticking; the client shows a rejoin and
// does not reconnect on its own. A connection that never joined a ship is closed IDLE_MS after it opened.
const IDLE_MS = 10 * 60 * 1000, IDLE_CODE = 4000, IDLE_CHECK_MS = 12_500;
// Rule 4. Each connection's messages: a bucket of MSG_BURST, MSG_PER_S more each second (the client
// sends about 13 a second while flying by hand: 10 poses, 2 sticks, a ping). Over it a message is
// dropped unread and the connection is told once a second.
const MSG_BURST = 120, MSG_PER_S = 40, HANDLE_EVERY_MS = 5000;
// Each world's connections: players, the sign-in gate's sockets, and one account's own.
const MAX_PLAYER_CONNECTIONS = 64, MAX_GATE_CONNECTIONS = 32, MAX_PER_ACCOUNT = 4, FULL_CODE = 4002;
// Rule 7: every SESSION_CHECK_MS the sessions behind the open sockets are read again, and the
// sockets of one that has ended are closed with SIGNED_OUT_CODE.
const SESSION_CHECK_MS = 30_000, SIGNED_OUT_CODE = 4001;
// Rule 12: one structured log line a minute per ticking world.
const REPORT_MS = 60_000;
// A final save that was refused is tried again this often, this many times, while the object lives.
const SAVE_RETRIES = 6;
// Which account owns which ship in this world, by user id; kept beside the world, not in it, so
// user ids never go out in the state every client receives.
const OWNERS_KEY = "owners";
// Raising RESET_EPOCH wipes every world on its next start (a deploy restarts them all): the world,
// its owners, agents, chat and invites. Accounts and agents' OAuth grants live in D1 and are kept.
// Epoch 2: the ground start (plan 22): no hub, every ship a rover on the home planet.
// Epoch 3: face surfaces (plan 54): each surface is one face of its body, state v20.
// Epoch 4: plan 36 tech tree: Stone replaces Compound, new thruster tiers, ore placement.
// Epoch 5: the passes between faces closed and pads on a surface slid onto (plan 55).
// Epoch 6: the vehicle, menus and HUD round: ships rebuilt as vehicles.
// Epoch 7: crews as a record and research per crew (plans 57 and 56), state v23.
// Epoch 9: a fresh start for the next playtest.
const RESET_EPOCH = 9, EPOCH_KEY = "epoch";

export class World extends Server<Env> {
  static options = { hibernate: true };
  state!: WorldState;
  // The load in flight or done; null until a connection that may play, or an agent, asks for the world.
  loading: Promise<void> | null = null;
  timer: ReturnType<typeof setInterval> | null = null;
  retryTimer: ReturnType<typeof setTimeout> | null = null;
  // The tick's clock: when it last ran, the time it still owes the sim, and when the world last stood still.
  lastTick = 0;
  owed = 0;
  stoodAt = 0;
  sinceBroadcast = 0;
  lastSave = 0;
  lastIdleCheck = 0;
  lastSessionCheck = 0;
  lastReport = 0;
  // Counted for the minute's log line and reset by it.
  stats = { slowestTickMs: 0, droppedMs: 0, messages: 0, refused: 0, cheats: 0 };
  meters = new Map<string, Meter>();
  backdropJson: string | null = null;
  owners: Record<string, string> = {};
  // Pings, the chat and invites for the crew: server/coop.ts.
  coop = new CoopRelay({ state: () => this.state, storage: this.ctx.storage, changed: () => this.broadcastState(), connections: () => this.getConnections<ConnState>(), shipOf: (c) => this.shipOf(c as Connection<ConnState>) });
  // Rule 10: a refused save is logged with its size, told to the players as a log line, and retried.
  saver = new WorldSaver({ name: () => this.name, storage: this.ctx.storage, tell: (line) => { log(this.state, line); this.broadcastState(); } });

  // The world in memory: read once per life of the object, by the first caller that may play.
  ensureLoaded(): Promise<void> {
    this.loading ??= this.load().catch((e) => { this.loading = null; throw e; });
    return this.loading;
  }

  async load() {
    if ((await this.ctx.storage.get<number>(EPOCH_KEY)) !== RESET_EPOCH) {
      await this.ctx.storage.deleteAll();
      await this.ctx.storage.put(EPOCH_KEY, RESET_EPOCH);
      console.log(`[${this.name}] reset to epoch ${RESET_EPOCH}`);
    }
    this.owners = (await this.ctx.storage.get<Record<string, string>>(OWNERS_KEY)) ?? {};
    await this.coop.load();
    const stored = await loadWorld(this.ctx.storage);
    const now = Date.now();
    if (stored) {
      // A state newer than this code is refused (sim/migrate.ts): the world stays unloaded and
      // nothing is saved over it. Every connection that asks for it is told it is unavailable.
      try { upgradeState(stored); } catch (e) {
        if (e instanceof NewerStateError) console.error(JSON.stringify({ evt: "load-refused", world: this.name, v: e.v, reads: STATE_VERSION }));
        throw e;
      }
      this.state = stored;
      const lines = fastForward(this.state, (now - stored.savedAt) / 1000);
      if (lines.length) console.log(`[${this.name}] fast-forward: ${lines.join(" | ")}`);
    } else {
      this.state = createWorld(this.name, now);
    }
    // Plan 53, amended: the agent ships of before are folded into their players' ships, once.
    const folded = await foldAgents(this);
    if (folded.length) console.log(`[${this.name}] agent ships folded: ${folded.join(" | ")}`);
    this.stoodAt = now;
    await this.save();
  }

  // What the sign-in gate draws behind itself (rule 1): the world as it is generated, with no ship,
  // base, log line or seen cell of the world as played. It reads no storage and starts nothing.
  backdrop(): string {
    this.backdropJson ??= JSON.stringify({ type: "sync", state: { ...createWorld(this.name, 0), ships: [], surfaces: {} }, log: [] });
    return this.backdropJson;
  }

  meterOf(conn: Connection<ConnState>, now: number): Meter {
    let m = this.meters.get(conn.id);
    if (!m) this.meters.set(conn.id, (m = { lastInput: now, tokens: MSG_BURST, at: now, warned: 0, handleAt: 0 }));
    return m;
  }

  // Rule 4: the world's connection caps, checked before a socket is accepted. The gate's sockets
  // and the players' are counted apart, so a crowd at the gate never keeps a player out.
  // A plain GET gets the same answer and nothing else: a browser hides a refused upgrade's status,
  // so the client asks again by GET after a socket that never opened (client/net.js) and reads 503
  // for a full world. It returns before partyserver's own fetch, so it starts and loads nothing.
  async fetch(request: Request): Promise<Response> {
    const upgrade = (request.headers.get("upgrade") ?? "").toLowerCase() === "websocket";
    const signedIn = !!request.headers.get(USER_HEADER);
    let n = 0;
    for (const c of this.getConnections<ConnState>()) if (signedIn === !!c.state?.userId) n++;
    if (n >= (signedIn ? MAX_PLAYER_CONNECTIONS : MAX_GATE_CONNECTIONS)) return new Response("WORLD FULL", { status: 503, headers: { "content-type": "text/plain", "cache-control": "no-store", "retry-after": "30" } });
    if (!upgrade) return new Response("WEBSOCKET ONLY", { status: 426, headers: { "content-type": "text/plain", "cache-control": "no-store" } });
    return super.fetch(request);
  }

  async onConnect(conn: Connection<ConnState>, ctx: ConnectionContext) {
    const h = ctx.request.headers, userId = h.get(USER_HEADER) ?? undefined, handle = h.get(HANDLE_HEADER) ?? undefined, sessionId = h.get(SESSION_HEADER) ?? undefined;
    const now = Date.now(), others = [...this.getConnections<ConnState>()].filter((c) => c.id !== conn.id);
    conn.setState({ userId, handle, sessionId, at: now });
    // Rule 4: an account's sockets in one world; the oldest gives way.
    if (userId) {
      const same = others.filter((c) => c.state?.userId === userId).sort((a, b) => (a.state?.at ?? 0) - (b.state?.at ?? 0));
      for (const old of same.slice(0, Math.max(0, same.length + 1 - MAX_PER_ACCOUNT))) old.close(FULL_CODE, "too many tabs");
    }
    // No verified session, or one with no handle yet (so no ship): the backdrop, once.
    if (!userId || !handle) { conn.send(this.backdrop()); return; }
    try { await this.ensureLoaded(); } catch (e) { console.error(`[${this.name}] load failed`, e); conn.close(1011, "world unavailable"); return; }
    conn.send(JSON.stringify({ type: "sync", state: this.stateFor(conn), log: this.state.log }));
  }

  // Rule 3: the handler never throws on input. A frame is budgeted, then checked for size and parsed,
  // then each field's type is checked (sim/inbound.ts), and only then does anything read it.
  async onMessage(conn: Connection<ConnState>, raw: WSMessage) {
    const error = (text: string) => conn.send(JSON.stringify({ type: "error", text }));
    try {
      const now = Date.now(), meter = this.meterOf(conn, now);
      meter.tokens = Math.min(MSG_BURST, meter.tokens + ((now - meter.at) / 1000) * MSG_PER_S); meter.at = now;
      if (meter.tokens < 1) {
        this.stats.refused++;
        if (now - meter.warned >= 1000) { meter.warned = now; error("TOO MANY MESSAGES: SLOW DOWN"); }
        return;
      }
      meter.tokens -= 1;
      const msg = parseInbound(raw);
      if (!msg) { this.stats.refused++; return error(BAD_MESSAGE); }
      this.stats.messages++;
      await this.handle(conn, msg, meter, now, error);
    } catch (e) {
      console.error(`[${this.name}] message handler`, e);
      try { error(BAD_MESSAGE); } catch { /* the socket is gone */ }
    }
  }

  async handle(conn: Connection<ConnState>, msg: Checked, meter: Meter, now: number, error: (text: string) => void) {
    const cs = conn.state ?? {};
    // A connection that never joined a ship is closed IDLE_MS after it opened, whatever it sends.
    if (!cs.shipId && now - (cs.at ?? now) > IDLE_MS) { conn.close(IDLE_CODE, "idle"); return; }
    // The pong echoes the client's send time, from which it measures its round trip (docs/netcode.md).
    if (msg.type === "ping") { if (typeof msg.c === "number") conn.send(JSON.stringify({ type: "pong", c: msg.c })); return; }
    // No guests: a socket without a verified session joins no ship, loads no world and starts no tick.
    if (!cs.userId) { if (msg.type === "hello") error("SIGN IN TO PLAY"); return; }
    if (msg.type === "hello") {
      // Accepted once per connection (rule 4): a repeat is answered from memory, with no read and no broadcast.
      if (cs.shipId) { await this.ensureLoaded(); this.ensureTicking(); conn.send(JSON.stringify({ type: "you", ship: cs.shipId, log: this.state.log })); return; }
      // Signed in: the handle is the ship's name and a typed name is ignored.
      if (!cs.handle) return error("CHOOSE A HANDLE IN SETTINGS");
      if (cs.sessionId && !(await sessionLive(this.env, cs.sessionId).catch(() => true))) { conn.close(SIGNED_OUT_CODE, "signed out"); return; }
      await this.ensureLoaded();
      const ship = await this.shipFor(cs.userId, cs.handle);
      const settings = await settingsOf(this.env, cs.userId).catch(() => null);
      if (settings) setDamping(ship, settings.damping);
      conn.setState({ ...cs, name: ship.name, shipId: ship.id });
      meter.lastInput = now;
      ship.online = true;
      this.ensureTicking();
      conn.send(JSON.stringify({ type: "you", ship: ship.id, log: this.state.log }));
      this.coop.onConnect(conn);
      this.broadcastState();
      return;
    }
    // Everything below is a player's: a connection with a ship.
    if (!cs.shipId) return;
    await this.ensureLoaded();
    this.ensureTicking();
    // A pose is the client reporting where its ship is (docs/netcode.md), not input: it does not keep an idle socket in.
    if (msg.type !== "pose") meter.lastInput = now;
    // After the account's handle changes (renaming your ship), the socket's handle is read again and
    // the ship takes it at once, without a reconnect. One read every HANDLE_EVERY_MS a connection.
    if (msg.type === "handle") {
      if (now - meter.handleAt < HANDLE_EVERY_MS) return;
      meter.handleAt = now;
      const handle = await handleOf(this.env, cs.userId).catch(() => null);
      if (!handle) return;
      const ship = await this.shipFor(cs.userId, handle);
      conn.setState({ ...(conn.state ?? {}), handle, name: ship.name });
      this.broadcastState();
      return;
    }
    if (this.coop.handle(conn, msg)) return;
    const ship = this.shipOf(conn);
    if (!ship) return;
    // A console line: the output goes back to this socket only. A cheat that runs is told to everyone
    // else at once (cheatUsed) and its log line goes out with the broadcast. CONSOLE_CHEATS=off
    // (wrangler.jsonc) keeps the cheats out of a world.
    if (msg.type === "console") {
      const line = typeof msg.line === "string" ? msg.line.slice(0, CONSOLE_LINE_MAX) : "";
      const owned = this.ownedIds(), mates = crewmatesOf(this.state, ship.id);
      const r = runConsole(this.state, ship, line, { cheats: this.env.CONSOLE_CHEATS !== "off", sees: (o) => canSee(ship.id, o, owned.has(o.id), mates.has(o.id)), say: (t) => this.agentSay(ship.id, t), ping: (kind, id) => this.agentPing(ship.id, kind, id) });
      conn.send(JSON.stringify({ type: "console", ok: r.ok, lines: r.lines }));
      if (r.cheat) this.cheatUsed(ship, r.cheat, false);
      if (r.changed || r.cheat) this.broadcastState();
      return;
    }
    // The refusal is the validator's reason, the same string the client's bar greys its action with (plan 44).
    const refusal = actChecked(this.state, ship, msg);
    if (refusal) error(refusal);
    if (BROADCAST_NOW.has(msg.type)) this.broadcastState();
  }

  async onClose(conn: Connection<ConnState>) {
    this.meters.delete(conn.id);
    const shipId = conn.state?.shipId;
    // A connection that never joined a ship changes nothing by leaving.
    if (!shipId) return;
    await this.ensureLoaded();
    const remaining = [...this.getConnections<ConnState>()].filter((c) => c.id !== conn.id && c.state?.shipId);
    if (!remaining.some((c) => c.state?.shipId === shipId)) {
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

  // Starts the tick loop, for a player with a ship or an agent's lease and nobody else (rule 1). The
  // time the world stood loaded with nobody playing is fast-forwarded first, as on a start.
  ensureTicking() {
    if (this.timer) return;
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    const now = Date.now(), stood = (now - this.stoodAt) / 1000;
    if (stood > 1) fastForward(this.state, stood);
    this.lastTick = now; this.owed = 0; this.lastSave = now; this.lastIdleCheck = now; this.lastSessionCheck = now; this.lastReport = now;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    console.log(`[${this.name}] ticking from t=${this.state.t.toFixed(1)}`);
  }

  async stopTicking() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stoodAt = Date.now();
    this.report(this.stoodAt);
    if (await this.save()) console.log(`[${this.name}] stored at t=${this.state.t.toFixed(1)}; ticking stopped`);
    else this.retrySave(SAVE_RETRIES);
  }

  // The last save of a stopped world was refused: it is tried again while the object lives.
  retrySave(left: number) {
    if (this.timer || this.retryTimer || left <= 0) return;
    this.retryTimer = setTimeout(async () => {
      this.retryTimer = null;
      if (this.timer) return;
      if (await this.save()) console.log(`[${this.name}] stored at t=${this.state.t.toFixed(1)} on a retry`);
      else this.retrySave(left - 1);
    }, SAVE_MS);
  }

  // Rule 11: the sim steps by the wall-clock time since the last callback, at most
  // MAX_CATCH_UP_STEPS steps at once, so a late timer does not slow the world's clock.
  tick() {
    const now = Date.now(), gap = now - this.lastTick;
    this.lastTick = now;
    this.stats.slowestTickMs = Math.max(this.stats.slowestTickMs, gap);
    this.owed += gap;
    let steps = Math.floor(this.owed / TICK_MS);
    this.owed -= steps * TICK_MS;
    if (steps > MAX_CATCH_UP_STEPS) { this.stats.droppedMs += (steps - MAX_CATCH_UP_STEPS) * TICK_MS; steps = MAX_CATCH_UP_STEPS; }
    try {
      for (let i = 0; i < steps; i++) step(this.state, DT);
    } catch (e) {
      console.error(`[${this.name}] step threw`, e);
    }
    this.sinceBroadcast += steps;
    if (this.sinceBroadcast >= BROADCAST_EVERY) { this.sinceBroadcast = 0; this.broadcastState(); }
    if (now - this.lastIdleCheck >= IDLE_CHECK_MS) {
      this.lastIdleCheck = now;
      this.closeIdle(now);
      // Plan 53: with no player connected the world ticks only while an agent's lease runs.
      if (!agentsAwake(this, now) && ![...this.getConnections<ConnState>()].some((c) => c.state?.shipId)) void this.stopTicking();
    }
    if (now - this.lastSessionCheck >= SESSION_CHECK_MS) { this.lastSessionCheck = now; void this.closeSignedOut(); }
    if (now - this.lastSave > SAVE_MS) void this.save();
    if (now - this.lastReport >= REPORT_MS) this.report(now);
  }

  // Closing the last idle player ends in onClose, which stops the tick loop and stores the world.
  closeIdle(now: number) {
    for (const c of this.getConnections<ConnState>()) {
      const last = c.state?.shipId ? (this.meters.get(c.id)?.lastInput ?? now) : (c.state?.at ?? now);
      if (now - last > IDLE_MS) { console.log(`[${this.name}] idle: closing ${c.state?.name ?? c.id}`); c.close(IDLE_CODE, "idle"); }
    }
  }

  // Rule 7: a session that was signed out, deleted or ran out closes its sockets. A read that fails
  // closes nothing.
  async closeSignedOut() {
    const bySession = new Map<string, Connection<ConnState>[]>();
    for (const c of this.getConnections<ConnState>()) if (c.state?.sessionId) bySession.set(c.state.sessionId, [...(bySession.get(c.state.sessionId) ?? []), c]);
    for (const [sessionId, conns] of bySession) {
      const live = await sessionLive(this.env, sessionId).catch(() => true);
      if (live) continue;
      console.log(`[${this.name}] session ended: closing ${conns[0].state?.name ?? conns[0].id}`);
      for (const c of conns) c.close(SIGNED_OUT_CODE, "signed out");
    }
  }

  // Rule 12: the minute's line for this world, as JSON for the log search: what the last save
  // wrote, who is connected, the longest gap between two ticks, and what was handled and refused.
  report(now: number) {
    this.lastReport = now;
    const conns = [...this.getConnections<ConnState>()], s = this.stats;
    console.log(JSON.stringify({
      evt: "world", world: this.name, t: Math.round(this.state.t), stored_bytes: this.saver.bytes, largest_value_bytes: this.saver.largest, connections: conns.length, players: conns.filter((c) => c.state?.shipId).length,
      ships: this.state.ships.length, slowest_tick_ms: s.slowestTickMs, dropped_ms: s.droppedMs, messages: s.messages, refused: s.refused, cheats: s.cheats, saves_failed: this.saver.failed, save_failing: this.saver.failing,
    }));
    this.stats = { slowestTickMs: 0, droppedMs: 0, messages: 0, refused: 0, cheats: 0 };
  }

  // The state as one viewer may see it: the world with only the ships canSee allows. The sim keeps
  // every ship, so docking, pads and orders treat hidden ships as before.
  stateFor(conn: Connection<ConnState>, owned = this.ownedIds()): WorldState {
    const viewer = conn.state?.shipId, mates = viewer ? crewmatesOf(this.state, viewer) : new Set<string>();
    const ships = this.state.ships.filter((s) => canSee(viewer, s, owned.has(s.id), mates.has(s.id)));
    // Fog (plan 54): every ship's seen cells stay on the server; the viewer gets its crew's, merged,
    // for the surface its ship is on, as fog: { key, bits }.
    // Scans (plan 47 as amended 2026-11-15): the viewer gets its own crew's (or ship's) list only.
    const who = viewer ? (crewOf(this.state, viewer)?.id ?? viewer) : null;
    const surfaces = Object.fromEntries(Object.entries(this.state.surfaces).map(([k, s]) => [k, s.revealed || s.scans ? { fields: s.fields, cleared: s.cleared, samples: s.samples, ...(who && s.scans?.[who] ? { scans: { [who]: s.scans[who] } } : {}) } : s]));
    const ship = viewer ? this.state.ships.find((s) => s.id === viewer) : undefined, body = ship?.surface ? planetById(this.state, ship.surface) : undefined;
    const fog = ship && body ? (() => { const face = faceOf(ship, body), key = surfaceKey(body.id, face); return { key, bits: revealedFor(this.state, ship, key, layoutOf(this.state, body, face).side) }; })() : null;
    return { ...this.state, ships, surfaces, fog, ...(ship ? { heard: this.heardFor(ship) } : {}) } as WorldState;
  }
  // The ores whose fields the viewer's crew has seen on any face (plan 71, sim/names.ts seenOres): the fog stays on
  // the server, so the client is told which names it has heard. Worked out per crew at most once every two seconds.
  private heardAt = new Map<string, { at: number; ores: string[] }>();
  heardFor(ship: Ship): string[] {
    const who = crewOf(this.state, ship.id)?.id ?? ship.id, now = Date.now(), had = this.heardAt.get(who);
    if (had && now - had.at < 2000) return had.ores;
    const ores = seenOres(this.state, ship);
    this.heardAt.set(who, { at: now, ores });
    return ores;
  }

  get worldStorage() { return this.ctx.storage; }
  // The ships accounts own, which canSee counts as signed in.
  ownedIds(): Set<string> { return new Set(Object.values(this.owners)); }
  // Whether a socket flies this ship now (plan 53: the agent leaves its online flag to the socket).
  connected(shipId: string): boolean { return [...this.getConnections<ConnState>()].some((c) => c.state?.shipId === shipId); }

  // Cheats are on while the game is in development (plan 64, decision 1), so each one that runs, a
  // player's at the console or an agent's through its console tool, is told: a message to every other
  // player in the world, which the client toasts (the log line in the state reaches them too), and
  // one JSON line in the operator's log, counted in the minute's line.
  cheatUsed(ship: Ship, text: string, agent: boolean) {
    this.stats.cheats++;
    console.log(JSON.stringify({ evt: "cheat", world: this.name, by: ship.name, agent, line: text }));
    const payload = JSON.stringify({ type: "cheat", by: ship.name, text });
    for (const c of this.getConnections<ConnState>()) if (c.state?.shipId && c.state.shipId !== ship.id) c.send(payload);
  }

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

  // To every connection flying a ship, and no other (rule 1). A payload is shared by the viewers
  // who see the same ships and carry no fog; a viewer on a surface gets its own, since the fog is its crew's.
  broadcastState() {
    const owned = this.ownedIds(), payloads = new Map<string, string>();
    for (const conn of this.getConnections<ConnState>()) {
      if (!conn.state?.shipId) continue;
      // The fog is the viewer crew's (plan 54), so the payload is per viewer when it carries one.
      const state = this.stateFor(conn, owned), key = state.ships.map((s) => s.id).join(",") + (state.fog ? `|${conn.state?.shipId}` : "");
      let payload = payloads.get(key);
      if (!payload) { payload = JSON.stringify({ type: "tick", state }); payloads.set(key, payload); }
      conn.send(payload);
    }
  }

  // Never throws: a refused save is the saver's to log, tell and count (server/store.ts), and the
  // next interval tries again.
  async save(): Promise<boolean> {
    this.lastSave = Date.now();
    return this.saver.save(this.state);
  }
}

// ---- the Worker ----

// Rule 5: no request body over this is read, on any route.
const MAX_BODY_BYTES = 64 * 1024;
const tooLarge = () => new Response(JSON.stringify({ error: "body too large" }), { status: 413, headers: { "content-type": "application/json", "cache-control": "no-store" } });
// The request with its body read up to the cap, or the 413.
async function capBody(request: Request): Promise<Request | Response> {
  if (request.method === "GET" || request.method === "HEAD" || !request.body) return request;
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return tooLarge();
  const reader = request.body.getReader(), chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) { await reader.cancel().catch(() => null); return tooLarge(); }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { body.set(c, at); at += c.byteLength; }
  return new Request(request.url, { method: request.method, headers: request.headers, body, redirect: "manual" });
}

// Rule 8: what the game's pages and files carry. The page loads its own scripts, Google's and
// Apple's sign-in buttons, and fonts from Google Fonts; it styles inline; the
// feedback sheet (client/feedback.js) sends to Artifact's relay; nothing may frame it.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com https://appleid.cdn-apple.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob:",
  "connect-src 'self' ws: wss: data: blob: https://accounts.google.com https://appleid.apple.com https://fonts.googleapis.com https://fonts.gstatic.com https://feedback.artifact.com",
  "frame-src https://accounts.google.com https://appleid.apple.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://appleid.apple.com",
  "frame-ancestors 'none'",
].join("; ");
const PAGE_HEADERS: Record<string, string> = { "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY" };
function withPageHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(PAGE_HEADERS)) out.headers.set(k, v);
  return out;
}

// A Discord launch's page: the same headers, except that Discord may frame it.
function withDiscordHeaders(res: Response, env: Env): Response {
  const out = withPageHeaders(res);
  out.headers.delete("x-frame-options");
  out.headers.set("content-security-policy", CSP.replace("frame-ancestors 'none'", `frame-ancestors ${[...DISCORD_FRAME_HOSTS, ...(env.DISCORD_API ? [new URL(env.DISCORD_API).origin] : [])].join(" ")}`));
  return out;
}

// Rule 6: what has run out is deleted: sign-in codes, sessions, OAuth codes and tokens, client
// registrations nobody used, closed limit windows. Run by the cron trigger and by the admin route.
async function cleanup(env: Env) {
  const done = { ...(await cleanupAccounts(env)), ...(await cleanupOAuth(env)) };
  console.log(JSON.stringify({ evt: "cleanup", ...done }));
  return done;
}

// The socket route, /parties/world/<name>. Rule 2: the name is checked as on every other route.
// Rule 8: only an upgrade from the game's own Origin is passed on.
async function handleSocket(request: Request, env: Env, url: URL): Promise<Response> {
  const text = (body: string, status: number) => new Response(body, { status, headers: { "content-type": "text/plain", "cache-control": "no-store" } });
  const m = /^\/parties\/world\/([^/]+)$/.exec(url.pathname);
  let name = "";
  try { name = m ? decodeURIComponent(m[1]) : ""; } catch { name = ""; }
  if (!validWorldName(name)) return text("NO SUCH WORLD", 404);
  const upgrade = (request.headers.get("upgrade") ?? "").toLowerCase() === "websocket";
  // Anything but an upgrade or a plain read is refused here. A read is the client's question after
  // a socket that never opened: the world answers it 503 when it is full and 426 otherwise.
  if (!upgrade && request.method !== "GET") return text("WEBSOCKET ONLY", 426);
  // A Discord world takes only the players Discord vouched for, by ticket (server/discord.ts). The page's
  // origin is Discord's proxy, and the ticket is no cookie another site could borrow, so Origin isn't asked.
  const discord = isDiscordWorld(name);
  if (discord && (await readTicket(env.BETTER_AUTH_SECRET, url.searchParams.get("ticket")))?.world !== name) return text("OPENS ONLY INSIDE DISCORD", 403);
  // A browser sends no Origin with a same-origin GET, so the read is refused only when it names another.
  if (!discord && (upgrade ? !fromOwnOrigin(request, env) : !!request.headers.get("origin") && !fromOwnOrigin(request, env))) return text("FORBIDDEN ORIGIN", 403);
  // The socket carries the account the session cookie verifies, as headers only the Worker sets.
  const identify = (req: Request) => identifySocket(req, env);
  const routed = await routePartykitRequest(request, env, { onBeforeConnect: identify, onBeforeRequest: identify });
  return routed ?? text("NO SUCH WORLD", 404);
}

export default {
  async fetch(incoming: Request, env: Env): Promise<Response> {
    const url = new URL(incoming.url);
    // The game's domain until December 2026. 308 keeps the method and body.
    if (url.hostname === "exospace.fyi" || url.hostname === "www.exospace.fyi") return Response.redirect(`https://hypercube.fyi${url.pathname}${url.search}`, 308);
    if (env.DISCORD_CLIENT_ID && isDiscordLaunch(url)) return withDiscordHeaders(await discordPage(await env.ASSETS.fetch(new Request(`${url.origin}/index.html`))), env);
    if (url.pathname === "/") return Response.redirect(`${url.origin}/w/home`, 302);
    if (url.pathname.startsWith("/parties/")) return handleSocket(incoming, env, url);
    const request = await capBody(incoming);
    if (request instanceof Response) return request;
    if (url.pathname.startsWith("/w/")) {
      const segment = url.pathname.slice(3);
      if (!validWorldName(segment)) return new Response("NO SUCH WORLD", { status: 404, headers: { "content-type": "text/plain", ...PAGE_HEADERS } });
      // Plan 70: a join code's URL is /w/<title>-<code>, the title its home star's; any other title, or none, goes to that one.
      const canonical = worldPath(worldFromPath(segment));
      if (canonical !== segment) return Response.redirect(`${url.origin}/w/${canonical}${url.search}`, 302);
      return withPageHeaders(await env.ASSETS.fetch(new Request(`${url.origin}/index.html`, request)));
    }
    const oauth = await handleOAuth(request, env);
    if (oauth) return oauth;
    const mcp = await handleMcp(request, env);
    if (mcp) return mcp;
    if (url.pathname === "/api/admin/cleanup" && request.method === "POST") {
      if (!env.ADMIN_SECRET || request.headers.get("authorization") !== `Bearer ${env.ADMIN_SECRET}`) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify(await cleanup(env)), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }
    const discord = (await handleDiscord(request, env)) ?? (await handleDiscordFonts(request, env));
    if (discord) return discord;
    const api = await handleApi(request, env);
    if (api) return api;
    return withPageHeaders(await env.ASSETS.fetch(request));
  },
  // The cron trigger (wrangler.jsonc, triggers): the cleanup, once a day.
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(cleanup(env));
  },
};
