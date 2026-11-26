import { authHeaders } from "./public-auth.js";
export const onDemandSources = [
  "Google Jobs",
  "USAJOBS",
  "Lever",
  "Adzuna",
  "JSearch",
];

export async function searchJobSource(
  source,
  title,
  location,
  employer,
  cursor,
) {
  const response = await fetch(
    source === "Google Jobs" ? "/api/google-jobs" : "/api/job-sources",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ source, title, location, employer, cursor }),
    },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(data?.jobs))
    throw new Error(data?.error || source + " search is unavailable.");
  return data;
}
