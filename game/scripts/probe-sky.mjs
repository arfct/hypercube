// Probe: the sky in the cockpit at a phone size. Usage: node probe-sky.mjs <origin> <path> [w] [h]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [, , origin = "http://127.0.0.1:8790", path = "/w/skyprobe", W = "390", H = "844"] = process.argv;
const PORT = 9339;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR || "/tmp"}/exo-sky-${Date.now()}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "--use-angle=metal", "--enable-unsafe-swiftshader"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = [];
for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {} await sleep(200); }
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") console.log("EXC", JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; };
const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : "," + JSON.stringify(arg)})`);
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 500 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Page.navigate", { url: origin + path });
await sleep(5000);
await run(`(()=>{const i=document.getElementById('nameInput');i.value='SKY';document.getElementById('gateForm').requestSubmit();return 1})()`);
for (let i = 0; i < 40 && !(await dbg("p1")); i++) await sleep(500);
await sleep(1000);
await dbg("world", false);
console.log("system", JSON.stringify((await dbg("stars")).count), "fov", await dbg("skyFov"), "sky", JSON.stringify(await dbg("sky")));
await dbg("focus", { kind: "planet", id: "p1" }); await sleep(1000);
console.log("planet", JSON.stringify((await dbg("stars")).count), "fov", await dbg("skyFov"), "sky", JSON.stringify(await dbg("sky")), JSON.stringify(await dbg("cam")));
await dbg("focus", { kind: "system", id: null }); await sleep(1000);
for (const step of process.argv.slice(6)) {
  if (step === "rotate") await dbg("rotate", 1);
  if (step === "unrotate") await dbg("rotate", -1);
  if (step === "tilt") await dbg("tilt", true);
  if (step === "untilt") await dbg("tilt", false);
  if (step === "hub") { await dbg("focus", { kind: "structure", id: "hub" }); }
  if (step === "below") await dbg("below", true);
  if (step === "unbelow") await dbg("below", false);
  if (step === "system") await dbg("focus", { kind: "system", id: null });
  await sleep(700);
  console.log(step, JSON.stringify((await dbg("stars")).count), "fov", await dbg("skyFov"), JSON.stringify(await dbg("cam")));
}
await dbg("pilot", true); await sleep(1200);
console.log("cockpit", JSON.stringify((await dbg("stars")).count), "fov", await dbg("skyFov"), "sky", JSON.stringify(await dbg("sky")), JSON.stringify(await dbg("cam")));
await dbg("send", { type: "pilot", on: true, turn: 0, thrust: 1 });
for (let i = 0; i < 6; i++) { await sleep(500); await dbg("send", { type: "pilot", on: true, turn: 0, thrust: 1 }); console.log("thrusting", (await dbg("stars")).count, JSON.stringify((await dbg("cam")).centre), (await dbg("ship")).v | 0); }
await dbg("send", { type: "pilot", on: false, turn: 0, thrust: 0 });
const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${process.env.TMPDIR}/shots/skyprobe.png`, Buffer.from(s.result.data, "base64"));
ws.close(); chrome.kill(); process.exit(0);
