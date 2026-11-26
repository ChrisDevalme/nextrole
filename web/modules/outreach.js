export const linkedinAudiences = {
  recruiter: {
    label: "Recruiter",
    search: "recruiter talent acquisition",
    ask: (job) =>
      `Are you the right person to ask about the ${job.title} opening, or could you point me to the recruiter who owns it?`,
  },
  manager: {
    label: "Hiring manager",
    search: "hiring manager lead",
    ask: () =>
      `What would you want the person in this role to accomplish in their first few months? I’d appreciate any perspective on the team’s priorities.`,
  },
  peer: {
    label: "Teammate",
    search: "",
    ask: () =>
      `I’d love to hear what the day-to-day work on the team is like. If you’re open to it, could I ask you a quick question about your experience?`,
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
export function linkedinMessage(job, audience) {
  const intros = {
    recruiter: `I’m interested in the ${job.title} opening at ${job.company}. My background includes [add a relevant achievement or project].`,
    manager: `I’m exploring the ${job.title} role at ${job.company}. I’ve worked on [add a comparable project and its outcome], and I’d like to learn more about what your team is building.`,
    peer: `I’m exploring the ${job.title} opening at ${job.company} and wanted to reach out to someone who does similar work.`,
  };
  return `Hi [Name],\n\n${intros[audience]} ${linkedinAudiences[audience].ask(job)}\n\nThanks,\n[Your name]`;
}
