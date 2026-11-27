import { reserveSearch } from "./job-sources.js";

const upstreamErrors = {
  202: "Kytro is still preparing this result. Try again in a moment.",
  400: "Kytro rejected the lookup input (HTTP 400).",
  401: "RapidAPI rejected the configured key (HTTP 401). Check RAPIDAPI_KEY in Cloudflare.",
  403: "RapidAPI denied access to LinkedIn Fresh Data (HTTP 403). Check that the Kytro subscription is active under the RapidAPI app that owns RAPIDAPI_KEY.",
  404: "Kytro couldn’t find the LinkedIn record (HTTP 404).",
  429: "RapidAPI or Kytro reached its request limit (HTTP 429).",
};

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
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(25000),
      headers: {
        Accept: "application/json",
        "X-RapidAPI-Host": host,
        "X-RapidAPI-Key": env.RAPIDAPI_KEY,
      },
    });
    if (!response.ok || response.status === 202) {
      return {
        status: response.status === 429 ? 429 : 502,
        error:
          upstreamErrors[response.status] ||
          "Kytro returned HTTP " + response.status + ". Try again later.",
      };
    }
    return { data: await response.json() };
  } catch (error) {
    const timedOut =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    return {
      status: timedOut ? 504 : 502,
      error: timedOut
        ? "Kytro didn’t respond within 25 seconds."
        : "NextRole couldn’t read Kytro’s response.",
    };
  }
}
