import { authLanding, bindLandingDemo } from "./auth-landing.js";
import { esc } from "./html.js";

let client;
let config;
const authCallback = () => new URL("/sign-in", location.origin).href;

export async function initializePublicAuth(settings) {
  config = settings;
  if (!config) return;
  const { AuthClient } = await import("/vendor/auth-client.js");
  client = new AuthClient({
    url: config.url + "/auth/v1",
    headers: { apikey: config.publishableKey },
    storageKey: "nextrole-auth:" + config.url,
    flowType: "pkce",
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  });
}

export async function authHeaders() {
  if (!client) return {};
  const { data } = await client.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: "Bearer " + token } : {};
}

export async function signOutPublicAccount() {
  if (!client) return;
  const { error } = await client.signOut({ scope: "local" });
  if (error) throw error;
  location.assign("/sign-in");
}

const modes = {
  signin: "Sign in",
  signup: "Create account",
  forgot: "Reset password",
  verify: "Resend verification email",
  reset: "Set new password",
};

function formMarkup(mode, status, email) {
  const signup = mode === "signup";
  return `<h2 tabindex="-1">${modes[mode]}</h2>
    <p class="muted">Use your NextRole account to save your applications and resumes.</p>
    <form class="stack" id="public-auth-form">
      ${signup ? '<label>Username<input name="username" autocomplete="username" required maxlength="40" minlength="2"></label>' : ""}
      ${mode !== "reset" ? `<label>Email<input name="email" type="email" autocomplete="email" required maxlength="254" value="${esc(email)}"></label>` : ""}
      ${!["forgot", "verify"].includes(mode) ? `<label>${mode === "reset" ? "New password" : "Password"}<input name="password" type="password" autocomplete="${mode === "signin" ? "current-password" : "new-password"}" required maxlength="128" ${mode !== "signin" ? 'minlength="6"' : ""}></label>` : ""}
      <button type="submit">${modes[mode]}</button>
    </form>
    <p class="muted" role="status" id="auth-status">${esc(status)}</p>
    <div class="auth-options">
      ${mode === "signin" ? '<button type="button" class="secondary" data-auth-mode="signup">Create an account</button><button type="button" class="secondary" data-auth-mode="forgot">Forgot password?</button><button type="button" class="secondary" data-auth-mode="verify">Resend verification email</button>' : '<button type="button" class="secondary" data-auth-mode="signin">Back to sign in</button>'}
      ${mode === "signin" && config.google ? '<button type="button" class="secondary" data-auth-provider="google">Continue with Google</button>' : ""}
      ${mode === "signin" && config.linkedin ? '<button type="button" class="secondary" data-auth-provider="linkedin_oidc">Continue with LinkedIn</button>' : ""}
    </div>
  `;
}

export function showPublicAuth(view, mode = "signin", status = "", email = "") {
  if (!client) {
    view.innerHTML = authLanding(
      "<h2>NextRole accounts</h2><p>Account registration is unavailable until the site owner connects the authentication service.</p>",
    );
    bindLandingDemo(view);
    return;
  }

  view.innerHTML = authLanding(formMarkup(mode, status, email));
  bindLandingDemo(view);
  const form = view.querySelector("#public-auth-form");
  const message = view.querySelector("#auth-status");

  for (const button of view.querySelectorAll("[data-auth-mode]")) {
    button.addEventListener("click", () => {
      showPublicAuth(
        view,
        button.dataset.authMode,
        "",
        form.elements.email?.value ?? email,
      );
      view.querySelector("#account h2")?.focus();
    });
  }
  for (const button of view.querySelectorAll("[data-auth-provider]")) {
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const { error } = await client.signInWithOAuth({
          provider: button.dataset.authProvider,
          options: { redirectTo: authCallback() },
        });
        if (error) throw error;
      } catch {
        message.textContent =
          "Social sign-in is unavailable. Try email sign-in.";
        button.disabled = false;
      }
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = new FormData(form);
    const email = String(values.get("email") || "").trim();
    const password = String(values.get("password") || "");
    const button = form.querySelector("button");
    button.disabled = true;
    message.textContent = "";

    try {
      if (mode === "signup") {
        const username = String(values.get("username") || "").trim();
        if (username.length < 2) {
          message.textContent =
            "Enter a username with at least two characters.";
          return;
        }
        const { error } = await client.signUp({
          email,
          password,
          options: { data: { username }, emailRedirectTo: authCallback() },
        });
        if (error) throw error;
        showPublicAuth(
          view,
          "signin",
          "If your account can be created, check your email to verify it before signing in.",
          email,
        );
        return;
      }
      if (mode === "verify") {
        const { error } = await client.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: authCallback() },
        });
        if (error) throw error;
        showPublicAuth(
          view,
          "signin",
          "If your account is awaiting verification, a new link will be sent.",
          email,
        );
        return;
      }
      if (mode === "forgot") {
        const { error } = await client.resetPasswordForEmail(email, {
          redirectTo: authCallback() + "?mode=reset",
        });
        if (error) throw error;
        showPublicAuth(
          view,
          "signin",
          "If an account exists, a password reset link will be sent.",
          email,
        );
        return;
      }
      if (mode === "reset") {
        const { error } = await client.updateUser({ password });
        if (error) throw error;
      } else {
        const { error } = await client.signInWithPassword({ email, password });
        if (error) throw error;
      }
      location.assign("/");
    } catch (error) {
      if (error?.code === "email_not_confirmed") {
        showPublicAuth(
          view,
          "verify",
          "Verify your email before signing in. You can request a new link below.",
          email,
        );
        return;
      }
      if (mode === "signup" && error?.code === "email_address_invalid") {
        message.textContent =
          "This email address was rejected. Check for typos or use another email address you can access.";
        return;
      }
      if (mode === "signup" && error?.code === "email_address_not_authorized") {
        message.textContent =
          "NextRole can’t send a verification email to this address yet.";
        return;
      }
      message.textContent =
        error?.status === 429
          ? "Too many requests. Wait a moment before trying again."
          : mode === "signin"
            ? "Couldn’t sign in. Check your email and password or use Forgot password."
            : "Couldn’t complete your request. Check the form or try again.";
    } finally {
      button.disabled = false;
    }
  });
}
