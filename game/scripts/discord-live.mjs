// The Discord Activity (server/discord.ts, client/discord.js) against a local Worker and a stand-in for
// Discord (scripts/lib/discord-stand-in.mjs): the session route, the ticket on the socket and the account
// routes, who may frame the page; then, in headless Chrome, two players launched in one voice channel.
// Usage: npm run build && node scripts/discord-live.mjs [--no-browser] [--shots=<dir>]
// The browser half needs port 3333, the one local origin Discord's SDK accepts. Not covered: Discord itself.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startWorker, sparePort } from "./lib/worker.mjs";
import { startDiscord, vars, PLAYERS } from "./lib/discord-stand-in.mjs";

const WS = createRequire(import.meta.url)("ws");
const browser = !process.argv.includes("--no-browser"), SHOTS = process.argv.find((a) => a.startsWith("--shots="))?.slice(8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 30_000) => { const t0 = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v || Date.now() - t0 > ms) return v; await sleep(200); } };
let failures = 0;
const check = (name, ok, detail = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail === "" ? "" : `: ${String(detail).slice(0, 300)}`}`); };

const port = browser ? 3333 : await sparePort();
const discord = await startDiscord({ port });
const w = await startWorker({ vars: vars(port) });
let chrome = null;
try {
  discord.frame(w.origin);
  const session = async (code, instanceId) => { const r = await fetch(`${w.origin}/api/discord/session`, { method: "POST", headers: { "content-type": "application/json", origin: "https://harness.discordsays.com" }, body: JSON.stringify({ code, instanceId }) }); return { status: r.status, body: await r.json() }; };
  // Opens a socket as the Activity does, from Discord's proxy origin; says hello; answers with the ship's name, or the refusal's status.
  const play = (world, ticket) => new Promise((resolve) => {
    const s = new WS(`${w.origin.replace("http", "ws")}/parties/world/${world}${ticket ? `?ticket=${encodeURIComponent(ticket)}` : ""}`, { origin: "https://harness.discordsays.com" });
    let ships = [];
    const done = (v) => { clearTimeout(t); s.terminate(); resolve(v); }, t = setTimeout(() => done("timeout"), 20_000);
    s.on("open", () => s.send(JSON.stringify({ type: "hello", name: "" })));
    s.on("unexpected-response", (_q, r) => done(r.statusCode));
    s.on("error", () => {});
    let me = null;
    s.on("message", (raw) => { const m = JSON.parse(raw); if (m.state?.ships) ships = m.state.ships; if (m.type === "you") me = m.ship; const mine = me && ships.find((q) => q.id === me); if (mine) done(mine.name); });
  });

  // ---- the session ----
  const one = discord.launch("gc-1-2", [0, 1, 2]);
  const ada = await session(discord.code(0), one), grace = await session(discord.code(1), one);
  check("a player Discord vouches for gets a session", ada.status === 200 && ada.body.account?.handle === "ADA", JSON.stringify([ada.status, ada.body.error, ada.body.account?.handle]));
  check("the channel's world is a discord- name of at most 32 characters", /^discord-[0-9a-f]{24}$/.test(ada.body.world), ada.body.world);
  check("two players in one channel share a world", ada.body.world === grace.body.world);
  const later = await session(discord.code(0), discord.launch("gc-1-2", [0]));
  check("a later launch in the channel opens the same world and account", later.body.world === ada.body.world && later.body.account.user.id === ada.body.account.user.id);
  const elsewhere = await session(discord.code(0), discord.launch("gc-1-3", [0]));
  check("another channel is another world", elsewhere.status === 200 && elsewhere.body.world !== ada.body.world);
  const twin = await session(discord.code(2), one);
  check("a taken name gets a number", twin.body.account?.handle === "ADA 2", twin.body.account?.handle);
  check("a player the instance does not list is refused", (await session(discord.code(1), discord.launch("gc-1-2", [0]))).status === 403);
  check("a made-up code is refused", (await session("nope", one)).status === 401);
  check("a session needs an instance", (await session(discord.code(0), "")).status === 400);

  // ---- the ticket ----
  const { world, ticket } = ada.body;
  check("the ticket opens the channel's world as the player", (await play(world, ticket)) === "ADA");
  check("no ticket, no socket", (await play(world)) === 403);
  const [body, mac] = ticket.split("."), forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url")), userId: grace.body.account.user.id })).toString("base64url");
  check("an edited ticket is refused", (await play(world, `${forged}.${mac}`)) === 403);
  check("a ticket for another channel is refused", (await play(world, elsewhere.body.ticket)) === 403);
  check("a ticket does not open other worlds from Discord's origin", (await play("home", ticket)) === 403);
  const me = await fetch(`${w.origin}/api/me`, { headers: { "x-exo-ticket": ticket, origin: "https://harness.discordsays.com" } });
  check("the account routes take the ticket", me.status === 200 && (await me.json()).handle === "ADA");
  const forgedMe = await fetch(`${w.origin}/api/me`, { headers: { "x-exo-ticket": `${forged}.${mac}` } });
  check("and refuse an edited one", forgedMe.status === 401);

  // ---- the page ----
  const launchPage = await fetch(`${w.origin}/?frame_id=f&instance_id=${one}&platform=desktop`), html = await launchPage.text();
  check("Discord may frame a launch", /frame-ancestors https:\/\/discord\.com/.test(launchPage.headers.get("content-security-policy")) && !launchPage.headers.has("x-frame-options"));
  check("a launch's page loads no font from Google", !/href="https:\/\/fonts\.googleapis\.com\/css2/.test(html) && html.includes("/discord-fonts/css2?"));
  const plain = await fetch(`${w.origin}/w/home`);
  check("nothing may frame any other page", plain.headers.get("x-frame-options") === "DENY" && /frame-ancestors 'none'/.test(plain.headers.get("content-security-policy")));
  check("/ still goes to home in a browser", (await fetch(`${w.origin}/`, { redirect: "manual" })).status === 302);
  check("the font relay serves nothing else", (await fetch(`${w.origin}/discord-fonts/other`)).status === 404);

  if (browser) await inChrome();
} finally { chrome?.kill(); discord.stop(); await w.stop(); }
console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);

async function inChrome() {
  const bin = process.env.CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  if (!bin) throw new Error("no Chrome: set CHROME_PATH or pass --no-browser");
  const cdpPort = await sparePort();
  chrome = spawn(bin, ["--headless=new", `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "discord-live-"))}`, "--window-size=1600,900", "--disable-features=LocalNetworkAccessChecks", "--disable-site-isolation-trials", "about:blank"], { stdio: "ignore" });
  const target = await until(async () => (await (await fetch(`http://127.0.0.1:${cdpPort}/json`)).json()).find((t) => t.type === "page"));
  const ws = new WS(target.webSocketDebuggerUrl); await new Promise((r) => ws.on("open", r));
  let id = 0; const waiting = new Map(), contexts = new Map(), errors = [], hosts = new Set();
  ws.on("message", (raw) => {
    const m = JSON.parse(raw);
    if (m.id) { waiting.get(m.id)?.(m.result ?? m); waiting.delete(m.id); return; }
    if (m.method === "Runtime.executionContextCreated") contexts.set(m.params.context.id, m.params.context);
    if (m.method === "Runtime.executionContextDestroyed") contexts.delete(m.params.executionContextId);
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !m.params.entry.url?.startsWith(discord.origin)) errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ""}`);
    if (m.method === "Network.requestWillBeSent" && /^http/.test(m.params.request.url)) hosts.add(new URL(m.params.request.url).origin);
  });
  const cdp = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression, contextId) => { const r = await cdp("Runtime.evaluate", { expression, contextId, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result?.value; };
  const shot = async (name) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); const { data } = await cdp("Page.captureScreenshot"); writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, "base64")); };
  for (const d of ["Runtime", "Page", "Log", "Network"]) await cdp(`${d}.enable`);
  await cdp("Page.navigate", { url: discord.origin });
  const frame = async (i) => { for (const c of [...contexts.values()]) if (c.auxData?.isDefault && c.origin === w.origin && (await evaluate("location.search", c.id).catch(() => ""))?.includes(`frame_id=frame-${i}&`)) return c.id; return null; };
  const inFrame = async (i, expression) => evaluate(expression, await until(() => frame(i)));
  const shipText = (i) => inFrame(i, `document.getElementById("ship").textContent`);
  for (const i of [0, 1]) {
    const name = PLAYERS[i].global_name.toUpperCase();
    const seen = await until(async () => { const t = await shipText(i); return t.includes(name) ? t : null; });
    check(`${name} is flying in the Activity`, !!seen, seen ?? (await inFrame(i, `document.getElementById("discordStatus")?.textContent ?? document.getElementById("ship").textContent`).catch((e) => e.message)));
    check(`${name} sees no sign-in gate`, await inFrame(i, `document.getElementById("gate").hidden || getComputedStyle(document.getElementById("gate")).display === "none"`));
    check(`${name}'s icons are the icon font`, await until(() => inFrame(i, `[...document.fonts].some((f) => /Material Symbols/.test(f.family) && f.status === "loaded")`)));
  }
  await sleep(1500); await shot("two-players");
  await inFrame(0, `document.getElementById("btnSettings").click()`); await sleep(500);
  const rows = await inFrame(0, `["dlgWorldUrl","dlgWorldJoin","dlgWorldNew","dlgSignOut","dlgSignIn","dlgAgent","btnFeedback","dlgHandle"].filter((id) => document.getElementById(id).closest("[hidden]:not(#menu)") === null).join()`);
  check("Settings keeps the handle and drops links, sign-out, agents and feedback", rows === "dlgHandle", rows);
  await shot("settings");
  await inFrame(0, `document.getElementById("dlgClose").click()`);
  const bar = () => inFrame(1, `getComputedStyle(document.getElementById("bar")).visibility`);
  await evaluate("setLayout(1, 1)"); await sleep(300);
  check("picture-in-picture hides the controls", (await bar()) === "hidden"); await shot("small");
  await evaluate("setLayout(1, 0)"); await sleep(300);
  check("and full size brings them back", (await bar()) === "visible");
  const outside = [...hosts].filter((h) => h !== w.origin && h !== discord.origin);
  check("the page loads nothing Discord's proxy would block", outside.length === 0, outside.join());
  check("no console errors", errors.length === 0, errors.join(" | "));
}
