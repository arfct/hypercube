// The latency probe (docs/netcode.md): flies your ship with the stick in headless Chrome over a test
// link (?lag=&jitter=, net.js) and measures how far the drawn ship strays each frame from where its
// last two frames carried it. A smooth flight strays well under a unit a frame (thrust is about
// 1000 units/s²); a snap to a server state shows as a frame tens or hundreds of units off.
// Usage: node scripts/lag-probe.mjs <origin> <world> <lag> <jitter> [codeUrl]
// Each run signs in through the email-code gate with codeUrl, a local server that returns the code
// wrangler logged (DEV_LOG_OTP; the artifact-projects skill's otp-code-server.py).
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [, , origin = "http://localhost:8787", world = "lagprobe", lag = "300", jitter = "150", codeUrl = "http://127.0.0.1:8899/"] = process.argv;
const PORT = 9381, THRESHOLD = 10;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "exo-lag-probe-"))}`, "--no-first-run", "--hide-scrollbars",
  "--window-size=1000,700",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page;
for (let i = 0; i < 50 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page"); } catch {} await sleep(200); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map(), errors = new Set();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  const error = m.method === "Runtime.exceptionThrown" && (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (error && !errors.has(error)) { errors.add(error); console.log("page error:", error); }
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const key = (code, down) => send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: code.replace("Key", "").toLowerCase() });

await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 700, deviceScaleFactor: 1, mobile: false });
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Page.navigate", { url: `${origin}/w/${world}?lag=${lag}&jitter=${jitter}` });
await sleep(1000);
console.log("sign-in:", await run(`(async () => {
  const sl = (ms) => new Promise((r) => setTimeout(r, ms)), gate = document.getElementById("gate");
  for (let i = 0; i < 40; i++) { if (window.__dbg && window.__dbg("ship")) return "signed in"; if (!gate.classList.contains("hidden")) break; await sl(250); }
  document.getElementById("emailInput").value = "lagprobe@example.com"; document.getElementById("gateEmail").requestSubmit(); await sl(2500);
  document.getElementById("codeInput").value = await (await fetch(${JSON.stringify(codeUrl)})).text(); document.getElementById("gateCode").requestSubmit(); await sl(2500);
  if (!document.getElementById("gateHandle").hidden) { document.getElementById("handleInput").value = "LAGPROBE"; document.getElementById("gateHandle").requestSubmit(); await sl(2500); }
  return "code";
})()`));
for (let i = 0; i < 40 && !(await run("!!(window.__dbg && window.__dbg('ship'))")); i++) await sleep(250);
await run("window.__dbg('track', true)");
// Thrust out, turn under thrust both ways, coast, thrust again: about 12 s on the stick.
const legs = [[["KeyW"], 3000], [["KeyW", "KeyA"], 2500], [[], 1500], [["KeyW", "KeyD"], 2500], [["KeyD"], 1000], [["KeyW"], 1500]];
for (const [codes, ms] of legs) { for (const c of codes) await key(c, true); await sleep(ms); for (const c of codes) await key(c, false); }
const raw = await run("window.__dbg('track', false)");
const ship = await run("window.__dbg('ship')");
ws.close(); chrome.kill();
if (process.env.DUMP) (await import("node:fs")).writeFileSync(process.env.DUMP, JSON.stringify(raw));

const devs = [];
let fastest = 0;
// Frames closer than a 60 Hz frame (a burst after a stall) are dropped, as a display would show them.
const samples = [];
for (const s of raw) if (!samples.length || s[0] - samples.at(-1)[0] >= 1000 / 60) samples.push(s);
for (let n = 2; n < samples.length; n++) {
  const [t0, x0, y0] = samples[n - 2], [t1, x1, y1] = samples[n - 1], [t2, x2, y2] = samples[n];
  if (t1 - t0 <= 0 || t2 - t1 <= 0) continue;
  const k = (t2 - t1) / (t1 - t0);
  devs.push(Math.hypot(x2 - (x1 + (x1 - x0) * k), y2 - (y1 + (y1 - y0) * k)));
  fastest = Math.max(fastest, Math.hypot(x2 - x1, y2 - y1) / ((t2 - t1) / 1000));
}
const sorted = devs.slice().sort((a, b) => a - b), at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
const secs = samples.length > 1 ? (samples.at(-1)[0] - samples[0][0]) / 1000 : 0;
console.log(JSON.stringify({
  lag: +lag, jitter: +jitter, frames: samples.length, fps: +(samples.length / Math.max(secs, 1e-6)).toFixed(0), topSpeed: Math.round(fastest),
  maxStray: +at(1).toFixed(1), p99: +at(0.99).toFixed(2), median: +at(0.5).toFixed(3), [`over${THRESHOLD}`]: devs.filter((d) => d > THRESHOLD).length,
  piloting: ship && ship.pilot,
}));
process.exit(0);
