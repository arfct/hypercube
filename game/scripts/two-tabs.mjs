// Drives two tabs of the game through headless Chrome over CDP and screenshots both.
// Usage: node two-tabs.mjs <origin> <worldPath> <outPrefix> [scenario]
// scenario: "look" (dock and wait) | "play" (ALPHA goes to planet 1, BETA pilots)
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8787", path = "/w/test", out = "tab", scenario = "play"] = process.argv;
const PORT = 9334;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/exo-two-tabs-${Date.now()}`, "--no-first-run", "--hide-scrollbars", "--window-size=1200,800",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() { return (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); }
for (let i = 0; i < 50; i++) { try { if ((await targets()).find((t) => t.type === "page")) break; } catch {} await sleep(200); }

async function tab(url) {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pending = new Map(); const logs = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ")); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails || r.error) console.log("eval error", JSON.stringify(r.result?.exceptionDetails ?? r.error).slice(0, 300)); return r.result?.result?.value; };
  const front = () => send("Page.bringToFront");
  const shot = async (file) => { await front(); await sleep(400); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(file, Buffer.from(s.result.data, "base64")); console.log("saved", file); };
  const click = async (x, y) => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); };
  const key = async (k, type) => send("Input.dispatchKeyEvent", { type, key: k, code: k === "w" ? "KeyW" : k === "a" ? "KeyA" : "KeyD", text: type === "keyDown" ? k : undefined });
  return { run, shot, click, key, front, logs, ws };
}

const dock = (name) => `(()=>{const i=document.getElementById('nameInput');i.value='${name}';document.getElementById('gateForm').requestSubmit();return 1})()`;
const telemetry = `(()=>({ship:document.getElementById('ship').textContent,log:document.getElementById('awaylog').textContent.slice(-300)}))()`;
const screenOf = (kind) => `(()=>window.__dbg ? window.__dbg('${kind}') : 'no dbg')()`;

const A = await tab(`${origin}${path}`);
await sleep(4000);
console.log("A dock:", await A.run(dock("ALPHA")));
const B = await tab(`${origin}${path}`);
await sleep(4000);
console.log("B dock:", await B.run(dock("BETA")));
await sleep(2500);
await A.front(); await sleep(400);
console.log("A:", JSON.stringify(await A.run(telemetry)));
console.log("B:", JSON.stringify(await B.run(telemetry)));
await A.shot(`${out}-A-0.png`);

if (scenario === "play") {
  const me = await A.run(screenOf("me")), planet = await A.run(screenOf("p1"));
  console.log("A ship at", me, "planet 1 at", planet);
  if (me && planet) {
    await A.click(me[0], me[1]); await sleep(300);
    await A.click(planet[0], planet[1]); await sleep(1500);
    await A.front(); await sleep(400);
    console.log("A after order:", JSON.stringify(await A.run(telemetry)));
  }
  await B.run(`document.getElementById('btnPilot').click()`);
  await B.key("w", "keyDown"); await sleep(2500); await B.key("w", "keyUp");
  await B.key("d", "keyDown"); await sleep(600); await B.key("d", "keyUp");
  await sleep(500);
  console.log("B after pilot:", JSON.stringify(await B.run(telemetry)));
  await B.shot(`${out}-B-pilot.png`);
  await sleep(20000);
  await A.front(); await sleep(400);
  console.log("A later:", JSON.stringify(await A.run(telemetry)));
  console.log("B sees A:", await B.run(`(()=>window.__dbg ? window.__dbg('ships') : 'no dbg')()`));
  await A.shot(`${out}-A-1.png`);
}
console.log("A console:", A.logs.slice(0, 10)); console.log("B console:", B.logs.slice(0, 10));
A.ws.close(); B.ws.close(); chrome.kill(); process.exit(0);
