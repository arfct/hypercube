// A raw WebSocket to the world's Durable Object, reconnecting with backoff, with a heartbeat
// that keeps the server's tick loop alive after a hibernation wake. A close with IDLE_CODE (the
// server's idle cut) or a call to leave() stops the reconnecting; rejoin() starts it again;
// reconnect() replaces the socket at once. The heartbeat carries its send time, which the server
// echoes as a pong, so the client knows its round trip (docs/netcode.md).
const RECONNECT_BASE_MS = 1000, RECONNECT_MAX_MS = 16000, PING_MS = 2000, IDLE_CODE = 4000;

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

export function connect(worldId, handlers) {
  const secure = location.protocol === "https:";
  const url = `${secure ? "wss" : "ws"}://${location.host}/parties/world/${encodeURIComponent(worldId)}`;
  const delayed = linkDelay();
  let socket = null, delay = RECONNECT_BASE_MS, pingTimer = null, queued = [], away = false, retry = null;
  const ping = () => send({ type: "ping", c: performance.now() });
  const receive = (msg) => { if (msg.type === "pong") handlers.onPong?.(performance.now() - msg.c); else handlers.onMessage(msg); };
  const open = () => {
    socket = new WebSocket(url);
    socket.onopen = () => {
      delay = RECONNECT_BASE_MS; handlers.onOpen?.();
      for (const m of queued.splice(0)) send(m);
      ping(); pingTimer = setInterval(ping, PING_MS);
    };
    socket.onmessage = (e) => { const msg = JSON.parse(e.data); if (delayed) delayed(() => receive(msg)); else receive(msg); };
    socket.onclose = (e) => {
      clearInterval(pingTimer);
      if (e.code === IDLE_CODE) away = true;
      if (away) { handlers.onAway?.(); return; }
      handlers.onClose?.(); retry = setTimeout(open, delay); delay = Math.min(delay * 2, RECONNECT_MAX_MS);
    };
  };
  const send = (msg) => { if (socket && socket.readyState === 1) socket.send(JSON.stringify(msg)); else if (msg.type !== "ping") queued.push(msg); };
  const leave = () => { if (away) return; away = true; clearTimeout(retry); if (socket && socket.readyState <= 1) socket.close(IDLE_CODE, "idle"); else handlers.onAway?.(); };
  const rejoin = () => { if (!away) return; away = false; delay = RECONNECT_BASE_MS; open(); };
  // A fresh socket now, after a sign-in, sign-out or handle change: the Worker reads the session
  // cookie only when a socket opens.
  const reconnect = () => {
    clearTimeout(retry); clearInterval(pingTimer); away = false; delay = RECONNECT_BASE_MS; queued = [];
    if (socket) { socket.onclose = null; socket.onmessage = null; if (socket.readyState <= 1) socket.close(1000, "reconnect"); }
    open();
  };
  open();
  return { send, leave, rejoin, reconnect, isAway: () => away, socketState: () => (socket ? socket.readyState : -1) };
}
