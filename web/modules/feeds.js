import { safe, payValue } from "./html.js";

const feedKey = "nextrole-remote-ok-v2";
export const refreshInterval = 24 * 60 * 60 * 1000;
export const feedSources = [
  { name: "Remote OK", key: feedKey, load: loadRemote },
  { name: "Jobicy", key: "nextrole-jobicy-v1", load: loadJobicy },
  { name: "Remotive", key: "nextrole-remotive-v1", load: loadRemotive },
  { name: "Arbeitnow", key: "nextrole-arbeitnow-v1", load: loadArbeitnow },
];
for (const source of feedSources) {
  source.cache = { jobs: [], updatedAt: 0 };
  try {
    const cached = JSON.parse(localStorage.getItem(source.key));
    if (Array.isArray(cached?.jobs) && Number.isFinite(cached.updatedAt))
      source.cache = cached;
  } catch {}
}
export let feedError = "",
  refreshing = false;
let nextAttempt = 0;
function openFeedCache() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      resolve(null);
      return;
    }
    const request = indexedDB.open("nextrole-feeds", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("feeds");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve(null);
  }).catch(() => null);
}
const feedDatabase = openFeedCache();
async function feedCacheRequest(action, mode) {
  const db = await feedDatabase;
  if (!db) return null;
  return new Promise((resolve, reject) => {
    const request = action(db.transaction("feeds", mode).objectStore("feeds"));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(() => null);
}
export const feedReady = Promise.all(
  feedSources.map(async (source) => {
    const cached = await feedCacheRequest(
      (store) => store.get(source.key),
      "readonly",
    );
    if (
      Array.isArray(cached?.jobs) &&
      cached.updatedAt > source.cache.updatedAt
    )
      source.cache = cached;
  }),
);
function htmlToText(raw) {
  const first = new DOMParser().parseFromString(
    raw.replace(/<\/?(?:p|li|br|div|h[1-6])\b[^>]*>/gi, "\n"),
    "text/html",
  );
  const second = new DOMParser().parseFromString(
    (first.body.textContent || "").replace(
      /<\/?(?:p|li|br|div|h[1-6])\b[^>]*>/gi,
      "\n",
    ),
    "text/html",
  );
  return (second.body.textContent || "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 40000);
}
function parseRemoteJobs(payload) {
  if (!Array.isArray(payload) || !payload[0]?.legal)
    throw new Error("Unexpected feed response");
  const jobs = new Map();
  for (const row of payload.slice(1)) {
    if (
      !row?.id ||
      typeof row.position !== "string" ||
      typeof row.company !== "string"
    )
      continue;
    const url = safe(row.url);
    if (!url || new URL(url).hostname !== "remoteok.com") continue;
    const id = "remoteok-" + row.id;
    const postedAt = Date.parse(row.date) || Number(row.epoch) * 1000 || 0;
    jobs.set(id, {
      id,
      title: row.position,
      company: row.company,
      location: row.location || "Remote · eligibility in posting",
      description: htmlToText(String(row.description || "")),
      tags: Array.isArray(row.tags) ? row.tags : [],
      minPay: payValue(row.salary_min),
      maxPay: payValue(row.salary_max),
      postedAt,
      url,
      source: "Remote OK",
      status: "Saved",
      contacts: [],
      log: [],
    });
  }
  return [...jobs.values()].sort((a, b) => b.postedAt - a.postedAt);
}
async function getFeed(url, signal) {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Feed unavailable");
  return response.json();
}
async function loadRemote() {
  return parseRemoteJobs(
    await getFeed("https://remoteok.com/api", AbortSignal.timeout(12000)),
  );
}
async function loadJobicy() {
  const url = new URL("https://jobicy.com/api/jobs?count=100");
  const signal = AbortSignal.timeout(30000);
  const jobs = new Map();
  const cursors = new Set();
  do {
    const data = await getFeed(url, signal);
    if (!Array.isArray(data?.jobs))
      throw new Error("Unexpected Jobicy response");
    for (const row of data.jobs) {
      const link = safe(row?.url);
      if (
        !row?.id ||
        typeof row.jobTitle !== "string" ||
        typeof row.companyName !== "string" ||
        !link ||
        new URL(link).hostname !== "jobicy.com"
      )
        continue;
      const comparablePay =
        row.salaryCurrency === "USD" && row.salaryPeriod === "yearly";
      const id = "jobicy-" + row.id;
      jobs.set(id, {
        id,
        title: row.jobTitle,
        company: row.companyName,
        location: row.jobGeo || "Remote · eligibility in posting",
        description: htmlToText(
          String(row.jobDescription || row.jobExcerpt || ""),
        ),
        minPay: comparablePay ? payValue(row.salaryMin) : null,
        maxPay: comparablePay ? payValue(row.salaryMax) : null,
        postedAt: Date.parse(row.pubDate) || 0,
        url: link,
        source: "Jobicy",
        status: "Saved",
        contacts: [],
        log: [],
      });
    }
    if (data.nextCursor == null) break;
    if (typeof data.nextCursor !== "string" || cursors.has(data.nextCursor))
      throw new Error("Invalid Jobicy cursor");
    cursors.add(data.nextCursor);
    url.searchParams.set("cursor", data.nextCursor);
  } while (true);
  return [...jobs.values()];
}
function normalizeBoardJob(
  source,
  id,
  url,
  title,
  company,
  location,
  description,
  postedAt,
  salaryText = "",
) {
  const link = safe(url);
  if (!id || typeof title !== "string" || typeof company !== "string" || !link)
    return null;
  return {
    id: source.toLowerCase() + "-" + id,
    url: link,
    title,
    company,
    location: location || "See posting",
    description: htmlToText(String(description || "")),
    postedAt,
    salaryText,
    source,
    status: "Saved",
    contacts: [],
    log: [],
  };
}
async function loadRemotive() {
  const data = await getFeed(
    "https://remotive.com/api/remote-jobs",
    AbortSignal.timeout(12000),
  );
  if (!Array.isArray(data.jobs))
    throw new Error("Unexpected Remotive response");
  return data.jobs
    .map((row) =>
      normalizeBoardJob(
        "Remotive",
        row.id,
        row.url,
        row.title,
        row.company_name,
        row.candidate_required_location,
        row.description,
        Date.parse(row.publication_date) || 0,
        row.salary,
      ),
    )
    .filter(Boolean);
}
async function loadArbeitnow() {
  const endpoint = "https://www.arbeitnow.com/api/job-board-api";
  const signal = AbortSignal.timeout(25000);
  const jobs = new Map();
  for (let page = 1; page <= 3; page++) {
    const data = await getFeed(endpoint + "?page=" + page, signal);
    if (!Array.isArray(data.data))
      throw new Error("Unexpected Arbeitnow response");
    for (const row of data.data) {
      const location = [row.location, row.remote ? "Remote" : ""]
        .filter(Boolean)
        .join(" · ");
      const job = normalizeBoardJob(
        "Arbeitnow",
        row.slug,
        row.url,
        row.title,
        row.company_name,
        location,
        row.description,
        Number(row.created_at) * 1000 || 0,
      );
      if (job) jobs.set(job.id, job);
    }
    if (!data.links?.next) break;
  }
  return [...jobs.values()];
}
export async function refreshFeed(force = false, onChange = () => {}) {
  await feedReady;
  if (refreshing || (!force && Date.now() < nextAttempt)) return;
  const due = feedSources.filter(
    (source) => force || Date.now() - source.cache.updatedAt >= refreshInterval,
  );
  if (!due.length) return;
  refreshing = true;
  feedError = "";
  onChange();
  const results = await Promise.allSettled(
    due.map(async (source) => {
      const jobs = await source.load();
      source.cache = { jobs, updatedAt: Date.now() };
      await feedCacheRequest(
        (store) => store.put(source.cache, source.key),
        "readwrite",
      );
    }),
  );
  const unavailable = due
    .filter((source, index) => results[index].status === "rejected")
    .map((source) => source.name);
  nextAttempt = unavailable.length ? Date.now() + 60 * 60 * 1000 : 0;
  if (unavailable.length)
    feedError =
      "Could not refresh " +
      unavailable.join(" and ") +
      ". Showing available listings.";
  refreshing = false;
  onChange();
}

export function availableJobs() {
  return feedSources.flatMap((source) => source.cache.jobs);
}
