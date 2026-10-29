// Plays v0's loop through the browser UI in one headless Chrome tab: go, build, scoop, haul.
// Usage: node play-through.mjs <origin> <worldPath> [outPrefix]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8787", path = "/w/play", out = "play"] = process.argv;
const PORT = 9335;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/exo-play-${Date.now()}`, "--no-first-run", "--hide-scrollbars", "--window-size=1200,800",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = [];
for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {} await sleep(200); }
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const shot = async (file) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(file, Buffer.from(s.result.data, "base64")); console.log("saved", file); };
const click = async ([x, y]) => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); };
const telemetry = () => run(`document.getElementById('ship').textContent`);
const catalog = () => run(`document.getElementById('catalog').textContent`);
const waitFor = async (label, test, limitMs = 120000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < limitMs) { if (await test()) { console.log(`ok   ${label} (${((Date.now() - t0) / 1000) | 0}s)`); return true; } await sleep(1000); }
  console.log(`FAIL ${label}: ${JSON.stringify(await telemetry())}`); process.exitCode = 1; return false;
};

await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: origin + path });
await sleep(4000);
await run(`(()=>{const i=document.getElementById('nameInput');i.value='DELTA';document.getElementById('gateForm').requestSubmit();return 1})()`);
await waitFor("docked", async () => /DOCK: HUB/.test(await telemetry()));
await click(await run(`window.__dbg('me')`)); await sleep(300);
await click(await run(`window.__dbg('p1')`));
await waitFor("autopilot engaged", async () => /AUTOPILOT ENGAGED/.test(await telemetry()));
await waitFor("arrived in planet 1 space", async () => /HOLD:/.test(await telemetry()), 180000);
await run(`document.getElementById('btnBuild').click()`);
await waitFor("extractor built", async () => /EXTRACTOR/.test(await catalog()));
await shot(`${out}-extractor.png`);
await waitFor("scoop enabled", async () => await run(`!document.getElementById('btnScoop').disabled`), 180000);
await run(`document.getElementById('btnScoop').click()`);
await waitFor("cargo scooped", async () => /CAP: [1-9]\d*\/\d+/.test(await telemetry()), 180000);
await shot(`${out}-scoop.png`);
await run(`document.getElementById('btnHaul').click()`);
await waitFor("hauled to hub", async () => /HUB: [1-9]/.test(await catalog()) && /DOCK: HUB/.test(await telemetry()), 180000);
await shot(`${out}-hauled.png`);
console.log("log:", await run(`document.getElementById('awaylog').textContent`));
ws.close(); chrome.kill(); process.exit();
