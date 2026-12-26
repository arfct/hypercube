// Accounts on the client: the /api calls, and the gate's steps (email, code, handle). The page
// keeps one `account` ({ user, handle, settings }, or null when signed out).
import { normalizeName } from "./sim/account.js";
import { discord } from "./discord.js";

async function api(method, path, body) {
  const res = await fetch(path, {
    method, credentials: "same-origin",
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(discord ? { "x-exo-ticket": discord.ticket } : {}) },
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
export const signInWithIdToken = (provider, token, nonce) => api("POST", "/api/auth/sign-in/social", { provider, idToken: { token, nonce } });
export const putHandle = (handle) => api("PUT", "/api/me/handle", { handle });
export const putSettings = (patch) => api("PUT", "/api/me/settings", patch);

// Google's and Apple's buttons, from Artifact's shared sign-in registration. Each provider's own
// script returns an ID token in the page; the server checks it (Better Auth, sign-in/social).
const script = (src) => new Promise((resolve, reject) => {
  if (document.querySelector(`script[src="${src}"]`)) return resolve();
  const s = document.createElement("script");
  s.src = src; s.async = true; s.onload = resolve; s.onerror = reject;
  document.head.appendChild(s);
});
const randomNonce = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function mountProviders(onToken, fail) {
  if (discord) return false; // Discord vouched for the player, and its proxy blocks both providers' scripts.
  let config;
  try { const r = await api("GET", "/api/config"); config = r.ok ? r.data : null; } catch { config = null; }
  if (!config || (!config.google && !config.apple)) return false;
  const nonce = randomNonce();
  if (config.google) {
    script("https://accounts.google.com/gsi/client").then(() => {
      window.google.accounts.id.initialize({ client_id: config.google, nonce, callback: ({ credential }) => onToken("google", credential, nonce) });
      // Google's own button, transparent over the drawn one (index.html, #googleButton): it takes the click.
      window.google.accounts.id.renderButton(document.getElementById("googleRender"), { theme: "filled_black", size: "large", text: "signin_with", width: 242 });
      document.getElementById("googleButton").hidden = false;
    }).catch(() => fail("GOOGLE DID NOT LOAD"));
  }
  if (config.apple) {
    const button = document.getElementById("appleButton");
    button.hidden = false;
    button.addEventListener("click", async () => {
      try {
        await script("https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js");
        window.AppleID.auth.init({ clientId: config.apple, scope: "email", redirectURI: `${location.origin}/api/auth/callback/apple`, usePopup: true, nonce });
        const r = await window.AppleID.auth.signIn();
        onToken("apple", r.authorization.id_token, nonce);
      } catch (e) {
        // Closing Apple's popup is not an error worth showing.
        if (e?.error !== "popup_closed_by_user") fail("APPLE SIGN-IN FAILED");
      }
    });
  }
  return true;
}

// The gate: three forms, one shown at a time. `onDone(acct)` is called after a handle is set (or a
// sign-in finds one).
export function createGate(onDone) {
  const $ = (id) => document.getElementById(id);
  const gate = $("gate"), err = $("gateErr"), cancel = $("gateCancel");
  const forms = { email: $("gateEmail"), code: $("gateCode"), handle: $("gateHandle")};
  const inputs = { email: $("emailInput"), code: $("codeInput"), handle: $("handleInput")};
  let email = "", busy = false;
  const fail = (text) => { err.textContent = text; };
  const providers = $("gateProviders");
  let hasProviders = false;
  const show = (step, { cancellable = false, value = "", error = "" } = {}) => {
    gate.classList.remove("hidden"); fail(error);
    for (const [k, f] of Object.entries(forms)) f.hidden = k !== step;
    providers.hidden = !(hasProviders && step === "email");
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
  // Signed in, by code or by a provider: on to the game, or to the handle first.
  const signedIn = async () => {
    const acct = await loadAccount();
    if (acct && acct.handle) { hide(); onDone(acct); }
    else show("handle", { value: localStorage.getItem("exo.name") || "" });
  };
  forms.code.addEventListener("submit", (e) => { e.preventDefault(); run(async () => {
    const r = await signIn(email, inputs.code.value.trim());
    if (!r.ok) return fail("WRONG OR EXPIRED CODE");
    await signedIn();
  }); });
  mountProviders((provider, token, nonce) => run(async () => {
    const r = await signInWithIdToken(provider, token, nonce);
    if (!r.ok) return fail("SIGN-IN FAILED");
    await signedIn();
  }), fail).then((ok) => { hasProviders = ok; if (ok && !forms.email.hidden && !gate.classList.contains("hidden")) providers.hidden = false; });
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
