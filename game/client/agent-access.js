// Settings, Agent access (plan 53): the player's agent keys for the MCP endpoint. Create shows the
// new key once with a Copy row; each key is listed by its prefix and revoked by two taps (the first
// arms it). Closing the dialog forgets the shown key, so it is only ever on screen once.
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
  const head = $("agentHead"), box = $("dlgAgent"), make = $("dlgAgentNew"), list = $("dlgAgentList");
  const shownBox = $("dlgAgentKey"), shownV = $("dlgAgentKeyV"), copy = $("dlgAgentCopy"), err = $("dlgAgentErr"), url = $("dlgAgentUrl");
  let keys = [], shown = null, armed = null, busy = false;
  url.textContent = `${location.origin}/mcp`;

  const fail = (text) => { err.textContent = text; err.hidden = !text; };
  function render() {
    shownBox.hidden = !shown;
    if (shown) shownV.value = shown;
    make.hidden = keys.length >= 5;
    list.replaceChildren(...keys.map((k) => {
      const b = document.createElement("button");
      b.className = "row keyrow" + (armed === k.id ? " on" : "");
      b.dataset.key = k.id;
      b.innerHTML = `<span class="ms">${armed === k.id ? "delete" : "key"}</span><span class="t"></span><span class="v"></span>`;
      b.querySelector(".t").textContent = armed === k.id ? "Tap again to revoke" : `${k.prefix}…`;
      b.querySelector(".v").textContent = armed === k.id ? "" : k.last_used_at ? `USED ${ago(k.last_used_at)}` : "UNUSED";
      b.addEventListener("click", () => revoke(k.id));
      return b;
    }));
  }
  async function load() {
    const r = await call("GET", "/api/me/agent-tokens").catch(() => null);
    keys = r && r.ok ? r.data.tokens : [];
    render();
  }
  async function revoke(id) {
    if (armed !== id) { armed = id; return render(); }
    if (busy) return;
    busy = true;
    const r = await call("DELETE", `/api/me/agent-tokens/${id}`).catch(() => null);
    busy = false; armed = null;
    fail(r && r.ok ? "" : "COULD NOT REVOKE");
    await load();
  }
  make.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    const r = await call("POST", "/api/me/agent-tokens").catch(() => null);
    busy = false;
    if (!r || !r.ok) return fail(r && r.status === 409 ? "FIVE KEYS: REVOKE ONE FIRST" : "COULD NOT CREATE A KEY");
    fail(""); shown = r.data.token; armed = null;
    await load();
    shownV.focus(); shownV.select();
  });
  copy.addEventListener("click", async () => {
    if (!shown) return;
    try { await navigator.clipboard.writeText(shown); copy.querySelector(".t").textContent = "Copied"; }
    catch { shownV.focus(); shownV.select(); copy.querySelector(".t").textContent = "Select and copy"; }
  });

  return {
    // The section shows only signed in; opening the dialog reloads the list, closing it forgets the shown key.
    show(open, signedIn) {
      head.hidden = box.hidden = !signedIn;
      if (!open) { shown = null; armed = null; fail(""); copy.querySelector(".t").textContent = "Copy key"; return; }
      if (signedIn) load();
    },
    state: () => ({ keys: keys.length, shown: !!shown, armed }),
  };
}
