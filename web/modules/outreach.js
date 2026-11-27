export const linkedinAudiences = {
  recruiter: {
    label: "Recruiter",
    search: "recruiter talent acquisition",
  },
  manager: {
    label: "Hiring manager",
    search: "hiring manager lead",
  },
  peer: {
    label: "Teammate",
    search: "",
  },
};
export function linkedinPeople(job, audience) {
  return (
    "https://www.linkedin.com/search/results/people/?" +
    new URLSearchParams({
      keywords: [job.company, job.title, audience.search]
        .filter(Boolean)
        .join(" "),
    })
  );
}
export const linkedinOpeningLimit = 200;

export function linkedinMessage(job, audience, profile = {}) {
  const shorten = (value, limit) => {
    const text = (value || "").trim().replace(/\s+/g, " ");
    return text.length <= limit
      ? text
      : text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, "") + "…";
  };
  const firstName = shorten(profile.name?.trim().split(/\s+/)[0], 24);
  const title = shorten(job.title, 40) || "this role";
  const company = shorten(job.company, 26);
  const role = shorten(profile.role, 36);
  const recipientCompany = shorten(profile.company, 24);
  const context = role
    ? ` I noticed your work: ${role}.`
    : recipientCompany
      ? ` I saw your work at ${recipientCompany}.`
      : "";
  const question = {
    recruiter: "Are you the right person to ask about the opening?",
    manager: "What’s one priority for this hire?",
    peer: "What’s the day-to-day like on your team?",
  }[audience];
  const intro = `Hi${firstName ? " " + firstName : ""}, I’m exploring ${title}${company ? " at " + company : ""}.`;
  const draft = intro + context + " " + question;
  return draft.length <= linkedinOpeningLimit ? draft : intro + " " + question;
}
