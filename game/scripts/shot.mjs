// Screenshots a page through headless Chrome over CDP, with console and exceptions printed.
// Usage: node shot.mjs <origin> <path> <out.png> [width] [height] [js-before-shot] [settle-ms]
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const [, , origin, path = "/", out = "shot.png", width = "1200", height = "800", actions = "", settle = "3000"] = process.argv;
const PORT = 9335;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.SHOT_PROFILE ?? mkdtempSync(`${tmpdir()}/chr-`)}`, "--no-first-run", "--hide-scrollbars", `--window-size=${width},${height}`, "--use-angle=metal", "--enable-unsafe-swiftshader", ...(process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(" ") : []),
], { stdio: "ignore" });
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
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
  else if (m.method === "Runtime.consoleAPICalled") console.log("console:", m.params.args.map((a) => a.value ?? a.description).join(" "));
  else if (m.method === "Runtime.exceptionThrown") console.log("EXC", JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 500));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +width, height: +height, deviceScaleFactor: Number(process.env.DPR ?? 2), mobile: false });
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Page.navigate", { url: origin + path });
await sleep(+settle);
if (actions) {
  const r = await send("Runtime.evaluate", { expression: actions, awaitPromise: true, returnByValue: true });
  console.log("result:", JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description ?? r.result));
  await sleep(Number(process.env.POST_MS ?? 600));
}
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(out, Buffer.from(shot.result.data, "base64"));
console.log("saved", out);
ws.close();
chrome.kill();
process.exit(0);
