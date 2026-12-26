// Universes (plan 70): a universe is a world named by a six-letter join code, at /w/<title>-<code>,
// the title its home star's name. Settings' Universe section shows this universe's link and code,
// joins another by its code (or a pasted link), starts a fresh one under a random code and lists
// the ones this device has opened; the gate names the universe a link leads to. No protection:
// anyone with a code can join.
import { HOME_WORLD, codeFromText, isJoinCode, randomCode, worldPath, worldTitle } from "./sim/worldname.js";
import { validWorldName } from "./sim/inbound.js";

const RECENT_KEY = "exo.universes", RECENT_MAX = 6;

export const worldUrl = (name, origin = location.origin) => `${origin}/w/${worldPath(name)}`;
/** How a universe reads in a row: its title and code, or a name from before codes as it is. */
export const worldLabel = (name) => (isJoinCode(name) ? `${worldTitle(name)} · ${name.toUpperCase()}` : name);

/** The universes this device has opened, newest first, with `here` put first. */
export function rememberWorld(here, store = localStorage) {
  let list = [];
  try { list = JSON.parse(store.getItem(RECENT_KEY) || "[]"); } catch { list = []; }
  if (!Array.isArray(list)) list = [];
  list = [...new Set([here, ...list.filter(validWorldName)])].slice(0, RECENT_MAX);
  try { store.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* private mode: no list */ }
  return list;
}

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export function createUniverses({ worldId, go = (name) => { location.href = worldUrl(name); } }) {
  const $ = (id) => document.getElementById(id);
  const url = $("dlgWorldUrl"), copy = $("dlgWorldCopy"), codeLine = $("dlgWorldCodeLine"), code = $("dlgWorldCode");
  const input = $("dlgWorldName"), join = $("dlgWorldJoin"), joinV = $("dlgWorldJoinV");
  const fresh = $("dlgWorldNew"), freshV = $("dlgWorldNewV"), recentBox = $("dlgWorldRecent"), gateWorld = $("gateWorld");
  const recent = rememberWorld(worldId);
  const hasCode = isJoinCode(worldId);
  let next = randomCode(random);

  document.title = worldId === HOME_WORLD ? "Hypercube" : `${hasCode ? worldTitle(worldId) : worldId} · Hypercube`;
  if (gateWorld) {
    gateWorld.innerHTML = hasCode ? "Universe <b></b> · code <b></b>" : "Universe <b></b>";
    const [t, c] = gateWorld.querySelectorAll("b");
    t.textContent = hasCode ? worldTitle(worldId) : worldId;
    if (c) c.textContent = worldId.toUpperCase();
  }
  url.textContent = worldUrl(worldId).replace(/^https?:\/\//, "");
  codeLine.hidden = !hasCode; code.textContent = hasCode ? worldId.toUpperCase() : "";

  // The Join row shows the universe the typed code opens, before the tap.
  const showTarget = () => { const t = codeFromText(input.value); joinV.textContent = input.value.trim() ? (t ? worldLabel(t) : "NOT A CODE") : ""; join.classList.toggle("grey", !t || t === worldId); };
  const doJoin = () => { const t = codeFromText(input.value); if (t && t !== worldId) go(t); else input.focus(); };

  function renderRecent() {
    recentBox.textContent = "";
    for (const name of recent) {
      if (name === worldId) continue;
      const b = document.createElement("button");
      b.className = "row"; b.dataset.world = name;
      b.innerHTML = `<span class="ms">history</span><span class="t"></span>`;
      b.querySelector(".t").textContent = worldLabel(name);
      b.addEventListener("click", () => go(name));
      recentBox.append(b);
    }
  }

  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(worldUrl(worldId)); copy.querySelector(".ms").textContent = "check"; }
    catch { getSelection().selectAllChildren(url); }
  });
  input.addEventListener("input", showTarget);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doJoin(); } });
  join.addEventListener("click", doJoin);
  fresh.addEventListener("click", () => go(next));

  return {
    /** Settings opened: a new random code each time, the field cleared, the copy icon reset. */
    refresh() {
      next = randomCode(random);
      freshV.textContent = worldLabel(next);
      input.value = ""; showTarget();
      copy.querySelector(".ms").textContent = "content_copy";
      renderRecent();
    },
    get next() { return next; },
  };
}
