import { esc } from "./html.js";

export const localMode = ["127.0.0.1", "localhost"].includes(location.hostname);
export const session = { id: null, email: "", local: localMode };
const signInUrl = "/signin-with-chatgpt?return_to=%2F";
const signOutUrl = "/signout-with-chatgpt?return_to=%2Fsign-in";

export async function loadSession() {
  if (localMode) return true;
  const response = await fetch("/api/session", { cache: "no-store" });
  if (response.status === 401) return false;
  if (!response.ok) throw new Error("Could not check your account.");
  const data = await response.json();
  if (typeof data.id !== "string" || !data.id)
    throw new Error("Could not check your account.");
  session.id = data.id;
  session.email = typeof data.email === "string" ? data.email : "";
  return true;
}

export function accountPanel() {
  if (localMode) return '<p class="muted">Local development workspace</p>';
  return `<p class="muted">Signed in${session.email ? " as " + esc(session.email) : ""}</p><a href="${signOutUrl}" target="_top">Sign out</a>`;
}

export function showSignIn({ signedIn = false, failed = false } = {}) {
  document.body.classList.add("sign-in-page");
  const message = failed
    ? "NextRole couldn’t check your account. Try signing in again."
    : "Sign in to access the job search workspace connected to your account.";
  document.querySelector("#view").innerHTML =
    `<section class="panel sign-in-panel"><h1>Sign in to NextRole</h1>
    <p class="muted">${message}</p>
    ${
      signedIn
        ? `<p>Signed in${session.email ? " as " + esc(session.email) : ""}.</p><div class="actions"><a class="button" href="/">Open workspace</a><a href="${signOutUrl}" target="_top">Sign out</a></div>`
        : `<a class="button" href="${signInUrl}" target="_top">Continue with ChatGPT</a>`
    }</section>`;
}
