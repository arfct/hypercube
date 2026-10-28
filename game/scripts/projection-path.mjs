// Screenshots the projection per level (plan 20, the projection table) with the camera sampled at
// each: system three-quarter, planet overhead (sampled mid-tilt), surface three-quarter, structure
// three-quarter, driving overhead at the 40 degree lens; one perspective camera throughout, the
// map levels at a lens under a degree. Usage: node projection-path.mjs <origin> <worldPath> <outPrefix> [w] [h]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8787", path = "/w/projtest", out = "pp", W = "1200", H = "800"] = process.argv;
const PORT = 9338;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR || "/tmp"}/exo-proj-${Date.now()}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "--use-angle=metal", "--enable-unsafe-swiftshader",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { if ((await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page")) break; } catch {} await sleep(200); }
let fails = 0;
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) fails++; };
const t = (await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json());
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map(); const logs = [];
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 2, mobile: +W < 500 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Page.navigate", { url: `${origin}${path}` });
const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log("eval error", JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const shot = async (name) => { await sleep(400); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}-${name}.png`, Buffer.from(s.result.data, "base64")); console.log("saved", `${out}-${name}.png`); };
const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : "," + JSON.stringify(arg)})`);
const key = async (code, k = code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code }); };
const cam = async () => { const c = await dbg("cam"); return { el: +c.el.toFixed(1), az: +c.az.toFixed(1), fov: +c.fov.toFixed(2), narrow: c.fov < 1 }; };
const until = async (label, fn, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) { check(`${label} (${((Date.now() - t0) / 1000).toFixed(1)} s)`, true); return true; } await sleep(400); } check(label, false); return false; };

await sleep(4000);
await run(`(()=>{const i=document.getElementById('nameInput');i.value='GAMMA';document.getElementById('gateForm').requestSubmit();return 1})()`);
await until("docked", async () => (await dbg("ship"))?.landed === "hub", 20000);
await sleep(800);
let c = await cam(); console.log("system", JSON.stringify(c));
check("system: three-quarter, narrow lens (el 30)", c.narrow && c.el === 30);
await shot("1-system");

await dbg("focus", { kind: "planet", id: "p1" });
await sleep(250); const mid = await cam(); console.log("system to planet mid", JSON.stringify(mid));
check("tilts as it zooms (mid sample narrow, el between 30 and 90)", mid.narrow && mid.el > 32 && mid.el < 88);
await sleep(700); c = await cam(); console.log("planet", JSON.stringify(c));
check("planet: overhead, narrow lens (el 90, azimuth kept)", c.narrow && c.el === 90 && c.az === mid.az);
await shot("2-planet-overhead");

await dbg("focus", { kind: "structure", id: "hub" }); await sleep(250);
const mid2 = await cam(); await sleep(700); c = await cam(); console.log("planet to hub mid", JSON.stringify(mid2), "hub", JSON.stringify(c));
check("planet to structure tilts back (mid between), hub three-quarter", mid2.el > 32 && mid2.el < 88 && c.narrow && c.el === 30);
await shot("3-hub-structure");

await dbg("send", { type: "order", kind: "go", target: "p1" });
await until("holding at p1", async () => (await dbg("ship"))?.holding === "p1", 90000);
await dbg("focus", { kind: "planet", id: "p1" }); await sleep(900);
await key("Enter");
await until("on the surface", async () => (await dbg("ship"))?.surface === "p1", 10000);
await sleep(900); c = await cam(); console.log("surface", JSON.stringify(c));
check("surface (autopilot, not piloting): three-quarter, narrow lens", c.narrow && c.el === 30 && (await dbg("focus")).kind === "surface");
await shot("4-surface-three-quarter");

await dbg("send", { type: "found" });
await until("founded", async () => (await dbg("structures")).length >= 2, 10000);
await sleep(300); await key("Enter"); await sleep(900); c = await cam(); console.log("surface structure", JSON.stringify(c));
check("planetary base: three-quarter, narrow lens", c.narrow && c.el === 30 && (await dbg("focus")).kind === "structure");
await shot("5-surface-structure");
await key("Enter"); await sleep(900);

await dbg("pilot", true);
await until("piloting", async () => !!(await dbg("ship"))?.pilot, 5000);
await sleep(1200); c = await cam(); console.log("driving", JSON.stringify(c));
check("driving: overhead at the 40 degree lens (el 60, fov 40)", c.fov === 40 && c.el === 60);
await shot("6-driving");
await dbg("pilot", false); await sleep(900); c = await cam(); console.log("back", JSON.stringify(c));
check("Escape returns to the surface three-quarter", c.narrow && c.el === 30);
console.log("console:", logs.slice(0, 5));
console.log(fails ? `${fails} FAILED` : "all ok");
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
