import assert from "node:assert/strict";
import { test } from "node:test";
import { peopleSearchApi } from "../worker/people-search.js";

test("people search requires a session and reserves quota for one Kytro request", async (t) => {
  const origin = "https://nextrole.example";
  const request = (id) =>
    new Request(origin + "/api/people-search", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        ...(id ? { "oai-authenticated-user-id": id } : {}),
      },
      body: JSON.stringify({ keywords: "Alex Example Acme" }),
    });
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url.href,
      "https://linkedin-fresh-data.p.rapidapi.com/v1/search/people?keywords=Alex+Example+Acme&count=5",
    );
    assert.equal(options.headers["X-RapidAPI-Key"], "test-key");
    return Response.json({
      data: {
        items: [
          {
            name: "Alex Example",
            headline: "Engineer at Acme",
            url: "https://www.linkedin.com/in/alex?tracking=1",
          },
          { name: "Other", url: "https://example.test/in/other" },
        ],
      },
    });
  });
  let changes = 0;
  const env = {
    RAPIDAPI_KEY: "test-key",
    DB: {
      prepare: () => ({
        bind: (source, month, cap) => {
          assert.equal(source, "Kytro LinkedIn People Search");
          assert.equal(cap, 30);
          return { run: async () => ({ meta: { changes } }) };
        },
      }),
    },
  };
  assert.equal((await peopleSearchApi(request(), origin, env)).status, 401);
  assert.equal(
    (await peopleSearchApi(request("user"), origin, env)).status,
    429,
  );
  assert.equal(fetch.mock.callCount(), 0);
  changes = 1;
  const response = await peopleSearchApi(request("user"), origin, env);
  assert.deepEqual(await response.json(), {
    people: [
      {
        name: "Alex Example",
        headline: "Engineer at Acme",
        url: "https://www.linkedin.com/in/alex",
      },
    ],
  });
  assert.equal(fetch.mock.callCount(), 1);
});

test("Kytro reports access denial and pending responses separately", async (t) => {
  const { kytroRequest } = await import("../worker/kytro.js");
  let upstreamStatus = 403;
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: upstreamStatus }),
  );
  const env = {
    RAPIDAPI_KEY: "test-key",
    DB: {
      prepare: () => ({
        bind: () => ({ run: async () => ({ meta: { changes: 1 } }) }),
      }),
    },
  };
  const lookup = () =>
    kytroRequest(
      "/v1/profile-by-url",
      { url: "https://www.linkedin.com/in/example" },
      env,
    );
  assert.match((await lookup()).error, /HTTP 403/);
  upstreamStatus = 202;
  assert.match((await lookup()).error, /still preparing/);
});
