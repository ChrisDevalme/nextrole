import assert from "node:assert/strict";
import { test } from "node:test";
import { outreachDraftApi } from "../worker/outreach-draft.js";

test("AI drafting authenticates, reserves quota, and enforces the opening limit", async () => {
  const origin = "https://nextrole.example";
  const request = (id) =>
    new Request(origin + "/api/outreach-draft", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        ...(id ? { "oai-authenticated-user-id": id } : {}),
      },
      body: JSON.stringify({
        audience: "peer",
        jobTitle: "Engineer",
        company: "Acme",
        recipientName: "Alex Example",
      }),
    });
  let calls = 0;
  let changes = 0;
  let draft =
    "Hi Alex, I’m exploring the engineering role at Acme. What’s been the most interesting part of working on the team?";
  const env = {
    AI: {
      async run(model, options) {
        calls++;
        assert.match(model, /mistral-small/);
        assert.equal(
          JSON.parse(options.messages[1].content).recipientFirstName,
          "Alex",
        );
        return { response: draft };
      },
    },
    DB: {
      prepare: () => ({
        bind: (provider, month, limit) => {
          assert.equal(limit, 50);
          return { run: async () => ({ meta: { changes } }) };
        },
      }),
    },
  };
  assert.equal((await outreachDraftApi(request(), origin, env)).status, 401);
  assert.equal(
    (await outreachDraftApi(request("user"), origin, env)).status,
    429,
  );
  assert.equal(calls, 0);
  changes = 1;
  assert.deepEqual(
    await (await outreachDraftApi(request("user"), origin, env)).json(),
    { message: draft },
  );
  draft = "x".repeat(201);
  assert.equal(
    (await outreachDraftApi(request("user"), origin, env)).status,
    502,
  );
  assert.equal(calls, 2);
});
