import { refreshInterval } from "./feeds.js";
const words = (value) =>
  String(value || "")
    .toLowerCase()
    .match(/[a-z0-9]+/g) || [];
const engineeringTitle =
  /\b(?:software|full[ -]?stack|front[ -]?end|back[ -]?end|web|mobile|platform|devops|sre|ios|android|application)\b.*\b(?:engineer|developer)s?\b|\b(?:engineer|developer)s?\b.*\b(?:software|front[ -]?end|back[ -]?end|full[ -]?stack|mobile|platform|web|devops|ios|android)\b/i;
const formatPay = (amount) =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(amount);
export function payLabel(job) {
  if (job.minPay && job.maxPay && job.minPay !== job.maxPay)
    return formatPay(job.minPay) + "–" + formatPay(job.maxPay);
  if (job.minPay) return (job.maxPay ? "" : "From ") + formatPay(job.minPay);
  return job.maxPay ? "Up to " + formatPay(job.maxPay) : "Salary unavailable";
}
export function matchingJobs(jobs, search, now = Date.now()) {
  const title = words(search.keyword);
  const location = words(search.location);
  const min = Number(search.minPay);
  const max = Number(search.maxPay);
  const cutoff = now - refreshInterval;
  return jobs
    .filter((job) => {
      const titleWords = words(job.title);
      const locationWords = words(job.location);
      const titleMatch = title.every((term) =>
        titleWords.some((word) => word.startsWith(term)),
      );
      const relatedEngineering =
        title.join(" ") === "software engineer" &&
        engineeringTitle.test(job.title);
      const salaryMatch =
        (!min || (job.maxPay ?? job.minPay) >= min) &&
        (!max ||
          ((job.minPay ?? job.maxPay) > 0 &&
            (job.minPay ?? job.maxPay) <= max));
      return (
        (!search.source || job.source === search.source) &&
        (!search.tracks?.length || search.tracks.includes(job.track)) &&
        (!search.specialties?.length ||
          search.specialties.includes(job.specialty)) &&
        (titleMatch || relatedEngineering) &&
        location.every((term) =>
          locationWords.some((word) => word.startsWith(term)),
        ) &&
        salaryMatch &&
        (!search.fresh || job.postedAt >= cutoff)
      );
    })
    .sort((a, b) => b.postedAt - a.postedAt);
}
