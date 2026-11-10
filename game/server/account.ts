// Accounts: Better Auth with email codes on D1, the account routes, and the identity the Worker
// hands the world's Durable Object for a signed-in socket.
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { emailOTP } from "better-auth/plugins";
import { normalizeName, readSettings, settingsPatch, type Settings } from "../sim/account.js";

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
};

// Headers the Worker sets on a socket's upgrade request after verifying the session cookie. They
// are stripped from every incoming request first, so a client cannot supply them.
export const USER_HEADER = "x-exo-user", HANDLE_HEADER = "x-exo-handle";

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

type SessionUser = { id: string; email: string };

export async function sessionUser(env: Env, request: Request): Promise<SessionUser | null> {
  const origin = new URL(request.url).origin;
  try {
    const s = await createAuth(env, origin).api.getSession({ headers: request.headers });
    return s ? { id: s.user.id, email: s.user.email } : null;
  } catch (e) {
    // Before the migrate call the session table does not exist; treat that as signed out.
    console.error("session lookup failed", e);
    return null;
  }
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
  if (path.startsWith("/api/auth/")) return createAuth(env, url.origin).handler(request);

  // Creates or updates Better Auth's tables. Comes before any session lookup, which fails until they exist.
  if (path === "/api/admin/migrate" && request.method === "POST") {
    if (!env.ADMIN_SECRET || request.headers.get("authorization") !== `Bearer ${env.ADMIN_SECRET}`) return json({ error: "forbidden" }, 403);
    const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(createAuth(env, url.origin).options);
    if (toBeCreated.length || toBeAdded.length) await runMigrations();
    return json({ created: toBeCreated.map((t) => t.table), added: toBeAdded.map((t) => t.table) });
  }

  // Which ways in the page offers, and the public client IDs its buttons need.
  if (path === "/api/config" && request.method === "GET") {
    return json({ google: env.GOOGLE_CLIENT_ID ?? null, apple: env.APPLE_CLIENT_ID ?? null });
  }

  if (path !== "/api/me" && !path.startsWith("/api/me/")) return json({ error: "not found" }, 404);
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "sign in first" }, 401);

  if (path === "/api/me" && request.method === "GET") {
    return json({ user: { id: user.id, email: user.email }, handle: await handleOf(env, user.id), settings: await settingsOf(env, user.id) });
  }
  if (path === "/api/me/handle" && request.method === "PUT") {
    const body = (await readJson(request)) as { handle?: unknown } | undefined;
    const handle = normalizeName(body?.handle);
    if (!handle) return json({ error: "handle: 1 to 16 letters, digits, space, - or _" }, 400);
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

// The socket's upgrade request on its way to the Durable Object: the identity headers removed,
// then set again from the session cookie when it verifies. Without a session the socket joins no ship.
export async function identifySocket(request: Request, env: Env): Promise<Request> {
  const req = new Request(request);
  req.headers.delete(USER_HEADER); req.headers.delete(HANDLE_HEADER);
  if (!(req.headers.get("cookie") ?? "").includes("better-auth")) return req;
  const user = await sessionUser(env, req);
  if (!user) return req;
  req.headers.set(USER_HEADER, user.id);
  const handle = await handleOf(env, user.id).catch(() => null);
  if (handle) req.headers.set(HANDLE_HEADER, handle);
  return req;
}

// Any other request routed to a world: the identity headers removed.
export function stripIdentity(request: Request): Request {
  const req = new Request(request);
  req.headers.delete(USER_HEADER); req.headers.delete(HANDLE_HEADER);
  return req;
}
