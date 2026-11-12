// The depot's job board (plan 34, sim/jobs.ts) as a sheet over the overflow: each open job's ask and
// pay, and a Deliver row greyed with the sim's own reason (DOCK AT <DEPOT> TO DELIVER, NEED 8
// ALUMINUM INGOT, HAVE 3). A row keeps the sheet open, so a crew can deliver several in a row.
import { canDeliver, paysText, depotName } from "./sim/index.js";

const up = (s) => String(s).toUpperCase();
/** What the sheet shows, as a key: rebuilt when it changes. */
export function jobsKey(state, me) {
  const open = state?.jobs?.open ?? [];
  return open.map((j) => `${j.id}:${me ? canDeliver(state, me, j.id) : ""}`).join("|") || "none";
}
/** Builds the sheet into panel; send(msg) sends a message to the server. */
export function buildJobs(panel, state, me, send) {
  panel.innerHTML = "";
  // The head (kv hd) goes on the sheet's title bar: the depot as the title, the count as its status (client/ui/menus.js).
  const head = document.createElement("div"); head.className = "kv hd";
  head.innerHTML = `<span class="t"></span><span class="v"></span>`;
  head.querySelector(".t").textContent = state ? `Jobs at ${depotName(state)}` : "Jobs";
  head.querySelector(".v").textContent = `${state?.jobs?.done ?? 0} DONE`;
  panel.append(head);
  const hr = document.createElement("div"); hr.className = "sep"; panel.append(hr);
  const open = state?.jobs?.open ?? [];
  if (!open.length) { const e = document.createElement("div"); e.className = "empty"; e.textContent = "The next job is posted soon"; panel.append(e); return; }
  for (const j of open) {
    const why = me ? canDeliver(state, me, j.id) : "NO SHIP";
    const b = document.createElement("button"); b.type = "button"; b.className = `row keep${why ? " grey" : ""}`; b.setAttribute("role", "menuitem");
    b.innerHTML = `<span class="ms">local_shipping</span><span class="t"></span><span class="v"></span>`;
    b.querySelector(".t").textContent = `Bring ${j.n} ${j.item}`;
    b.querySelector(".v").textContent = up(`pays ${paysText(j.pays)}`);
    b.title = why ? why : `Deliver ${j.n} ${j.item} from your cargo`;
    b.dataset.job = j.id; b.dataset.reason = why ?? "";
    b.addEventListener("click", () => { if (why) b.dispatchEvent(new CustomEvent("refused", { bubbles: true, detail: why })); else send({ type: "job", id: j.id }); });
    panel.append(b);
  }
}
