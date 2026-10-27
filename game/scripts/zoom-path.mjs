// Drives the map through the zoom path, the cockpit morph, a turn and a tilt, the damping
// toggle, a touch drag to boost and a tap to navigate, in one headless Chrome tab over CDP,
// screenshotting every step. Usage: node zoom-path.mjs <origin> <worldPath> <outPrefix> [w] [h]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8787", path = "/w/zoomtest", out = "zp", W = "1200", H = "800"] = process.argv;
const PORT = 9336;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR || "/tmp"}/exo-zoom-${Date.now()}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "--use-angle=metal", "--enable-unsafe-swiftshader",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = [];
for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {} await sleep(200); }
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map(); const logs = [];
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ")); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log("eval error", JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}-${name}.png`, Buffer.from(s.result.data, "base64")); console.log("saved", `${out}-${name}.png`); };
const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : "," + JSON.stringify(arg)})`);
const cam = async () => JSON.stringify(await dbg("cam"));
const touch = async (type, points) => send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i })) });
// A tap holds for 60 ms: a touchEnd dispatched in the same instant as its touchStart reaches no pointer event in headless Chrome.
const tapAt = async (p) => { await touch("touchStart", [p]); await sleep(60); await touch("touchEnd", []); };

await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 500 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Page.navigate", { url: origin + path });
await send("Page.bringToFront");
await sleep(5000);
console.log("dock:", await run(`(()=>{const i=document.getElementById('nameInput');i.value='ZOOMER';document.getElementById('gateForm').requestSubmit();return 1})()`));
for (let i = 0; i < 40 && !(await dbg("p1")); i++) await sleep(500);
await sleep(1500);
console.log("system cam", await cam());
await shot("1-system");

// Tap a planet: the tween to the planet level, sampled mid-way (every frame orthographic).
await run(`window.__probe=[];for(const t of ['pointerdown','pointerup','pointercancel','touchstart','touchend']) document.addEventListener(t,(e)=>window.__probe.push(t+'@'+(e.target.id||e.target.tagName)+'@'+Math.round(e.clientX||0)+','+Math.round(e.clientY||0)),true); 1`);
const p1 = await dbg("p1");
console.log("p1 at", p1);
await tapAt(p1);
await sleep(250); console.log("mid-tween", await cam(), await run(`JSON.stringify(window.__probe)`));
await sleep(600); console.log("planet cam", await cam(), JSON.stringify(await dbg("focus")));
await shot("2-planet");

// Tap the planet again: the surface level.
const p1b = await dbg("p1");
await tapAt(p1b);
await sleep(900); console.log("surface cam", await cam(), JSON.stringify(await dbg("focus")));
await shot("3-surface");

// Pinch out twice: back to the planet, then the system.
const pinch = async (from, to) => { const c = [+W / 2, +H / 2]; await touch("touchStart", [[c[0] - from, c[1]], [c[0] + from, c[1]]]); for (let k = 1; k <= 6; k++) { const d = from + ((to - from) * k) / 6; await touch("touchMove", [[c[0] - d, c[1]], [c[0] + d, c[1]]]); await sleep(30); } await touch("touchEnd", []); };
await pinch(200, 100); await sleep(900); console.log("after pinch out", JSON.stringify(await dbg("focus")), await cam());
await shot("4-planet-again");
await pinch(200, 100); await sleep(900); console.log("after pinch out 2", JSON.stringify(await dbg("focus")));

// The hub as a station focus, and out again.
const hub = await dbg("hub");
console.log("hub at", hub, "pick", JSON.stringify(await dbg("pick", hub)));
await tapAt(hub); await sleep(300);
await tapAt(hub);
await sleep(900); console.log("station", JSON.stringify(await dbg("focus")), await cam());
await shot("5-station");
await dbg("zoomOut"); await sleep(900); console.log("back", JSON.stringify(await dbg("focus")));

// Rotate right and tilt: tweens of azimuth and elevation.
await dbg("rotate", 1); await sleep(150); console.log("mid-turn", await cam()); await sleep(400); console.log("turned", await cam());
await shot("6-rotated");
await dbg("tilt", true); await sleep(500); console.log("tilted", await cam());
await shot("7-tilted");
await dbg("tilt", false); await dbg("rotate", -1); await sleep(600);

// The cockpit: the morph, sampled, azimuth constant.
await dbg("pilot", true);
for (const ms of [100, 250, 400]) { await sleep(ms === 100 ? 100 : 150); console.log(`morph +${ms}`, await cam()); }
await sleep(400); console.log("cockpit", await cam());
await shot("8-cockpit");

// Damping: thrust with W for 2 s, release, watch the speed; then off, thrust, release, watch.
const key = (k, type) => send("Input.dispatchKeyEvent", { type, key: k, code: "KeyW", text: type === "keyDown" ? k : undefined });
await key("w", "keyDown"); await sleep(2500); await key("w", "keyUp");
await sleep(300); const v0 = (await dbg("ship")).v; await sleep(3000); const v1 = (await dbg("ship")).v;
console.log(`damping on: v ${v0 | 0} -> ${v1 | 0} after 3 s`, JSON.stringify(await dbg("ship")));
await run(`document.getElementById('btnDamping').click()`); await sleep(400);
await key("w", "keyDown"); await sleep(2500); await key("w", "keyUp");
await sleep(300); const v2 = (await dbg("ship")).v; await sleep(3000); const v3 = (await dbg("ship")).v;
console.log(`damping off: v ${v2 | 0} -> ${v3 | 0} after 3 s`, JSON.stringify(await dbg("ship")));
await shot("9-pilot-telemetry");

// Drag to boost: one finger from the centre toward the upper right, held.
const c = [+W / 2, +H / 2];
await touch("touchStart", [c]); for (let k = 1; k <= 8; k++) { await touch("touchMove", [[c[0] + k * 15, c[1] - k * 10]]); await sleep(40); }
await sleep(800); console.log("boosting", JSON.stringify(await dbg("ship")));
await shot("10-boost");
await touch("touchEnd", []); await sleep(100); console.log("gesture after release", JSON.stringify(await dbg("gesture")));
await sleep(600); console.log("released", JSON.stringify(await dbg("ship")));

// Tap to navigate: a tap on planet 2 from the stick.
await run(`document.getElementById('btnDamping').click()`); await sleep(300);
await dbg("pilotZoom", 4); await sleep(300);
let target = null;
for (const idn of ["p1", "p2", "p3", "hub"]) { const q = await dbg(idn); if (q && q[0] > 40 && q[0] < +W - 40 && q[1] > 120 && q[1] < +H - 120) { target = [idn, q]; break; } }
console.log("navigate target", JSON.stringify(target));
if (target) await tapAt(target[1]);
else { console.log("no body on screen; tapping nothing"); }
await sleep(1500); console.log("navigating", JSON.stringify(await dbg("ship")), await run(`document.getElementById('ship').textContent`));
await shot("11-navigate");
await sleep(8000); console.log("later", JSON.stringify(await dbg("ship")));
await run(`window.__dbg('pilot', false)`); await sleep(900); console.log("left cockpit", await cam(), JSON.stringify(await dbg("focus")));
await shot("12-back");
console.log("console:", logs.slice(0, 12));
ws.close(); chrome.kill(); process.exit(0);
