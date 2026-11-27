import { providerJson, reserveSearch } from "./job-sources.js";

export async function kytroRequest(path, params, env) {
  if (!env.RAPIDAPI_KEY)
    return {
      status: 503,
      error: "LinkedIn lookup needs RAPIDAPI_KEY in Cloudflare.",
    };
  const limit = Number(env.KYTRO_PEOPLE_MONTHLY_LIMIT ?? 30);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 150)
    return {
      status: 503,
      error: "LinkedIn lookup needs a monthly limit from 1 to 150.",
    };
  if (!(await reserveSearch(env, "Kytro LinkedIn People Search", limit)))
    return {
      status: 429,
      error: "LinkedIn lookup reached its monthly request limit.",
    };

  const host = "linkedin-fresh-data.p.rapidapi.com";
  const url = new URL(path, "https://" + host);
  url.search = new URLSearchParams(params);
  return {
    data: await providerJson(url, {
      "X-RapidAPI-Host": host,
      "X-RapidAPI-Key": env.RAPIDAPI_KEY,
    }),
  };
}
