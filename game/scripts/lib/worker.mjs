// Starts the game's Worker locally for the live tier (plan 64, workstream A): `wrangler dev` on a
// spare port, with its own state directory and secrets made up for this run, so it never reads
// .dev.vars, never touches .wrangler/state and never holds a real credential.
//   import { startWorker } from "./lib/worker.mjs";
//   const w = await startWorker({ vars: { CONSOLE_CHEATS: "off" } });
//   ... fetch(w.origin + "/api/config"), await w.codeFor("a@example.com") ...
//   await w.stop();
// scripts/run-tests.mjs starts one for the live tier and hands it to every *-live.mjs script in the
// environment (see liveEnv below); a script that needs a second Worker with other vars starts its own.
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { createServer as netServer } from "node:net";
import { mkdtempSync, writeFileSync, readFileSync, openSync, closeSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const GAME = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WRANGLER = join(GAME, "node_modules", "wrangler", "bin", "wrangler.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A TCP port nothing is listening on right now. */
export const sparePort = () => new Promise((resolve, reject) => {
  const s = netServer();
  s.once("error", reject);
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

/** The newest sign-in code the Worker logged (DEV_LOG_OTP), for one address or for any. "" if none yet. */
export function codeIn(logPath, email) {
  let text = ""; try { text = readFileSync(logPath, "utf8"); } catch { return ""; }
  let code = "";
  for (const m of text.matchAll(/sign-in code for (\S+): (\d+)/g)) if (!email || m[1].toLowerCase() === email.toLowerCase()) code = m[2];
  return code;
}

/**
 * Builds nothing: run `npm run build` first (npm run test:live does). Resolves once the Worker
 * answers /api/config and Better Auth's tables are migrated.
 * @param {{ vars?: Record<string, string>, readyMs?: number }} [opts] vars override wrangler.jsonc's.
 */
export async function startWorker({ vars = {}, readyMs = 120_000 } = {}) {
  if (!existsSync(join(GAME, "client", "dist"))) throw new Error("client/dist is missing: run `npm run build` first");
  const dir = mkdtempSync(join(tmpdir(), "exo-live-"));
  const port = await sparePort(), inspector = await sparePort();
  const origin = `http://localhost:${port}`;
  const adminSecret = randomBytes(24).toString("hex");
  const envFile = join(dir, "dev.env"), log = join(dir, "wrangler.log"), state = join(dir, "state");
  const env = { BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), ADMIN_SECRET: adminSecret, DEV_LOG_OTP: "1", PUBLIC_ORIGIN: origin, ...vars };
  writeFileSync(envFile, Object.entries(env).map(([k, v]) => `${k}=${v}\n`).join(""), { mode: 0o600 });
  const quiet = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" };
  // The D1 tables in migrations/ (profile, settings, OAuth); Better Auth's own come from /api/admin/migrate below.
  execFileSync(process.execPath, [WRANGLER, "d1", "migrations", "apply", "exo-space", "--local", "--persist-to", state], { cwd: GAME, env: quiet, stdio: ["ignore", "pipe", "pipe"] });
  const fd = openSync(log, "a");
  // Its own process group, so stop() takes workerd down with wrangler.
  const child = spawn(process.execPath, [WRANGLER, "dev", "--port", String(port), "--inspector-port", String(inspector), "--persist-to", state, "--env-file", envFile, "--show-interactive-dev-session=false"], { cwd: GAME, env: quiet, stdio: ["ignore", fd, fd], detached: true });
  closeSync(fd);
  let exited = null;
  child.once("exit", (code, signal) => { exited = signal ?? code; });
  const stop = async () => {
    codes.close();
    if (exited !== null) return;
    try { process.kill(-child.pid, "SIGTERM"); } catch {}
    for (let i = 0; i < 50 && exited === null; i++) await sleep(100);
    if (exited === null) try { process.kill(-child.pid, "SIGKILL"); } catch {}
  };
  // The newest code over HTTP, for a browser page or a script that takes a --codes URL: GET /?email=a@example.com
  const codes = createServer((req, res) => {
    const email = new URL(req.url, "http://x").searchParams.get("email") ?? undefined;
    res.writeHead(200, { "content-type": "text/plain", "access-control-allow-origin": "*" });
    res.end(codeIn(log, email));
  });
  await new Promise((r) => codes.listen(0, "127.0.0.1", r));
  const codesUrl = `http://127.0.0.1:${codes.address().port}/`;
  const tail = () => { try { return readFileSync(log, "utf8").split("\n").slice(-30).join("\n"); } catch { return ""; } };
  try {
    const t0 = Date.now();
    for (;;) {
      if (exited !== null) throw new Error(`wrangler dev exited (${exited}) before it answered`);
      if (Date.now() - t0 > readyMs) throw new Error(`wrangler dev did not answer ${origin}/api/config in ${readyMs / 1000} s`);
      try { if ((await fetch(`${origin}/api/config`, { signal: AbortSignal.timeout(5000) })).ok) break; } catch {}
      await sleep(500);
    }
    const res = await fetch(`${origin}/api/admin/migrate`, { method: "POST", headers: { authorization: `Bearer ${adminSecret}` } });
    if (!res.ok) throw new Error(`POST /api/admin/migrate answered ${res.status}`);
  } catch (e) {
    await stop();
    throw new Error(`${e.message}\n--- last lines of ${log} ---\n${tail()}`);
  }
  /** Waits for a code for this address newer than `not` (the one before the send), up to 10 s. */
  const codeFor = async (email, not = "") => {
    for (let i = 0; i < 40; i++) { const c = codeIn(log, email); if (c && c !== not) return c; await sleep(250); }
    throw new Error(`no sign-in code for ${email} in ${log}`);
  };
  return { origin, port, log, dir, codesUrl, adminSecret, codeFor, stop, logTail: tail };
}

/** What a live script reads from its environment, set by run-tests.mjs from a started Worker. */
export const liveEnv = (w) => ({
  EXO_ORIGIN: w.origin,             // http://localhost:<port>
  EXO_CODES_URL: w.codesUrl,        // GET returns the newest sign-in code; ?email= narrows it
  EXO_WRANGLER_LOG: w.log,          // the Worker's log, where DEV_LOG_OTP writes each code
  EXO_ADMIN_SECRET: w.adminSecret,  // made up for this run
  EXO_LIVE_DIR: w.dir,              // a scratch directory for this run (screenshots, cookie jars)
});
