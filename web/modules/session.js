import { authLanding, bindLandingDemo } from "./auth-landing.js";
import { esc } from "./html.js";
import {
  authHeaders,
  initializePublicAuth,
  showPublicAuth,
  signOutPublicAccount,
} from "./public-auth.js";

export const localMode = ["127.0.0.1", "localhost"].includes(location.hostname);
export const session = {
  id: null,
  email: "",
  provider: null,
  local: localMode,
};
const sitesSignOut = "/signout-with-chatgpt?return_to=%2Fsign-in";
let resetMode = false;

export async function loadSession() {
  if (localMode) return true;
  const configResponse = await fetch("/api/auth-config", { cache: "no-store" });
  const settings = await configResponse.json().catch(() => null);
  session.provider = settings?.provider ?? null;
  if (!configResponse.ok) throw new Error("Could not load account settings.");
  if (session.provider === "supabase") {
    await initializePublicAuth(settings.config);
    resetMode = new URLSearchParams(location.search).get("mode") === "reset";
  }
  const response = await fetch("/api/session", {
    cache: "no-store",
    headers: await authHeaders(),
  });
  const data = await response.json().catch(() => null);
  session.provider = data?.provider ?? session.provider;
  if (response.status === 401) return false;
  if (!response.ok) throw new Error("Could not check your account.");
  if (typeof data?.id !== "string" || !data.id)
    throw new Error("Could not check your account.");
  if (
    session.provider === "supabase" &&
    !resetMode &&
    location.pathname === "/sign-in"
  ) {
    location.replace("/");
    return false;
  }
  session.id = data.id;
  session.email = typeof data.email === "string" ? data.email : "";
  return true;
}

export function accountPanel() {
  if (localMode) return '<p class="muted">Local development workspace</p>';
  const button =
    session.provider === "supabase"
      ? '<button type="button" class="secondary" data-sign-out>Sign out</button><span role="status" class="sign-out-status"></span>'
      : `<a class="button secondary" href="${sitesSignOut}" target="_top">Sign out</a>`;
  return `<div class="account-panel"><span class="muted account-identity">Signed in${session.email ? " as " + esc(session.email) : ""}</span>${button}</div>`;
}

export function showSignIn({ signedIn = false, failed = false } = {}) {
  document.body.classList.add("sign-in-page");
  if (session.provider === "supabase" && !failed) {
    showPublicAuth(
      document.querySelector("#view"),
      resetMode && signedIn ? "reset" : "signin",
    );
    return;
  }
  const allowSitesSignIn = session.provider === "chatgpt";
  const message = failed
    ? "NextRole couldn’t check your account. Try signing in again."
    : "Sign in to access the job search workspace connected to your account.";
  const view = document.querySelector("#view");
  view.innerHTML = authLanding(
    `<h2>Sign in to NextRole</h2>
    <p class="muted">${message}</p>
    ${
      signedIn
        ? `<p>Signed in${session.email ? " as " + esc(session.email) : ""}.</p><div class="actions"><a class="button" href="/">Open workspace</a><a href="${sitesSignOut}" target="_top">Sign out</a></div>`
        : allowSitesSignIn
          ? '<a class="button" href="/signin-with-chatgpt?return_to=%2F" target="_top">Continue with ChatGPT</a>'
          : '<a class="button" href="/" target="_top">Open NextRole</a>'
    }`,
  );
  bindLandingDemo(view);
}

let signingOut = false;
document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-sign-out]");
  if (!button || signingOut) return;
  signingOut = true;
  button.disabled = true;
  const status = button
    .closest(".account-panel")
    .querySelector(".sign-out-status");
  status.textContent = "";
  try {
    await signOutPublicAccount();
  } catch {
    status.textContent = "Could not sign out. Try again.";
    button.disabled = false;
    signingOut = false;
  }
});
