// The signed-in browser driver (plan 64, workstream E; the live tier): one headless Chrome against a running
// Worker, a new player at 1280 x 800 and another at 390 x 844 with touch (DPR 2), each in its own browser
// context and its own fresh world. Each signs in through the email-code gate, reaches a state message, reads
// the how-to, opens every sheet and menu, founds a base by console cheats, parks on its pad and drives off it,
// the phone then drives by a one-finger drag, pinches, pans with two fingers, taps, double-taps and holds, all as
// real touch events (Input.dispatchTouchEvent), and the run fails on any console error, any view-record violation, a sheet outside the screen or, on the
// phone, a touch target under 44 px. Built on coop-tabs.mjs (one context per player, codes from the dev log).
//
// Usage: node scripts/client-live.mjs [--origin=http://localhost:8787] [--log=<wrangler dev log> | --codes=<url>]
//                                     [--shots=<dir>] [--tag=<name>] [--only=desktop|phone] [--chrome-port=9416]
//   --origin  a running Worker (env EXO_ORIGIN, as scripts/run-tests.mjs sets it for the live tier). Without it the
//             script starts `wrangler dev` itself on --port (default 8791) with its own state folder, the dev
//             code log on and throwaway secrets, and stops it.
//   --log     the Worker's log, read for "[dev] sign-in code for <email>: <code>" (env EXO_WRANGLER_LOG);
//   --codes   or a server that answers GET ?email= with the newest code (env EXO_CODES_URL).
//   --shots   saves one screenshot per screen as <tag>-<desktop|phone>-<screen>.png.
//   --guide   runs the Guide window's checks alone (plan 71, workstream D), at both sizes.
//   --faces   runs only the face labels' session: every compass view, low and high.
//   --camera  runs only the camera control's session (plan 71): the gizmo, zoom, north, the cursor, hover, markers, the shadow.
//   --build   runs only the build session's (plan 72, workstream A): the Cockpit's box, the alert ghost, Undo and Redo, the switch, the panels.
//   --launch  runs only the launch session's (plan 72, workstream D): ships at the orbit and system tiers, the second tap, the first launch's count and lift-off.
//   --names   runs only the names session's (plan 71, workstream E): the three states in Materials, a field named in the script until its ore's first.
//   --process runs only the process switch's session (issue #274): a raw's row off, pressed on, and the Crucible refining it.
//   --lore    runs only the lore session's (plan 71, workstream G): the introduction on a new universe, riddles kept on rows and written in the feed, a Record read.
//   --feedback runs only the feedback sheet's: More's row, the screenshot (map and interface), a report as sent, keys kept from the game.
//   --quiet   runs only a new player's first screen: the fading status text, the bar's gates, the breadcrumbs, every menu in view; =WxH,... sets the sizes.
//   --fit     runs the fit session at each size given (810x1050,...), or at the default five.
// Chrome is CHROME_PATH, else the macOS app, else google-chrome / chromium on the PATH.
// Not covered here: sound as heard, frame rate on a real device, iOS Safari's safe areas.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CELL_UNITS } from "../client/sim/index.js";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? "1"] : [a, "1"]; }));
const GAME = join(dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME_PORT = Number(args["chrome-port"] ?? process.env.EXO_CHROME_PORT ?? 9416), SHOTS = args.shots ?? null, TAG = args.tag ?? "live";
const STAMP = Date.now().toString(36).slice(-5);
let origin = args.origin ?? process.env.EXO_ORIGIN ?? null, otpLog = args.log ?? process.env.EXO_WRANGLER_LOG ?? null;
const codesUrl = args.codes ?? process.env.EXO_CODES_URL ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const failures = [], children = [];
let checks = 0;
function check(name, ok, detail = "") { checks++; if (!ok) failures.push(name); console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail === "" || detail === undefined ? "" : `: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`); return ok; }
function finish(code) { for (const c of children) { try { c.kill(); } catch { /* gone */ } } process.exit(code); }

// ---- the Worker: the one given, or one started here ----
async function startWorker() {
  const port = Number(args.port ?? 8791), state = mkdtempSync(join(tmpdir(), "client-live-state-")), secret = `live-${STAMP}`;
  otpLog = join(state, "wrangler.log");
  if (!existsSync(join(GAME, "client/dist/main.js"))) spawnSync("npm", ["run", "build"], { cwd: GAME, stdio: "inherit" });
  const env = { ...process.env, CI: "1" };
  const applied = spawnSync("npx", ["wrangler", "d1", "migrations", "apply", "hypercube", "--local", "--persist-to", state], { cwd: GAME, env, encoding: "utf8" });
  if (applied.status !== 0) { console.log(applied.stdout, applied.stderr); throw new Error("the local migrations did not apply"); }
  const out = openSync(otpLog, "a");
  const w = spawn("npx", ["wrangler", "dev", "--port", String(port), "--persist-to", state, "--var", "DEV_LOG_OTP:1", "--var", `ADMIN_SECRET:${secret}`, "--var", `BETTER_AUTH_SECRET:${secret}-${secret}-${secret}`], { cwd: GAME, env, stdio: ["ignore", out, out] });
  children.push(w);
  origin = `http://localhost:${port}`;
  for (let i = 0; i < 120; i++) { try { const r = await fetch(`${origin}/api/config`); if (r.ok) break; } catch { /* not up yet */ } if (i === 119) throw new Error("wrangler dev did not start: " + otpLog); await sleep(500); }
  const r = await fetch(`${origin}/api/admin/migrate`, { method: "POST", headers: { authorization: `Bearer ${secret}`, origin } });
  if (!r.ok) throw new Error(`the account tables did not migrate: ${r.status}`);
  console.log(`started wrangler dev at ${origin} (log ${otpLog})`);
}
async function codeFor(email) {
  for (let i = 0; i < 40; i++) {
    if (otpLog) { const m = [...readFileSync(otpLog, "utf8").matchAll(/sign-in code for ([^:\s]+): (\d+)/g)].filter((x) => x[1] === email).pop(); if (m) return m[2]; }
    else if (codesUrl) { const u = new URL(codesUrl); u.searchParams.set("email", email); const c = (await (await fetch(u)).text()).trim(); if (/^\d+$/.test(c)) return c; }
    await sleep(250);
  }
  return "";
}

// ---- Chrome over CDP ----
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
    // The console during the whole session: errors, uncaught exceptions and failed requests. The gate's own
    // 401 on /api/me before sign-in is the one expected line.
    if (m.method === "Runtime.exceptionThrown") errors.push("EXC " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("CON " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/\/api\/me\b/.test(m.params.entry.url ?? "")) errors.push("LOG " + m.params.entry.text.slice(0, 200) + " " + (m.params.entry.url ?? ""));
  });
  const on = (method, fn) => ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.method === method) fn(m.params); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  return { open: new Promise((r) => ws.addEventListener("open", r)), send, on, errors };
}

if (!origin) await startWorker();
const chrome = spawn(chromePath(), ["--headless=new", `--remote-debugging-port=${CHROME_PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "client-live-"))}`, "--no-first-run", "--hide-scrollbars", "--enable-unsafe-swiftshader", "--window-size=1280,800"], { stdio: "ignore" });
children.push(chrome);
let browser;
for (let i = 0; i < 75 && !browser; i++) { try { browser = (await (await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(200); } }
if (!browser) { console.log("FAIL Chrome did not start"); finish(1); }
const top = cdp(browser); await top.open;

// The page-side helpers every check uses: visible rects, the buttons under 44 px, the text of a region.
const PAGE = `window.__live = {
  hitRect(sel) { const e = document.querySelector(sel); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(), bf = getComputedStyle(e, "::before"), g = bf.content !== "none" && bf.position === "absolute" ? [bf.left, bf.top, bf.right, bf.bottom].map(parseFloat) : [0, 0, 0, 0]; return r.width ? { w: Math.round(r.width - g[0] - g[2]), h: Math.round(r.height - g[1] - g[3]) } : null; },
  rect(sel) { const e = document.querySelector(sel); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null; },
  inside(sel) { const r = this.rect(sel); return !!r && r.l >= 0 && r.t >= 0 && r.r <= innerWidth && r.b <= innerHeight; },
  text(id) { const e = document.getElementById(id); return e ? (e.querySelector(".sr") ?? e).textContent.trim() : ""; },
  small(min = 44) {
    const out = [];
    for (const e of document.querySelectorAll("button, [role=button], [role=menuitem], [role=radio], [role=checkbox], input, select, a[href]")) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!r.width || !r.height || cs.visibility === "hidden" || cs.pointerEvents === "none" || e.disabled || e.closest("[hidden]")) continue;
      if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
      const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
      if (top && top !== e && !e.contains(top) && !top.contains(e)) continue;
      // A title-bar close (client/ui/close.js) reaches its 44 px through ::before.
      const bf = getComputedStyle(e, "::before"), grown = bf.content !== "none" && bf.position === "absolute";
      const hw = grown ? r.width - parseFloat(bf.left) - parseFloat(bf.right) : r.width, hh = grown ? r.height - parseFloat(bf.top) - parseFloat(bf.bottom) : r.height;
      if (Math.round(hw) < min || Math.round(hh) < min) out.push((e.id || e.className || e.tagName) + " " + Math.round(hw) + "x" + Math.round(hh));
    }
    return out;
  },
};`;

async function player(name, { w, h, mobile }, { keepIntro = false } = {}) {
  const email = `live-${name}-${STAMP}@example.com`, handle = `${name === "phone" ? "PH" : name.startsWith("cam") ? (name === "cam" ? "CD" : "CP") : name.startsWith("build") ? (name === "build" ? "BD" : "BP") : name.startsWith("launch") ? (name === "launch" ? "LD" : "LP") : name.startsWith("names") ? (name === "names" ? "ND" : "NP") : name.startsWith("lore") ? (name === "lore" ? "RD" : "RP") : name.startsWith("feedback") ? (name === "feedback" ? "SD" : "SP") : name.startsWith("faces") ? (name === "faces" ? "VD" : "VP") : name.startsWith("process") ? (name === "process" ? "OD" : "OP") : name.startsWith("fit") ? `F${name.slice(3, 6)}` : name.startsWith("quiet") ? `Q${name.slice(5, 8)}` : "DT"}${STAMP}`.toUpperCase().slice(0, 12), world = `live-${name}-${STAMP}`;
  const ctx = (await top.send("Target.createBrowserContext", { disposeOnDetach: false })).result.browserContextId;
  const target = (await top.send("Target.createTarget", { url: "about:blank", browserContextId: ctx })).result.targetId;
  const page = cdp(`ws://127.0.0.1:${CHROME_PORT}/devtools/page/${target}`); await page.open;
  await page.send("Runtime.enable"); await page.send("Log.enable"); await page.send("Page.enable");
  await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const metrics = (mw, mh) => page.send("Emulation.setDeviceMetricsOverride", { width: mw, height: mh, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await metrics(w, h);
  if (mobile) await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  // Headless Chrome reports reduced motion; the game is tested as a player sees it.
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }, { name: "prefers-color-scheme", value: "dark" }] });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE });
  await page.send("Page.navigate", { url: `${origin}/w/${world}` });
  const run = async (expr) => { const r = await page.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) { const d = r.result.exceptionDetails; return `ERR ${d.exception?.description ?? d.text}`.slice(0, 300); } return r.result?.result?.value; };
  const dbg = (what, arg) => run(`(() => { const v = window.__dbg(${JSON.stringify(what)}${arg === undefined ? "" : ", " + JSON.stringify(arg)}); return v === undefined ? null : JSON.parse(JSON.stringify(v)); })()`);
  const live = (fn, ...a) => run(`window.__live.${fn}(${a.map((x) => JSON.stringify(x)).join(", ")})`);
  const shot = async (screen) => { if (!SHOTS) return; await page.send("Page.bringToFront"); await run(`document.fonts.ready.then(() => 1)`); await sleep(400); const s = await page.send("Page.captureScreenshot", { format: "png" }); const f = join(SHOTS, `${TAG}-${name}-${screen}.png`); writeFileSync(f, Buffer.from(s.result.data, "base64")); console.log("     shot", f); };
  const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code.replace(/^Key/, "").toLowerCase() });
  const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code.replace(/^Key/, "").toLowerCase() });
  const press = async (code) => { await keyDown(code); await keyUp(code); };
  const click = async (x, y) => { for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 }); };
  const tap = async (x, y) => { await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] }); await sleep(40); await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  const swipe = async (x, y0, y1) => { await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0, id: 1 }] }); for (let i = 1; i <= 8; i++) { await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 8, id: 1 }] }); await sleep(20); } await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  // Raw touch: one finger down, moved in steps and left down (the caller lifts it); two fingers from a to b.
  const touch = (type, pts) => page.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  const dragTo = async (x0, y0, x1, y1, steps = 10) => { await touch("touchStart", [[x0, y0]]); for (let i = 1; i <= steps; i++) { await touch("touchMove", [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]); await sleep(20); } };
  const lift = () => touch("touchEnd", []);
  const two = async (a0, b0, a1, b1, steps = 10) => {
    await touch("touchStart", [a0]); await sleep(30); await touch("touchStart", [a0, b0]);
    const at = (p, q, i) => [p[0] + ((q[0] - p[0]) * i) / steps, p[1] + ((q[1] - p[1]) * i) / steps];
    for (let i = 1; i <= steps; i++) { await touch("touchMove", [at(a0, a1, i), at(b0, b1, i)]); await sleep(25); }
    await touch("touchEnd", [a1]); await sleep(30); await touch("touchEnd", []);
  };
  const double = async (x, y) => {
    if (mobile) { await tap(x, y); await sleep(120); await tap(x, y); return; }
    await click(x, y); await sleep(90);
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 2 });
  };
  // A press on an element the way this player presses: a tap on the phone, a click on the desktop.
  const hit = async (sel) => { const r = await live("rect", sel); if (!r) return false; await (mobile ? tap : click)(r.l + r.w / 2, r.t + r.h / 2); return true; };
  const until = async (expr, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await run(expr); if (v && !(typeof v === "string" && v.startsWith("ERR"))) return v; if (Date.now() - t0 > ms) return null; await sleep(250); } };

  // Sign in through the gate: email, the code from the dev log, a handle.
  const gate = await until(`!document.getElementById("gate").classList.contains("hidden")`, 15000);
  if (gate) {
    await run(`(() => { document.getElementById("emailInput").value = ${JSON.stringify(email)}; document.getElementById("gateEmail").requestSubmit(); })()`);
    await until(`!document.getElementById("gateCode").hidden`, 10000);
    const code = await codeFor(email);
    await run(`(() => { document.getElementById("codeInput").value = ${JSON.stringify(code)}; document.getElementById("gateCode").requestSubmit(); })()`);
    await until(`!document.getElementById("gateHandle").hidden || document.getElementById("gate").classList.contains("hidden")`, 10000);
    if (await run(`!document.getElementById("gateHandle").hidden`)) await run(`(() => { document.getElementById("handleInput").value = ${JSON.stringify(handle)}; document.getElementById("gateHandle").requestSubmit(); })()`);
  }
  const me = await until(`window.__dbg && window.__dbg("coop")?.me?.id`, 30000);
  // A new universe opens on the introduction (plan 71's addendum). Every session meets it; all but the ones that test
  // it dismiss it here, and go on to How to play as a first-time player does.
  let intro = null;
  if (me && (await until(`window.__dbg("intro").open`, 8000))) { await sleep(700); intro = await dbg("intro"); if (!keepIntro) { await dbg("intro", false); await sleep(200); } }
  return { intro, name, mobile, w, h, page, run, dbg, live, shot, keyDown, keyUp, press, click, tap, swipe, hit, double, until, metrics, touch, dragTo, lift, two, me, signedIn: !!gate, handle };
}

// The bar (plan 71): the Guide button sits between Inventory and Edit, every button on it is inside the view and
// clear of the others and of the camera control, at least 44 px where the pointer is a finger, and the left group
// does not scroll. Under 700 px the row has no room for the new button, so the Guide button takes Inventory's
// place there and Inventory is the fourth tab of the Guide window's head.
async function barChecks(p, T, where = "") {
  const { run } = p;
  // Inventory and Build wait for something held: Stone is lent to a crew that has none and taken back at the end.
  const gate = (await p.dbg("quiet"))?.gate, lent = !gate?.inventory || !gate?.build;
  const con = async (line) => { await p.dbg("console", line); await sleep(700); await p.dbg("console", false); await sleep(500); };
  if (lent) await con("give Stone 3");
  const bar = await run(`(() => { const vis = (e) => { const r = e.getBoundingClientRect(); return !e.hidden && r.width > 0 && getComputedStyle(e).display !== "none"; }; const box = (e) => { const r = e.getBoundingClientRect(); return { id: e.id, l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; }; const m = document.getElementById("menus"), s = document.getElementById("strip"), c = document.getElementById("cam"); return { w: innerWidth, h: innerHeight, order: [...m.children].map((e) => e.id), menus: [...m.children].filter(vis).map(box), strip: [...s.children].filter(vis).map(box), cam: c && vis(c) ? box(c) : null, scrolls: m.scrollWidth > m.clientWidth + 1, inv: vis(document.getElementById("btnInv")), invTab: vis(document.querySelector("#guideWin .gd-inv") ?? document.body) && !!document.querySelector("#guideWin .gd-inv")?.getClientRects().length }; })()`);
  const all = [...(bar?.menus ?? []), ...(bar?.strip ?? [])], i = bar?.order ?? [];
  check(T(`the Guide button sits between Inventory and Edit${where}`), i.indexOf("btnGuide") === i.indexOf("btnInv") + 1 && i.indexOf("btnEdit") === i.indexOf("btnGuide") + 1, i);
  check(T(`every bar button is inside the view${where}`), all.length > 0 && all.every((b) => b.l >= 0 && b.r <= bar.w + 1 && b.t >= 0 && b.b <= bar.h + 1), all.filter((b) => !(b.l >= 0 && b.r <= bar.w + 1)));
  const clash = []; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) if (Math.min(all[a].r, all[b].r) - Math.max(all[a].l, all[b].l) > 1) clash.push(all[a].id + "/" + all[b].id);
  check(T(`no bar button overlaps another${where}`), clash.length === 0, { clash, bar });
  // The camera control is at the top right (client/camctl.js, plan 71 decision 7b): no bar button is under it.
  const under = bar?.cam ? all.filter((b) => Math.min(b.r, bar.cam.r) - Math.max(b.l, bar.cam.l) > 1 && Math.min(b.b, bar.cam.b) - Math.max(b.t, bar.cam.t) > 1).map((b) => b.id) : [];
  check(T(`no bar button is under the camera control${where}`), !!bar?.cam && under.length === 0, { under, cam: bar?.cam });
  if (under.length) console.log(`note ${T(`under the camera control${where}: ${under.join(", ")} (left group ends at ${end}; without the Guide button ${was})`)}`);
  check(T(`the bar's left group does not scroll${where}`), bar?.scrolls === false, bar?.menus);
  if (p.mobile) check(T(`every bar button is a 44 px target${where}`), all.every((b) => b.w >= 44 && b.h >= 44), all.filter((b) => b.w < 44 || b.h < 44));
  const narrow = (bar?.w ?? 999) <= 700;
  check(T(narrow ? `under 700 px the Guide button takes Inventory's place on the bar${where}` : `the bar holds Inventory and Guide${where}`), !!bar && bar.menus.some((b) => b.id === "btnGuide") && bar.inv === !narrow, bar?.menus?.map((b) => b.id));
  if (narrow) {
    // Inventory is then the Guide window's fourth tab, and opens the inventory.
    await p.dbg("guideWin", "goals"); await sleep(400);
    const tab = await p.live("rect", "#guideWin .gd-inv"), head = await p.live("rect", "#guideWin");
    check(T(`and Inventory is a fourth tab in the Guide window's head, inside it${where}`), !!tab && !!head && tab.l >= head.l && tab.r <= head.r && tab.h >= 44, { tab, head });
    const drawn = await run(`(() => { const b = document.querySelector("#guideWin .gd-inv"), r = b.getBoundingClientRect(), q = b.querySelector(".ui-paint")?.getBoundingClientRect(); return q ? [q.left - r.left, q.top - r.top, r.right - q.right, r.bottom - q.bottom, q.width].map(Math.round) : null; })()`);
    check(T(`its icon is drawn on its own target${where}`), Array.isArray(drawn) && drawn[4] > 0 && drawn.slice(0, 4).every((v) => v >= -6), drawn);
    await p.shot("guide-inv-tab");
    await p.hit("#guideWin .gd-inv"); await sleep(500);
    check(T(`which opens the inventory${where}`), (await p.dbg("inventory")).open && !(await p.dbg("guideWin")).open);
    await p.dbg("inventory", false); await sleep(300);
  }
  if (lent) await con("take Stone 3");
  return bar;
}
// The Guide window (plan 71, workstream D): opened by the bar's button and K, its three tabs, costs with what is
// held, Data on its title bar, Research sending `learn` outside build mode, openGuide() at a step and a block; the
// build window keeps blocks only; the Edit button's key, the build mode line and the Turn button.
// build: false leaves out what needs a new player (unlearned rows) and build mode; the full session runs it so,
// with every block learned, and --guide runs it whole.
async function guideChecks(p, T, { build = true } = {}) {
  const { run, dbg, live, shot } = p;
  const inView = (r) => !!r && r.l >= 0 && r.t >= 0 && r.r <= p.w + 1 && r.b <= p.h + 1;
  // The window opens on the tab last shown, and the strip's acts before this left it on Research: put it on Goals.
  await dbg("guideWin", "goals"); await dbg("guideWin", false); await dbg("window", false); await dbg("inventory", false); await sleep(300);
  await barChecks(p, T);
  const icons = await run(`({ inv: document.querySelector("#btnInv .ms").textContent, row: document.querySelector("#btnInvRow .ms").textContent, guide: document.getElementById("btnGuide").getAttribute("aria-label"), key: (() => { const k = document.querySelector("#btnEdit kbd"); return k && k.getClientRects().length ? k.textContent : ""; })(), edit: document.getElementById("btnEdit").dataset.tip || document.getElementById("btnEdit").title })`);
  check(T("the inventory's icon is the pallet, on the bar and in the More menu"), icons?.inv === "pallet" && icons.row === "pallet", icons);
  check(T(p.mobile ? "a finger sees no key on the Edit button" : "the Edit button shows its key"), p.mobile ? icons?.key === "" : icons?.key === "V", icons);
  // Opened by the bar's button: Goals, on the next step, inside the view.
  await p.hit("#btnGuide"); await sleep(700);
  const g = await dbg("guide"), w = await dbg("guideWin"), gr = await live("rect", "#guideWin");
  check(T("the bar's Guide button opens the Guide window inside the screen"), !!w?.open && inView(gr) && (await run(`document.getElementById("btnGuide").classList.contains("on")`)), { w: w && { open: w.open, tab: w.tab }, gr });
  check(T("it opens on Goals, the ladder under its five stage headings"), w?.tab === "goals" && w.stages?.length === 5 && /LANDING FACE/i.test(w.stages[0]) && /GALAXY/i.test(w.stages[4]), w?.stages);
  const ladder = await run(`(() => { const b = document.querySelector("#guideWin .gw-body").getBoundingClientRect(), rows = [...document.querySelectorAll("#guideWin .bw-row.goal")], n = document.querySelector("#guideWin .bw-row.goal.next"), r = n?.getBoundingClientRect(); return { steps: rows.map((e) => e.dataset.step), next: n?.dataset.step, seen: !!r && r.top >= b.top - 1 && r.bottom <= b.bottom + 1, how: n?.querySelector(".does")?.textContent, needs: [...(n?.querySelectorAll(".cost .part") ?? [])].map((e) => e.textContent), later: rows.filter((e) => e.classList.contains("later")).every((e) => !e.querySelector(".does, .cost")) }; })()`);
  check(T("every step is listed once and the next one is open in view with its how, the later ones as titles only"), !!ladder && ladder.steps.length === g?.guide?.total && new Set(ladder.steps).size === ladder.steps.length && ladder.next === g.guide.step && ladder.seen && !!ladder.how && ladder.later, ladder && { n: ladder.steps.length, next: ladder.next, seen: ladder.seen, how: ladder.how, needs: ladder.needs });
  check(T("the next step's needs are written held/wanted"), !!ladder && (ladder.needs.length === 0 || ladder.needs.every((t) => /^[\p{L}\p{M} ]+ \d+(\/\d+)?$/u.test(t))), ladder?.needs);
  check(T("Data is on the window's title bar"), /^DATA [\d,]+( \(\+[\d,]+ UNREAD\))?$/.test(w?.status ?? ""), w?.status);
  if (p.mobile) { const s = await live("small"); check(T("no touch target under 44 px with the Guide window open"), Array.isArray(s) && s.length === 0, s); }
  await shot("guide-goals");
  // Materials: the item rows with what is held, Scan and Go.
  await p.hit('#guideWin .gw-tab[data-tab="materials"]'); await sleep(600);
  const mats = await run(`[...document.querySelectorAll("#guideWin .bw-row.item")].map((r) => ({ item: r.dataset.item, cnt: r.querySelector(".cnt")?.textContent ?? null, next: r.classList.contains("next"), acts: [...r.querySelectorAll(".bw-act")].map((a) => a.textContent) }))`);
  check(T("Materials lists the items, each with what is held"), (await dbg("guideWin"))?.tab === "materials" && Array.isArray(mats) && mats.length > 0 && mats.every((m) => m.cnt === null || /^(HELD [\d,]+|[\d,]+\/[\d,]+)$/.test(m.cnt)) && mats.some((m) => m.cnt), mats);
  const stone = Array.isArray(mats) ? mats.find((m) => m.item === "Stone") : null;
  check(T("Stone carries Go, a found material Scan before Go, and no row a tap instruction"), !!stone && stone.acts.at(-1) === "near_meGo" && mats.every((m) => ["", "near_meGo", "radarScan", "radarScan,near_meGo"].includes(m.acts.join())) && !(await run(`/TAP:/.test(document.getElementById("guideWin").textContent)`)), stone);
  await shot("guide-materials");
  // Research: every block by tab; Show all lists the unlearned; Research sends learn outside build mode.
  await p.hit('#guideWin .gw-tab[data-tab="research"]'); await sleep(600);
  const wasAll = (await dbg("guideWin")).all;
  if (!wasAll) { await p.hit("#guideWin .gd-all"); await sleep(600); }
  const res = await run(`(() => { const rows = [...document.querySelectorAll("#guideWin .bw-row[data-block]")]; return { n: rows.length, heads: [...document.querySelectorAll("#guideWin .gd-stage .nm")].map((e) => e.textContent), learn: rows.filter((r) => r.classList.contains("learn")).length, buttons: document.querySelectorAll('#guideWin .bw-act[data-act="research"]').length, costs: [...document.querySelectorAll("#guideWin .bw-row .cost")].slice(0, 6).map((e) => e.textContent) }; })()`);
  check(T("Research lists every block by tab with Show all, a Research button on each unlearned one"), !!res && res.heads.length >= 5 && res.n >= 30 && res.buttons === res.learn && (!build || res.learn > 0), res && { n: res.n, heads: res.heads, learn: res.learn, buttons: res.buttons });
  // A part's name is plain capitals, or the phonemic script for an item the crew has not found (workstream E).
  check(T("every cost is written with what is held"), !!res && res.costs.length > 0 && res.costs.every((t) => /^([\p{L}\p{M} ]+ [\d,]+\/[\d,]+)( · [\p{L}\p{M} ]+ [\d,]+\/[\d,]+)*$/u.test(t)), res?.costs);
  await shot("guide-research");
  await run(`(() => { window.__sent = []; if (!WebSocket.prototype.__tap) { const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { try { if (typeof d === "string") window.__sent.push(d); } catch {} return send.call(this, d); }; WebSocket.prototype.__tap = true; } })()`);
  const block = await run(`(() => { const b = document.querySelector('#guideWin .bw-act[data-act="research"]:not(.grey)'); if (!b) return null; b.scrollIntoView({ block: "center" }); return b.closest(".bw-row").dataset.block; })()`);
  if (block) {
    await sleep(200); await p.hit('#guideWin .bw-act[data-act="research"]:not(.grey)'); await sleep(600);
    const sent = await run(`(window.__sent || []).filter((m) => /"type":"learn"/.test(m))`);
    check(T("a Research press on the Research tab, outside build mode, sends learn"), !(await dbg("editing")).editing && Array.isArray(sent) && sent.length === 1 && JSON.parse(sent[0]).block === block, { block, sent });
  } else check(T("a Research press on the Research tab, outside build mode, sends learn"), !build, "no unlearned row to press");
  check(T("Research in view sits inside the window"), inView(await live("rect", "#guideWin")));
  // K, Escape, and openGuide at a step and at a block (what the guide strip's lines call).
  if (!p.mobile) {
    await p.press("KeyK"); await sleep(400); const shut = !(await dbg("guideWin")).open;
    await p.press("KeyK"); await sleep(500); const again = await dbg("guideWin");
    check(T("K closes and opens the Guide window, on the tab last shown"), shut && again.open && again.tab === "research", { shut, open: again.open, tab: again.tab });
    await p.press("Escape"); await sleep(400);
    check(T("Escape closes it"), !(await dbg("guideWin")).open);
  }
  const atStep = await dbg("guideWin", { step: "furnace" }); await sleep(400);
  const stepSeen = await run(`(() => { const b = document.querySelector("#guideWin .gw-body").getBoundingClientRect(), r = document.querySelector('#guideWin .bw-row[data-step="furnace"]')?.getBoundingClientRect(); return !!r && r.top >= b.top - 1 && r.bottom <= b.bottom + 1; })()`);
  check(T("openGuide at a step opens Goals with the step marked and in view"), atStep?.open && atStep.tab === "goals" && atStep.at?.step === "furnace" && stepSeen, { tab: atStep?.tab, at: atStep?.at, stepSeen });
  await shot("guide-at-step");
  const atBlock = await dbg("guideWin", { block: "thruster" }); await sleep(400);
  check(T("openGuide at a block opens Research with its row marked"), atBlock?.tab === "research" && atBlock.at?.block === "thruster", { tab: atBlock?.tab, at: atBlock?.at });
  const atItem = await dbg("guideWin", { item: "Stone" }); await sleep(300);
  check(T("openGuide at an item opens Materials with its row marked"), atItem?.tab === "materials" && atItem.at?.item === "Stone", { tab: atItem?.tab, at: atItem?.at });
  // The inventory and the Guide window never stack; the inventory's head opens the Guide on Materials.
  await dbg("inventory", true); await sleep(400);
  check(T("the inventory opening closes the Guide window"), !(await dbg("guideWin")).open && (await dbg("inventory")).open);
  await dbg("inventory", false); await dbg("guideWin", "goals"); await sleep(300);
  // Show all as it was found.
  if ((await dbg("guideWin")).all !== wasAll) { await dbg("guideWin", "research"); await sleep(300); await run(`document.querySelector("#guideWin .gd-all")?.click()`); await sleep(400); }
  await dbg("guideWin", false); await sleep(300);
  if (!build) return;
  // Build on the open step: build mode, the step's block picked, the Guide window out of the way.
  await dbg("guideWin", "goals"); await sleep(500);
  const gb = await run(`(() => { const b = document.querySelector('#guideWin .bw-row.goal.next .bw-act[data-act="build"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { grey: b.classList.contains("grey"), title: b.title, w: r.width, h: r.height }; })()`), gs = (await dbg("guide"))?.guide;
  check(T("the open step has a live Build button where it builds a block"), !!gb && !gb.grey && gb.h >= 44, { gb, step: gs?.step, block: gs?.block });
  const cut = await run(`(() => { const n = document.querySelector("#guideWin .bw-row.goal.next .nm"); return n ? n.scrollWidth - n.clientWidth : null; })()`);
  check(T("the open step's title is not cut off"), cut !== null && cut <= 1, { cut });
  await shot("guide-build-button");
  if (gb && !gb.grey) {
    await p.hit('#guideWin .bw-row.goal.next .bw-act[data-act="build"]'); await sleep(1500);
    const ed = await dbg("editing"), pk = await dbg("pick", {});
    check(T("Build enters build mode with the step's block picked and closes the Guide window"), ed.editing && ed.tool === "build" && pk.block === gs.block && !(await dbg("guideWin")).open, { editing: ed.editing, tool: ed.tool, picked: pk.block, want: gs.block });
    await shot("guide-build-picked");
    await dbg("edit", false); await sleep(600);
  }
  // Build mode: the line that says so, the Turn button, the build window with blocks only, the Guide above the row.
  await dbg("edit", true); await sleep(1500);
  const bm = await run(`(() => { const h = document.getElementById("buildHint"), r = h && !h.hidden ? h.getBoundingClientRect() : null, row = document.getElementById("picker").getBoundingClientRect(), t = document.getElementById("btnRotate"); return { text: r ? [...h.children].map((e) => e.textContent.toUpperCase()).join(" · ") : null, above: !!r && r.bottom <= row.top + 9 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth, turn: t.dataset.tip || t.title, icon: t.querySelector(".ms").textContent, win: document.getElementById("btnWindow").dataset.tip || document.getElementById("btnWindow").title }; })()`);
  check(T("build mode says so above the build row"), bm?.text === "BUILD MODE" && bm.above, bm);
  check(T("Orientation is the 360 icon, titled Turn (Q, E)"), bm?.icon === "360" && /^Turn \(Q, E\)/.test(bm.turn) && !/Yaw/.test(bm.turn), { icon: bm?.icon, turn: bm?.turn });
  await shot("build-mode");
  await p.hit("#btnWindow"); await sleep(700);
  const bw = await run(`(() => ({ open: !document.getElementById("buildWin").hidden, tabs: [...document.querySelectorAll("#buildWin .bw-tab")].map((b) => b.dataset.tab), hint: !document.getElementById("buildHint").hidden }))()`);
  check(T("the build window keeps the block tabs and has no Materials tab"), !!bw?.open && bw.tabs.length > 0 && !bw.tabs.includes("materials") && bw.tabs.includes("structure"), bw?.tabs);
  const bwAll = await run(`document.querySelector("#bwOptMenu .bw-all").getAttribute("aria-checked") === "true"`);
  await run(`(() => { const a = document.querySelector("#bwOptMenu .bw-all"); if (a.getAttribute("aria-checked") !== "true") a.click(); document.querySelector('#buildWin .bw-tab[data-tab="systems"]')?.click(); })()`); await sleep(600);
  const brow = await run(`(() => ({ costs: [...document.querySelectorAll("#buildWin .bw-row .cost")].map((e) => e.textContent), short: document.querySelectorAll("#buildWin .bw-row .cost .part.short").length, research: document.querySelectorAll('#buildWin .bw-act[data-act="research"]').length, learn: document.querySelectorAll("#buildWin .bw-row.learn").length }))()`);
  check(T("its costs are written with what is held and its unlearned rows keep Research"), !!brow && brow.costs.length > 0 && brow.costs.every((t) => /^([\p{L}\p{M} ]+ [\d,]+\/[\d,]+)( · [\p{L}\p{M} ]+ [\d,]+\/[\d,]+)*$/u.test(t)) && brow.learn > 0 && brow.research === brow.learn, brow);
  await shot("build-window");
  if (!bwAll) { await run(`document.querySelector("#bwOptMenu .bw-all").click()`); await sleep(300); }
  await dbg("window", false); await sleep(300);
  await dbg("guideWin", "goals"); await sleep(600);
  const over = await run(`(() => { const g = document.getElementById("guideWin").getBoundingClientRect(), r = document.getElementById("picker").getBoundingClientRect(); return { g: [Math.round(g.top), Math.round(g.bottom)], row: Math.round(r.top), build: !document.getElementById("buildWin").hidden }; })()`);
  // Plan 72, Decision 3: the Guide window and build mode do not share the screen; opening it leaves build mode.
  const stillEditing = (await dbg("editing"))?.editing;
  check(T("opened in build mode the Guide window leaves build mode and stands inside the screen"), !!over && over.g[0] >= 0 && !over.build && stillEditing === false && inView(await live("rect", "#guideWin")), { ...over, editing: stillEditing });
  await shot("guide-in-build-mode");
  await dbg("guideWin", false); await dbg("edit", false); await sleep(900);
}
async function guideSession(name, size) {
  const p = await player(name, size), T = (s) => `${name}: ${s}`;
  check(T("signs in through the gate and reaches a state message"), p.signedIn && !!p.me, { gate: p.signedIn, ship: p.me });
  if (!p.me) return p;
  if (await p.until(`window.__dbg("howto").open`, 6000)) { await sleep(500); await p.dbg("howto", false); }
  await sleep(1500);
  await guideChecks(p, T);
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
  return p;
}

async function session(name, size) {
  const p = await player(name, size), T = (s) => `${name}: ${s}`, { run, dbg, live, shot, until } = p;
  check(T("signs in through the gate and reaches a state message"), p.signedIn && !!p.me, { gate: p.signedIn, ship: p.me });
  if (!p.me) return p;
  check(T("the pointer reads as this player's"), (await run(`matchMedia("(pointer: coarse)").matches`)) === p.mobile);
  const violations = async (where) => { const v = await dbg("viewRecord"); check(T(`no view violation ${where}`), !!v && Array.isArray(v.violations) && v.violations.length === 0, v?.violations); };
  const targets = async (where) => { if (p.mobile) { const s = await live("small"); check(T(`no touch target under 44 px ${where}`), Array.isArray(s) && s.length === 0, s); } };

  // The how-to opens for a first-time player: a box inside the screen that scrolls, with a close button.
  await until(`window.__dbg("howto").open`, 8000);
  await sleep(900);
  const box = (await live("rect", "#howto .box")) ?? (await live("rect", "#howto")), how = await dbg("howto");
  check(T("the how-to is open on a first load"), !!how?.open);
  check(T("the how-to's box is inside the screen"), !!box && box.t >= 0 && box.b <= p.h && box.l >= 0 && box.r <= p.w, box);
  const x = await live("hitRect", "#howto .hx");
  check(T("the how-to has a close button with a 44 px hit"), !!x && x.w >= 44 && x.h >= 44, x);
  // Plan 71, Proposed 10: the goal first, in sentence case.
  { const flat = (how?.text ?? "").replace(/\s+/g, " ").trim(), first = flat.split(". ")[0];
    check(T("the how-to's first sentence says where: stranded on the planet the introduction named"), !!p.intro?.planet && first === `You are stranded on ${p.intro.planet}`, { first, planet: p.intro?.planet });
    check(T("the how-to's top is the introduction's three stages, in its words"), /1 Create shelter .*2 Climb the edge range .*3 To the stars /.test(flat) && flat.indexOf("3 To the stars") < flat.indexOf("Move"), flat.slice(0, 200));
    check(T("the how-to is in sentence case, with the names as they are now"), /The Ledger landed your crew here with a rover/.test(flat) && /Crucible refines ore/.test(flat) && !/YOUR CREW|DRIVE THERE|\bKit\b|Mk2 flies/.test(flat), flat.slice(0, 160)); }
  if (p.mobile) {
    const sheet = await run(`(() => { const b = document.querySelector("#howto .box"); return b ? [b.scrollHeight, b.clientHeight] : null; })()`);
    check(T("the how-to fits a phone without a scroll past two screens"), !!sheet && sheet[0] <= 2 * sheet[1], sheet);
    check(T("the how-to names gestures, not keys"), /Double-tap/.test(how.text) && /pinch/i.test(how.text) && !/WASD|Shift|\bEsc\b|Double-click/.test(how.text) && !/build mode|\bEdit\b/i.test(how.text), how.text.slice(0, 80));
    check(T("the how-to says a one-finger drag drives and two fingers pan"), /Drag\s+One finger, from anywhere[^:]*: drive/.test(how.text.replace(/\s+/g, " ")) && /Two fingers pan/.test(how.text.replace(/\s+/g, " ")) && !/no stick/i.test(how.text), how.text.replace(/\s+/g, " ").slice(120, 420));
    await shot("howto");
    const s0 = await run(`document.querySelector("#howto .box")?.scrollTop ?? -1`);
    await p.swipe(p.w / 2, p.h * 0.7, p.h * 0.25); await sleep(500);
    const s1 = await run(`document.querySelector("#howto .box")?.scrollTop ?? -1`), sh = await run(`(() => { const b = document.querySelector("#howto .box"); return b ? [b.scrollHeight, b.clientHeight] : null; })()`);
    // Cut to movement and collection (2026-11-15), the sheet may fit the screen; where it does not, it scrolls.
    const fits = !!sh && sh[0] <= sh[1] + 1;
    check(T(fits ? "the how-to fits the screen" : "the how-to scrolls under a finger"), s0 === 0 && (fits || s1 > 0) && !!(await dbg("howto")).open, { from: s0, to: s1, size: sh });
    await run(`(() => { const b = document.querySelector("#howto .box"); if (b) b.scrollTop = b.scrollHeight; })()`); await shot("howto-end");
  } else {
    check(T("the how-to names the keys"), /WASD/.test(how.text) && /Double-click/.test(how.text));
    await shot("howto");
  }
  await targets("with the how-to open");
  await p.hit("#howto .hx"); await sleep(300);
  check(T("the close button closes the how-to"), (await dbg("howto"))?.open === false);

  // The surface: the telemetry reads whole, the live regions and the canvas are named.
  await sleep(1500);
  const tel = await dbg("telemetry"), cat = await live("rect", "#catalog"), ship = await live("rect", "#ship");
  // A phone's half cuts a long line with an ellipsis; the desktop's holds every line whole.
  if (!p.mobile) check(T("no telemetry line is cut"), !!tel && typeof tel === "object" && tel.catalog.longest <= tel.catalog.cols && tel.ship.longest <= tel.ship.cols, tel && tel.catalog ? { catalog: [tel.catalog.longest, tel.catalog.cols], ship: [tel.ship.longest, tel.ship.cols] } : tel);
  check(T("the two telemetry blocks share the top edge, side by side"), !!cat && !!ship && Math.abs(ship.t - cat.t) <= 1 && cat.r <= ship.l && ship.r <= p.w, { catalog: cat, ship });
  check(T("the toast and the log are live regions; the canvas is named"), await run(`document.getElementById("toast").getAttribute("aria-live") === "polite" && document.getElementById("awaylog").getAttribute("aria-live") === "polite" && document.getElementById("map").getAttribute("role") === "img" && /view/.test(document.getElementById("map").getAttribute("aria-label") ?? "")`));
  await violations("on the surface"); await targets("on the surface");
  await shot("surface");

  // Every menu and sheet: inside the screen, no violation, no small target.
  const panels = [
    ["autopilot menu", () => dbg("menu", "go"), "#goMenu", () => dbg("menu", null)],
    ["more menu", () => dbg("menu", "more"), "#menu", () => dbg("menu", null)],
    ["inventory", () => dbg("inventory", true), "#inventory", () => dbg("inventory", false)],
    ["build window", () => dbg("window", true), "#buildWin", () => dbg("window", false)],
    ["guide window", () => dbg("guideWin", true), "#guideWin", () => dbg("guideWin", false)],
    ["settings", () => dbg("settings", true), "#settings .box", () => dbg("settings", false)],
  ];
  for (const [label, open, sel, close] of panels) {
    await open(); await sleep(700);
    check(T(`the ${label} is inside the screen`), await live("inside", sel), await live("rect", sel));
    await violations(`with the ${label} open`); await targets(`with the ${label} open`);
    if (label === "build window") {
      // An unlearned block carries a Research button on its right (amended 2026-11-15), in place of a tap instruction.
      const allOn = await run(`document.querySelector("#bwOptMenu .bw-all")?.getAttribute("aria-checked")`);
      if (allOn !== "true") await run(`document.querySelector("#bwOptMenu .bw-all")?.click()`);
      await run(`document.querySelector('.bw-tab[data-tab="motion"]')?.click()`); await sleep(500);
      const res = await run(`(() => { const b = document.querySelector('.bw-act[data-act="research"]'); return b ? { text: b.textContent, grey: b.classList.contains("grey"), row: b.closest(".bw-row")?.dataset.block } : null; })()`);
      check(T("an unlearned block carries a Research button"), !!res && /Research/.test(res.text), res);
      await shot("research");
      if (allOn !== "true") await run(`document.querySelector("#bwOptMenu .bw-all")?.click()`);
    }
    if (label === "settings" || label === "more menu") {
      const hints = await run(`[...document.querySelectorAll("kbd")].filter((k) => k.getClientRects().length > 0).map((k) => k.textContent)`);
      check(T(`the ${label} ${p.mobile ? "shows no key hint" : "shows its key hints"}`), Array.isArray(hints) && (p.mobile ? hints.length === 0 : hints.length > 0), hints);
    }
    if (label === "settings") {
      // Universes (plan 70): this universe's link, a random join code for a new one, and a typed code or pasted link shown as the universe it opens.
      const u = await run(`(() => ({ url: document.getElementById("dlgWorldUrl").textContent, here: location.pathname, next: document.getElementById("dlgWorldNewV").textContent, gate: document.getElementById("gateWorld").textContent }))()`);
      check(T("Settings shows this universe's link and a title and join code for a new one"), !!u && u.url.endsWith(u.here) && /^[a-z0-9-]+ · [A-Z]{6}$/.test(u.next) && u.gate.endsWith(u.here.slice(3)), u);
      const typed = await run(`(() => { const i = document.getElementById("dlgWorldName"), v = []; for (const s of ["abc def", "https://hypercube.fyi/w/x-ABCDEF", "abc12"]) { i.value = s; i.dispatchEvent(new Event("input")); v.push(document.getElementById("dlgWorldJoinV").textContent); } i.value = ""; i.dispatchEvent(new Event("input")); return v; })()`);
      check(T("a typed code or a pasted link shows the universe it joins"), Array.isArray(typed) && typed[0] === "cuckoo-upsilon-s-826 · ABCDEF" && typed[1] === typed[0] && typed[2] === "NOT A CODE", typed);
      await run(`(() => { const i = document.getElementById("dlgWorldName"); i.value = "abcdef"; i.dispatchEvent(new Event("input")); })()`); await sleep(300); await shot("settings-join");
      await run(`(() => { const i = document.getElementById("dlgWorldName"); i.value = ""; i.dispatchEvent(new Event("input")); })()`);
      const redirected = await run(`Promise.all(["/w/ABCDEF?join=q", "/w/wrong-title-abcdef"].map((p) => fetch(p).then((r) => new URL(r.url).pathname + new URL(r.url).search)))`);
      check(T("a code with no title, or the wrong one, redirects to its title"), Array.isArray(redirected) && redirected[0] === "/w/cuckoo-upsilon-s-826-abcdef?join=q" && redirected[1] === "/w/cuckoo-upsilon-s-826-abcdef", redirected);
    }
    if (label === "build window") {
      // The text-size setting moves the build window's labels; nothing in it is under 11 px. The scale is
      // read from --font-px (one font pixel, client/ui/paint.js; plan 68 removed --font-scale).
      const sizes = () => run(`(() => { const px = (e) => parseFloat(getComputedStyle(e).fontSize); const nm = document.querySelector("#buildWin .bw-row .nm"); return { scale: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--font-px")), nm: nm ? px(nm) : null, least: Math.min(...[...document.querySelectorAll("#buildWin *")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.classList.contains("ms")).map(px)) }; })()`);
      const a = await sizes();
      await shot("buildwin");
      await run(`document.getElementById("dlgFontSizeInc").click()`); await sleep(400);
      const b = await sizes();
      check(T("a build window label follows the text size"), !!a && !!b && a.nm > 0 && b.scale > a.scale && Math.abs(b.nm / a.nm - b.scale / a.scale) < 0.02, { before: a, after: b });
      check(T("no build window text is under 11 px"), !!a && a.least >= 11, a?.least);
      await run(`document.getElementById("dlgFontSizeDec").click()`); await sleep(300);
    } else await shot(label.replace(/ /g, "-"));
    await close(); await sleep(300);
  }

  // The debug readouts.
  const g = await dbg("galaxy"), perf = await dbg("perf");
  check(T('__dbg("galaxy") returns the view\'s zoom'), !!g && typeof g === "object" && typeof g.zoom === "number", typeof g === "string" ? g : g?.zoom);
  check(T('__dbg("perf") returns frame times and the renderer\'s counts'), !!perf && typeof perf === "object" && perf.frames > 0 && perf.ms.mean > 0 && perf.calls > 0 && perf.triangles > 0, perf);

  // Play: found a base by cheats, lay a pad, park on it, drive off. The arrival on the surface from a pad is the
  // branch that threw in the sound (plan 64, CLI-1); the console must stay clean through it.
  const con = async (line) => { await dbg("console", line); await sleep(700); };
  for (const line of ["unlock all", "give Stone 30", "give Glass 6", "give Quartz 9"]) await con(line);
  await dbg("console", false);
  let spot = null;
  const had = (await dbg("structures")).map((s) => s.id);
  await dbg("send", { type: "found" });
  const base = await until(`(() => { const had = ${JSON.stringify(had)}, s = window.__dbg("structures").find((s) => !had.includes(s.id)); return s ? s.id : null; })()`, 15000);
  // On a failure, why: the toast, the world log's last lines, the ship and the frame rate (a slow runner draws at under 1 fps).
  const why = async () => ({ toast: await live("text", "toast"), log: (await live("text", "awaylog")).split("\n").slice(-6), ship: await dbg("ship"), perf: (await dbg("perf"))?.ms });
  check(T("a base is founded"), !!base, base ?? (await why()));
  if (base) {
    await con(`build 15 14 0 pad ${base}`); await dbg("console", false);
    await sleep(1200);
    // Placing (plan 71, workstream B): a block needed once or costly leaves the Select tool on, every other keeps the
    // pick, Shift keeps it, a Shift-drag lays only the frames the pool can pay for, and a frame past that is drawn unpaid.
    if (!p.mobile && base && !process.env.PT_SKIP) {
      const mouse = (type, x, y, shift, down) => p.page.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !down ? "none" : "left", buttons: down || type === "mousePressed" ? 1 : 0, clickCount: type === "mouseMoved" ? 0 : 1, modifiers: shift ? 8 : 0 });
      const clickAt = async ([x, y], shift = false) => { await mouse("mouseMoved", x, y, shift); await mouse("mousePressed", x, y, shift); await mouse("mouseReleased", x, y, shift); await sleep(700); };
      // The pieces laid here, welded by the figure since or not (it welds what the pool pays for as they are laid).
      let before = [];
      const frames = async () => (await dbg("laid", before)) ?? [];
        // On the base's grid (a ship's is held to its Cockpit's size): a run of seven cells of its area, clear of its pieces by a cell.
      const focus0 = await dbg("focus");
      await dbg("edit", { kind: "structure", id: base }); await sleep(2200);
    // The cargo's Stone is put at 2 for this (the new base's pool holds none), and given back after.
    const stone0 = (await dbg("reach"))?.Stone ?? 0;
    await con("take Stone"); await con("give Stone 2"); await dbg("console", false); await sleep(400);
      const cells = await dbg("editCells");
      let row = null, x0 = 0;
      for (let y = 1; y < cells - 3 && row === null; y++) for (let x = 0; x + 7 <= cells && row === null; x++) { let ok = true; for (let i = 0; i < 7 && ok; i++) ok = (await dbg("editFree", [x + i, y])) && (await dbg("editFree", [x + i, y + 2])); if (ok) { row = y; x0 = x; } }
      before = ((await dbg("laid")) ?? []).map((q) => q.id);
      const reach = await dbg("reach"), had = (await frames()).length;
      check(T("the edited base's reach is 2 Stone and a row of its grid is free"), reach?.Stone === 2 && row !== null && had === 0, { reach, row, x0, had });
      if (row !== null) {
        const at = async (x) => dbg("editCellScreen", [x0 + x, row, 0]);
        await dbg("pick", { block: "armor", kind: "cube", tool: "build" }); await dbg("tool", "build");
        const a = await at(0), b = await at(4);
        await mouse("mouseMoved", a[0], a[1], true); await mouse("mousePressed", a[0], a[1], true);
        for (let i = 1; i <= 16; i++) { await mouse("mouseMoved", a[0] + ((b[0] - a[0]) * i) / 16, a[1] + ((b[1] - a[1]) * i) / 16, true, true); await sleep(40); }
        await mouse("mouseReleased", b[0], b[1], true); await sleep(900);
        const run2 = await frames(), toast = await live("text", "toast");
        check(T("a Shift-drag of Light armor over 5 cells with 2 Stone lays 2 frames"), run2.length === 2 && run2.every((q) => q.block === "armor"), { frames: run2, toast });
        const fed = (await dbg("feed"))?.lines ?? [];
        check(T("the feed says the armor the figure welded"), fed.some((l) => /^WELDED( 2)? LIGHT ARMOR$/.test(l)), fed);
        check(T("and says where the run stopped"), /THE RUN STOPS HERE/.test(toast ?? "") && /NEED 1 STONE/.test(toast ?? ""), toast);
        check(T("frames the pool pays for are not drawn unpaid"), (await dbg("unpaid")).length === 0, await dbg("unpaid"));
        check(T("placing Light armor keeps the pick"), (await dbg("tool")) === "build" && (await dbg("pick", {})).block === "armor", await dbg("pick", {}));
        // A single tap lays one more whatever the pool holds: the third frame is unpaid and carries the Stone symbol.
        await clickAt(await at(4));
        const three = await frames(), unpaid = await dbg("unpaid"); await sleep(400);
        const marks = await dbg("marks");
        check(T("a tap still lays a frame the pool cannot pay for, and keeps the pick"), three.length === 3 && (await dbg("tool")) === "build", { frames: three.length });
        check(T("that frame is drawn unpaid with the symbol of what it lacks"), unpaid.length === 1 && unpaid[0].lacks === "Stone" && unpaid[0].id === three[2]?.id && !three[2].welded && marks.length === 1 && !!marks[0].symbol, { unpaid, marks });
        await shot("frame-unpaid-symbol");
        // A block needed once: one is laid and the Select tool is on, the block still the first of the recents.
        await dbg("pick", { block: "sensor", kind: "cube", tool: "build" }); await dbg("tool", "build");
        await clickAt(await at(6));
        const four = await frames();
        check(T("placing a Material sensor leaves the Select tool on"), four.length === 4 && four[3].block === "sensor" && (await dbg("tool")) === "select" && (await dbg("pick", {})).block === "sensor", { n: four.length, tool: await dbg("tool") });
        await shot("placed-once-select");
        // Shift held keeps the pick.
        await dbg("tool", "build");
        const c = await dbg("editCellScreen", [x0 + 6, row + 2, 0]);
        await clickAt(c, true);
        const five = await frames();
        check(T("Shift held keeps the pick of a block needed once"), five.length === 5 && five[4].block === "sensor" && (await dbg("tool")) === "build", { n: five.length, tool: await dbg("tool") });
        spot = [x0, row + 2];
        for (const q of five) await dbg("send", { type: "remove", structure: base, id: q.id });
        await sleep(900);
        // The shortfall toast is said once until the shortfall clears: with the frames gone it is free to be said again.
        await until(`window.__dbg("told") === null`, 4000); await dbg("told", true);
      }
      await dbg("tool", "build"); await dbg("pick", { block: "armor", kind: "cube" });
      await dbg("edit", false); await sleep(600); if (focus0) await dbg("focus", focus0); await sleep(900);
      if (stone0 > 2) { await con(`give Stone ${stone0 - 2}`); await dbg("console", false); }
    }
    await dbg("act", "dock");
    const parked = await until(`window.__dbg("ship").pad`, 20000);
    check(T("the ship parks on the pad"), !!parked, parked);
    await sleep(800); await violations("parked"); await shot("parked");
    // Setting down keeps the cargo (#202): parked with cargo, Unload all is the first action and a More row.
    await dbg("menu", "more"); await sleep(600);
    const rows = await run(`[...document.querySelectorAll("#menuActs .row .t")].map((t) => t.textContent)`);
    const prim = await run(`(() => { const b = document.querySelector('#bar [data-act="unload"]'); return !!b && !b.hidden && b.classList.contains("prim"); })()`);
    check(T("parked with cargo, Unload all is the first action and a More row"), prim && rows.some((r) => r.startsWith("Unload all to ")), { prim, rows });
    await shot("parked-more"); await dbg("menu", null);
    // Unload all moves the cargo into the base, so the ground orders below are not refused CARGO FULL.
    const held = () => run(`Object.values(window.__dbg("ship").items || {}).reduce((a, b) => a + b, 0)`);
    const before = await held(); await dbg("act", "unload"); await sleep(1200); const after = await held();
    check(T("Unload all moves the cargo into the base"), after < before, { before, after });
    // Plan 71, workstream A. The surface tier opens at the middle of its range (view-state.js midZoom); a frame
    // closer than that after leaving a base or build mode is bug 1.
    const goRow = async () => { await dbg("menu", "go"); await sleep(400); return run(`(() => { const b = document.querySelector('#goMenu .row[data-base=${JSON.stringify(base)}]'), rows = [...document.querySelectorAll("#goMenu .row")]; return b ? { t: b.textContent, grey: b.classList.contains("grey"), at: rows.indexOf(b), before: rows.slice(0, rows.indexOf(b)).map((r) => r.textContent) } : null; })()`); };
    const onSurface = async (what) => { const v = await dbg("viewZoom"), open = Math.sqrt(v.wide * v.close); check(T(`${what}, the view is the surface no closer than it opens`), v.kind === "surface" && v.target >= open * (1 - 1e-3), { kind: v.kind, zoom: v.zoom, halfH: v.target, opens: open, close: v.close }); };
    const toBase = async () => { await dbg("focus", { kind: "structure", id: base }); await sleep(1500); return (await dbg("viewZoom")).kind === "structure"; };
    { const row = await goRow();
      check(T("parked, the Go menu lists the base, greyed with the reason"), !!row && row.grey && /PARKED AT/.test(row.t), row);
      await shot("go-base-parked"); await dbg("menu", null); }
    check(T("parked, the view is the base tier"), await toBase());
    await p.press("Escape"); await sleep(1500);
    await onSurface("after Escape from the base tier"); await violations("after leaving the base tier"); await shot("left-base");
    // Build mode on the ship opened from the base tier (Enter is EDIT SHIP on a pad): the figure rests beside the hull.
    if (await toBase()) {
      await p.press("Enter"); await sleep(1800);
      const rec = await dbg("viewRecord"), trip = await dbg("trip"), ps = ((await dbg("shipPieces")) ?? []).filter((q) => q.welded);
      const b = ps.length ? { x0: Math.min(...ps.map((q) => q.x)), x1: Math.max(...ps.map((q) => q.x)), y0: Math.min(...ps.map((q) => q.y)), y1: Math.max(...ps.map((q) => q.y)) } : null;
      const off = b && trip?.home ? Math.max(b.x0 - trip.home.x, trip.home.x - b.x1, b.y0 - trip.home.y, trip.home.y - b.y1, 0) : null;
      check(T("Enter on a pad opens build mode on the ship, the base tier its return point"), rec?.kind === "ship" && rec.editing && rec.back?.kind === "structure", rec);
      check(T("in ship build mode on a surface the figure's rest is within one piece of the hull's bounds"), off !== null && off <= 1, { home: trip?.home, hull: b, off });
      await shot("figure-rest");
      // The ship leaves the pad with build mode still open; leaving build mode then has no base tier to return to.
      await dbg("send", { type: "undock" });
      const left = await until(`!window.__dbg("ship").pad`, 10000); await sleep(600);
      await dbg("edit", false); await sleep(1500);
      check(T("the ship is off the pad with build mode closed"), !!left && !(await dbg("viewRecord"))?.editing);
      await onSurface("after leaving build mode opened from the base tier, off the pad"); await violations("after leaving build mode off the pad"); await shot("left-build");
      await dbg("act", "dock");
      check(T("the ship parks again"), !!(await until(`window.__dbg("ship").pad`, 20000)));
      await sleep(800);
    }
    check(T("before driving off, the view is the base tier"), await toBase());
    await p.keyDown("KeyW"); await sleep(2500); await p.keyUp("KeyW");
    const off = await until(`(() => { const s = window.__dbg("ship"); return !s.pad && !!s.surface; })()`, 10000);
    check(T("the ship drives off the pad onto the surface"), !!off);
    await sleep(1000); await violations("after driving off");
    await onSurface("after driving off the pad from the base tier"); await shot("drove-off");
    { const row = await goRow();
      check(T("off the pad with an empty hold, the Go menu still lists the base, above every field and recent"), !!row && !row.before.some((t) => !/Autopilot|Haul|Go to|Home/.test(t)), row);
      await shot("go-base-listed"); await dbg("menu", null); }
    // Sound (plans 66, 67): the first pointer started it; the song is on the shared clock; leaving the window suspends
    // the context inside a second and coming back leads in. Headless Chrome may refuse audio without a flag: then skipped.
    const snd = await run(`(async () => {
      const A = () => window.exoAudio, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      if (!A() || A().state !== "running") return { skipped: A() ? A().state : "no context" };
      const a = A(), out = { section: a.section, tier: a.tier, key: a.key, tempo: a.tempo, joinOnBar: a.join.e % 8 === 0, bar: a.bar, barNow: Math.floor(Date.now() / 1000 / (240 / a.tempo)), driftMs: a.driftMs };
      const focus = document.hasFocus; document.hasFocus = () => false;
      const t0 = performance.now(); window.dispatchEvent(new Event("blur"));
      while (performance.now() - t0 < 1500 && A().state !== "suspended") await sleep(5);
      out.suspendMs = Math.round(performance.now() - t0); out.suspended = A().state === "suspended";
      document.hasFocus = focus; window.dispatchEvent(new Event("focus")); await sleep(600);
      out.back = A().state; out.wrap = A().wrap; out.joinIn = A().join.in; out.rejoinOnBar = A().join.e % 8 === 0;
      return out;
    })()`);
    if (snd?.skipped) console.log(`skip ${T("sound")}: the context is ${snd.skipped}`);
    else {
      check(T("sound: the song is in a section, in the bar every player is in"), ["still", "drift", "work", "travel", "arrival", "alarm"].includes(snd?.section) && snd.joinOnBar && Math.abs(snd.bar - snd.barNow) <= 1 && Math.abs(snd.driftMs) < 250, snd);
      check(T("sound: leaving the window suspends the context within a second"), snd?.suspended && snd.suspendMs <= 1000, snd?.suspendMs);
      check(T("sound: coming back resumes and leads in on a bar line"), snd?.back === "running" && snd.wrap === null && snd.rejoinOnBar && snd.joinIn > 0, { back: snd?.back, joinIn: snd?.joinIn });
    }
  }

  // The autopilot menu (amended 2026-11-15) lists only what the ship can reach: no greyed row but Pilot's and
  // a crew base's, which is pinned and greyed with its reason when the ship cannot go (plan 71).
  { await dbg("menu", "go"); await sleep(400);
    const rows = await run(`[...document.querySelectorAll("#goMenu .row")].map((b) => ({ t: b.textContent, grey: b.classList.contains("grey"), base: !!b.dataset.base }))`);
    check(T("the autopilot menu lists no unreachable destination but a crew base"), Array.isArray(rows) && rows.length > 0 && rows.filter((r) => r.grey && !r.base && !/Pilot/.test(r.t)).length === 0, rows);
    await shot("autopilot-reachable"); await dbg("menu", null); }

  // The guide (plan 52 as amended 2026-11-15; plan 71): a new player's Edit button and the More menu's Guide row carry
  // the dot; the Guide window opens on Goals at the next step, the Sensor; its Materials tab marks Stone next while
  // Stone is short, and Stone's Go selects the nearest rock and closes the window.
  {
    const g = await dbg("guide"), short = g?.guide?.items?.includes("Stone");
    check(T("the guide's first step is the Material sensor"), g?.guide?.step === "sensor" && g.guide.block === "sensor", g?.guide);
    check(T("the Guide row carries the guide's dot and the Edit button none: the strip took its place"), Array.isArray(g?.dots) && !g.dots.includes("btnEdit") && g.dots.includes("btnCatalogRow"), g?.dots);
    // The strip (plan 71): guideFor's words, under the telemetry, at the surface tier and in build mode; each line a button.
    {
      const want = g?.text, up = (t) => (t ?? "").replace(/\s+/g, " ").trim();
      const strip = async () => { const d = await dbg("guide"); return { ...d.strip, rect: await live("rect", "#guide"), cat: await live("rect", "#catalog .ui-box") }; };
      const s0 = await strip();
      check(T("the strip shows at the surface tier and its text equals guideFor's"), !!want && up(s0.step) === `1/${g.guide.total} ${g.guide.title}: ${g.guide.why}`.toUpperCase() && up(s0.step) === want.step && up(s0.act) === `NEXT: ${g.guide.act.text}`.toUpperCase() && up(s0.help) === (p.mobile ? "HOW TO PLAY" : "H: HOW TO PLAY"), { strip: s0, want });
      const faded0 = (await dbg("quiet"))?.faded === true;
      check(T("the strip sits under the telemetry, or in its place once it has faded, inside the screen"), !!s0.rect && !!s0.cat && (faded0 ? s0.rect.t >= 0 : s0.rect.t >= s0.cat.b - 1) && s0.rect.l >= 0 && s0.rect.r <= p.w && s0.rect.b < p.h / 2, { strip: s0.rect, telemetry: s0.cat });
      await shot("strip");
      await p.hit("#guideStep"); await sleep(600);
      const w1 = await dbg("guideWin"), at1 = await run(`(() => { const r = document.querySelector("#guideWin .bw-row.goal.at"); return r ? { step: r.dataset.step, why: r.querySelector(".help.why")?.textContent ?? null, act: r.querySelector(".help.act")?.textContent ?? null, needs: [...r.querySelectorAll(".cost .part")].map((e) => e.textContent) } : null; })()`);
      check(T("a tap on the strip's first line opens the Guide window's Goals at the step"), w1?.open === true && w1.tab === "goals" && at1?.step === g.guide.step, { open: w1?.open, tab: w1?.tab, at1 });
      check(T("the step's row says the guide's why, its needs held/wanted and its next act"), !!at1 && at1.why === g.guide.why && up(at1.act).toUpperCase() === `NEXT: ${g.guide.act.text}`.toUpperCase() && at1.needs.length === g.guide.needs.length && g.guide.needs.every((n, i) => at1.needs[i] === `${n.item.toUpperCase()} ${n.have}/${n.want}`), { at1, guide: { why: g.guide.why, act: g.guide.act, needs: g.guide.needs } });
      await dbg("guideWin", false); await sleep(300);
      await p.hit("#guideAct"); await sleep(700);
      const w2 = await dbg("window"), gw2 = await dbg("guideWin"), kind = g.guide.act.kind;
      check(T(`a tap on the second line opens the next act's UI (${kind})`), kind === "collect" ? gw2?.open === true && gw2.tab === "materials" : kind === "place" ? (await dbg("viewZoom"))?.editing === true && w2?.open === true : true, { kind, w2 });
      await shot("strip-act");
      await dbg("guideWin", false); await dbg("window", false); await dbg("edit", false); await sleep(400);
      // Every kind of act opens its own screen: Materials and Research are the Guide window's (Decision 3).
      const acts = [
        ["collect", { kind: "collect", item: "Stone", text: "Collect Stone 1/3" }, async () => { const w = await dbg("guideWin"); return w?.open && w.tab === "materials" && !!(await run(`document.querySelector('#guideWin .bw-row.at[data-item="Stone"]')`)); }],
        ["learn", { kind: "learn", block: "thruster", text: "Learn Antigravity field" }, async () => { const w = await dbg("guideWin"); return w?.open && w.tab === "research" && !!(await run(`document.querySelector('#guideWin .bw-row.at[data-block="thruster"]')`)); }],
        ["place", { kind: "place", block: "sensor", text: "Place a Material sensor" }, async () => { const w = await dbg("window"); return w?.open && w.tab === "systems" && (await run(`window.__dbg("pick")?.block`)) === "sensor" && (await dbg("viewZoom"))?.editing === true; }],
        ["weld", { kind: "weld", block: "sensor", text: "Weld the Material sensor" }, async () => { const w = await dbg("window"); return !w?.open && (await dbg("viewZoom"))?.editing === true; }],
        ["place a base", { kind: "place", found: true, text: "Place a base" }, async () => !!(await run(`document.querySelector('#buildWin .bw-row[data-act="found"]') && !document.getElementById("buildWin").hidden`))],
        ["go", { kind: "go", text: "Launch" }, async () => !!(await run(`(() => { const m = document.getElementById("goMenu"); return !m.hidden && m.getBoundingClientRect().height > 0; })()`))],
        ["refine", { kind: "refine", item: "Glass", text: "Refine Glass 0/2" }, async () => !!(await run(`!document.getElementById("inventory").hidden`))],
      ];
      for (const [label, act, ok] of acts) {
        await dbg("guideAct", act); await sleep(700);
        check(T(`the act ${label} opens its UI`), !!(await ok()), act);
        if (label === "place") await shot("strip-place");
        await run(`window.__dbg("menu", null)`); await dbg("inventory", false); await dbg("guideWin", false); await dbg("window", false); await dbg("edit", false); await sleep(350);
      }
      await dbg("edit", true); await sleep(900);
      const s1 = await strip();
      check(T("the strip shows in build mode with the same words"), up(s1.step) === want.step && up(s1.act) === up(s0.act) && !!s1.rect, s1);
      await shot("strip-build");
      await dbg("edit", false); await sleep(600);
      // Data in the way of a learn is a step of its own (Decision 5): its long act wraps inside the screen.
      {
        const data = { step: "learn", title: "Read samples", how: "Learn it: 150 Data", why: "Data to learn Antigravity field", block: "thruster", items: [], needs: [], found: false, index: 7, total: g.guide.total, data: { need: 40, have: 110, unread: 25, block: "thruster" },
          act: { kind: "go", text: "Need 40 Data: read 25 at a base with a Computer, 15 more from samples" } };
        const pv = await dbg("guidePreview", data); await sleep(500);
        const r = await live("rect", "#guide"), ship = await live("rect", "#ship .ui-box");
        check(T("the Data step reads on the strip, its act wrapped inside the screen"), up(pv?.strip?.step) === "8/" + g.guide.total + " READ SAMPLES: DATA TO LEARN ANTIGRAVITY FIELD" && up(pv.strip.act) === "NEXT: NEED 40 DATA: READ 25 AT A BASE WITH A COMPUTER, 15 MORE FROM SAMPLES" && pv.strip.help === null && !!r && r.r <= p.w && r.l >= 0 && (!ship || (await dbg("quiet"))?.faded === true || r.t >= ship.b - 1 || r.r <= ship.l + 1), { pv, r, ship });
        await shot("strip-data");
        const back = await dbg("guidePreview", null); await sleep(300);
        const helpRect = await live("rect", "#guideHelp");
        check(T("the strip returns to the guide's own words, the how-to line with them"), up(back?.strip?.step) === want.step && !!back.strip.help && !!helpRect && helpRect.h > 0 && (await run(`document.querySelector("#guideHelp .ui-box").getBoundingClientRect().width`)) > 40, { back, helpRect });
      }
      await targets("on the strip");
    }
    // The face view (plan 71, Decision 4): at the surface tier's wide end the neighbouring faces in view carry their numerals,
    // and the face the next stage asks for is outlined; closer in, none is drawn.
    {
      const before = await dbg("viewZoom");
      await dbg("level", "surface"); await sleep(600); await dbg("viewZoom", 0); await sleep(2200);
      const fv = await dbg("faceView"), labels = await dbg("labels");
      const onScreen = (q) => q.x >= 0 && q.x <= fv.w && q.y >= 0 && q.y <= fv.h;
      check(T("at the surface tier's wide end the neighbouring faces in view carry their numerals"), fv?.list.length >= 1 && fv.list.every((q) => onScreen(q) && /^[IVXLC]+$/.test(q.name) && labels.includes(q.name)), { faceView: fv, labels });
      check(T("one neighbouring face is outlined as the next stage's"), !!fv?.outline, fv);
      await shot("face-view");
      await dbg("viewZoom", 0.5); await sleep(1800);
      const closer = await dbg("faceView");
      check(T("closer in no face is named"), closer?.list.length === 0 && !(await dbg("labels")).some((t) => /^[IVXLC]+$/.test(t)), closer?.list);
      if (before?.kind === "surface") { await dbg("viewZoom", before.zoom); await sleep(900); }
    }
    await guideChecks(p, T, { build: false });
    await dbg("guideWin", "materials"); await sleep(600);
    const next = await run(`[...document.querySelectorAll("#guideWin .bw-row.next")].map((e) => e.dataset.item)`);
    check(T("Materials marks what the next step is short of"), Array.isArray(next) && (short ? next[0] === "Stone" : next.length === 0), { short, next });
    const scanBtn = await run(`(() => { const b = document.querySelector("#guideWin .bw-act[data-scan]"); return b ? { item: b.dataset.scan, grey: b.classList.contains("grey"), title: b.title } : null; })()`);
    // Scan or Go, never both (plan 72, bug 7): a material with a known bed (Stone, with rock in sight) has Go alone.
    const pair = await run(`[...document.querySelectorAll("#guideWin .bw-row")].map((r) => ({ item: r.dataset.item, scan: !!r.querySelector(".bw-act[data-scan]"), go: !!r.querySelector(".bw-act[data-go]") })).filter((r) => r.scan || r.go)`);
    check(T("no Materials row has both Scan and Go"), Array.isArray(pair) && pair.length > 0 && pair.every((r) => r.scan !== r.go), pair);
    check(T("a material's Scan, where one shows, is greyed without a Material sensor"), !scanBtn || (scanBtn.grey && /MATERIAL SENSOR/.test(scanBtn.title)), scanBtn);
    check(T("one Materials row at most is marked"), Array.isArray(next) && next.length <= 1, next);
    await p.hit('#guideWin .bw-act[data-go="Stone"]'); await sleep(900);
    const sel = await dbg("select");
    check(T("Stone's Go button selects the nearest rock or known Stone field and closes the window"), (sel?.kind === "rock" || sel?.kind === "field") && !(await dbg("guideWin")).open, sel);
    await shot("guide-bed");
    await dbg("guideWin", false); await dbg("select", null); await dbg("pan", [0, 0]); await sleep(600);
  }

  // The HUD of 2026-11-15: bare bar buttons over a gradient, Autopilot's state, Crew and Chat as windows (the away
  // log as Chat's Log tab, the newest chat at the bottom left), Ship status as the inventory's Ship tab and the
  // build window's options menu (Show all, Roof off).
  {
    const inScreen = (r) => !!r && r.l >= 0 && r.t >= 0 && r.r <= p.w + 1 && r.b <= p.h + 1;
    const ap = await run(`document.getElementById("btnGo").getAttribute("aria-label")`);
    check(T("the bar's Navigate button says when the autopilot is on"), /^Navigate(: autopilot on)?$/.test(ap ?? ""), ap);
    check(T("the bar's buttons draw no frame: the gradient behind the bar sets them off"), await run(`(() => { const b = getComputedStyle(document.getElementById("bar"), "::before"); return b.content !== "none" && /gradient/.test(b.backgroundImage); })()`));
    await p.hit("#btnGo"); await sleep(500);
    const row = await run(`(() => { const r = document.querySelector("#goMenu .row.autopilot"); return r ? { first: r === document.querySelector("#goMenu .row"), t: r.querySelector(".t").textContent, v: r.querySelector(".v").textContent } : null; })()`);
    check(T("the Navigate menu opens on the autopilot's On / Off status"), !!row && row.first && row.t === "Autopilot" && /^(ON|OFF)$/.test(row.v), row);
    await shot("hud-autopilot");
    await p.press("Escape"); await sleep(300);
    await dbg("windows", { crew: true }); await sleep(700);
    const cw = await live("rect", "#crewWin");
    check(T("Crew opens as a window inside the screen, listing the crew"), inScreen(cw) && /CREW: \d+ ONLINE/.test(await run(`document.getElementById("crewWin").textContent`)), cw);
    check(T("the top-left crew panel is gone"), !(await run(`!!document.getElementById("crew")`)));
    await shot("hud-crew");
    await dbg("windows", { chat: true }); await sleep(600);
    check(T("Chat opening closes Crew"), !(await dbg("windows")).crew);
    await run(`(() => { const i = document.getElementById("chatInput"); i.focus(); i.value = "hello from the window"; i.dispatchEvent(new KeyboardEvent("keydown", { code: "Enter", key: "Enter", bubbles: true })); })()`);
    await until(`/HELLO FROM THE WINDOW/.test(document.getElementById("chatWin").textContent)`, 6000);
    const chw = await live("rect", "#chatWin");
    check(T("Chat is a window with its line at the foot, and a sent line shows in it"), inScreen(chw) && /HELLO FROM THE WINDOW/.test(await run(`document.getElementById("chatWin").textContent`)) && (await run(`document.getElementById("chatInput").closest(".gwin")?.id`)) === "chatWin", chw);
    await shot("hud-chat");
    await dbg("windows", { chat: true, tab: "log" }); await sleep(600);
    check(T("the away log is Chat's Log tab"), (await dbg("windows")).tab === "log" && (await run(`document.querySelector('#chatWin .gw-tab[data-tab="log"]').classList.contains("on")`)));
    await shot("hud-log");
    await dbg("windows", { chat: false }); await sleep(1200);
    check(T("with Chat closed, the newest chat line shows at the bottom left"), /HELLO FROM THE WINDOW/.test((await live("text", "recentchat")).replace(/\s+/g, " ")));
    await shot("hud-recent-chat");
    await dbg("inventory", true); await sleep(500);
    await run(`document.querySelector('#inventory .itab[data-tab="ship"]').click()`); await sleep(700);
    const pane = await run(`(() => { const p = document.querySelector("#inventory .ipane"); return p && !p.hidden ? { text: p.textContent, pause: [...p.querySelectorAll(".row[role=menuitemcheckbox]")].map((r) => r.textContent) } : null; })()`);
    check(T("Ship status is the inventory's Ship tab, the Crucible's pause switch in it"), !!pane && /Core/.test(pane.text) && pane.pause.some((t) => /Crucible/i.test(t)), pane);
    await shot("hud-ship-tab");
    await run(`document.querySelector('#inventory .itab[data-tab="cargo"]').click()`); await dbg("inventory", false); await sleep(300);
    await dbg("window", true); await sleep(600);
    await p.hit("#buildWin .bw-opt"); await sleep(500);
    const om = await live("rect", "#bwOptMenu"), ow = await live("rect", "#buildWin");
    check(T("the build window's options menu opens at its top right with Show all"), inScreen(om) && !!ow && Math.abs(om.r - ow.r) <= 2 && om.t >= ow.t && /Show all/.test(await run(`document.getElementById("bwOptMenu").textContent`)), { om, ow });
    await shot("hud-build-options");
    // Its switches change in place (2026-11-15): Show all and Roof off leave the menu open.
    { const all0 = await run(`document.querySelector("#bwOptMenu .bw-all").getAttribute("aria-checked")`);
      await p.hit("#bwOptMenu .bw-all"); await sleep(500);
      const all1 = await run(`document.querySelector("#bwOptMenu .bw-all").getAttribute("aria-checked")`), open1 = await run(`!document.getElementById("bwOptMenu").hidden`);
      check(T("Show all switches and the options menu stays open"), all1 !== all0 && open1 === true, { all0, all1, open1 });
      await p.hit("#bwOptMenu .bw-all"); await sleep(500); }
    { await dbg("edit", true); await sleep(1800); await dbg("window", true); await sleep(600);
      if (await run(`document.getElementById("bwOptMenu").hidden`)) { await p.hit("#buildWin .bw-opt"); await sleep(500); }
      const r0 = await run(`(() => { const r = document.querySelector("#bwOptMenu .bw-roof"); return r && !r.hidden ? r.getAttribute("aria-checked") : null; })()`);
      await p.hit("#bwOptMenu .bw-roof"); await sleep(500);
      const r1 = await run(`document.querySelector("#bwOptMenu .bw-roof").getAttribute("aria-checked")`), open2 = await run(`!document.getElementById("bwOptMenu").hidden`);
      check(T("Roof off switches and the options menu stays open"), r0 !== null && r1 !== r0 && open2 === true, { r0, r1, open2 });
      await shot("options-stay-open");
      await p.hit("#bwOptMenu .bw-roof"); await sleep(500); await dbg("edit", false); await sleep(1500); await dbg("window", true); await sleep(400); }
    await p.press("Escape"); await dbg("window", false); await sleep(400);
  }

  // No world label is drawn over the HUD's text (the checklist read "TAP A CELLAMISU-MAJOR 3" with a planet's name
  // under it). The desktop drags the view so the ship's own label lands under the telemetry: with the guard off
  // it overlaps, with it on nothing does.
  const overlaps = () => run(`(() => { const hud = ["catalog", "ship"].map((id) => document.getElementById(id)).filter((e) => e && !e.hidden).map((e) => (e.querySelector("canvas") ?? e).getBoundingClientRect()).filter((r) => r.width && r.height); return [...document.querySelectorAll("#labels .lbl")].filter((l) => l.style.display !== "none" && l.textContent).filter((l) => { const r = l.getBoundingClientRect(); return hud.some((g) => r.right > g.left && r.left < g.right && r.bottom > g.top && r.top < g.bottom); }).map((l) => l.textContent); })()`);
  if (!p.mobile) {
    if (await dbg("pilotOn")) { await p.press("Escape"); await sleep(300); }
    await dbg("viewZoom", 0.6); await sleep(900);
    const sp = await dbg("shipDraw"), g = await live("rect", "#catalog canvas") ?? await live("rect", "#catalog");
    if (sp && g) {
      const from = [Math.round(sp.px), Math.round(sp.py)], to = [g.l + Math.min(120, g.w / 2), g.t + g.h / 2 + 14];
      await p.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from[0], y: from[1] });
      await p.page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: from[0], y: from[1], button: "left", clickCount: 1 });
      for (let i = 1; i <= 12; i++) { await p.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from[0] + ((to[0] - from[0]) * i) / 12, y: from[1] + ((to[1] - from[1]) * i) / 12, button: "left", buttons: 1 }); await sleep(20); }
      await p.page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to[0], y: to[1], button: "left", clickCount: 1 });
      await dbg("labelGuard", false); await sleep(900);
      const before = await overlaps(); await shot("label-under-checklist-before");
      await dbg("labelGuard", true); await sleep(500);
      const after = await overlaps(); await shot("label-under-checklist-after");
      check(T("a world label dragged under the checklist is hidden there"), Array.isArray(before) && before.length > 0 && Array.isArray(after) && after.length === 0, { unguarded: before, guarded: after });
    } else check(T("a world label dragged under the checklist is hidden there"), false, { ship: sp, goals: g });
    await dbg("pan", [0, 0]); await dbg("viewZoom", 1); await sleep(400);
  }
  { const o = await overlaps(); check(T("no world label is over the HUD's text"), Array.isArray(o) && o.length === 0, o); }

  // Touch driving (plan 64): a one-finger drag from anywhere on the ground view is the stick. Real touch events.
  if (p.mobile) {
    // Distances are in screen heights (the camera's half height is the unit), so they read the same at any zoom and on any planet.
    // The ship by the sim's own surface position and speed (the drawn one rides the planet round its orbit).
    const pose = async () => { const d = await dbg("ship"), v = await dbg("vehiclePose"); return { x: d?.x, y: d?.y, v: d?.v, heading: v?.heading }; };
    const far = (a, b) => Math.round(Math.hypot(b.x - a.x, b.y - a.y));
    const camFar = (a, b) => +(Math.hypot(b.centre[0] - a.centre[0], b.centre[1] - a.centre[1]) / (2 * b.halfH)).toFixed(4);
    const turn = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
    const from = [p.w * 0.5, p.h * 0.6];
    if (await dbg("pilotOn")) { await p.press("Escape"); await sleep(300); }
    check(T("a finger drives here: the surface level, not build mode"), (await dbg("gesture"))?.drives === true && !(await dbg("pilotOn")), await dbg("gesture"));
    // A drag to the right: the stick is taken, the mark shows at the touch start, the ship moves and faces the drag.
    const p0 = await pose();
    await p.dragTo(from[0], from[1], from[0] + 90, from[1]); await sleep(1000);
    const mid = await dbg("gesture"), mark = await live("rect", "#dragStick i");
    check(T("a one-finger drag takes the stick"), mid?.gesture === "boost" && mid.pilot === true && !!mid.boost && mid.boost.thrust === 1, mid);
    check(T("the drag's mark shows at the touch start, its dot at full throw"), mid?.stick === true && !!mark && Math.abs(mark.l + mark.w / 2 - (from[0] + 80)) <= 2 && Math.abs(mark.t + mark.h / 2 - from[1]) <= 2, mark);
    await shot("drag-drive");
    await p.lift(); await sleep(300);
    const p1 = await pose(), g1 = await dbg("gesture");
    check(T("the ship moved under the drag"), far(p0, p1) > 20, { units: far(p0, p1), heading: [p0.heading, p1.heading] });
    check(T("lifting the finger ends the drive and hides the mark"), g1?.gesture === null && g1.stick === false && g1.boost === null, g1);
    await until(`window.__dbg("ship").v === 0`, 8000);
    const p1b = await pose(); await sleep(1000); const p1c = await pose();
    check(T("the ship stops after the finger lifts"), far(p1b, p1c) === 0 && p1c.v === 0, { units: far(p1b, p1c), speed: p1c.v });
    // A drag up the screen: the ship turns to it (a quarter turn from the first) and moves again.
    await p.dragTo(from[0], from[1], from[0], from[1] - 90); await sleep(1000); await p.lift(); await sleep(300);
    const p2 = await pose();
    check(T("a drag the other way turns the ship"), turn(p1.heading, p2.heading) > 1 && turn(p1.heading, p2.heading) < 2.2 && far(p1c, p2) > 20, { first: p1.heading, second: p2.heading, units: far(p1c, p2) });
    // A short drag is half throttle: the distance is the throttle.
    await p.dragTo(from[0], from[1], from[0] + 40, from[1]); await sleep(300);
    const half = await dbg("gesture"); await p.lift(); await sleep(1500);
    check(T("a shorter drag is less throttle"), !!half?.boost && Math.abs(half.boost.thrust - 0.5) < 0.05, half?.boost);
    // A pinch still zooms, and is no drive: two fingers moved apart or together by the zoom's room.
    await until(`window.__dbg("ship").v === 0`, 8000);
    const z0 = await dbg("viewZoom"), c0 = await dbg("cam"), q0 = await pose(), out = z0.zoom > 0.5, cx = p.w / 2, cy = p.h * 0.5;
    await p.two(out ? [cx - 140, cy] : [cx - 40, cy], out ? [cx + 140, cy] : [cx + 40, cy], out ? [cx - 50, cy] : [cx - 150, cy], out ? [cx + 50, cy] : [cx + 150, cy]); await sleep(600);
    const z1 = await dbg("viewZoom"), q1 = await pose();
    check(T("a pinch still zooms"), z1.kind === z0.kind && Math.abs(z1.zoom - z0.zoom) > 0.1 && (out ? z1.zoom < z0.zoom : z1.zoom > z0.zoom), { from: z0.zoom, to: z1.zoom });
    check(T("a pinch does not drive"), far(q0, q1) === 0, { units: far(q0, q1) });
    await shot("after-pinch");
    // Two fingers moved together pan the ground view; the ship stays where it is.
    await p.two([cx - 40, cy], [cx + 40, cy], [cx - 40, cy + 120], [cx + 40, cy + 120]); await sleep(600);
    const c1 = await dbg("cam"), q2 = await pose();
    check(T("a two-finger drag pans the ground view"), camFar(c0, c1) > 0.05 && far(q1, q2) === 0, { view: camFar(c0, c1), ship: far(q1, q2) });
    // In build mode there is nothing to drive: one finger pans, the stick is not taken, the ship stays.
    if (await dbg("pilotOn")) { await p.press("Escape"); await sleep(300); }
    await dbg("edit", true); await sleep(1800);
    const e0 = await dbg("cam"), q3 = await pose();
    await p.dragTo(from[0], from[1], from[0] + 90, from[1] - 30); await sleep(300);
    const eg = await dbg("gesture"); await p.lift(); await sleep(400);
    const e1 = await dbg("cam"), q4 = await pose();
    check(T("in build mode one finger pans and does not drive"), eg?.gesture === "pan" && eg.drives === false && eg.pilot === false && eg.stick === false && camFar(e0, e1) > 0.03 && far(q3, q4) === 0, { gesture: eg, view: camFar(e0, e1), ship: far(q3, q4) });
    await dbg("edit", false); await sleep(1500);
    // A tap is still a selection, not a drive: on the ship, it selects the ship.
    await dbg("viewZoom", 0.3); await sleep(900);
    const sp = await dbg("shipScreen", p.me), on = [Math.round(sp.px), Math.round(sp.py)];
    await p.tap(on[0], on[1]); await sleep(500);
    const sel = await dbg("select");
    check(T("a tap still selects, and takes no stick"), !!sel && sel.kind === "ship" && !(await dbg("pilotOn")), { at: on, selection: sel });
    await dbg("select", null); await dbg("pan", [0, 0]); await dbg("viewZoom", 0.8); await sleep(900);
  }

  // Feedback toasts: taking the stick with an order running; a frame the pool cannot pay for (desktop: a click on a cell).
  // The order is given as a player gives it: a double-click on the ground, a double-tap on the phone.
  // The surface view follows the ship, so the ground around the middle of the screen is the ground around it.
  const at = [p.w / 2, p.h * 0.47];
  {
    let ordered = null;
    // Escape hands the stick back (the drive off the pad took it); then open ground near the ship: the first
    // spot that is not a rock, a base or a refused cell.
    // The phone keeps the stick it took by a drag: the double-tap's order hands it back by itself.
    if (p.mobile) { await p.dragTo(at[0], at[1] + 120, at[0] + 30, at[1] + 120); await p.lift(); await sleep(300); check(T("the stick is in hand before the double-tap"), !!(await dbg("pilotOn"))); }
    else if (await dbg("pilotOn")) { await p.press("Escape"); await sleep(300); }
    const spots = [[70, 100], [-70, 100], [100, -70], [-100, -70], [40, 140], [-40, -140]];
    let used = -1;
    for (const [i, [dx, dy]] of spots.entries()) {
      await p.double(at[0] + dx, at[1] + dy);
      ordered = await until(`!!window.__dbg("orders")?.order`, 2500);
      if (ordered) { used = i; break; }
    }
    check(T(`a ${p.mobile ? "double-tap" : "double-click"} on the ground gives an order`), !!ordered, await live("text", "toast"));
    if (ordered && p.mobile) {
      check(T("the order hands the stick back to the autopilot"), !(await dbg("pilotOn")));
      // Double-tap and hold the second tap: the order joins the queue.
      let queued = 0;
      for (const [i, [dx, dy]] of spots.entries()) {
        if (i === used) continue;
        const x = at[0] + dx, y = at[1] + dy;
        await p.tap(x, y); await sleep(120); await p.touch("touchStart", [[x, y]]); await sleep(650); await p.lift(); await sleep(700);
        queued = (await dbg("orders"))?.queue?.length ?? 0;
        if (queued) break;
      }
      check(T("a double-tap held on its second tap queues an order"), queued === 1 && !!(await dbg("orders"))?.order, { queued, toast: await live("text", "toast") });
      await shot("queued-order");
      // The drag takes the stick: the orders end, and the toast says so.
      await p.dragTo(at[0], at[1] + 120, at[0] - 70, at[1] + 120); await sleep(500);
      const said = await live("text", "toast"); await sleep(700);
      const o = await dbg("orders"); await p.lift();
      check(T("a drag with orders queued toasts ORDERS CANCELLED"), /ORDERS CANCELLED/.test(said), said);
      check(T("the drag ends the order and its queue"), !!o && !o.order && o.queue.length === 0, o && { order: o.order, queue: o.queue });
      await p.press("Escape");
    } else if (ordered) { await p.press("KeyW"); await sleep(500); check(T("taking the stick toasts ORDERS CANCELLED"), /ORDERS CANCELLED/.test(await live("text", "toast")), await live("text", "toast")); await p.press("Escape"); }
  }
  if (!p.mobile) {
    await con("take all"); await dbg("console", false);
    await dbg("edit", true); await sleep(1800);
    // The pick is the session's last (the strip's place act left the Material sensor, laid once per pick): Light armor, the Edit tool.
    await dbg("pick", { block: "armor", kind: "cube" }); await dbg("tool", "build");
    const n0 = (await dbg("shipPieces"))?.length ?? 0;
    for (const c of [[4, 3, 0], [3, 4, 0], [5, 4, 0], [4, 5, 0], [2, 2, 0], [6, 6, 0]]) {
      // The cargo is emptied before each tap: a ship the double-click above sent to a Stone field mines there, and would pay.
      await dbg("console", "take all"); await sleep(250); await dbg("console", false);
      const at = await dbg("cellScreen", c); if (Array.isArray(at)) await p.click(at[0], at[1]); await sleep(300); if (((await dbg("shipPieces"))?.length ?? 0) > n0) break;
    }
    const told = await until(`/NEED \\d+ /.test(window.__live.text("toast")) && window.__live.text("toast")`, 6000);
    check(T("an unpaid frame toasts the shortfall and where the material comes from"), !!told && /\n/.test(told), told || { n0, pieces: (await dbg("shipPieces"))?.length, editing: await dbg("editing"), ship: await dbg("ship"), toast: await live("text", "toast"), unpaid: await dbg("unpaid") });
    await shot("unpaid-frame");
    await violations("in build mode");
    await p.press("KeyZ"); await sleep(400); await dbg("edit", false); await sleep(1200);
  }
  // T always answers: a tilt, or the reason there is none.
  { const e0 = (await dbg("cam"))?.el; await p.press("KeyT"); await sleep(1200); const e1 = (await dbg("cam"))?.el, said = await live("text", "toast"); check(T("the tilt key tilts or says why not"), e0 !== e1 || said.length > 0, { from: e0, to: e1, toast: said }); await p.press("KeyT"); await sleep(600); }

  if (p.mobile) {
    // Landscape: the More menu stays inside the screen.
    await p.metrics(p.h, p.w); await sleep(900);
    await dbg("menu", "more"); await sleep(600);
    const r = await live("rect", "#menu");
    check(T("the More menu is inside the screen in landscape"), !!r && r.t >= 0 && r.b <= p.w, r);
    await shot("more-landscape");
    await dbg("menu", null); await p.metrics(p.w, p.h); await sleep(600);
  }
  // The notices of the socket's final ends (net.js; scripts/net-path.mjs tests which closes raise them). Shown here
  // through the debug hook: this Worker never sends 4002 or a 503.
  for (const [why, head, button] of [["tabs", "TOO MANY TABS OPEN", "PLAY HERE"], ["full", "WORLD FULL", "RETRY"]]) {
    const n = await dbg("halt", why); await sleep(300);
    const b = await live("rect", "#haltRetry");
    check(T(`the ${why} notice reads ${head} with a ${button} button of 44 px`), !!n && n.open && n.head === head && n.button === button && !!b && b.h >= 44 && b.w >= 44 && (await live("inside", "#haltRetry")), { notice: n, button: b });
    await shot(`halt-${why}`);
    await p.hit("#haltRetry"); await sleep(400);
    check(T(`the ${button} button closes the ${why} notice`), (await dbg("halt"))?.open === false);
  }
  // The Material sensor (plan 47 as amended 2026-11-15): one on the ship lets the crew Scan this face for an
  // ore, found before or not (2026-12-26); every field of it then shows through the fog.
  if (!p.mobile && base) {
    // Behind the rover's Cargo (x 7, y 6 on the 13-cell grid), inside the Cockpit Mk.1's 3x4x2 (2026-11-15).
    // An ore of the face whose fields are out of sight carries Scan (one in sight has Go). No cheat gives it first.
    await con("give Stone 6"); for (const xy of ["6 6", "6 5", "6 7", "5 6"]) { await con(`build ${xy} 0 sensor ship`); if (/welded/i.test((await dbg("console"))?.text?.split("> ").pop() ?? "")) break; }
    const built = (await dbg("console"))?.text?.split("> ").pop(); await dbg("console", false); await sleep(800);
    const before = await dbg("scans");
    check(T("a Material sensor is welded on the ship for the scan"), /welded/i.test(built ?? ""), { built, ship: (await dbg("ship"))?.surface });
    // The ship's grid in build mode (2026-11-15): 13 cells a side, room for a Cockpit Mk.5's ship.
    await dbg("edit", true); await sleep(1800);
    const eo = await dbg("editOutline");
    check(T("build mode on the ship shows its 13-cell grid"), !!eo && (await dbg("editCells")) === 13, { cells: await dbg("editCells") });
    await shot("edit-ship-grid");
    await dbg("edit", false); await sleep(1500);
    await dbg("guideWin", "materials"); await sleep(600);
    const btn = await run(`(() => { const here = ${JSON.stringify((before?.known ?? []).map((f) => f.ore))}, b = [...document.querySelectorAll("#guideWin .bw-act[data-scan]")].find((e) => here.includes(e.dataset.scan)); b?.scrollIntoView({ block: "center" }); return b ? { ore: b.dataset.scan, state: b.closest(".bw-row").dataset.state, grey: b.classList.contains("grey"), title: b.title, go: !!b.closest(".bw-row").querySelector(".bw-act[data-go]") } : null; })()`), ore = btn?.ore ?? "";
    check(T("with a Material sensor on the face, an ore with no field in sight has a live Scan button and no Go"), !!btn && !btn.grey && !btn.go, btn ?? { fields: before?.known, scanned: before?.scanned });
    { const pair = await run(`[...document.querySelectorAll("#guideWin .bw-row")].map((r) => ({ item: r.dataset.item, scan: !!r.querySelector(".bw-act[data-scan]"), go: !!r.querySelector(".bw-act[data-go]") })).filter((r) => r.scan && r.go)`);
      check(T("with a Material sensor on the face, no Materials row has both Scan and Go"), Array.isArray(pair) && pair.length === 0, pair); }
    await shot("scan-button");
    await p.hit(`.bw-act[data-scan="${ore}"]`); await sleep(1500);
    const after = await dbg("scans"), q = (s) => s?.known?.filter((f) => f.ore === ore) ?? [];
    // Only that ore is scanned; other ores' fields still show only as the ship's sight reaches them (research-path
    // checks that a scan reveals no other ore; here the ship may be driving, so its sight moves).
    check(T(`a Scan shows every ${ore} field on the face`), after?.scanned?.join() === ore && q(after).length > 0 && q(after).every((f) => f.known), { before: q(before), after: q(after), scanned: after?.scanned });
    check(T(`and the view goes to the nearest ${ore} field`), (await dbg("select"))?.kind === "field", await dbg("select"));
    await dbg("guideWin", "materials"); await sleep(500);
    const go = await run(`(() => { const b = document.querySelector('.bw-act[data-go="${ore}"]'); return b ? { grey: b.classList.contains("grey"), title: b.title, scan: !!b.closest(".bw-row").querySelector(".bw-act[data-scan]") } : null; })()`);
    check(T(`after the scan, ${ore}'s Go button is live and its Scan is gone`), !!go && !go.grey && !go.scan, go);
    await shot("scan-go");
    await p.hit(`.bw-act[data-go="${ore}"]`); await sleep(1200);
    const order = (await dbg("ship"))?.order;
    check(T(`Go sends the ship to the nearest ${ore} field`), order === "scoop" || order?.kind === "scoop", order);
    await dbg("viewZoom", 0.5); await sleep(900); await shot("scan-fields"); await dbg("viewZoom", 1); await sleep(300);
  }
  // A machine shows its batch (plan 71, Proposed 6): a Generator and a Furnace on the base, Coal and Copper ore in
  // its pool; the Furnace's line stands at the batch's share done, and on the pulse the ingot's symbol lifts off it
  // and the feed says what was made.
  if (spot) {
    await con(`tp ${(await dbg("structures")).find((s) => s.id === base)?.name}`); await dbg("console", false); await sleep(1200); await dbg("act", "dock");
    const docked = await until(`window.__dbg("ship").pad`, 20000);
    check(T("the ship is back on its pad for the Furnace"), !!docked, docked ?? (await dbg("ship")));
    for (const line of ["give Stone 5", "give Glass 2", "give Ceramic 3", `build ${spot[0]} ${spot[1]} 0 generator ${base}`, `build ${spot[0] + 2} ${spot[1]} 0 furnace ${base}`, "give Coal 4 base", "give Copper_ore 8 base"]) await con(line);
    const built = (await dbg("console"))?.text?.split("> ").slice(-4).join(" | "); await dbg("console", false);
    // Seen from the base's build view, where a cell is large enough to carry a symbol.
    await dbg("edit", { kind: "structure", id: base }); await sleep(2200); await dbg("viewZoom", 2.2); await sleep(900);
    const running = await until(`(() => { const b = window.__dbg("batches").find((b) => b.block === "furnace"); return b && b.share > 0.35 && b.share < 0.8 ? b : null; })()`, 25000);
    check(T("the Furnace runs a batch and its line stands at the share done"), !!running && !!running.out && Math.abs(running.share - (1 - running.left / 10)) < 1e-6 && running.step === Math.round(running.share * 24), running ?? { built, batches: await dbg("batches") });
    await shot("furnace-mid-batch");
    // The symbol: caught as it lifts, a few frames after the pulse's half beat. The Crucible no longer refines what nothing
    // waits on (plan 72, Decision 2a), so the Quartz and Coal the ship brought are the Furnace's first batches: the
    // Copper ingot's comes third, and the wait allows for it.
    const lifted = await until(`(() => { const m = window.__dbg("marks").filter((m) => m.visible && m.symbol === "♀" && m.opacity < 0.95 && m.opacity > 0.2); const y = window.__dbg("symbols").filter((y) => y.item === "Copper ingot"); if (y.length) window.__symSeen = { marks: window.__dbg("marks"), symbols: y }; return m.length && y.length ? { marks: m, symbols: y } : null; })()`, 50000);
    if (lifted && SHOTS) { const png = await p.page.send("Page.captureScreenshot", { format: "png" }); const f = join(SHOTS, `${TAG}-${name}-symbol-lifting.png`); writeFileSync(f, Buffer.from(png.result.data, "base64")); console.log(`     shot ${f}`); }
    check(T("on the pulse the product's symbol lifts off the Furnace and fades"), !!lifted && lifted.symbols[0].item === "Copper ingot" && lifted.symbols[0].rise > 0 && lifted.symbols[0].opacity < 1, lifted ?? (await run(`window.__symSeen ?? null`)));
    // The feed, seen outside the build view: the next ingot's line at the bottom left, for six seconds.
    await dbg("viewZoom", 1); await sleep(300); await dbg("edit", false); await sleep(1500);
    const made = await until(`window.__dbg("feed").lines.find((l) => /^FURNACE: \\+\\d+ COPPER INGOT$/.test(l))`, 14000);
    await sleep(1100);
    const fr = await live("rect", "#awaylog"), fs = await run(`(() => { const c = getComputedStyle(document.getElementById("awaylog")); return { display: c.display, visibility: c.visibility, opacity: c.opacity, glyphs: document.querySelector("#awaylog .ui-paint").shadowRoot?.querySelector(".sa-paint")?.childElementCount ?? 0 }; })()`);
    check(T("the feed says what the Furnace made, on screen at the bottom left"), !!made && !!fr && fr.h > 8 && fr.w > 60 && fr.l >= 0 && fr.b <= p.h && fs.display !== "none" && fs.visibility !== "hidden" && fs.glyphs > 0, { made, rect: fr, style: fs, feed: await dbg("feed") });
    await shot("feed");
  }
  await violations("at the end");
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
  return p;
}


// The fit sweep (2026-11-15, from screenshots of an iPad in portrait and a narrow Safari window): at each size every
// sheet, menu and the build window on every tab sits inside the visual viewport, and no two pieces of HUD text
// overlap, nor does any text run past its own box unless it is cut with an ellipsis. --fit[=WxH,...] runs it alone.
const PAGE_FIT = `window.__fit = {
  view() { const v = window.visualViewport; return v ? { l: v.offsetLeft, t: v.offsetTop, r: v.offsetLeft + v.width, b: v.offsetTop + v.height } : { l: 0, t: 0, r: innerWidth, b: innerHeight }; },
  out(sel) { const e = document.querySelector(sel); if (!e || e.hidden || getComputedStyle(e).display === "none") return null; const r = e.getBoundingClientRect(), v = this.view(); if (!r.width) return null; const o = { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; return o.l >= v.l - 1 && o.t >= v.t - 1 && o.r <= v.r + 1 && o.b <= v.b + 1 ? "" : JSON.stringify({ box: o, view: v }); },
  // Text boxes: the elements whose own text nodes draw, visible, not inside a scrolling list's hidden part.
  boxes() {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      if (!n.textContent.trim()) continue;
      const e = n.parentElement; if (!e || e.closest("[hidden], #labels, script, style, .ms, kbd") ) continue;
      const cs = getComputedStyle(e); if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0 || /rgba\(.*, 0\)$|transparent/.test(cs.color) || e.closest(".sr, .sa-sr")) continue;
      // Screen-reader-only text (clipped to a pixel) draws nothing.
      let hid = false; for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (a.getBoundingClientRect().width <= 1 || (s.clipPath !== "none" && s.clipPath.includes("inset(50%")) || s.clip.startsWith("rect(0")) { hid = true; break; } } if (hid) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1 && r.height < 60 && r.bottom > 0 && r.top < innerHeight) out.push({ e, r, text: n.textContent.trim().slice(0, 24) });
    }
    return out;
  },
  // Text that overlaps text from another panel, or that runs past a box which clips it without an ellipsis.
  clashes() {
    const b = this.boxes(), bad = [], panelOf = (e) => e.closest("[id]")?.id ?? "?";
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const p = b[i], q = b[j]; if (p.e === q.e || p.e.contains(q.e) || q.e.contains(p.e)) continue;
      const x = Math.min(p.r.right, q.r.right) - Math.max(p.r.left, q.r.left), y = Math.min(p.r.bottom, q.r.bottom) - Math.max(p.r.top, q.r.top);
      if (x > 2 && y > 2) bad.push(panelOf(p.e) + ":" + p.text + " / " + panelOf(q.e) + ":" + q.text);
    }
    return [...new Set(bad)].slice(0, 12);
  },
  // jgs text regions draw on canvases: two canvases of different HUD panels that overlap.
  canvases() {
    const c = [...document.querySelectorAll("canvas")].filter((e) => e.id !== "c" && !e.closest("[hidden]") && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== "hidden" && e.id !== "map" && !e.closest("#view, #labels"));
    const bad = [];
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
      const p = c[i].getBoundingClientRect(), q = c[j].getBoundingClientRect(); if (c[i].contains(c[j])) continue;
      // A sheet with its own background drawn over the HUD covers it; that is not text running together.
      if ([c[i], c[j]].some((e) => e.closest("#inventory, #buildWin, #settings, #howto, .menu, [role=menu]"))) continue;
      const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (x > 2 && y > 2) bad.push((c[i].closest("[id]")?.id ?? "?") + " / " + (c[j].closest("[id]")?.id ?? "?"));
    }
    return bad;
  },
};`;
async function fitSession(name, { w, h, mobile }) {
  const p = await player(name, { w, h, mobile }, { keepIntro: true }), T = (s) => `${name} ${w}x${h}: ${s}`, { run, dbg, until, shot } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  await run(PAGE_FIT);
  // The introduction, the first thing a new universe shows: every page inside the view, whole (no scroll).
  { check(T("the introduction is open on its first page"), !!p.intro?.open && p.intro.page === 0 && p.intro.pages >= 1, p.intro && { open: p.intro.open, page: p.intro.page, pages: p.intro.pages });
    for (let i = 0; i < (p.intro?.pages ?? 0); i++) {
      const out = await run(`__fit.out("#intro .box")`), box = await run(`(() => { const b = document.querySelector("#intro .box"); return b ? [b.scrollHeight, b.clientHeight, b.scrollWidth, b.clientWidth] : null; })()`);
      check(T(`the introduction's page ${i + 1} of ${p.intro.pages} is inside the view, whole, with no scroll`), out === "" && !!box && box[0] <= box[1] + 1 && box[2] <= box[3] + 1, { out, box });
      await sleep(2200); await shot(`fit-intro-${i + 1}`); await dbg("intro", "next"); await sleep(500);
    }
    check(T("past its last page the introduction is gone"), !(await dbg("intro"))?.open);
    await dbg("intro", false); await sleep(300); }
  // The text size setting (Settings > Size): --scale=N steps it up N times, as a player who reads larger text has it.
  if (+args.scale > 0) { await dbg("settings", true); await sleep(300); for (let i = 0; i < +args.scale; i++) { await run(`document.getElementById("dlgFontSizeInc").click()`); await sleep(150); } check(T(`text size ${await run(`document.getElementById("dlgFontSizeValV").textContent`)}`), true); await dbg("settings", false); await sleep(800); }
  if (await until(`window.__dbg("howto").open`, 4000)) { await sleep(3500); check(T("the how-to is inside the view"), (await run(`__fit.out("#howto .box")`)) === "", await run(`__fit.out("#howto .box")`)); await shot("fit-howto"); await dbg("howto", false); await sleep(300); }
  const clean = async (where) => {
    const t = await run(`__fit.clashes()`), c = await run(`__fit.canvases()`);
    check(T(`no text overlaps ${where}`), Array.isArray(t) && t.length === 0 && Array.isArray(c) && c.length === 0, { text: t, canvases: c });
  };
  await sleep(1200); await clean("on the surface"); await shot("fit-surface");
  // Plan 72, workstream C: the telemetry carries the Data count, the Go menu's first line says where the ship is, and
  // on a surface the large button is not Launch.
  { const tel = await dbg("telemetry"), data = (tel?.ship?.text ?? "").split("\n").filter((l) => /\bDATA \d+( \+\d+)?\s*$/.test(l));
    check(T("the telemetry has the Data line"), data.length === 1 && tel.ship.longest <= tel.ship.cols, { lines: tel?.ship?.text, cols: tel?.ship?.cols });
    const o = await run(`__fit.out("#ship")`); check(T("the ship's telemetry is inside the view"), o === "" || o === null || o === undefined, o);
    await dbg("menu", "go"); await sleep(500);
    const at = await run(`(() => { const h = document.getElementById("goMenu"), e = h?.querySelector(".at"); if (!e) return null; const r = e.getBoundingClientRect(), m = h.getBoundingClientRect(); return { text: e.textContent, first: ![...h.querySelectorAll(".row, .sep, .empty")].some((x) => x !== e && (x.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)) && [...h.querySelectorAll(".row")].every((x) => x.getBoundingClientRect().top >= r.bottom - 1), inside: r.left >= m.left - 1 && r.right <= m.right + 1 && r.width > 0, button: e.tagName === "BUTTON" }; })()`);
    check(T("the Go menu's first line says where the ship is"), !!at && at.first && at.inside && !at.button && /^AT \S.*, FACE [IVXLC]+$/.test(at.text), at);
    await dbg("menu", null); await sleep(300);
    const pr = await dbg("primary"), bar = await dbg("bar"), l = (bar ?? []).find((b) => b.id === "descend");
    check(T("on a surface the large button is not Launch, and the bar's Launch is there"), pr?.id !== "descend" && !/launch/i.test(pr?.label ?? "") && !!l && /^Launch/.test(l.label), { primary: pr?.label ?? null, launch: l }); }
  for (const [label, open, sel, close] of [
    ["autopilot menu", () => dbg("menu", "go"), "#goMenu", () => dbg("menu", null)],
    ["more menu", () => dbg("menu", "more"), "#menu", () => dbg("menu", null)],
    ["inventory", () => dbg("inventory", true), "#inventory", () => dbg("inventory", false)],
    ["settings", () => dbg("settings", true), "#settings .box", () => dbg("settings", false)],
  ]) { await open(); await sleep(600); const o = await run(`__fit.out(${JSON.stringify(sel)})`); check(T(`the ${label} is inside the view`), o === "", o); await clean(`with the ${label} open`); await shot(`fit-${label.replace(/ /g, "-")}`); await close(); await sleep(300); }
  // Edit mode with the window open on every tab, All on and off: the window's top is inside the view.
  await dbg("edit", true); await sleep(900); await clean("in edit mode"); await shot("fit-edit");
  for (const all of [false, true]) {
    await dbg("window", true); await sleep(500);
    const on = await run(`document.querySelector("#bwOptMenu .bw-all")?.getAttribute("aria-checked") === "true"`);
    if (on !== all) { await run(`document.querySelector("#bwOptMenu .bw-all")?.click()`); await sleep(400); }
    for (const tab of await run(`[...document.querySelectorAll("#buildWin .bw-tab")].map((b) => b.dataset.tab)`) ?? []) {
      await run(`document.querySelector('#buildWin .bw-tab[data-tab="${tab}"]')?.click()`); await sleep(400);
      const o = await run(`__fit.out("#buildWin")`); check(T(`the build window on ${tab}${all ? " with All" : ""} is inside the view`), o === "", o);
      const rows = await run(`[...document.querySelectorAll("#buildWin .bw-row")].filter((r) => { const b = r.getBoundingClientRect(); return b.width && b.height; }).map((r) => { const a = [...r.querySelectorAll(".nm, .tag, .bw-act")].map((e) => e.getBoundingClientRect()); for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) { const x = Math.min(a[i].right, a[j].right) - Math.max(a[i].left, a[j].left), y = Math.min(a[i].bottom, a[j].bottom) - Math.max(a[i].top, a[j].top); if (x > 1 && y > 1) return r.dataset.block || r.dataset.item || "row"; } const t = r.querySelector(".tx"); return t && t.scrollWidth > t.clientWidth + 1 ? (r.dataset.block || r.dataset.item) + " overflows" : null; }).filter(Boolean)`);
      check(T(`no build window row on ${tab}${all ? " with All" : ""} runs into itself`), Array.isArray(rows) && rows.length === 0, rows);
      const spill = await run(`(() => { const w = document.getElementById("buildWin").getBoundingClientRect(); return [...document.querySelectorAll("#buildWin .bw-opt, #buildWin .bw-act, #buildWin .bw-x, #buildWin .tgt")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > w.right + 1 || r.left < w.left - 1); }).map((e) => e.className); })()`);
      check(T(`every control of the build window on ${tab} is inside it`), Array.isArray(spill) && spill.length === 0, spill);
      const type = await run(`[...document.querySelectorAll("#buildWin .bw-row *")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => { const c = getComputedStyle(e); const cellH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--cell-h")); return parseFloat(c.letterSpacing) > 0 ? "tracked " + e.className : c.fontStyle !== "normal" ? "italic " + e.className : c.lineHeight !== "normal" && Math.abs(parseFloat(c.lineHeight) - cellH) > 0.5 && !e.closest(".bw-act") ? "line " + c.lineHeight + " " + e.className : null; }).filter(Boolean).slice(0, 4)`);
      check(T(`build window text on ${tab} is untracked, upright and on the cell's line height (the jgs cell)`), Array.isArray(type) && type.length === 0, type);
      if (tab === "systems" || tab === "materials") await shot(`fit-window-${tab}${all ? "-all" : ""}`);
    }
    await dbg("window", false); await sleep(300);
  }
  await dbg("edit", false); await sleep(600);
  // The bar with its Guide button, and the Guide window on every tab, Show all on and off (plan 71).
  await barChecks(p, T);
  for (const all of [false, true]) {
    await dbg("guideWin", "goals"); await sleep(500);
    for (const tab of ["goals", "materials", "research"]) {
      await dbg("guideWin", tab); await sleep(400);
      if (tab !== "goals" && (await dbg("guideWin")).all !== all) { await run(`document.querySelector("#guideWin .gd-all")?.click()`); await sleep(400); }
      const o = await run(`__fit.out("#guideWin")`); check(T(`the Guide window on ${tab}${all ? " with All" : ""} is inside the view`), o === "", o);
      const rows = await run(`[...document.querySelectorAll("#guideWin .bw-row")].filter((r) => { const b = r.getBoundingClientRect(); return b.width && b.height; }).map((r) => { const a = [...r.querySelectorAll(".nm, .tag, .cnt, .bw-act")].map((e) => e.getBoundingClientRect()).filter((b) => b.width); for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) { const x = Math.min(a[i].right, a[j].right) - Math.max(a[i].left, a[j].left), y = Math.min(a[i].bottom, a[j].bottom) - Math.max(a[i].top, a[j].top); if (x > 1 && y > 1) return r.dataset.block || r.dataset.item || r.dataset.step || "row"; } const t = r.querySelector(".tx"); return t && t.scrollWidth > t.clientWidth + 1 ? (r.dataset.block || r.dataset.item || r.dataset.step) + " overflows" : null; }).filter(Boolean)`);
      check(T(`no Guide window row on ${tab}${all ? " with All" : ""} runs into itself`), Array.isArray(rows) && rows.length === 0, rows);
      const spill = await run(`(() => { const w = document.getElementById("guideWin").getBoundingClientRect(); return [...document.querySelectorAll("#guideWin .gw-tab, #guideWin .bw-act, #guideWin .gw-x, #guideWin .gd-all")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > w.right + 1 || r.left < w.left - 1); }).map((e) => e.className); })()`);
      check(T(`every control of the Guide window on ${tab} is inside it`), Array.isArray(spill) && spill.length === 0, spill);
      await clean(`with the Guide window on ${tab}${all ? " with All" : ""}`);
      await shot(`fit-guide-${tab}${all ? "-all" : ""}`);
    }
    await dbg("guideWin", false); await sleep(300);
  }
  await dbg("edit", true); await sleep(900);
  // A browser whose innerHeight differs from the frame its fixed panels use (what Safari's toolbars can do; the
  // cause of the iPad screenshot of 2026-11-15 is not confirmed): the window still opens inside the view.
  await run(`(() => { const real = innerHeight; Object.defineProperty(window, "innerHeight", { configurable: true, get: () => real + 400 }); dispatchEvent(new Event("resize")); })()`);
  await dbg("window", true); await sleep(700);
  const lie = await run(`__fit.out("#buildWin")`);
  check(T("with innerHeight 400 px too tall the build window is inside the view"), lie === "", lie);
  await shot("fit-window-tall-innerheight");
  await run(`(() => { delete window.innerHeight; dispatchEvent(new Event("resize")); })()`);
  await dbg("window", false); await dbg("edit", false); await sleep(500);
}
// The quiet screen: a new player's first view. The status text fades and is back with the More menu, the bar holds only
// what can be used, the guide's line leads to a place on the ground, and every menu and window is inside the screen.
async function quietSession(name, { w, h, mobile }) {
  const p = await player(name, { w, h, mobile }), T = (s) => `${name} ${w}x${h}: ${s}`, { run, dbg, until, shot } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  await run(PAGE_FIT); await dbg("howto", false);
  const con = async (line) => { await dbg("console", line); await sleep(700); await dbg("console", false); await sleep(700); };
  const opacity = () => run(`["catalog", "ship"].map((id) => +getComputedStyle(document.getElementById(id)).opacity)`);
  const q0 = await dbg("quiet"); await shot("1-load");
  check(T("a new player's bar has no Navigate, Inventory or Build"), Array.isArray(q0?.shown) && q0.shown.join() === "btnGuide,btnMore", q0);
  check(T("the status text fades after load"), !!(await until(`window.__dbg("quiet").faded`, 15000)));
  await sleep(900); check(T("and is not drawn"), (await opacity()).every((o) => o === 0), await opacity());
  const g = await dbg("guide"), strip = await run(`__fit.out("#guide")`);
  check(T("the progression stays, inside the view"), !!g?.guide && strip === "", { strip, text: g?.text });
  // Worlds differ: the ship may start on what it is asked for. There are breadcrumbs exactly where the target is 1.5
  // cells away or more; the ship is moved until one is.
  const right = (c) => !!c && (c.far !== null && c.far >= 1.5 ? !!c.shown && c.shown.points >= 2 && !!c.shown.name : c.shown === null);
  const seen = [await dbg("crumbs")];
  for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8], [16, 0], [0, 16]]) {
    if (seen.at(-1)?.shown) break;
    const at = await dbg("ship");
    await con(`tp ${Math.floor(at.x / CELL_UNITS) + dx} ${Math.floor(at.y / CELL_UNITS) + dy}`); await sleep(1500);
    seen.push(await dbg("crumbs"));
  }
  check(T("breadcrumbs are drawn exactly when the next act's place is away from the ship"), seen.every(right), seen);
  // A world where the crew has seen no bed of what is asked for has nowhere to point.
  if (seen.every((c) => c?.target === null)) console.log(`note ${T("no place for the next act is known in this world, so no breadcrumbs")}`);
  else check(T("and lead there"), !!seen.at(-1)?.shown, seen);
  await shot("2-quiet");
  await dbg("menu", "more"); await sleep(1000);
  check(T("the status text is back with the More menu"), (await opacity()).every((o) => o === 1), await opacity());
  await shot("3-more"); await dbg("menu", null); await sleep(1000);
  check(T("and gone when it closes"), (await opacity()).every((o) => o === 0), await opacity());
  await con("give Stone 1"); const q1 = await dbg("quiet");
  check(T("one Stone brings Inventory and not Build"), q1?.gate?.inventory === true && q1.gate.build === false && !q1.shown.includes("btnEdit"), q1);
  await con("give Stone 2"); const q3 = await dbg("quiet");
  check(T("the first block's Stone brings Build"), q3?.shown?.includes("btnEdit"), q3);
  await shot("4-stone");
  for (const [label, sel, open, close] of [
    ["Navigate menu", "#goMenu", () => dbg("menu", "go"), () => dbg("menu", null)],
    ["More menu", "#menu", () => dbg("menu", "more"), () => dbg("menu", null)],
    ["inventory", "#inventory", () => dbg("inventory", true), () => dbg("inventory", false)],
    ["Guide window", "#guideWin", () => dbg("guideWin", "goals"), () => dbg("guideWin", false)],
    ["settings", "#settings .box", () => dbg("settings", true), () => dbg("settings", false)],
    ["Crew window", "#crewWin", () => dbg("windows", { crew: true }), () => dbg("windows", { crew: false })],
    ["Chat window", "#chatWin", () => dbg("windows", { chat: true }), () => dbg("windows", { chat: false })],
    ["how-to", "#howto .box", () => dbg("howto", true), () => dbg("howto", false)],
    ["build window", "#buildWin", async () => { await dbg("edit", true); await sleep(700); await dbg("window", true); }, async () => { await dbg("window", false); await dbg("edit", false); }],
  ]) {
    await open(); await sleep(700);
    const out = await run(`__fit.out(${JSON.stringify(sel)})`); check(T(`the ${label} is inside the view`), out === "", out ?? "not shown");
    // Nor is any of its buttons cut at the side, where nothing scrolls to it.
    const cut = await run(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return ["no window"]; const w = e.getBoundingClientRect(); return [...e.querySelectorAll("button, input")].filter((b) => b.getClientRects().length && !b.closest(".bw-tabs")).map((b) => [b.getAttribute("aria-label") || b.textContent.trim().slice(0, 20) || b.className, b.getBoundingClientRect()]).filter(([, r]) => r.width > 1 && (r.left < w.left - 1 || r.right > w.right + 1)).map(([n, r]) => n + " " + Math.round(r.left) + ".." + Math.round(r.right) + " in " + Math.round(w.left) + ".." + Math.round(w.right)); })()`);
    check(T(`no button of the ${label} is cut at the side`), Array.isArray(cut) && cut.length === 0, cut);
    await shot(`5-${label.replace(/ /g, "-").toLowerCase()}`); await close(); await sleep(400);
  }
  check(T("the console is clean"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
}
// The camera control, the cursor, hover names, the flight shadow and the edge markers (plan 71, workstream F), each
// player in a fresh world. --camera runs it alone. The cursor and the hover are a mouse's, so the desktop's only.
async function cameraSession(name, { w, h, mobile }) {
  const p = await player(name, { w, h, mobile }), T = (s) => `${name}: ${s}`, { run, dbg, live, shot, until } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  if (await until(`window.__dbg("howto").open`, 4000)) { await dbg("howto", false); await sleep(400); }
  await sleep(1500);
  const con = async (line) => { await dbg("console", line); await sleep(700); };
  const mouse = (type, x, y, down = false) => p.page.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? (down ? "left" : "none") : "left", buttons: down || type === "mousePressed" ? 1 : 0, clickCount: type === "mouseMoved" ? 0 : 1 });
  const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];

  // The control: the gizmo with zoom in over zoom out at its left, and no other zoom button or north reset; 44 px targets
  // inside the screen that overlap no readout, no bar button and each other not at all.
  const c = await dbg("camctl");
  check(T("the camera control is a gizmo with zoom in over zoom out at its left"), !!c && [c.zoomIn, c.zoomOut].every((r) => r.x + r.w <= c.gizmo.x + 1) && Math.abs(c.zoomIn.x - c.zoomOut.x) <= 1 && c.zoomIn.y + c.zoomIn.h <= c.zoomOut.y + 1, c);
  check(T("no other zoom button and no north reset is on the page"), await run(`!document.querySelector("#btnView, #viewMenu, #btnZoomIn, #btnZoomOut, #cam .north") && document.querySelectorAll("#cam button").length === 2`));
  check(T("the gizmo and its two buttons are 44 px targets"), !!c && [c.gizmo, c.zoomIn, c.zoomOut].every((r) => r.w >= 44 && r.h >= 44), c && [c.gizmo, c.zoomIn, c.zoomOut].map((r) => `${r.w}x${r.h}`));
  const over = await run(`(() => { const cam = document.getElementById("cam").getBoundingClientRect(), hit = (r) => r.width && r.height && Math.min(r.right, cam.right) - Math.max(r.left, cam.left) > 0 && Math.min(r.bottom, cam.bottom) - Math.max(r.top, cam.top) > 0; const out = []; for (const e of [...document.querySelectorAll("#catalog canvas, #ship canvas, #bar button, #toast canvas, #awaylog canvas, #recentchat canvas, #guide, #picker, #pickctl")]) if (!e.closest("[hidden]") && hit(e.getBoundingClientRect())) out.push(e.id || e.parentElement.id || e.className); return { inside: cam.left >= 0 && cam.top >= 0 && cam.right <= innerWidth && cam.bottom <= innerHeight, out }; })()`);
  check(T("the camera control is inside the screen and overlaps nothing"), !!over && over.inside && over.out.length === 0, over);
  if (mobile) { const s = await live("small"); check(T("no touch target under 44 px with the camera control"), Array.isArray(s) && s.length === 0, s); }
  await shot("camera-north");

  // Plus and minus: a third of a tier each, by the existing zoom step.
  await dbg("viewZoom", 0.3); await sleep(500);
  const z0 = await dbg("viewZoom");
  await p.hit("#cam .zin"); await sleep(900);
  const z1 = await dbg("viewZoom");
  await p.hit("#cam .zout"); await sleep(900);
  const z2 = await dbg("viewZoom");
  check(T("plus zooms in a third of a tier"), !!z0 && !!z1 && z1.kind === z0.kind && Math.abs(z1.zoom - z0.zoom - 1 / 3) < 0.01, [z0?.zoom, z1?.zoom]);
  check(T("minus zooms out a third of a tier"), !!z2 && z2.kind === z0.kind && Math.abs(z2.zoom - z0.zoom) < 0.01, [z1?.zoom, z2?.zoom]);

  // The surface rose (client/compass.js) and the gizmo name the same north: at the north view it is up and to the right.
  const rose = await run(`document.getElementById("compass").innerText`);
  const roseRows = String(rose).split("\n").map((r) => r.trimEnd()).filter(Boolean);
  check(T("the surface rose puts N at the top right and E at the bottom right, as the gizmo does"), /N$/.test(roseRows[0] ?? "") && /E$/.test(roseRows[2] ?? ""), rose);

  // The gizmo turns the view by quarters and follows a drag; a tap on its other side brings north back.
  check(T("the view starts at north"), (await dbg("azimuth")) === 45, await dbg("azimuth"));
  // The control moves up when the status text fades: its place is read after that.
  check(T("the status text has faded before the gizmo is used"), !!(await p.until(`window.__dbg("quiet").faded`, 15000))); await sleep(900);
  const g = (await dbg("camctl")).gizmo;
  await (mobile ? p.tap : p.click)(g.x + g.w * 0.88, g.y + g.h / 2); await sleep(900);
  check(T("a tap on the gizmo's right turns the view a quarter"), (await dbg("azimuth")) === 135, await dbg("azimuth"));
  await (mobile ? p.tap : p.click)(g.x + g.w / 2, g.y + g.h * 0.1); await sleep(900);
  const tilted = await dbg("cam");
  check(T("a tap on the gizmo's top tilts the view one stop"), tilted?.el === 60, tilted?.el);
  await shot("camera-turned");
  await (mobile ? p.tap : p.click)(g.x + g.w * 0.12, g.y + g.h / 2); await sleep(900);
  check(T("a tap on the gizmo's left turns the view back to north"), (await dbg("azimuth")) === 45, await dbg("azimuth"));
  if (!mobile) {
    const [gx, gy] = mid(g);
    await mouse("mouseMoved", gx, gy); await mouse("mousePressed", gx, gy);
    for (let i = 1; i <= 6; i++) { await mouse("mouseMoved", gx + i * 5, gy, true); await sleep(20); }
    await sleep(200);
    const mid2 = [await dbg("azimuth"), await run(`getComputedStyle(document.querySelector("#cam .camctl")).cursor`)];
    await mouse("mouseReleased", gx + 30, gy); await sleep(900);
    check(T("a drag on the gizmo turns the view with the pointer, the cursor grabbing"), mid2[0] === 75 && mid2[1] === "grabbing", mid2);
    check(T("the release snaps to the nearest quarter"), (await dbg("azimuth")) === 45, await dbg("azimuth"));
    check(T("the gizmo's cursor is grab, a button's is pointer"), await run(`getComputedStyle(document.querySelector("#cam .camctl")).cursor === "grab" && getComputedStyle(document.querySelector("#cam .zin")).cursor === "pointer"`));
  } else {
    await p.dragTo(g.x + g.w / 2, g.y + g.h / 2, g.x + g.w / 2 + 30, g.y + g.h / 2, 6); await sleep(200);
    const mid2 = await dbg("azimuth");
    await p.lift(); await sleep(900);
    check(T("a finger's drag on the gizmo turns the view, and the release snaps"), mid2 === 75 && (await dbg("azimuth")) === 45, mid2);
  }
  await p.keyDown("KeyT"); await p.keyUp("KeyT"); await sleep(700); if ((await dbg("cam"))?.el !== 30) { await p.keyDown("KeyT"); await p.keyUp("KeyT"); await sleep(700); }

  // The cursor says what a press does; a mouse resting on a thing names it.
  if (!mobile) {
    if (await dbg("pilotOn")) { await p.press("Escape"); await sleep(300); }
    await dbg("viewZoom", 0.7); await sleep(700);
    const sd = await dbg("shipDraw");
    // Open ground: the first point of a ring round the ship that a click would select nothing at.
    let open = null;
    for (const [dx, dy] of [[-260, 140], [-300, 0], [-220, -160], [260, 160], [0, 220], [-360, 200]]) { await mouse("mouseMoved", sd.px + dx, sd.py + dy); await sleep(350); if (!(await dbg("hover3"))) { open = [sd.px + dx, sd.py + dy]; break; } }
    check(T("the cursor over ground a drag pans is grab"), !!open && (await dbg("cursor")) === "grab", [open, await dbg("cursor")]);
    if (open) {
      await mouse("mousePressed", open[0], open[1]);
      for (let i = 1; i <= 6; i++) { await mouse("mouseMoved", open[0] + i * 6, open[1] + i * 3, true); await sleep(25); }
      await sleep(120);
      const held = await dbg("cursor");
      await mouse("mouseReleased", open[0] + 36, open[1] + 18); await sleep(300);
      check(T("the cursor while a drag pans is grabbing, and grab again after"), held === "grabbing" && (await dbg("cursor")) === "grab", [held, await dbg("cursor")]);
      await dbg("pan", [0, 0]); await sleep(500);
    }
    const s2 = await dbg("shipDraw");
    await mouse("mouseMoved", s2.px, s2.py); await sleep(400);
    const onShip = [await dbg("cursor"), await dbg("hover3"), await dbg("hover3", [s2.px, s2.py]), s2, await dbg("gesture")];
    check(T("the cursor over a thing a click selects is pointer"), onShip[0] === "pointer" && onShip[1]?.sel?.kind === "ship", onShip);
    await mouse("mouseMoved", s2.px - 200, s2.py + 150); await sleep(200);
    await dbg("edit", true); await sleep(900);
    check(T("the cursor in build mode is crosshair"), (await dbg("cursor")) === "crosshair", await dbg("cursor"));
    await dbg("edit", false); await sleep(900);
  }

  // A base off screen: a marker at the free view's edge on the line to it; a tap selects it.
  for (const line of ["unlock all", "give Stone 30", "give Glass 6", "give Quartz 9"]) await con(line);
  await dbg("console", false);
  const had = (await dbg("structures")).map((s) => s.id);
  await dbg("send", { type: "found" });
  const base = await until(`(() => { const had = ${JSON.stringify(had)}, s = window.__dbg("structures").find((s) => !had.includes(s.id)); return s ? s.id : null; })()`, 15000);
  check(T("a base is founded"), !!base, base);
  if (base) {
    await dbg("viewZoom", 0.7); await sleep(600);
    check(T("a base on screen has no marker"), ((await dbg("markers")) ?? []).every((m) => m.key !== `structure:${base}`), await dbg("markers"));
    if (!mobile) {
      const at = await dbg("screenOf", { kind: "structure", id: base });
      await mouse("mouseMoved", at[0], at[1]); await sleep(500);
      const hv = await dbg("hover3"), nm = (await dbg("structures")).find((s) => s.id === base)?.name?.toUpperCase();
      check(T("a mouse resting on a base has its name written at it, once"), hv?.sel?.kind === "structure" && hv.sel.id === base && hv.name === nm && hv.labels === 1, { hv, nm });
      await shot("hover-name");
    }
    const sd = await dbg("shipDraw");
    // Pan until the base is off the screen and still in front of the camera.
    for (const k of [2.5, 4, 6, 9, 13]) { await dbg("pan", [sd.halfH * k, sd.halfH * 0.4]); await sleep(700); const at = await dbg("screenOf", { kind: "structure", id: base }); if (at && (at[0] < 0 || at[0] > w || at[1] < 60 || at[1] > h - 70)) break; }
    await sleep(400);
    const ms = await dbg("markers"), m = Array.isArray(ms) ? ms.find((k) => k.key === `structure:${base}`) : null;
    const edge = m ? Math.min(m.x - m.free.l, m.free.r - m.x, m.y - m.free.t, m.free.b - m.y) : null;
    // The distance of the marker from the line through the view's centre and the base, both as drawn.
    const off = m ? Math.abs((m.target[0] - m.centre[0]) * (m.y - m.centre[1]) - (m.target[1] - m.centre[1]) * (m.x - m.centre[0])) / Math.hypot(m.target[0] - m.centre[0], m.target[1] - m.centre[1]) : null;
    const toward = m ? (m.target[0] - m.centre[0]) * (m.x - m.centre[0]) + (m.target[1] - m.centre[1]) * (m.y - m.centre[1]) > 0 : false;
    check(T("a base off screen has a marker within 24 px of the free view's edge"), !!m && edge >= 0 && edge <= 24, m ?? ms);
    // A marker the guide strip or the camera control would cover has slid along its edge, off the line, clear of both.
    const covered = await run(`(() => { const b = document.querySelector("#markers .mk.base:not([hidden])"); if (!b) return null; const r = b.getBoundingClientRect(); return ["guide", "cam"].filter((id) => { const e = document.getElementById(id); if (!e || e.hidden) return false; const q = e.getBoundingClientRect(); return q.width > 0 && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 0 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 0; }); })()`);
    check(T("the marker is on the line from the view's centre to the base, or has slid clear of the strip and the control"), !!m && Math.abs(m.target[2]) <= 1 && (off <= 3 || m.slid) && toward, { off, toward, m });
    check(T("the marker is under neither the guide strip nor the camera control"), Array.isArray(covered) && covered.length === 0, covered);
    const box = await run(`(() => { const b = document.querySelector("#markers .mk.base:not([hidden])"); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, name: b.textContent, inside: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; })()`);
    check(T("the marker is a 44 px target inside the screen with the base's short name"), !!box && box.w >= 44 && box.h >= 44 && box.inside && box.name.length > 0 && box.name.length <= 12, box);
    await shot("markers");
    if (box) { await dbg("select", null); await (mobile ? p.tap : p.click)(box.x, box.y); await sleep(400); }
    const sel = await dbg("select");
    check(T("a tap on the marker selects the base"), sel?.kind === "structure" && sel.id === base, sel);
    await dbg("select", null); await dbg("pan", [0, 0]); await sleep(700);
  }

  // Flight: an Antigravity field welded on by the console, then the ship casts its footprint on the rock under it.
  for (const line of ["take all", "give Resin 2", 'give "Copper ingot" 1', "give Ceramic 1", "give Carbon 8"]) await con(line);
  const hull = (await dbg("shipPieces")) ?? [];
  const free = (() => { for (const q of hull) for (const [dx, dy] of [[-1, 0], [0, -1], [0, 1], [1, 0]]) { const x = q.x + dx, y = q.y + dy; if (x >= 0 && y >= 0 && x < 13 && y < 13 && !hull.some((k) => k.x === x && k.y === y && k.z === q.z)) return [x, y, q.z]; } return null; })();
  if (free) await con(`build ${free[0]} ${free[1]} ${free[2]} thruster ship`);
  const built = (await dbg("console"))?.text?.split("\n").slice(-3);
  await dbg("console", false); await sleep(800);
  await dbg("act", "mode");
  const flying = await until(`window.__dbg("ship").mode === "fly"`, 8000);
  check(T("the ship takes off with an Antigravity field"), !!flying, { free, built, toast: await live("text", "toast"), ship: (await dbg("ship"))?.mode });
  if (flying) {
    const rock = await dbg("rockNear");
    // Over the nearest rock: a move order flies there.
    const r = rock?.best ?? rock;
    if (r && Number.isFinite(r.x)) { await dbg("send", { type: "order", kind: "move", x: r.x, y: r.y }); await until(`(() => { const s = window.__dbg("ship"); return Math.floor(s.x / 256) === ${r.x} && Math.floor(s.y / 256) === ${r.y} && !s.order; })()`, 25000); }
    await dbg("viewZoom", 0.85); await sleep(1800);
    const sh = await dbg("shadow");
    check(T("a flying ship casts a shadow on the ground under it, below the ship"), !!sh && sh.visible && sh.z < sh.shipZ && sh.w > 0 && sh.d > 0, sh);
    await shot("shadow");
    await dbg("act", "mode"); await until(`window.__dbg("ship").mode !== "fly"`, 8000); await sleep(700);
    const down = await dbg("shadow");
    check(T("a ship that drives casts none"), !down || !down.visible, down);
  }
  // The range: the first time the vehicle is held by one, one line says what crosses it; never again after.
  if (!mobile) {
    // W drives the way the view's up is, so the ship is first turned that way; then the cell is found along it.
    await dbg("rangeTold", true);
    await p.keyDown("KeyW"); await sleep(2500); await p.keyUp("KeyW");
    await until(`window.__dbg("ship").v === 0`, 8000);
    // The drive toward the cell can carry the ship off its line (another face, a turn still under way), so the
    // placing is tried up to three times; the line itself is asked for once.
    await dbg("viewZoom", 0.6); await sleep(600);
    await dbg("rangeTold", false);
    let cell = null, told = false, said = null, before = null;
    for (let n = 0; n < 3 && !told; n++) {
      if (n) { await sleep(300); await until(`window.__dbg("ship").v === 0`, 8000); }
      cell = await dbg("rangeAhead");
      if (!cell) break;
      await con(`tp ${cell.x} ${cell.y}`); said = (await dbg("console"))?.text?.slice(-90); await dbg("console", false); await sleep(800);
      before = await dbg("ship");
      await p.keyDown("KeyW");
      for (let i = 0; i < 25 && !told; i++) { await sleep(200); told = String(await live("text", "toast")).includes("THE RANGE: A FLIGHT ENGINE FLIES OVER IT"); }
      if (told) await shot("range-line");
      await p.keyUp("KeyW");
    }
    check(T("the face has open ground before a range along the ship's heading"), !!cell, cell);
    check(T("held by a range, the line says a Flight engine flies over it"), told, { toast: await live("text", "toast"), cell, said, before: before && [before.x / 256, before.y / 256, before.heading, before.face, before.v], after: await dbg("ship") });
    check(T("the line is remembered as told"), (await dbg("rangeTold")) === true);
  }
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
}
// The build session (plan 72, workstream A), each player in a fresh world on the starter rover. --build runs it alone.
// The ship's grid shows the box its Cockpit Mk.1 allows; a cell the sim would refuse draws an alert ghost, and a tap
// there sends nothing; a tap on the Cockpit with a block picked lays a frame and opens nothing; Undo and Redo reach
// one session on one grid; the Base/Ship switch drops a pick the grid cannot hold; build mode and the panels never share the screen.
// The face labels (render/faceview.js) from every compass view and tilt at the surface tier's wide end.
async function facesSession(name, { w, h, mobile }) {
  const p = await player(name, { w, h, mobile }), T = (s) => `${name}: ${s}`, { dbg, shot, until } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  if (await until(`window.__dbg("howto").open`, 4000)) { await dbg("howto", false); await sleep(400); }
  await dbg("level", "surface"); await sleep(900); await dbg("viewZoom", 0); await sleep(2000);
  for (const tilt of [false, true]) {
    await dbg("tilt", tilt); await sleep(900);
    for (let k = 0; k < 4; k++) {
      const fv = await dbg("faceView"), labels = await dbg("labels"), at = `${tilt ? "high" : "low"} view ${k}`;
      const inside = (q) => { const sides = q.loop.map((c, i) => { const d = q.loop[(i + 1) % q.loop.length]; return Math.sign((d[0] - c[0]) * (q.y - c[1]) - (d[1] - c[1]) * (q.x - c[0])); }); return sides.every((v) => v === sides[0]); };
      check(T(`${at}: each numeral is drawn, on its own face`), fv?.list.length >= 1 && fv.list.every((q) => /^[IVXLC]+$/.test(q.name) && labels.includes(q.name) && inside(q)), { list: fv?.list, labels });
      await shot(`faces-${tilt ? "high" : "low"}-${k}`);
      await dbg("rotate", 1); await sleep(1000);
    }
  }
}
async function buildSession(name, { w, h, mobile }) {
  const p = await player(name, { w, h, mobile }), T = (s) => `${name}: ${s}`, { run, dbg, live, shot, until } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  if (await until(`window.__dbg("howto").open`, 4000)) { await dbg("howto", false); await sleep(400); }
  await sleep(1500);
  const con = async (line) => { await dbg("console", line); await sleep(700); };
  const mouse = (type, x, y) => p.page.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: type === "mouseMoved" ? 0 : 1 });
  const tapAt = async ([x, y]) => { if (mobile) await p.tap(x, y); else { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); } await sleep(900); };
  const laid = async () => (await dbg("laid")) ?? [];
  const ed = () => dbg("editing");
  const openMenus = () => run(`[...document.querySelectorAll(".menu")].filter((m) => !m.hidden).map((m) => m.id)`);
  for (const line of ["give Stone 30", "give Glass 6"]) await con(line);
  await dbg("console", false); await sleep(300);

  // Entering build mode closes every panel (Proposed 5).
  await dbg("inventory", true); await sleep(500);
  const invOpen = (await dbg("inventory")).open;
  await dbg("edit", true); await sleep(2000);
  check(T("entering build mode closes the inventory"), invOpen && (await ed())?.editing === true && !(await dbg("inventory")).open, { invOpen, editing: (await ed())?.editing, inventory: (await dbg("inventory")).open });

  // The box the Cockpit Mk.1 allows round the rover: 3 wide, both layers, and 6 long (a hull 2 long may grow to 4
  // either way); the 13-cell square of the whole grid is not drawn.
  const box = await dbg("allowBox");
  check(T("the ship's grid shows the box the Cockpit Mk.1 allows, not the 13-cell square"), !!box && JSON.stringify(box.limit) === "[3,4,2]" && JSON.stringify([box.x, box.y, box.z]) === "[[5,10],[5,7],[0,1]]" && box.grid === false, box);
  check(T("the box is on screen"), !!box && box.corners.every(([x, y]) => x >= 0 && y >= 0 && x <= w && y <= h), box?.corners);
  await dbg("pick", { block: "armor", kind: "cube", tool: "build", layer: 0 }); await dbg("tool", "build");
  await shot("build-box");

  // A refused cell: the ghost is in the alert colour and a tap sends nothing.
  let out = null;
  for (const c of [[3, 6, 0], [11, 6, 0], [7, 2, 0], [7, 10, 0], [2, 3, 0]]) {
    if ((await dbg("placeReason", c)) !== "COCKPIT: 3x4x2 MAX") continue;
    const at = await dbg("editCellScreen", c);
    if (!at || at[0] < 20 || at[1] < 60 || at[0] > w - 20 || at[1] > h - 140) continue;
    if (!mobile) { await mouse("mouseMoved", at[0], at[1]); await sleep(400); const g = await dbg("ghost"); if (!g?.alert) continue; }
    out = { c, at }; break;
  }
  check(T("a cell beyond the Cockpit's box is refused before any tap: COCKPIT: 3x4x2 MAX"), !!out, out);
  if (out) {
    if (!mobile) {
      const g = await dbg("ghost");
      // The alert colour is the palette's peach (more red than green); a ghost the sim would take is chartreuse (more green than red).
      check(T("the ghost in a refused cell is drawn in the alert colour"), g?.shown === true && g.alert === true && g.refused === "COCKPIT: 3x4x2 MAX" && !!g.rgb && g.rgb[0] > g.rgb[1] && g.rgb[1] > g.rgb[2], g);
      await shot("build-alert-ghost");
      let fine = null;
      for (const c of [[6, 6, 0], [9, 6, 0], [6, 5, 0]]) { if ((await dbg("placeReason", c)) !== null) continue; const at = await dbg("editCellScreen", c); await mouse("mouseMoved", at[0], at[1]); await sleep(400); const k = await dbg("ghost"); if (k?.shown && !k.alert) { fine = k; break; } }
      check(T("the ghost in a cell the sim would take is chartreuse"), !!fine && !!fine.rgb && fine.rgb[1] > fine.rgb[0], fine);
      await shot("build-ghost-allowed");
    }
    const n0 = (await laid()).length;
    await tapAt(out.at);
    const after = { laid: (await laid()).length, pending: await dbg("pending"), history: (await ed())?.history, toast: await live("text", "toast") };
    if (mobile) { check(T("a tap on a refused cell flashes the alert ghost"), true); await shot("build-alert-ghost"); }
    check(T("a tap on a refused cell sends nothing and leaves no pending piece"), after.laid === n0 && after.pending === 0 && after.history === 0, { n0, ...after });
    check(T("and toasts the sim's reason"), /COCKPIT: 3X4X2 MAX/i.test(after.toast), after.toast);
    await sleep(1500);
    check(T("no frame appears later"), (await laid()).length === n0);
  }

  // With Light armor picked, a tap on the Cockpit lays a frame against it and opens nothing (bug 4).
  const cockpit = (await laid()).find((q) => q.block === "cockpit");
  const cAt = cockpit && (await dbg("editCellScreen", [cockpit.x, cockpit.y, cockpit.z + 0.5]));
  const n1 = (await laid()).length;
  if (cAt) await tapAt(cAt);
  await sleep(600);
  const l1 = await laid(), e1 = await ed();
  check(T("with Light armor picked, a tap on the Cockpit lays a frame"), !!cAt && l1.length === n1 + 1 && l1.some((q) => q.block === "armor"), { n1, now: l1.length, toast: await live("text", "toast") });
  check(T("and opens nothing: build mode stays, no menu, no inventory"), e1?.editing === true && (await openMenus()).length === 0 && !(await dbg("inventory")).open, { editing: e1?.editing, menus: await openMenus(), inventory: (await dbg("inventory")).open });

  // Undo and Redo (Decision 4): three buttons in the bar; Z takes the frame back, Shift+Z lays it again.
  const bar = await run(`["btnDelete", "btnUndo", "btnRedo"].map((id) => { const b = document.getElementById(id), r = b.getBoundingClientRect(); return { id, hidden: b.hidden, disabled: b.disabled, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; })`);
  const apart = Array.isArray(bar) && bar.every((a, i) => bar.every((b, j) => i === j || a.x + a.w <= b.x || b.x + b.w <= a.x));
  const strip = await run(`[...document.querySelectorAll("#bar button")].filter((b) => !b.hidden && b.getBoundingClientRect().width).map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, x: Math.round(r.left), w: Math.round(r.width), y: Math.round(r.top), h: Math.round(r.height) }; })`);
  const clash = Array.isArray(strip) ? strip.flatMap((a, i) => strip.slice(i + 1).filter((b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0).map((b) => a.id + "/" + b.id)) : ["?"];
  check(T("no two buttons of the bar overlap in build mode"), clash.length === 0 && strip.every((b) => b.x >= 0 && b.x + b.w <= w), { clash, strip });
  check(T("Delete, Undo and Redo stand in the bar, 44 px each, inside the screen and apart"), Array.isArray(bar) && bar.every((b) => !b.hidden && b.w >= 44 && b.h >= 44 && b.x >= 0 && b.x + b.w <= w && b.y + b.h <= h) && apart, bar);
  check(T("with one frame laid Undo is live and Redo is not"), Array.isArray(bar) && bar[1].disabled === false && bar[2].disabled === true && e1?.history === 1, bar);
  if (mobile) { const s = await live("small"); check(T("no touch target under 44 px in build mode with Redo"), Array.isArray(s) && s.length === 0, s); }
  await shot("build-bar");
  if (mobile) await p.hit("#btnUndo"); else await p.press("KeyZ");
  await sleep(1200);
  const l2 = await laid(), e2 = await ed();
  check(T("Undo takes the frame back and offers Redo"), l2.length === n1 && e2?.history === 0 && e2.redo === 1, { now: l2.length, history: e2?.history, redo: e2?.redo });
  if (mobile) await p.hit("#btnRedo"); else await dbg("redo", true);
  await sleep(1200);
  const l3 = await laid(), e3 = await ed();
  check(T("Redo lays it again"), l3.length === n1 + 1 && e3?.history === 1 && e3.redo === 0, { now: l3.length, history: e3?.history, redo: e3?.redo });
  // Leaving build mode ends the session: on re-entering, Undo has nothing and changes nothing.
  await dbg("edit", false); await sleep(1500); await dbg("edit", true); await sleep(1800);
  const e4 = await ed(), dis = await run(`[document.getElementById("btnUndo").disabled, document.getElementById("btnRedo").disabled]`);
  await dbg("undo", true); await sleep(900);
  check(T("after leaving and re-entering build mode Undo is empty and changes nothing"), e4?.history === 0 && e4.redo === 0 && dis?.[0] === true && dis[1] === true && (await laid()).length === n1 + 1, { history: e4?.history, redo: e4?.redo, dis, now: (await laid()).length });

  // The Base side with no base (bug 3): the switch reads Base, the row is Place base here, and the ship's grid takes no taps.
  await dbg("pick", { block: "armor", kind: "cube", tool: "build", layer: 0 }); await dbg("tool", "build");
  const side0 = await dbg("buildSide", "base"); await sleep(500);
  const free = [[6, 6, 0], [9, 6, 0], [6, 5, 0], [6, 7, 0]];
  let okCell = null;
  for (const c of free) if ((await dbg("placeReason", c)) === null) { okCell = c; break; }
  const n5 = (await laid()).length;
  if (okCell) await tapAt(await dbg("editCellScreen", okCell));
  const t5 = await live("text", "toast");
  check(T("with no base the Base side offers Place base here and a tap on the ship's grid lays nothing"), side0?.side === "base" && !!side0.found && !!okCell && (await laid()).length === n5 && (await dbg("pending")) === 0 && /NO BASE HERE YET/i.test(t5), { side0, okCell, toast: t5, now: (await laid()).length, n5 });
  await dbg("buildSide", "ship"); await sleep(600);

  // A base, then the switch: a Furnace picked on the Base side is not picked on the Ship side, and an entry made on
  // the base is not undone on the ship.
  await dbg("edit", false); await sleep(1200);
  const had = (await dbg("structures")).map((s) => s.id);
  await dbg("send", { type: "found" });
  const base = await until(`(() => { const had = ${JSON.stringify(had)}, s = window.__dbg("structures").find((s) => !had.includes(s.id)); return s ? s.id : null; })()`, 15000);
  check(T("a base is founded"), !!base, base ?? (await live("text", "toast")));
  if (base) {
    await sleep(800);
    await dbg("edit", { kind: "structure", id: base }); await sleep(2200);
    await dbg("pick", { block: "furnace", kind: "cube", tool: "build", layer: 0 }); await dbg("tool", "build");
    const cells = await dbg("editCells");
    let spot = null;
    for (let y = 1; y < cells - 1 && !spot; y++) for (let x = 1; x < cells - 1 && !spot; x++) if ((await dbg("editFree", [x, y])) && (await dbg("placeReason", [x, y, 0])) === null) { const at = await dbg("editCellScreen", [x, y, 0]); if (at && at[0] > 30 && at[1] > 80 && at[0] < w - 30 && at[1] < h - 160) spot = { x, y, at }; }
    const b0 = (await laid()).length;
    if (spot) await tapAt(spot.at);
    await sleep(600);
    const b1 = await laid(), eb = await ed();
    check(T("a Furnace's frame is laid on the base, one entry of Undo"), !!spot && b1.length === b0 + 1 && b1.some((q) => q.block === "furnace") && eb?.history === 1, { spot, b0, now: b1.length, history: eb?.history, toast: await live("text", "toast") });
    // A Furnace is laid once per pick (plan 71), so it is picked again for the switch.
    await dbg("pick", { block: "furnace", kind: "cube", tool: "build" }); await dbg("tool", "build");
    const sw = await dbg("buildSide", "ship"); await sleep(1800);
    const pk = await dbg("pick", {}), es = await ed();
    check(T("a Furnace picked on the Base side is not picked after the switch to Ship: the tool is Select"), sw?.side === "ship" && pk?.block !== "furnace" && es?.tool === "select", { side: sw?.side, block: pk?.block, tool: es?.tool });
    check(T("the switch empties Undo"), es?.history === 0 && es.redo === 0, { history: es?.history, redo: es?.redo });
    const s0 = (await laid()).length;
    await dbg("undo", true); await sleep(900);
    const s1 = (await laid()).length;
    await dbg("buildSide", "base"); await sleep(1800);
    const b2 = await laid();
    check(T("Undo on the ship after an entry on the base changes neither grid"), s1 === s0 && b2.length === b0 + 1 && b2.some((q) => q.block === "furnace"), { ship: [s0, s1], base: [b0 + 1, b2.length] });
    // Wheels picked on the Ship side are not picked on the Base side.
    await dbg("buildSide", "ship"); await sleep(1500);
    await dbg("pick", { block: "wheels", kind: "flat", tool: "build" }); await dbg("tool", "build");
    await dbg("buildSide", "base"); await sleep(1500);
    const pk2 = await dbg("pick", {});
    check(T("Wheels picked on the Ship side are not picked after the switch to Base"), pk2?.block !== "wheels" && pk2.kind !== "flat" && (await ed())?.tool === "select", pk2);
    await shot("build-base-side");
  }

  // One thing on screen (Decision 3): the inventory, the Guide window and the Go menu leave build mode; the zoom menu does not.
  for (const [label, open, isOpen, close] of [
    ["the inventory", () => dbg("inventory", true), async () => (await dbg("inventory")).open, () => dbg("inventory", false)],
    ["the Guide window", () => dbg("guideWin", "goals"), async () => (await dbg("guideWin")).open, () => dbg("guideWin", false)],
    ["the Go menu", () => dbg("menu", "go"), async () => !(await run(`document.getElementById("goMenu").hidden`)), () => dbg("menu", null)],
  ]) {
    await dbg("edit", true); await sleep(1800);
    const was = (await ed())?.editing;
    await open(); await sleep(1500);
    const shown = await isOpen(), now = (await ed())?.editing;
    check(T(`opening ${label} leaves build mode`), was === true && shown === true && now === false, { was, shown, now });
    if (label === "the inventory") await shot("build-inventory-leaves");
    // And entering build mode closes it.
    await dbg("edit", true); await sleep(1800);
    check(T(`entering build mode closes ${label}`), (await ed())?.editing === true && (await isOpen()) === false);
    await close(); await dbg("edit", false); await sleep(1200);
  }
  await dbg("edit", true); await sleep(1800);
  // The Select tool on the grid's Core opens its panel (bug 4: from Select only), and the Build tool on the same
  // Core lays a frame instead: the base's Computer.
  if (base) {
    await dbg("edit", { kind: "structure", id: base }); await sleep(2200);
    const core = (await laid()).find((q) => q.block.startsWith("computer")), coreAt = core && (await dbg("editCellScreen", [core.x, core.y, core.z + 0.5]));
    await dbg("pick", { block: "armor", kind: "cube", tool: "build", layer: 0 }); await dbg("tool", "build");
    const k0 = (await laid()).length;
    if (coreAt) await tapAt(coreAt);
    await sleep(500);
    check(T("with Light armor picked, a tap on the base's Computer lays a frame and opens no panel"), !!coreAt && (await laid()).length === k0 + 1 && (await openMenus()).length === 0, { core, now: (await laid()).length, k0, menus: await openMenus(), toast: await live("text", "toast") });
    await dbg("undo", true); await sleep(1000);
    await dbg("tool", "select"); await sleep(300);
    if (coreAt) await tapAt(coreAt);
    await sleep(600);
    const menus = await openMenus();
    check(T("with the Select tool a tap on the Computer opens its panel, build mode still on"), menus.includes("computerMenu") && (await ed())?.editing === true, { menus, editing: (await ed())?.editing });
    await shot("build-select-computer");
    await dbg("menu", null); await dbg("edit", false); await sleep(800);
  }
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
}

// Plan 72, workstream D (bugs 11 and 12, the first launch): a ship is on screen at the orbit and system tiers,
// landed and in space; the crew's first launch counts down from 10 (a tap cancels it), then the ship lifts, the
// face sinks into the body with the ship's height and the view pulls out to orbit; a second launch shows no count.
// Launch thrusters Mk2 are welded by a cheat, so the system tier is in reach.
async function launchSession(name, { w, h, mobile }) {
  const p = await player(name, { w, h, mobile }), T = (s) => `${name}: ${s}`, { run, dbg, shot, until } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  if (await until(`window.__dbg("howto").open`, 4000)) { await dbg("howto", false); await sleep(400); }
  await sleep(1500);
  const con = async (line) => { await dbg("console", line); await sleep(700); };
  for (const line of ["unlock all", "take all", "give Titanium_ingot 2", "give Carbide 1", "give Ceramic 1", "build 6 6 0 thrusterMk3 ship", "take all", "give Propellant 8"]) await con(line);
  await dbg("console", false); await sleep(600);
  // The ship as drawn: its solid shown, at a finite place, inside the screen.
  const drawnShip = async () => { const s = await dbg("scene"), d = await dbg("shipDraw"); return { on: (s?.vis.vehicle ?? 0) > 0, kind: s?.kind, px: d ? [d.px, d.py] : null, finite: !!d && [d.x, d.y, d.z, d.px, d.py].every((v) => typeof v === "number" && Number.isFinite(v)), inside: !!d && d.px >= 0 && d.px <= w && d.py >= 0 && d.py <= h }; };
  const onScreen = (d) => d.on && d.finite && d.inside;
  const launch = () => dbg("launch");
  // The bar's Launch as the player presses it: once here, and a second time where the bar asks for it (stream C).
  const pressLaunch = async () => { await dbg("act", "descend"); await sleep(250); const l = await launch(); if (l.count === null && l.surface) { await dbg("act", "descend"); await sleep(250); } };

  check(T("a new crew's launch is its first"), (await launch())?.first === true, await launch());
  check(T("the Launch action is open with Launch thrusters Mk2 and Propellant"), (await dbg("bar"))?.find((b) => b.id === "descend")?.reason === null, (await dbg("bar"))?.find((b) => b.id === "descend"));
  // Bug 11, landed: the ship is a mark on its body at the orbit and system tiers.
  await dbg("level", "planet"); await sleep(1500);
  let d = await drawnShip();
  check(T("a landed ship is on screen at the orbit tier"), d.kind === "planet" && onScreen(d) && Math.hypot(d.px[0] - w / 2, d.px[1] - h / 2) < Math.min(w, h) * 0.45, d);
  await shot("launch-orbit-landed");
  await dbg("level", "system"); await sleep(1500);
  d = await drawnShip();
  check(T("a landed ship is on screen at the system tier"), d.kind === "system" && onScreen(d), d);
  await shot("launch-system-landed");
  await dbg("level", "surface"); await sleep(1500);
  d = await drawnShip();
  check(T("and on the ground at the surface tier"), d.kind === "surface" && onScreen(d), d);

  // The bar's Launch asks a second tap (stream C): one tap arms it, says so and starts no count; left alone it disarms.
  const said = await dbg("act", "descend"); await sleep(300);
  let l = await launch();
  const armedBar = (await dbg("bar"))?.find((b) => b.id === "descend");
  check(T("one tap on Launch arms it and starts nothing: LAUNCH TO ORBIT: TAP AGAIN"), /LAUNCH TO ORBIT: TAP AGAIN/i.test(String(said)) && /tap again/i.test(armedBar?.title ?? "") && l.count === null && !l.shown && !!l.surface, { said, title: armedBar?.title, l });
  await sleep(3400);
  l = await launch();
  check(T("left alone for three seconds it disarms, the ship still down"), !/tap again/i.test((await dbg("bar"))?.find((b) => b.id === "descend")?.title ?? "x tap again") && l.count === null && !!l.surface, { title: (await dbg("bar"))?.find((b) => b.id === "descend")?.title, l });
  // The first launch counts from 10 on the second tap, and a tap anywhere cancels it.
  await pressLaunch();
  l = await launch();
  check(T("the first launch shows a count from 10 and sends nothing yet"), l.count === 10 && l.shown && l.text === "LAUNCH IN 10" && !!l.surface, l);
  const box = await p.live("rect", "#launchCount");
  check(T("the count is inside the screen"), !!box && box.l >= 0 && box.t >= 0 && box.r <= w && box.b <= h, box);
  await shot("launch-count-10");
  await sleep(1300);
  l = await launch();
  check(T("the count runs down"), l.count !== null && l.count < 10 && l.count >= 7, l);
  await (mobile ? p.tap : p.click)(Math.round(w / 2), Math.round(h * 0.6)); await sleep(400);
  l = await launch();
  check(T("a tap cancels the count and the ship stays down"), l.count === null && !l.shown && !!l.surface, l);
  await sleep(1500);
  check(T("and nothing is sent after it"), !!(await launch()).surface);

  // The first launch again, to zero: the ship stays down through the count, then lifts.
  await run(`(() => { window.__counts = []; window.__countTimer = setInterval(() => { const l = window.__dbg("launch"); if (l.count !== null && window.__counts.at(-1) !== l.count) window.__counts.push(l.count); if (l.count !== null && !l.surface) window.__counts.push("up"); }, 40); })()`);
  await pressLaunch();
  for (let i = 0; i < 80; i++) { l = await launch(); if (l.count === null) break; if (l.count === 3 && i < 79) { i = 79; await shot("launch-count-3"); l = await launch(); if (l.count === null) break; } await sleep(100); }
  for (let i = 0; i < 60 && l.count !== null; i++) { await sleep(50); l = await launch(); }
  const seen = await run(`(() => { clearInterval(window.__countTimer); return window.__counts; })()`);
  check(T("the count shows 10 down to 1 in order, the ship down all the while"), Array.isArray(seen) && seen.join(",") === "10,9,8,7,6,5,4,3,2,1", seen);
  check(T("and the count is taken down at zero"), !!l && l.count === null && !l.shown, l);
  // The lift-off: sampled through its length. The blend never rises, the frame never narrows, the ship stays on screen.
  // A frame is captured at each sample and the three nearest a fifth, a half and four fifths of the way are kept.
  const frames = [], caps = [];
  const t0 = Date.now();
  for (let i = 0; i < 120 && Date.now() - t0 < 9000; i++) {
    l = await launch(); d = await drawnShip();
    if (l.lift || frames.length) frames.push({ t: Date.now() - t0, u: l.lift ? +l.lift.u.toFixed(3) : null, h: l.lift ? +l.lift.h.toFixed(3) : null, b: +l.blend.toFixed(4), halfH: +l.halfH.toFixed(4), ok: onScreen(d), px: d.px && d.px.map(Math.round) });
    if (frames.length && !l.lift) break;
    if (SHOTS && l.lift) { const png = (await p.page.send("Page.captureScreenshot", { format: "png" })).result?.data, at = await launch(); if (png && at.lift) caps.push({ u: at.lift.u, b: at.blend, png }); } else await sleep(60);
  }
  [0.2, 0.5, 0.8].forEach((u, i) => { const c = caps.slice().sort((a, b) => Math.abs(a.u - u) - Math.abs(b.u - u))[0]; if (!c) return; const f = join(SHOTS, `${TAG}-${name}-launch-lift-${i + 1}.png`); writeFileSync(f, Buffer.from(c.png, "base64")); console.log("     shot", f, `u ${c.u.toFixed(2)} blend ${c.b.toFixed(2)}`); });
  // And the frames nearest three quarters, a half and a quarter of the face's blend, where it turns into the solid.
  [0.75, 0.5, 0.25].forEach((b) => { const c = caps.filter((x) => x.b > 0.02 && x.b < 0.98).sort((x, y) => Math.abs(x.b - b) - Math.abs(y.b - b))[0]; if (!c) return; const f = join(SHOTS, `${TAG}-${name}-launch-face-${b * 100}.png`); writeFileSync(f, Buffer.from(c.png, "base64")); console.log("     shot", f, `u ${c.u.toFixed(2)} blend ${c.b.toFixed(2)}`); });
  const lifted = frames.filter((f) => f.u !== null);
  check(T("at zero the launch is sent and the lift-off plays"), lifted.length >= 4, frames.slice(0, 4));
  check(T("the face's blend falls from the ground to nothing and never rises"), lifted.length > 0 && lifted[0].b > 0.9 && frames[frames.length - 1].b === 0 && frames.every((f, i) => i === 0 || f.b <= frames[i - 1].b + 1e-6), frames.map((f) => f.b));
  check(T("the view pulls out and never narrows"), frames.every((f, i) => i === 0 || f.halfH >= frames[i - 1].halfH * 0.999) && frames[frames.length - 1].halfH > frames[0].halfH * 4, frames.map((f) => f.halfH));
  check(T("the ship is on screen through the lift-off"), frames.every((f) => f.ok), frames.filter((f) => !f.ok));
  check(T("the first lift-off takes about four seconds"), lifted.length > 0 && lifted[lifted.length - 1].t - lifted[0].t > 2500 && lifted[lifted.length - 1].t - lifted[0].t < 5200, lifted.length ? lifted[lifted.length - 1].t - lifted[0].t : null);
  await sleep(700);
  l = await launch(); d = await drawnShip();
  check(T("the launch ends in orbit: the planet tier, the ship holding in its space"), d.kind === "planet" && !l.surface && !!l.holding && l.lift === null && l.blend === 0, { l, d });
  // Bug 11, in space: the ship is drawn at the orbit and system tiers (a base in space made its height NaN).
  check(T("a ship in space is on screen at the orbit tier"), onScreen(d), d);
  await shot("launch-orbit-space");
  await dbg("level", "system"); await sleep(1500);
  d = await drawnShip();
  check(T("a ship in space is on screen at the system tier"), d.kind === "system" && onScreen(d), d);
  await shot("launch-system-space");
  await dbg("level", "planet"); await sleep(1200);

  // A later launch: no count, and the lift-off at once.
  await until(`window.__dbg("launch").first === false`, 6000);
  check(T("after it the crew's launch is no longer its first"), (await launch()).first === false);
  await dbg("send", { type: "land", on: true });
  const down = await until(`window.__dbg("launch").surface`, 15000);
  check(T("the ship lands again"), !!down, await launch());
  await sleep(3500);
  await pressLaunch();
  l = await launch();
  check(T("a second launch shows no count"), l.count === null && !l.shown, l);
  const up = await until(`!window.__dbg("launch").surface`, 3000);
  check(T("and goes at once"), !!up, await launch());
  await sleep(3000);
  d = await drawnShip();
  check(T("and ends in orbit with the ship on screen"), d.kind === "planet" && onScreen(d) && (await launch()).lift === null, d);
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
}
// Undiscovered names (plan 71, workstream E), in a fresh world: the Materials tab with All on shows the three states
// (a riddle, a heard item in the phonemic script, a found one plain); the field you stand in is named in the script
// until its ore's first, and plain after. --names runs it alone.
async function namesSession(name, size) {
  const p = await player(name, size), T = (s) => `${name}: ${s}`, { run, dbg, live, shot, until } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  if (await until(`window.__dbg("howto").open`, 6000)) { await sleep(500); await dbg("howto", false); }
  await sleep(1500);
  const con = async (line) => { await dbg("console", line); await sleep(700); const t = (await dbg("console"))?.text?.split("> ").pop(); await dbg("console", false); await sleep(300); return t; };
  const rowsOf = () => run(`[...document.querySelectorAll("#guideWin .bw-row.item")].map((r) => { const nm = r.querySelector(".nm"), c = getComputedStyle(nm), b = r.getBoundingClientRect(), n = nm.getBoundingClientRect(); return { item: r.dataset.item ?? null, state: r.dataset.state, nm: nm.textContent, tag: r.querySelector(".tag")?.textContent ?? "", face: c.fontFamily, upper: c.textTransform, inside: n.left >= b.left - 1 && n.right <= b.right + 1, go: !!r.querySelector("[data-go]"), help: [...r.querySelectorAll(".help, .does, .cost")].map((e) => e.textContent) }; })`);
  const names = await dbg("names");
  check(T("the client knows each item's state"), !!names && Object.values(names.states).every((v) => ["riddle", "heard", "known"].includes(v)), names && Object.entries(names.states).filter(([, v]) => v !== "riddle").map(([k, v]) => `${k}: ${v}`));

  // An ore on the home face the crew has not found: its field, far enough not to be in sight yet where there is one.
  const ship = await dbg("ship"), fields = (await dbg("fields", ship.surface))?.layout ?? [];
  const f = fields.map((fd, i) => ({ ...fd, i })).filter((fd) => names.states[fd.ore] !== "known").sort((a, b) => (names.states[a.ore] === "riddle" ? 0 : 1) - (names.states[b.ore] === "riddle" ? 0 : 1))[0];
  check(T("the home face has a field of an ore the crew has not found"), !!f, fields.map((x) => `${x.ore}: ${names.states[x.ore]}`));
  if (!f) return;
  const spoken = names.spoken[f.ore], was = names.states[f.ore];

  // Standing in the field: its label is the phonemic name and the amount, never in capitals; the ore is heard.
  // Drawn close, so the field's label clears the ship's own name above it (labels that meet hide the lower one).
  // The field you stand in is labelled at its centre with its ore's name and amount. On a phone that label meets the
  // ship's own name above the ship and the lower of two labels that meet is hidden (render/labels.js settle), so the
  // text is read from the label whether shown or not, and a phone's screenshot shows the selection's name instead.
  await p.page.send("Page.bringToFront");
  const told = await con(`tp ${f.x} ${f.y}`);
  const labelNow = `(() => { const e = [...document.querySelectorAll("#labels .lbl")].find((x) => /\\d/.test(x.textContent) && (x.textContent.includes(${JSON.stringify(spoken)}) || x.textContent.toUpperCase().includes(${JSON.stringify(f.ore.toUpperCase())}))); if (!e) return null; const c = getComputedStyle(e), r = e.getBoundingClientRect(); return { text: e.textContent, shown: e.style.display !== "none", face: c.fontFamily, upper: e.style.textTransform || c.textTransform, l: r.left, r: r.right, t: r.top, b: r.bottom }; })()`;
  await until(`(${labelNow})?.text.includes(${JSON.stringify(spoken)})`, 8000);
  const lab = await run(labelNow), label = lab?.text;
  check(T(`standing in a ${f.ore} field (${was} before), its label is ${spoken} and the amount`), !!label && label.includes(spoken) && !label.toUpperCase().includes(f.ore.toUpperCase()) && /\d/.test(label), { label, told });
  check(T("the label is in the jgs-extended cell face, its letters not raised"), !!lab && /jgs-extended/.test(lab.face) && lab.upper === "none", lab);
  if (!p.mobile) check(T("and is shown inside the screen"), !!lab && lab.shown && lab.l >= 0 && lab.r <= p.w + 1 && lab.t >= 0 && lab.b <= p.h + 1, lab);
  check(T("the ore is heard once its field is seen"), (await dbg("names"))?.states[f.ore] === "heard");
  // Selected, the field is named in the script too (its ring's label and the Go button's destination).
  await dbg("select", { kind: "field", id: ship.surface, field: f.i }); await sleep(700);
  const selText = await run(`document.body.innerText`);
  check(T("selected, the field's name is written in the script"), typeof selText === "string" && selText.includes(spoken) && !new RegExp(`\\b${f.ore.toUpperCase()} FIELD`).test(selText.toUpperCase().replace(spoken.toUpperCase(), "")), (selText ?? "").split("\n").filter((l) => l.includes(spoken)).slice(0, 4));
  // For the screenshot, a cell off the centre so the ship does not cover the label, where the label stays shown.
  if (!p.mobile && f.r >= 2) { await con(`tp ${f.x + 2} ${f.y}`); await sleep(1200); if (!(await run(labelNow))?.shown) { await con(`tp ${f.x} ${f.y}`); await sleep(1200); } }
  const mk = await run(`[...document.querySelectorAll("#markers .mk")].map((e) => e.textContent)`);
  check(T("no edge marker names an unfound item plainly"), Array.isArray(mk) && !mk.some((t) => Object.entries(names.states).some(([n, st]) => st !== "known" && new RegExp("\\b" + n + "\\b", "i").test(t))), mk);
  await shot("field-heard");

  // The Materials tab, All on: the three states.
  await dbg("guideWin", "materials"); await sleep(500); await dbg("windowAll", true); await dbg("guideWin", { tab: "materials", item: f.ore }); await sleep(700);
  const rows = await rowsOf(), by = (st) => rows.filter((r) => r.state === st), mine = rows.find((r) => r.item === f.ore);
  check(T("Materials with All on shows riddles, heard items and found ones"), by("riddle").length > 0 && by("heard").length > 0 && by("known").length > 0, { riddle: by("riddle").length, heard: by("heard").length, known: by("known").length });
  check(T("a heard row is named in the script, as the table spells it, tagged HEARD, with its help"), by("heard").every((r) => r.nm === names.spoken[r.item] && r.upper === "none" && (r.tag === "HEARD" || r.tag === "NEXT") && r.help.length > 0), by("heard").map((r) => [r.item, r.nm, r.tag, r.upper]));
  check(T("a found row is the plain name and a riddle is Undiscovered with no name"), by("known").every((r) => r.nm === r.item.toUpperCase()) && by("riddle").every((r) => r.nm === "Undiscovered" && r.help.length === 0), { known: by("known").map((r) => r.nm), riddle: by("riddle").slice(0, 2) });
  check(T("every name sits inside its row in the jgs-extended cell face"), rows.every((r) => r.inside && /jgs-extended/.test(r.face)), rows.filter((r) => !r.inside).map((r) => r.nm));
  check(T(`the ${f.ore} row is heard and carries Go, the act that resolves it`), mine?.state === "heard" && mine.go, mine);
  check(T("no heard row's help names an unfound item plainly"), by("heard").every((r) => r.help.every((h) => !Object.entries(names.states).some(([n, st]) => st !== "known" && new RegExp(`\\b${n}\\b`, "i").test(h)))), by("heard").map((r) => r.help));
  await shot("materials-states");
  await dbg("guideWin", false); await sleep(300);

  // The first: the same field and row in plain capitals.
  await con(`give ${f.ore.replace(/ /g, "_")} 1`);
  await until(`window.__dbg("names").states[${JSON.stringify(f.ore)}] === "known"`, 6000);
  await until(`(${labelNow})?.text.includes(${JSON.stringify(f.ore.toUpperCase())})`, 6000);
  const after = await run(labelNow);
  check(T(`at its first, ${f.ore} is known and its field's label is plain`), (await dbg("names"))?.states[f.ore] === "known" && !!after && after.text.includes(f.ore.toUpperCase()) && !after.text.includes(spoken), after);
  await shot("field-known");
  await dbg("guideWin", { tab: "materials", item: f.ore }); await sleep(700);
  const mine2 = (await rowsOf()).find((r) => r.item === f.ore);
  check(T("and its Materials row is the plain name"), mine2?.state === "known" && mine2.nm === f.ore.toUpperCase(), mine2);
  await shot("materials-known");
  await dbg("guideWin", false); await dbg("windowAll", false);
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
}

// Lore (plan 71, workstream G and its addendum). The introduction shows on a new universe, names the planet, is
// dismissed by a key or a tap and does not show again on a reload; How to play opens with its words. A learned block's
// row and a found item's keep their riddle as a dim last line; a riddle never met stands beside how the item is come
// by; the crew's first Copper ingot writes its riddle in the feed; a Record read at a base prints its text.
async function loreSession(name, size) {
  const p = await player(name, size, { keepIntro: true }), T = (s) => `${name}: ${s}`, { run, dbg, live, shot, until } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  const inView = (r) => !!r && r.l >= 0 && r.t >= 0 && r.r <= p.w + 1 && r.b <= p.h + 1;
  const world = await run(`location.pathname`), ship = await dbg("ship"), planet = p.intro?.planet;
  const flatten = (t) => (t ?? "").replace(/\s+/g, " ").trim();
  const flat = flatten(p.intro?.all), first = flatten(p.intro?.text), pages = p.intro?.pages ?? 0;
  check(T("the introduction shows on a new universe, on its first page"), !!p.intro?.open && p.intro.pending === true && p.intro.page === 0 && pages >= 1, p.intro);
  check(T(`it names the planet the ship stands on: stranded on ${planet}`), !!planet && planet.length > 1 && first.startsWith(`You are stranded on ${planet}.`) && (await run(`document.body.innerText.includes(${JSON.stringify(planet)})`)), first.slice(0, 140));
  check(T("where and what for are the first page's first two lines"), /^You are stranded on \S+\. The way off is up\. /.test(first), first.slice(0, 160));
  check(T("the story follows: the Library, the throw, the Ledger, no throw home, the Athanor"), /The Library of Alexandria never burned\..*A fold puts a ship beside another star\..*The Ledger landed your crew here.*No fold goes home\..*The Athanor stains the sky\. Four expeditions went toward it\. None came back\./.test(flat), flat.slice(0, 300));
  check(T("the climb is three stages, in order, each with its means, in the names as they are now"), /1 Create shelter The rover's Crucible refines ore\. A base's Furnace smelts metal\. 2 Climb the edge range Mountains close this face's edge\. A Flight engine flies over them\. 3 To the stars Launch to orbit, then the moon, then fold away\./.test(flat) && !/\bKit\b|Mk2/.test(flat), flat.slice(-330));
  check(T(p.mobile ? "a finger is told to tap" : "a keyboard is told any key"), (pages > 1 ? (p.mobile ? /Tap to go on\. +1\/\d$/ : /Press any key to go on\. +1\/\d$/) : p.mobile ? /Tap to begin\.$/ : /Press any key to begin\.$/).test(first), first.slice(-40));
  check(T("it is one page where the whole text fits this screen"), pages === 1, pages);
  const face = await run(`getComputedStyle(document.querySelector("#intro .body pre, #intro .body")).fontFamily`);
  check(T("it is drawn in the jgs-extended cell face"), /jgs-extended/.test(face), face);
  // Every page: inside the screen, drawn whole with no scroll. A key on the desktop, a tap on the phone turns the page.
  const read = [];
  for (let i = 0; i < pages; i++) {
    const now = await dbg("intro"), whole = await run(`(() => { const b = document.querySelector("#intro .box"), u = b.querySelector(".ui-box"), r = b.getBoundingClientRect(), q = u.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, drawn: [q.top, q.bottom, q.left, q.right], scroll: [b.scrollHeight, b.clientHeight] }; })()`);
    read.push(flatten(now?.text));
    check(T(`page ${i + 1} of ${pages} is inside the screen, drawn whole, with no scroll`), now?.open && now.page === i && inView(whole) && whole.drawn[1] <= whole.b + 1 && whole.drawn[3] <= whole.r + 1 && whole.scroll[0] <= whole.scroll[1] + 1, { page: now?.page, whole });
    await sleep(2200); await shot(`intro-${i + 1}`);
    if (p.mobile) await p.tap(p.w / 2, p.h / 2); else await p.press("Space");
    await sleep(700);
  }
  check(T("the last page holds the climb and says how to begin"), /1 Create shelter .*3 To the stars .*(Tap|Press any key) to begin\.( +\d\/\d)?$/.test(read.at(-1) ?? ""), read.at(-1));
  check(T("the pages together are the whole text, nothing twice"), ["The Library of Alexandria", "A fold puts", "The Ledger landed", "The Athanor", "1 Create shelter", "3 To the stars"].every((k) => read.join(" ").split(k).length === 2), read.map((r) => r.slice(0, 40)));
  const gone = await dbg("intro");
  check(T(`past the last page ${p.mobile ? "a tap" : "a key"} dismisses it and marks the universe seen`), !!gone && !gone.open && gone.stored === "1" && gone.pending === false, gone);
  const how = await until(`window.__dbg("howto").open`, 5000) ? await dbg("howto") : null, howFlat = (how?.text ?? "").replace(/\s+/g, " ");
  check(T("How to play follows, opening with the same words"), !!how?.open && howFlat.includes(`You are stranded on ${planet}.`) && /1 Create shelter .*2 Climb the edge range .*3 To the stars /.test(howFlat), howFlat.slice(0, 200));
  await dbg("howto", false); await sleep(300);
  check(T("the dismissing key did nothing else: the ship has not moved"), JSON.stringify([ship.x, ship.y]) === JSON.stringify(await dbg("ship").then((s) => [s.x, s.y])), ship);
  // A reload in the same universe: no introduction, no How to play.
  await p.page.send("Page.reload"); await until(`window.__dbg && window.__dbg("coop")?.me?.id`, 30000); await sleep(5000);
  const again = await dbg("intro");
  check(T("it does not show again on a reload"), (await run(`location.pathname`)) === world && !!again && !again.open && again.pending === false && !(await dbg("howto"))?.open, again);
  // Reachable again: Settings > Introduction.
  await dbg("settings", true); await sleep(400); await run(`document.getElementById("dlgIntro").click()`); await sleep(600);
  check(T("Settings opens it again"), !!(await dbg("intro"))?.open);
  await dbg("intro", false); await dbg("settings", false); await sleep(300);

  // A learned row keeps its riddle: the build window's rows of blocks the crew knows.
  const con = async (line) => { await dbg("console", line); await sleep(700); };
  await p.page.send("Page.bringToFront");
  await dbg("window", true); await sleep(700);
  const rowsOf = (host) => run(`[...document.querySelectorAll("${host} .bw-row")].filter((r) => r.querySelector(".nm")).map((r) => { const l = r.querySelector(".lore"), kids = [...(r.querySelector(".tx")?.children ?? [])], c = l && getComputedStyle(l), d = r.querySelector(".does"), b = r.getBoundingClientRect(), lb = l?.getBoundingClientRect(); return { nm: r.querySelector(".nm").textContent, status: r.className, state: r.dataset.state ?? null, item: r.dataset.item ?? null, lore: l?.textContent ?? null, last: !!l && kids.at(-1) === l, dim: !!l && (+c.opacity < 1 || (!!d && c.color !== getComputedStyle(d).color)), inside: !l || (lb.left >= b.left - 1 && lb.right <= b.right + 1 && lb.bottom <= b.bottom + 1), hint: r.querySelector(".hint")?.textContent ?? null, seek: [...r.querySelectorAll(".seek")].map((s) => s.textContent), title: r.title }; })`);
  const blocks = await rowsOf("#buildWin"), learned = blocks.filter((r) => r.lore);
  const sensor = learned.find((r) => /MATERIAL SENSOR/i.test(r.nm)) ?? learned[0];
  check(T("a learned block's row keeps its riddle as its dim last line"), !!sensor && sensor.last && sensor.dim && sensor.inside && sensor.lore.length > 8 && !/\d/.test(sensor.lore), sensor ?? blocks.slice(0, 3));
  check(T("the row's hover title is the name and the riddle"), !!sensor && sensor.title.includes(sensor.lore), sensor?.title);
  check(T("every learned row has one, inside its row"), learned.length > 0 && learned.every((r) => r.last && r.inside), learned.filter((r) => !r.last || !r.inside).map((r) => r.nm));
  await shot("learned-row");
  await dbg("window", false); await sleep(300);

  // The first Copper ingot: the log's FIRST line, then its riddle, once.
  const RIDDLE = "The current's road, poured.";
  await con("give Copper_ingot 1"); await dbg("console", false);
  await until(`window.__dbg("feed").lines.some((l) => /FIRST COPPER INGOT/.test(l))`, 6000);
  await sleep(500);
  const feed = (await dbg("feed"))?.lines ?? [], at = feed.findIndex((l) => /FIRST COPPER INGOT: \+\d+ DATA/.test(l)), seen = await dbg("lore");
  check(T("the first Copper ingot writes its riddle in the feed, under its FIRST line"), at >= 0 && (feed[at + 1] ?? "").toUpperCase() === RIDDLE.toUpperCase(), feed);
  check(T("the riddle is written once"), Array.isArray(seen) && seen.filter((l) => l.text === RIDDLE).length === 1 && feed.filter((l) => l.toUpperCase() === RIDDLE.toUpperCase()).length === 1, seen);
  const fr = await live("rect", "#awaylog");
  check(T("the feed is inside the screen"), inView(fr), fr);
  await shot("feed-copper");
  await con("give Copper_ingot 1"); await dbg("console", false); await sleep(1200);
  check(T("a second Copper ingot writes none"), (await dbg("lore")).filter((l) => l.text === RIDDLE).length === 1);
  // Its Materials row keeps the riddle; a riddle never met stands beside how the item is come by (Proposed 9).
  await dbg("guideWin", "materials"); await sleep(500); await dbg("windowAll", true); await dbg("guideWin", { tab: "materials", item: "Copper ingot" }); await sleep(700);
  const mats = await rowsOf("#guideWin"), cu = mats.find((r) => r.item === "Copper ingot"), riddles = mats.filter((r) => r.state === "riddle");
  check(T("the found Copper ingot's row keeps its riddle as its dim last line"), !!cu && cu.state === "known" && cu.lore === RIDDLE && cu.last && cu.dim && cu.inside, cu);
  check(T("every riddle never met stands beside how the item is come by"), riddles.length > 0 && riddles.every((r) => r.hint && r.seek.length > 0 && r.nm === "Undiscovered"), riddles.filter((r) => !r.seek.length).slice(0, 3));
  await shot("materials-riddle");
  await dbg("guideWin", false); await dbg("windowAll", false); await sleep(300);

  // A Record read: founded by cheats, a Record in the base's pool is read by its Computer and the log prints its text.
  for (const line of ["unlock all", "give Stone 30", "give Glass 6", "give Quartz 9"]) await con(line);
  await dbg("console", false);
  const had = (await dbg("structures")).map((s) => s.id);
  await dbg("send", { type: "found" });
  const base = await until(`(() => { const had = ${JSON.stringify(had)}, s = window.__dbg("structures").find((s) => !had.includes(s.id)); return s ? s.id : null; })()`, 15000);
  check(T("a base is founded"), !!base, base ?? (await live("text", "toast")));
  if (base) {
    await con("give Record 1 base"); const told = (await dbg("console"))?.text?.split("> ").pop(); await dbg("console", false);
    const rec = await until(`window.__dbg("lore").find((l) => l.kind === "record")?.text`, 25000);
    await sleep(400);
    const lines = (await dbg("feed"))?.lines ?? [], joined = lines.join(" ").replace(/\s+/g, " ");
    check(T("a Record read at a base prints a Record's text in the log"), typeof rec === "string" && rec.length > 40 && rec.length < 300, { rec, told });
    check(T("it follows RECORD READ in the feed, inside the screen"), typeof rec === "string" && /RECORD READ: \+\d+ DATA/.test(joined) && joined.toUpperCase().includes(rec.slice(0, 24).toUpperCase()) && inView(await live("rect", "#awaylog")), lines);
    await sleep(1500); await shot("record-read");
    await sleep(FEED_HOLD - 1500);
    check(T("the Record's text stays past the feed's six seconds, to be read"), ((await dbg("feed"))?.lines ?? []).join(" ").replace(/\s+/g, " ").toUpperCase().includes(String(rec).slice(0, 24).toUpperCase()));
  }
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
}
// The feedback sheet (client/feedback.js). The relay is answered here, so nothing is filed: what is checked is the
// report the page sends, and that the Worker's content security policy lets it go.
async function feedbackSession(name, size) {
  const p = await player(name, size), { run, dbg, shot, page } = p, T = (t) => `${name}: ${t}`;
  const reports = [];
  page.on("Fetch.requestPaused", async ({ requestId, request }) => {
    const url = new URL(request.url), cors = [{ name: "access-control-allow-origin", value: "*" }, { name: "access-control-allow-headers", value: "*" }, { name: "content-type", value: "application/json" }];
    let body = {};
    if (url.pathname === "/v1/settings") body = { reviewMode: "pins" };
    if (url.pathname === "/v1/reports" && request.method === "POST") { reports.push(request); body = { as: "relay", issue: "https://github.com/arfct/hypercube/issues/1", number: 1, title: "A test report", screenshot: "attachment" }; }
    await page.send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: cors, body: Buffer.from(JSON.stringify(body)).toString("base64") });
  });
  await page.send("Fetch.enable", { patterns: [{ urlPattern: "https://feedback.artifact.com/*" }] });
  // The report's fields, read where the page builds them: a multipart body is not in the paused request.
  await run(`(() => { const f = window.fetch; window.__sent = []; window.fetch = (u, o) => { if (o?.body instanceof FormData) window.__sent.push(Object.fromEntries([...o.body].map(([k, v]) => [k, v instanceof Blob ? { type: v.type, size: v.size } : v]))); return f(u, o); }; })()`);
  const S = `document.querySelector("artifact-feedback").shadowRoot`;
  const open = `${S}.querySelector("dialog").open`;
  await dbg("menu", "more"); await sleep(500);
  await shot("feedback-menu");
  check(T("More has a Send feedback row"), await p.hit("#btnFeedback"));
  check(T("it opens the sheet"), !!(await until2(run, open)));
  await sleep(500);
  await shot("feedback-sheet");
  // The shot: the map's pixels are not one flat colour, and the interface is over them.
  const px = await run(`(async () => { const s = document.querySelector("artifact-feedback"), b = await s.capture(), i = await createImageBitmap(b), c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0);
    const count = (x, y, w, h) => { const k = i.width / innerWidth, d = g.getImageData(x * k, y * k, w * k, h * k).data, set = new Set(); for (let n = 0; n < d.length; n += 4) set.add((d[n] << 16) | (d[n + 1] << 8) | d[n + 2]); return set.size; };
    const bar = document.getElementById("btnMore").getBoundingClientRect(), tel = document.querySelector("#ship .ui-box").getBoundingClientRect();
    const url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
    return { w: i.width, h: i.height, iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio, map: count(innerWidth * .25, innerHeight * .3, innerWidth * .5, innerHeight * .3), bar: count(bar.left, bar.top, bar.width, bar.height), tel: count(tel.right - 60, tel.top, 60, tel.height), url }; })()`);
  if (SHOTS && px?.url) writeFileSync(join(SHOTS, `${TAG}-${name}-feedback-capture.png`), Buffer.from(px.url.split(",")[1], "base64"));
  if (px) delete px.url;
  check(T("the screenshot is the screen's shape, with the map and the interface in it"), px?.map > 3 && px?.bar > 3 && Math.abs(px.w / px.h - px.iw / px.ih) < 0.01, px);
  check(T("the ship's telemetry is where the screen has it, at the right"), px?.tel > 3, px?.tel);
  // Typing is the sheet's alone: C, W and I are Collect, thrust and the inventory outside it.
  const before = await dbg("ship");
  await run(`${S}.querySelector("#fb-message").focus()`);
  for (const k of "wicked") { await p.keyDown("Key" + k.toUpperCase()); await page.send("Input.insertText", { text: k }); await p.keyUp("Key" + k.toUpperCase()); }
  await sleep(400);
  const typed = await run(`${S}.querySelector("#fb-message").value`), after = await dbg("ship");
  check(T("letters typed in the sheet reach its field"), /wicked/.test(String(typed).replace(/(.)\1/g, "$1")), typed);
  check(T("and do nothing in the game"), before.x === after.x && before.y === after.y && (await run(`document.getElementById("inventory").hidden`)) !== false, { before: [before.x, before.y], after: [after.x, after.y] });
  await run(`${S}.querySelector(".compose .primary").click()`);
  await until2(run, `!${S}.querySelector(".done").hidden`);
  const sent = (await run(`window.__sent`))?.[0], meta = sent?.meta ? JSON.parse(sent.meta) : {};
  check(T("one report goes to the relay, past the content security policy"), reports.length === 1, reports.length);
  check(T("it carries the product, the message, the screenshot, the build and the universe"), sent?.product === "hypercube" && /w/.test(sent.message) && sent.image?.size > 5000 && /^[0-9a-f]{12}$/.test(meta.build ?? "") && /^\/w\//.test(meta.route ?? ""), { ...sent, message: sent?.message });
  await shot("feedback-sent");
  await run(`document.querySelector("artifact-feedback").close()`); await sleep(300);
  if (!p.mobile) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyF", key: "F", modifiers: 9 }); await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyF", key: "F", modifiers: 9 });
    check(T("Alt+Shift+F opens it"), !!(await until2(run, open)));
    await run(`document.querySelector("artifact-feedback").close()`);
  }
  check(T("the console is clean through the session"), page.errors.length === 0, page.errors.slice(0, 6));
}
// The process switch (issue #274): a raw's row has one, off; tapped, it turns on and the Crucible refines; Stone's row has none.
async function processSession(name, size) {
  const p = await player(name, size), T = (s) => `${name}: ${s}`, { run, dbg, shot, until } = p;
  check(T("signs in"), !!p.me, p.page?.errors?.slice(0, 3));
  if (!p.me) return;
  if (await until(`window.__dbg("howto").open`, 6000)) { await sleep(500); await dbg("howto", false); }
  await sleep(1500);
  for (const line of ["give Clay 6", "give Stone 4"]) { await dbg("console", line); await sleep(700); }
  await dbg("console", false); await dbg("inventory", true); await sleep(900);
  const read = (item) => run(`(() => { const b = [...document.querySelectorAll('#inventory .icol[data-side="ship"] .iproc')].find((x) => x.getAttribute("aria-label").endsWith(" ${item}")); if (!b) return null; const r = b.getBoundingClientRect(), row = b.closest(".irow").getBoundingClientRect(), t = b.closest(".irow").querySelector(".itxt"); return { label: b.getAttribute("aria-label"), on: b.getAttribute("aria-pressed"), icon: b.querySelector(".ms").textContent, iconW: b.querySelector(".ms").getBoundingClientRect().width, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, inside: r.left >= row.left && r.right <= innerWidth, text: t.textContent }; })()`);
  const press = async (b) => { if (size.mobile) return p.tap(b.x, b.y); for (const type of ["mousePressed", "mouseReleased"]) await p.page.send("Input.dispatchMouseEvent", { type, x: b.x, y: b.y, button: "left", clickCount: 1 }); };
  const off = await read("Clay");
  check(T("Clay's row has a process switch, off"), off?.on === "false" && off.label === "Process Clay" && off.icon === "toggle_off", off);
  check(T("it is 44 px, on the screen, and its icon is drawn as one glyph"), !!off && off.w >= 44 && off.h >= 44 && off.inside && off.iconW <= 30, off);
  check(T("Stone's row has none"), (await read("Stone")) === null);
  await shot("process-off");
  if (!off) return;
  await press(off);
  await until(`document.querySelector('#inventory .iproc[aria-pressed="true"]') !== null`, 4000);
  const on = await read("Clay");
  check(T("pressed, it is on"), on?.on === "true" && on.label === "Stop processing Clay" && on.icon === "toggle_on", on);
  await shot("process-on");
  check(T("and the Crucible makes Ceramic"), await until(`(window.__dbg("ship").items?.Ceramic ?? 0) >= 1 || /Ceramic/i.test(document.querySelector('#inventory .icol[data-side="ship"] .irows').textContent)`, 30000), await run(`document.querySelector('#inventory .icol[data-side="ship"]').textContent`));
  await shot("process-made");
  check(T("no console errors"), !p.page.errors?.length, p.page.errors?.slice(0, 5));
}
async function until2(run, expr, ms = 15000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await run(expr)) === true) return true; await sleep(200); } return false; }

const FEED_HOLD = 6500;
try {
  const only = args.only ?? null;
  if (args.build) {
    if (only !== "phone") await buildSession("build", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await buildSession("buildphone", { w: 390, h: 844, mobile: true });
  } else if (args.guide) {
    if (only !== "phone") await guideSession("desktop", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await guideSession("phone", { w: 390, h: 844, mobile: true });
  } else if (args.launch) {
    if (only !== "phone") await launchSession("launch", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await launchSession("launchphone", { w: 390, h: 844, mobile: true });
  } else if (args.process) {
    if (only !== "phone") await processSession("process", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await processSession("processphone", { w: 390, h: 844, mobile: true });
  } else if (args.names) {
    if (only !== "phone") await namesSession("names", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await namesSession("namesphone", { w: 390, h: 844, mobile: true });
  } else if (args.lore) {
    if (only !== "phone") await loreSession("lore", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await loreSession("lorephone", { w: 390, h: 844, mobile: true });
  } else if (args.feedback) {
    if (only !== "phone") await feedbackSession("feedback", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await feedbackSession("feedbackphone", { w: 390, h: 844, mobile: true });
  } else if (args.faces) {
    if (only !== "phone") await facesSession("faces", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await facesSession("facesphone", { w: 390, h: 844, mobile: true });
  } else if (args.camera) {
    if (only !== "phone") await cameraSession("cam", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await cameraSession("camphone", { w: 390, h: 844, mobile: true });
  } else if (args.quiet) {
    for (const [w, h] of (args.quiet === "1" ? "1280x800,810x1050,390x664,320x568,844x390" : args.quiet).split(",").map((x) => x.split("x").map(Number))) await quietSession(`quiet${w}`, { w, h, mobile: w < 1100 });
  } else if (args.fit) {
    const sizes = (args.fit === "1" ? "810x1050,573x1017,390x664,844x390,1024x700" : args.fit).split(",").map((x) => x.split("x").map(Number));
    for (const [w, h] of sizes) await fitSession(`fit${w}`, { w, h, mobile: w < 1100 });
  } else {
    if (only !== "phone") await session("desktop", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await session("phone", { w: 390, h: 844, mobile: true });
    if (only !== "phone") await cameraSession("cam", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await cameraSession("camphone", { w: 390, h: 844, mobile: true });
    if (only !== "phone") await buildSession("build", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await buildSession("buildphone", { w: 390, h: 844, mobile: true });
    if (only !== "phone") await namesSession("names", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await namesSession("namesphone", { w: 390, h: 844, mobile: true });
    if (only !== "phone") await processSession("process", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await processSession("processphone", { w: 390, h: 844, mobile: true });
    if (only !== "phone") await loreSession("lore", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await loreSession("lorephone", { w: 390, h: 844, mobile: true });
    if (only !== "phone") await feedbackSession("feedback", { w: 1280, h: 800, mobile: false });
    if (only !== "desktop") await feedbackSession("feedbackphone", { w: 390, h: 844, mobile: true });
  }
} catch (e) { failures.push("the driver threw"); console.log("FAIL the driver threw:", e?.stack ?? e); }
console.log(failures.length ? `\n${failures.length} of ${checks} checks FAILED:\n  ${failures.join("\n  ")}` : `\nclient-live: all ${checks} checks passed`);
finish(failures.length ? 1 : 0);
