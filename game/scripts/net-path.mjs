// The client's socket (client/net.js) against a fake WebSocket: which closes it retries and which it
// stops on (plan 64). The server's codes are read from eval-server-hardening's game/server/index.ts:
// 4000 idle, 4001 signed out, 4002 the account's fifth socket (the oldest gives way), and HTTP 503
// before the upgrade when the world is full. No Worker runs here; the handling is the client's alone.
const timers = [];
globalThis.setTimeout = (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t; };
globalThis.clearTimeout = (t) => { if (t) t.live = false; };
globalThis.setInterval = () => ({}); globalThis.clearInterval = () => {};
globalThis.location = { protocol: "https:", host: "exo.test", search: "" };
const sockets = [];
globalThis.WebSocket = class {
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); }
  send(d) { this.sent.push(JSON.parse(d)); }
  close(code) { this.readyState = 3; this.onclose?.({ code }); }
  open() { this.readyState = 1; this.onopen?.(); }
  drop(code) { this.readyState = 3; this.onclose?.({ code }); }
};
let probe = { status: 426 }, probes = [];
globalThis.fetch = async (url) => { probes.push(url); if (probe === null) throw new Error("offline"); return probe; };
const { connect, SIGNED_OUT_CODE, TOO_MANY_CODE, FULL_STATUS } = await import("../client/net.js");

let checks = 0; const failures = [];
function check(name, ok, detail = "") { checks++; if (!ok) failures.push(name); console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail === "" ? "" : ": " + JSON.stringify(detail)}`); }
const tick = () => new Promise((r) => setImmediate(r));
const pendingRetries = () => timers.filter((t) => t.live).length;
const fire = () => { const t = timers.find((x) => x.live); if (t) { t.live = false; t.fn(); } return !!t; };
function fresh() {
  timers.length = 0; sockets.length = 0; probes = []; probe = { status: 426 };
  const seen = { stop: [], close: 0, away: 0, open: 0 };
  const net = connect("w 1", { onMessage() {}, onOpen() { seen.open++; }, onClose() { seen.close++; }, onAway() { seen.away++; }, onStop(why) { seen.stop.push(why); } });
  return { net, seen, last: () => sockets[sockets.length - 1] };
}

check("the codes are the server's", SIGNED_OUT_CODE === 4001 && TOO_MANY_CODE === 4002 && FULL_STATUS === 503);
{ // A lost link after an open socket: retried with backoff, no probe, no stop.
  const { net, seen, last } = fresh();
  check("the socket opens on the world's path", last().url === "wss://exo.test/parties/world/w%201", last().url);
  last().open(); last().drop(1006); await tick();
  check("a dropped open socket is retried", seen.close === 1 && seen.stop.length === 0 && pendingRetries() === 1 && probes.length === 0, { seen, probes });
  check("the first retry waits 1 s", timers.find((t) => t.live).ms === 1000);
  fire(); last().drop(1006); await tick();
  check("a socket that never opened and is not a full world is retried, backing off", seen.close === 2 && seen.stop.length === 0 && pendingRetries() === 1 && timers.find((t) => t.live).ms === 2000 && probes.length === 1, { seen, probes, ms: timers.find((t) => t.live)?.ms });
  check("the probe is a GET of the socket's own path", probes[0] === "/parties/world/w%201", probes);
  check("nothing is stopped", net.stopped() === null);
}
{ // 4001: signed out.
  const { net, seen, last } = fresh();
  last().open(); const n = sockets.length; last().drop(4001); await tick();
  check("4001 stops with signedOut", seen.stop.join() === "signedOut" && net.stopped() === "signedOut", seen);
  check("4001 schedules no retry and opens no socket", pendingRetries() === 0 && sockets.length === n && seen.close === 0, { timers: pendingRetries(), sockets: sockets.length });
  net.send({ type: "order", kind: "go" }); net.leave(); net.rejoin();
  check("a stopped socket ignores leave and rejoin", seen.away === 0 && sockets.length === n && !net.isAway());
  net.reconnect();
  check("reconnect (the sign-in) opens a new socket and clears the stop", sockets.length === n + 1 && net.stopped() === null);
  last().open();
  check("what was sent while stopped is not replayed", last().sent.every((m) => m.type === "ping"), last().sent);
}
{ // 4002: the account's fifth socket closed this one.
  const { net, seen, last } = fresh();
  last().open(); const n = sockets.length; last().drop(4002); await tick();
  check("4002 stops with tabs", seen.stop.join() === "tabs" && net.stopped() === "tabs", seen);
  check("4002 schedules no retry", pendingRetries() === 0 && sockets.length === n && seen.close === 0);
  net.retry();
  check("retry() opens one new socket", sockets.length === n + 1 && net.stopped() === null);
  last().open(); last().drop(1006); await tick();
  check("after a retry a lost link reconnects as before", seen.close === 1 && pendingRetries() === 1);
}
{ // 503 before the upgrade: the socket closes unopened, the GET answers 503.
  const { net, seen, last } = fresh();
  probe = { status: 503 }; const n = sockets.length;
  last().drop(1006); await tick();
  check("a full world stops with full", seen.stop.join() === "full" && net.stopped() === "full", seen);
  check("a full world schedules no retry", pendingRetries() === 0 && sockets.length === n && seen.close === 0);
  probe = { status: 503 }; net.retry(); last().drop(1006); await tick();
  check("retry() on a world still full stops again, once", seen.stop.join() === "full,full" && pendingRetries() === 0 && sockets.length === n + 1, seen);
  probe = { status: 426 }; net.retry(); last().open();
  check("retry() on a world with room connects", seen.open === 1 && net.stopped() === null);
}
{ // Offline: the probe throws; that is a lost link.
  const { seen, last } = fresh();
  probe = null; last().drop(1006); await tick();
  check("a probe that fails is a lost link, retried", seen.stop.length === 0 && seen.close === 1 && pendingRetries() === 1, seen);
}
{ // A reconnect while the probe is out wins: the old socket's answer is dropped.
  const { net, seen, last } = fresh();
  probe = { status: 503 }; const old = last(); const onclose = old.onclose; old.readyState = 3; onclose({ code: 1006 });
  net.reconnect(); await tick();
  check("a reconnect during the probe is not stopped by it", seen.stop.length === 0 && net.stopped() === null && pendingRetries() === 0, seen);
}
{ // 4000 is still the idle cut.
  const { net, seen, last } = fresh();
  last().open(); last().drop(4000); await tick();
  check("4000 is away, not a stop", seen.away === 1 && seen.stop.length === 0 && net.isAway() && pendingRetries() === 0, seen);
  net.rejoin();
  check("rejoin opens a socket", !net.isAway() && sockets.length === 2);
}
console.log(failures.length ? `\n${failures.length} of ${checks} checks FAILED:\n  ${failures.join("\n  ")}` : `\nnet-path: all ${checks} checks passed`);
process.exit(failures.length ? 1 : 0);
