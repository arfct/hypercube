// A raw WebSocket to the world's Durable Object, reconnecting with backoff, with a heartbeat
// that keeps the server's tick loop alive after a hibernation wake. A close with IDLE_CODE (the
// server's idle cut) or a call to leave() stops the reconnecting; rejoin() starts it again;
// reconnect() replaces the socket at once. The heartbeat carries its send time, which the server
// echoes as a pong, so the client knows its round trip (docs/netcode.md).
// Three ends are final until the player acts (plan 64): the server's SIGNED_OUT_CODE (the session
// ended), its TOO_MANY_CODE (the account opened one socket more than it may hold and this one, the
// oldest, gave way) and a world that is full, which the server answers with HTTP 503 before the
// upgrade. Each stops the reconnecting and calls onStop("signedOut" | "tabs" | "full"); retry() or
// reconnect() starts again. A browser does not show a failed upgrade's status, so a socket that
// closes without having opened is followed by a plain GET of the same path, and a 503 there is a
// full world; any other answer, or none, is a lost link and backs off as before.
const RECONNECT_BASE_MS = 1000, RECONNECT_MAX_MS = 16000, PING_MS = 2000, IDLE_CODE = 4000;
export const SIGNED_OUT_CODE = 4001, TOO_MANY_CODE = 4002, FULL_STATUS = 503;

// A test link (docs/netcode.md): ?lag=300&jitter=150 holds every incoming message lag ± jitter ms,
// in order, as a slow and uneven connection would.
function linkDelay() {
  const q = new URLSearchParams(location.search), lag = Number(q.get("lag")) || 0, jitter = Number(q.get("jitter")) || 0;
  if (!lag && !jitter) return null;
  let last = 0;
  return (deliver) => {
    last = Math.max(last, performance.now() + Math.max(0, lag + (Math.random() * 2 - 1) * jitter));
    setTimeout(deliver, last - performance.now());
  };
}

export function connect(worldId, handlers, ticket = null) {
  // Inside Discord the socket carries the ticket the Worker signed (client/discord.js): there is no cookie.
  const query = ticket ? `?ticket=${encodeURIComponent(ticket)}` : "";
  const secure = location.protocol === "https:";
  const url = `${secure ? "wss" : "ws"}://${location.host}/parties/world/${encodeURIComponent(worldId)}${query}`;
  const delayed = linkDelay();
  const path = `/parties/world/${encodeURIComponent(worldId)}${query}`;
  let socket = null, delay = RECONNECT_BASE_MS, pingTimer = null, queued = [], away = false, retry = null, stopped = null, gen = 0;
  const stop = (why) => { stopped = why; clearTimeout(retry); queued = []; handlers.onStop?.(why); };
  // Why a socket never opened: the world is full, or a Discord ticket ran out or was refused; null is a lost link.
  const refusal = async () => { try { const { status } = await fetch(path, { credentials: "same-origin", cache: "no-store" }); return status === FULL_STATUS ? "full" : ticket && status === 403 ? "discord" : null; } catch { return null; } };
  const ping = () => send({ type: "ping", c: performance.now() });
  const receive = (msg) => { if (msg.type === "pong") handlers.onPong?.(performance.now() - msg.c); else handlers.onMessage(msg); };
  const open = () => {
    const mine = ++gen; let opened = false;
    socket = new WebSocket(url);
    socket.onopen = () => {
      opened = true;
      delay = RECONNECT_BASE_MS; handlers.onOpen?.();
      for (const m of queued.splice(0)) send(m);
      ping(); pingTimer = setInterval(ping, PING_MS);
    };
    socket.onmessage = (e) => { const msg = JSON.parse(e.data); if (delayed) delayed(() => receive(msg)); else receive(msg); };
    socket.onclose = (e) => {
      clearInterval(pingTimer);
      if (e.code === IDLE_CODE) away = true;
      if (away) { handlers.onAway?.(); return; }
      if (e.code === SIGNED_OUT_CODE) return stop("signedOut");
      if (e.code === TOO_MANY_CODE) return stop("tabs");
      const again = () => { handlers.onClose?.(); retry = setTimeout(open, delay); delay = Math.min(delay * 2, RECONNECT_MAX_MS); };
      if (opened) return again();
      // Never opened: a full world or a lost link. A reconnect, a leave or a stop meanwhile wins.
      refusal().then((why) => { if (mine !== gen || away || stopped) return; if (why) stop(why); else again(); });
    };
  };
  const send = (msg) => { if (socket && socket.readyState === 1) socket.send(JSON.stringify(msg)); else if (msg.type !== "ping" && !stopped) queued.push(msg); };
  const leave = () => { if (away || stopped) return; away = true; clearTimeout(retry); if (socket && socket.readyState <= 1) socket.close(IDLE_CODE, "idle"); else handlers.onAway?.(); };
  const rejoin = () => { if (!away || stopped) return; away = false; delay = RECONNECT_BASE_MS; open(); };
  // A fresh socket now, after a sign-in, sign-out or handle change: the Worker reads the session
  // cookie only when a socket opens.
  const reconnect = () => {
    clearTimeout(retry); clearInterval(pingTimer); away = false; stopped = null; delay = RECONNECT_BASE_MS; queued = [];
    if (socket) { socket.onclose = null; socket.onmessage = null; if (socket.readyState <= 1) socket.close(1000, "reconnect"); }
    open();
  };
  open();
  // The player's answer to a stop: one new socket, with the backoff from its start.
  const retryNow = () => { if (stopped) reconnect(); };
  return { send, leave, rejoin, reconnect, retry: retryNow, isAway: () => away, stopped: () => stopped, socketState: () => (socket ? socket.readyState : -1) };
}
