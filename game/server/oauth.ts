// OAuth 2.1 for the MCP endpoint (plan 53, Who it acts for). An agent adds https://<host>/mcp, is
// answered 401 with a pointer to this server's metadata, registers itself, and sends its player
// through the browser: sign in to the game (the page's own gate), Allow on the consent page, back
// to the agent with a code it trades for tokens. Ported from Menagerie's server
// (arfct/menagerie worker/src/oauth/server.ts and clients.ts): authorization code with PKCE S256
// only, a resource indicator (RFC 8707), RFC 8414 and RFC 9728 metadata, Client ID Metadata
// Documents and RFC 7591 registration, refresh rotation, RFC 7009 revocation. Clients are public
// (no secrets). Access tokens are opaque and stored as SHA-256 hashes in D1 (migrations/0003_oauth.sql).
import { sessionUser, handleOf, limit, tooMany, clientIp, refuseForeignOrigin, type Env } from "./account.js";

export type Scope = "play" | "console";
export const SCOPES: { name: Scope; line: string }[] = [
  { name: "play", line: "fly your ship as you: look, go, mine, build, trade and talk to the crew, by the same rules as you; its orders replace yours, as a click does" },
  { name: "console", line: "run the debug console as your ship, cheats included (tp, give, unlock, fix, time); every cheat is logged for the world" },
];
const SCOPE_NAMES = SCOPES.map((s) => s.name);
// What a client gets when it names no scope of ours. Both: the console is part of what an agent may do here.
export const DEFAULT_SCOPE = "play console";

export const ACCESS_TOKEN_MS = 24 * 3600_000;
export const REFRESH_TOKEN_MS = 90 * 86400_000;
const CODE_MS = 10 * 60_000, CONSENT_MS = 10 * 60_000, CLIENT_REFRESH_MS = 24 * 3600_000;
const ACCESS_PREFIX = "exo_at_", REFRESH_PREFIX = "exo_rt_";
// Limits on the routes that take a request without a session (plan 64, rule 5), counted in D1
// (account.ts, limit): registrations and token requests per asker.
const REGISTER_PER_IP = 10, REGISTER_WINDOW_MS = 3600_000, TOKEN_PER_IP = 120, TOKEN_WINDOW_MS = 60_000;
// A registration nobody finished connecting is deleted after a day; a used code, a dead token after theirs.
const UNUSED_CLIENT_MS = 24 * 3600_000;

const enc = new TextEncoder(), dec = new TextDecoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function b64urlDecode(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function pkceChallenge(verifier: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(verifier))));
}
const secret = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const hmacKey = (key: string) => crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
async function sign(key: string, payload: string): Promise<string> {
  const body = b64url(enc.encode(payload));
  return `${body}.${b64url(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(key), enc.encode(body))))}`;
}
async function verify(key: string, token: string): Promise<string | null> {
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(key), b64urlDecode(token.slice(dot + 1)) as BufferSource, enc.encode(token.slice(0, dot)));
    return ok ? dec.decode(b64urlDecode(token.slice(0, dot))) : null;
  } catch { return null; }
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version" };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra } });
const oauthError = (status: number, error: string, description: string) => json({ error, error_description: description }, status);
function redirectWithError(redirectUri: string, error: string, description: string, state?: string): Response {
  const u = new URL(redirectUri);
  u.searchParams.set("error", error); u.searchParams.set("error_description", description);
  if (state) u.searchParams.set("state", state);
  return new Response(null, { status: 302, headers: { location: u.toString() } });
}
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** This server's origin: PUBLIC_ORIGIN when set (local dev, where wrangler's dev.host drops the port from some requests), else the request's. */
export const originOf = (env: Env, request: Request) => env.PUBLIC_ORIGIN || new URL(request.url).origin;

/** The 401 challenge on /mcp: where the metadata is, and the scope to ask for. */
export const bearerChallenge = (origin: string) => `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="${DEFAULT_SCOPE}"`;
export const resourceOf = (origin: string) => `${origin}/mcp`;

// ---- clients ----

type ClientMetadata = { client_id: string; client_name?: string; client_uri?: string; redirect_uris: string[]; scope?: string; [k: string]: unknown };
type ClientRow = { id: string; name: string; origin: string | null; redirect_uris: string; metadata: string | null; created_at: number };

export function isMetadataUrl(id: string): boolean {
  try { const u = new URL(id); return u.protocol === "https:" && u.pathname !== "/" && !u.hash && !u.username && !u.password; } catch { return false; }
}
const isLoopback = (u: URL) => u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";
export function validateRedirectUris(uris: unknown): string[] {
  if (!Array.isArray(uris) || uris.length === 0 || uris.length > 10) throw new Error("redirect_uris is required (at most 10)");
  return uris.map((u) => {
    if (typeof u !== "string") throw new Error("redirect_uris must be strings");
    let p: URL;
    try { p = new URL(u); } catch { throw new Error(`invalid redirect_uri ${u}`); }
    // Loopback over http for native hosts (RFC 8252); everything else https or a custom scheme.
    if (p.protocol === "http:" && !isLoopback(p)) throw new Error(`redirect_uri must be https unless loopback: ${u}`);
    if (p.protocol === "javascript:" || p.protocol === "data:") throw new Error(`redirect_uri scheme not allowed: ${u}`);
    if (p.hash) throw new Error("redirect_uri must not carry a fragment");
    return u;
  });
}
/** Loopback redirect URIs match on any port (RFC 8252 7.3); others match exactly. */
export function redirectAllowed(registered: string[], candidate: string): boolean {
  if (registered.includes(candidate)) return true;
  try {
    const c = new URL(candidate);
    if (!isLoopback(c)) return false;
    return registered.some((r) => { try { const u = new URL(r); return u.protocol === c.protocol && u.hostname === c.hostname && u.pathname === c.pathname; } catch { return false; } });
  } catch { return false; }
}

async function fetchClientMetadata(clientId: string): Promise<ClientMetadata> {
  // Workers refuse redirect: "error"; "manual" leaves a 3xx as the response, refused below, so a document is only read from its own URL.
  const res = await fetch(clientId, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5000), redirect: "manual" });
  if (res.status !== 200) throw new Error(`client metadata fetch failed: ${res.status}`);
  const text = await res.text();
  if (text.length > 20_000) throw new Error("client metadata document too large");
  const doc = JSON.parse(text) as Partial<ClientMetadata>;
  if (doc.client_id !== clientId) throw new Error("client metadata client_id does not match its URL");
  return { ...doc, client_id: clientId, redirect_uris: validateRedirectUris(doc.redirect_uris) };
}

async function upsertClient(env: Env, id: string, name: string, origin: string | null, meta: ClientMetadata) {
  await env.DB.prepare(`INSERT INTO oauth_client (id, name, origin, redirect_uris, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET name = excluded.name, origin = excluded.origin, redirect_uris = excluded.redirect_uris, metadata = excluded.metadata`)
    .bind(id, name, origin, JSON.stringify(meta.redirect_uris), JSON.stringify(meta), Date.now()).run();
}

/** The client row for an id, fetching or refreshing a metadata document as needed. */
async function loadClient(env: Env, clientId: string): Promise<ClientRow | null> {
  const row = await env.DB.prepare("SELECT * FROM oauth_client WHERE id = ?").bind(clientId).first<ClientRow>();
  if (!isMetadataUrl(clientId)) return row;
  let fetchedAt = 0;
  try { fetchedAt = Number(JSON.parse(row?.metadata ?? "{}").fetched_at ?? 0); } catch { fetchedAt = 0; }
  if (row && Date.now() - fetchedAt < CLIENT_REFRESH_MS) return row;
  try {
    const meta = await fetchClientMetadata(clientId);
    const u = new URL(clientId);
    await upsertClient(env, clientId, String(meta.client_name ?? u.hostname).slice(0, 80), u.origin, { ...meta, fetched_at: Date.now() });
    return env.DB.prepare("SELECT * FROM oauth_client WHERE id = ?").bind(clientId).first<ClientRow>();
  } catch (err) {
    if (row) return row; // stale is better than none when the document is briefly unreachable
    throw err;
  }
}

/** RFC 7591 registration: a generated id, a public client, no secret. */
async function registerClient(env: Env, body: Record<string, unknown>) {
  const redirect_uris = validateRedirectUris(body.redirect_uris);
  const id = `dyn_${secret(16)}`;
  const name = typeof body.client_name === "string" && body.client_name.trim() ? body.client_name.trim().slice(0, 80) : "Unnamed agent";
  const meta: ClientMetadata = {
    client_id: id, client_name: name, redirect_uris,
    client_uri: typeof body.client_uri === "string" ? body.client_uri : undefined,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none",
    scope: typeof body.scope === "string" ? body.scope : undefined,
  };
  let origin: string | null = null;
  try { origin = new URL(meta.client_uri ?? redirect_uris[0]).origin; } catch { origin = null; }
  if (origin === "null") origin = null;
  await upsertClient(env, id, name, origin, meta);
  return { ...meta, client_id_issued_at: Math.floor(Date.now() / 1000) };
}

// ---- scopes ----

export function parseScopes(scope: string | undefined): Scope[] | null {
  const wanted = (scope ?? "").split(/[\s+]+/).filter(Boolean);
  if (wanted.some((s) => !SCOPE_NAMES.includes(s as Scope))) return null;
  const set = new Set(wanted as Scope[]); set.add("play");
  return SCOPE_NAMES.filter((s) => set.has(s));
}
/** Scopes to ask consent for: names from other vocabularies (openid, email) are dropped; none left means the registered scope, then DEFAULT_SCOPE. */
export function scopesForConsent(requested: string | undefined, registered: string | undefined): Scope[] {
  const pick = (s: string | undefined) => (s ?? "").split(/[\s+]+/).filter((x): x is Scope => SCOPE_NAMES.includes(x as Scope));
  const known = pick(requested), base = known.length ? known : pick(registered).length ? pick(registered) : pick(DEFAULT_SCOPE);
  const set = new Set(base); set.add("play");
  return SCOPE_NAMES.filter((s) => set.has(s));
}

/** The client a token request names, in the body or an HTTP Basic header (RFC 6749 2.3.1); a disagreement names no one. */
export function clientIdOf(form: Record<string, unknown>, authorization: string | null): string | null {
  const inBody = form.client_id ? String(form.client_id) : "";
  let inHeader = "";
  const m = /^Basic\s+(.+)$/i.exec(authorization ?? "");
  if (m) {
    try { const d = atob(m[1].trim()), i = d.indexOf(":"); inHeader = decodeURIComponent((i < 0 ? d : d.slice(0, i)).replace(/\+/g, " ")); } catch { return null; }
  }
  if (inBody && inHeader && inBody !== inHeader) return null;
  return inBody || inHeader || null;
}

async function readForm(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) { const b = await request.json().catch(() => null); return b && typeof b === "object" ? (b as Record<string, unknown>) : {}; }
  const text = await request.text().catch(() => "");
  return Object.fromEntries(new URLSearchParams(text));
}

// ---- tokens ----

export type TokenGrant = { userId: string; clientId: string; clientName: string; scopes: Scope[]; tokenId: string };

/** The grant an access token carries, or null when unknown, expired or revoked. Marks it used. */
export async function tokenGrant(env: Env, token: string): Promise<TokenGrant | null> {
  if (!token.startsWith(ACCESS_PREFIX) || token.length > 120) return null;
  const id = await sha256Hex(token);
  const row = await env.DB.prepare("SELECT t.id, t.user_id, t.client_id, c.name AS client_name, t.scopes, t.expires_at, t.revoked_at FROM oauth_token t JOIN oauth_client c ON c.id = t.client_id WHERE t.id = ?")
    .bind(id).first<{ id: string; user_id: string; client_id: string; client_name: string; scopes: string; expires_at: number; revoked_at: number | null }>();
  if (!row || row.revoked_at || row.expires_at <= Date.now()) return null;
  await env.DB.prepare("UPDATE oauth_token SET last_used_at = ? WHERE id = ?").bind(Date.now(), id).run();
  return { userId: row.user_id, clientId: row.client_id, clientName: row.client_name, scopes: row.scopes.split(" ").filter(Boolean) as Scope[], tokenId: id };
}

async function issueTokens(env: Env, clientId: string, userId: string, scopes: string) {
  const access = ACCESS_PREFIX + secret(), refresh = REFRESH_PREFIX + secret(), accessId = await sha256Hex(access), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO oauth_token (id, client_id, user_id, scopes, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(accessId, clientId, userId, scopes, now, now + ACCESS_TOKEN_MS),
    env.DB.prepare("INSERT INTO oauth_refresh_token (id, access_token_id, client_id, user_id, scopes, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(await sha256Hex(refresh), accessId, clientId, userId, scopes, now, now + REFRESH_TOKEN_MS),
  ]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TOKEN_MS / 1000, refresh_token: refresh, scope: scopes };
}

/** Every live token one client holds for one player, revoked. */
async function revokeGrant(env: Env, userId: string, clientId: string): Promise<void> {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE oauth_token SET revoked_at = ? WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL").bind(now, userId, clientId),
    env.DB.prepare("UPDATE oauth_refresh_token SET revoked_at = ? WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL").bind(now, userId, clientId),
  ]);
}

/** Deletes what has run out (plan 64, rule 6): codes and tokens past their time, and registrations a day old that hold no token or code. A revoked refresh token is kept until it expires, so a replay of it is still recognised. Called on the schedule (server/index.ts). */
export async function cleanupOAuth(env: Env): Promise<Record<string, number>> {
  const now = Date.now(), out: Record<string, number> = {};
  for (const [name, sql, args] of [
    ["oauth_code", "DELETE FROM oauth_code WHERE expires_at <= ?1", [now]],
    ["oauth_token", "DELETE FROM oauth_token WHERE expires_at <= ?1", [now]],
    ["oauth_refresh_token", "DELETE FROM oauth_refresh_token WHERE expires_at <= ?1", [now]],
    ["oauth_client", `DELETE FROM oauth_client WHERE substr(id, 1, 4) = 'dyn_' AND created_at <= ?1
       AND NOT EXISTS (SELECT 1 FROM oauth_refresh_token r WHERE r.client_id = oauth_client.id)
       AND NOT EXISTS (SELECT 1 FROM oauth_token t WHERE t.client_id = oauth_client.id)
       AND NOT EXISTS (SELECT 1 FROM oauth_code c WHERE c.client_id = oauth_client.id)`, [now - UNUSED_CLIENT_MS]],
  ] as [string, string, unknown[]][]) {
    try { out[name] = (await env.DB.prepare(sql).bind(...args).run()).meta.changes ?? 0; } catch (e) { console.error(`cleanup ${name} failed`, e); out[name] = -1; }
  }
  return out;
}

// ---- pages ----

// The consent page in the game's palette and type (AGENTS.md, Visual system).
const page = (title: string, body: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400&display=swap" rel="stylesheet">
<style>:root{--bg:#16161D;--fill:#1C1C26;--fill2:#232330;--lav:#B7B7FF;--cyan:#6FE3E0;--flag:#C6FF00;--dim:#8a8aa8}
body{margin:0;background:var(--bg);color:var(--lav);font:15px/1.5 "IBM Plex Sans",system-ui,sans-serif}main{max-width:480px;margin:0 auto;padding:40px 16px}
.card{background:var(--fill);border:1px solid var(--lav);padding:20px}h1{font:600 15px/1.4 "IBM Plex Mono",monospace;letter-spacing:.06em;text-transform:uppercase;margin:0 0 10px;color:var(--flag)}
.muted{color:var(--dim)}ul{list-style:none;padding:0;margin:16px 0}li{display:flex;gap:12px;padding:8px 0;border-top:1px solid var(--fill2)}
code{font:600 12px "IBM Plex Mono",monospace;color:var(--cyan);min-width:5.5em;text-transform:uppercase;letter-spacing:.06em}
.row{display:flex;gap:10px;margin-top:18px}button{font:600 12px "IBM Plex Mono",monospace;letter-spacing:.06em;text-transform:uppercase;height:36px;padding:0 14px;border:1px solid var(--lav);background:var(--fill2);color:var(--lav);cursor:pointer}
button.primary{background:var(--lav);color:var(--bg)}button:focus-visible{outline:1px solid var(--flag);outline-offset:2px}</style>
<body><main>${body}</main></body></html>`;
const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" } });

type AuthorizeParams = { client_id: string; redirect_uri: string; response_type: string; scope?: string; state?: string; code_challenge: string; code_challenge_method: string; resource: string };
type Saved = { u: string; c: string; r: string; s: Scope[]; st: string; cc: string; res: string; exp: number };

async function validateAuthorize(env: Env, origin: string, p: Partial<AuthorizeParams>): Promise<{ client: ClientRow; scopes: Scope[]; params: AuthorizeParams } | Response> {
  if (!p.client_id) return oauthError(400, "invalid_request", "client_id is required");
  let client: ClientRow | null;
  try { client = await loadClient(env, p.client_id); } catch (e) { return oauthError(400, "invalid_client", `Could not load client metadata: ${(e as Error).message}`); }
  if (!client) return oauthError(400, "invalid_client", "Unknown client");
  if (!p.redirect_uri || !redirectAllowed(JSON.parse(client.redirect_uris) as string[], p.redirect_uri)) return oauthError(400, "invalid_request", "redirect_uri is not registered for this client");
  // From here errors go back to the client.
  if (p.response_type !== "code") return redirectWithError(p.redirect_uri, "unsupported_response_type", "Only code is supported", p.state);
  if (!p.code_challenge || p.code_challenge_method !== "S256") return redirectWithError(p.redirect_uri, "invalid_request", "PKCE with S256 is required", p.state);
  // MCP hosts send the resource indicator (RFC 8707); a generic client may not, and there is one resource.
  const resource = p.resource ?? resourceOf(origin);
  if (resource !== resourceOf(origin) && resource !== `${resourceOf(origin)}/`) return redirectWithError(p.redirect_uri, "invalid_target", `Unknown resource; use ${resourceOf(origin)}`, p.state);
  let registered: string | undefined;
  try { registered = (JSON.parse(client.metadata ?? "{}") as { scope?: string }).scope; } catch { registered = undefined; }
  return { client, scopes: scopesForConsent(p.scope, registered), params: { ...p, resource } as AuthorizeParams };
}

// ---- routes ----

const metadataOf = (iss: string) => ({
  issuer: iss,
  authorization_endpoint: `${iss}/oauth/authorize`,
  token_endpoint: `${iss}/oauth/token`,
  registration_endpoint: `${iss}/oauth/register`,
  revocation_endpoint: `${iss}/oauth/revoke`,
  scopes_supported: SCOPE_NAMES,
  response_types_supported: ["code"],
  response_modes_supported: ["query"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  token_endpoint_auth_methods_supported: ["none"],
  revocation_endpoint_auth_methods_supported: ["none"],
  code_challenge_methods_supported: ["S256"],
  client_id_metadata_document_supported: true,
  resource_indicators_supported: true,
  service_documentation: "https://github.com/arfct/exo-space/blob/main/docs/mcp.md",
});

/** /.well-known/oauth-* and /oauth/*. Null for any other path. */
export async function handleOAuth(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname, iss = originOf(env, request);
  const wellKnown = path.startsWith("/.well-known/oauth-") || path === "/.well-known/openid-configuration";
  if (!wellKnown && !path.startsWith("/oauth/")) return null;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  // RFC 8414, plus the RFC 8414 path-suffixed form some clients try first.
  if (request.method === "GET" && (path === "/.well-known/oauth-authorization-server" || path === "/.well-known/oauth-authorization-server/mcp")) return json(metadataOf(iss), 200, { "cache-control": "public, max-age=3600" });
  // RFC 9728, at the root and at the root plus the resource's path.
  if (request.method === "GET" && (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp")) {
    return json({ resource: resourceOf(iss), authorization_servers: [iss], scopes_supported: SCOPE_NAMES, bearer_methods_supported: ["header"], resource_name: env.SITE_NAME || "exo*space", resource_documentation: "https://github.com/arfct/exo-space/blob/main/docs/mcp.md" }, 200, { "cache-control": "public, max-age=3600" });
  }
  if (wellKnown) return json({ error: "not found" }, 404);

  if (path === "/oauth/authorize" && request.method === "GET") {
    const v = await validateAuthorize(env, iss, Object.fromEntries(url.searchParams) as Partial<AuthorizeParams>);
    if (v instanceof Response) return v;
    const user = await sessionUser(env, request);
    const handle = user ? await handleOf(env, user.id).catch(() => null) : null;
    // Not signed in, or no handle yet (the ship is named for it): the game's gate, then back here.
    if (!user || !handle) return new Response(null, { status: 302, headers: { location: `/w/home?next=${encodeURIComponent(path + url.search)}`, "cache-control": "no-store" } });
    const saved: Saved = { u: user.id, c: v.client.id, r: v.params.redirect_uri, s: v.scopes, st: v.params.state ?? "", cc: v.params.code_challenge, res: v.params.resource, exp: Date.now() + CONSENT_MS };
    const csrf = await sign(env.BETTER_AUTH_SECRET, JSON.stringify(saved));
    const from = v.client.origin ? ` <span class="muted">(${escape(v.client.origin)})</span>` : "";
    return html(page(`Connect to ${env.SITE_NAME}`, `<div class="card"><h1>Connect ${escape(v.client.name)}</h1>${from ? `<p class="muted">${from}</p>` : ""}
<p class="muted">Signed in as <strong>${escape(handle)}</strong>. The agent flies your ship, <strong>${escape(handle)}</strong>, as you; what it does shows in the log under your name, marked (via agent). It will be able to:</p>
<ul>${v.scopes.map((s) => `<li><code>${s}</code><span>${escape(SCOPES.find((x) => x.name === s)!.line.replace("<HANDLE>", handle))}</span></li>`).join("")}</ul>
<p class="muted">Disconnect it any time in Settings, Agent access.</p>
<form method="post" action="/oauth/authorize"><input type="hidden" name="csrf" value="${escape(csrf)}">
<div class="row"><button class="primary" name="decision" value="allow" type="submit">Allow</button><button name="decision" value="deny" type="submit">Cancel</button></div></form></div>`));
  }

  if (path === "/oauth/authorize" && request.method === "POST") {
    const form = await readForm(request);
    const user = await sessionUser(env, request);
    if (!user) return oauthError(401, "access_denied", "Sign in first");
    const payload = await verify(env.BETTER_AUTH_SECRET, String(form.csrf ?? ""));
    const saved = payload ? (JSON.parse(payload) as Saved) : null;
    if (!saved || saved.u !== user.id || saved.exp < Date.now()) return oauthError(400, "invalid_request", "The consent form expired; start again from the agent");
    if (form.decision !== "allow") return redirectWithError(saved.r, "access_denied", "The player declined", saved.st || undefined);
    const code = secret(), now = Date.now();
    await env.DB.prepare("INSERT INTO oauth_code (id, client_id, user_id, scopes, redirect_uri, code_challenge, resource, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(await sha256Hex(code), saved.c, saved.u, saved.s.join(" "), saved.r, saved.cc, saved.res, now, now + CODE_MS).run();
    const u = new URL(saved.r);
    u.searchParams.set("code", code);
    if (saved.st) u.searchParams.set("state", saved.st);
    return new Response(null, { status: 302, headers: { location: u.toString(), "cache-control": "no-store" } });
  }

  if (path === "/oauth/token" && request.method === "POST") {
    const allowed = await limit(env, `oauth-token:ip:${clientIp(request)}`, TOKEN_PER_IP, TOKEN_WINDOW_MS);
    if (!allowed.ok) return tooMany(allowed.retryAfter, CORS);
    const form = await readForm(request), grant = String(form.grant_type ?? "");
    const clientId = clientIdOf(form, request.headers.get("authorization"));
    if (!clientId) return oauthError(400, "invalid_client", "client_id is required");
    if (grant === "authorization_code") {
      const code = String(form.code ?? ""), verifier = String(form.code_verifier ?? ""), redirectUri = String(form.redirect_uri ?? "");
      if (!code || !verifier) return oauthError(400, "invalid_request", "code and code_verifier are required");
      const row = await env.DB.prepare("SELECT * FROM oauth_code WHERE id = ?").bind(await sha256Hex(code))
        .first<{ id: string; client_id: string; user_id: string; scopes: string; redirect_uri: string; code_challenge: string; resource: string | null; expires_at: number; used_at: number | null }>();
      if (!row || row.client_id !== clientId) return oauthError(400, "invalid_grant", "Unknown code");
      if (row.used_at || row.expires_at <= Date.now()) return oauthError(400, "invalid_grant", "Code expired or already used");
      if (redirectUri && redirectUri !== row.redirect_uri) return oauthError(400, "invalid_grant", "redirect_uri does not match");
      if ((await pkceChallenge(verifier)) !== row.code_challenge) return oauthError(400, "invalid_grant", "PKCE verification failed");
      const resource = form.resource ? String(form.resource) : null;
      if (resource && row.resource && resource !== row.resource && `${resource}/` !== row.resource && resource !== `${row.resource}/`) return oauthError(400, "invalid_target", "resource does not match the authorization");
      // Single use: the update only lands once, so a raced second exchange gets nothing.
      const used = await env.DB.prepare("UPDATE oauth_code SET used_at = ? WHERE id = ? AND used_at IS NULL").bind(Date.now(), row.id).run();
      if (!used.meta.changes) return oauthError(400, "invalid_grant", "Code expired or already used");
      return json(await issueTokens(env, row.client_id, row.user_id, row.scopes));
    }
    if (grant === "refresh_token") {
      const refresh = String(form.refresh_token ?? "");
      if (!refresh) return oauthError(400, "invalid_request", "refresh_token is required");
      const row = await env.DB.prepare("SELECT * FROM oauth_refresh_token WHERE id = ?").bind(await sha256Hex(refresh))
        .first<{ id: string; access_token_id: string; client_id: string; user_id: string; scopes: string; expires_at: number; revoked_at: number | null }>();
      if (!row || row.client_id !== clientId) return oauthError(400, "invalid_grant", "Unknown refresh token");
      // A rotated token presented again means two parties hold the grant: all of it is revoked, the tokens issued since included.
      if (row.revoked_at) { await revokeGrant(env, row.user_id, row.client_id); return oauthError(400, "invalid_grant", "Refresh token expired or revoked"); }
      if (row.expires_at <= Date.now()) return oauthError(400, "invalid_grant", "Refresh token expired or revoked");
      const granted = row.scopes.split(" ") as Scope[], requested = form.scope ? parseScopes(String(form.scope)) : null;
      const scopes = requested ? requested.filter((s) => granted.includes(s)) : granted;
      // Rotation: the old refresh token and its access token are revoked.
      const now = Date.now();
      const r = await env.DB.prepare("UPDATE oauth_refresh_token SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, row.id).run();
      if (!r.meta.changes) return oauthError(400, "invalid_grant", "Refresh token expired or revoked");
      await env.DB.prepare("UPDATE oauth_token SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, row.access_token_id).run();
      return json(await issueTokens(env, row.client_id, row.user_id, scopes.join(" ")));
    }
    return oauthError(400, "unsupported_grant_type", "Use authorization_code or refresh_token");
  }

  if (path === "/oauth/register" && request.method === "POST") {
    const allowed = await limit(env, `oauth-register:ip:${clientIp(request)}`, REGISTER_PER_IP, REGISTER_WINDOW_MS);
    if (!allowed.ok) return tooMany(allowed.retryAfter, CORS);
    let body: Record<string, unknown>;
    try { body = (await request.json()) as Record<string, unknown>; } catch { return oauthError(400, "invalid_client_metadata", "Body must be JSON"); }
    try { return json(await registerClient(env, body), 201); } catch (e) { return oauthError(400, "invalid_redirect_uri", (e as Error).message); }
  }

  if (path === "/oauth/revoke" && request.method === "POST") {
    const form = await readForm(request), token = String(form.token ?? "");
    if (!token) return oauthError(400, "invalid_request", "token is required");
    const id = await sha256Hex(token), now = Date.now(), clientId = form.client_id ? String(form.client_id) : null;
    // RFC 7009: revoke the token and what was issued with it; an unknown token still answers 200.
    const refresh = await env.DB.prepare("SELECT access_token_id, client_id FROM oauth_refresh_token WHERE id = ?").bind(id).first<{ access_token_id: string; client_id: string }>();
    if (refresh && (!clientId || refresh.client_id === clientId)) {
      await env.DB.batch([
        env.DB.prepare("UPDATE oauth_refresh_token SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, id),
        env.DB.prepare("UPDATE oauth_token SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, refresh.access_token_id),
      ]);
    } else {
      const access = await env.DB.prepare("SELECT client_id FROM oauth_token WHERE id = ?").bind(id).first<{ client_id: string }>();
      if (access && (!clientId || access.client_id === clientId)) {
        await env.DB.batch([
          env.DB.prepare("UPDATE oauth_token SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, id),
          env.DB.prepare("UPDATE oauth_refresh_token SET revoked_at = ? WHERE access_token_id = ? AND revoked_at IS NULL").bind(now, id),
        ]);
      }
    }
    return new Response(null, { status: 200, headers: CORS });
  }

  return json({ error: "not found" }, 404);
}

// ---- Settings, Agent access: the agents a player has connected ----

/** GET /api/me/agents lists the connected agents; DELETE /api/me/agents/<client id> disconnects one. Null for any other path. */
export async function handleConnectedAgents(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path !== "/api/me/agents" && !path.startsWith("/api/me/agents/")) return null;
  const refused = refuseForeignOrigin(request, env);
  if (refused) return refused;
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "sign in first" }, 401);
  const now = Date.now();
  if (path === "/api/me/agents" && request.method === "GET") {
    // One row per client with a live refresh token: what it may do, when it connected and was last used.
    const { results } = await env.DB.prepare(
      `SELECT c.id, c.name, c.origin, MIN(r.created_at) AS connected_at,
              (SELECT MAX(t.last_used_at) FROM oauth_token t WHERE t.client_id = c.id AND t.user_id = ?1) AS last_used_at,
              (SELECT r2.scopes FROM oauth_refresh_token r2 WHERE r2.client_id = c.id AND r2.user_id = ?1 AND r2.revoked_at IS NULL AND r2.expires_at > ?2 ORDER BY r2.created_at DESC LIMIT 1) AS scopes
       FROM oauth_refresh_token r JOIN oauth_client c ON c.id = r.client_id
       WHERE r.user_id = ?1 AND r.revoked_at IS NULL AND r.expires_at > ?2
       GROUP BY c.id ORDER BY connected_at`,
    ).bind(user.id, now).all<{ id: string; name: string; origin: string | null; connected_at: number; last_used_at: number | null; scopes: string }>();
    return json({ agents: results.map((a) => ({ ...a, scopes: (a.scopes ?? "").split(" ").filter(Boolean) })) });
  }
  if (request.method === "DELETE" && path.startsWith("/api/me/agents/")) {
    const clientId = decodeURIComponent(path.slice("/api/me/agents/".length));
    if (!clientId || clientId.length > 512) return json({ error: "not found" }, 404);
    const [a, r] = await env.DB.batch([
      env.DB.prepare("UPDATE oauth_token SET revoked_at = ? WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL").bind(now, user.id, clientId),
      env.DB.prepare("UPDATE oauth_refresh_token SET revoked_at = ? WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL").bind(now, user.id, clientId),
    ]);
    return a.meta.changes || r.meta.changes ? json({ ok: true }) : json({ error: "not found" }, 404);
  }
  return json({ error: "not found" }, 404);
}
