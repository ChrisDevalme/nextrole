import { accountId, json } from "./http.js";

export function sessionApi(request, provider = "chatgpt") {
  if (request.method !== "GET")
    return json({ error: "Method unavailable." }, 405);
  const id = accountId(request);
  if (!id)
    return json({ provider, error: "Sign in to open your workspace." }, 401);
  return json({
    id,
    provider,
    email: request.headers.get("oai-authenticated-user-email") || "",
  });
}
