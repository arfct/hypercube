// The recipe picker (plan 64): a lab makes nothing until a recipe is set on that machine. Tapping a
// welded lab while editing its grid opens this panel for that piece: the machine, what it is doing,
// and each recipe it can make with its inputs, how many are in reach and whether it is set. A row
// sets or unsets the recipe at that one machine; each is greyed with the sim's own validator
// (recipeSwitch, the string the server refuses with), and a tap on a greyed row says why.
import { machineOf, machineStatus, recipeRows, recipeSwitch } from "./sim/index.js";

const up = (s) => String(s).toUpperCase();
// The machine's name, numbered when its kind repeats on the grid.
export function labName(owner, q) {
  const same = owner.pieces.filter((p) => p.welded && p.block === q.block);
  return machineOf(q.block).name + (same.length > 1 ? ` ${same.indexOf(q) + 1}` : "");
}
// What a lab's recipes read as in one line: MAKES STEEL, GOLD or NO RECIPE SET.
export function recipesLine(q) { return q.recipes?.length ? `MAKES ${q.recipes.map(up).join(", ")}` : "NO RECIPE SET"; }
// A machine's pause row in the Computer's panel: a lab with no recipe set is not running, whatever its switch says.
export function pauseRowText(q) { return q.paused ? "PAUSED" : q.dark ? "DARK" : machineOf(q.block)?.kind === "lab" && !q.recipes?.length ? "NO RECIPE SET" : "RUNNING"; }
// A key that changes when the panel should be rebuilt.
export function recipeKey(state, owner, q) {
  if (!owner || !q) return "";
  return q.id + machineStatus(state, owner, q)?.text + recipeRows(state, owner, q).map((r) => `${r.name}${r.on}${r.have}${r.missing.join()}`).join();
}
/** Fill panel for piece q on owner (a base or your ship). deps: { state, me, send(msg), toast(text) } */
export function buildRecipePanel(panel, owner, q, { state, me, send, toast }) {
  panel.innerHTML = "";
  if (!owner || !q || machineOf(q.block)?.kind !== "lab") return;
  const kv = (label, value, cls = "kv") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = `<span class="t"></span><span class="v"></span>`; d.querySelector(".t").textContent = label; d.querySelector(".v").textContent = value; panel.append(d); return d; };
  const st = machineStatus(state, owner, q);
  kv(labName(owner, q), "RECIPES", "kv hd");
  kv("State", st ? st.text : "NOT WELDED YET");
  const hr = document.createElement("div"); hr.className = "sep"; panel.append(hr);
  for (const r of recipeRows(state, owner, q)) {
    const why = recipeSwitch(state, me, owner.id, q.id, r.name), reason = typeof why === "string" ? why : null;
    const b = document.createElement("button"); b.type = "button"; b.className = `row keep recipe${reason ? " grey" : ""}${r.on ? " set" : ""}`; b.dataset.recipe = r.name;
    b.setAttribute("role", "menuitemcheckbox"); b.setAttribute("aria-checked", String(r.on)); b.setAttribute("aria-disabled", String(!!reason));
    b.innerHTML = `<span class="ms">${r.on ? "radio_button_checked" : "radio_button_unchecked"}</span><span class="t"><span class="n"></span><span class="in"></span></span><span class="v"></span>`;
    b.querySelector(".n").textContent = r.name;
    b.querySelector(".in").textContent = `${r.inputs.join(" + ")}${r.missing.length ? `: no ${r.missing.join(", no ")}` : ""}`;
    b.querySelector(".v").textContent = r.on ? `SET ${r.have}/${r.upTo}` : `${r.have}`;
    b.title = reason ? `${r.name}: ${reason}` : `${r.on ? "Stop making" : "Make"} ${r.name} here, up to ${r.upTo} in the pool`;
    b.addEventListener("click", () => (reason ? toast(reason) : send({ type: "recipe", structure: owner.id, id: q.id, recipe: r.name, on: !r.on })));
    panel.append(b);
  }
  const note = document.createElement("div"); note.className = "empty"; note.textContent = q.recipes?.length ? "Makes each set recipe up to its reserve" : "Makes nothing until a recipe is set";
  panel.append(note);
}
