// Probes the world socket from Node: two clients, counts ticks each receives.
const origin = process.argv[2] ?? "ws://localhost:8787", world = process.argv[3] ?? "probe" + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(name) {
  const ws = new WebSocket(`${origin}/parties/world/${world}`);
  const c = { name, ticks: 0, lastT: null, other: [], ws };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === "tick") { c.ticks++; c.lastT = m.state.t; } else c.other.push(m.type); };
  ws.onclose = () => c.other.push("CLOSED");
  ws.onerror = (e) => c.other.push("ERR " + e.message);
  return new Promise((r) => { ws.onopen = () => { ws.send(JSON.stringify({ type: "hello", name })); r(c); }; });
}
const report = (c) => console.log(`${c.name}: ticks=${c.ticks} t=${c.lastT?.toFixed(1)} other=${c.other.join(",")}`);
const A = await client("ALPHA");
await sleep(5000); report(A);
const B = await client("BETA");
await sleep(5000); report(A); report(B);
A.ws.send(JSON.stringify({ type: "order", kind: "go", target: "p1" }));
await sleep(5000); report(A); report(B);
A.ws.close(); B.ws.close();
await sleep(500);
process.exit(0);
