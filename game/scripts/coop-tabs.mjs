// Two signed-in players in one headless Chrome, each in its own browser context (its own cookies),
// for the collaboration views (plan 23, Access and crew). Signs both in through the email-code gate,
// reading each code from a code server over the dev log (scripts/otp-code-server.py in the shared
// skill, or any server that answers GET with the last code), then runs a scenario and screenshots.
// Usage: node scripts/coop-tabs.mjs <origin> <world> <outDir> <codeUrl> [scenario] [chromePort]
// scenario: access (Alice founds a base, adds Bob, closes it; both Core panels shot)
//           chat (Alice types a line with /, Bob answers and then floods; a reload reads the kept lines)
//           invite (Alice founds and closes a base and copies its invite; Bob opens the link and joins)
//           crew (Bob flies to a planet; Alice pings it with G; both views shot with the crew panel)
//           navaids (issue 192: Alice on the surface with the compass; Bob drives off; Alice at the planet,
//           system and galaxy levels with Bob's mark and label)
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [, , origin = "http://localhost:8787", world = "coop", outDir = "coop-shots", codeUrl = "http://127.0.0.1:8899/", scenario = "access", portArg = "9415"] = process.argv;
const PORT = Number(portArg), W = 1200, H = 800;
mkdirSync(outDir, { recursive: true });
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "coop-tabs-"))}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`,
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
for (let i = 0; i < 50 && !browser; i++) { try { browser = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(200); } }

function cdp(url) {
  const ws = new WebSocket(url); let id = 0; const pending = new Map(), logs = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  return { open: new Promise((r) => ws.addEventListener("open", r)), send, logs };
}
const top = cdp(browser); await top.open;

async function player(email, handle) {
  const ctx = (await top.send("Target.createBrowserContext", { disposeOnDetach: false })).result.browserContextId;
  const target = (await top.send("Target.createTarget", { url: "about:blank", browserContextId: ctx })).result.targetId;
  const page = cdp(`ws://127.0.0.1:${PORT}/devtools/page/${target}`); await page.open;
  await page.send("Runtime.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
  await page.send("Page.navigate", { url: `${origin}/w/${world}` });
  const run = async (expr) => { const r = await page.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log(handle, "eval error", JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
  const shot = async (name) => { await page.send("Page.bringToFront"); await sleep(500); const s = await page.send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, name); writeFileSync(f, Buffer.from(s.result.data, "base64")); console.log("saved", f); };
  await sleep(2500);
  const signed = await run(`(async () => {
    const sl = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (id) => document.getElementById(id);
    for (let i = 0; i < 40 && $("gate").classList.contains("hidden"); i++) await sl(250);
    if ($("gate").classList.contains("hidden")) return "no gate";
    $("emailInput").value = ${JSON.stringify(email)}; $("gateEmail").requestSubmit(); await sl(2500);
    return "sent";
  })()`);
  // The code is read here, not in the page: Chrome's local network access refuses a page's fetch to another loopback origin.
  const code = signed === "sent" ? await (await fetch(codeUrl)).text() : "";
  if (code) await run(`(async () => {
    const sl = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (id) => document.getElementById(id);
    $("codeInput").value = ${JSON.stringify(code)}; $("gateCode").requestSubmit(); await sl(2500);
    if (!$("gateHandle").hidden) { $("handleInput").value = ${JSON.stringify(handle)}; $("gateHandle").requestSubmit(); await sl(2500); }
  })()`);
  console.log(handle, "signed in:", signed, code ? "code " + code : "no code");
  for (let i = 0; i < 40 && !(await run(`window.__dbg && window.__dbg("coop")?.me?.id`)); i++) await sleep(250);
  const dbg = (what, arg) => run(`window.__dbg(${JSON.stringify(what)}, ${JSON.stringify(arg ?? null)})`);
  const key = async (code, text = "") => { for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, code, key: text, text: type === "keyDown" ? text : undefined }); };
  const type = async (text) => { await page.send("Input.insertText", { text }); };
  return { run, shot, dbg, page, key, type };
}
// Waits until a test on the player's coop record holds, up to ms.
async function until(p, test, ms = 90000) { const t0 = Date.now(); for (;;) { const c = await p.dbg("coop"); if (c && test(c)) return c; if (Date.now() - t0 > ms) return null; await sleep(500); } }
const clickRow = (p, text) => p.run(`(() => { const b = [...document.querySelectorAll("#computerMenu .row")].find((r) => r.querySelector(".t").textContent === ${JSON.stringify(text)}); if (b) b.click(); return !!b; })()`);

const alice = await player("alice@example.com", "ALICE"), bob = await player("bob@example.com", "BOB");
if (scenario === "access") {
  const c = await alice.dbg("coop"), target = c.planets.at(-1).id;
  for (const p of [alice, bob]) await p.dbg("send", { type: "order", kind: "go", target });
  const ha = await until(alice, (x) => x.me.holding === target), hb = await until(bob, (x) => x.me.holding === target);
  console.log("holding:", !!ha, !!hb);
  await alice.dbg("send", { type: "found" });
  const withBase = await until(alice, (x) => x.structures.some((s) => s.access && s.access.owner && s.access.owner.name === "ALICE"));
  const base = withBase.structures.find((s) => s.access && s.access.owner && s.access.owner.name === "ALICE");
  console.log("base:", base.id, base.name);
  await alice.dbg("focus", { kind: "structure", id: base.id }); await sleep(2500);
  await alice.dbg("menu", "more"); await sleep(300);
  await alice.run(`[...document.querySelectorAll("#menu .row")].find((r) => r.textContent.includes("Computer"))?.click()`); await sleep(800);
  await alice.shot("access-1-owner-open.png");
  console.log("add bob:", await clickRow(alice, "BOB")); await sleep(800);
  console.log("bob to visitor:", await clickRow(alice, "BOB")); await sleep(800);
  console.log("close:", await clickRow(alice, "Open to all")); await sleep(1200);
  await alice.shot("access-2-owner-closed.png");
  const r = await bob.dbg("send", { type: "dock" }); await sleep(1500);
  console.log("bob docked:", JSON.stringify((await bob.dbg("coop")).me.pad));
  await bob.dbg("focus", { kind: "structure", id: base.id }); await sleep(2500);
  await bob.dbg("menu", "more"); await sleep(300);
  await bob.run(`[...document.querySelectorAll("#menu .row")].find((r) => r.textContent.includes("Computer"))?.click()`); await sleep(800);
  await bob.shot("access-3-visitor.png");
  console.log("log:", (await alice.dbg("coop")).log.join(" | "));
}
if (scenario === "crew") {
  const c = await alice.dbg("coop"), target = c.planets[0].id;
  await bob.dbg("send", { type: "order", kind: "go", target }); await sleep(4000);
  await alice.dbg("select", { kind: "planet", id: target, field: null }); await sleep(300);
  await alice.key("KeyG", "g"); await sleep(1500);
  const a = await alice.dbg("coop"), b = await bob.dbg("coop");
  console.log("alice crew:", a.crew.join(" / "), "| open:", a.crewOpen, "| pings:", JSON.stringify(a.pings));
  console.log("bob crew:", b.crew.join(" / "), "| pings:", JSON.stringify(b.pings));
  await alice.shot("crew-1-alice.png");
  await bob.shot("crew-2-bob.png");
}
if (scenario === "navaids") {
  await bob.dbg("send", { type: "stick", x: 1, y: 0.3, fast: true }); await sleep(3000); await bob.dbg("send", { type: "stick", x: 0, y: 0 });
  await alice.dbg("intro", false); await alice.dbg("level", "surface"); await sleep(2500);
  console.log("alice compass:", JSON.stringify(await alice.run(`document.getElementById("compass").textContent`)));
  await alice.shot("navaids-1-compass.png");
  for (const [i, level] of [[2, "planet"], [3, "system"], [4, "galaxy"]]) { await alice.dbg("focus", level === "planet" ? { kind: "planet", id: (await alice.dbg("coop")).me.surface } : { kind: level }); await sleep(7000); console.log(level, await alice.dbg("level"), "labels:", JSON.stringify(await alice.run(`[...document.querySelectorAll("#labels .lbl")].filter((l) => l.style.display !== "none" && l.offsetParent).map((l) => l.textContent).filter((s) => /BOB|ALICE/.test(s))`))); await alice.shot(`navaids-${i}-${level}.png`); }
}
if (scenario === "chat") {
  await alice.key("Slash", "/"); await sleep(300);
  console.log("input open:", await alice.run(`!document.getElementById("chatInput").hidden && document.activeElement.id`));
  await alice.shot("chat-0-typing.png");
  await alice.type("meet at the hub, bring regolith for the solar wing"); await alice.key("Enter"); await sleep(1200);
  await bob.key("Slash", "/"); await sleep(200); await bob.type("on my way"); await bob.key("Enter"); await sleep(1200);
  const a = await alice.dbg("coop"), b = await bob.dbg("coop");
  console.log("alice chat:", JSON.stringify(a.chat), "| bob chat:", JSON.stringify(b.chat));
  await alice.shot("chat-1-alice.png"); await bob.shot("chat-2-bob.png");
  for (let i = 0; i < 6; i++) { await bob.dbg("send", { type: "say", text: `flood ${i}` }); }
  await sleep(1200);
  console.log("after flood, bob toast:", await bob.run(`document.getElementById("toast").textContent`), "| lines:", (await alice.dbg("coop")).chat.length);
  await alice.page.send("Page.reload"); await sleep(6000);
  console.log("after reload alice chat:", JSON.stringify((await alice.dbg("coop"))?.chat));
}
if (scenario === "invite") {
  const c = await alice.dbg("coop"), target = c.planets.at(-1).id;
  await alice.dbg("send", { type: "order", kind: "go", target });
  await until(alice, (x) => x.me.holding === target);
  await alice.dbg("send", { type: "found" });
  const withBase = await until(alice, (x) => x.structures.some((s) => s.access && s.access.owner && s.access.owner.name === "ALICE"));
  const base = withBase.structures.find((s) => s.access && s.access.owner && s.access.owner.name === "ALICE");
  await alice.dbg("send", { type: "open", structure: base.id, on: false }); await sleep(500);
  await alice.dbg("focus", { kind: "structure", id: base.id }); await sleep(2500);
  await alice.dbg("computer", base.id); await sleep(800);
  console.log("invite row:", await clickRow(alice, "Invite link")); await sleep(1200);
  await alice.shot("invite-1-owner.png");
  const link = (await alice.dbg("coop")).invite;
  console.log("link:", link, "| toast:", await alice.run(`document.getElementById("toast").textContent`));
  await bob.page.send("Page.navigate", { url: link }); await sleep(6000);
  const b = await bob.dbg("coop");
  console.log("bob sheet open:", b && b.inviteOpen, "| sheet:", await bob.run(`document.querySelector(".invite")?.textContent`));
  await bob.shot("invite-2-offer.png");
  await bob.run(`[...document.querySelectorAll(".invite button")].find((x) => x.textContent === "Join as crew")?.click()`); await sleep(1500);
  console.log("bob toast:", await bob.run(`document.getElementById("toast").textContent`), "| url:", await bob.run("location.href"));
  const a = await alice.dbg("coop"), mine = a.structures.find((s) => s.id === base.id);
  console.log("members:", JSON.stringify(mine.access.members), "| log:", a.log.slice(-2).join(" | "));
  await bob.shot("invite-3-joined.png");
}
for (const p of [alice, bob]) if (p.page.logs.length) console.log("page errors:", p.page.logs.slice(0, 5));
chrome.kill();
process.exit(0);
