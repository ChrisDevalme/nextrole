import assert from "node:assert/strict";
import { test } from "node:test";
import { searchJobSource } from "../web/modules/job-search-api.js";

test("repeated provider pages reuse successful responses in the tab", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ jobs: [], cursor: "2" }),
  );
  const search = (source, cursor) =>
    searchJobSource(source, "Software engineer", "Boston", "", cursor);

  await search("JSearch");
  await search("JSearch");
  assert.equal(fetch.mock.callCount(), 1);

  await search("JSearch", "2");
  await search("JSearch", "2");
  await search("Adzuna");
  assert.equal(fetch.mock.callCount(), 3);
});
