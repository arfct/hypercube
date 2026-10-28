// One Durable Object per world. The sim ticks in memory while anyone is connected; the state is
// one JSON document in DO storage, saved every few seconds and when the last socket closes.
// On start (first connect, or a wake after eviction) the gap since the last save is fast-forwarded.
import { routePartykitRequest, Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { createWorld, fastForward, findShip, spawnShip, giveOrder, setPilot, setDamping, setLanded, setMode, sendFigure, found, placePiece, removePiece, weldPiece, turnPiece, upgradeState, step, DT, type WorldState, type ClientOrder, type ClientPiece } from "../sim/index.js";

type Env = { World: DurableObjectNamespace; ASSETS: Fetcher };
type ConnState = { name?: string; lastInput?: number };
type Inbound =
  | { type: "hello"; name: string }
  | { type: "order"; kind: ClientOrder["kind"]; target?: string; field?: number }
  | { type: "pilot"; on: boolean; turn?: number; thrust?: number; aim?: number | null; scoop?: boolean; damping?: boolean }
  | { type: "land"; on: boolean }
  | { type: "mode"; mode: string }
  | { type: "figure"; field: number }
  | { type: "found" }
  | { type: "place"; structure: string; piece: ClientPiece }
  | { type: "remove"; structure: string; id: string; delay?: number }
  | { type: "weld"; structure: string; id: string }
  | { type: "turn"; structure: string; id: string; quarters: number }
  | { type: "ping" };

const TICK_MS = DT * 1000;
const BROADCAST_EVERY = 2;
const SAVE_MS = 5000;
const STORAGE_KEY = "world";
// A connection that sends no input (pings do not count) for IDLE_MS is closed with IDLE_CODE, so a
// tab left open cannot keep the world ticking; the client shows a rejoin and does not reconnect on its own.
const IDLE_MS = 10 * 60 * 1000, IDLE_CODE = 4000, IDLE_CHECK_EVERY = 250;
const NAME_RE = /^[A-Za-z0-9 _-]{1,16}$/;

export class World extends Server<Env> {
  static options = { hibernate: true };
  state!: WorldState;
  timer: ReturnType<typeof setInterval> | null = null;
  tickCount = 0;
  lastSave = 0;

  async onStart() {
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
    await this.save();
  }

  async onConnect(conn: Connection<ConnState>, _ctx: ConnectionContext) {
    this.ensureTicking();
    conn.setState({ ...(conn.state ?? {}), lastInput: Date.now() });
    conn.send(JSON.stringify({ type: "sync", state: this.state, log: this.state.log }));
  }

  async onMessage(conn: Connection<ConnState>, raw: WSMessage) {
    if (typeof raw !== "string") return;
    let msg: Inbound;
    try { msg = JSON.parse(raw); } catch { return; }
    this.ensureTicking();
    if (msg.type !== "ping") conn.setState({ ...(conn.state ?? {}), lastInput: Date.now() });
    if (msg.type === "hello") {
      if (!NAME_RE.test(msg.name)) return conn.send(JSON.stringify({ type: "error", text: "NAME: 1 TO 16 LETTERS, DIGITS, SPACE, - OR _" }));
      const name = msg.name.trim().toUpperCase();
      conn.setState({ name, lastInput: Date.now() });
      const ship = findShip(this.state, name) ?? spawnShip(this.state, name);
      ship.online = true;
      conn.send(JSON.stringify({ type: "you", ship: ship.id, log: this.state.log }));
      this.broadcastState();
      return;
    }
    const name = conn.state?.name;
    const ship = name ? findShip(this.state, name) : undefined;
    if (!ship) return;
    const refuse = (text: string | null) => { if (text) conn.send(JSON.stringify({ type: "error", text })); };
    const idOf = (s: unknown) => (typeof s === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : "");
    if (msg.type === "order") {
      refuse(giveOrder(this.state, ship, { kind: msg.kind, target: msg.target, field: msg.field }));
    } else if (msg.type === "pilot") {
      if (typeof msg.damping === "boolean") setDamping(ship, msg.damping);
      setPilot(this.state, ship, !!msg.on, Number(msg.turn) || 0, Number(msg.thrust) || 0, typeof msg.aim === "number" ? msg.aim : null, !!msg.scoop);
    } else if (msg.type === "land") {
      refuse(setLanded(this.state, ship, !!msg.on));
      this.broadcastState();
    } else if (msg.type === "mode") {
      refuse(setMode(ship, String(msg.mode)));
    } else if (msg.type === "figure") {
      refuse(sendFigure(this.state, ship, Number(msg.field)));
    } else if (msg.type === "found") {
      refuse(found(this.state, ship));
      this.broadcastState();
    } else if (msg.type === "place") {
      refuse(placePiece(this.state, ship, idOf(msg.structure), msg.piece));
    } else if (msg.type === "remove") {
      refuse(removePiece(this.state, ship, idOf(msg.structure), idOf(msg.id), Number(msg.delay) || 0));
    } else if (msg.type === "weld") {
      refuse(weldPiece(this.state, ship, idOf(msg.structure), idOf(msg.id)));
    } else if (msg.type === "turn") {
      refuse(turnPiece(this.state, ship, idOf(msg.structure), idOf(msg.id), Number(msg.quarters) || 1));
      this.broadcastState();
    }
  }

  async onClose(conn: Connection<ConnState>) {
    const name = conn.state?.name;
    const remaining = [...this.getConnections<ConnState>()].filter((c) => c.id !== conn.id);
    if (name && !remaining.some((c) => c.state?.name === name)) {
      const ship = findShip(this.state, name);
      if (ship) { ship.online = false; ship.lastSeen = this.state.t; if (ship.pilot) setPilot(this.state, ship, false, 0, 0); }
    }
    if (remaining.length === 0) await this.stopTicking();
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
    if (this.tickCount % IDLE_CHECK_EVERY === 0) this.closeIdle(now);
    if (now - this.lastSave > SAVE_MS) void this.save();
  }

  // Closing the last idle connection ends in onClose, which stops the tick loop and stores the world.
  closeIdle(now: number) {
    for (const c of this.getConnections<ConnState>()) {
      const last = c.state?.lastInput ?? 0;
      if (now - last > IDLE_MS) { console.log(`[${this.name}] idle: closing ${c.state?.name ?? c.id}`); c.close(IDLE_CODE, "idle"); }
    }
  }

  broadcastState() {
    this.broadcast(JSON.stringify({ type: "tick", state: this.state }));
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
    return (await routePartykitRequest(request, env)) ?? env.ASSETS.fetch(request);
  },
};
