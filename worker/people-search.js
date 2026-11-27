import { checkSearchRequest, json, readBody } from "./http.js";
import { previewUrl } from "./link-preview.js";
import { providerJson, reserveSearch } from "./job-sources.js";

const provider = "Kytro LinkedIn People Search";
const host = "linkedin-fresh-data.p.rapidapi.com";
const clean = (value, limit) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";

export async function peopleSearchApi(request, origin, env) {
  const invalid = checkSearchRequest(request, origin, "search for people");
  if (invalid) return invalid;
  const { keywords: input } = (await readBody(request, 2048)) ?? {};
  const keywords = clean(input, 320);
  if (keywords.length < 2)
    return json({ error: "Enter a name or search terms." }, 400);
  if (!env.RAPIDAPI_KEY)
    return json(
      { error: "People search needs RAPIDAPI_KEY in Cloudflare." },
      503,
    );
  const limit = Number(env.KYTRO_PEOPLE_MONTHLY_LIMIT ?? 30);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 150)
    return json(
      { error: "People search needs a monthly limit from 1 to 150." },
      503,
    );

  try {
    if (!(await reserveSearch(env, provider, limit)))
      return json(
        { error: "People search reached its monthly request limit." },
        429,
      );
    const url = new URL("https://" + host + "/v1/search/people");
    url.search = new URLSearchParams({ keywords, count: "5" });
    const data = await providerJson(url, {
      "X-RapidAPI-Host": host,
      "X-RapidAPI-Key": env.RAPIDAPI_KEY,
    });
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
