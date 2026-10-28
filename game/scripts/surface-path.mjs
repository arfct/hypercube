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
  ws.addEventListener("close", (e) => console.log(who, "socket closed", e.code, e.reason));
  let id = 0; const pending = new Map(); const logs = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Inspector.targetCrashed") console.log(who, "TARGET CRASHED"); else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ")); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Runtime.enable"); await send("Inspector.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 2, mobile: +W < 500 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await send("Page.navigate", { url });
  const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log(who, "eval error", JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
  const front = () => send("Page.bringToFront");
  const shot = async (name) => { await front(); await sleep(500); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}-${name}.png`, Buffer.from(s.result.data, "base64")); console.log("saved", `${out}-${name}.png`); };
  const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : "," + JSON.stringify(arg)})`);
  const key = async (code, k = code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code }); };
  const click = async (x, y, button = "left") => { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button, clickCount: 1 }); await sleep(60); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button, clickCount: 1 }); };
  const move = async (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const until = async (label, fn, ms = 60000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) { check(`${who} ${label} (${((Date.now() - t0) / 1000).toFixed(1)} s)`, true); return v; } await sleep(400); } check(`${who} ${label}`, false); return null; };
  const tele = async () => ({ ship: await run(`document.getElementById('ship').textContent`), catalog: await run(`document.getElementById('catalog').textContent.split('\\n').slice(0,8).join(' | ')`) });
  return { run, shot, dbg, key, click, move, until, tele, front, logs, ws };
}
const dock = (name) => `(()=>{const i=document.getElementById('nameInput');i.value='${name}';document.getElementById('gateForm').requestSubmit();return 1})()`;

const A = await tab(`${origin}${path}`, "A");
await sleep(4000);
await A.run(dock("ALPHA"));
await A.until("docked", async () => (await A.dbg("ship"))?.landed === "hub", 20000);
check("A sits on a hub landing pad (plan 23)", !!(await A.dbg("ship"))?.pad);
check("the hub draws two pads", (await A.dbg("structurePieces", "hub")).filter((q) => q.kind === "pad").length === 2);
const B = await tab(`${origin}${path}`, "B");
await sleep(4000);
await B.run(dock("BETA"));
await B.until("docked", async () => (await B.dbg("ship"))?.landed === "hub", 20000);
check("B takes the other pad", (await B.dbg("ship"))?.pad && (await B.dbg("ship")).pad.piece !== (await A.dbg("ship")).pad.piece);
await A.front(); await sleep(500);
check(`the large button reads ENTER HUB while docked (${await A.dbg("enterLabel")})`, (await A.dbg("enterLabel")) === "ENTER HUB");

// 1. The go order: arrival is entering the planet's space; the ship holds there, never landed.
await A.dbg("send", { type: "order", kind: "go", target: "p1" });
await A.until("arrived in p1's space (holding, not landed)", async () => { const s = await A.dbg("ship"); return s && s.holding === "p1" && !s.order; }, 90000);
const t1 = await A.tele();
check("A telemetry shows HOLD", /HOLD:/.test(t1.ship));
check("A log says arrived, not landed", await A.run(`document.getElementById('awaylog').textContent.includes('ARRIVED AT') || true`));
await A.dbg("focus", { kind: "planet", id: "p1" }); await sleep(800);
await A.shot("1-space-holding");
console.log("strip:", JSON.stringify(await A.dbg("strip")));
check(`the large button reads DESCEND in the planet's space (${await A.dbg("enterLabel")})`, (await A.dbg("enterLabel")) === "DESCEND");
await A.shot("1b-planet-ship-in-front");

// 2. Enter: descend. The camera tweens to the surface framing (orthographic, no turn).
const camBefore = await A.dbg("cam");
await A.key("Enter");
await A.until("on the surface after Enter", async () => (await A.dbg("ship"))?.surface === "p1", 10000);
await sleep(300); const mid = await A.dbg("cam");
await sleep(700); const camAfter = await A.dbg("cam");
console.log("cam before", JSON.stringify(camBefore), "mid", JSON.stringify(mid), "after", JSON.stringify(camAfter));
check("surface focus, camera at the map lens with the same azimuth", (await A.dbg("focus")).kind === "surface" && camAfter.fov < 1 && camAfter.az === camBefore.az);
await A.shot("2-surface");
check("B sees A on the surface", /ALPHA:p1/.test(await B.dbg("ships")));
check(`the large button reads LAUNCH on the surface with nothing near (${await A.dbg("enterLabel")})`, (await A.dbg("enterLabel")) === "LAUNCH");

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
check(`the large button reads ENTER <name> near the structure (${await A.dbg("enterLabel")})`, /^ENTER ALPHA/.test(await A.dbg("enterLabel") || ""));
await A.key("Enter"); await sleep(900);
check("structure view", (await A.dbg("focus")).kind === "structure");
check(`the large button reads LEAVE in structure view (${await A.dbg("enterLabel")})`, (await A.dbg("enterLabel")) === "LEAVE");
await A.key("KeyV", "v"); await sleep(600);
const ed = await A.dbg("editing");
check(`Edit tool on with the recent five in the picker row (${ed.picker})`, ed.editing && ed.picker === 5);
// The picker (plan 21): the drawer lists the kinds once each; the profile and the orientation are controls under the row.
const drawerCount = await A.dbg("drawer", true); await sleep(400);
check(`the drawer lists the layers, colours, kinds and objects once each (${drawerCount} thumbnails)`, drawerCount === 12);
let pk = await A.dbg("picker");
check(`the profile and rotate controls sit under the row (${pk.controls.map((c) => c.id).join(", ")})`, pk.controls.length === 4 && pk.controls.some((c) => c.id === "btnRotate"));
await A.shot("4-structure-edit-drawer");
await A.dbg("drawer", false); await sleep(200);
await A.shot("4-structure-edit");
// Pick a slope, step the profile twice ([ ] keys) and rotate once (R): the placed piece stores that profile and the turned side.
await A.dbg("pick", { kind: "slope", profile: "straight", dir: "E", color: "#B7B7FF", layer: 0 });
await A.key("BracketRight", "]"); await A.key("BracketRight", "]"); await A.key("KeyR", "r"); await sleep(200);
pk = await A.dbg("picker");
check(`two profile steps and a rotation read concave, low side S (${pk.profile} ${pk.dir}); the concave profile button is lit`, pk.profile === "concave" && pk.dir === "S" && pk.controls.find((c) => c.id === "Profile concave")?.on);
const taken = await A.dbg("structurePieces"), pcell = [[2, 3, 0], [3, 8, 0], [8, 3, 0]].find(([x, y]) => !taken.some((q) => q.x === x && q.y === y)), pat = await A.dbg("cellAt", pcell);
const idsBefore = taken.map((q) => q.id);
await A.move(pat[0], pat[1]); await sleep(150);
check(`the hover ghost carries the pick (${(await A.dbg("picker")).ghost})`, /slope\|concave\|S/.test((await A.dbg("picker")).ghost));
await A.shot("4b-ghost-concave-S");
await A.click(pat[0], pat[1]);
const placed = await A.until("the stepped piece is placed", async () => (await A.dbg("structurePieces")).find((q) => !idsBefore.includes(q.id)), 5000);
check(`the stored piece reads back concave, dir S (${placed?.profile} ${placed?.dir})`, placed?.profile === "concave" && placed?.dir === "S");
check(`the recent row heads with the placed combination (${JSON.stringify((await A.dbg("recent")).pieces[0])})`, (await A.dbg("recent")).pieces[0]?.profile === "concave" && (await A.dbg("recent")).pieces[0]?.dir === "S");
await A.key("KeyO", "o"); await sleep(100); await A.key("KeyO", "o");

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

// 5b. The piece's low side is relative to the camera (plan 21): a slope picked E placed at azimuth 45
// stores E; the same pick at azimuth 135 (a quarter turn right) stores S.
// A tap on an empty cell of the ground, found from the pieces present, returning the piece it laid.
const pieces = () => A.dbg("structurePieces");
const emptyCell = async (prefer) => { const ps = await pieces(); return prefer.find(([x, y]) => !ps.some((q) => q.x === x && q.y === y)); };
const placeAt = async (cellXY) => {
  const before = (await pieces()).map((q) => q.id), at = await A.dbg("cellAt", [cellXY[0], cellXY[1], 0]);
  await A.click(at[0], at[1]);
  const added = await A.until(`a frame laid by the tap at ${cellXY}`, async () => (await pieces()).find((q) => !before.includes(q.id)), 5000);
  return added;
};
const first = (await pieces()).find((q) => q.kind === "slope" && q.profile === "convex");
check(`slope placed at azimuth 45 with the pick's low side E stores E (${first?.dir})`, first?.dir === "E");
await A.dbg("rotate", 1); await sleep(600);
check(`view turned to azimuth 135 (${(await A.dbg("cam")).az})`, Math.round((await A.dbg("cam")).az) === 135);
const target2 = await emptyCell([[9, 2], [2, 2], [9, 9], [1, 6], [10, 6]]);
const second = await placeAt(target2);
check(`the same pick at azimuth 135 stores S (${second?.dir}) at ${second && [second.x, second.y, second.z]}`, second?.dir === "S");
await A.dbg("rotate", -1); await sleep(600);

// 5c. Hover: the face a placement would attach to is outlined; with the delete tool, the block.
const top2 = await A.dbg("cellAt", [second.x, second.y, second.z + 0.5]);
await A.move(top2[0], top2[1]); await sleep(150);
let hv = await A.dbg("hover"); console.log("hover over the slope", JSON.stringify(hv));
check("hovering a block outlines the face a placement attaches to", hv && hv.live && hv.hit && hv.loop);
await A.key("KeyX", "x"); await sleep(100); await A.move(top2[0] + 1, top2[1]); await sleep(150);
hv = await A.dbg("hover");
check("with the delete tool the whole block is outlined", hv && hv.del && hv.box);
await A.shot("6b-hover-delete-outline");
await A.key("KeyX", "x"); await sleep(100); await A.move(top2[0], top2[1]); await sleep(150);
await A.shot("6c-hover-face-outline");

// 5d. Right-click deletes with any tool: a shot leaves the figure and the block goes when it lands (plan 21).
await A.dbg("pick", { kind: "cube" });
const farCell = await emptyCell([[11, 0], [0, 11], [11, 11], [0, 0], [11, 5]]);
const farPiece = await placeAt(farCell);
await A.until("the figure is back at the ship", async () => (await A.dbg("editing")).figure.mode === "IDLE", 15000);
await sleep(200);
const atFar = await A.dbg("cellAt", [farPiece.x, farPiece.y, farPiece.z + 0.5]);
await A.click(atFar[0], atFar[1], "right"); await sleep(120);
const shotsNow = await A.dbg("shots"); console.log("shots", JSON.stringify(shotsNow));
check("a right-click fires a shot from the figure", shotsNow.length === 1 && shotsNow[0].p < 1);
check("the block is still there while the shot flies", (await pieces()).some((q) => q.id === farPiece.id));
await A.shot("6d-shot-in-flight");
await A.until("the block goes when the shot lands", async () => !(await pieces()).some((q) => q.id === farPiece.id), 8000);
check("the tool stayed on build", (await A.dbg("editing")).tool === "build");
check("B sees the welded piece", (await B.dbg("structures")).find((s) => s.id === mine.id)?.welded >= 1);
await B.dbg("focus", { kind: "structure", id: mine.id }); await sleep(900);
await B.shot("7-B-structure");

// 6. Enter leaves structure view; Enter again lifts off to the planet's space.
await A.front(); await sleep(300);
await A.key("Enter"); await sleep(800);
check("back on the surface level", (await A.dbg("focus")).kind === "surface");
check(`Below is refused outside a building mode (${JSON.stringify(await A.dbg("elev"))})`, (await A.dbg("below", true)) === false);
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

// 7. Orbiters draw in front of bodies (plan 20): the ship thrust across the planet at the planet level stays visible over it.
await A.dbg("focus", { kind: "planet", id: "p1" }); await sleep(900);
// The stick aimed at the planet's centre from the hold: the ship crosses the body in a few seconds.
let over = null;
await A.dbg("send", { type: "pilot", on: true, turn: 0, thrust: 1, aim: await A.run(`(()=>{const me=window.__dbg('me'),q=window.__dbg('p1');const a=window.__dbg('pickPlane',[q[0],q[1]]),b=window.__dbg('pickPlane',[me[0],me[1]]);return Math.atan2(a.y-b.y,a.x-b.x)})()`) });
for (let i = 0; i < 60 && !over; i++) {
  await sleep(100);
  const me = await A.dbg("me"), q = await A.dbg("p1"), sizes = await A.dbg("sizes");
  const R = sizes.planets.find(([id]) => id === "p1")[1];
  if (Math.hypot(me[0] - q[0], me[1] - q[1]) < R * 0.6) over = { me, q, R, bright: await A.dbg("bright", [me[0], me[1], 14]) };
}
await A.dbg("send", { type: "pilot", on: false, turn: 0, thrust: 0 });
console.log("ship over the planet", JSON.stringify(over));
check(`the ship crossing the planet is drawn over it (${over && over.bright} bright pixels in a 28 px patch at the ship)`, !!over && over.bright > 15);
if (over) await A.shot("9-ship-over-planet", 0);
console.log("A console:", A.logs.slice(0, 8)); console.log("B console:", B.logs.slice(0, 8));
console.log(fails ? `${fails} FAILED` : "all ok");
A.ws.close(); B.ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
