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
let fails = 0;
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) fails++; };
const mouse = async (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra });
const click = async (x, y) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y); await sleep(60); await mouse("mouseReleased", x, y); };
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

// The new controls (plan 20): three menus bottom left, the camera control bottom centre, no stick buttons.
check("no on-screen stick buttons", (await run(`document.getElementById('stick')`)) === null);
check("View, Go and More buttons in the bar", JSON.stringify(await dbg("strip")).includes("btnView") && JSON.stringify(await dbg("strip")).includes("btnGo") && JSON.stringify(await dbg("strip")).includes("btnMore"));
await run(`document.getElementById('btnView').click()`); await sleep(200);
const viewRows = await dbg("menuRows", "view");
check(`View menu lists the six levels, Galaxy first, with System marked (${viewRows.map((r) => r.id + (r.on ? "*" : "")).join(", ")})`, viewRows.length === 6 && viewRows[0].id === "galaxy" && viewRows.find((r) => r.id === "system")?.on);
await shot("1b-view-menu");
await run(`document.querySelector('#viewMenu [data-level="planet"]').click()`); await sleep(900);
check(`View menu's Planet frames a planet (${JSON.stringify(await dbg("focus"))})`, (await dbg("focus")).kind === "planet");
check("Below is refused outside a building mode", (await dbg("below", true)) === false && (await dbg("elev")).shown === 90);
const kb = async (code, key) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key, code }); await send("Input.dispatchKeyEvent", { type: "keyUp", key, code }); };
await kb("Minus", "-"); await sleep(900);
check("- steps back to the system", (await dbg("focus")).kind === "system");
await kb("Equal", "="); await sleep(900);
check(`+ steps in to a planet or the hub (${JSON.stringify(await dbg("focus"))})`, (await dbg("focus")).kind !== "system");
await kb("Minus", "-"); await sleep(900);
// The galaxy (plan 41): - from the system reaches it, overhead; + on the current sector returns to the system.
await kb("Minus", "-"); await sleep(900);
check(`- from the system reaches the galaxy (${JSON.stringify(await dbg("focus"))}, el ${(await dbg("cam")).el})`, (await dbg("focus")).kind === "galaxy" && Math.round((await dbg("cam")).el) === 90);
await shot("1d-galaxy");
await kb("Equal", "="); await sleep(900);
check(`+ at the galaxy on the current sector returns to the system (${JSON.stringify(await dbg("focus"))})`, (await dbg("focus")).kind === "system");

// The camera control: a tap on a wedge turns or tilts; a swipe turns and tilts with the finger and snaps.
const cc = await dbg("camctl");
console.log("camctl", JSON.stringify(cc));
await click(cc.x + cc.w * 0.15, cc.y + cc.h / 2); await sleep(500);
check(`left wedge turns a quarter left (az ${(await dbg("cam")).az})`, Math.round((await dbg("cam")).az) === 315);
await click(cc.x + cc.w * 0.85, cc.y + cc.h / 2); await sleep(500);
check(`right wedge turns back (az ${(await dbg("cam")).az})`, Math.round((await dbg("cam")).az) === 45);
await click(cc.x + cc.w / 2, cc.y + cc.h * 0.15); await sleep(500);
check(`top wedge tilts up to 60 (el ${(await dbg("cam")).el})`, Math.round((await dbg("cam")).el) === 60);
await click(cc.x + cc.w / 2, cc.y + cc.h * 0.85); await sleep(500);
await click(cc.x + cc.w / 2, cc.y + cc.h * 0.85); await sleep(500);
check(`bottom wedge twice stops at the ground outside a building mode (el ${(await dbg("cam")).el})`, Math.round((await dbg("cam")).el) === 30);
await mouse("mouseMoved", cc.x + cc.w / 2, cc.y + cc.h / 2); await mouse("mousePressed", cc.x + cc.w / 2, cc.y + cc.h / 2);
for (let k = 1; k <= 8; k++) { await mouse("mouseMoved", cc.x + cc.w / 2 + k * 9, cc.y + cc.h / 2 - k * 3); await sleep(30); }
const midSwipe = await dbg("cam");
await shot("1c-camctl-swipe");
await mouse("mouseReleased", cc.x + cc.w / 2 + 72, cc.y + cc.h / 2 - 24); await sleep(600);
const afterSwipe = await dbg("cam");
check(`a swipe turns freely (az ${midSwipe.az.toFixed(1)}, el ${midSwipe.el.toFixed(1)} mid-drag) and snaps on release to the nearest quarter and stop (az ${afterSwipe.az}, el ${afterSwipe.el})`, midSwipe.az > 60 && midSwipe.az < 130 && midSwipe.el > 40 && midSwipe.el < 58 && Math.round(afterSwipe.az) === 135 && Math.round(afterSwipe.el) === 60);
await dbg("rotate", -1); await dbg("tilt", false); await sleep(500);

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
const pinch = async (from, to) => { const c = [+W / 2, +H / 2]; const fit = Math.min(1, (+W / 2 - 20) / from); from *= fit; to *= fit; await touch("touchStart", [[c[0] - from, c[1]], [c[0] + from, c[1]]]); for (let k = 1; k <= 6; k++) { const d = from + ((to - from) * k) / 6; await touch("touchMove", [[c[0] - d, c[1]], [c[0] + d, c[1]]]); await sleep(30); } await touch("touchEnd", []); };
await pinch(200, 100); await sleep(900); console.log("after pinch out", JSON.stringify(await dbg("focus")), await cam());
await shot("4-planet-again");
await pinch(200, 100); await sleep(900); console.log("after pinch out 2", JSON.stringify(await dbg("focus")));
await dbg("world", false); console.log("system stars after the pinches", (await dbg("stars")).count); await dbg("world", true);

// The hub as a station focus, and out again.
const hub = await dbg("hub");
console.log("hub at", hub, "pick", JSON.stringify(await dbg("pick", hub)));
await tapAt(hub); await sleep(300);
await tapAt(hub);
await sleep(900); console.log("station", JSON.stringify(await dbg("focus")), await cam());
await shot("5-station");
if ((await dbg("focus")).kind !== "structure") { console.log("the hub taps missed at this size; framing the hub directly"); await dbg("focus", { kind: "structure", id: "hub" }); await sleep(900); }
check("Below is allowed in structure view", (await dbg("below", true)) === true);
await sleep(500); check(`below view at -30 in structure view (el ${(await dbg("cam")).el})`, Math.round((await dbg("cam")).el) === -30);
await shot("5b-station-below");
await dbg("below", false); await sleep(500);
await dbg("zoomOut"); await sleep(900); console.log("back", JSON.stringify(await dbg("focus")));
check("leaving the building mode drops the below view", (await dbg("elev")).shown >= 30);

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
await dbg("world", false); console.log("cockpit stars at rest", (await dbg("stars")).count, "opacity", await run(`window.__dbg('skyFov')`)); await dbg("world", true);

// The sky camera following the ship is pinned (plan 39): a fixed point five system radii out on the follow axis, turned to the ship with
// the cockpit's lens, so the ship's motion turns it: thrust, then two samples of the stars a second apart differ; at rest at the system level they do not.
const skyPose = await dbg("sky"); console.log("sky in the cockpit", JSON.stringify(skyPose));
check(`the sky camera is pinned five system radii out, pointed at the ship (${skyPose.dist.toFixed(2)} radii, lens ${skyPose.fovDeg.toFixed(3)} deg)`, Math.abs(skyPose.dist - 5) < 0.01 && skyPose.fovDeg < 1 && Math.hypot(skyPose.at[0] - (await dbg("cam")).centre[0], skyPose.at[1] + (await dbg("cam")).centre[1]) < 1);
const keyW = (type) => send("Input.dispatchKeyEvent", { type, key: "w", code: "KeyW", text: type === "keyDown" ? "w" : undefined });
await keyW("keyDown"); await sleep(1500);
await dbg("world", false); await sleep(100);
const skyA = await dbg("stars"); await shot("8b-sky-a"); await sleep(1000); const skyB = await dbg("stars"); await shot("8c-sky-b");
await dbg("world", true);
await keyW("keyUp");
const setA = new Set(skyA.points), moved = skyB.points.filter((q) => !setA.has(q)).length;
check(`the stars move behind the moving ship (${skyA.count} bright pixels, ${moved} of ${skyB.points.length} sampled positions changed in a second)`, skyA.count > 5 && moved > skyB.points.length * 0.5);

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

// The Go menu: Home base at the top, then the recent destinations, most recent first; a choice sends the order.
await dbg("order", { kind: "planet", id: "p2" }); await sleep(300);
await dbg("order", { kind: "planet", id: "p1" }); await sleep(300);
const recent = await dbg("recent");
console.log("recent", JSON.stringify(recent.go));
await run(`document.getElementById('btnGo').click()`); await sleep(200);
const goRows = (await dbg("menuRows", "go")).filter((r) => !r.text.startsWith("Warp to"));
console.log("go rows", JSON.stringify(goRows.map((r) => r.text)));
check("Go menu opens with Home base first", goRows.length >= 1 && goRows[0].text === "Home base");
await shot("13-go-menu");
check(`the recent destinations follow, most recent first (${goRows.map((r) => r.text).join(", ")})`, goRows.length === 3 && /1$/.test(goRows[1].text) && /2$/.test(goRows[2].text));
await run(`document.querySelectorAll('#goMenu .row')[2].click()`); await sleep(500);
const sh = await dbg("ship");
check(`choosing a recent destination sends the go order (order ${sh.order}, exe ${sh.exe})`, sh.order === "go");
await run(`document.getElementById('btnGo').click()`); await sleep(200);
await run(`document.querySelectorAll('#goMenu .row')[0].click()`); await sleep(500);
check(`Home base sends a haul (order ${(await dbg("ship")).order})`, (await dbg("ship")).order === "haul");

// The sky is fixed at the system level: two samples at rest match.
await dbg("focus", { kind: "system", id: null }); await sleep(900);
await dbg("world", false); await sleep(100);
const sysA = await dbg("stars"); await sleep(700); const sysB = await dbg("stars");
await dbg("world", true);
check(`the system level's sky stays put (${sysA.count} and ${sysB.count} bright pixels, ${sysB.points.filter((q) => !new Set(sysA.points).has(q)).length} moved)`, Math.abs(sysA.count - sysB.count) < 5 && sysB.points.filter((q) => !new Set(sysA.points).has(q)).length < 5);
console.log("console:", logs.slice(0, 12));
console.log(fails ? `${fails} FAILED` : "all ok");
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
