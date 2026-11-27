import { authHeaders } from "./public-auth.js";
export const onDemandSources = [
  "Google Jobs",
  "USAJOBS",
  "Lever",
  "Adzuna",
  "JSearch",
  "Active Jobs DB",
  "LinkedIn Job Search",
];

const recentPages = new Map();
const pageLifetimeMs = 15 * 60 * 1000;
const maxRecentPages = 30;

export async function searchJobSource(
  source,
  title,
  location,
  employer,
  cursor,
) {
  const query = { source, title, location, employer, cursor };
  const cacheKey = JSON.stringify(query);
  const cached = recentPages.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const response = await fetch(
    source === "Google Jobs" ? "/api/google-jobs" : "/api/job-sources",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: cacheKey,
    },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(data?.jobs))
    throw new Error(data?.error || source + " search is unavailable.");
  recentPages.delete(cacheKey);
  recentPages.set(cacheKey, { data, expiresAt: Date.now() + pageLifetimeMs });
  if (recentPages.size > maxRecentPages)
    recentPages.delete(recentPages.keys().next().value);
  return data;
}
