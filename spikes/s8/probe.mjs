// Smoke test for relay.mjs: opens one socket through the relay to an S2
// world and reports the time to the hello frame, which includes the added
// delay twice. Usage: node probe.mjs [relay ws url]
const [, , relay = "ws://localhost:8787/parties/world-b/relay-probe"] = process.argv;
const started = performance.now();
const ws = new WebSocket(relay);
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.type !== "hello") return;
  console.log(JSON.stringify({ helloMs: Math.round(performance.now() - started), world: msg.world, ticks: msg.ticks }));
  ws.close();
  process.exit(0);
});
ws.addEventListener("error", (e) => { console.error("error", e.message); process.exit(1); });
