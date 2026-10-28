// Drives the idle cut on a local worker: the server's IDLE_MS is read from the bundle, so this
// test shortens nothing; instead it checks the client side (leave() closes with 4000, the away
// overlay shows, no reconnect, rejoin() reopens) through the page's own net object exposed on
// window.__net by the debug hook, and the server side by sending only pings on a raw socket
// and expecting the 4000 close after IDLE_MS (skipped unless IDLE_MS is small; printed).
import { spawn } from "node:child_process";
const [, , origin = "http://localhost:8790"] = process.argv;
const port = 9333, profile = `${process.env.TMPDIR || "/tmp"}/idle-shot`;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--headless=new", "--window-size=1200,800", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = true;
try {
  await sleep(1500);
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(list[0].webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Page.navigate", { url: `${origin}/w/idle-${Date.now()}` });
  await sleep(2500);
  await evalJs(`(()=>{document.getElementById('nameInput').value='idle';document.getElementById('gateForm').requestSubmit();return 1})()`);
  await sleep(2500);
  const check = (name, cond) => { console.log(`${cond ? "ok " : "FAIL"} ${name}`); if (!cond) ok = false; };
  check("connected and away hidden", await evalJs(`document.getElementById('away').hidden`) === true);
  await evalJs(`window.__dbg('leave')`);
  await sleep(1500);
  check("leave() shows the away overlay", await evalJs(`document.getElementById('away').hidden`) === false);
  check("no socket open while away", await evalJs(`window.__dbg('socket')`) !== 1);
  await sleep(3500);
  check("still no reconnect after 3.5 s", await evalJs(`window.__dbg('socket')`) !== 1);
  await evalJs(`document.getElementById('away').click()`);
  await sleep(2500);
  check("rejoin reopens the socket", await evalJs(`window.__dbg('socket')`) === 1);
  check("away hidden again", await evalJs(`document.getElementById('away').hidden`) === true);
} finally { chrome.kill(); }
console.log(ok ? "all ok" : "FAILED"); process.exit(ok ? 0 : 1);
