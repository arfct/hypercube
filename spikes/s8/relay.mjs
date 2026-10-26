// S8 WebSocket relay with artificial latency. The game client connects here
// instead of the world; every frame in both directions is held for
// DELAY_MS before it is forwarded. Usage:
//   node relay.mjs <upstream ws url> [listen port] [one-way delay ms] [jitter ms]
// Round trip added is twice the one-way delay. The game is pointed at
// ws://localhost:<port>/<same path>.
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";

const [, , upstream = "wss://exo-space-s2.arfct.workers.dev", portArg = "8787", delayArg = "50", jitterArg = "0"] = process.argv;
const PORT = Number(portArg);
const DELAY = Number(delayArg);
const JITTER = Number(jitterArg);
const hold = () => DELAY + (Math.random() * 2 - 1) * JITTER;
const stats = { up: 0, down: 0, opened: 0 };

const http = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ upstream, delayMs: DELAY, jitterMs: JITTER, ...stats }));
});
const wss = new WebSocketServer({ server: http });

wss.on("connection", (client, req) => {
  const target = new URL(req.url, upstream);
  const server = new WebSocket(target);
  const queue = [];
  stats.opened += 1;
  // Frames keep their order: each one is released after the previous one.
  function forward(to, data, counter) {
    const releaseAt = performance.now() + hold();
    queue.push({ to, data, releaseAt, counter });
    schedule();
  }
  let timer = null;
  function schedule() {
    if (timer || queue.length === 0) return;
    const next = queue[0];
    timer = setTimeout(() => {
      timer = null;
      const item = queue.shift();
      if (item.to.readyState === WebSocket.OPEN) {
        item.to.send(item.data);
        stats[item.counter] += 1;
      }
      schedule();
    }, Math.max(0, next.releaseAt - performance.now()));
  }
  client.on("message", (data, isBinary) => forward(server, isBinary ? data : data.toString(), "up"));
  server.on("message", (data, isBinary) => forward(client, isBinary ? data : data.toString(), "down"));
  client.on("close", () => server.close());
  server.on("close", () => client.close());
  server.on("error", (e) => { console.error("upstream", e.message); client.close(); });
});

http.listen(PORT, () => console.log(`relay on ws://localhost:${PORT} -> ${upstream}, +${DELAY} ms each way (${DELAY * 2} ms round trip), jitter ${JITTER} ms`));
