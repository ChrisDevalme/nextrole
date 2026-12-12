import assert from "node:assert/strict";
import { test } from "node:test";
import {
  jobDetails,
  previewUrl,
  linkPreviewApi,
} from "../worker/link-preview.js";
import {
  linkedinAudiences,
  linkedinMessage,
  linkedinOpeningLimit,
} from "../web/modules/outreach.js";

test("link previews only accept supported public posting and profile URLs", () => {
  assert.equal(
    previewUrl(
      "https://www.indeed.com/viewjob?jk=1234567890abcdef&tracking=1",
      "job",
    ).href,
    "https://www.indeed.com/viewjob?jk=1234567890abcdef",
  );
  assert.equal(
    previewUrl("https://linkedin.com/in/alex-example?tracking=1", "profile")
      .href,
    "https://www.linkedin.com/in/alex-example",
  );
  assert.equal(
    previewUrl("https://www.linkedin.com.evil.test/in/alex", "profile"),
    null,
  );
  assert.equal(
    previewUrl("https://www.linkedin.com:8443/in/alex", "profile"),
    null,
  );
  assert.equal(previewUrl("https://127.0.0.1/jobs/view/123", "job"), null);
});

test("job metadata reads nested structured postings and remote location", () => {
  assert.deepEqual(
    jobDetails([
      {
        "@graph": [
          {
            "@type": "JobPosting",
            title: "Software Engineer",
            hiringOrganization: { name: "Example" },
            jobLocationType: "TELECOMMUTE",
            description: "<p>Build tools.</p>",
          },
        ],
      },
    ]),
    {
      title: "Software Engineer",
      company: "Example",
      location: "Remote",
      description: "<p>Build tools.</p>",
    },
  );
});

test("LinkedIn openings use recipient details and stay under the limit", () => {
  const job = {
    title: "Senior Software Engineer ".repeat(8),
    company: "Example ".repeat(10),
  };
  const profile = { name: "Alex Example", role: "Engineering Manager" };
  const openings = Object.keys(linkedinAudiences).map((audience) =>
    linkedinMessage(job, audience, profile),
  );
  for (const opening of openings) {
    assert.match(opening, /^Hi Alex,/);
    assert.match(opening, /Engineering Manager/);
    assert.ok(opening.length <= linkedinOpeningLimit);
  }
  assert.equal(new Set(openings).size, 3);
});

test("posting lookup follows a canonical redirect only on the same job board", async (t) => {
  const origin = "https://nextrole.example";
  for (const [location, calls] of [
    ["/jobs/view/software-engineer-123", 2],
    ["https://jobs.lever.co/example/123", 1],
    ["/login", 1],
  ]) {
    const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(options.redirect, "manual");
      return url.pathname === "/jobs/view/123"
        ? new Response(null, { status: 301, headers: { Location: location } })
        : new Response(null, { status: 404 });
    });
    await linkPreviewApi(
      new Request(origin + "/api/link-preview", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "oai-authenticated-user-id": "test",
        },
        body: JSON.stringify({
          kind: "job",
          url: "https://www.linkedin.com/jobs/view/123",
        }),
      }),
      origin,
    );
    assert.equal(fetch.mock.callCount(), calls);
    fetch.mock.restore();
  }
});

test("blocked LinkedIn lookup uses one quota-controlled exact match", async (t) => {
  const origin = "https://nextrole.example";
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.hostname === "www.linkedin.com") return { status: 999 };
    assert.equal(url.hostname, "linkedin-job-search-api.p.rapidapi.com");
    assert.equal(url.searchParams.get("linkedin_id"), "123");
    assert.equal(url.searchParams.get("limit"), "1");
    return Response.json([
      {
        id: 4,
        linkedin_id: 123,
        title: "Engineer",
        organization: "Example",
        url: "https://www.linkedin.com/jobs/view/123",
      },
    ]);
  });
  const env = {
    RAPIDAPI_KEY: "test-key",
    LINKEDIN_JOB_SEARCH_MONTHLY_LIMIT: "2",
    OMKAR_LINKEDIN_MONTHLY_LIMIT: "0",
    DB: {
      prepare: () => ({
        bind: (source) => {
          assert.equal(source, "LinkedIn Job Search");
          return { run: async () => ({ meta: { changes: 1 } }) };
        },
      }),
    },
  };
  const response = await linkPreviewApi(
    new Request(origin + "/api/link-preview", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "oai-authenticated-user-id": "test",
      },
      body: JSON.stringify({
        kind: "job",
        url: "https://www.linkedin.com/jobs/view/engineer-123",
      }),
    }),
    origin,
    env,
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).title, "Engineer");
  assert.equal(fetch.mock.callCount(), 2);
});

test("Omkar lookup reserves one request and sends only the posting ID", async (t) => {
  const { lookupLinkedInPosting } = await import("../worker/job-sources.js");
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url.hostname,
      "best-linkedin-jobs-scraper-free-1000-calls.p.rapidapi.com",
    );
    assert.equal(url.pathname + url.search, "/jobs/details?job=123");
    assert.equal(options.headers["X-RapidAPI-Key"], "test-key");
    return Response.json({
      id: "123",
      title: "Engineer",
      company: { name: "Example" },
      location: "Remote",
      description_text: "Build tools",
    });
  });
  let changes = 1;
  const env = {
    RAPIDAPI_KEY: "test-key",
    DB: {
      prepare: () => ({
        bind: (source, month, limit) => {
          assert.equal(source, "Omkar LinkedIn Job Details");
          assert.equal(limit, 60);
          return { run: async () => ({ meta: { changes } }) };
        },
      }),
    },
  };
  assert.deepEqual((await lookupLinkedInPosting("123", env)).details, {
    title: "Engineer",
    company: "Example",
    location: "Remote",
    description: "Build tools",
    descriptionIsPlainText: true,
  });
  changes = 0;
  assert.match(
    (await lookupLinkedInPosting("123", env)).error,
    /monthly request limit/,
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("blocked LinkedIn profiles use Kytro and strip tracking parameters", async (t) => {
  const origin = "https://nextrole.example";
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.hostname === "www.linkedin.com") return { status: 999 };
    assert.equal(url.hostname, "linkedin-fresh-data.p.rapidapi.com");
    assert.equal(url.pathname, "/v1/profile-by-url");
    assert.equal(
      url.searchParams.get("url"),
      "https://www.linkedin.com/in/example",
    );
    return Response.json({
      data: {
        full_name: "Alex Example",
        current_title: "Engineer",
        current_company: "Acme",
      },
    });
  });
  const response = await linkPreviewApi(
    new Request(origin + "/api/link-preview", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "oai-authenticated-user-id": "test",
      },
      body: JSON.stringify({
        kind: "profile",
        url: "https://www.linkedin.com/in/example?tracking=1",
      }),
    }),
    origin,
    {
      RAPIDAPI_KEY: "test-key",
      DB: {
        prepare: () => ({
          bind: () => ({ run: async () => ({ meta: { changes: 1 } }) }),
        }),
      },
    },
  );
  assert.deepEqual(await response.json(), {
    name: "Alex Example",
    role: "Engineer",
    company: "Acme",
  });
  assert.equal(fetch.mock.callCount(), 2);
});

test("saved-job preview reuses the authenticated lookup and preserves plain text", async (t) => {
  const { previewJob } = await import("../web/modules/link-preview.js");
  const url = "https://www.linkedin.com/jobs/view/123";
  const fetch = t.mock.method(globalThis, "fetch", async (path, options) => {
    assert.equal(path, "/api/link-preview");
    assert.deepEqual(JSON.parse(options.body), { kind: "job", url });
    return Response.json({
      title: "Engineer",
      company: "Acme",
      location: "Remote",
      description: "Build tools\nWork with the team.",
      descriptionIsPlainText: true,
    });
  });
  const fields = await previewJob(url);
  assert.equal(fields.description, "Build tools\nWork with the team.");
  assert.equal(fields.location, "Remote");
  assert.equal(fetch.mock.callCount(), 1);
});
