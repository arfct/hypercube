// Accounts: Better Auth with email codes on D1, the account routes, and the identity the Worker
// hands the world's Durable Object for a signed-in socket.
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { emailOTP } from "better-auth/plugins";
import { normalizeName, readSettings, settingsPatch, type Settings } from "../sim/account.js";
import { isDiscordWorld, readTicket, TICKET_HEADER } from "./discord.js";

export type Env = {
  World: DurableObjectNamespace;
  ASSETS: Fetcher;
  DB: D1Database;
  EMAIL: { send(message: { to: string; from: { email: string; name?: string }; subject: string; text: string }): Promise<unknown> };
  BETTER_AUTH_SECRET: string;
  ADMIN_SECRET: string;
  SEND_FROM_EMAIL: string;
  SITE_NAME: string;
  /** "off" keeps the debug console's cheats (tp, give, time, ...) out of every world on this deploy; unset or "on" allows them (issue #195). */
  CONSOLE_CHEATS?: string;
  /** The OAuth issuer and MCP resource origin (server/oauth.ts). Unset in production, where it is the request's origin; local dev sets http://localhost:<port>. */
  PUBLIC_ORIGIN?: string;
  /** Local development only: log sign-in codes instead of sending mail. Never set in production. */
  DEV_LOG_OTP?: string;
  /** Artifact's shared sign-in registration (arfct/ops primer/sign-in.md): this game's Google web client and the shared Apple Services ID. */
  GOOGLE_CLIENT_ID?: string;
  APPLE_CLIENT_ID?: string;
  /** The Discord Activity (server/discord.ts): the application's client id and secret. Unset turns it off. */
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
  /** The application's bot token, for the activity instance API: with it a world belongs to the channel, not the launch. */
  DISCORD_BOT_TOKEN?: string;
  /** Local development only: a stand-in for Discord's API (scripts/lib/discord-stand-in.mjs). Never set in production. */
  DISCORD_API?: string;
};

// Headers the Worker sets on a socket's upgrade request after verifying the session cookie. They
// are stripped from every incoming request first, so a client cannot supply them.
// SESSION_HEADER is the session's id, which the world reads again while the socket is open (sessionLive).
export const USER_HEADER = "x-exo-user", HANDLE_HEADER = "x-exo-handle", SESSION_HEADER = "x-exo-session";

// ---- limits kept in D1 (plan 64, rule 5): shared by every isolate, unlike a counter in memory ----

/** Who is asking, for a per-address limit. Cloudflare sets the header; local dev has none. */
export const clientIp = (request: Request) => request.headers.get("cf-connecting-ip") ?? "local";

/** Counts one use of key in a fixed window: ok while the window holds at most max, else the seconds until it reopens. A failed count (the table missing) allows the request and is logged. */
export async function limit(env: Env, key: string, max: number, windowMs: number): Promise<{ ok: boolean; retryAfter: number }> {
  const now = Date.now();
  try {
    const row = await env.DB.prepare(`INSERT INTO rate_limit (key, n, reset_at) VALUES (?1, 1, ?2)
      ON CONFLICT (key) DO UPDATE SET n = CASE WHEN rate_limit.reset_at <= ?3 THEN 1 ELSE rate_limit.n + 1 END, reset_at = CASE WHEN rate_limit.reset_at <= ?3 THEN ?2 ELSE rate_limit.reset_at END
      RETURNING n, reset_at`).bind(key.slice(0, 200), now + windowMs, now).first<{ n: number; reset_at: number }>();
    if (!row || row.n <= max) return { ok: true, retryAfter: 0 };
    return { ok: false, retryAfter: Math.max(1, Math.ceil((row.reset_at - now) / 1000)) };
  } catch (e) {
    console.error("rate limit count failed", e);
    return { ok: true, retryAfter: 0 };
  }
}
export const tooMany = (retryAfter: number, extra: Record<string, string> = {}) => new Response(JSON.stringify({ error: "too many requests", message: `Too many requests: try again in ${retryAfter} s`, code: "RATE_LIMITED" }), { status: 429, headers: { "content-type": "application/json", "cache-control": "no-store", "retry-after": String(retryAfter), ...extra } });

// Sign-in codes: each one is mail sent, so they are limited per address and per asker; attempts per asker.
const OTP_WINDOW_MS = 10 * 60_000, OTP_PER_ADDRESS = 5, OTP_PER_IP = 30, SIGN_IN_PER_IP = 60;

// ---- the game's own Origin (plan 64, rule 8) ----

/** The origins this request may come from: its own, and PUBLIC_ORIGIN in local dev, where wrangler's dev.host drops the port. */
export function ownOrigins(request: Request, env: Env): Set<string> {
  const url = new URL(request.url), host = request.headers.get("host");
  return new Set([url.origin, ...(host ? [`${url.protocol}//${host}`] : []), ...(env.PUBLIC_ORIGIN ? [env.PUBLIC_ORIGIN] : [])]);
}
/** True when the request names the game's own Origin. A request with none is not from a page. */
export function fromOwnOrigin(request: Request, env: Env): boolean {
  const origin = request.headers.get("origin");
  return !!origin && ownOrigins(request, env).has(origin);
}

/** A handle may not read as an agent ship's name (sim/agent.ts, agentShipName): <HANDLE>-AI. */
export const looksLikeAgentName = (handle: string) => /-AI$/i.test(handle);

// One auth instance per request: the D1 binding only exists inside the request's env.
export function createAuth(env: Env, baseURL: string) {
  return betterAuth({
    baseURL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    appName: env.SITE_NAME,
    emailAndPassword: { enabled: false },
    // Google and Apple sign in with the ID token the page gets from each provider's own button
    // (POST /api/auth/sign-in/social with idToken), so neither needs a client secret; the secret
    // only serves the redirect flow, which the page doesn't use.
    socialProviders: {
      ...(env.GOOGLE_CLIENT_ID ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: "" } } : {}),
      ...(env.APPLE_CLIENT_ID ? { apple: { clientId: env.APPLE_CLIENT_ID, clientSecret: "" } } : {}),
    },
    // One address, one account, whichever way in: every provider returns a verified address.
    account: { accountLinking: { enabled: true, trustedProviders: ["google", "apple", "email-otp"] } },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    // Schema is managed by POST /api/admin/migrate; runtime validation would fail every request until it runs.
    advanced: { database: { generateId: () => crypto.randomUUID(), validateSchema: false } },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "sign-in") return;
          if (env.DEV_LOG_OTP) { console.log(`[dev] sign-in code for ${email}: ${otp}`); return; }
          await env.EMAIL.send({
            to: email,
            from: { email: env.SEND_FROM_EMAIL, name: env.SITE_NAME },
            subject: `${otp} is your ${env.SITE_NAME} sign-in code`,
            text: `Your ${env.SITE_NAME} sign-in code is ${otp}. It expires in 10 minutes.\n\nIf you didn't ask for it, ignore this message.`,
          });
        },
      }),
    ],
  });
}

type SessionUser = { id: string; email: string; sessionId: string };

export async function sessionUser(env: Env, request: Request): Promise<SessionUser | null> {
  const origin = new URL(request.url).origin;
  try {
    const s = await createAuth(env, origin).api.getSession({ headers: request.headers });
    return s ? { id: s.user.id, email: s.user.email, sessionId: s.session.id } : null;
  } catch (e) {
    // Before the migrate call the session table does not exist; treat that as signed out.
    console.error("session lookup failed", e);
    return null;
  }
}

/** Whether a session is still there: false once it is signed out, deleted or past its time. The world asks while a socket is open. */
export async function sessionLive(env: Env, sessionId: string): Promise<boolean> {
  const row = await env.DB.prepare('SELECT "expiresAt" AS e FROM session WHERE id = ?').bind(sessionId).first<{ e: string | number }>();
  if (!row) return false;
  const at = typeof row.e === "number" ? row.e : Date.parse(row.e);
  return !Number.isFinite(at) || at > Date.now();
}

/** Deletes sign-in codes and sessions past their time, and limit windows that have closed. Called on the schedule (server/index.ts). */
export async function cleanupAccounts(env: Env): Promise<Record<string, number>> {
  const now = Date.now(), iso = new Date(now).toISOString();
  const out: Record<string, number> = {};
  // Better Auth stores its times as ISO text on D1; a number is compared as milliseconds.
  const expired = `(typeof("expiresAt") = 'text' AND "expiresAt" < ?1) OR (typeof("expiresAt") IN ('integer', 'real') AND "expiresAt" < ?2)`;
  for (const [name, sql, args] of [
    ["verification", `DELETE FROM verification WHERE ${expired}`, [iso, now]],
    ["session", `DELETE FROM session WHERE ${expired}`, [iso, now]],
    ["rate_limit", "DELETE FROM rate_limit WHERE reset_at <= ?1", [now]],
  ] as [string, string, unknown[]][]) {
    try { out[name] = (await env.DB.prepare(sql).bind(...args).run()).meta.changes ?? 0; } catch (e) { console.error(`cleanup ${name} failed`, e); out[name] = -1; }
  }
  return out;
}

export async function handleOf(env: Env, userId: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT handle FROM profile WHERE user_id = ?").bind(userId).first<{ handle: string }>();
  return row?.handle ?? null;
}

export async function settingsOf(env: Env, userId: string): Promise<Settings> {
  const row = await env.DB.prepare("SELECT data FROM settings WHERE user_id = ?").bind(userId).first<{ data: string }>();
  let stored: unknown = null;
  try { stored = row ? JSON.parse(row.data) : null; } catch { stored = null; }
  return readSettings(stored);
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function readJson(request: Request): Promise<unknown> {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return undefined;
  try { return await request.json(); } catch { return undefined; }
}

// /api/*: the auth handler, the migrate call, and the account routes. Null for any other path.
export async function handleApi(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname;
  if (!path.startsWith("/api/")) return null;
  if (path.startsWith("/api/auth/")) {
    if (request.method === "POST" && path === "/api/auth/email-otp/send-verification-otp") {
      const body = (await request.clone().json().catch(() => null)) as { email?: unknown } | null;
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 160) : "";
      const byIp = await limit(env, `otp:ip:${clientIp(request)}`, OTP_PER_IP, OTP_WINDOW_MS);
      if (!byIp.ok) return tooMany(byIp.retryAfter);
      const byAddress = email ? await limit(env, `otp:to:${email}`, OTP_PER_ADDRESS, OTP_WINDOW_MS) : { ok: true, retryAfter: 0 };
      if (!byAddress.ok) return tooMany(byAddress.retryAfter);
    } else if (request.method === "POST" && path.startsWith("/api/auth/sign-in/")) {
      const byIp = await limit(env, `signin:ip:${clientIp(request)}`, SIGN_IN_PER_IP, OTP_WINDOW_MS);
      if (!byIp.ok) return tooMany(byIp.retryAfter);
    }
    return createAuth(env, url.origin).handler(request);
  }

  // Creates or updates Better Auth's tables. Comes before any session lookup, which fails until they exist.
  if (path === "/api/admin/migrate" && request.method === "POST") {
    if (!env.ADMIN_SECRET || request.headers.get("authorization") !== `Bearer ${env.ADMIN_SECRET}`) return json({ error: "forbidden" }, 403);
    const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(createAuth(env, url.origin).options);
    if (toBeCreated.length || toBeAdded.length) await runMigrations();
    return json({ created: toBeCreated.map((t) => t.table), added: toBeAdded.map((t) => t.table) });
  }

  // Which ways in the page offers, and the public client IDs its buttons need.
  if (path === "/api/config" && request.method === "GET") {
    return json({ google: env.GOOGLE_CLIENT_ID ?? null, apple: env.APPLE_CLIENT_ID ?? null, discord: env.DISCORD_CLIENT_ID ?? null });
  }

  if (path !== "/api/me" && !path.startsWith("/api/me/")) return json({ error: "not found" }, 404);
  // A Discord player's page runs at Discord's proxy origin with no cookie: its ticket is the proof instead.
  const ticket = await readTicket(env.BETTER_AUTH_SECRET, request.headers.get(TICKET_HEADER));
  const refused = ticket ? null : refuseForeignOrigin(request, env);
  if (refused) return refused;
  const user = ticket ? { id: ticket.userId, email: null } : await sessionUser(env, request);
  if (!user) return json({ error: "sign in first" }, 401);

  if (path === "/api/me" && request.method === "GET") {
    return json({ user: { id: user.id, email: user.email }, handle: await handleOf(env, user.id), settings: await settingsOf(env, user.id) });
  }
  if (path === "/api/me/handle" && request.method === "PUT") {
    const body = (await readJson(request)) as { handle?: unknown } | undefined;
    const handle = normalizeName(body?.handle);
    if (!handle) return json({ error: "handle: 1 to 16 letters, digits, space, - or _" }, 400);
    if (looksLikeAgentName(handle)) return json({ error: "handle: names ending in -AI are agent ships'" }, 400);
    const taken = await env.DB.prepare("SELECT user_id FROM profile WHERE handle = ?").bind(handle).first<{ user_id: string }>();
    if (taken && taken.user_id !== user.id) return json({ error: "handle taken" }, 409);
    const now = Date.now();
    try {
      await env.DB.prepare("INSERT INTO profile (user_id, handle, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET handle = excluded.handle, updated_at = excluded.updated_at")
        .bind(user.id, handle, now, now).run();
    } catch (e) {
      if (String(e).includes("UNIQUE")) return json({ error: "handle taken" }, 409);
      throw e;
    }
    return json({ handle });
  }
  if (path === "/api/me/settings" && request.method === "PUT") {
    const result = settingsPatch(await readJson(request));
    if ("error" in result) return json({ error: result.error }, 400);
    const settings = { ...(await settingsOf(env, user.id)), ...result.patch };
    const now = Date.now();
    await env.DB.prepare("INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
      .bind(user.id, JSON.stringify(settings), now).run();
    return json({ settings });
  }
  return json({ error: "not found" }, 404);
}

/** The account routes act on a cookie, so they take a request only from the game's own pages: one that changes something must name the game's Origin, and a read may not name another. */
export function refuseForeignOrigin(request: Request, env: Env): Response | null {
  const origin = request.headers.get("origin"), reads = request.method === "GET" || request.method === "HEAD";
  if (origin ? fromOwnOrigin(request, env) : reads) return null;
  return json({ error: "forbidden origin" }, 403);
}

// The socket's upgrade request on its way to the Durable Object: the identity headers removed,
// then set again from the session cookie when it verifies. Without a session the socket joins no ship.
export async function identifySocket(request: Request, env: Env): Promise<Request> {
  const req = stripIdentity(request);
  // A Discord world's socket is identified by its ticket alone (handleSocket has checked it is for this world).
  const url = new URL(request.url);
  if (isDiscordWorld(decodeURIComponent(url.pathname.split("/").pop() ?? ""))) {
    const ticket = await readTicket(env.BETTER_AUTH_SECRET, url.searchParams.get("ticket"));
    if (!ticket) return req;
    req.headers.set(USER_HEADER, ticket.userId);
    const handle = await handleOf(env, ticket.userId).catch(() => null);
    if (handle) req.headers.set(HANDLE_HEADER, handle);
    return req;
  }
  if (!(req.headers.get("cookie") ?? "").includes("better-auth")) return req;
  const user = await sessionUser(env, req);
  if (!user) return req;
  req.headers.set(USER_HEADER, user.id);
  req.headers.set(SESSION_HEADER, user.sessionId);
  const handle = await handleOf(env, user.id).catch(() => null);
  if (handle) req.headers.set(HANDLE_HEADER, handle);
  return req;
}

// Any other request routed to a world: the identity headers removed.
export function stripIdentity(request: Request): Request {
  const req = new Request(request);
  req.headers.delete(USER_HEADER); req.headers.delete(HANDLE_HEADER); req.headers.delete(SESSION_HEADER);
  return req;
}
