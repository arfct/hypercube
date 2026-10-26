// Runs spikes/s4/index.html in Chrome over CDP, waits for the results table,
// prints it, and saves a screenshot. Headless Chrome throttles
// requestAnimationFrame, so HEADED=1 opens a real window for the frame rate.
// Usage: [HEADED=1] [DPR=1] node run-chrome.mjs <out.png> [width] [height] [query]
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [, , out = "shots/run.png", width = "1200", height = "800", query = ""] = process.argv;
const PORT = 9334;
const page = "file://" + join(dirname(fileURLToPath(import.meta.url)), "index.html") + query;
const args = [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(`${tmpdir()}/chr-s4-`)}`, "--no-first-run", "--hide-scrollbars", `--window-size=${width},${height}`];
if (!process.env.HEADED) args.unshift("--headless=new");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", args, { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = [];
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {}
  await sleep(200);
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Emulation.setDeviceMetricsOverride", { width: +width, height: +height, deviceScaleFactor: Number(process.env.DPR ?? 2), mobile: false });
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Page.navigate", { url: page });
const result = await send("Runtime.evaluate", { expression: "new Promise(r=>{const f=()=>window.S4_RESULT?r(window.S4_RESULT):setTimeout(f,500);f()})", awaitPromise: true, returnByValue: true });
console.log(result.result?.result?.value);
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(out, Buffer.from(shot.result.data, "base64"));
console.log("saved", out);
ws.close();
chrome.kill();
process.exit(0);
