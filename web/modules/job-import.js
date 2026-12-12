import { safe } from "./html.js";

const columns = {
  title: ["jobtitle", "title", "position", "role"],
  company: ["employer", "company", "companyname", "organization"],
  location: ["city", "location", "joblocation"],
  url: [
    "mainlinktoposting",
    "postingurl",
    "joburl",
    "url",
    "applylink",
    "link",
  ],
  secondary: ["secondarylink"],
  date: ["dateposted", "posteddate", "postedat"],
  salaryText: ["salary", "salaryrange", "pay"],
  description: ["jobdescription", "description"],
  track: ["jobtrack", "track"],
  specialty: ["jobspecialty", "specialty", "speciality"],
};

const headerKey = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const field = (value, max) =>
  String(value ?? "")
    .trim()
    .slice(0, max);

function postingKey(value) {
  const link = safe(value);
  if (!link) return "";
  const url = new URL(link);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^utm_/i.test(key) || ["trackingId", "refId", "eBP"].includes(key))
      url.searchParams.delete(key);
  }
  if (/(^|\.)indeed\.com$/.test(url.hostname) && url.searchParams.get("jk"))
    return "indeed:" + url.searchParams.get("jk");
  const linkedinId =
    /(^|\.)linkedin\.com$/.test(url.hostname) &&
    url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1];
  if (linkedinId) return "linkedin:" + linkedinId;
  url.searchParams.sort();
  return url.href;
}

const detailsKey = (job) =>
  JSON.stringify(
    [job.title, job.company, job.location].map((value) =>
      String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " "),
    ),
  );

export function collectJobs(
  rows,
  existing,
  createId = () => crypto.randomUUID(),
) {
  const header = rows.findIndex((row) => row.some((cell) => field(cell, 1)));
  const headers = (rows[header] ?? []).map(headerKey);
  const indexes = Object.fromEntries(
    Object.entries(columns).map(([name, aliases]) => [
      name,
      aliases
        .map((alias) => headers.indexOf(alias))
        .find((index) => index >= 0) ?? -1,
    ]),
  );
  if (indexes.title < 0 || indexes.company < 0)
    throw new Error(
      "The first row needs Job Title and Employer or Company columns.",
    );

  const urls = new Set(
    existing.map((job) => postingKey(job.url)).filter(Boolean),
  );
  const details = new Set(existing.map(detailsKey));
  const withoutUrl = new Set(
    existing.filter((job) => !postingKey(job.url)).map(detailsKey),
  );
  const matchingExisting = new Map();
  const existingWithoutUrl = new Map();
  for (const job of existing) {
    const key = postingKey(job.url);
    if (key) matchingExisting.set(key, job);
    else existingWithoutUrl.set(detailsKey(job), job);
    matchingExisting.set(detailsKey(job), job);
  }
  const updates = new Map();
  const jobs = [];
  let duplicates = 0;
  let invalid = 0;
  for (const row of rows.slice(header + 1)) {
    if (!row.some((cell) => field(cell, 1))) continue;
    const get = (name, max) => field(row[indexes[name]], max);
    const title = get("title", 160);
    const company = get("company", 120);
    if (!title || !company) {
      invalid++;
      continue;
    }
    const location = get("location", 200);
    const url = safe(get("url", 2048)) || safe(get("secondary", 2048));
    const key = postingKey(url);
    const signature = detailsKey({ title, company, location });
    const track = get("track", 160);
    const specialty = get("specialty", 160);
    const classifications = {
      ...(track ? { track } : {}),
      ...(specialty ? { specialty } : {}),
    };
    if (
      key ? urls.has(key) || withoutUrl.has(signature) : details.has(signature)
    ) {
      const match =
        matchingExisting.get(key) ||
        (key
          ? existingWithoutUrl.get(signature)
          : matchingExisting.get(signature));
      if (
        match &&
        ((track && track !== match.track) ||
          (specialty && specialty !== match.specialty))
      )
        updates.set(match.id, { ...updates.get(match.id), ...classifications });
      duplicates++;
      continue;
    }
    if (key) urls.add(key);
    else withoutUrl.add(signature);
    details.add(signature);
    const date = row[indexes.date];
    const postedAt =
      date instanceof Date
        ? date.getTime()
        : typeof date === "string"
          ? Date.parse(date)
          : NaN;
    const salaryText = get("salaryText", 200);
    jobs.push({
      id: createId(),
      title,
      company,
      location,
      url,
      description: get("description", 40000),
      ...(Number.isFinite(postedAt) ? { postedAt } : {}),
      ...(salaryText ? { salaryText } : {}),
      ...classifications,
      source: "File",
      status: "Saved",
      contacts: [],
      log: [],
    });
  }
  return { jobs, duplicates, invalid, updates };
}

export async function readJobFile(file) {
  if (file.size > 5_000_000)
    throw new Error("Choose a file smaller than 5 MB.");
  if (!/\.(csv|xlsx)$/i.test(file.name))
    throw new Error("Choose a .csv or .xlsx file.");
  const { parse, readSheet } = await import("/vendor/job-import.js");
  if (/\.xlsx$/i.test(file.name)) return readSheet(file);
  const result = parse(await file.text(), { skipEmptyLines: "greedy" });
  if (result.errors.some((error) => error.type !== "Delimiter"))
    throw new Error(
      "The CSV could not be read. Re-export it as CSV and try again.",
    );
  return result.data;
}
