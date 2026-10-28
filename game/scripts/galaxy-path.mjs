// Drives the galaxy level (plan 41) in one headless Chrome tab over CDP: zoom out of the system to
// the galaxy, the View menu's Galaxy row, a neighbour selected and the large button, the warp
// ordered with the mark running the lane, the arrival stepping into the new sector's system.
// Usage: node galaxy-path.mjs <origin> <worldPath> <outPrefix> [w] [h]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8790", path = "/w/galaxytest", out = "gp", W = "1200", H = "800"] = process.argv;
const PORT = 9337;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR || "/tmp"}/exo-galaxy-${Date.now()}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "--use-angle=metal", "--enable-unsafe-swiftshader",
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
const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}-${name}.png`, Buffer.from(s.result.data, "base64")); console.log("saved", `${out}-${name}.png`); };
const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : "," + JSON.stringify(arg)})`);
let fails = 0;
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) fails++; };
const kb = async (code, key) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key, code }); await send("Input.dispatchKeyEvent", { type: "keyUp", key, code }); };
const touch = async (type, points) => send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i })) });
const tapAt = async (p) => { await touch("touchStart", [p]); await sleep(60); await touch("touchEnd", []); };

await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 500 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Page.navigate", { url: origin + path });
await send("Page.bringToFront");
await sleep(4000);
await run(`(()=>{const i=document.getElementById('nameInput');i.value='WARPER';document.getElementById('gateForm').requestSubmit();return 1})()`);
for (let i = 0; i < 40 && !(await dbg("p1")); i++) await sleep(500);
await sleep(1500);

// Zoom out of the system: the galaxy level, overhead, the current sector ringed at the centre.
await kb("Minus", "-"); await sleep(1000);
const g0 = await dbg("galaxy"), cam0 = await dbg("cam");
check(`- from the system reaches the galaxy (${JSON.stringify(await dbg("focus"))}, el ${cam0.el}, ${g0.halfUnits.toFixed(2)} lane units of half-height)`, (await dbg("focus")).kind === "galaxy" && Math.round(cam0.el) === 90 && g0.halfUnits >= 2.5);
const onScreen = (s) => s.at[0] > 0 && s.at[0] < +W && s.at[1] > 0 && s.at[1] < +H;
check(`every lane neighbour is in view (${g0.neighbours.map((n) => g0.sectors[n].at.slice(0, 2).map((v) => v | 0)).join("; ")})`, g0.neighbours.every((n) => onScreen(g0.sectors[n])));
check(`the shown sector is home (${g0.viewed} of ${g0.count}; ${g0.neighbours.length} lanes)`, g0.viewed === g0.home && g0.neighbours.length >= 1);
const cur = g0.sectors[g0.viewed];
check(`the current sector sits at the frame centre (${cur.at.map((v) => v | 0)})`, Math.abs(cur.at[0] - +W / 2) < 4 && Math.abs(cur.at[1] - +H / 2) < 4);
const labels = await dbg("labels");
check(`one label, the current sector (${labels.join(" | ")})`, labels.length === 1 && labels[0].startsWith(cur.name.toUpperCase()));
await run(`document.getElementById('btnView').click()`); await sleep(200);
const viewRows = await dbg("menuRows", "view");
check(`the View menu lists six levels with Galaxy first and marked (${viewRows.map((r) => r.id + (r.on ? "*" : "")).join(", ")})`, viewRows.length === 6 && viewRows[0].id === "galaxy" && viewRows[0].on);
await run(`window.__dbg('menu', null)`); await sleep(200);
await shot("1-galaxy");
console.log("catalog:", await run(`document.getElementById('catalog').textContent.split('\\n').slice(0,5).join(' | ')`));

// Select a neighbour: the label moves, the telemetry shows it, the large button reads WARP TO.
const to = g0.neighbours[0], far = g0.sectors.find((s) => s.index !== g0.viewed && !g0.neighbours.includes(s.index)).index;
await dbg("selectSector", far); await sleep(300);
check(`a sector without a lane: the large button reads NO LANE, dim (${await dbg("enterLabel")}, disabled ${await run(`document.getElementById('btnEnter').disabled`)})`, (await dbg("enterLabel")) === "NO LANE" && (await run(`document.getElementById('btnEnter').disabled`)) === true);
await dbg("selectSector", to); await sleep(300);
const toName = g0.sectors[to].name.toUpperCase();
check(`a lane neighbour: WARP TO ${toName} (${await dbg("enterLabel")})`, (await dbg("enterLabel")) === `WARP TO ${toName}` && (await run(`document.getElementById('btnEnter').disabled`)) === false);
check(`the label follows the selection (${(await dbg("labels")).join(" | ")})`, (await dbg("labels")).length === 1 && (await dbg("labels"))[0].startsWith(toName));
console.log("catalog:", await run(`document.getElementById('catalog').textContent.split('\\n').slice(0,10).join(' | ')`));
await run(`document.getElementById('btnGo').click()`); await sleep(200);
const goRows = await dbg("menuRows", "go");
check(`the Go menu lists the warp lanes (${goRows.map((r) => r.text).join(", ")})`, goRows.some((r) => r.text === `Warp to ${g0.sectors[to].name}`));
await shot("1b-go-menu");
await run(`window.__dbg('menu', null)`); await sleep(200);

// Enter orders the warp: the ship flies to the edge, then runs the lane; the view stays at the galaxy with the mark on the lane.
await kb("Enter", "Enter"); await sleep(800);
let ship = await dbg("ship");
check(`the warp order is taken (order ${ship.order}, exe ${ship.exe})`, ship.order === "warp");
for (let i = 0; i < 300 && !(await dbg("ship")).warp; i++) await sleep(500);
ship = await dbg("ship");
check(`the ship entered the lane (${JSON.stringify(ship.warp)})`, !!ship.warp);
check(`the view stayed at the galaxy (${(await dbg("focus")).kind})`, (await dbg("focus")).kind === "galaxy");
await sleep(Math.max(500, ((ship.warp.t1 - ship.warp.t0) * 1000) / 2 - 1000));
const me = await dbg("me"), a = g0.sectors[g0.viewed].at, b = g0.sectors[to].at;
const along = me && Math.hypot(me[0] - a[0], me[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
check(`the mark runs the lane (${(along || 0).toFixed(2)} of the way from ${cur.name} to ${g0.sectors[to].name})`, along > 0.15 && along < 0.85);
await shot("2-warping");
console.log("ship block:", await run(`document.getElementById('ship').textContent.split('\\n').slice(0,3).join(' | ')`));
for (let i = 0; i < 200 && (await dbg("ship")).sector !== to; i++) await sleep(500);
await sleep(1200);
ship = await dbg("ship");
check(`the ship arrived in sector ${to} (${ship.sector})`, ship.sector === to && !ship.warp);
check(`the view stepped into the new sector's system (${JSON.stringify(await dbg("focus"))})`, (await dbg("focus")).kind === "system");
const g1 = await dbg("galaxy");
check(`the new sector is visited and shown (visited ${g1.visited.join(",")}, viewed ${g1.viewed})`, g1.visited.includes(to) && g1.viewed === to);
const log = await run(`document.getElementById('awaylog').textContent`);
console.log("log:", log.split("\n").slice(-3).join(" | "));
await shot("3-new-system");
console.log("catalog:", await run(`document.getElementById('catalog').textContent.split('\\n').slice(0,3).join(' | ')`));
await kb("Minus", "-"); await sleep(1000);
check(`- from the new system shows the galaxy ringed at the new sector (${(await dbg("galaxy")).viewed})`, (await dbg("focus")).kind === "galaxy" && (await dbg("galaxy")).viewed === to);
await shot("4-galaxy-after");
console.log("console:", logs.slice(0, 8));
console.log(fails ? `${fails} FAILED` : "all ok");
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
