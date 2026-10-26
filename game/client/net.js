// A raw WebSocket to the world's Durable Object, reconnecting with backoff, with a heartbeat
// that keeps the server's tick loop alive after a hibernation wake.
const RECONNECT_BASE_MS = 1000, RECONNECT_MAX_MS = 16000, PING_MS = 5000;

export function connect(worldId, handlers) {
  const secure = location.protocol === "https:";
  const url = `${secure ? "wss" : "ws"}://${location.host}/parties/world/${encodeURIComponent(worldId)}`;
  let socket = null, delay = RECONNECT_BASE_MS, pingTimer = null, queued = [];
  const open = () => {
    socket = new WebSocket(url);
    socket.onopen = () => {
      delay = RECONNECT_BASE_MS; handlers.onOpen?.();
      for (const m of queued.splice(0)) send(m);
      pingTimer = setInterval(() => send({ type: "ping" }), PING_MS);
    };
    socket.onmessage = (e) => handlers.onMessage(JSON.parse(e.data));
    socket.onclose = () => { clearInterval(pingTimer); handlers.onClose?.(); setTimeout(open, delay); delay = Math.min(delay * 2, RECONNECT_MAX_MS); };
  };
  const send = (msg) => { if (socket && socket.readyState === 1) socket.send(JSON.stringify(msg)); else if (msg.type !== "ping") queued.push(msg); };
  open();
  return { send };
}
