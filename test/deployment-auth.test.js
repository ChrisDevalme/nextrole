import assert from "node:assert/strict";
import { test } from "node:test";
import {
  authenticateRequest,
  authProvider,
  publicAuthConfig,
} from "../worker/deployment-auth.js";
import { sessionApi } from "../worker/session.js";

const sites = "https://nextrole-workspace.mythicriver13.chatgpt.site";
const worker = "https://nextrole.example.workers.dev";
const project = "https://example.supabase.co";
const env = {
  NEXTROLE_AUTH_URL: project,
  NEXTROLE_AUTH_PUBLISHABLE_KEY: "sb_publishable_test",
  NEXTROLE_AUTH_GOOGLE: "true",
};

function request(origin, token) {
  const headers = {
    "oai-authenticated-user-id": "sites-account",
    "oai-authenticated-user-email": "sites@example.test",
  };
  if (token) headers.Authorization = "Bearer " + token;
  return new Request(origin + "/api/session", { headers });
}

test("Sites identity is preserved on the Sites hostname", async () => {
  const req = request(sites);
  const provider = authProvider(req, {});
  assert.equal(provider, "chatgpt");
  assert.equal(
    (
      await sessionApi(
        await authenticateRequest(req, provider, {}),
        provider,
      ).json()
    ).id,
    "sites-account",
  );
});

test("standalone account configuration publishes only the intended key and enabled providers", () => {
  assert.equal(publicAuthConfig({}), null);
  assert.deepEqual(publicAuthConfig(env), {
    url: project,
    publishableKey: "sb_publishable_test",
    google: true,
    linkedin: false,
  });
  assert.throws(() =>
    publicAuthConfig({
      ...env,
      NEXTROLE_AUTH_PUBLISHABLE_KEY: "sb_secret_test",
    }),
  );
});

test("standalone accounts require a verified Supabase user", async (t) => {
  const provider = authProvider(request(worker), env);
  assert.equal(provider, "supabase");
  assert.equal(
    sessionApi(
      await authenticateRequest(request(worker), provider, env),
      provider,
    ).status,
    401,
  );
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, project + "/auth/v1/user");
    assert.equal(options.headers.apikey, "sb_publishable_test");
    assert.equal(options.redirect, "manual");
    if (options.headers.Authorization === "Bearer redirected")
      return Response.redirect("https://example.test/");
    if (options.headers.Authorization === "Bearer invalid")
      return new Response(null, { status: 401 });
    const verified = options.headers.Authorization === "Bearer verified";
    return Response.json({
      id: "verified-user",
      email: "friend@example.test",
      email_confirmed_at: verified ? "2026-11-26T00:00:00Z" : null,
    });
  });
  await assert.rejects(
    authenticateRequest(request(worker, "redirected"), provider, env),
    /Authentication verification unavailable/,
  );
  for (const token of ["invalid", "unconfirmed"]) {
    assert.equal(
      sessionApi(
        await authenticateRequest(request(worker, token), provider, env),
        provider,
      ).status,
      401,
    );
  }
  const authenticated = await authenticateRequest(
    request(worker, "verified"),
    provider,
    env,
  );
  assert.equal(authenticated.headers.has("Authorization"), false);
  assert.deepEqual(await sessionApi(authenticated, provider).json(), {
    id: "supabase:" + project + ":verified-user",
    email: "friend@example.test",
    provider: "supabase",
  });
});

test("standalone authentication preserves workspace request bodies", async () => {
  const req = new Request(worker + "/api/workspace", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision: 0 }),
  });
  const verified = await authenticateRequest(req, "supabase", env);
  assert.equal(verified.method, "PUT");
  assert.deepEqual(await verified.json(), { revision: 0 });
});
