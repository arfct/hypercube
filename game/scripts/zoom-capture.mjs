// The zoom capture (plan 65's exit test): every step between view tiers, at 1280 x 800 and 390 x 844,
// as a per-frame timeline and a frame strip, with the checks the plan names.
//
// Usage: node scripts/zoom-capture.mjs [--tag=after] [--out=<dir>] [--strips=<dir>] [--shots=<dir>]
//                                      [--origin=http://localhost:8787 --codes=<url>] [--chrome-port=9631]
//                                      [--only=desktop|phone] [--headed] [--frame-limit] [--measure-only] [--profile[=tier]] [--no-check]
//   --out     the timelines (one JSON per transition and size) and summary.json; default a temp folder.
//   --strips  one PNG per transition, <tag>-<transition>.png: the desktop frames over the phone frames.
//   --shots   one screenshot per tier and size, <tag>-<size>-<tier>.png.
//   --headed  a Chrome window at the display's rate (frame limit on); --frame-limit keeps the limit on headless;
//             --measure-only skips the transitions and the strips.
//   --origin  a running Worker (env EXO_ORIGIN) with --codes (env EXO_CODES_URL); without it the script
//             starts one with scripts/lib/worker.mjs.
//
// How it runs. Chrome is driven over CDP as scripts/client-live.mjs does: a signed-in player in a new
// world, a base founded by console cheats, a Sensor on the ship. Reduced motion is emulated off.
// A transition is stepped on a frozen clock: the page's performance.now and requestAnimationFrame are
// replaced before the client loads, so each frame is exactly 1000/60 ms after the last however long the
// capture of it takes, and the timeline does not depend on the machine. Each frame records what is drawn
// by kind (__dbg("scene")), the camera, the bytes uploaded at the GL calls and the time inside the frame
// callbacks. Each tier's script time is measured apart, on the real clock, over 600 frames: with
// --headed at the display's rate, which is the measurement to quote (plan 65 measured headed at 90 Hz);
// headless with the frame limit off, where frames run back to back and read several times cheaper,
// or headless with --frame-limit, where requestAnimationFrame is throttled to about 15 a second.
//
// The checks (exit 1 when one fails, unless --no-check): nothing becomes visible or hidden after the
// camera has stopped; no frame between planet and surface draws neither the body nor the ground;
// surface to planet and back uploads under 50 KB; the surface tier's script time is at most 1.0 ms median.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? "1"] : [a, "1"]; }));
const GAME = join(dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAG = args.tag ?? "after", OUT = args.out ?? mkdtempSync(join(tmpdir(), "zoom-capture-")), STRIPS = args.strips ?? null, SHOTS = args.shots ?? null;
const CHROME_PORT = Number(args["chrome-port"] ?? process.env.EXO_CHROME_PORT ?? 9631), STAMP = Date.now().toString(36).slice(-5);
const FRAME_MS = 1000 / 60, MAX_FRAMES = 150, TAIL_FRAMES = 30, STRIP_FRAMES = 8;
// A frame is bare when neither the body nor the ground is drawn, or when the share of the canvas that
// is not background falls under BARE_SHARE of what the emptier end of the step shows (at the planet
// tier that is the body alone; the sky's stars cover far less).
const BARE_SHARE = 0.5;
// Headed Chrome draws at the display's rate; headless throttles requestAnimationFrame unless the frame limit is off.
const LIMIT = !!(args["frame-limit"] || args.headed);
const SIZES = [{ name: "desktop", w: 1280, h: 800, mobile: false }, { name: "phone", w: 390, h: 844, mobile: true }].filter((s) => !args.only || args.only === s.name);
for (const d of [OUT, STRIPS, SHOTS]) if (d) mkdirSync(d, { recursive: true });

const children = []; let worker = null;
async function finish(code) { for (const c of children) { try { c.kill(); } catch { /* gone */ } } if (worker) await worker.stop(); process.exit(code); }
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => finish(130));

// ---- the Worker and Chrome ----
let origin = args.origin ?? process.env.EXO_ORIGIN ?? null, codesUrl = args.codes ?? process.env.EXO_CODES_URL ?? null;
if (!origin) {
  if (!existsSync(join(GAME, "client/dist/main.js"))) spawnSync("npm", ["run", "build"], { cwd: GAME, stdio: "inherit" });
  const { startWorker } = await import("./lib/worker.mjs");
  worker = await startWorker(); origin = worker.origin; codesUrl = worker.codesUrl;
  console.log(`wrangler dev answers at ${origin}`);
}
async function codeFor(email) {
  for (let i = 0; i < 40; i++) { const u = new URL(codesUrl); u.searchParams.set("email", email); const c = (await (await fetch(u)).text()).trim(); if (/^\d+$/.test(c)) return c; await sleep(250); }
  return "";
}
function chromePath() {
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (existsSync(mac)) return mac;
  for (const n of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) { const r = spawnSync("which", [n], { encoding: "utf8" }); if (r.status === 0) return r.stdout.trim(); }
  throw new Error("no Chrome found: set CHROME_PATH");
}
function cdp(url) {
  const ws = new WebSocket(url); let id = 0; const pending = new Map(), errors = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("EXC " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  return { open: new Promise((r) => ws.addEventListener("open", r)), send, errors };
}
const chrome = spawn(chromePath(), [...(args.headed ? [] : ["--headless=new"]), `--remote-debugging-port=${CHROME_PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "zoom-capture-chrome-"))}`, "--no-first-run", "--hide-scrollbars", "--enable-unsafe-swiftshader", ...(LIMIT ? [] : ["--disable-frame-rate-limit", "--disable-gpu-vsync"]), "--window-size=1280,800"], { stdio: "ignore" });
children.push(chrome);
let browser;
for (let i = 0; i < 75 && !browser; i++) { try { browser = (await (await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(200); } }
if (!browser) { console.log("FAIL Chrome did not start"); await finish(1); }
const top = cdp(browser); await top.open;

// The page's clock and counters, installed before the client loads. While frozen, performance.now
// stands still and requestAnimationFrame queues; step(ms) advances the clock and runs one frame.
// Released, the clock returns to the real one (as after a stalled tab). up counts the bytes handed
// to the GL upload calls; times holds the last frames' time inside the frame callbacks.
const PAGE = `(() => {
  const realNow = performance.now.bind(performance), realRAF = window.requestAnimationFrame.bind(window);
  let frozen = null, queue = [], stamp = -1;
  const up = { bytes: 0, calls: 0 }, times = [], stamps = [];
  performance.now = () => (frozen === null ? realNow() : frozen);
  window.requestAnimationFrame = (cb) => {
    if (frozen !== null) { queue.push(cb); return 0; }
    // Every callback of one frame shares the frame's timestamp: their times are summed into one entry.
    return realRAF((ts) => { if (frozen !== null) { queue.push(cb); return; } const t0 = realNow(); cb(t0); const d = realNow() - t0; if (ts === stamp) times[times.length - 1] += d; else { stamp = ts; times.push(d); stamps.push(t0); if (times.length > 4000) { times.splice(0, 2000); stamps.splice(0, 2000); } } });
  };
  const size = (a) => (typeof a === "number" ? a : a && a.byteLength !== undefined ? a.byteLength : 0);
  const P = WebGL2RenderingContext.prototype, wrap = (name, bytes) => { const f = P[name]; P[name] = function (...a) { up.bytes += bytes(a); up.calls++; return f.apply(this, a); }; };
  wrap("bufferData", (a) => size(a[1])); wrap("bufferSubData", (a) => size(a[2]));
  const tex = (a) => { const d = a[a.length - 1]; return d && d.byteLength !== undefined ? d.byteLength : d && d.width ? d.width * d.height * 4 : 0; };
  wrap("texImage2D", tex); wrap("texSubImage2D", tex);
  // The share of the game canvas that is not the background colour, sampled on a 160 x 100 grid without
  // smoothing right after the frame's render (the same task, so the drawing buffer is still there). Stars are
  // single pixels and count for little; the body's lit faces and the ground count.
  const probe = document.createElement("canvas"); probe.width = 160; probe.height = 100;
  const pg = probe.getContext("2d", { willReadFrequently: true });
  function cover() {
    const m = document.getElementById("map"); if (!m) return 0;
    pg.imageSmoothingEnabled = false; pg.drawImage(m, 0, 0, 160, 100);
    const d = pg.getImageData(0, 0, 160, 100).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0x16) > 4 || Math.abs(d[i + 1] - 0x16) > 4 || Math.abs(d[i + 2] - 0x1d) > 4) n++;
    return n / 16000;
  }
  window.__cap = {
    up, times, stamps, cover,
    freeze() { if (frozen === null) frozen = realNow(); },
    step(ms) { frozen += ms; const q = queue; queue = []; const b = up.bytes, c = up.calls, t0 = realNow(); for (const cb of q) cb(frozen); const script = realNow() - t0; return { script, bytes: up.bytes - b, calls: up.calls - c, cover: cover() }; },
    release() { frozen = null; const q = queue; queue = []; for (const cb of q) window.requestAnimationFrame(cb); },
    renderer() { const c = document.createElement("canvas").getContext("webgl2"), e = c && c.getExtension("WEBGL_debug_renderer_info"); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "unknown"; },
  };
})();`;

const email = `zoom-${STAMP}@example.com`, handle = `ZM${STAMP}`.toUpperCase(), world = `zoom-${STAMP}`;
const ctx = (await top.send("Target.createBrowserContext", { disposeOnDetach: false })).result.browserContextId;
const target = (await top.send("Target.createTarget", { url: "about:blank", browserContextId: ctx })).result.targetId;
const page = cdp(`ws://127.0.0.1:${CHROME_PORT}/devtools/page/${target}`); await page.open;
await page.send("Runtime.enable"); await page.send("Page.enable");
await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }, { name: "prefers-color-scheme", value: "dark" }] });
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE });
const run = async (expr) => { const r = await page.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) { const d = r.result.exceptionDetails; return `ERR ${d.exception?.description ?? d.text}`.slice(0, 400); } return r.result?.result?.value; };
const dbgExpr = (what, arg) => `window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : ", " + JSON.stringify(arg)})`;
const dbg = (what, arg) => run(`(() => { const v = ${dbgExpr(what, arg)}; return v === undefined ? null : JSON.parse(JSON.stringify(v)); })()`);
const until = async (expr, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await run(expr); if (v && !(typeof v === "string" && v.startsWith("ERR"))) return v; if (Date.now() - t0 > ms) return null; await sleep(200); } };
const con = async (line) => { await dbg("console", line); await sleep(600); };

async function load(size) {
  await page.send("Emulation.setDeviceMetricsOverride", { width: size.w, height: size.h, deviceScaleFactor: size.mobile ? 2 : 1, mobile: size.mobile });
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: size.mobile, maxTouchPoints: 5 });
  await page.send("Page.navigate", { url: `${origin}/w/${world}` });
  const gate = await until(`document.getElementById("gate") && (!document.getElementById("gate").classList.contains("hidden") || (window.__dbg && window.__dbg("myId")))`, 20000);
  if (gate && await run(`!document.getElementById("gate").classList.contains("hidden")`)) {
    await run(`(() => { document.getElementById("emailInput").value = ${JSON.stringify(email)}; document.getElementById("gateEmail").requestSubmit(); })()`);
    await until(`!document.getElementById("gateCode").hidden`, 10000);
    const code = await codeFor(email);
    await run(`(() => { document.getElementById("codeInput").value = ${JSON.stringify(code)}; document.getElementById("gateCode").requestSubmit(); })()`);
    await until(`!document.getElementById("gateHandle").hidden || document.getElementById("gate").classList.contains("hidden")`, 10000);
    if (await run(`!document.getElementById("gateHandle").hidden`)) await run(`(() => { document.getElementById("handleInput").value = ${JSON.stringify(handle)}; document.getElementById("gateHandle").requestSubmit(); })()`);
  }
  const me = await until(`window.__dbg && window.__dbg("coop")?.me?.id`, 30000);
  if (!me) { console.log("FAIL no ship after sign-in", await run(`document.body.innerText.slice(0, 300)`)); await finish(1); }
  // The opening move (orbit, then down to the ship), and the worst frame of the load: the first time the surface is shown.
  // A new account opens the how-to sheet over the view; it is closed.
  await sleep(3500); await dbg("howto", false);
  const worst = await run(`Math.max(...window.__cap.times)`);
  return { me, worst };
}
// The view at rest: the camera stopped and nothing changing for a few frames, on the real clock.
async function rest(ms = 12000) {
  const t0 = Date.now(); let still = 0, last = "";
  while (Date.now() - t0 < ms) {
    const s = await dbg("scene"); const key = s && !s.moving ? JSON.stringify(s.vis) + s.halfH.toPrecision(5) : "";
    still = key && key === last ? still + 1 : 0; last = key;
    if (still >= 4) return true;
    await sleep(120);
  }
  return false;
}
const act = async (a) => { const r = await run(a); if (typeof r === "string" && r.startsWith("ERR")) console.log("    ", a, r); await rest(); await sleep(250); };

// One transition: from the view `prep` leaves, run `trigger` and step frames until the camera has
// stopped and TAIL_FRAMES more have passed.
async function capture(name, size, prep, trigger) {
  for (const p of prep) await act(p);
  await run(`window.__cap.freeze()`);
  const before = await dbg("scene"), startCover = await run(`window.__cap.step(0).cover`);
  const tr = await run(`(() => { ${trigger}; return 1; })()`);
  if (tr !== 1) console.log(`     ${name}: trigger ${tr}`);
  const frames = [], shots = []; let stopped = -1;
  for (let i = 0; i < MAX_FRAMES; i++) {
    const st = await run(`window.__cap.step(${FRAME_MS})`), s = await dbg("scene");
    frames.push({ i, t: +((i + 1) * FRAME_MS).toFixed(1), halfH: s.halfH, az: s.az, el: s.el, moving: s.moving, kind: s.kind, vis: s.vis, script: +st.script.toFixed(2), bytes: st.bytes, calls: st.calls, cover: +st.cover.toFixed(4) });
    if (STRIPS && i % 2 === 0) shots.push({ i, data: (await page.send("Page.captureScreenshot", { format: "jpeg", quality: 82 })).result.data });
    if (s.moving) stopped = -1; else if (stopped < 0) stopped = i;
    if (stopped >= 0 && i - stopped >= TAIL_FRAMES) break;
  }
  await run(`window.__cap.release()`);
  // The frame the camera stopped on, and every kind that turned on or off, with the frame's time.
  const on = (v) => v > 0, changes = [];
  let prev = before.vis;
  // A change is a kind switched on or off, or (after the camera has stopped) an opacity still moving.
  for (const f of frames) { for (const k of Object.keys(f.vis)) { if (on(f.vis[k]) !== on(prev[k])) changes.push({ t: f.t, i: f.i, kind: k, to: on(f.vis[k]) ? "on" : "off" }); else if (stopped >= 0 && f.i > stopped && Math.abs(f.vis[k] - prev[k]) > 0.01) changes.push({ t: f.t, i: f.i, kind: k, to: "fading" }); } prev = f.vis; }
  const stopT = stopped >= 0 ? frames[stopped].t : null;
  const r = {
    name, size: size.name, from: before.kind, to: frames.at(-1).kind, halfH: [before.halfH, frames.at(-1).halfH], stop: stopT,
    changes, late: stopped < 0 ? changes : changes.filter((c) => c.i > stopped), bare: frames.filter((f) => (!on(f.vis.body) && !on(f.vis.ground)) || f.cover < BARE_SHARE * Math.min(startCover, frames.at(-1).cover)).map((f) => f.t), cover: Math.min(...frames.map((f) => f.cover)),
    bytes: frames.reduce((n, f) => n + f.bytes, 0), largest: Math.max(...frames.map((f) => f.bytes)), worst: Math.max(...frames.map((f) => f.script)),
  };
  writeFileSync(join(OUT, `${TAG}-${size.name}-${name}.json`), JSON.stringify({ ...r, frames }, null, 1));
  // The strip: STRIP_FRAMES frames evenly from the trigger to a little past the stop.
  const end = Math.min(frames.length - 1, (stopped < 0 ? frames.length - 1 : stopped) + 12), picks = [];
  for (let k = 0; k < STRIP_FRAMES; k++) { const want = Math.round((k / (STRIP_FRAMES - 1)) * end), sh = shots.reduce((a, b) => (Math.abs(b.i - want) < Math.abs(a.i - want) ? b : a), shots[0] ?? { i: 0 }); if (sh.data) picks.push({ t: frames[sh.i].t, data: sh.data }); }
  console.log(`${size.name.padEnd(8)}${name.padEnd(18)} ${String(r.from).padEnd(9)} to ${String(r.to).padEnd(9)} stop ${String(stopT).padStart(6)} ms  late ${r.late.length ? r.late.map((c) => `${c.kind} ${c.to} ${c.t}`).join(", ") : "none"}${r.bare.length && /^(planet-surface|surface-planet)$/.test(name) ? `  bare ${r.bare.length} frames (${r.bare[0]} to ${r.bare.at(-1)} ms)` : ""}  cover min ${(r.cover * 100).toFixed(1)}%  uploads ${(r.bytes / 1024).toFixed(1)} KB (largest ${(r.largest / 1024).toFixed(1)})  worst ${r.worst} ms`);
  return { ...r, picks };
}

const L = (level) => dbgExpr("level", level);
// On a surface beside a base: the path galaxy, system, planet, surface, with the ship the surface tier's close end.
const SURFACE = [
  ["ship-surface", [L("ship")], L("surface")], ["surface-ship", [L("surface")], L("ship")],
  ["surface-planet", [L("surface")], L("planet")], ["planet-surface", [L("planet")], L("surface")],
  ["planet-system", [L("planet")], L("system")], ["system-planet", [L("system")], L("planet")],
  ["system-galaxy", [L("system")], L("galaxy")], ["galaxy-system", [L("galaxy")], L("system")],
  ["galaxy-ship", [L("galaxy")], L("ship")], ["ship-galaxy", [L("ship")], L("galaxy")],
  ["ship-build", [L("ship")], dbgExpr("edit", true)], ["build-ship", [L("ship"), dbgExpr("edit", true)], dbgExpr("edit", false)],
  ["turn", [L("surface")], dbgExpr("rotate", 1)], ["tilt", [L("surface")], dbgExpr("tilt", true)],
];
// Holding in orbit: planet to the ship tier and back (seam 5).
const ORBIT = [["orbit-planet-ship", [L("planet")], L("ship")], ["orbit-ship-planet", [L("ship")], L("planet")],
  // In space the ship tier is overhead, so build mode is a tilt to the three-quarter view and back.
  ["orbit-ship-build", [L("ship")], dbgExpr("edit", true)], ["orbit-build-ship", [L("ship"), dbgExpr("edit", true)], dbgExpr("edit", false)]];
const TIERS = ["galaxy", "system", "planet", "surface", "ship"];

async function tierShots(size, where, tiers) {
  if (!SHOTS) return;
  for (const t of tiers) {
    await act(t === "build" ? dbgExpr("edit", true) : L(t)); await run(`document.fonts.ready.then(() => 1)`); await sleep(300);
    const s = await page.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(SHOTS, `${TAG}-${size.name}-${where}${t}.png`), Buffer.from(s.result.data, "base64"));
    if (t === "build") await act(dbgExpr("edit", false));
  }
}
// A tier's script time: 600 frames on the real clock, the time inside the frame callbacks.
async function scriptTime(level) {
  await act(L(level)); await sleep(500);
  await run(`window.__cap.times.length = 0; window.__cap.stamps.length = 0`);
  await until(`window.__cap.times.length >= 600`, 60000);
  return run(`(() => { const t = window.__cap.times.slice(0, 600).sort((a, b) => a - b); const iv = window.__cap.stamps.slice(0, 600).map((v, i, a) => (i ? v - a[i - 1] : 0)).slice(1).sort((a, b) => a - b); return { frames: t.length, interval: +iv[Math.floor(iv.length / 2)].toFixed(2), median: +t[Math.floor(t.length / 2)].toFixed(2), p95: +t[Math.floor(t.length * 0.95)].toFixed(2), max: +t.at(-1).toFixed(2) }; })()`);
}

// --profile: where a surface frame's script time goes. Chrome's sampling profiler over 4 s at the
// surface tier, as self time per function in ms a frame.
async function profile(level) {
  await act(L(level)); await sleep(500);
  await page.send("Profiler.enable"); await page.send("Profiler.setSamplingInterval", { interval: 100 });
  await run(`window.__cap.times.length = 0`);
  await page.send("Profiler.start"); await sleep(4000);
  const { profile: pr } = (await page.send("Profiler.stop")).result, frames = await run(`window.__cap.times.length`);
  const self = new Map(), dt = (pr.endTime - pr.startTime) / pr.samples.length / 1000, byId = new Map(pr.nodes.map((n) => [n.id, n]));
  for (const id of pr.samples) { const f = byId.get(id).callFrame, k = `${f.functionName || "(anonymous)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + dt); }
  console.log(`profile at ${level}: ${frames} frames, self time in ms a frame`);
  for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 32)) console.log(`  ${(v / frames).toFixed(3)}  ${k}`);
}

const results = [], summary = { tag: TAG, at: new Date().toISOString(), sizes: {} };
// ---- the world: a base beside the ship; a Sensor and Launch thrusters Mk2 on the ship (the views past the surface and past the well need them) ----
const first = await load(SIZES[0]);
summary.renderer = await run(`window.__cap.renderer()`); summary.chrome = (await (await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`)).json()).Browser; summary.headless = !args.headed; summary.mode = `${args.headed ? "headed" : "headless"}, frame limit ${LIMIT ? "on" : "off"}`;
console.log(`${summary.chrome}, ${summary.mode}, ${summary.renderer}`);
// The cargo holds 20, so each round empties it first; the base's blocks are paid from the cargo.
for (const line of ["unlock all", "take all", "give Stone 20"]) await con(line);
await dbg("send", { type: "found" }); await sleep(1500);
for (const line of ["take all", "give Glass 2", "give Copper_ingot 2", "give Iron_ingot 1", "build 2 2 1 sensor ship", "take all", "give Titanium_ingot 2", "give Carbide 1", "give Ceramic 1", "build 3 2 1 thrusterMk3 ship"]) await con(line);
const base = await run(`(() => { const s = ${dbgExpr("structures")}.filter((x) => !x.id.startsWith("npc-")).at(-1); return s ? s.id : null; })()`);
if (base) {
  const cells = []; for (const z of [0, 1, 2]) for (let y = 10; y < 16; y++) for (let x = 10; x < 16; x++) cells.push([x, y, z]);
  for (let i = 0; i < cells.length; i += 18) { await con("take all"); await con("give Stone 18"); for (const [x, y, z] of cells.slice(i, i + 18)) { await dbg("console", `build ${x} ${y} ${z} armor ${base}`); await sleep(50); } await sleep(400); }
}
await con("take all");
await dbg("console", false);
summary.world = { base, basePieces: base ? await run(`${dbgExpr("structures")}.find((x) => x.id === ${JSON.stringify(base)}).pieces`) : 0, sensor: await run(`${dbgExpr("shipPieces")}.length`), console: String((await dbg("console"))?.text ?? "").slice(-300) };
console.log("world:", JSON.stringify(summary.world));

for (const size of SIZES) {
  const l = size === SIZES[0] ? first : await load(size);
  summary.sizes[size.name] = { firstLoadWorstFrame: +l.worst.toFixed(1) };
  if (!args["measure-only"]) for (const [name, prep, trigger] of SURFACE) results.push(await capture(name, size, prep, trigger));
  if (args.profile) await profile(typeof args.profile === "string" ? args.profile : "surface");
  summary.sizes[size.name].script = { surface: await scriptTime("surface"), ship: await scriptTime("ship"), planet: await scriptTime("planet"), system: await scriptTime("system"), galaxy: await scriptTime("galaxy") };
  console.log(`${size.name} script ms a frame (real clock, ${summary.mode}):`, JSON.stringify(summary.sizes[size.name].script));
  await tierShots(size, "", [...TIERS, "build"]);
}
// ---- in orbit: hold beside the depot in the home planet's space ----
const depot = await run(`(() => { const s = ${dbgExpr("structures")}.find((x) => x.plane === "space"); return s ? s.id : null; })()`);
if (depot && !args["measure-only"]) {
  await con(`tp ${depot}`); await dbg("console", false); await sleep(1500);
  summary.orbit = await run(`(() => { const s = ${dbgExpr("ship")}; return { holding: s.holding, surface: s.surface }; })()`);
  for (const size of [...SIZES].reverse()) {
    await load(size);
    for (const [name, prep, trigger] of ORBIT) results.push(await capture(name, size, prep, trigger));
    await tierShots(size, "orbit-", ["planet", "ship"]);
  }
} else console.log("no depot in space: the orbit transitions were not captured");

// ---- the strips: per transition, the desktop row over the phone row, each frame captioned with its time ----
if (STRIPS) {
  const t2 = (await top.send("Target.createTarget", { url: "about:blank", browserContextId: ctx })).result.targetId;
  const sp = cdp(`ws://127.0.0.1:${CHROME_PORT}/devtools/page/${t2}`); await sp.open; await sp.send("Runtime.enable");
  const ev = async (expr) => (await sp.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const TH = { desktop: [200, 125], phone: [100, 216] }, CAP = 14, GAP = 4;
  for (const name of [...new Set(results.map((r) => r.name))]) {
    const rows = SIZES.map((s) => results.find((r) => r.name === name && r.size === s.name)).filter((r) => r && r.picks.length);
    if (!rows.length) continue;
    const W = Math.max(...rows.map((r) => r.picks.length * (TH[r.size][0] + GAP))) + GAP, H = rows.reduce((n, r) => n + TH[r.size][1] + CAP + GAP, GAP);
    await ev(`(() => { const c = document.createElement("canvas"); c.width = ${W}; c.height = ${H}; const g = c.getContext("2d"); g.fillStyle = "#16161d"; g.fillRect(0, 0, c.width, c.height); g.font = "10px monospace"; g.textBaseline = "top"; window.c = c; window.g = g; return 1; })()`);
    let y = GAP;
    for (const r of rows) {
      const [tw, th] = TH[r.size];
      for (let k = 0; k < r.picks.length; k++) {
        const x = GAP + k * (tw + GAP), p = r.picks[k], late = r.stop !== null && p.t > r.stop;
        await ev(`new Promise((done) => { const im = new Image(); im.onload = () => { g.imageSmoothingQuality = "high"; g.drawImage(im, ${x}, ${y + CAP}, ${tw}, ${th}); g.fillStyle = ${late ? '"#d8ff5a"' : '"#b7a5ff"'}; g.fillText(${JSON.stringify(`${Math.round(p.t)} ms${late ? " (stopped)" : ""}`)}, ${x}, ${y + 2}); done(1); }; im.src = "data:image/jpeg;base64,${p.data}"; })`);
      }
      y += th + CAP + GAP;
    }
    const png = await ev(`c.toDataURL("image/png").split(",")[1]`);
    writeFileSync(join(STRIPS, `${TAG}-${name}.png`), Buffer.from(png, "base64"));
  }
  console.log(`strips in ${STRIPS}`);
}

// ---- reduced motion: every step is a cut, with no fade ----
// The page is loaded again under prefers-reduced-motion: reduce. One frame after each step the camera
// is still and every kind is drawn whole or not at all.
const reduced = [];
if (!args["measure-only"]) {
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }, { name: "prefers-color-scheme", value: "dark" }] });
  await load(SIZES[0]);
  await run(`window.__cap.release && window.__cap.release()`);
  for (const [name, prep, trigger] of SURFACE.filter(([n]) => !/turn|tilt/.test(n))) {
    for (const a of prep) { await run(a); await sleep(300); }
    await run(trigger);
    const s = JSON.parse(await run(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(JSON.stringify(${dbgExpr("scene")})))))`));
    const part = Object.entries(s.vis).filter(([k, v]) => k !== "sky" && v > 0 && v < 1).map(([k, v]) => `${k} ${v}`);
    reduced.push({ name, moving: s.moving, part });
    await sleep(300);
  }
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }, { name: "prefers-color-scheme", value: "dark" }] });
  summary.reduced = reduced;
}

// ---- the checks ----
const failures = [];
const check = (name, ok, detail) => { if (!ok) failures.push(name); console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };
const late = results.filter((r) => r.late.length);
check("nothing becomes visible or hidden after the camera has stopped", !late.length, late.map((r) => `${r.size} ${r.name} (${r.late.map((c) => `${c.kind} ${c.to} at ${c.t} ms, stop ${r.stop}`).join("; ")})`).join(", "));
const bare = results.filter((r) => ["surface-planet", "planet-surface"].includes(r.name) && r.bare.length);
check("no frame between planet and surface draws neither the body nor the ground", !bare.length, bare.map((r) => `${r.size} ${r.name} ${r.bare.length} frames, ${r.bare[0]} to ${r.bare.at(-1)} ms`).join(", "));
if (!args["measure-only"]) { const moved = reduced.filter((r) => r.moving || r.part.length); check("under reduced motion every step is a cut: the camera is still a frame later and nothing is part drawn", !moved.length, moved.map((r) => `${r.name}${r.moving ? " moving" : ""} ${r.part.join(", ")}`).join("; ")); }
for (const s of SIZES) {
  if (args["measure-only"]) continue;
  const kb = ["surface-planet", "planet-surface"].reduce((n, name) => n + (results.find((r) => r.name === name && r.size === s.name)?.bytes ?? 0), 0) / 1024;
  check(`${s.name}: surface to planet and back uploads under 50 KB`, kb < 50, `${kb.toFixed(1)} KB`);
  const m = summary.sizes[s.name].script.surface;
  check(`${s.name}: the surface tier's script time is at most 1.0 ms median`, m.median <= 1.0, `${m.median} ms median, ${m.p95} p95, ${m.frames} frames`);
}
summary.transitions = results.map(({ picks, ...r }) => r); summary.failures = failures;
writeFileSync(join(OUT, `${TAG}-summary.json`), JSON.stringify(summary, null, 1));
console.log(`timelines in ${OUT}`);
await finish(failures.length && !args["no-check"] ? 1 : 0);
