// Drives the standalone builder (build.html) in headless Chrome over CDP: a tap lays a frame, the
// figure welds it, a quarter turn of the view turns the stored low side with it (plan 21), the
// hover outline, a right-click's delete shot, the camera control's wedges and the view from
// below. Usage: node builder-path.mjs <origin> <outPrefix> [w] [h]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8787", out = "bp", W = "1200", H = "800"] = process.argv;
const PORT = 9338;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR || "/tmp"}/exo-builder-${Date.now()}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "--use-angle=metal", "--enable-unsafe-swiftshader",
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
const shot = async (name, settle = 400) => { if (settle) await sleep(settle); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}-${name}.png`, Buffer.from(s.result.data, "base64")); console.log("saved", `${out}-${name}.png`); };
const mouse = (type, x, y, button = "left") => send("Input.dispatchMouseEvent", { type, x, y, button, clickCount: 1 });
const click = async (x, y, button = "left") => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y, button); await sleep(60); await mouse("mouseReleased", x, y, button); };
let fails = 0;
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) fails++; };
const st = () => run("window.__state()");
const key = async (code, k) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code }); };
const cellAt = (x, y, z = 0) => run(`window.__dbg(${x}, ${y}, ${z})`);

await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 2, mobile: +W < 500 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Page.navigate", { url: `${origin}/build.html` });
await sleep(4000);
await run(`localStorage.removeItem('exo.build'); localStorage.removeItem('exo.recent'); location.reload(); 1`); await sleep(3000);
await run(`document.getElementById('btnClear').click()`); await sleep(200);
check("the picker row shows the recent five and the drawer button", (await run(`document.querySelectorAll('#picker .pk').length`)) === 5 && !!(await run(`document.getElementById('btnDrawer')`)));
check("the camera control is in the page", !!(await run(`document.querySelector('#cam svg')`)));
check("no rotate, tilt or below buttons in the strip", (await run(`!document.getElementById('btnLeft') && !document.getElementById('btnTilt')`)) === true);

// A slope picked E placed in the N view stores E; after a quarter turn right, S.
await run(`window.__pick({ kind: 'slope', profile: 'straight', dir: 'E', layer: 0 })`);
let at = await cellAt(3, 3); await click(at[0], at[1]); await sleep(150);
let pieces = (await st()).pieces;
check(`a tap lays a slope with low side E in the N view (${pieces[0]?.dir})`, pieces.length === 1 && pieces[0].dir === "E");
await key("KeyE", "e"); await sleep(600);
check(`E turns the view right (az ${(await run("window.__cam()")).az})`, Math.round((await run("window.__cam()")).az) === 135);
at = await cellAt(7, 6); await click(at[0], at[1]); await sleep(150);
pieces = (await st()).pieces;
check(`the same pick at azimuth 135 stores S (${pieces[1]?.dir})`, pieces.length === 2 && pieces[1].dir === "S");
await shot("1-turned");
await key("KeyQ", "q"); await sleep(600);

// Hover: the face a placement would attach to is outlined; with the delete tool, the block.
at = await cellAt(3, 3, 0.5); await mouse("mouseMoved", at[0], at[1]); await sleep(120);
let hv = (await st()).hover;
check(`hovering the slope outlines the face it would attach to (hit ${JSON.stringify(hv?.hit)}, cell ${JSON.stringify(hv?.cell)})`, !!hv && !!hv.hit && hv.loop && hv.cell && [0, 1, 2].filter((k) => hv.cell[k] !== hv.hit[k]).length === 1);
await shot("2-hover-face", 0);
await key("KeyX", "x"); await mouse("mouseMoved", at[0] + 1, at[1]); await sleep(120);
hv = (await st()).hover;
check("with the delete tool the block is outlined", !!hv && hv.del && hv.box);
await key("KeyX", "x");

// The figure welds the frames, each leg eased (the sim's rule; here the trip's time holds).
for (let i = 0; i < 80 && (await st()).pieces.some((q) => !q.welded); i++) await sleep(250);
check("the figure welded both frames", (await st()).pieces.every((q) => q.welded));

// A right-click fires a shot; the piece goes when it lands; the tool stays build.
const far = await cellAt(7, 6, 0.5);
await click(far[0], far[1], "right"); await sleep(50);
let s0 = await st();
check(`a right-click fires a shot (${s0.shots} in flight) and leaves the block until it lands`, s0.shots === 1 && s0.pieces.length === 2);
await shot("3-shot-in-flight", 0);
for (let i = 0; i < 40 && (await st()).pieces.length === 2; i++) await sleep(100);
s0 = await st();
check("the block is gone once the shot lands, the metal back in the pool", s0.pieces.length === 1 && s0.pool === 19);
check("the tool stayed on build", (await run("document.getElementById('status').textContent")).includes("TOOL: BUILD"));

// The camera control: wedges turn and tilt; the bottom wedge goes on to the view from below (a building mode).
const cc = await run("window.__camctl()");
await click(cc.x + cc.w * 0.15, cc.y + cc.h / 2); await sleep(500);
check(`left wedge turns a quarter left (az ${(await run("window.__cam()")).az})`, Math.round((await run("window.__cam()")).az) === 315);
await click(cc.x + cc.w / 2, cc.y + cc.h * 0.85); await sleep(500);
check(`bottom wedge from 30 goes below (el ${(await run("window.__cam()")).el})`, Math.round((await run("window.__cam()")).el) === -30);
await shot("4-below");
await click(cc.x + cc.w / 2, cc.y + cc.h * 0.15); await sleep(500);
await click(cc.x + cc.w / 2, cc.y + cc.h * 0.15); await sleep(500);
check(`two top wedges reach 60 (el ${(await run("window.__cam()")).el})`, Math.round((await run("window.__cam()")).el) === 60);

// The drawer: the full set, a choice puts the piece at the head of the recent five, kept in localStorage.
await run(`document.getElementById('btnDrawer').click()`); await sleep(400);
check(`the drawer lists the layers, colours, kinds and every block (${await run("document.querySelectorAll('#drawer .pk, #drawer .blk').length")})`, (await run("document.querySelectorAll('#drawer .pk').length")) === 11 && (await run("document.querySelectorAll('#drawer .blk').length")) === 17);
// The profile and the orientation are controls under the row: [ ] step the profile, R turns the low side; the ghost follows.
const kb = async (code, key) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key, code }); await send("Input.dispatchKeyEvent", { type: "keyUp", key, code }); };
await run(`window.__pick({ kind: "slope", profile: "straight", dir: "E" })`);
await kb("BracketRight", "]"); await kb("KeyR", "r"); await kb("KeyR", "r"); await sleep(100);
const pc = await run(`window.__picker("none")`);
check(`] and R twice read convex, low side W (${pc.profile} ${pc.dir}) with the convex button lit`, pc.profile === "convex" && pc.dir === "W" && pc.controls.find((c) => c.id === "Profile convex")?.on);
await shot("5b-controls");
await shot("5-drawer");
await run(`document.querySelector('#drawer .blk[data-block=pad]').click()`); await sleep(300);
const recent = JSON.parse(await run("localStorage.getItem('exo.recent')"));
check(`choosing the landing pad closes the drawer and heads the recent five (${recent.map((u) => u.kind).join(", ")})`, (await run("document.getElementById('drawer').hidden")) === true && recent[0].block === "pad" && recent[0].kind === "flat");
await run(`window.__pick({ layer: 1 })`);
at = await cellAt(5, 5, 1); await click(at[0], at[1]); await sleep(150);
const padPiece = (await st()).pieces.find((q) => q.kind === "flat");
check(`a pad laid from layer 2 lands on the foundation (z ${padPiece?.z})`, padPiece && padPiece.z === 0);
console.log("console:", logs.slice(0, 8));
console.log(fails ? `${fails} FAILED` : "all ok");
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
