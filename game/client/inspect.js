// The machine inspect panel (issue #184): tapping a welded machine outside build mode opens a small
// screen for that one block: its name, its state in a word (running, idle, off, no power, no recipe)
// and the sim's own status line under it (plan 62's lines, as the inventory sheet's lab list shows
// them), what it makes as icon + icon -> icon, how far the batch is, and its on/off switch (the
// sim's pause, plan 46: an off machine starts and finishes nothing and draws no Power). A lab also
// gets a row to its recipe picker (plan 64). The switch is greyed with the sim's own refusal.
import { machineOf, machineStatus, machineProgress, machineRecipe, canEdit, gasAt, CONDENSER_SECONDS } from "./sim/index.js";
import { textRegion, colsFor, itemRun } from "./ascii.js";
import { labName } from "./recipes.js";

const up = (s) => String(s).toUpperCase();
const BAR = 16;
export const inspectable = (q) => !!q && q.welded && (!!machineOf(q.block) || q.block === "condenser");

// The state in a word. A Condenser has no machine status: lit with room it runs, else it idles.
export function inspectState(state, owner, q) {
  if (q.paused) return { word: "OFF", text: "SWITCHED OFF", tone: "alert" };
  if (q.block === "condenser") {
    if (q.dark) return { word: "NO POWER", text: "NO POWER", tone: "alert" };
    const run = q.acc != null && q.acc < CONDENSER_SECONDS - 1e-6 && state.structures.includes(owner);
    return run ? { word: "RUNNING", text: `DRAWING ${up(gasAt(state, owner) ?? "GAS")}`, tone: "cyan" } : { word: "IDLE", text: "NO ROOM OR NOT AT A PLANET", tone: "accent" };
  }
  const st = machineStatus(state, owner, q);
  if (!st) return { word: "IDLE", text: "NOT WELDED YET", tone: "accent" };
  const word = st.state === "running" ? "RUNNING" : st.state === "dark" ? "NO POWER" : st.state === "unset" ? "NO RECIPE" : st.state === "halted" ? "NO COMPUTER" : st.state === "off" ? "SWITCHED OFF" : "IDLE";
  return { word, text: st.text, tone: st.state === "running" ? "cyan" : st.state === "unset" || st.state === "off" ? "flag" : st.state === "dark" || st.state === "halted" ? "alert" : "accent" };
}
// What it makes: [inputs, out], the Condenser's gas from nothing.
function recipeOf(state, owner, q) {
  if (q.block === "condenser") { const g = state.structures.includes(owner) ? gasAt(state, owner) : null; return g ? { inputs: [], out: g } : null; }
  return machineRecipe(q);
}
// The region's lines: the recipe as tiles, and the progress meter (the inventory's capacity bar).
export function inspectLines(state, owner, q) {
  const r = recipeOf(state, owner, q), lines = [];
  if (r) lines.push([...r.inputs.flatMap((i, k) => [...(k ? [["+ ", "dim"]] : []), itemRun(i)]), [r.inputs.length ? "-> " : "MAKES ", "dim"], itemRun(r.out), [up(r.out), "accent"]]);
  else lines.push([["NOTHING SET TO MAKE", "dim"]]);
  const f = machineProgress(q), working = f != null && !q.paused && !q.dark;
  const lit = working ? Math.round(f * BAR) : 0;
  lines.push([["▌".repeat(lit), "accent"], ["▌".repeat(BAR - lit), "accentOff"], [working ? ` ${Math.round(f * 100)}%` : " --", "text"]]);
  return lines;
}
// A key that changes when the panel should be rebuilt: the state, the switch and the progress in twentieths.
export function inspectKey(state, owner, q) {
  if (!owner || !q) return "";
  const f = machineProgress(q);
  return [q.id, !!q.paused, !!q.dark, inspectState(state, owner, q).text, (q.recipes ?? []).join("+"), q.batch?.out ?? "", f == null ? "-" : Math.round(f * 20)].join("|");
}

/** Fill panel for piece q on owner (a base or your ship). deps: { state, me, send(msg), toast(text), openRecipes(gridId, pieceId) } */
export function buildInspectPanel(panel, owner, q, { state, me, send, toast, openRecipes }) {
  panel.innerHTML = "";
  if (!owner || !inspectable(q)) return;
  const kv = (label, value, cls = "kv") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = `<span class="t"></span><span class="v"></span>`; d.querySelector(".t").textContent = label; d.querySelector(".v").textContent = value; panel.append(d); return d; };
  const st = inspectState(state, owner, q), name = machineOf(q.block) ? labName(owner, q) : "Condenser";
  kv(name, st.word, "kv hd");
  kv("State", st.text);
  const box = document.createElement("div"); box.className = "insp"; panel.append(box);
  textRegion(box, { align: "left", cols: () => colsFor(260) }).set(inspectLines(state, owner, q));
  const hr = document.createElement("div"); hr.className = "sep"; panel.append(hr);
  const why = me ? canEdit(state, me, owner.id) : "NO SHIP YET";
  const b = document.createElement("button"); b.type = "button"; b.className = `row keep${q.paused ? "" : " on"}${why ? " grey" : ""}`; b.dataset.toggle = q.id;
  b.setAttribute("role", "menuitemcheckbox"); b.setAttribute("aria-checked", String(!q.paused)); b.setAttribute("aria-disabled", String(!!why));
  b.innerHTML = `<span class="ms">${q.paused ? "play_arrow" : "pause"}</span><span class="t"></span><span class="v"></span>`;
  b.querySelector(".t").textContent = q.paused ? "Switch on" : "Switch off"; b.querySelector(".v").textContent = q.paused ? "OFF" : "ON";
  b.title = why ? `${name}: ${why}` : `${q.paused ? "Switch on" : "Switch off"} ${name}`;
  b.addEventListener("click", () => (why ? toast(why) : send({ type: "pause", structure: owner.id, id: q.id, on: !q.paused })));
  panel.append(b);
  if (machineOf(q.block)?.kind === "lab") {
    const r = document.createElement("button"); r.type = "button"; r.className = "row"; r.setAttribute("role", "menuitem"); r.dataset.recipesOf = q.id;
    r.innerHTML = `<span class="ms">science</span><span class="t">Recipes</span><span class="v"></span>`;
    r.querySelector(".v").textContent = q.recipes?.length ? `${q.recipes.length} SET` : "NONE SET";
    r.addEventListener("click", () => openRecipes(owner.id, q.id));
    panel.append(r);
  }
}
