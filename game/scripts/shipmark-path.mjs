// Checks the ship-level fixes on a local worker: the ship's map mark is drawn from its pieces
// (a piece placed at the ship level changes the mark's model count away from the hub), and taking
// the stick at the ship level leaves it (no grid, no Edit tool under the cockpit), back and forth.
import { spawn } from "node:child_process";
const [, , origin = "http://localhost:8790"] = process.argv;
const port = 9334, profile = `${process.env.TMPDIR || "/tmp"}/shipmark-shot`;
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
  const key = async (code, type) => cdp("Input.dispatchKeyEvent", { type, code, key: code, windowsVirtualKeyCode: code === "ArrowUp" ? 38 : 0 });
  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Page.navigate", { url: `${origin}/w/shipmark-${Date.now()}` });
  await sleep(2500);
  await js(`(()=>{document.getElementById('nameInput').value='mark';document.getElementById('gateForm').requestSubmit();return 1})()`);
  await sleep(3000);
  const before = await js(`window.__dbg('shipPieces').length`);
  await js(`window.__dbg('level','ship')`); await sleep(1200);
  check("at the ship level", (await js(`window.__dbg('level')`)) === "ship");
  // Place one frame on the top layer at a free cell over the socket, as the editor does.
  const placed = await js(`(()=>{const p=window.__dbg('shipPieces');const used=new Set(p.map(q=>q.x+','+q.y+','+q.z));for(let x=0;x<6;x++)for(let y=0;y<6;y++)for(let z=0;z<3;z++){if(!used.has(x+','+y+','+z)){window.__dbg('send',{type:'place',structure:window.__dbg('myId'),piece:{id:'m'+Date.now(),kind:'cube',dir:'',profile:'straight',x,y,z,color:'#B7B7FF'}});return [x,y,z];}}return null})()`);
  await sleep(1500);
  const after = await js(`window.__dbg('shipPieces').length`);
  check("a piece placed on the ship", after === before + 1, `${before} -> ${after} at ${JSON.stringify(placed)}`);
  // Take the stick at the ship level: the view must leave the ship level.
  await key("ArrowUp", "keyDown"); await sleep(600); await key("ArrowUp", "keyUp"); await sleep(800);
  const lvl = await js(`window.__dbg('level')`);
  check("taking the stick leaves the ship level", lvl !== "ship", `level ${lvl}`);
  check("no Edit tool under the cockpit", (await js(`document.getElementById('btnEdit').hidden`)) === true);
  const mark = await js(`window.__dbg('markKey')`);
  check("the map mark is drawn from the pieces", typeof mark === "string" && mark !== "model" && mark.split(",").length === after, `${mark && mark.split(",").length} parts`);
  // Back to the ship level from the cockpit and out again.
  await js(`window.__dbg('level','ship')`); await sleep(1200);
  check("back at the ship level from the cockpit", (await js(`window.__dbg('level')`)) === "ship" && (await js(`window.__dbg('pilotOn')`)) === false);
  await js(`window.__dbg('level','system')`); await sleep(1200);
  check("out to the system level", (await js(`window.__dbg('level')`)) === "system");
} finally { chrome.kill(); }
console.log(ok ? "all ok" : "FAILED"); process.exit(ok ? 0 : 1);
