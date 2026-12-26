// A stand-in for Discord, after Wildcard's scripts/discord-harness.mjs: a page that frames two players
// into one Activity instance in one voice channel, answering the Embedded App SDK's messages as the
// Discord client does, and Discord's API for the Worker (token, @me, activity instances). Each load of
// the page is a new launch in the same channel. The SDK accepts http://localhost:3333 as Discord, so the
// page works only on that port; the API works on any. Nothing here talks to Discord.
// By hand: node scripts/lib/discord-stand-in.mjs [http://localhost:8787], with these in .dev.vars:
//   DISCORD_CLIENT_ID=harness  DISCORD_CLIENT_SECRET=harness-secret  DISCORD_BOT_TOKEN=harness-bot
//   DISCORD_API=http://localhost:3333/api/v10
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

export const PLAYERS = [
  { id: "100000000000000001", username: "ada", global_name: "Ada" },
  { id: "100000000000000002", username: "grace", global_name: "Grace" },
  { id: "100000000000000003", username: "ada2", global_name: "Ada" }, // the same display name, and in no instance's page
];
export const vars = (port) => ({ DISCORD_CLIENT_ID: "harness", DISCORD_CLIENT_SECRET: "harness-secret", DISCORD_BOT_TOKEN: "harness-bot", DISCORD_API: `http://localhost:${port}/api/v10` });

const user = (p) => ({ ...p, discriminator: "0", avatar: null, bot: false, flags: 0 });
const page = (app, instance) => `<!doctype html><meta charset="utf-8"><title>Discord stand-in</title>
<style>body{margin:0;background:#313338}main{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;height:calc(100vh - 16px)}iframe{width:100%;height:100%;border:0;border-radius:8px}</style>
<main>${[0, 1].map((i) => `<iframe id="f${i}" allow="autoplay" src="${app}/?frame_id=frame-${i}&instance_id=${instance}&platform=desktop"></iframe>`).join("")}</main>
<script>
const users = ${JSON.stringify(PLAYERS.slice(0, 2).map(({ id, username }) => ({ id, username, discriminator: "0" })))};
const frames = users.map((_, i) => document.getElementById("f" + i)), layout = new Map();
window.setLayout = (i, mode) => frames[i].contentWindow.postMessage([1, { cmd: "DISPATCH", evt: "ACTIVITY_LAYOUT_MODE_UPDATE", nonce: null, data: { layout_mode: mode } }], layout.get(i));
addEventListener("message", async (event) => {
  const i = frames.findIndex((f) => f.contentWindow === event.source);
  if (i < 0 || !Array.isArray(event.data)) return;
  const [op, data] = event.data, reply = (m) => event.source.postMessage([1, m], event.origin);
  if (op === 0) {
    await fetch("/join?instance=${instance}&player=" + i, { method: "POST" });
    reply({ cmd: "DISPATCH", evt: "READY", nonce: null, data: { v: 1, config: { api_endpoint: "//discord.com/api", environment: "production", cdn_host: "cdn.discordapp.com" }, user: users[i] } });
  } else if (op === 1 && data.cmd === "AUTHORIZE") {
    reply({ cmd: data.cmd, evt: null, nonce: data.nonce, data: await (await fetch("/code?player=" + i, { method: "POST" })).json() });
  } else if (op === 1) {
    if (data.evt === "ACTIVITY_LAYOUT_MODE_UPDATE") layout.set(i, event.origin);
    reply({ cmd: data.cmd, evt: null, nonce: data.nonce, data: data.cmd === "SUBSCRIBE" ? { evt: data.evt } : null });
  }
});
</script>`;

/** @returns the stand-in: its origin, code(player) and launch(channel, players) for tests with no page, and stop(). */
export async function startDiscord({ port = 3333, app = "" } = {}) {
  const codes = new Map(), tokens = new Map(), instances = new Map();
  let appOrigin = app;
  const code = (i) => { const c = `code-${randomUUID()}`; codes.set(c, PLAYERS[i]); return c; };
  const launch = (channel, players = []) => { const id = `i-${randomUUID()}-${channel}`; instances.set(id, { location: channel, users: new Set(players.map((i) => PLAYERS[i].id)) }); return id; };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x"), send = (status, body, type = "application/json") => { res.writeHead(status, { "content-type": type }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
    const player = () => Number(url.searchParams.get("player"));
    if (url.pathname === "/") return send(200, page(appOrigin, launch("gc-10-20")), "text/html");
    if (url.pathname === "/join") { instances.get(url.searchParams.get("instance"))?.users.add(PLAYERS[player()].id); return send(200, {}); }
    if (url.pathname === "/code") return send(200, { code: code(player()) });
    if (url.pathname === "/api/v10/oauth2/token") {
      let text = ""; for await (const c of req) text += c;
      const form = new URLSearchParams(text), who = codes.get(form.get("code"));
      codes.delete(form.get("code"));
      if (!who || form.get("client_id") !== "harness" || form.get("client_secret") !== "harness-secret" || form.get("grant_type") !== "authorization_code") return send(400, { error: "invalid_grant" });
      const token = `token-${randomUUID()}`; tokens.set(token, who);
      return send(200, { access_token: token, token_type: "Bearer", expires_in: 604800, scope: "identify" });
    }
    if (url.pathname === "/api/v10/users/@me") { const who = tokens.get((req.headers.authorization ?? "").replace(/^Bearer /, "")); return who ? send(200, user(who)) : send(401, {}); }
    const m = /^\/api\/v10\/applications\/harness\/activity-instances\/([^/]+)$/.exec(url.pathname);
    if (m && req.headers.authorization === "Bot harness-bot") {
      const it = instances.get(decodeURIComponent(m[1]));
      return it ? send(200, { application_id: "harness", instance_id: decodeURIComponent(m[1]), launch_id: "1", location: { id: it.location, kind: "gc" }, users: [...it.users] }) : send(404, {});
    }
    send(404, { error: "not found" });
  });
  await new Promise((ok, bad) => { server.once("error", bad); server.listen(port, ok); });
  return { origin: `http://localhost:${port}`, code, launch, frame: (origin) => { appOrigin = origin; }, stop: () => { server.closeAllConnections(); server.close(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const d = await startDiscord({ app: process.argv[2] ?? "http://localhost:8787" });
  console.log(`Discord stand-in on ${d.origin}`);
}
