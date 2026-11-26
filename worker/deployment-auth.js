const sitesHostname = "nextrole-workspace.mythicriver13.chatgpt.site";

export function authProvider(request, env) {
  return new URL(request.url).hostname ===
    (env.NEXTROLE_SITES_HOST || sitesHostname)
    ? "chatgpt"
    : "supabase";
}

export function publicAuthConfig(env) {
  if (!env.NEXTROLE_AUTH_URL || !env.NEXTROLE_AUTH_PUBLISHABLE_KEY) return null;
  if (
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.NEXTROLE_AUTH_PUBLISHABLE_KEY)
  ) {
    throw new Error("Use a Supabase publishable key.");
  }
  const url = new URL(env.NEXTROLE_AUTH_URL);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Invalid authentication URL");
  }
  return {
    url: url.origin,
    publishableKey: env.NEXTROLE_AUTH_PUBLISHABLE_KEY,
    google: env.NEXTROLE_AUTH_GOOGLE === "true",
    linkedin: env.NEXTROLE_AUTH_LINKEDIN === "true",
  };
}

export async function authenticateRequest(request, provider, env) {
  if (provider === "chatgpt") return request;

  const headers = new Headers(request.headers);
  headers.delete("oai-authenticated-user-id");
  headers.delete("oai-authenticated-user-email");
  const token = headers.get("Authorization");
  headers.delete("Authorization");

  const config = publicAuthConfig(env);
  if (config && token?.startsWith("Bearer ") && token.length <= 8192) {
    const response = await fetch(config.url + "/auth/v1/user", {
      headers: { apikey: config.publishableKey, Authorization: token },
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const user = await response.json();
      if (typeof user.id === "string" && user.id && user.email_confirmed_at) {
        headers.set(
          "oai-authenticated-user-id",
          "supabase:" + config.url + ":" + user.id,
        );
        if (typeof user.email === "string" && user.email) {
          headers.set("oai-authenticated-user-email", user.email);
        }
      }
    } else if (![401, 403].includes(response.status)) {
      throw new Error("Authentication verification unavailable");
    }
  }

  return new Request(request, { headers });
}
