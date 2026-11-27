import { checkSearchRequest, json, readBody } from "./http.js";
import { publicJobUrl } from "./job-links.js";

const externalJobSources = {
  USAJOBS: {
    keys: ["USAJOBS_API_KEY", "USAJOBS_EMAIL"],
    search: usajobs,
    monthlyLimit: 60,
  },
  Lever: { keys: [], search: leverJobs },
  Adzuna: {
    keys: ["ADZUNA_APP_ID", "ADZUNA_APP_KEY"],
    search: adzunaJobs,
    monthlyLimit: 20,
  },
  JSearch: {
    keys: ["JSEARCH_RAPIDAPI_KEY"],
    search: jsearchJobs,
    monthlyLimit: 60,
  },
  "Active Jobs DB": fantasticProvider(
    "Active Jobs DB",
    "active-jobs-db",
    "active-ats",
    "ACTIVE_JOBS_DB_MONTHLY_LIMIT",
  ),
  "LinkedIn Job Search": fantasticProvider(
    "LinkedIn Job Search",
    "linkedin-job-search-api",
    "active-jb",
    "LINKEDIN_JOB_SEARCH_MONTHLY_LIMIT",
  ),
};

function listing(
  source,
  id,
  title,
  company,
  location,
  description,
  link,
  metadata = {},
) {
  const url = publicJobUrl(link);
  if (
    !url ||
    typeof title !== "string" ||
    !title.trim() ||
    typeof company !== "string" ||
    !id
  )
    return null;
  return {
    id: source.toLowerCase() + "-" + id,
    title,
    company,
    location: location || "See posting",
    description: String(description || "").slice(0, 40000),
    url,
    source,
    status: "Saved",
    contacts: [],
    log: [],
    ...metadata,
  };
}

export async function providerJson(url, headers = {}) {
  const response = await fetch(url, {
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Provider unavailable");
  return response.json();
}

async function usajobs({ title, location, cursor }, env) {
  const page = Number(cursor || 1);
  const limit = 20;
  const url = new URL("https://data.usajobs.gov/api/Search");
  url.search = new URLSearchParams({
    PositionTitle: title,
    LocationName: location,
    Page: page,
    ResultsPerPage: limit,
  });
  const data = await providerJson(url, {
    "User-Agent": env.USAJOBS_EMAIL,
    "Authorization-Key": env.USAJOBS_API_KEY,
  });
  const result = data.SearchResult;
  if (!Array.isArray(result?.SearchResultItems))
    throw new Error("Unexpected USAJOBS response");
  const jobs = result.SearchResultItems.map(
    ({ MatchedObjectId, MatchedObjectDescriptor: job }) => {
      const pay = job?.PositionRemuneration?.[0];
      return listing(
        "USAJOBS",
        MatchedObjectId,
        job?.PositionTitle,
        job?.OrganizationName,
        job?.PositionLocationDisplay,
        job?.UserArea?.Details?.JobSummary,
        job?.PositionURI,
        {
          postedAt: Date.parse(job?.PublicationStartDate) || 0,
          salaryText:
            pay?.MinimumRange && pay?.MaximumRange
              ? `USD ${pay.MinimumRange}–${pay.MaximumRange} ${pay.RateIntervalCode || ""}`.trim()
              : "",
        },
      );
    },
  ).filter(Boolean);
  return {
    jobs,
    cursor:
      page * limit < Number(result.SearchResultCountAll)
        ? String(page + 1)
        : null,
  };
}

async function leverJobs({ title, location, cursor, employer }) {
  const page = Number(cursor || 1);
  const limit = 25;
  const url = new URL("https://api.lever.co/v0/postings/" + employer);
  url.search = new URLSearchParams({
    mode: "json",
    limit,
    skip: (page - 1) * limit,
  });
  const data = await providerJson(url);
  if (!Array.isArray(data)) throw new Error("Unexpected Lever response");
  const normalizedTitle = title.toLowerCase();
  const normalizedLocation = location.toLowerCase();
  const jobs = data
    .filter(
      (job) =>
        String(job.text || "")
          .toLowerCase()
          .includes(normalizedTitle) &&
        String(job.categories?.location || "")
          .toLowerCase()
          .includes(normalizedLocation),
    )
    .map((job) => {
      const description = [
        job.descriptionPlain,
        ...(job.lists || []).map(
          (section) =>
            section.text +
            "\n" +
            String(section.content || "").replace(/<[^>]*>/g, " "),
        ),
        job.additionalPlain,
      ]
        .filter(Boolean)
        .join("\n\n");
      return listing(
        "Lever",
        job.id,
        job.text,
        employer,
        job.categories?.location,
        description,
        job.hostedUrl || job.applyUrl,
        {
          postedAt: Number(job.createdAt) || 0,
        },
      );
    })
    .filter(Boolean);
  return { jobs, cursor: data.length === limit ? String(page + 1) : null };
}

async function adzunaJobs({ title, location, cursor }, env) {
  const page = Number(cursor || 1);
  const limit = 20;
  const url = new URL("https://api.adzuna.com/v1/api/jobs/us/search/" + page);
  url.search = new URLSearchParams({
    app_id: env.ADZUNA_APP_ID,
    app_key: env.ADZUNA_APP_KEY,
    results_per_page: limit,
    what: title,
    where: location,
  });
  const data = await providerJson(url, { Accept: "application/json" });
  if (!Array.isArray(data.results))
    throw new Error("Unexpected Adzuna response");
  const jobs = data.results
    .map((job) =>
      listing(
        "Adzuna",
        job.id,
        job.title,
        job.company?.display_name || "Employer not listed",
        job.location?.display_name,
        job.description,
        job.redirect_url,
        { postedAt: Date.parse(job.created) || 0 },
      ),
    )
    .filter(Boolean);
  return {
    jobs,
    cursor: page * limit < Number(data.count) ? String(page + 1) : null,
  };
}

async function jsearchJobs({ title, location, cursor }, env) {
  const url = new URL("https://jsearch.p.rapidapi.com/search-v2");
  url.search = new URLSearchParams({
    query: [title, location].filter(Boolean).join(" in "),
    country: "us",
    num_pages: 1,
  });
  if (cursor) url.searchParams.set("cursor", cursor);
  const data = await providerJson(url, {
    "X-RapidAPI-Host": url.hostname,
    "X-RapidAPI-Key": env.JSEARCH_RAPIDAPI_KEY,
  });
  if (!Array.isArray(data.data?.jobs))
    throw new Error("Unexpected JSearch response");
  const jobs = data.data.jobs
    .map((job) =>
      listing(
        "JSearch",
        job.job_id,
        job.job_title,
        job.employer_name,
        job.job_location ||
          [job.job_city, job.job_state, job.job_country]
            .filter(Boolean)
            .join(", "),
        job.job_description,
        job.job_apply_link,
        { postedAt: Date.parse(job.job_posted_at_datetime_utc) || 0 },
      ),
    )
    .filter(Boolean);
  return { jobs, cursor: data.data.cursor || null };
}

function fantasticProvider(source, host, endpoint, quotaSetting) {
  return {
    keys: ["RAPIDAPI_KEY", quotaSetting],
    quotaSetting,
    requiresTitle: true,
    async search({ title, location, cursor, linkedinId }, env) {
      const page = Number(cursor || 1);
      const limit = linkedinId ? 1 : 10;
      const url = new URL("https://" + host + ".p.rapidapi.com/" + endpoint);
      url.search = new URLSearchParams({
        title,
        time_frame: "7d",
        description_format: "text",
        limit: String(limit),
        offset: String((page - 1) * limit),
      });
      if (linkedinId) {
        url.searchParams.delete("title");
        url.searchParams.set("linkedin_id", linkedinId);
        url.searchParams.set("time_frame", "6m");
      }
      if (location) url.searchParams.set("location", location);
      if (endpoint === "active-jb") url.searchParams.set("source", "linkedin");
      const data = await providerJson(url, {
        "X-RapidAPI-Host": url.hostname,
        "X-RapidAPI-Key": env.RAPIDAPI_KEY,
      });
      if (!Array.isArray(data))
        throw new Error("Unexpected Fantastic.jobs response");
      const jobs = data
        .filter((job) => !linkedinId || String(job?.linkedin_id) === linkedinId)
        .map((job) =>
          listing(
            source,
            job?.id,
            job?.title,
            job?.organization || "Employer not listed",
            Array.isArray(job?.locations_derived)
              ? job.locations_derived.join(" · ")
              : "",
            job?.description_text,
            job?.url,
            { postedAt: Date.parse(job?.date_posted) || 0 },
          ),
        )
        .filter(Boolean);
      return {
        jobs,
        cursor: data.length === limit && page < 999 ? String(page + 1) : null,
      };
    },
  };
}

const reserveProviderSearch = `INSERT INTO job_provider_usage(provider,month,requests) VALUES(?,?,1)
  ON CONFLICT(provider,month) DO UPDATE SET requests=requests+1 WHERE requests < ?`;

export async function reserveSearch(env, source, limit) {
  const month = new Date().toISOString().slice(0, 7);
  const reservation = await env.DB.prepare(reserveProviderSearch)
    .bind(source, month, limit)
    .run();
  return reservation.meta.changes === 1;
}

async function lookupOmkarPosting(id, env, limit) {
  if (!(await reserveSearch(env, "Omkar LinkedIn Job Details", limit)))
    return {
      error: "LinkedIn job autofill reached its monthly request limit.",
    };
  const url = new URL(
    "https://best-linkedin-jobs-scraper-free-1000-calls.p.rapidapi.com/jobs/details",
  );
  url.searchParams.set("job", id);
  const job = await providerJson(url, {
    "X-RapidAPI-Host": url.hostname,
    "X-RapidAPI-Key": env.RAPIDAPI_KEY,
  });
  if (
    String(job?.id) !== id ||
    typeof job.title !== "string" ||
    !job.title.trim()
  )
    return {
      error: "The job details provider did not return this LinkedIn posting.",
    };
  const field = (text, limit) =>
    typeof text === "string" ? text.trim().slice(0, limit) : "";
  return {
    details: {
      title: field(job.title, 160),
      company: field(job.company?.name, 120),
      location: field(job.location, 200),
      description: field(job.description_text, 40000),
      descriptionIsPlainText: true,
    },
  };
}

export async function lookupLinkedInPosting(id, env) {
  const omkarLimit = Number(env.OMKAR_LINKEDIN_MONTHLY_LIMIT ?? 60);
  if (env.RAPIDAPI_KEY && omkarLimit !== 0) {
    if (
      !Number.isSafeInteger(omkarLimit) ||
      omkarLimit < 1 ||
      omkarLimit > 1000
    )
      return {
        error:
          "Set OMKAR_LINKEDIN_MONTHLY_LIMIT to a whole number from 0 to 1000.",
      };
    return lookupOmkarPosting(id, env, omkarLimit);
  }
  const source = "LinkedIn Job Search";
  const provider = externalJobSources[source];
  const limit = Number(env[provider.quotaSetting]);
  if (
    provider.keys.some((key) => !env[key]) ||
    !Number.isSafeInteger(limit) ||
    limit < 1
  )
    return {
      error:
        "LinkedIn blocked direct lookup. Enable LinkedIn Job Search to import this posting.",
    };
  if (!(await reserveSearch(env, source, limit)))
    return { error: "LinkedIn Job Search reached its monthly request limit." };
  const { jobs } = await provider.search({ linkedinId: id }, env);
  const job = jobs[0];
  if (!job) return { error: "LinkedIn Job Search does not have this posting." };
  return {
    details: {
      title: job.title,
      company: job.company,
      location: job.location,
      description: job.description,
    },
  };
}

export async function jobSourcesApi(request, env, origin) {
  const invalid = checkSearchRequest(request, origin);
  if (invalid) return invalid;
  const {
    source,
    title,
    location,
    cursor,
    employer = "",
  } = (await readBody(request, 8192)) ?? {};
  const provider = Object.hasOwn(externalJobSources, source)
    ? externalJobSources[source]
    : null;
  if (
    !provider ||
    typeof title !== "string" ||
    title.length > 160 ||
    ((provider.requiresTitle || ["Adzuna", "JSearch"].includes(source)) &&
      !title.trim()) ||
    typeof location !== "string" ||
    location.length > 160 ||
    (cursor !== undefined &&
      (typeof cursor !== "string" ||
        !cursor ||
        cursor.length > 4096 ||
        (source !== "JSearch" && !/^[1-9][0-9]{0,2}$/.test(cursor))))
  ) {
    return json({ error: "Enter a valid job search." }, 400);
  }
  if (
    source === "Lever" &&
    (typeof employer !== "string" ||
      !/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(employer))
  ) {
    return json(
      {
        error:
          "Enter a Lever employer slug, such as the name after jobs.lever.co/.",
      },
      400,
    );
  }
  const missing = provider.keys.filter((key) => !env[key]);
  if (missing.length)
    return json(
      {
        error:
          source +
          " needs " +
          missing.join(" and ") +
          " in the site’s server settings.",
      },
      503,
    );
  const monthlyLimit = provider.quotaSetting
    ? Number(env[provider.quotaSetting])
    : provider.monthlyLimit;
  if (
    provider.quotaSetting &&
    (!Number.isSafeInteger(monthlyLimit) || monthlyLimit < 1)
  )
    return json(
      {
        error: "Configure a positive monthly request limit for " + source + ".",
      },
      503,
    );
  try {
    if (monthlyLimit && !(await reserveSearch(env, source, monthlyLimit)))
      return json(
        { error: "NextRole reached its monthly " + source + " request limit." },
        429,
      );
    return json(
      await provider.search(
        { title: title.trim(), location: location.trim(), cursor, employer },
        env,
      ),
    );
  } catch {
    return json(
      {
        error:
          source === "Lever"
            ? "Could not load this employer board. Check the Lever slug and try again."
            : source + " search is temporarily unavailable.",
      },
      502,
    );
  }
}
