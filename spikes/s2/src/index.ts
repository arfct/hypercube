import { routePartykitRequest, Server, type Connection } from "partyserver";
import { initial, tick, fastForward, clone, summary } from "./sim.mjs";

type Env = {
  WorldA: DurableObjectNamespace;
  WorldB: DurableObjectNamespace;
};

type Meta = {
  wakes: number;
  lastWake: string | null;
  alarms: number;
  intervalTicks: number;
  alarmTicks: number;
  elapsedHandled: number;
  maxCatchUp: number;
  sleptAt: number | null;
  stopped: boolean;
  lastFastForward: null | { elapsed: number; logLines: number; at: string };
};

const freshMeta = (): Meta => ({
  wakes: 0,
  lastWake: null,
  alarms: 0,
  intervalTicks: 0,
  alarmTicks: 0,
  elapsedHandled: 0,
  maxCatchUp: 0,
  sleptAt: null,
  stopped: false,
  lastFastForward: null,
});

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value, null, 1), { status, headers: { "content-type": "application/json" } });

// Shared plumbing: state and meta in storage, a reset route, a status route,
// a tick-replay benchmark. Subclasses decide when to tick and how to wake.
abstract class ToyWorld extends Server<Env> {
  abstract readonly variant: "A" | "B";
  state: any = null;
  meta: Meta = freshMeta();
  interval: ReturnType<typeof setInterval> | null = null;

  async onStart() {
    this.state = (await this.ctx.storage.get("state")) ?? initial(Date.now());
    this.meta = { ...freshMeta(), ...((await this.ctx.storage.get("meta")) as Meta | undefined) };
    this.meta.wakes += 1;
    this.meta.lastWake = new Date().toISOString();
    await this.persist();
    await this.afterStart();
  }

  async afterStart() {}

  async persist() {
    await this.ctx.storage.put({ state: this.state, meta: this.meta });
  }

  liveConnections(except?: string) {
    let n = 0;
    for (const c of this.getConnections()) if (c.id !== except) n += 1;
    return n;
  }

  // Ticks until sim time matches whole seconds since the epoch, so a late
  // timer catches up instead of drifting from the wall clock.
  catchUp(): number {
    const due = Math.floor((Date.now() - this.state.epochMs) / 1000);
    let n = 0;
    while (this.state.t < due) {
      tick(this.state);
      n += 1;
    }
    if (n > this.meta.maxCatchUp) this.meta.maxCatchUp = n;
    return n;
  }

  startInterval() {
    if (this.interval) return;
    this.interval = setInterval(() => {
      const n = this.catchUp();
      this.meta.intervalTicks += n;
      this.meta.elapsedHandled += n;
      if (n) {
        this.broadcast(JSON.stringify({ type: "tick", ...summary(this.state) }));
        void this.persist();
      }
    }, 1000);
  }

  stopInterval() {
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }

  status(extra: Record<string, unknown> = {}) {
    return {
      world: this.variant,
      name: this.name,
      now: new Date().toISOString(),
      ticks: this.state.t,
      simTime: this.state.t,
      epoch: new Date(this.state.epochMs).toISOString(),
      wallSinceEpoch: (Date.now() - this.state.epochMs) / 1000,
      lastWake: this.meta.lastWake,
      wakes: this.meta.wakes,
      alarms: this.meta.alarms,
      alarmTicks: this.meta.alarmTicks,
      intervalTicks: this.meta.intervalTicks,
      elapsedHandled: this.meta.elapsedHandled,
      maxCatchUp: this.meta.maxCatchUp,
      connections: this.liveConnections(),
      sleptAt: this.meta.sleptAt ? new Date(this.meta.sleptAt).toISOString() : null,
      stopped: this.meta.stopped,
      lastFastForward: this.meta.lastFastForward,
      state: summary(this.state),
      log: this.state.log,
      ...extra,
    };
  }

  async onRequest(request: Request) {
    const url = new URL(request.url);
    const route = url.pathname.split("/").slice(4).join("/");
    if (route === "status") return json(this.status(await this.statusExtra()));
    if (route === "reset" && request.method === "POST") {
      const epoch = Number(url.searchParams.get("epoch")) || Date.now();
      this.state = initial(epoch);
      this.meta = { ...freshMeta(), wakes: this.meta.wakes, lastWake: this.meta.lastWake };
      await this.persist();
      await this.afterReset();
      return json(this.status());
    }
    if (route === "stop" && request.method === "POST") {
      this.meta.stopped = true;
      await this.ctx.storage.deleteAlarm();
      await this.persist();
      return json(this.status());
    }
    if (route === "bench") {
      const ticks = Math.min(Number(url.searchParams.get("ticks")) || 100000, 5_000_000);
      const copy = clone(this.state);
      const started = Date.now();
      for (let i = 0; i < ticks; i++) tick(copy);
      return json({ ticks, serverMs: Date.now() - started, t: copy.t, ship: [copy.ship.x, copy.ship.y] });
    }
    return new Response("status | reset | stop | bench", { status: 404 });
  }

  async statusExtra(): Promise<Record<string, unknown>> {
    return {};
  }

  async afterReset() {}
}

// Variant A: never hibernates. An alarm ticks every second while nobody is
// connected; an interval ticks while a socket is open.
export class WorldA extends ToyWorld {
  readonly variant = "A" as const;

  async afterStart() {
    if (this.liveConnections() === 0) await this.ensureAlarm();
  }

  async afterReset() {
    await this.ensureAlarm();
  }

  async ensureAlarm() {
    if (this.meta.stopped) return;
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 1000);
  }

  async onAlarm() {
    this.meta.alarms += 1;
    const n = this.catchUp();
    this.meta.alarmTicks += n;
    this.meta.elapsedHandled += n;
    await this.persist();
    if (this.liveConnections() === 0 && !this.meta.stopped) await this.ctx.storage.setAlarm(Date.now() + 1000);
  }

  async onConnect(connection: Connection) {
    await this.ctx.storage.deleteAlarm();
    const n = this.catchUp();
    this.meta.elapsedHandled += n;
    await this.persist();
    this.startInterval();
    connection.send(JSON.stringify({ type: "hello", caughtUp: n, ...this.status() }));
  }

  async onClose(connection: Connection) {
    if (this.liveConnections(connection.id) > 0) return;
    this.stopInterval();
    await this.ensureAlarm();
  }

  async onMessage(connection: Connection, message: string | ArrayBuffer) {
    if (message === "status") connection.send(JSON.stringify({ type: "status", ...this.status() }));
  }
}

// Variant B: hibernates. Ticks only while a socket is open. On the last
// disconnect it stores the state and the time; on the next connect it
// fast-forwards in closed form and reports what happened.
export class WorldB extends ToyWorld {
  static options = { hibernate: true };
  readonly variant = "B" as const;

  async onConnect(connection: Connection) {
    let woke: Record<string, unknown> = { fastForwarded: false };
    if (!this.interval) {
      const now = Date.now();
      const from = this.meta.sleptAt ?? this.state.epochMs;
      const elapsed = Math.floor((now - from) / 1000);
      const lines = fastForward(this.state, elapsed);
      this.meta.elapsedHandled += elapsed;
      this.meta.sleptAt = null;
      this.meta.lastFastForward = { elapsed, logLines: lines.length, at: new Date(now).toISOString() };
      await this.persist();
      this.startInterval();
      woke = { fastForwarded: true, elapsed, lines };
    }
    connection.send(JSON.stringify({ type: "hello", ...woke, ...this.status() }));
  }

  async onClose(connection: Connection) {
    if (this.liveConnections(connection.id) > 0) return;
    this.stopInterval();
    this.catchUp();
    this.meta.sleptAt = Date.now();
    await this.persist();
  }

  async onMessage(connection: Connection, message: string | ArrayBuffer) {
    if (message === "status") connection.send(JSON.stringify({ type: "status", ...this.status() }));
  }

  // Status while asleep shows the stored state and what closed form would
  // give right now, without waking the sim.
  async statusExtra() {
    if (this.interval || !this.meta.sleptAt) return {};
    const copy = clone(this.state);
    const elapsed = Math.floor((Date.now() - this.meta.sleptAt) / 1000);
    const lines = fastForward(copy, elapsed);
    return { projected: { elapsed, ...summary(copy), lines } };
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === "/") {
      return new Response("exo-space S2: /parties/world-a/<name>/status, /parties/world-b/<name>/status", {
        headers: { "content-type": "text/plain" },
      });
    }
    return (await routePartykitRequest(request, env as unknown as Record<string, unknown>)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
