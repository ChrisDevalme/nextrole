import { assets } from "./assets.js";
import { googleJobsApi } from "./google-jobs.js";
import { jobSourcesApi } from "./job-sources.js";
import { sessionApi } from "./session.js";
import { workspaceApi } from "./workspace.js";

export default {
  fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (pathname === "/api/session") return sessionApi(request);
    if (pathname === "/api/job-sources")
      return jobSourcesApi(request, env, origin);
    if (pathname === "/api/google-jobs")
      return googleJobsApi(request, env, origin);
    if (pathname === "/api/workspace")
      return workspaceApi(request, env.DB, origin);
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
