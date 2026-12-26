// The debug console (issue #195): a Quake-style panel dropped from the top by the back-tick key.
// A line goes to the server as { type: "console", line } and its output comes back as
// { type: "console", ok, lines }; help and clear run here. Tab completes the command or its
// argument against this client's copy of the world (sim/console.ts), Up and Down walk the history,
// Escape or the back-tick closes. The panel keeps its keys: nothing typed here reaches the game.
import { runConsole, completeConsole, commandOf, CONSOLE_LINE_MAX } from "./sim/console.js";

const HISTORY_KEY = "exo.console.history", HISTORY_CAP = 50, LINE_CAP = 300;
const WELCOME = "HYPERCUBE CONSOLE. HELP LISTS THE COMMANDS; TAB COMPLETES; ESCAPE CLOSES.";

export function createConsole({ host, send, state, me }) {
  const out = host.querySelector(".out"), input = host.querySelector("input");
  let history = loadHistory(), at = history.length, draft = "";

  function print(lines, cls = "") {
    for (const text of lines) { const l = document.createElement("div"); l.className = `l ${cls}`.trim(); l.textContent = text; out.append(l); }
    while (out.childElementCount > LINE_CAP) out.firstElementChild.remove();
    out.scrollTop = out.scrollHeight;
  }
  function remember(line) {
    if (history[history.length - 1] !== line) history.push(line);
    if (history.length > HISTORY_CAP) history.splice(0, history.length - HISTORY_CAP);
    at = history.length; draft = "";
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* storage may be off */ }
  }
  function run(raw) {
    const line = raw.trim().slice(0, CONSOLE_LINE_MAX);
    if (!line) return;
    remember(line);
    print([`> ${line}`], "cmd");
    const c = commandOf(line.split(/\s+/)[0]);
    if (c && c.name === "clear") { out.replaceChildren(); return; }
    if (c && c.local) { const r = runConsole(state(), me(), line, {}); print(r.lines, r.ok ? "" : "err"); return; }
    if (!state() || !me()) { print(["NOT IN THE WORLD YET"], "err"); return; }
    send({ type: "console", line });
  }
  function recall(step) {
    if (!history.length) return;
    if (at === history.length) draft = input.value;
    at = Math.max(0, Math.min(history.length, at + step));
    input.value = at === history.length ? draft : history[at];
    input.setSelectionRange(input.value.length, input.value.length);
  }
  // One candidate fills the word in; several fill their common prefix and are listed.
  function complete() {
    if (!state() || !me()) return;
    const caret = input.selectionStart ?? input.value.length, text = input.value.slice(0, caret), rest = input.value.slice(caret);
    const { start, candidates } = completeConsole(state(), me(), text);
    if (!candidates.length) return;
    const fill = candidates.length === 1 ? candidates[0] + " " : commonPrefix(candidates);
    if (fill.length > text.length - start || candidates.length === 1) {
      input.value = text.slice(0, start) + fill + rest;
      input.setSelectionRange(start + fill.length, start + fill.length);
    }
    if (candidates.length > 1) print([candidates.join("  ")], "dim");
  }

  const api = {
    get open() { return !host.hidden; },
    show(on) {
      host.hidden = !on;
      if (on) { if (!out.childElementCount) print([WELCOME], "dim"); input.focus(); }
      else input.blur();
    },
    toggle() { api.show(host.hidden); },
    run,
    receive(msg) { print(msg.lines || [], msg.ok ? "" : "err"); },
    text() { return out.textContent; },
  };
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Enter" || e.code === "NumpadEnter") { e.preventDefault(); run(input.value); input.value = ""; }
    else if (e.code === "Escape" || e.code === "Backquote") { e.preventDefault(); api.show(false); }
    else if (e.code === "Tab") { e.preventDefault(); complete(); }
    else if (e.code === "ArrowUp") { e.preventDefault(); recall(-1); }
    else if (e.code === "ArrowDown") { e.preventDefault(); recall(1); }
  });
  input.addEventListener("keyup", (e) => e.stopPropagation());
  // A tap on the output puts the caret back in the field, unless text is being selected.
  host.addEventListener("pointerup", () => { if (!getSelection()?.toString()) input.focus(); });
  return api;
}

function loadHistory() {
  try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); return Array.isArray(h) ? h.filter((l) => typeof l === "string").slice(-HISTORY_CAP) : []; } catch { return []; }
}
function commonPrefix(words) {
  let p = words[0];
  for (const w of words.slice(1)) { let i = 0; while (i < p.length && i < w.length && p[i] === w[i]) i++; p = p.slice(0, i); }
  return p;
}
