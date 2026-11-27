import assert from "node:assert/strict";
import { test } from "node:test";
import { jobSourcesApi } from "../worker/job-sources.js";

const origin = "https://nextrole.example";
function search(source, env) {
  return jobSourcesApi(
    new Request(origin + "/api/job-sources", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "oai-authenticated-user-id": "test-user",
      },
      body: JSON.stringify({
        source,
        title: "Software Engineer",
        location: "Boston",
        cursor: "2",
      }),
    }),
    env,
    origin,
  );
}

test("Fantastic.jobs feeds require a budget and make one paginated request", async (t) => {
  for (const [source, host, endpoint, quota] of [
    [
      "Active Jobs DB",
      "active-jobs-db",
      "/active-ats",
      "ACTIVE_JOBS_DB_MONTHLY_LIMIT",
    ],
    [
      "LinkedIn Job Search",
      "linkedin-job-search-api",
      "/active-jb",
      "LINKEDIN_JOB_SEARCH_MONTHLY_LIMIT",
    ],
  ]) {
    const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url.hostname, host + ".p.rapidapi.com");
      assert.equal(url.pathname, endpoint);
      assert.equal(url.searchParams.get("title"), "Software Engineer");
      assert.equal(url.searchParams.get("location"), "Boston");
      assert.equal(url.searchParams.get("offset"), "10");
      assert.equal(options.headers["X-RapidAPI-Key"], "test-key");
      return Response.json([
        {
          id: 1,
          title: "Software Engineer",
          organization: "Example",
          url: "https://example.com/job",
        },
      ]);
    });
    const env = { RAPIDAPI_KEY: "test-key" };
    assert.equal((await search(source, env)).status, 503);
    assert.equal(fetch.mock.callCount(), 0);
    env[quota] = "2";
    env.DB = {
      prepare: () => ({
        bind: (name, month, limit) => {
          assert.equal(name, source);
          assert.match(month, /^\d{4}-\d{2}$/);
          assert.equal(limit, 2);
          return { run: async () => ({ meta: { changes: 1 } }) };
        },
      }),
    };
    const response = await search(source, env);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.jobs[0].source, source);
    assert.equal(result.cursor, null);
    assert.equal(fetch.mock.callCount(), 1);
    fetch.mock.restore();
  }
});
