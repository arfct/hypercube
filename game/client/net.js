// A raw WebSocket to the world's Durable Object, reconnecting with backoff, with a heartbeat
// that keeps the server's tick loop alive after a hibernation wake. A close with IDLE_CODE (the
// server's idle cut) or a call to leave() stops the reconnecting; rejoin() starts it again;
// reconnect() replaces the socket at once.
const RECONNECT_BASE_MS = 1000, RECONNECT_MAX_MS = 16000, PING_MS = 5000, IDLE_CODE = 4000;

export function connect(worldId, handlers) {
  const secure = location.protocol === "https:";
  const url = `${secure ? "wss" : "ws"}://${location.host}/parties/world/${encodeURIComponent(worldId)}`;
  let socket = null, delay = RECONNECT_BASE_MS, pingTimer = null, queued = [], away = false, retry = null;
  const open = () => {
    socket = new WebSocket(url);
    socket.onopen = () => {
      delay = RECONNECT_BASE_MS; handlers.onOpen?.();
      for (const m of queued.splice(0)) send(m);
      pingTimer = setInterval(() => send({ type: "ping" }), PING_MS);
    };
    socket.onmessage = (e) => handlers.onMessage(JSON.parse(e.data));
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
