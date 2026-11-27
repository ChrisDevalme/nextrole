import { assets } from "./assets.js";
import {
  authenticateRequest,
  authProvider,
  publicAuthConfig,
} from "./deployment-auth.js";
import { json } from "./http.js";
import { googleJobsApi } from "./google-jobs.js";
import { jobSourcesApi } from "./job-sources.js";
import { linkPreviewApi } from "./link-preview.js";
import { peopleSearchApi } from "./people-search.js";
import { outreachDraftApi } from "./outreach-draft.js";
import { sessionApi } from "./session.js";
import { workspaceApi } from "./workspace.js";

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      const provider = authProvider(request, env);
      if (pathname === "/api/auth-config") {
        if (request.method !== "GET")
          return json({ error: "Method unavailable." }, 405);
        if (provider === "chatgpt") return json({ provider });
        try {
          return json({ provider, config: publicAuthConfig(env) });
        } catch {
          return json(
            { provider, error: "Account service configuration is invalid." },
            503,
          );
        }
      }
      let authenticated;
      try {
        authenticated = await authenticateRequest(request, provider, env);
      } catch {
        return json(
          {
            provider,
            error: "Could not verify your sign-in. Try signing in again.",
          },
          503,
        );
      }
      if (pathname === "/api/session")
        return sessionApi(authenticated, provider);
      if (pathname === "/api/job-sources")
        return jobSourcesApi(authenticated, env, origin);
      if (pathname === "/api/google-jobs")
        return googleJobsApi(authenticated, env, origin);
      if (pathname === "/api/outreach-draft")
        return outreachDraftApi(authenticated, origin, env);
      if (pathname === "/api/people-search")
        return peopleSearchApi(authenticated, origin, env);
      if (pathname === "/api/link-preview")
        return linkPreviewApi(authenticated, origin, env);
      if (pathname === "/api/workspace")
        return workspaceApi(authenticated, env.DB, origin);
    }
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405 });
    const assetPath = pathname === "/sign-in" ? "/" : pathname;
    const asset = Object.hasOwn(assets, assetPath) ? assets[assetPath] : null;
    if (!asset) return new Response("Page unavailable", { status: 404 });
    return new Response(request.method === "HEAD" ? null : asset.body, {
      headers: {
        "Content-Type": asset.type,
        "Cache-Control": pathname === "/sign-in" ? "no-store" : "no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
