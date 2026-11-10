// The signed-in browser driver (plan 64, workstream E; the live tier): one headless Chrome against a running
// Worker, a new player at 1280 x 800 and another at 390 x 844 with touch (DPR 2), each in its own browser
// context and its own fresh world. Each signs in through the email-code gate, reaches a state message, reads
// the how-to, opens every sheet and menu, founds a base by console cheats, parks on its pad and drives off it,
// and the run fails on any console error, any view-record violation, a sheet outside the screen or, on the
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
// Chrome is CHROME_PATH, else the macOS app, else google-chrome / chromium on the PATH.
// Not covered here: sound as heard, frame rate on a real device, iOS Safari's safe areas.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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
  const applied = spawnSync("npx", ["wrangler", "d1", "migrations", "apply", "exo-space", "--local", "--persist-to", state], { cwd: GAME, env, encoding: "utf8" });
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
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  return { open: new Promise((r) => ws.addEventListener("open", r)), send, errors };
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
      if (Math.round(r.width) < min || Math.round(r.height) < min) out.push((e.id || e.className || e.tagName) + " " + Math.round(r.width) + "x" + Math.round(r.height));
    }
    return out;
  },
};`;

async function player(name, { w, h, mobile }) {
  const email = `live-${name}-${STAMP}@example.com`, handle = `${name === "phone" ? "PH" : "DT"}${STAMP}`.toUpperCase(), world = `live-${name}-${STAMP}`;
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
  return { name, mobile, w, h, page, run, dbg, live, shot, keyDown, keyUp, press, click, tap, swipe, hit, double, until, metrics, me, signedIn: !!gate, handle };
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
  const x = await live("rect", "#howto .hx");
  check(T("the how-to has a close button of 44 px"), !!x && x.w >= 44 && x.h >= 44, x);
  if (p.mobile) {
    check(T("the how-to names gestures, not keys"), /DOUBLE-TAP/.test(how.text) && /PINCH/.test(how.text) && !/WASD|SHIFT|\bESC\b|DOUBLE-CLICK/.test(how.text), how.text.slice(0, 80));
    await shot("howto");
    const s0 = await run(`document.querySelector("#howto .box")?.scrollTop ?? -1`);
    await p.swipe(p.w / 2, p.h * 0.7, p.h * 0.25); await sleep(500);
    const s1 = await run(`document.querySelector("#howto .box")?.scrollTop ?? -1`), sh = await run(`(() => { const b = document.querySelector("#howto .box"); return b ? [b.scrollHeight, b.clientHeight] : null; })()`);
    check(T("the how-to scrolls under a finger"), s0 === 0 && s1 > 0 && !!(await dbg("howto")).open, { from: s0, to: s1, size: sh });
    await run(`(() => { const b = document.querySelector("#howto .box"); if (b) b.scrollTop = b.scrollHeight; })()`); await shot("howto-end");
  } else {
    check(T("the how-to names the keys"), /WASD/.test(how.text) && /DOUBLE-CLICK/.test(how.text));
    await shot("howto");
  }
  await targets("with the how-to open");
  await p.hit("#howto .hx"); await sleep(300);
  check(T("the close button closes the how-to"), (await dbg("howto"))?.open === false);

  // The surface: the telemetry reads whole, the live regions and the canvas are named.
  await sleep(1500);
  const tel = await dbg("telemetry"), cat = await live("rect", "#catalog"), ship = await live("rect", "#ship");
  check(T("no telemetry line is cut"), !!tel && typeof tel === "object" && tel.catalog.longest <= tel.catalog.cols && tel.ship.longest <= tel.ship.cols, tel && tel.catalog ? { catalog: [tel.catalog.longest, tel.catalog.cols], ship: [tel.ship.longest, tel.ship.cols] } : tel);
  if (p.mobile) check(T("the two telemetry blocks stack"), !!cat && !!ship && ship.t >= cat.b - 1, { catalog: cat, ship });
  check(T("the toast and the log are live regions; the canvas is named"), await run(`document.getElementById("toast").getAttribute("aria-live") === "polite" && document.getElementById("awaylog").getAttribute("aria-live") === "polite" && document.getElementById("map").getAttribute("role") === "img" && /view/.test(document.getElementById("map").getAttribute("aria-label") ?? "")`));
  await violations("on the surface"); await targets("on the surface");
  await shot("surface");

  // Every menu and sheet: inside the screen, no violation, no small target.
  const panels = [
    ["autopilot menu", () => dbg("menu", "go"), "#goMenu", () => dbg("menu", null)],
    ["zoom menu", () => dbg("menu", "view"), "#viewMenu", () => dbg("menu", null)],
    ["more menu", () => dbg("menu", "more"), "#menu", () => dbg("menu", null)],
    ["inventory", () => dbg("inventory", true), "#inventory", () => dbg("inventory", false)],
    ["build window", () => dbg("window", true), "#buildWin", () => dbg("window", false)],
    ["settings", () => dbg("settings", true), "#settings .box", () => dbg("settings", false)],
    ["checklist", () => dbg("goals", "full"), "#goals", () => run(`document.getElementById("goalsText").click()`)],
  ];
  for (const [label, open, sel, close] of panels) {
    await open(); await sleep(700);
    check(T(`the ${label} is inside the screen`), await live("inside", sel), await live("rect", sel));
    await violations(`with the ${label} open`); await targets(`with the ${label} open`);
    if (label === "zoom menu") {
      const rows = await run(`[...document.querySelectorAll("#viewLevels .row")].map((r) => ({ level: r.dataset.level, grey: r.classList.contains("grey"), text: r.textContent }))`);
      const orbit = Array.isArray(rows) ? rows.find((r) => r.level === "planet") : null;
      check(T("the orbit row is greyed with NEEDS A SENSOR on it"), !!orbit && orbit.grey && /NEEDS A SENSOR/.test(orbit.text), orbit);
    }
    if (label === "build window") {
      // The text-size setting moves the build window's labels; nothing in it is under 11 px.
      const sizes = () => run(`(() => { const px = (e) => parseFloat(getComputedStyle(e).fontSize); const nm = document.querySelector("#buildWin .bw-row .nm"); return { scale: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--font-scale")), nm: nm ? px(nm) : null, least: Math.min(...[...document.querySelectorAll("#buildWin *")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.classList.contains("ms")).map(px)) }; })()`);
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
  const had = (await dbg("structures")).map((s) => s.id);
  await dbg("send", { type: "found" });
  const base = await until(`(() => { const had = ${JSON.stringify(had)}, s = window.__dbg("structures").find((s) => !had.includes(s.id)); return s ? s.id : null; })()`, 15000);
  check(T("a base is founded"), !!base, base ?? (await live("text", "toast")));
  if (base) {
    await con(`build 15 14 0 pad ${base}`); await dbg("console", false);
    await sleep(1200);
    await dbg("act", "dock");
    const parked = await until(`window.__dbg("ship").pad`, 20000);
    check(T("the ship parks on the pad"), !!parked, parked);
    await sleep(800); await violations("parked"); await shot("parked");
    await p.keyDown("KeyW"); await sleep(2500); await p.keyUp("KeyW");
    const off = await until(`(() => { const s = window.__dbg("ship"); return !s.pad && !!s.surface; })()`, 10000);
    check(T("the ship drives off the pad onto the surface"), !!off);
    await sleep(1000); await violations("after driving off");
  }

  // Feedback toasts: taking the stick with an order running; a frame the pool cannot pay for (desktop: a click on a cell).
  // The order is given as a player gives it: a double-click on the ground, a double-tap on the phone.
  // The surface view follows the ship, so the ground around the middle of the screen is the ground around it.
  const at = [p.w / 2, p.h * 0.47];
  {
    let ordered = null;
    // Escape hands the stick back (the drive off the pad took it); then open ground near the ship: the first
    // spot that is not a rock, a base or a refused cell.
    if (await dbg("pilotOn")) { await p.press("Escape"); await sleep(300); }
    for (const [dx, dy] of [[70, 100], [-70, 100], [100, -70], [-100, -70], [40, 140], [-40, -140]]) {
      await p.double(at[0] + dx, at[1] + dy);
      ordered = await until(`!!window.__dbg("orders")?.order`, 2500);
      if (ordered) break;
    }
    check(T(`a ${p.mobile ? "double-tap" : "double-click"} on the ground gives an order`), !!ordered, await live("text", "toast"));
    if (ordered) { await p.press("KeyW"); await sleep(500); check(T("taking the stick toasts ORDERS CANCELLED"), /ORDERS CANCELLED/.test(await live("text", "toast")), await live("text", "toast")); await p.press("Escape"); }
  }
  if (!p.mobile) {
    await con("take all"); await dbg("console", false);
    await dbg("edit", true); await sleep(1800);
    const n0 = (await dbg("shipPieces"))?.length ?? 0;
    for (const c of [[4, 3, 0], [3, 4, 0], [5, 4, 0], [4, 5, 0], [2, 2, 0], [6, 6, 0]]) { const at = await dbg("cellScreen", c); if (Array.isArray(at)) await p.click(at[0], at[1]); await sleep(300); if (((await dbg("shipPieces"))?.length ?? 0) > n0) break; }
    const told = await until(`/NEED \\d+ /.test(window.__live.text("toast")) && window.__live.text("toast")`, 6000);
    check(T("an unpaid frame toasts the shortfall and where the material comes from"), !!told && /\n/.test(told), told);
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
  await violations("at the end");
  check(T("the console is clean through the session"), p.page.errors.length === 0, p.page.errors.slice(0, 6));
  return p;
}

try {
  const only = args.only ?? null;
  if (only !== "phone") await session("desktop", { w: 1280, h: 800, mobile: false });
  if (only !== "desktop") await session("phone", { w: 390, h: 844, mobile: true });
} catch (e) { failures.push("the driver threw"); console.log("FAIL the driver threw:", e?.stack ?? e); }
console.log(failures.length ? `\n${failures.length} of ${checks} checks FAILED:\n  ${failures.join("\n  ")}` : `\nclient-live: all ${checks} checks passed`);
finish(failures.length ? 1 : 0);
