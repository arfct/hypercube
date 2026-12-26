// exo*space inside Discord (server/discord.ts). Discord opens the page at / with frame_id,
// instance_id and platform in the query. The SDK's authorize command gives a code, and the Worker
// trades it for the channel's world, the player's account and a ticket. main.js imports `discord`
// from here: null in a browser; inside Discord, the session, and nothing else runs until it is known.
const inDiscord = () => {
  if (typeof location === "undefined") return false;
  const q = new URLSearchParams(location.search);
  return location.pathname === "/" && ["frame_id", "instance_id", "platform"].every((k) => q.has(k));
};

function status(text) {
  let e = document.getElementById("discordStatus");
  if (!e) { e = document.createElement("div"); e.id = "discordStatus"; e.setAttribute("role", "status"); document.body.append(e); }
  e.textContent = text;
}

async function join() {
  document.documentElement.classList.add("discord");
  status("JOINING THE CHANNEL'S UNIVERSE");
  try {
    const config = await (await fetch("/api/config")).json();
    if (!config.discord) throw new Error("Discord is not set up here");
    // Its own bundle (scripts/build-client.mjs), so a browser never loads the SDK.
    const { DiscordSDK } = await import(/* @vite-ignore */ new URL("/dist/discord-sdk.js", location.origin).href);
    const sdk = new DiscordSDK(config.discord, { disableConsoleLogOverride: true });
    await sdk.ready();
    const { code } = await sdk.commands.authorize({ client_id: config.discord, response_type: "code", state: "", prompt: "none", scope: ["identify"] });
    const res = await fetch("/api/discord/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, instanceId: sdk.instanceId }) });
    const session = await res.json().catch(() => null);
    if (!res.ok || !session) throw new Error(session?.error || `HTTP ${res.status}`);
    // Small: picture-in-picture (1) or a tile in the call's grid (2). The controls step aside (index.html).
    sdk.subscribe("ACTIVITY_LAYOUT_MODE_UPDATE", ({ layout_mode }) => document.documentElement.classList.toggle("discord-small", layout_mode === 1 || layout_mode === 2)).catch((e) => console.warn("Discord layout mode", e));
    document.getElementById("discordStatus").remove();
    return session;
  } catch (e) {
    status(`COULD NOT JOIN FROM DISCORD: ${String(e?.message ?? e).toUpperCase()}. CLOSE THE ACTIVITY AND OPEN IT AGAIN`);
    return new Promise(() => {});
  }
}

export const discord = inDiscord() ? await join() : null;
