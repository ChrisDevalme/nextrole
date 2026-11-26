const sitesHostname = "nextrole-workspace.mythicriver13.chatgpt.site";

export function authProvider(request, env) {
  return new URL(request.url).hostname ===
    (env.NEXTROLE_SITES_HOST || sitesHostname)
    ? "chatgpt"
    : "cloudflare";
}

export async function authenticateRequest(request, provider, context) {
  if (provider === "chatgpt") return request;

  // Only the Access execution context can establish an account on this host.
  const headers = new Headers(request.headers);
  headers.delete("oai-authenticated-user-id");
  headers.delete("oai-authenticated-user-email");

  if (context?.access) {
    const identity = await context.access.getIdentity();
    if (typeof identity?.user_uuid === "string" && identity.user_uuid) {
      headers.set(
        "oai-authenticated-user-id",
        "cloudflare:" + identity.user_uuid,
      );
      if (typeof identity.email === "string" && identity.email) {
        headers.set("oai-authenticated-user-email", identity.email);
      }
    }
  }
  return new Request(request, { headers });
}
