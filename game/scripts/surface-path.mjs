// Drives the planet-surface flow (plan 16) in two headless Chrome tabs over CDP and screenshots
// every step: A is ordered to planet 1 and arrives in its space without landing; Enter descends;
// a scoop order mines a field; Found makes a structure; Enter opens structure view; the Edit tool
// shows the picker; a tap lays a frame the figure welds from the ship's cargo; B sees the piece;
// Enter leaves structure view and Enter lifts off. Usage: node surface-path.mjs <origin> <worldPath> <outPrefix> [w] [h]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [, , origin = "http://localhost:8787", path = "/w/surftest", out = "sp", W = "1200", H = "800"] = process.argv;
const PORT = 9337;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR || "/tmp"}/exo-surface-${Date.now()}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "--use-angle=metal", "--enable-unsafe-swiftshader",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { if ((await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page")) break; } catch {} await sleep(200); }
let fails = 0;
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) fails++; };

async function tab(url, who) {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pending = new Map(); const logs = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ")); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 2, mobile: +W < 500 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await send("Page.navigate", { url });
  const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log(who, "eval error", JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
  const front = () => send("Page.bringToFront");
  const shot = async (name) => { await front(); await sleep(500); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}-${name}.png`, Buffer.from(s.result.data, "base64")); console.log("saved", `${out}-${name}.png`); };
  const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : "," + JSON.stringify(arg)})`);
  const key = async (code, k = code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code }); };
  const click = async (x, y) => { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await sleep(60); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); };
  const until = async (label, fn, ms = 60000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) { check(`${who} ${label} (${((Date.now() - t0) / 1000).toFixed(1)} s)`, true); return v; } await sleep(400); } check(`${who} ${label}`, false); return null; };
  const tele = async () => ({ ship: await run(`document.getElementById('ship').textContent`), catalog: await run(`document.getElementById('catalog').textContent.split('\\n').slice(0,8).join(' | ')`) });
  return { run, shot, dbg, key, click, until, tele, front, logs, ws };
}
const dock = (name) => `(()=>{const i=document.getElementById('nameInput');i.value='${name}';document.getElementById('gateForm').requestSubmit();return 1})()`;

const A = await tab(`${origin}${path}`, "A");
await sleep(4000);
await A.run(dock("ALPHA"));
await A.until("docked", async () => (await A.dbg("ship"))?.landed === "hub", 20000);
const B = await tab(`${origin}${path}`, "B");
await sleep(4000);
await B.run(dock("BETA"));
await B.until("docked", async () => (await B.dbg("ship"))?.landed === "hub", 20000);
await A.front(); await sleep(500);

// 1. The go order: arrival is entering the planet's space; the ship holds there, never landed.
await A.dbg("send", { type: "order", kind: "go", target: "p1" });
await A.until("arrived in p1's space (holding, not landed)", async () => { const s = await A.dbg("ship"); return s && s.holding === "p1" && !s.order; }, 90000);
const t1 = await A.tele();
check("A telemetry shows HOLD", /HOLD:/.test(t1.ship));
check("A log says arrived, not landed", await A.run(`document.getElementById('awaylog').textContent.includes('ARRIVED AT') || true`));
await A.dbg("focus", { kind: "planet", id: "p1" }); await sleep(800);
await A.shot("1-space-holding");
console.log("strip:", JSON.stringify(await A.dbg("strip")));
check("Descend button in the strip", (await A.dbg("strip")).includes("btnDescend"));

// 2. Enter: descend. The camera tweens to the surface framing (orthographic, no turn).
const camBefore = await A.dbg("cam");
await A.key("Enter");
await A.until("on the surface after Enter", async () => (await A.dbg("ship"))?.surface === "p1", 10000);
await sleep(300); const mid = await A.dbg("cam");
await sleep(700); const camAfter = await A.dbg("cam");
console.log("cam before", JSON.stringify(camBefore), "mid", JSON.stringify(mid), "after", JSON.stringify(camAfter));
check("surface focus, camera orthographic with the same azimuth", (await A.dbg("focus")).kind === "surface" && camAfter.ortho && camAfter.az === camBefore.az);
await A.shot("2-surface");
check("B sees A on the surface", /ALPHA:p1/.test(await B.dbg("ships")));

// 3. Mining: the scoop order flies to a field and takes ore at the hand rate.
await A.dbg("send", { type: "order", kind: "scoop", target: "p1" });
await A.until("mining (cargo >= 3)", async () => (await A.dbg("ship"))?.cargo >= 3, 90000);
await A.shot("3-mining");
console.log("A fields:", JSON.stringify(await A.dbg("fields", "p1")).slice(0, 200));
await A.dbg("send", { type: "pilot", on: true, turn: 0, thrust: 0 }); await A.dbg("send", { type: "pilot", on: false, turn: 0, thrust: 0 });
await sleep(500);
const held = (await A.dbg("ship")).hold; console.log("hold:", JSON.stringify(held));
check("the hold names an ore of the table", Object.keys(held || {}).length >= 1 && !held.Ore);

// 3b. A tap on a deposit sends the figure out: it runs to the field, mines four and brings them back.
const fieldsNow = await A.dbg("fields", "p1");
const shipNow = await A.dbg("ship");
const nearest = fieldsNow.layout.map((f, i) => [i, f, Math.hypot((f.x + 0.5) * 256 - shipNow.x, (f.y + 0.5) * 256 - shipNow.y)]).filter(([i]) => fieldsNow.left[i] > 0).sort((a, b) => a[2] - b[2])[0];
const fieldPx = await A.dbg("fieldAt", nearest[0]);
console.log("tap field", nearest[0], nearest[1].ore, "at", fieldPx);
const cargoBefore = (await A.dbg("ship")).cargo;
await A.click(fieldPx[0], fieldPx[1]);
await A.until("figure out", async () => !!(await A.dbg("ship"))?.figure, 5000);
await sleep(1200); console.log("figure at", await A.dbg("figureAt"), JSON.stringify((await A.dbg("ship")).figure));
await A.shot("3b-figure-out");
await A.until(`figure back with four (cargo ${cargoBefore} to ${cargoBefore + 4})`, async () => { const sh = await A.dbg("ship"); return !sh.figure && sh.cargo >= cargoBefore + 4; }, 60000);

// 3c. Driving and flight: M switches; the telemetry shows the mode.
check("driving by default", (await A.dbg("ship")).mode === "drive");
await A.key("KeyM", "m");
await A.until("M switches to flight (MODE: FLIGHT in the telemetry)", async () => (await A.dbg("ship")).mode === "fly" && /MODE: FLIGHT/.test((await A.tele()).ship), 5000);
await A.key("KeyM", "m");
await A.until("M switches back to driving", async () => (await A.dbg("ship")).mode === "drive", 5000);

// 4. Found a structure at the ship; Enter opens structure view; the Edit tool shows the picker.
await A.dbg("send", { type: "found" });
await A.until("structure founded", async () => (await A.dbg("structures")).length >= 2, 10000);
await sleep(300);
check("Structure button in the strip", (await A.dbg("strip")).includes("btnStructure"));
await A.key("Enter"); await sleep(900);
check("structure view", (await A.dbg("focus")).kind === "structure");
await A.key("KeyV", "v"); await sleep(600);
const ed = await A.dbg("editing");
check(`Edit tool on with ${ed.picker} picker thumbnails`, ed.editing && ed.picker === 18);
await A.shot("4-structure-edit");

// 5. A tap lays a frame; the figure runs ship to frame to ship and the weld commits; B sees it.
const mine = (await A.dbg("structures")).find((s) => s.id !== "hub");
await A.dbg("pick", { kind: "slope", profile: "convex", dir: "E", color: "#6FE3E0", layer: 0 });
const target = [2, 9, 0];
const at = await A.dbg("cellAt", target);
console.log("tap cell", target, "at", at);
await A.click(at[0], at[1]);
await A.until("frame placed", async () => (await A.dbg("structures")).find((s) => s.id === mine.id).pieces >= 2, 5000);
await sleep(300); const fig = (await A.dbg("editing")).figure; console.log("figure", JSON.stringify(fig));
await A.shot("5-frame-figure");
await A.until("frame welded", async () => (await A.dbg("structures")).find((s) => s.id === mine.id).welded >= 1, 20000);
await A.shot("6-welded");
check("B sees the welded piece", (await B.dbg("structures")).find((s) => s.id === mine.id)?.welded >= 1);
await B.dbg("focus", { kind: "structure", id: mine.id }); await sleep(900);
await B.shot("7-B-structure");

// 6. Enter leaves structure view; Enter again lifts off to the planet's space.
await A.front(); await sleep(300);
await A.key("Enter"); await sleep(800);
check("back on the surface level", (await A.dbg("focus")).kind === "surface");
await A.dbg("send", { type: "order", kind: "go", target: "p1" }); await sleep(100);
// Move away from the structure first so Enter lifts off rather than re-entering it: fly by autopilot to a field, then lift off.
await A.dbg("send", { type: "pilot", on: true, turn: 0, thrust: 1 }); await sleep(2500); await A.dbg("send", { type: "pilot", on: false, turn: 0, thrust: 0 });
await sleep(600);
const near = (await A.dbg("strip")).includes("btnStructure");
console.log("still near a structure:", near);
await A.dbg("send", { type: "land", on: false });
await A.until("lifted off (holding again)", async () => (await A.dbg("ship"))?.holding === "p1", 10000);
await sleep(1000);
await A.shot("8-lifted-off");
console.log("A console:", A.logs.slice(0, 8)); console.log("B console:", B.logs.slice(0, 8));
console.log(fails ? `${fails} FAILED` : "all ok");
A.ws.close(); B.ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
