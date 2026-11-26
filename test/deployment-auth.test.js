import assert from "node:assert/strict";
import { test } from "node:test";
import {
  authenticateRequest,
  authProvider,
} from "../worker/deployment-auth.js";
import { sessionApi } from "../worker/session.js";

const sites = "https://nextrole-workspace.mythicriver13.chatgpt.site";
const worker = "https://nextrole.example.workers.dev";

function request(origin) {
  return new Request(origin + "/api/session", {
    headers: {
      "oai-authenticated-user-id": "sites-account",
      "oai-authenticated-user-email": "sites@example.test",
    },
  });
}

test("Sites identity is preserved on the Sites hostname", async () => {
  const req = request(sites);
  const provider = authProvider(req, {});
  assert.equal(provider, "chatgpt");
  assert.equal(
    (
      await sessionApi(
        await authenticateRequest(req, provider),
        provider,
      ).json()
    ).id,
    "sites-account",
  );
});

test("the standalone host requires verified Cloudflare Access identity", async () => {
  const req = request(worker);
  const provider = authProvider(req, {});
  assert.equal(provider, "cloudflare");
  assert.equal(
    sessionApi(await authenticateRequest(req, provider), provider).status,
    401,
  );
  const authenticated = await authenticateRequest(req, provider, {
    access: {
      getIdentity: async () => ({
        user_uuid: "access-id",
        email: "friend@example.test",
      }),
    },
  });
  assert.deepEqual(await sessionApi(authenticated, provider).json(), {
    id: "cloudflare:access-id",
    email: "friend@example.test",
    provider: "cloudflare",
  });
});

test("standalone authentication preserves same-origin workspace request bodies", async () => {
  const req = new Request(worker + "/api/workspace", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision: 0 }),
  });
  const verified = await authenticateRequest(req, "cloudflare", {
    access: { getIdentity: async () => ({ user_uuid: "access-id" }) },
  });
  assert.equal(verified.method, "PUT");
  assert.deepEqual(await verified.json(), { revision: 0 });
});
