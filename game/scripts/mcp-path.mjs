// Plan 53's exit test: an agent plays over MCP. Two modes.
//   node scripts/mcp-path.mjs
//     In process (in npm test): the tools in sim/agent.ts on a fresh world. The agent ship looks, is
//     refused with the validator's own string, flies to a planet, lands, mines a field and sees its
//     cargo rise, builds on the hub from its pool, and reads the log.
//   node scripts/mcp-path.mjs --url http://localhost:8816 --codes http://127.0.0.1:8916 [--world <id>, default a fresh one]
//     Against a local Worker (wrangler dev with DEV_LOG_OTP, and a code server reading its log): signs
//     in by code, makes an agent key through the Settings route, then initialize, tools/list, look,
//     fly_to, land, mine over HTTP until the cargo rises, and revokes the key (then refused with 401).
import { createWorld, spawnShip, step, DT, canDescend, hubStructure, cargoOf, STRUCTURE_CELLS, STRUCTURE_LAYERS } from "../client/sim/index.js";
import { runTool, agentShipName, AGENT_TOOLS } from "../client/sim/agent.js";

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
let failed = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? `: ${extra}` : ""}`); if (!ok) failed++; };

const url = arg("url");
if (!url) inProcess(); else await live(url, arg("codes") ?? "http://127.0.0.1:8916", arg("world") ?? `mcp-${Date.now().toString(36)}`);
if (failed) { console.log(`${failed} failed`); process.exit(1); }

function inProcess() {
  const state = createWorld("mcp-path", Date.now());
  const ship = spawnShip(state, agentShipName("ACE"));
  const call = (tool, args = {}) => runTool(state, ship, tool, args);
  const runUntil = (done, limit) => { const t0 = state.t; while (!done() && state.t - t0 < limit) step(state, DT); return state.t - t0; };

  check("the agent ship is named <HANDLE>-AI", ship.name === "ACE-AI");
  check("every tool has a name, a description and an object schema", AGENT_TOOLS.every((t) => t.name && t.description && t.inputSchema.type === "object"));
  let l = call("look").data;
  check("look: docked at the hub with nothing to unload and a goal", l.ship.where === "DOCKED AT THE HUB" && l.ship.unloadable === 0 && l.goal.startsWith("Fly to"), `${l.ship.where}; ${l.goal}`);
  check("look: land is greyed with the validator's reason", l.actions.land === canDescend(state, ship), l.actions.land);
  const refused = call("land");
  check("a refused land returns the same string as the validator", !refused.ok && refused.text === canDescend(state, ship), refused.text);
  check("fly_to an unknown place is refused", !call("fly_to", { target: "nowhere" }).ok);
  const m = call("map").data;
  check("map: bodies, lanes and the hub", m.bodies.length > 0 && m.lanes.length > 0 && m.hub, `${m.bodies.length} bodies, ${m.lanes.length} lanes`);

  // Build on the hub from its pool: one Light armor in a free cell of the top layer.
  const hub = hubStructure(state), taken = new Set(hub.pieces.map((q) => `${q.x},${q.y},${q.z}`));
  let cell = null;
  for (let z = STRUCTURE_LAYERS - 1; z >= 1 && !cell; z--) for (let x = 0; x < STRUCTURE_CELLS && !cell; x++) for (let y = 0; y < STRUCTURE_CELLS && !cell; y++) if (!taken.has(`${x},${y},${z}`)) cell = { x, y, z };
  const before = hub.pieces.length, short = call("build", { structure: "hub", ...cell, block: "armor" });
  check("build: a weld the pool cannot pay is refused and the frame taken back", !short.ok && short.text.startsWith("NEED 1 ALUMINUM INGOT") && hub.pieces.length === before, short.text);
  hub.items["Aluminum ingot"] = 2;
  const b = call("build", { structure: "hub", ...cell, block: "armor" });
  check("build: a Light armor placed and welded on the hub from its pool", b.ok && hub.pieces.length === before + 1 && hub.pieces.at(-1).welded && hub.items["Aluminum ingot"] === 1, b.text);
  check("build: an unknown block is refused", call("build", { structure: "hub", ...cell, block: "warp core" }).text === "NO SUCH BLOCK");
  const again = call("build", { structure: "hub", ...cell, block: "armor" });
  check("build: a taken cell is refused with the validator's string", !again.ok && again.text === "CELL TAKEN", again.text);

  const target = l.bodies.find((p) => !p.moonOf);
  const f = call("fly_to", { target: target.name });
  check(`fly_to ${target.name} gives the order`, f.ok && ship.order?.kind === "go", f.text);
  const flight = runUntil(() => ship.holding === target.id && !ship.order, 600);
  check(`the ship arrives in ${target.name}'s space`, ship.holding === target.id, `${flight.toFixed(1)} s`);
  l = call("look").data;
  check("look: holding, land open", l.ship.where.startsWith("HOLDING") && l.actions.land === null, l.goal);
  const d = call("land");
  check("land descends to the surface", d.ok && ship.surface === target.id, d.text);
  l = call("look").data;
  check("look: fields in range with ore", l.fields?.length > 0, JSON.stringify(l.fields?.[0]));
  const base = cargoOf(ship), mi = call("mine");
  check("mine gives a scoop order on a field", mi.ok && ship.order?.kind === "scoop" && Number.isInteger(ship.order.field), mi.text);
  const mining = runUntil(() => cargoOf(ship) >= base + 3, 600);
  check("the cargo rises", cargoOf(ship) >= base + 3, `${base} -> ${cargoOf(ship)} after ${mining.toFixed(1)} s, ${JSON.stringify(ship.items)}`);
  l = call("look").data;
  check("look reports the cargo", l.ship.carried === cargoOf(ship), JSON.stringify(l.ship.cargo));
  const log = call("away_log", { lines: 5 });
  check("away_log returns the newest lines", log.ok && log.data.lines.length > 0 && log.data.lines.length <= 5, log.data.lines.at(-1));
}

async function live(origin, codes, world) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let cookie = "";
  const http = async (method, path, body, headers = {}) => {
    const res = await fetch(origin + path, { method, headers: { origin, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    let data = null; try { data = await res.json(); } catch {}
    return { status: res.status, data, headers: res.headers };
  };
  const email = "mcp-path@example.com";
  // Better Auth refuses a POST without the page's origin.
  await http("POST", "/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
  await sleep(1500);
  const code = (await (await fetch(codes)).text()).trim();
  const s = await http("POST", "/api/auth/sign-in/email-otp", { email, otp: code });
  check("signed in by code", s.status === 200 && cookie.includes("better-auth"), `code ${code}`);
  await http("PUT", "/api/me/handle", { handle: "MCPPATH" });
  const made = await http("POST", "/api/me/agent-tokens");
  check("an agent key made through the Settings route", made.status === 201 && made.data?.token?.startsWith("exo_"), made.data?.prefix);
  const key = made.data.token;
  const list = await http("GET", "/api/me/agent-tokens");
  check("the key is listed by prefix, without the key", list.data?.tokens?.some((t) => t.id === made.data.id && !("token" in t) && !("hash" in t)));

  let id = 0;
  const rpc = async (method, params, k = key) => {
    const res = await fetch(`${origin}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${k}`, "mcp-protocol-version": "2025-06-18" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) });
    let data = null; try { data = await res.json(); } catch {}
    return { status: res.status, data };
  };
  const tool = async (name, args = {}) => { const r = await rpc("tools/call", { name, arguments: { world, ...args } }); return r.data?.result; };

  check("no key is refused with 401", (await rpc("tools/list", {}, "")).status === 401);
  check("a GET is refused with 405", (await fetch(`${origin}/mcp`)).status === 405);
  const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "mcp-path", version: "1" } });
  check("initialize", init.data?.result?.serverInfo?.name === "exospace" && init.data.result.capabilities.tools, init.data?.result?.protocolVersion);
  const note = await fetch(`${origin}/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) });
  check("a notification is accepted with 202", note.status === 202);
  const tools = await rpc("tools/list", {});
  const names = tools.data?.result?.tools?.map((t) => t.name) ?? [];
  check("tools/list", ["look", "map", "fly_to", "land", "mine", "haul", "build"].every((n) => names.includes(n)), names.join(", "));

  let l = (await tool("look")).structuredContent;
  check("look: the agent ship is MCPPATH-AI", l?.ship?.name === "MCPPATH-AI", l?.ship?.where);
  // From the hub (first run) or wherever an earlier run left it: launch and fly to the nearest planet.
  if (l.ship.where.startsWith("ON THE SURFACE")) { await tool("launch"); l = (await tool("look")).structuredContent; }
  const target = l.bodies.find((p) => !p.moonOf);
  if (!l.ship.where.startsWith(`HOLDING IN ${target.name}`)) {
    const f = await tool("fly_to", { target: target.id });
    check(`fly_to ${target.name}`, !f.isError, f.content[0].text);
    const t0 = Date.now();
    while (Date.now() - t0 < 180_000) { await sleep(2000); l = (await tool("look")).structuredContent; if (!l.ship.order && l.ship.where.startsWith("HOLDING")) break; }
    check(`arrived in ${target.name}'s space`, l.ship.where.startsWith("HOLDING"), `${((Date.now() - t0) / 1000).toFixed(0)} s wall, ${l.ship.where}`);
  }
  const d = await tool("land");
  check("land", !d.isError, d.content[0].text);
  const before = (await tool("look")).structuredContent.ship.carried;
  const mi = await tool("mine");
  check("mine", !mi.isError, mi.content[0].text);
  const t1 = Date.now();
  // A field behind rock can take a few minutes of driving on some seeds.
  while (Date.now() - t1 < 300_000) { await sleep(2000); l = (await tool("look")).structuredContent; if (l.ship.carried > before) break; }
  check("the cargo rises", l.ship.carried > before, `${before} -> ${l.ship.carried} ${JSON.stringify(l.ship.cargo)} in ${((Date.now() - t1) / 1000).toFixed(0)} s, ${l.ship.order?.exe ?? "no order"}, ${l.ship.where}`);
  const bad = await tool("dock");
  check("a refused action comes back as a tool error with the reason", bad.isError && /^[A-Z' ]+/.test(bad.content[0].text), bad.content[0].text);

  const burst = await Promise.all(Array.from({ length: 35 }, () => tool("map")));
  const limited = burst.filter((r) => r?.isError && r.content[0].text.startsWith("RATE LIMITED"));
  check("a burst past the rate is refused with RATE LIMITED", limited.length > 0, `${limited.length} of 35: ${limited[0]?.content[0].text}`);
  const del = await http("DELETE", `/api/me/agent-tokens/${made.data.id}`);
  check("the key is revoked", del.status === 200);
  check("a revoked key is refused with 401", (await rpc("tools/list", {})).status === 401);
}
