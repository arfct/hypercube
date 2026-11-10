// Settings, Agent access (plan 53): the MCP address to give an agent, and the agents this player
// has connected over OAuth (server/oauth.ts). An agent connects from its own side (add the address,
// sign in, Allow); here each one is listed by name with what it may do, and disconnected by two taps
// (the first arms it), which revokes its tokens at once.
const call = async (method, path) => {
  const res = await fetch(path, { method, credentials: "same-origin" });
  let data = null;
  try { data = await res.json(); } catch {}
  return { ok: res.ok, status: res.status, data };
};

const ago = (ms) => {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  return s < 90 ? "NOW" : s < 5400 ? `${Math.round(s / 60)} MIN AGO` : s < 129600 ? `${Math.round(s / 3600)} H AGO` : `${Math.round(s / 86400)} D AGO`;
};

export function createAgentAccess() {
  const $ = (id) => document.getElementById(id);
  const head = $("agentHead"), box = $("dlgAgent"), list = $("dlgAgentList"), err = $("dlgAgentErr"), url = $("dlgAgentUrl"), copy = $("dlgAgentCopy");
  let agents = [], armed = null, busy = false;
  const mcpUrl = `${location.origin}/mcp`;
  url.textContent = mcpUrl;

  const fail = (text) => { err.textContent = text; err.hidden = !text; };
  function render() {
    list.replaceChildren(...agents.map((a) => {
      const b = document.createElement("button");
      b.className = "row keyrow" + (armed === a.id ? " on" : "");
      b.dataset.agent = a.id;
      b.innerHTML = `<span class="ms">${armed === a.id ? "link_off" : "smart_toy"}</span><span class="t"></span><span class="v"></span>`;
      // The name, with "+ console" when the grant holds the console scope; the value is when it was last used.
      b.querySelector(".t").textContent = armed === a.id ? "Tap again to disconnect" : `${a.name}${a.scopes.includes("console") ? " + console" : ""}`;
      b.querySelector(".v").textContent = armed === a.id ? "" : a.last_used_at ? `USED ${ago(a.last_used_at)}` : "UNUSED";
      b.title = `${a.name}: ${a.scopes.join(", ")}`;
      b.addEventListener("click", () => disconnect(a.id));
      return b;
    }));
  }
  async function load() {
    const r = await call("GET", "/api/me/agents").catch(() => null);
    agents = r && r.ok ? r.data.agents : [];
    render();
  }
  async function disconnect(id) {
    if (armed !== id) { armed = id; return render(); }
    if (busy) return;
    busy = true;
    const r = await call("DELETE", `/api/me/agents/${encodeURIComponent(id)}`).catch(() => null);
    busy = false; armed = null;
    fail(r && r.ok ? "" : "COULD NOT DISCONNECT");
    await load();
  }
  copy.addEventListener("click", async () => {
    // The icon turns to a tick when the address is on the clipboard.
    try { await navigator.clipboard.writeText(mcpUrl); copy.querySelector(".ms").textContent = "check"; }
    catch { getSelection().selectAllChildren(url); }
  });

  return {
    // The section shows only signed in; opening the dialog reloads the list.
    show(open, signedIn) {
      head.hidden = box.hidden = !signedIn;
      if (!open) { armed = null; fail(""); copy.querySelector(".ms").textContent = "content_copy"; return; }
      if (signedIn) load();
    },
    state: () => ({ agents: agents.length, armed }),
  };
}
