// exo*space as a Discord Activity (plans/73-discord-activity.md), after Wildcard's server/discord.ts.
//
// Discord loads the page in an iframe through its proxy, <client id>.discordsays.com, with the URL
// mapping `/` to this Worker. The client asks Discord for an OAuth code, and POST /api/discord/session
// trades it for the player's Discord identity, an account row with a handle, and a ticket. The ticket
// is signed here and names one player and one world: with a bot token the world of the voice channel or
// call the Activity runs in, as Discord's activity instance API reports it; without one, the launch's.
// The socket carries it as ?ticket= and the account routes as x-exo-ticket, because the proxy's
// third-party iframe gets no session cookie. A discord- world takes no socket without its ticket.
import { clientIp, handleOf, limit, looksLikeAgentName, settingsOf, tooMany, type Env } from "./account.js";
import { normalizeName } from "../sim/account.js";

export const DISCORD_WORLD_PREFIX = "discord-";
export const TICKET_HEADER = "x-exo-ticket";
const DISCORD_API = "https://discord.com/api/v10";
const TICKET_TTL_MS = 12 * 60 * 60_000;
const SESSION_WINDOW_MS = 10 * 60_000, SESSIONS_PER_IP = 60;
const HANDLE_MAX = 16;

/** The origins an Activity is framed by: Discord's clients and its proxy. */
export const DISCORD_FRAME_HOSTS = ["https://discord.com", "https://ptb.discord.com", "https://canary.discord.com", "https://*.discordsays.com"];

export type Ticket = { world: string; userId: string; exp: number };

export const isDiscordWorld = (world: string) => world.toLowerCase().startsWith(DISCORD_WORLD_PREFIX);

/** Whether Discord launched this page: it opens / with these three in the query. */
export const isDiscordLaunch = (url: URL) => url.pathname === "/" && ["frame_id", "instance_id", "platform"].every((k) => url.searchParams.has(k));

/** The world for an activity's location or instance id: the prefix and 96 bits of its SHA-256, which is 32 characters, a world name's limit. */
export async function discordWorld(id: unknown): Promise<string | null> {
  if (typeof id !== "string" || !/^[A-Za-z0-9-]{1,100}$/.test(id)) return null;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id.toLowerCase())));
  return DISCORD_WORLD_PREFIX + [...hash.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type ActivityInstance = { location?: { id?: unknown }; users?: unknown };

/** Where a running instance is, when Discord lists the player in it; else null. */
export function instanceLocation(instance: ActivityInstance | null, discordId: string): string | null {
  if (!instance || !Array.isArray(instance.users) || !instance.users.includes(discordId)) return null;
  return typeof instance.location?.id === "string" ? instance.location.id : null;
}

/** A Discord name as a handle: accents dropped, other characters a space, cut to 16. PILOT when nothing is left. */
export function handleFrom(user: { username?: unknown; global_name?: unknown }): string {
  for (const raw of [user.global_name, user.username]) {
    if (typeof raw !== "string") continue;
    const clean = raw.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9_-]+/g, " ").trim().slice(0, HANDLE_MAX);
    const name = normalizeName(clean);
    if (name && /[A-Z0-9]/.test(name) && !looksLikeAgentName(name)) return name;
  }
  return "PILOT";
}

/** The nth handle to try for a name: itself, then the name cut to fit a space and a number. */
export const handleTry = (base: string, n: number) => (n < 2 ? base : `${base.slice(0, HANDLE_MAX - 1 - String(n).length).trim()} ${n}`);

// ---- tickets ----

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hmacKey = (secret: string) => crypto.subtle.importKey("raw", new TextEncoder().encode(`exo-space discord ticket\u0000${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function signTicket(secret: string, world: string, userId: string, now = Date.now()): Promise<string> {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ world, userId, exp: now + TICKET_TTL_MS } satisfies Ticket)));
  return `${payload}.${b64url(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(payload))))}`;
}

/** What a ticket says, when this Worker signed it and it has not run out; else null. */
export async function readTicket(secret: string, ticket: string | null, now = Date.now()): Promise<Ticket | null> {
  if (!secret || !ticket) return null;
  const [payload, mac, extra] = ticket.split(".");
  if (!payload || !mac || extra !== undefined) return null;
  try {
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(secret), unb64url(mac), new TextEncoder().encode(payload)))) return null;
    const t = JSON.parse(new TextDecoder().decode(unb64url(payload))) as Ticket;
    return typeof t.world === "string" && typeof t.userId === "string" && typeof t.exp === "number" && t.exp > now ? t : null;
  } catch { return null; }
}

// ---- the session ----

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** The player's account row and handle, made on their first launch. The address is a reserved name no code can be mailed to. */
async function ensureAccount(env: Env, discordId: string, base: string): Promise<{ id: string; handle: string }> {
  const id = `discord:${discordId}`, iso = new Date().toISOString(), now = Date.now();
  await env.DB.prepare('INSERT OR IGNORE INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES (?1, ?2, ?3, 0, ?4, ?4)').bind(id, base, `${discordId}@discord.invalid`, iso).run();
  for (let n = 1; n <= 200; n++) {
    const has = await handleOf(env, id);
    if (has) return { id, handle: has };
    // Ignored when the handle is another account's, or when a second launch has just made this row.
    await env.DB.prepare("INSERT OR IGNORE INTO profile (user_id, handle, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)").bind(id, handleTry(base, n), now).run();
  }
  const has = await handleOf(env, id);
  if (has) return { id, handle: has };
  throw new Error("no free handle");
}

/** POST /api/discord/session {code, instanceId} -> {world, ticket, account}. Null for any other path. */
export async function handleDiscord(request: Request, env: Env): Promise<Response | null> {
  if (new URL(request.url).pathname !== "/api/discord/session") return null;
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) return json({ error: "Discord is not set up here" }, 404);
  const byIp = await limit(env, `discord:ip:${clientIp(request)}`, SESSIONS_PER_IP, SESSION_WINDOW_MS);
  if (!byIp.ok) return tooMany(byIp.retryAfter);
  const body = (await request.json().catch(() => null)) as { code?: unknown; instanceId?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "", instanceId = typeof body?.instanceId === "string" ? body.instanceId : "";
  if (!code || !(await discordWorld(instanceId))) return json({ error: "code and instanceId" }, 400);

  const api = env.DISCORD_API || DISCORD_API;
  const grantRes = await fetch(`${api}/oauth2/token`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET, grant_type: "authorization_code", code }),
  });
  const grant = (await grantRes.json().catch(() => null)) as { access_token?: unknown } | null;
  if (!grantRes.ok || typeof grant?.access_token !== "string") return json({ error: "Discord refused the code" }, 401);
  const auth = (kind: string, value: string) => ({ headers: { authorization: [kind, value].join(" ") } });
  const meRes = await fetch(`${api}/users/@me`, auth("Bearer", grant.access_token));
  const me = (await meRes.json().catch(() => null)) as { id?: unknown; username?: unknown; global_name?: unknown } | null;
  if (!meRes.ok || typeof me?.id !== "string" || !/^\d{1,25}$/.test(me.id)) return json({ error: "Discord did not say who you are" }, 502);

  let where: string | null = instanceId;
  if (env.DISCORD_BOT_TOKEN) {
    // Discord can list a player a moment after it issues the code, so a miss is asked once more.
    where = null;
    for (let i = 0; i < 2 && !where; i++) {
      if (i) await new Promise((r) => setTimeout(r, 1500));
      const found = await fetch(`${api}/applications/${env.DISCORD_CLIENT_ID}/activity-instances/${encodeURIComponent(instanceId)}`, auth("Bot", env.DISCORD_BOT_TOKEN));
      where = instanceLocation(found.ok ? ((await found.json().catch(() => null)) as ActivityInstance | null) : null, me.id);
    }
    if (!where) return json({ error: "Discord does not list you in this Activity" }, 403);
  }
  const world = await discordWorld(where);
  if (!world) return json({ error: "Discord named no channel" }, 502);
  const account = await ensureAccount(env, me.id, handleFrom(me));
  return json({
    world, ticket: await signTicket(env.BETTER_AUTH_SECRET, world, account.id),
    account: { user: { id: account.id }, handle: account.handle, settings: await settingsOf(env, account.id) },
  });
}

// ---- fonts ----
// Discord's proxy lets the page load only its own origin, and the icons are a Google font. For a
// launch the page's font links are pointed here (discordPage), and these two routes relay Google
// Fonts' stylesheet and files and nothing else.

const FONT_CSS = "/discord-fonts/css2", FONT_FILE = "/discord-fonts/file/";

export async function handleDiscordFonts(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/discord-fonts/")) return null;
  if (!env.DISCORD_CLIENT_ID || request.method !== "GET") return new Response("not found", { status: 404 });
  const cache = { cf: { cacheTtl: 86400, cacheEverything: true } };
  if (url.pathname === FONT_CSS) {
    // Google picks the font format by the browser's name; this one gets woff2.
    const res = await fetch(`https://fonts.googleapis.com/css2${url.search}`, { headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" }, ...cache });
    if (!res.ok) return new Response("not found", { status: 404 });
    return new Response((await res.text()).replaceAll("https://fonts.gstatic.com/", FONT_FILE), { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=86400" } });
  }
  if (!url.pathname.startsWith(FONT_FILE)) return new Response("not found", { status: 404 });
  const res = await fetch(`https://fonts.gstatic.com/${url.pathname.slice(FONT_FILE.length)}${url.search}`, cache);
  // Google labels some of these files text/html, so the file's own signature decides, and the type is set here.
  const file = res.ok ? await res.arrayBuffer() : new ArrayBuffer(0);
  if (new TextDecoder().decode(file.slice(0, 4)) !== "wOF2") return new Response("not found", { status: 404 });
  return new Response(file, { headers: { "content-type": "font/woff2", "x-content-type-options": "nosniff", "cache-control": "public, max-age=31536000, immutable" } });
}

/** The game's page for a launch: its Google Fonts links relayed by this Worker. */
export async function discordPage(page: Response): Promise<Response> {
  const headers = new Headers(page.headers);
  for (const h of ["content-length", "etag", "last-modified"]) headers.delete(h);
  headers.set("cache-control", "no-store");
  return new Response((await page.text()).replaceAll("https://fonts.googleapis.com/css2", FONT_CSS), { status: page.status, headers });
}
