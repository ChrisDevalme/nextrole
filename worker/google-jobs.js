import { checkSearchRequest, json, readBody } from "./http.js";
import { publicJobUrl } from "./job-links.js";

const googleJobsLimit = 60;
const reserveGoogleSearch = `INSERT INTO google_jobs_usage(month,requests) VALUES(?,1)
  ON CONFLICT(month) DO UPDATE SET requests=requests+1 WHERE requests < ?`;

async function googleJob(row) {
  const apply = Array.isArray(row?.apply_options) ? row.apply_options : [];
  const url =
    apply.map((option) => publicJobUrl(option?.link)).find(Boolean) ||
    publicJobUrl(row?.source_link) ||
    publicJobUrl(row?.share_link);
  if (
    !url ||
    typeof row.title !== "string" ||
    typeof row.company_name !== "string"
  )
    return null;
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(row.job_id || url),
  );
  const id = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const postedLabel = row.detected_extensions?.posted_at;
  const salary = row.detected_extensions?.salary;
  return {
    id: "google-" + id,
    title: row.title,
    company: row.company_name,
    location: row.location || "See posting",
    description: String(row.description || "").slice(0, 40000),
    url,
    source: "Google Jobs",
    postedLabel: typeof postedLabel === "string" ? postedLabel : "",
    salaryText: typeof salary === "string" ? salary : "",
    status: "Saved",
    contacts: [],
    log: [],
  };
}

export async function googleJobsApi(request, env, origin) {
  const invalid = checkSearchRequest(request, origin);
  if (invalid) return invalid;
  if (!env.SERPAPI_API_KEY)
    return json(
      {
        error: "Google Jobs needs a SerpApi key in the site’s server settings.",
      },
      503,
    );
  const { title, location, cursor } = (await readBody(request, 8192)) ?? {};
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 160 ||
    typeof location !== "string" ||
    location.length > 160 ||
    (cursor !== undefined &&
      (typeof cursor !== "string" || !cursor || cursor.length > 4096))
  ) {
    return json(
      { error: "Enter a job title and a valid location or page." },
      400,
    );
  }
  const url = new URL("https://serpapi.com/search");
  url.search = new URLSearchParams({
    engine: "google_jobs",
    q: [title.trim(), location.trim()].filter(Boolean).join(" "),
    api_key: env.SERPAPI_API_KEY,
  });
  if (cursor) url.searchParams.set("next_page_token", cursor);
  try {
    const month = new Date().toISOString().slice(0, 7);
    const reservation = await env.DB.prepare(reserveGoogleSearch)
      .bind(month, googleJobsLimit)
      .run();
    if (reservation.meta.changes !== 1)
      return json(
        {
          error:
            "NextRole reached its Google Jobs request limit for this month.",
        },
        429,
      );
    const response = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      redirect: "manual",
    });
    if (response.status === 429)
      return json(
        {
          error:
            "SerpApi’s search quota is unavailable. Check your SerpApi account.",
        },
        429,
      );
    if (response.status === 401 || response.status === 403)
      return json(
        {
          error:
            "SerpApi rejected the configured key. Check the site’s server settings.",
        },
        502,
      );
    if (!response.ok) throw new Error("Provider request failed");
    const data = await response.json();
    if (
      data.error &&
      !/\b(?:no results|hasn’t returned any results|hasn't returned any results)\b/i.test(
        data.error,
      )
    ) {
      throw new Error("Provider response failed");
    }
    const jobs = await Promise.all(
      (Array.isArray(data.jobs_results) ? data.jobs_results : [])
        .slice(0, 10)
        .map(googleJob),
    );
    return json({
      jobs: jobs.filter(Boolean),
      cursor: data.serpapi_pagination?.next_page_token || null,
    });
  } catch {
    return json(
      { error: "Google Jobs search is temporarily unavailable." },
      502,
    );
  }
}
