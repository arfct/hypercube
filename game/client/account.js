// Accounts on the client: the /api calls, and the gate's steps (email, code, handle). The page
// keeps one `account` ({ user, handle, settings }, or null when signed out).
import { normalizeName } from "./sim/account.js";

async function api(method, path, body) {
  const res = await fetch(path, {
    method, credentials: "same-origin",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { ok: res.ok, status: res.status, data };
}

// The signed-in account, or null (signed out, or the server has no accounts yet).
export async function loadAccount() {
  try { const r = await api("GET", "/api/me"); return r.ok ? r.data : null; } catch { return null; }
}
export const sendCode = (email) => api("POST", "/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
export const signIn = (email, otp) => api("POST", "/api/auth/sign-in/email-otp", { email, otp });
export const signOut = () => api("POST", "/api/auth/sign-out", {});
export const putHandle = (handle) => api("PUT", "/api/me/handle", { handle });
export const putSettings = (patch) => api("PUT", "/api/me/settings", patch);

// The gate: three forms, one shown at a time. `onDone(acct)` is called after a handle is set (or a
// sign-in finds one).
export function createGate(onDone) {
  const $ = (id) => document.getElementById(id);
  const gate = $("gate"), err = $("gateErr"), cancel = $("gateCancel");
  const forms = { email: $("gateEmail"), code: $("gateCode"), handle: $("gateHandle")};
  const inputs = { email: $("emailInput"), code: $("codeInput"), handle: $("handleInput")};
  let email = "", busy = false;
  const fail = (text) => { err.textContent = text; };
  const show = (step, { cancellable = false, value = "", error = "" } = {}) => {
    gate.classList.remove("hidden"); fail(error);
    for (const [k, f] of Object.entries(forms)) f.hidden = k !== step;
    cancel.hidden = !cancellable;
    if (value) inputs[step].value = value;
    setTimeout(() => inputs[step].focus(), 0);
  };
  const hide = () => { gate.classList.add("hidden"); fail(""); };
  const run = async (fn) => { if (busy) return; busy = true; try { await fn(); } catch { fail("NO LINK. TRY AGAIN"); } busy = false; };

  forms.email.addEventListener("submit", (e) => { e.preventDefault(); run(async () => {
    email = inputs.email.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("CHECK THE EMAIL");
    const r = await sendCode(email);
    if (!r.ok) return fail(r.status === 429 ? "TOO MANY TRIES. WAIT A MINUTE" : "COULD NOT SEND A CODE");
    inputs.code.value = ""; show("code", { cancellable: !cancel.hidden });
  }); });
  forms.code.addEventListener("submit", (e) => { e.preventDefault(); run(async () => {
    const r = await signIn(email, inputs.code.value.trim());
    if (!r.ok) return fail("WRONG OR EXPIRED CODE");
    const acct = await loadAccount();
    if (acct && acct.handle) { hide(); onDone(acct); }
    else show("handle", { value: localStorage.getItem("exo.name") || "" });
  }); });
  forms.handle.addEventListener("submit", (e) => { e.preventDefault(); run(async () => {
    const handle = normalizeName(inputs.handle.value);
    if (!handle) return fail("1 TO 16: A-Z 0-9 SPACE - _");
    const r = await putHandle(handle);
    if (r.status === 409) return fail("HANDLE TAKEN");
    if (!r.ok) return fail("COULD NOT SAVE");
    const acct = await loadAccount();
    hide(); onDone(acct);
  }); });
  for (const b of gate.querySelectorAll("[data-back]")) b.addEventListener("click", () => show("email", { cancellable: !cancel.hidden }));
  cancel.addEventListener("click", hide);
  gate.addEventListener("keydown", (e) => { if (e.code === "Escape" && !cancel.hidden) hide(); });
  return { show, hide, isOpen: () => !gate.classList.contains("hidden") };
}
