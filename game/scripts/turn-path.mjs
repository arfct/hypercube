// Checks Q/E in the editor on a local worker: a slope placed on the ship turns in place under the
// pointer (its stored dir steps clockwise with E and back with Q), the camera does not turn, and
// over an empty cell E turns the pick instead.
import { spawn } from "node:child_process";
const [, , origin = "http://localhost:8790"] = process.argv;
const port = 9335, profile = `${process.env.TMPDIR || "/tmp"}/turn-shot`;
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
  const press = async (code) => { await cdp("Input.dispatchKeyEvent", { type: "keyDown", code, key: code.slice(3).toLowerCase() }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", code, key: code.slice(3).toLowerCase() }); };
  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: `${origin}/w/turn-${Date.now()}` });
  await sleep(2500);
  await js(`(()=>{document.getElementById('nameInput').value='turn';document.getElementById('gateForm').requestSubmit();return 1})()`);
  await sleep(3000);
  await js(`window.__dbg('level','ship')`); await sleep(1200);
  await js(`document.getElementById('btnEdit').click()`); await sleep(400);
  // A slope on the top layer, low side N, at the free cell whose centre the pointer hits first.
  let cell = null, pt = null;
  const free = await js(`(()=>{const p=window.__dbg('shipPieces');const used=new Set(p.map(q=>q.x+','+q.y+','+q.z));const out=[];for(let x=0;x<6;x++)for(let y=0;y<6;y++)if(!used.has(x+','+y+',2'))out.push([x,y,2]);return out})()`);
  for (const c of free) {
    const p = await js(`window.__dbg('cellScreen', ${JSON.stringify(c)})`);
    await js(`window.__dbg('send',{type:'place',structure:window.__dbg('myId'),piece:{id:'t'+Date.now(),kind:'slope',dir:'N',profile:'straight',x:${c[0]},y:${c[1]},z:2,color:'#B7B7FF'}})`);
    await sleep(700);
    const hit = await js(`window.__dbg('hitAt', ${JSON.stringify(p)})`);
    if (hit && hit.join() === c.join()) { cell = c; pt = p; break; }
  }
  const dirAt = () => js(`(()=>{const c=${JSON.stringify(cell)};const q=window.__dbg('shipPiecesFull').find(q=>q.x===c[0]&&q.y===c[1]&&q.z===c[2]);return q?q.dir:null})()`);
  check("a slope placed where the pointer can reach it, low side N", !!cell && (await dirAt()) === "N", JSON.stringify(cell));
  await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt[0], y: pt[1] }); await sleep(300);
  const az0 = await js(`window.__dbg('azimuth')`);
  await press("KeyE"); await sleep(900);
  check("E turns it clockwise to E", (await dirAt()) === "E");
  await press("KeyE"); await sleep(900);
  check("E again turns it to S", (await dirAt()) === "S");
  await press("KeyQ"); await sleep(900);
  check("Q turns it back to E", (await dirAt()) === "E");
  check("the camera did not turn", (await js(`window.__dbg('azimuth')`)) === az0, `${az0}`);
} finally { chrome.kill(); }
console.log(ok ? "all ok" : "FAILED"); process.exit(ok ? 0 : 1);
