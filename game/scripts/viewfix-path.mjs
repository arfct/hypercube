// Replays the tester's view-state reports on a local worker (plan 43):
// 1. Docked at the hub: system -> hub structure view -> ship level, then LEAVE twice walks out to
//    the system level, never back into the ship.
// 2. The planet's drawn size in the cockpit is its world size (or the pixel floor), not a cap taken
//    from the camera's depth, and stays the same across cockpit toggles with the wheel in between.
// 3. Leaving the cockpit to the planet level goes to the planet the label named.
import { spawn } from "node:child_process";
const [, , origin = "http://localhost:8790"] = process.argv;
const port = 9336, profile = `${process.env.TMPDIR || "/tmp"}/viewfix-shot`;
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--headless=new", "--window-size=1200,800", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = true;
const check = (name, cond, extra = "") => { console.log(`${cond ? "ok " : "FAIL"} ${name}${extra ? "  " + extra : ""}`); if (!cond) ok = false; };
try {
  await sleep(1500);
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(list[0].webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: `${origin}/w/viewfix-${Date.now()}` });
  await sleep(2500);
  await js(`(()=>{document.getElementById('nameInput').value='vf';document.getElementById('gateForm').requestSubmit();return 1})()`);
  await sleep(3000);
  const lvl = () => js(`window.__dbg('level')`);
  const step = 900;
  // 1. The LEAVE walk.
  await js(`window.__dbg('level','system')`); await sleep(step);
  await js(`window.__dbg('focus',{kind:'structure',id:'hub'})`); await sleep(step);
  await js(`window.__dbg('zoomIn')`); await sleep(step);
  check("in: system -> hub -> ship level", (await lvl()) === "ship", JSON.stringify(await js(`window.__dbg('focusFull')`)));
  await js(`window.__dbg('zoomOut')`); await sleep(step);
  const first = await lvl();
  await js(`window.__dbg('zoomOut')`); await sleep(step);
  const second = await lvl();
  check("LEAVE twice walks out: ship -> structure -> system", first === "structure" && second === "system", `${first} -> ${second}`);
  // 2. Planet size across cockpit toggles with the wheel between.
  await js(`window.__dbg('cockpit', true)`); await sleep(1500);
  const sizes = [];
  for (const zoom of [1, 3.5, 0.5]) {
    await js(`window.__dbg('pilotZoom', ${zoom})`); await sleep(600);
    const b = await js(`window.__dbg('bodySizes')`);
    sizes.push(b);
    await js(`window.__dbg('cockpit', false)`); await sleep(1200);
    await js(`window.__dbg('cockpit', true)`); await sleep(1500);
  }
  const ratios = sizes.flatMap((b) => b.map((x) => x.R / x.world));
  check("in the cockpit every planet is drawn at its world radius or the pixel floor", ratios.every((r) => r >= 0.999), `R/world min ${Math.min(...ratios).toFixed(3)}`);
  const r0 = sizes.map((b) => b[0].R.toFixed(4));
  check("a planet's drawn radius is the same at every cockpit zoom when above its floor", sizes.every((b) => b.every((x, i) => Math.abs(x.R - sizes[0][i].R) < 1e-6 || x.R > x.world)), r0.join(" "));
  // 3. Leaving the cockpit to the planet level goes to the labelled planet.
  await js(`window.__dbg('level','planet')`); await sleep(step);
  await js(`window.__dbg('cockpit', true)`); await sleep(1500);
  const named = await js(`window.__dbg('selectedPlanet')`);
  await js(`window.__dbg('cockpit', false)`); await sleep(1500);
  const f = await js(`window.__dbg('focusFull')`);
  check("leaving the cockpit goes to the planet the label named", f.kind === "planet" && f.id === named, `${named} / ${JSON.stringify(f)}`);
} finally { chrome.kill(); }
console.log(ok ? "all ok" : "FAILED"); process.exit(ok ? 0 : 1);
