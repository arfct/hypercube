// Drives the game with a scripted controller (plan 38) in one headless Chrome tab over CDP:
// navigator.getGamepads is overridden in the page with a fake standard-mapping pad, so the poll
// in the frame loop sees it. Checks the CONTROLLER line, the left stick turning and thrusting
// the ship, the left trigger braking, B releasing the stick, A as the large button, the bumpers
// stepping the zoom path, a touch handing the input back; and the telemetry's body blocks at the
// system level (every body, nearest first, with its distance) and at the planet level (the nearest
// in full). Usage: node gamepad-path.mjs <origin> <worldPath> <outPrefix> [w] [h]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8787", path = "/w/padtest", out = "gp", W = "1200", H = "800"] = process.argv;
const PORT = 9338;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR || "/tmp"}/exo-pad-${Date.now()}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "--use-angle=metal", "--enable-unsafe-swiftshader",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = [];
for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {} await sleep(200); }
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map(); const logs = [];
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log("eval error", JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const shot = async (name) => { await sleep(400); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}-${name}.png`, Buffer.from(s.result.data, "base64")); console.log("saved", `${out}-${name}.png`); };
const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : "," + JSON.stringify(arg)})`);
let fails = 0;
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) fails++; };
const until = async (label, fn, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) { check(`${label} (${((Date.now() - t0) / 1000).toFixed(1)} s)`, true); return v; } await sleep(300); } check(label, false); return null; };
const catalog = () => run(`document.getElementById('catalog').textContent`);
// The fake pad: axes and buttons set from here; the page's poll reads it each frame.
const pad = (axes = [0, 0, 0, 0], down = []) => run(`(()=>{const p=window.__pad;p.axes=${JSON.stringify(axes)};p.buttons=Array.from({length:17},(_,i)=>({pressed:${JSON.stringify(down)}.includes(i),touched:false,value:${JSON.stringify(down)}.includes(i)?1:0}));return 1})()`);
const press = async (i) => { await pad([0, 0, 0, 0], [i]); await sleep(150); await pad(); await sleep(150); };

await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 500 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Page.navigate", { url: origin + path });
await send("Page.bringToFront");
await sleep(5000);
await run(`(()=>{const i=document.getElementById('nameInput');i.value='PADDER';document.getElementById('gateForm').requestSubmit();return 1})()`);
await until("docked", async () => (await dbg("ship"))?.landed === "hub");
await sleep(1500);

// 1. The system level: every body as a block, nearest first, each with its distance.
const cat1 = await catalog();
const bodies = [...cat1.matchAll(/BODY: (.+)\n(?:\s*TYPE: .+\n\s*ORES: .+\n)?\s*DIST: (\S+)/g)].map((m) => ({ name: m[1].trim(), dist: m[2] }));
const planets = (cat1.match(/BODIES: \d+ \/ (\d+)/) || [])[1];
console.log("system bodies:", JSON.stringify(bodies), "of", planets);
const dists = bodies.map((b) => Number(b.dist));
check(`system level lists every body (${bodies.length} of ${planets}) with a distance, nearest first`, bodies.length === Number(planets) && dists.every((d, i) => Number.isFinite(d) && (i === 0 || d >= dists[i - 1])));
check("at the system level the blocks are compact (no ATMO line)", !/ATMO:/.test(cat1));
await shot("1-system-bodies");

// 2. The controller: no CONTROLLER line without one; the fake pad brings the line.
check("no CONTROLLER line before a pad", !/CONTROLLER/.test(cat1));
await run(`window.__pad={id:'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',index:0,connected:true,mapping:'standard',timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};navigator.getGamepads=()=>[window.__pad];1`);
await until("CONTROLLER line in the telemetry", async () => (await dbg("gamepad"))?.line);
console.log("line:", (await dbg("gamepad")).line);
check("the line names the pad and reads IDLE before any input", /CONTROLLER: XBOX WIRELESS CONTROLLER\s+IDLE/.test((await dbg("gamepad")).line));

// 3. The bumpers step the zoom path: RB in to the hub or a planet, LB out.
await press(5); await sleep(900);
const f1 = await dbg("focus");
check(`RB steps the zoom path in (${JSON.stringify(f1)})`, f1.kind !== "system");
const cat2 = await catalog();
const blocks2 = (cat2.match(/BODY: /g) || []).length;
check(`off the system level one body block, the nearest, in full (${blocks2} block, ${/ATMO:/.test(cat2) ? "with" : "without"} ATMO)`, blocks2 === 1);
if (f1.kind === "planet") await shot("2-planet-nearest-body");
await press(4); await sleep(900);
check(`LB steps back out (${(await dbg("focus")).kind})`, (await dbg("focus")).kind === "system");
await dbg("focus", { kind: "planet", id: "p1" }); await sleep(900);
await shot("2-planet-nearest-body");
check("the active pad reads without IDLE after a press", !/IDLE/.test((await dbg("gamepad")).line));

// 4. The left stick: forward and right takes the stick, thrusts and turns the ship.
const before = await dbg("ship");
await pad([0.8, -0.9, 0, 0]);
await until("a stick deflection takes the stick (pilot on)", async () => (await dbg("ship"))?.pilot, 5000);
await sleep(1500);
const during = await dbg("ship"), gp = await dbg("gamepad");
console.log("before", JSON.stringify({ h: before.heading, v: before.v, thrust: before.thrust }), "during", JSON.stringify({ h: during.heading, v: during.v, thrust: during.thrust }), "pad", JSON.stringify(gp));
check(`the ship thrusts under the stick (thrust ${during.thrust}, speed ${during.v | 0})`, during.thrust > 0.5 && during.v > 0);
check(`the ship turns under the stick (heading ${before.heading.toFixed(2)} to ${during.heading.toFixed(2)})`, Math.abs(during.heading - before.heading) > 0.3);
check(`the pad reads turn ${gp.turn.toFixed(2)}, thrust ${gp.thrust.toFixed(2)}`, gp.turn > 0.5 && gp.thrust > 0.5);
await shot("3-stick-thrust");
await pad(); await sleep(700);
check(`release reads thrust 0 (${(await dbg("ship")).thrust})`, (await dbg("ship")).thrust === 0);
// The right trigger thrusts, the left brakes.
await pad([0, 0, 0, 0], [7]); await sleep(600);
check(`the right trigger thrusts (${(await dbg("ship")).thrust})`, (await dbg("ship")).thrust > 0.5);
await pad([0, 0, 0, 0], [6]); await sleep(300);
check(`the left trigger brakes (pad thrust ${(await dbg("gamepad")).thrust})`, (await dbg("gamepad")).thrust < 0);
await pad(); await sleep(300);

// 5. B releases the stick; A is the large button; a touch hands the input back to touch.
await press(1); await sleep(600);
check(`B hands the ship back (pilot ${(await dbg("ship")).pilot}, cockpit off)`, !(await dbg("ship")).pilot && !(await dbg("cam")).pinned);
await press(9); await sleep(200);
check("Start opens the More menu", await run(`!document.getElementById('menu').hidden`));
await press(1); await sleep(200);
check("B closes it", await run(`document.getElementById('menu').hidden`));
await dbg("focus", { kind: "system" }); await sleep(900);
await dbg("send", { type: "order", kind: "haul" });
await until("the ship is back at the hub", async () => (await dbg("ship"))?.landed === "hub", 120000);
await sleep(500);
check(`the large button reads ENTER HUB (${await dbg("enterLabel")})`, (await dbg("enterLabel")) === "ENTER HUB");
await press(0); await sleep(900);
check(`A presses the large button: structure view (${(await dbg("focus")).kind})`, (await dbg("focus")).kind === "structure");
await press(1); await sleep(900);
check(`B leaves (${(await dbg("focus")).kind})`, (await dbg("focus")).kind === "system");
await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: +W / 2, y: +H / 3, id: 0 }] }); await sleep(60); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(300);
check(`a touch on the view hands the input back (${(await dbg("gamepad")).line})`, /IDLE/.test((await dbg("gamepad")).line));
console.log("console:", logs.slice(0, 6));
console.log(fails ? `${fails} FAILED` : "all ok");
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
