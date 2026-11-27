export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function accountId(request) {
  return request.headers.get("oai-authenticated-user-id");
}

export function isSameOriginJson(request, origin) {
  return (
    request.headers.get("Origin") === origin &&
    request.headers.get("Content-Type")?.split(";")[0].trim() ===
      "application/json"
  );
}

export function checkSearchRequest(
  request,
  origin,
  action = "search this job board",
) {
  if (!accountId(request))
    return json({ error: "Sign in to " + action + "." }, 401);
  if (request.method !== "POST")
    return json({ error: "Method unavailable." }, 405);
  if (!isSameOriginJson(request, origin)) {
    return json({ error: "Open NextRole directly to " + action + "." }, 403);
  }
  return null;
}

export async function readBody(request, limit = 1_000_000) {
  if (!request.body || Number(request.headers.get("Content-Length")) > limit)
    return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  }
}
