import { checkSearchRequest, json, readBody } from "./http.js";
import { previewUrl } from "./link-preview.js";
import { kytroRequest } from "./kytro.js";

const clean = (value, limit) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";

export async function peopleSearchApi(request, origin, env) {
  const invalid = checkSearchRequest(request, origin, "search for people");
  if (invalid) return invalid;
  const { keywords: input } = (await readBody(request, 2048)) ?? {};
  const keywords = clean(input, 320);
  if (keywords.length < 2)
    return json({ error: "Enter a name or search terms." }, 400);
  try {
    const { data, error, status } = await kytroRequest(
      "/v1/search/people",
      { keywords, count: "5" },
      env,
    );
    if (error) return json({ error }, status);
    if (!Array.isArray(data?.data?.items))
      throw new Error("Unexpected people search response");
    const results = new Map();
    for (const item of data.data.items.slice(0, 5)) {
      const url = previewUrl(item?.url, "profile");
      const name = clean(item?.name, 160);
      if (url && name)
        results.set(url.href, {
          url: url.href,
          name,
          headline: clean(item.headline || item.subtitle, 120),
        });
    }
    return json({ people: [...results.values()] });
  } catch {
    return json(
      {
        error:
          "Kytro people search couldn’t return results. Check your subscription or try again.",
      },
      502,
    );
  }
}
