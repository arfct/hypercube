// The server's rules from the outside (plan 64, workstream B): starts the Worker locally with the
// dev code log, signs accounts in over HTTP and asserts each rule against it, as the evaluation's
// probes ran them. A second Worker runs with CONSOLE_CHEATS=off, to prove the switch, and takes
// the checks that use a limit up (registrations, sign-in codes), so a Worker shared with other
// live scripts keeps its budgets. A third holds a world grown past the size one stored value may be,
// and is restarted over the same storage to prove the world comes back (workstream C).
// Usage: npm run build && node scripts/server-live.mjs
//   With EXO_ORIGIN and EXO_WRANGLER_LOG set (scripts/run-tests.mjs sets them in the live tier),
//   the first Worker is that one and only the second is started here.
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync, readFileSync, openSync, closeSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { galaxy } from "../client/sim/index.js";
import { facesOf } from "../client/sim/faces.js";

const GAME = join(dirname(fileURLToPath(import.meta.url)), "..");
const WebSocket = createRequire(import.meta.url)("ws");
const WRANGLER = join(GAME, "node_modules", "wrangler", "bin", "wrangler.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000, every = 50) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await sleep(every); } };
let failures = 0;
const check = (name, cond, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail !== "" && detail !== undefined ? `: ${String(detail).slice(0, 300)}` : ""}`); };
const run = Date.now().toString(36);

// ---- a local Worker: wrangler dev on a spare port, its own state directory, secrets made up for the run ----
const sparePort = () => new Promise((resolve, reject) => { const s = createServer(); s.once("error", reject); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
// `again` is a Worker this function started and stopped: the new one takes its state directory, its
// secrets and its port, as a deploy restarts a Worker over the same storage.
async function startWorker(vars = {}, again = null) {
  if (!existsSync(join(GAME, "client", "dist"))) throw new Error("client/dist is missing: run `npm run build` first");
  const dir = again?.dir ?? mkdtempSync(join(tmpdir(), "exo-server-live-")), port = again?.port ?? (await sparePort()), inspector = await sparePort();
  const origin = `http://localhost:${port}`, adminSecret = again?.adminSecret ?? randomBytes(24).toString("hex"), envFile = join(dir, "dev.env"), log = join(dir, "wrangler.log"), state = join(dir, "state");
  if (!again) writeFileSync(envFile, Object.entries({ BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), ADMIN_SECRET: adminSecret, DEV_LOG_OTP: "1", PUBLIC_ORIGIN: origin, ...vars }).map(([k, v]) => `${k}=${v}\n`).join(""), { mode: 0o600 });
  const quiet = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" };
  execFileSync(process.execPath, [WRANGLER, "d1", "migrations", "apply", "exo-space", "--local", "--persist-to", state], { cwd: GAME, env: quiet, stdio: ["ignore", "pipe", "pipe"] });
  const fd = openSync(log, "a");
  const child = spawn(process.execPath, [WRANGLER, "dev", "--port", String(port), "--inspector-port", String(inspector), "--persist-to", state, "--env-file", envFile, "--show-interactive-dev-session=false"], { cwd: GAME, env: quiet, stdio: ["ignore", fd, fd], detached: true });
  closeSync(fd);
  let exited = null;
  child.once("exit", (code, signal) => { exited = signal ?? code; });
  const stop = async () => {
    if (exited !== null) return;
    try { process.kill(-child.pid, "SIGTERM"); } catch {}
    for (let i = 0; i < 50 && exited === null; i++) await sleep(100);
    if (exited === null) try { process.kill(-child.pid, "SIGKILL"); } catch {}
  };
  try {
    const up = await until(async () => { if (exited !== null) throw new Error(`wrangler dev exited (${exited})`); try { return (await fetch(`${origin}/api/config`, { signal: AbortSignal.timeout(5000) })).ok; } catch { return false; } }, 120_000, 500);
    if (!up) throw new Error(`wrangler dev did not answer ${origin}/api/config`);
    const res = await fetch(`${origin}/api/admin/migrate`, { method: "POST", headers: { authorization: `Bearer ${adminSecret}` } });
    if (!res.ok) throw new Error(`POST /api/admin/migrate answered ${res.status}`);
  } catch (e) {
    await stop();
    let tail = ""; try { tail = readFileSync(log, "utf8").split("\n").slice(-30).join("\n"); } catch {}
    throw new Error(`${e.message}\n--- last lines of ${log} ---\n${tail}`);
  }
  return { origin, log, adminSecret, stop, dir, port };
}

// ---- a client of one Worker: HTTP with a cookie jar per account, sockets, the OAuth flow ----
function clientOf(w) {
  const { origin } = w;
  const logText = () => { try { return readFileSync(w.log, "utf8"); } catch { return ""; } };
  const codeFor = (email) => until(() => { let code = ""; for (const m of logText().matchAll(/sign-in code for (\S+): (\d+)/g)) if (m[1].toLowerCase() === email) code = m[2]; return code; }, 10_000, 200);
  const raw = async (method, path, { body, headers = {}, cookie } = {}) => {
    const res = await fetch(origin + path, { method, redirect: "manual", headers: { ...(body !== undefined && typeof body !== "string" ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch {}
    return { status: res.status, data, text, headers: res.headers };
  };
  // An account signed in by its emailed code, as the page does it: every request names the game's Origin.
  async function account(name, handle) {
    const email = `${name}-${run}@example.com`, a = { email, cookie: "" };
    a.http = (method, path, body, headers = {}) => raw(method, path, { body, cookie: a.cookie, headers: { origin, ...headers } });
    a.form = (path, fields, headers = {}) => raw("POST", path, { body: new URLSearchParams(fields).toString(), cookie: a.cookie, headers: { origin, "content-type": "application/x-www-form-urlencoded", ...headers } });
    const sent = await a.http("POST", "/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
    if (sent.status !== 200) throw new Error(`send code: ${sent.status} ${sent.text.slice(0, 200)}`);
    const code = await codeFor(email);
    const s = await a.http("POST", "/api/auth/sign-in/email-otp", { email, otp: code });
    a.cookie = (s.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
    if (s.status !== 200 || !a.cookie.includes("better-auth")) throw new Error(`sign in ${email}: ${s.status}`);
    if (handle) { const h = await a.http("PUT", "/api/me/handle", { handle }); if (h.status !== 200) throw new Error(`handle ${handle}: ${h.status} ${h.text}`); a.handle = handle; }
    return a;
  }
  // A socket to a world. `origin: null` sends no Origin; the default is the game's own.
  function socket(world, { cookie, origin: from = origin, path } = {}) {
    const ws = new WebSocket(`${origin.replace("http", "ws")}${path ?? `/parties/world/${world}`}`, { headers: { ...(cookie ? { cookie } : {}), ...(from ? { origin: from } : {}) } });
    const c = { ws, syncs: 0, ticks: 0, state: null, you: null, errors: [], others: [], closed: null, refused: null };
    ws.on("message", (d) => {
      let m; try { m = JSON.parse(d.toString()); } catch { return; }
      if (m.type === "sync") { c.syncs++; c.state = m.state; }
      else if (m.type === "tick") { c.ticks++; c.state = m.state; }
      else if (m.type === "you") c.you = m.ship;
      else if (m.type === "error") c.errors.push(m.text);
      else c.others.push(m);
    });
    ws.on("unexpected-response", (_req, res) => { c.refused = res.statusCode; res.resume(); });
    ws.on("close", (code) => { c.closed = code; });
    ws.on("error", () => {});
    c.open = new Promise((r) => { ws.once("open", () => r(true)); ws.once("close", () => r(false)); ws.once("error", () => r(false)); ws.once("unexpected-response", () => r(false)); });
    c.send = (m) => { if (ws.readyState === 1) ws.send(typeof m === "string" ? m : JSON.stringify(m)); };
    c.close = () => { try { ws.close(); } catch {} };
    c.me = () => c.state?.ships?.find((s) => s.id === c.you);
    return c;
  }
  async function player(world, a) {
    const c = socket(world, { cookie: a.cookie });
    await c.open; c.send({ type: "hello" });
    await until(() => c.you && c.ticks > 0, 15_000);
    return c;
  }
  let rpcId = 0;
  const rpc = async (method, params, token) => raw("POST", "/mcp", { body: { jsonrpc: "2.0", id: ++rpcId, method, params }, headers: { accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const tool = async (token, name, args) => { const r = await rpc("tools/call", { name, arguments: args }, token); return { status: r.status, ...(r.data?.result ?? {}), rpcError: r.data?.error, text: r.data?.result?.content?.[0]?.text ?? "" }; };
  const b64url = (buf) => Buffer.from(buf).toString("base64url");
  const redirect = "http://127.0.0.1:33418/callback";
  const register = (name = "server-live") => raw("POST", "/oauth/register", { body: { client_name: name, redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], token_endpoint_auth_method: "none" } });
  // The authorization-code flow for a signed-in account, to the code; `exchange` trades it for tokens.
  async function authorize(a, clientId) {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32))), challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state: "st", resource: `${origin}/mcp` });
    const page = await a.http("GET", `/oauth/authorize?${q}`);
    const csrf = /name="csrf" value="([^"]+)"/.exec(page.text ?? "")?.[1]?.replace(/&amp;/g, "&");
    const allowed = await a.form("/oauth/authorize", { csrf, decision: "allow" });
    const code = new URL(allowed.headers.get("location") ?? "http://x/").searchParams.get("code");
    return { code, verifier, clientId };
  }
  const token = (fields) => raw("POST", "/oauth/token", { body: new URLSearchParams(fields).toString(), headers: { "content-type": "application/x-www-form-urlencoded" } });
  const exchange = (g, verifier = g.verifier) => token({ grant_type: "authorization_code", code: g.code, code_verifier: verifier, client_id: g.clientId, redirect_uri: redirect, resource: `${origin}/mcp` });
  return { origin, logText, raw, account, socket, player, rpc, tool, register, authorize, exchange, token };
}

// ================= the first Worker: the committed configuration =================
const shared = process.env.EXO_ORIGIN && process.env.EXO_WRANGLER_LOG ? { origin: process.env.EXO_ORIGIN, log: process.env.EXO_WRANGLER_LOG, adminSecret: process.env.EXO_ADMIN_SECRET ?? "", stop: async () => {} } : null;
const workers = [];
const stopAll = async () => { for (const w of workers) await w.stop(); };
process.on("SIGINT", () => { void stopAll().then(() => process.exit(130)); });

async function main() {
  const w1 = shared ?? (await startWorker());
  workers.push(w1);
  console.log(`first Worker at ${w1.origin}${shared ? " (the live tier's)" : ""}, log ${w1.log}`);
  const c = clientOf(w1), { origin } = c;
  const alice = await c.account("alice", `AL${run.slice(-5)}`.toUpperCase()), bob = await c.account("bob", `BO${run.slice(-5)}`.toUpperCase());
  const world = `live-${run}`;

  // ---- rule 1: no session, no world ----
  {
    const cold = `cold-${run}`, g = c.socket(cold);
    check("a socket with no session connects (the sign-in gate draws behind itself)", await g.open);
    await until(() => g.syncs > 0, 5000);
    check("it is sent the backdrop once: the generated world, with no ship and no surface", g.syncs === 1 && g.state?.ships?.length === 0 && Object.keys(g.state?.surfaces ?? {}).length === 0 && Object.keys(g.state?.sectors ?? {}).length > 0, `${g.syncs} sync, ${g.state?.ships?.length} ships`);
    g.send({ type: "hello", name: "GUEST" });
    for (const m of [{ type: "order", kind: "go", target: "home" }, { type: "pilot", on: true, turn: 1, thrust: 1 }, { type: "say", text: "hi" }, { type: "console", line: "give Iron 5" }, { type: "found" }]) g.send(m);
    await sleep(4000);
    check("hello without a session is refused, and joins no ship", g.errors.includes("SIGN IN TO PLAY") && !g.you, g.errors.join(" | "));
    check("it receives no state stream: no tick in 4 s", g.ticks === 0 && g.syncs === 1, `${g.ticks} ticks`);
    g.send({ type: "ping", c: 7 });
    check("a ping is still answered", await until(() => g.others.some((m) => m.type === "pong" && m.c === 7), 3000));
    const log = c.logText();
    check("the world it named was never loaded and never ticked", !log.includes(`[${cold}]`), log.split("\n").filter((l) => l.includes(`[${cold}]`))[0]);
    g.close();
  }
  const a = await c.player(world, alice);
  check("a signed-in player joins a ship and receives the state stream", !!a.you && a.ticks > 0 && a.me()?.name === alice.handle, `${a.ticks} ticks, ${a.me()?.name}`);
  check("and that world was loaded and ticks (the log's positive control)", c.logText().includes(`[${world}] ticking`));
  {
    const g = c.socket(world);
    await g.open; await until(() => g.syncs > 0, 5000);
    await sleep(2500);
    check("a socket with no session on a ticking world sees no ship and no stream", g.syncs === 1 && g.ticks === 0 && g.state?.ships?.length === 0 && g.state?.t === 0, `${g.ticks} ticks, t=${g.state?.t}`);
    g.close();
    const nohandle = await c.account("nohandle"), n = c.socket(world, { cookie: nohandle.cookie });
    await n.open; n.send({ type: "hello" });
    await sleep(2000);
    check("a session with no handle has no ship: it is asked for one and gets no stream", n.errors.includes("CHOOSE A HANDLE IN SETTINGS") && n.ticks === 0 && n.state?.ships?.length === 0, n.errors.join(" | "));
    n.close();
  }

  // ---- rule 2: the world's name, on every route ----
  {
    const long = "x".repeat(40);
    for (const [label, path] of [["40 characters", `/parties/world/${long}`], ["a dot", "/parties/world/has.dot"], ["an encoded slash", "/parties/world/a%2Fb"], ["a space", "/parties/world/a%20b"], ["a bad escape", "/parties/world/%E0%A4%A"], ["another party", "/parties/other/home"], ["a deeper path", "/parties/world/home/extra"]]) {
      const s = c.socket("", { path, cookie: alice.cookie });
      const opened = await s.open;
      check(`the socket route refuses a world name with ${label}`, !opened && s.refused === 404, `${opened ? "opened" : s.refused}`);
      s.close();
    }
    check("the page route refuses the same names", (await c.raw("GET", `/w/${long}`)).status === 404 && (await c.raw("GET", "/w/has.dot")).status === 404 && (await c.raw("GET", `/w/${world}`)).status === 200);
    check("a plain GET to the socket route is refused, and loads no world", (await c.raw("GET", `/parties/world/${world}`)).status === 426);
  }

  // ---- rule 8: the Origin, and the pages' headers ----
  {
    const evil = c.socket(world, { cookie: alice.cookie, origin: "https://evil.example" });
    check("a socket from another Origin is refused, session or not", !(await evil.open) && evil.refused === 403, evil.refused);
    const none = c.socket(world, { cookie: alice.cookie, origin: null });
    check("a socket with no Origin is refused", !(await none.open) && none.refused === 403, none.refused);
    const put = await alice.http("PUT", "/api/me/settings", { damping: true }, { origin: "https://evil.example" });
    check("PUT /api/me/settings from another Origin is refused", put.status === 403, put.status);
    const bare = await c.raw("PUT", "/api/me/settings", { body: { damping: true }, cookie: alice.cookie });
    check("and with no Origin", bare.status === 403, bare.status);
    check("PUT /api/me/handle and DELETE /api/me/agents/x from another Origin are refused", (await alice.http("PUT", "/api/me/handle", { handle: "EVIL" }, { origin: "https://evil.example" })).status === 403 && (await alice.http("DELETE", "/api/me/agents/x", undefined, { origin: "https://evil.example" })).status === 403);
    check("GET /api/me from another Origin is refused; from the game's it answers", (await alice.http("GET", "/api/me", undefined, { origin: "https://evil.example" })).status === 403 && (await alice.http("GET", "/api/me")).data?.handle === alice.handle);
    check("the game's own Origin may change a setting", (await alice.http("PUT", "/api/me/settings", { damping: true })).status === 200);
    for (const path of [`/w/${world}`, "/dist/main.js", "/index.html"]) {
      const r = await c.raw("GET", path), h = r.headers, csp = h.get("content-security-policy") ?? "";
      check(`${path} carries a content security policy, nosniff, a referrer policy and a frame rule`, r.status < 400 && /default-src 'self'/.test(csp) && /frame-ancestors 'none'/.test(csp) && /script-src 'self'(?!.*'unsafe-inline'.*;.*style-src)/.test(csp) && h.get("x-content-type-options") === "nosniff" && !!h.get("referrer-policy") && h.get("x-frame-options") === "DENY", `${r.status} ${csp.slice(0, 80)}`);
    }
  }

  // ---- rule 3: size and shape, and the next valid message works ----
  {
    const before = a.errors.length, name = a.me()?.name;
    a.send(JSON.stringify({ type: "say", text: "y".repeat(900_000) }));
    a.send("null"); a.send("[1,2]"); a.send("{not json"); a.send(JSON.stringify({ type: "nope" }));
    // The evaluation's nine: an object where the sim reads a string or a number.
    const nine = [{ type: "sample", x: {}, y: 0 }, { type: "figure", field: {} }, { type: "pilot", on: true, thrust: { valueOf: 1 } }, { type: "remove", structure: {}, id: "a" }, { type: "mode", mode: { toString: 1 } }, { type: "standing", drone: {}, order: [] }, { type: "clear", x: [], y: [] }, { type: "recolor", structure: "s", id: "x", color: {} }, { type: "trade", row: {} }];
    for (const m of nine) a.send(m);
    await until(() => a.errors.length - before >= 14, 5000);
    const got = a.errors.slice(before);
    check("an oversized frame, four malformed ones and nine wrong-typed messages are each answered BAD MESSAGE", got.length === 14 && got.every((e) => e === "BAD MESSAGE"), `${got.length}: ${[...new Set(got)].join(" | ")}`);
    check("the socket stays open and the ship is unchanged", a.closed === null && a.me()?.name === name);
    const ticks = a.ticks;
    a.send({ type: "ping", c: 42 });
    a.send({ type: "mode", mode: "drive" });
    check("the next valid message works, and the stream goes on", await until(() => a.others.some((m) => m.type === "pong" && m.c === 42) && a.ticks > ticks + 3, 5000));
    check("the handler threw nothing", !/Uncaught|message handler/.test(c.logText().split("\n").filter((l) => !l.includes("wrangler")).join("\n")), c.logText().split("\n").find((l) => /Uncaught|message handler/.test(l)));
  }

  // ---- rule 4: the budget, hello once, the caps ----
  {
    const b = await c.player(world, bob);
    check("a second player joins", !!b.you && b.state?.ships?.length >= 2);
    const before = b.errors.length;
    for (let i = 0; i < 600; i++) b.send({ type: "ping", c: 1000 + i });
    await sleep(1500);
    const pongs = b.others.filter((m) => m.type === "pong" && m.c >= 1000).length, told = b.errors.slice(before).filter((e) => e.startsWith("TOO MANY MESSAGES")).length;
    check("600 messages at once: the budget's worth are handled, the rest dropped and the socket told", pongs >= 100 && pongs <= 260 && told >= 1 && told <= 3 && b.closed === null, `${pongs} answered, told ${told}`);
    await sleep(2500);
    b.send({ type: "ping", c: 9999 });
    check("the budget recovers: a message two seconds later is answered", await until(() => b.others.some((m) => m.type === "pong" && m.c === 9999), 3000));
    const ticksA = a.ticks;
    await sleep(1000);
    const rate = a.ticks - ticksA;
    const yous = () => b.others.length + (b.you ? 1 : 0), syncsBefore = b.syncs;
    void yous;
    for (let i = 0; i < 100; i++) b.send({ type: "hello" });
    await sleep(1200);
    const t2 = a.ticks; await sleep(1000);
    check("hello repeated 100 times joins once and does not multiply the broadcast", b.syncs === syncsBefore && a.state.ships.filter((s) => s.name === bob.handle).length === 1 && a.ticks - t2 <= rate + 4, `${rate} then ${a.ticks - t2} ticks a second`);
    // one account's sockets
    const tabs = [];
    for (let i = 0; i < 4; i++) { const t = c.socket(world, { cookie: bob.cookie }); await t.open; tabs.push(t); }
    await sleep(800);
    check("an account's fifth socket closes its oldest", b.closed === 4002 && tabs.every((t) => t.closed === null), `${b.closed}`);
    for (const t of tabs) t.close();
    // the gate's cap, on a world nobody plays
    const gates = [], capWorld = `cap-${run}`;
    for (let i = 0; i < 34; i++) { const g = c.socket(capWorld); gates.push(g); }
    await Promise.all(gates.map((g) => g.open));
    await sleep(1500);
    const shut = gates.filter((g) => g.refused === 503).length, held = gates.filter((g) => g.syncs === 1 && g.closed === null).length;
    check("a world's sockets without a session are capped, and none of them loads it", shut === 2 && held === 32 && !c.logText().includes(`[${capWorld}]`), `${shut} of 34 refused, ${held} held`);
    // A browser hides a refused upgrade's status, so the client asks by GET after a socket that never opened.
    const fullGet = await c.raw("GET", `/parties/world/${capWorld}`), playerGet = await c.raw("GET", `/parties/world/${capWorld}`, { cookie: bob.cookie });
    const emptyGet = await c.raw("GET", `/parties/world/empty-${run}`), postGet = await c.raw("POST", `/parties/world/${capWorld}`, { body: "{}" });
    const foreignGet = await c.raw("GET", `/parties/world/${capWorld}`, { headers: { origin: "https://example.com" } });
    check("a plain GET of a full world answers 503 to the side that is full, and 426 otherwise", fullGet.status === 503 && fullGet.text === "WORLD FULL" && playerGet.status === 426 && emptyGet.status === 426 && postGet.status === 426 && foreignGet.status === 403, `gate ${fullGet.status}, player ${playerGet.status}, empty world ${emptyGet.status}, POST ${postGet.status}, another Origin ${foreignGet.status}`);
    check("and the GET loads no world", !c.logText().includes(`[${capWorld}]`) && !c.logText().includes(`[empty-${run}]`));
    const p = await c.player(capWorld, bob);
    check("a player still gets in past a full gate", !!p.you && p.ticks > 0);
    p.close();
    for (const g of gates) g.close();
  }

  // ---- rule 9: a handle may not read as an agent ship's name ----
  {
    const carol = await c.account("carol");
    const r = await carol.http("PUT", "/api/me/handle", { handle: `${bob.handle}-AI` });
    check("a handle ending in -AI is refused", r.status === 400 && /-AI/.test(r.data?.error ?? ""), `${r.status} ${r.data?.error}`);
    check("in either case, and an ordinary one is taken", (await carol.http("PUT", "/api/me/handle", { handle: "x-ai" })).status === 400 && (await carol.http("PUT", "/api/me/handle", { handle: `CA${run.slice(-5)}` })).status === 200);
  }

  // ---- rules 5 and 6 on the agent's side: /mcp and the OAuth flow ----
  {
    const bare = await c.rpc("tools/list", {});
    check("/mcp without a token is refused with 401 and a challenge", bare.status === 401 && /resource_metadata=/.test(bare.headers.get("www-authenticate") ?? ""), bare.status);
    check("/mcp with a made-up token is refused", (await c.rpc("tools/list", {}, "exo_at_" + "0".repeat(40))).status === 401);
    const reg = await c.register();
    check("a client registers", reg.status === 201 && reg.data?.client_id?.startsWith("dyn_"), reg.status);
    const clientId = reg.data.client_id;
    const g1 = await c.authorize(alice, clientId);
    const wrong = await c.exchange(g1, "x".repeat(43));
    check("a wrong code verifier is refused", !!g1.code && wrong.status === 400 && wrong.data?.error === "invalid_grant", wrong.data?.error);
    const g2 = await c.authorize(alice, clientId), tok = await c.exchange(g2);
    check("authorize, consent and the code for tokens", tok.status === 200 && tok.data?.access_token?.startsWith("exo_at_") && tok.data?.refresh_token?.startsWith("exo_rt_"), tok.status);
    check("a used code is refused", (await c.exchange(g2)).status === 400);
    const look = await c.tool(tok.data.access_token, "look", { world });
    check("the access token plays: look answers as the agent ship", !look.isError && look.structuredContent?.ship?.name === `${alice.handle}-AI`, look.text.slice(0, 80));
    const rot = await c.token({ grant_type: "refresh_token", refresh_token: tok.data.refresh_token, client_id: clientId });
    check("a refresh rotates both tokens", rot.status === 200 && rot.data?.refresh_token && rot.data.refresh_token !== tok.data.refresh_token && rot.data.access_token !== tok.data.access_token, rot.status);
    check("the new access token works", !(await c.tool(rot.data.access_token, "look", { world })).isError);
    const replay = await c.token({ grant_type: "refresh_token", refresh_token: tok.data.refresh_token, client_id: clientId });
    check("the old refresh token replayed is refused", replay.status === 400 && replay.data?.error === "invalid_grant", replay.status);
    const after = await c.rpc("tools/list", {}, rot.data.access_token);
    const again = await c.token({ grant_type: "refresh_token", refresh_token: rot.data.refresh_token, client_id: clientId });
    check("and the replay revokes the grant: the tokens issued since are dead", after.status === 401 && again.status === 400, `${after.status} ${again.status}`);

    // malformed tool calls (rule 3, through the agent's door)
    const g3 = await c.authorize(alice, clientId), t3 = (await c.exchange(g3)).data, key = t3.access_token;
    const shapes = [["a nested argument", { world, target: { a: 1 } }], ["an array argument", { world, n: [1, 2] }], ["a 5,000-character string", { world, text: "x".repeat(5000) }], ["arguments that are a string", "boom"], ["arguments that are an array", [1]]];
    const answers = [];
    for (const [, args] of shapes) { const r = await c.tool(key, "say", args); answers.push(`${r.status}:${r.isError ? r.text : r.rpcError ? "rpc" : "ok"}`); }
    check("tool arguments that are not flat are answered BAD MESSAGE", answers.every((x) => x === "200:BAD MESSAGE"), answers.join(" "));
    const big = await c.raw("POST", "/mcp", { body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "say", arguments: { world, text: "x".repeat(200_000) } } }), headers: { "content-type": "application/json", authorization: `Bearer ${key}` } });
    check("a body over the size limit is refused before it is read", big.status === 413, big.status);
    check("params that are not an object are refused", (await c.raw("POST", "/mcp", { body: { jsonrpc: "2.0", id: 2, method: "tools/call", params: "x" }, headers: { authorization: `Bearer ${key}` } })).status === 400);
    check("a tool on a badly named world is refused", (await c.tool(key, "look", { world: "x".repeat(40) })).text === "NO SUCH WORLD" && (await c.tool(key, "look", { world: "a/b" })).text === "NO SUCH WORLD");
    check("the agent still plays after them", !(await c.tool(key, "look", { world })).isError && !/\[agent\].*threw/.test(c.logText()));
    // the committed configuration leaves the console on (the owner's decision, plan 64): only the off switch is proved, below
    const st = await c.tool(key, "console", { world, line: "status" });
    check("with the committed configuration the console reports cheats on", /CHEATS ON/.test(st.text), st.text.split("\n").find((l) => /CHEATS/.test(l)));
    globalThis.liveAgent = { key, clientId };
  }

  // ---- cheats are on while the game is in development, so each one that runs is told (decision 1) ----
  {
    const { key } = globalThis.liveAgent;
    const b = await c.player(world, bob);
    const cheats = (p) => p.others.filter((m) => m.type === "cheat"), consoles = (p) => p.others.filter((m) => m.type === "console");
    const line = async (p, text) => { const n = consoles(p).length; p.send({ type: "console", line: text }); await until(() => consoles(p).length > n, 4000); return consoles(p).at(-1); };
    const events = () => c.logText().split("\n").map((l) => { const i = l.indexOf('{"evt":"cheat"'); if (i < 0) return null; try { return JSON.parse(l.slice(i)); } catch { return null; } }).filter((e) => e && e.world === world);
    const text = `${alice.handle} USED CHEAT: GIVE STONE 10`;
    const gave = await line(a, "give Stone 10");
    await until(() => cheats(b).length > 0 && b.state?.log?.includes(text), 4000);
    check("a player's cheat runs", gave?.ok === true, gave?.lines?.join(" "));
    check("the other player is sent the line at once: who ran it and the command", cheats(b).length === 1 && cheats(b)[0].text === text && cheats(b)[0].by === alice.handle, JSON.stringify(cheats(b)));
    check("and it is in the world's log for both", b.state.log.includes(text) && (await until(() => a.state.log.includes(text), 3000)), b.state.log.at(-1));
    check("the one who ran it is not sent it again as a toast", cheats(a).length === 0, JSON.stringify(cheats(a)));
    check("the server logs it as one JSON line", events().length === 1 && events()[0].by === alice.handle && events()[0].agent === false && events()[0].line === text, JSON.stringify(events()));
    // What did not run is not told: a refused cheat, and a command that is no cheat.
    const bad = await line(a, "give unobtainium 3"), st = await line(a, "status");
    await sleep(600);
    check("a refused cheat and a command that is no cheat are not told", bad?.ok === false && st?.ok === true && cheats(b).length === 1 && events().length === 1, `${cheats(b).length} messages, ${events().length} log lines`);
    // A cheat that runs and finds nothing to change is still told.
    const fixed = await line(b, "fix"), fixText = `${bob.handle} USED CHEAT: FIX`;
    await until(() => cheats(a).some((m) => m.text === fixText), 3000);
    check("a cheat with nothing to change is told too, to the other player and not to its own", fixed?.ok === true && cheats(a).length === 1 && cheats(a)[0].text === fixText && cheats(b).length === 1, JSON.stringify(cheats(a)));
    // An agent's cheat, through its console tool: both players are told, by the agent ship's name.
    const viaAgent = await c.tool(key, "console", { world, line: "give Stone 3" }), agentText = `${alice.handle}-AI USED CHEAT: GIVE STONE 3`;
    await until(() => cheats(a).some((m) => m.text === agentText) && cheats(b).some((m) => m.text === agentText), 4000);
    check("an agent's cheat through the console tool runs", !viaAgent.isError, viaAgent.text.slice(0, 80));
    check("and every player in the world is told, by the agent ship's name", cheats(a).filter((m) => m.text === agentText).length === 1 && cheats(b).filter((m) => m.text === agentText).length === 1 && cheats(b).at(-1).by === `${alice.handle}-AI`, JSON.stringify(cheats(b).at(-1)));
    check("it is in the world's log, and the server's as an agent's", (await until(() => b.state.log.includes(agentText), 3000)) && events().some((e) => e.agent === true && e.line === agentText && e.by === `${alice.handle}-AI`), JSON.stringify(events().at(-1)));
    const notCheat = await c.tool(key, "console", { world, line: "status" });
    await sleep(500);
    check("an agent's command that is no cheat is not told", !notCheat.isError && events().length === 3 && cheats(b).length === 2, `${events().length} log lines`);
    // A socket with no ship (the sign-in gate's) is sent nothing.
    const gate = c.socket(world);
    await gate.open; await until(() => gate.syncs > 0, 3000);
    await line(a, "give Stone 1");
    await until(() => cheats(b).length === 3, 3000);
    check("a socket with no session is not sent the line", cheats(b).length === 3 && gate.others.length === 0 && gate.ticks === 0, JSON.stringify(gate.others));
    gate.close(); b.close();
  }

  // ---- rule 5: the agent's budget is its account's, across worlds ----
  {
    const { key } = globalThis.liveAgent;
    const texts = [];
    for (let i = 0; i < 10; i++) texts.push((await c.tool(key, "look", { world: `aw${i}-${run}` })).text);
    const refusedAt = texts.findIndex((t) => t.startsWith("TOO MANY WORLDS"));
    check("an agent may wake a few worlds an hour, and the next is refused", refusedAt === 7 && texts.slice(7).every((t) => t.startsWith("TOO MANY WORLDS")), `first refusal at call ${refusedAt + 1}: ${texts[refusedAt]?.slice(0, 50)}`);
    check("a world it already plays is still open to it", !(await c.tool(key, "look", { world })).isError);
    let limited = "", calls = 0;
    for (let i = 0; i < 120 && !limited; i++) { const r = await c.tool(key, "away_log", { world: i % 2 ? world : `aw0-${run}` }); calls++; if (r.text.startsWith("RATE LIMITED")) limited = r.text; }
    check("calls spread over two worlds draw on one budget: refused inside 120", !!limited && calls <= 100, `${calls} calls: ${limited}`);
  }

  // ---- rule 7: a session that ends closes its sockets ----
  {
    const dave = await c.account("dave", `DA${run.slice(-5)}`.toUpperCase()), d = await c.player(world, dave);
    check("a player about to sign out is in", !!d.you && d.closed === null);
    const out = await dave.http("POST", "/api/auth/sign-out", {});
    const t0 = Date.now();
    await until(() => d.closed !== null, 45_000, 250);
    check("signing out closes the session's socket", out.status === 200 && d.closed === 4001, `${d.closed} after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const back = c.socket(world, { cookie: dave.cookie });
    await back.open; back.send({ type: "hello" });
    await sleep(1500);
    check("and its cookie joins no ship after that", !back.you && back.ticks === 0 && back.errors.includes("SIGN IN TO PLAY"), back.errors.join(" | "));
    back.close();
    check("the other players stayed", a.closed === null);
  }

  // ---- rules 10 to 12 as far as the outside shows them ----
  {
    const t0 = a.state.t, w0 = Date.now();
    await sleep(10_000);
    const dt = a.state.t - t0, wall = (Date.now() - w0) / 1000;
    check("the world's clock keeps wall-clock time while it ticks (within 3%)", Math.abs(dt - wall) / wall < 0.03, `${dt.toFixed(2)} s of world in ${wall.toFixed(2)} s`);
    a.close();
    // A world of its own, with no agent's lease to keep it ticking after the player leaves.
    const quiet = `quiet-${run}`, q = await c.player(quiet, bob);
    q.send("{"); q.send({ type: "mode", mode: "drive" });
    await sleep(1500);
    q.close();
    await until(() => c.logText().includes(`[${quiet}] stored at`), 8000, 200);
    const log = c.logText(), line = log.split("\n").map((l) => { const i = l.indexOf('{"evt":"world"'); if (i < 0) return null; try { return JSON.parse(l.slice(i)); } catch { return null; } }).filter((l) => l && l.world === quiet).at(-1);
    check("when the last player leaves the world is stored and stops", log.includes(`[${quiet}] stored at`) && log.includes(`[${quiet}] ticking`));
    check("the world's log line: stored bytes, connections, slowest tick, messages, cheats, saves failed", line && line.cheats === 0 && line.stored_bytes > 1000 && typeof line.connections === "number" && line.slowest_tick_ms > 0 && line.messages > 0 && line.refused > 0 && line.saves_failed === 0, JSON.stringify(line));
    if (w1.adminSecret) {
      const r = await c.raw("POST", "/api/admin/cleanup", { headers: { authorization: `Bearer ${w1.adminSecret}` } });
      check("the cleanup runs and reports what it deleted", r.status === 200 && ["verification", "session", "rate_limit", "oauth_code", "oauth_token", "oauth_refresh_token", "oauth_client"].every((k) => typeof r.data?.[k] === "number" && r.data[k] >= 0), r.text);
      check("and is refused without the admin secret", (await c.raw("POST", "/api/admin/cleanup")).status === 403);
    }
  }

  // ================= the second Worker: CONSOLE_CHEATS=off, and the limits used up =================
  const w2 = await startWorker({ CONSOLE_CHEATS: "off" });
  workers.push(w2);
  console.log(`second Worker at ${w2.origin} with CONSOLE_CHEATS=off, log ${w2.log}`);
  const c2 = clientOf(w2), eve = await c2.account("eve", `EV${run.slice(-5)}`.toUpperCase()), world2 = `off-${run}`;
  {
    const e = await c2.player(world2, eve);
    const cargo = () => JSON.stringify(e.me()?.items ?? {}), place = () => { const s = e.me(); return `${s?.surface}:${Math.round(s?.x)}:${Math.round(s?.y)}`; };
    const beforeCargo = cargo(), beforePlace = place(), t0 = e.state.t;
    const cheats = ["tp home", "give Iron 5", "take all", "unlock all", "fix", "unstuck", "time 1h"];
    const line = async (text) => { const n = e.others.filter((m) => m.type === "console").length; e.send({ type: "console", line: text }); await until(() => e.others.filter((m) => m.type === "console").length > n, 4000); return e.others.filter((m) => m.type === "console").at(-1); };
    const refusedAll = [];
    for (const ch of cheats) { const r = await line(ch); refusedAll.push(r && r.ok === false && r.lines.join(" ").includes("CHEATS ARE OFF") ? "" : `${ch}: ${r?.lines?.join(" ")}`); }
    check(`with CONSOLE_CHEATS=off each cheat is refused on the socket (${cheats.length})`, refusedAll.every((x) => x === ""), refusedAll.filter(Boolean).join(" | "));
    const st = await line("status");
    await sleep(400);
    check("status reports cheats off, and nothing changed: cargo, place, clock", st?.ok && st.lines.some((l) => /CHEATS OFF/.test(l)) && cargo() === beforeCargo && place() === beforePlace && e.state.t - t0 < 60, `${cargo()} ${place()} +${(e.state.t - t0).toFixed(1)} s`);
    const reg = await c2.register(), g = await c2.authorize(eve, reg.data.client_id), tok = (await c2.exchange(g)).data;
    const viaAgent = [];
    for (const ch of cheats) { const r = await c2.tool(tok.access_token, "console", { world: world2, line: ch }); viaAgent.push(r.isError && r.text.includes("CHEATS ARE OFF") ? "" : `${ch}: ${r.text.slice(0, 60)}`); }
    check("and through the agent's console tool, with a token that holds the console scope", /console/.test(tok.scope ?? "") && viaAgent.every((x) => x === ""), viaAgent.filter(Boolean).join(" | "));
    const ast = await c2.tool(tok.access_token, "console", { world: world2, line: "status" });
    check("the agent's status reports cheats off", /CHEATS OFF/.test(ast.text));
    check("with the cheats off none ran, so none was told or logged", !e.others.some((m) => m.type === "cheat") && !c2.logText().includes('"evt":"cheat"') && !e.state.log.some((l) => l.includes("USED CHEAT")));
    e.close();
  }
  // ---- rule 5: mail and registrations are limited, counted in the database ----
  {
    const victim = `flood-${run}@example.com`, send = (email) => c2.raw("POST", "/api/auth/email-otp/send-verification-otp", { body: { email, type: "sign-in" }, headers: { origin: w2.origin } });
    const statuses = [];
    for (let i = 0; i < 8; i++) statuses.push((await send(victim)).status);
    const mailed = [...c2.logText().matchAll(/sign-in code for (\S+): (\d+)/g)].filter((m) => m[1] === victim).length;
    check("sign-in codes for one address: five in ten minutes, then 429", statuses.slice(0, 5).every((s) => s === 200) && statuses.slice(5).every((s) => s === 429) && mailed === 5, `${statuses.join(" ")}; ${mailed} codes sent`);
    const limited = await send(victim);
    check("the refusal says when to try again", limited.status === 429 && Number(limited.headers.get("retry-after")) > 0 && limited.data?.code === "RATE_LIMITED", limited.headers.get("retry-after"));
    check("another address is still served", (await send(`other-${run}@example.com`)).status === 200);
    const many = [];
    for (let i = 0; i < 40; i++) many.push((await send(`spray${i}-${run}@example.com`)).status);
    check("one asker spraying addresses is stopped too", many.filter((s) => s === 200).length <= 30 && many.at(-1) === 429, `${many.filter((s) => s === 200).length} of 40 sent`);
    const regs = [];
    for (let i = 0; i < 14; i++) regs.push((await c2.register(`flood-${i}`)).status);
    check("client registrations: ten an hour from one asker, then 429", regs.filter((s) => s === 201).length === 9 && regs.slice(9).every((s) => s === 429), regs.join(" "));
    const huge = await c2.raw("POST", "/oauth/register", { body: JSON.stringify({ client_name: "x".repeat(100_000), redirect_uris: ["http://127.0.0.1:1/cb"] }), headers: { "content-type": "application/json" } });
    check("an oversized body is refused on a route that takes no session", huge.status === 413, huge.status);
    const r = await c2.raw("POST", "/api/admin/cleanup", { headers: { authorization: `Bearer ${w2.adminSecret}` } });
    check("the cleanup leaves live rows alone: no token, session or fresh registration deleted", r.status === 200 && r.data.oauth_token === 0 && r.data.session === 0 && r.data.oauth_client === 0 && r.data.oauth_refresh_token === 0, r.text);
  }

  // ================= the third Worker: a world larger than one value may be, stored and read back =================
  // One ship sets down on more faces than a world stored as one value could hold under the platform's
  // limit (203, by the evaluation's count), the world is stored, the Worker is stopped and started
  // again over the same storage, and the world is as it was. The name is fixed: the faces are its seed's.
  {
    const LIMIT = 2 * 1024 * 1024, FACES = 215, grow = "grow-live";
    let w3 = await startWorker();
    workers.push(w3);
    console.log(`third Worker at ${w3.origin}, log ${w3.log}`);
    let c3 = clientOf(w3);
    const fay = await c3.account("fay", `FA${run.slice(-5)}`.toUpperCase());
    let f = await c3.player(grow, fay);
    const line = async (p, text) => { const n = p.others.filter((m) => m.type === "console").length; p.send({ type: "console", line: text }); await until(() => p.others.filter((m) => m.type === "console").length > n, 4000, 5); await sleep(30); return p.others.filter((m) => m.type === "console").at(-1); };
    const worldLines = (c, name) => c.logText().split("\n").map((l) => { const i = l.indexOf('{"evt":'); if (i < 0) return null; try { return JSON.parse(l.slice(i)); } catch { return null; } }).filter((l) => l && (l.world === name || l.evt === "world-split"));
    let faces = 0;
    const visit = async () => {
      const sector = f.state.sectors[f.me().sectorIndex];
      for (const body of [...sector.planets, ...(sector.moons ?? [])]) for (let n = 0; n < facesOf(body.shape).length && faces < FACES; n++) { const r = await line(f, `tp "${body.name}" ${n}`); if (r?.ok) faces++; else break; }
    };
    await visit();
    const g = galaxy(f.state);
    for (let i = 0; i < g.sectors.length && faces < FACES; i++) {
      if (i === f.state.galaxy.home) continue;
      if (!(await line(f, `tp "${g.sectors[i].name}"`))?.ok) continue;
      await until(() => f.state.sectors[f.me()?.sectorIndex] && f.me().sectorIndex === i, 3000);
      await visit();
    }
    await line(f, "give Stone 7");
    await sleep(500);
    const seen = Object.keys(f.state.surfaces).length;
    // A face left again before the next tick has no surface yet, so the state may hold a few fewer.
    check(`one ship has set down on ${FACES} faces, past what one stored value held`, faces === FACES && seen > 203, `${faces} faces, ${seen} surfaces in the state`);
    // A periodic save, then the last player leaves: the world is stored and stops.
    await sleep(6500);
    const before = { t: f.state.t, surface: f.me().surface, x: Math.round(f.me().x), y: Math.round(f.me().y), stone: f.me().items?.Stone, fog: f.state.fog, surfaces: seen, fields: JSON.stringify(Object.keys(f.state.surfaces).sort().map((k) => [k, f.state.surfaces[k].fields])) };
    f.close();
    await until(() => c3.logText().includes(`[${grow}] stored at`), 10_000, 200);
    const report = worldLines(c3, grow).filter((l) => l.evt === "world").at(-1), log3 = c3.logText();
    check("the world is stored when its player leaves, with no save refused", log3.includes(`[${grow}] stored at`) && !/save-failed|TOOBIG|too big/i.test(log3), log3.split("\n").find((l) => /save-failed|TOOBIG|too big/i.test(l)));
    check("its log line: over the limit in all, and its largest value a small part of the limit", report && report.stored_bytes > LIMIT && report.largest_value_bytes > 1000 && report.largest_value_bytes < LIMIT / 20 && report.saves_failed === 0, JSON.stringify(report));
    console.log(`     stored ${report?.stored_bytes} bytes in all for ${seen} surfaces; the largest value ${report?.largest_value_bytes} bytes (the limit is ${LIMIT} a value)`);

    // The Worker restarts over the same storage: the Durable Object reads the world back.
    await w3.stop();
    workers.splice(workers.indexOf(w3), 1);
    w3 = await startWorker({}, w3);
    workers.push(w3);
    c3 = clientOf(w3);
    f = await c3.player(grow, fay);
    const me = f.me();
    check("after a restart the same session joins the same ship", !!f.you && me?.name === fay.handle && c3.logText().includes(`[${grow}] ticking`), me?.name);
    const after = { surfaces: Object.keys(f.state.surfaces).length, fields: JSON.stringify(Object.keys(f.state.surfaces).sort().map((k) => [k, f.state.surfaces[k].fields])) };
    check("the world read back has every surface, with its fields as they were", after.surfaces === before.surfaces && after.fields === before.fields, `${after.surfaces} of ${before.surfaces}`);
    check("the ship is where it was, with its cargo", me?.surface === before.surface && Math.round(me.x) === before.x && Math.round(me.y) === before.y && me.items?.Stone === before.stone && before.stone >= 7, `${me?.surface} ${Math.round(me?.x)},${Math.round(me?.y)} Stone ${me?.items?.Stone}`);
    check("its crew's seen cells on that face are the ones it had seen", !!before.fog?.bits && f.state.fog?.key === before.fog.key && f.state.fog.bits === before.fog.bits, `${f.state.fog?.key} ${f.state.fog?.bits?.length}`);
    check("and the world's clock went on from where it was stored", f.state.t >= before.t, `${before.t.toFixed(1)} -> ${f.state.t.toFixed(1)}`);
    // An earlier face's fog, read by going back to it: the first face of the home planet.
    const home = f.state.sectors[f.state.galaxy.home].planets.find((p) => p.home);
    await line(f, "tp home");
    await until(() => f.me()?.surface === home.id && f.state.fog, 3000);
    const bits = f.state.fog?.bits ?? "";
    check("a face seen early is still seen after the restart", f.me()?.surface === home.id && bits.replace(/[A=]/g, "").length > 20, `${bits.replace(/[A=]/g, "").length} characters of seen cells`);
    await sleep(6000);
    f.close();
    await until(() => c3.logText().split(`[${grow}] stored at`).length > 2, 10_000, 200);
    const again = worldLines(c3, grow).filter((l) => l.evt === "world").at(-1);
    check("and it is stored again, as large, with no save refused", again && again.stored_bytes > LIMIT && again.saves_failed === 0 && !/save-failed|TOOBIG|too big/i.test(c3.logText()), JSON.stringify(again));
  }
}

try { await main(); } catch (e) { failures++; console.log(`FAIL the run threw: ${e.stack ?? e}`); }
await stopAll();
console.log(failures ? `server-live: ${failures} FAILED` : "server-live: all passed");
process.exit(failures ? 1 : 0);
