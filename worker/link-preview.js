import { kytroRequest } from "./kytro.js";
import { lookupLinkedInPosting } from "./job-sources.js";
import { checkSearchRequest, json, readBody } from "./http.js";

const jobPaths = {
  "www.linkedin.com": /^\/jobs\/view\/[\w%-]+\/?$/,
  "www.indeed.com": /^\/viewjob\/?$/,
  "jobs.lever.co": /^\/[\w-]+\/[\w-]+\/?$/,
  "jobs.ashbyhq.com": /^\/[\w-]+\/[\w-]+\/?$/,
  "job-boards.greenhouse.io": /^\/[\w-]+\/jobs\/\d+\/?$/,
  "boards.greenhouse.io": /^\/[\w-]+\/jobs\/\d+\/?$/,
};

export function previewUrl(value, kind) {
  if (typeof value !== "string" || value.length > 2000) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return null;
  const indeedId = url.searchParams.get("jk");
  url.search = "";
  url.hash = "";
  if (kind === "profile") {
    if (
      !["linkedin.com", "www.linkedin.com"].includes(url.hostname) ||
      !/^\/in\/[\w%-]+\/?$/.test(url.pathname)
    )
      return null;
    url.hostname = "www.linkedin.com";
    return url;
  }
  if (
    kind !== "job" ||
    !Object.hasOwn(jobPaths, url.hostname) ||
    !jobPaths[url.hostname].test(url.pathname)
  )
    return null;
  if (url.hostname === "www.indeed.com") {
    if (!/^[a-f0-9]{16}$/i.test(indeedId || "")) return null;
    url.searchParams.set("jk", indeedId);
  }
  return url;
}

const clean = (value, limit) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, limit)
    : "";

function records(value) {
  if (Array.isArray(value)) return value.flatMap(records);
  if (!value || typeof value !== "object") return [];
  return [value, ...records(value["@graph"])];
}

export function jobDetails(documents) {
  const job = documents
    .flatMap(records)
    .find((entry) => [entry["@type"]].flat().includes("JobPosting"));
  if (!job) return null;
  const location = [job.jobLocation]
    .flat()
    .map((place) => {
      const address = place?.address;
      return typeof address === "string"
        ? address
        : [
            address?.addressLocality,
            address?.addressRegion,
            address?.addressCountry,
          ]
            .filter((part) => typeof part === "string" && part)
            .join(", ");
    })
    .filter(Boolean)
    .join(" · ");
  return {
    title: clean(job.title, 160),
    company: clean(job.hiringOrganization?.name, 120),
    location: clean(
      location || (job.jobLocationType === "TELECOMMUTE" ? "Remote" : ""),
      200,
    ),
    description:
      typeof job.description === "string"
        ? job.description.slice(0, 80000)
        : "",
  };
}

async function metadata(response) {
  const documents = [];
  const meta = new Map();
  let chunk = "";
  let bytes = 0;
  const reader = new HTMLRewriter()
    .on('script[type="application/ld+json"]', {
      text(piece) {
        chunk += piece.text;
        if (!piece.lastInTextNode) return;
        try {
          documents.push(JSON.parse(chunk));
        } catch {}
        chunk = "";
      },
    })
    .on("meta", {
      element(tag) {
        const key = tag.getAttribute("property");
        if (["og:title", "og:description", "og:type"].includes(key))
          meta.set(key, tag.getAttribute("content"));
      },
    })
    .transform(response)
    .body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) return { documents, meta };
    bytes += value.byteLength;
    if (bytes > 2_000_000) {
      await reader.cancel();
      throw new Error("Page too large");
    }
  }
}

function profileDetails(documents, meta) {
  const person = documents
    .flatMap(records)
    .find((entry) => [entry["@type"]].flat().includes("Person"));
  const parts = (meta.get("og:title") || "").split(/\s+[|–-]\s+/);
  const profilePage = /^profile$/i.test(meta.get("og:type") || "");
  const name = clean(person?.name || (profilePage ? parts[0] : ""), 160);
  if (!name) return null;
  return {
    name,
    role: clean(
      person?.jobTitle ||
        (profilePage && parts[1] !== "LinkedIn" ? parts[1] : ""),
      120,
    ),
    company: clean(person?.worksFor?.name, 120),
  };
}

export async function linkPreviewApi(request, origin, env = {}) {
  const invalid = checkSearchRequest(request, origin, "look up this link");
  if (invalid) return invalid;
  const { kind, url: value } = (await readBody(request, 4096)) || {};
  const url = previewUrl(value, kind);
  if (!url)
    return json(
      {
        error:
          kind === "profile"
            ? "Enter a public LinkedIn /in/ profile link."
            : "Autofill needs a direct posting link from LinkedIn, Indeed, Lever, Ashby, or Greenhouse.",
      },
      400,
    );
  const manualEntry =
    kind === "profile"
      ? "Enter the recipient’s name and role below."
      : "You can still enter the posting details below.";
  const unavailable = (error, code, upstreamStatus) =>
    json({ error: error + " " + manualEntry, code, upstreamStatus }, 422);
  try {
    const options = {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "text/html" },
    };
    let response = await fetch(url, options);
    if (kind === "job" && [301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("Location");
      const target = location && previewUrl(new URL(location, url).href, kind);
      if (target && target.origin === url.origin) {
        await response.body?.cancel();
        response = await fetch(target, options);
      }
    }
    const linkedinId =
      url.hostname === "www.linkedin.com" &&
      url.pathname.match(/(?:\/|-)(\d+)\/?$/)?.[1];
    if (kind === "job" && response.status === 999 && linkedinId) {
      const { details, error } = await lookupLinkedInPosting(
        linkedinId,
        env,
      ).catch(() => ({
        error: "LinkedIn Job Search could not retrieve this posting.",
      }));
      if (details) return json(details);
      return unavailable(error, "linkedin_lookup_unavailable", 999);
    }
    if (kind === "profile" && response.status === 999) {
      const { data, error } = await kytroRequest(
        "/v1/profile-by-url",
        {
          url: url.href,
          fields: "full_name,current_title,headline,current_company",
        },
        env,
      ).catch(() => ({
        error:
          "Kytro couldn’t look up this LinkedIn profile. Check your subscription or try again.",
      }));
      const profile = data?.data;
      const name = clean(profile?.full_name, 160);
      if (name)
        return json({
          name,
          role:
            clean(profile.current_title, 120) || clean(profile.headline, 120),
          company: clean(profile.current_company, 120),
        });
      return unavailable(
        error || "Kytro didn’t return public details for this profile.",
        "linkedin_profile_unavailable",
        999,
      );
    }
    if (!response.ok) {
      return unavailable(
        "The source site did not return the public page (HTTP " +
          response.status +
          ").",
        "source_http_error",
        response.status,
      );
    }
    if (
      !response.headers
        .get("Content-Type")
        ?.toLowerCase()
        .startsWith("text/html")
    )
      return unavailable(
        "The source did not return an HTML page.",
        "source_not_html",
      );
    const { documents, meta } = await metadata(response);
    const details =
      kind === "job" ? jobDetails(documents) : profileDetails(documents, meta);
    if (details && Object.values(details).some(Boolean)) return json(details);
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError")
      return unavailable(
        "The source site took too long to respond.",
        "source_timeout",
      );
    return unavailable(
      "NextRole could not load or parse the source page.",
      "source_read_failed",
    );
  }
  return unavailable(
    kind === "job"
      ? "The page didn’t expose structured job details."
      : "The page didn’t expose public profile details.",
    "source_metadata_missing",
  );
}
