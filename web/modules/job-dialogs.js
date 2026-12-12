import { esc, urlLink } from "./html.js";
import {
  linkedinAudiences,
  linkedinPeople,
  linkedinMessage,
  linkedinOpeningLimit,
} from "./outreach.js";
import { includesSkill, skills } from "./skills.js";
import { state } from "./workspace.js";
import { statuses } from "./workspace-model.js";
import { dialog } from "./ui.js";

export function linkedinDraft(job, key) {
  const audience = linkedinAudiences[key];
  dialog(
    "LinkedIn message · " + audience.label,
    `<p class="muted">${esc(job.title)} at ${esc(job.company)}</p>
  <form id="linkedin-draft-form" class="stack" data-id="${esc(job.id)}" data-audience="${key}">
  <label>Search by name<input name="personSearch" maxlength="160" placeholder="Optional · search at this company"></label>
  <div><button type="button" class="secondary" data-act="search-people" data-id="${esc(job.id)}">Find ${audience.label.toLowerCase()}</button></div>
  <div class="stack" data-people-results></div>
  <label>LinkedIn profile URL<input name="profile" type="url" placeholder="https://www.linkedin.com/in/…"></label>
  <div><button type="button" class="secondary" data-act="lookup-profile">Look up profile</button></div>
  <label>Recipient name<input name="recipient" maxlength="160" placeholder="${audience.label} name"></label>
  <label>Current role<input name="recipientRole" maxlength="120"></label>
  <label>Current company<input name="recipientCompany" maxlength="120"></label>
  <div><button type="button" class="secondary" data-act="personalize" data-id="${esc(job.id)}">Generate with AI</button></div>
  <p class="muted" data-preview-status role="status"></p>
  <label>Opening message<textarea name="message" required rows="4" maxlength="${linkedinOpeningLimit}">${esc(linkedinMessage(job, key))}</textarea></label>
  <small data-message-count>${linkedinMessage(job, key).length} / ${linkedinOpeningLimit}</small>
  <div class="actions"><button type="button" class="secondary" data-act="detail" data-id="${esc(job.id)}">Back to job</button>${urlLink(linkedinPeople(job, audience), "Find " + audience.label.toLowerCase() + " on LinkedIn")}
  <button type="button" class="secondary" data-act="copy">Copy message</button><button>Log as sent</button></div>
  </form>`,
  );
}
export function detail(job) {
  const terms = skills(job);
  const recruiterUrl =
    "https://www.linkedin.com/search/results/people/?keywords=" +
    encodeURIComponent(job.company + " recruiter " + job.title);
  const hiringUrl =
    "https://www.linkedin.com/search/results/people/?keywords=" +
    encodeURIComponent(job.company + " hiring manager " + job.title);
  dialog(
    job.title,
    `<div class="detail"><p class="muted">${esc(job.company)} · ${esc(job.location || job.source)} · ${esc(job.source)}${job.postedAt ? " · Posted " + esc(new Date(job.postedAt).toLocaleDateString(undefined, { timeZone: "UTC" })) : ""}${job.salaryText ? " · " + esc(job.salaryText) : ""}</p><label class="inline">Stage <select id="job-stage" data-id="${esc(job.id)}">${statuses.map((status) => `<option ${job.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></label><div class="actions">${urlLink(job.url, "Open posting")}<button class="secondary" data-act="edit" data-id="${esc(job.id)}">Edit job</button><button data-act="tailor" data-id="${esc(job.id)}">Tailor resume</button><button class="secondary" data-act="task" data-id="${esc(job.id)}">Plan follow-up</button><button class="secondary danger" data-act="remove-job" data-id="${esc(job.id)}">Remove job</button></div>
  <h3>LinkedIn outreach</h3><div class="actions">${Object.entries(
    linkedinAudiences,
  )
    .map(
      ([key, audience]) =>
        `<button class="secondary" data-act="linkedin-draft" data-id="${esc(job.id)}" data-audience="${key}">${audience.label} message</button>`,
    )
    .join("")}</div>
  <h3>Recruiting contacts</h3><div class="actions">${urlLink(recruiterUrl, "Find recruiters")}${urlLink(hiringUrl, "Find hiring managers")}<button class="secondary" data-act="contact" data-id="${esc(job.id)}">Add contact</button></div>${job.contacts.map((contact) => `<div class="row"><div><h3>${esc(contact.name)}</h3><small>${esc(contact.role)} ${esc(contact.email)}</small></div><button data-act="draft" data-id="${esc(job.id)}" data-contact="${esc(contact.id)}">Draft message</button></div>`).join("")}
  <h3>Job description</h3><p class="description">${esc(job.description || "Add a description to get role-specific resume and skill suggestions.")}</p>
  <h3>Skills to review</h3>${terms.length ? `<div class="rows">${terms.map((skill) => `<div class="row"><span>${esc(skill)} ${includesSkill(state.base, skill) ? "<small>· In master resume</small>" : ""}</span><div class="inline">${urlLink("https://www.google.com/search?q=" + encodeURIComponent(skill + " tutorial exercises"), "Resources")}<button class="secondary" data-act="task" data-id="${esc(job.id)}" data-title="${esc("Practice " + skill)}">Plan practice</button></div></div>`).join("")}</div>` : '<p class="muted">No skills in the supported keyword list were found.</p>'}
  ${job.log.length ? `<h3>Logged outreach</h3>${job.log.map((item) => `<p class="description"><strong>${esc(item.name)} · ${esc(item.channel)}</strong> · ${esc(new Date(item.sent).toLocaleDateString())}<br>${esc(item.subject)}<br>${esc(item.message)}</p>`).join("")}` : ""}</div>`,
  );
}
export function editJob(job) {
  dialog(
    job ? "Edit job" : "Add a job",
    `<form id="job-form" class="stack" data-id="${esc(job?.id)}"><label>Posting URL<input type="url" name="url" value="${esc(job?.url)}"></label><div><button type="button" class="secondary" data-act="lookup-job">Fill from link</button></div><p class="muted" data-preview-status role="status"></p><label>Job title<input name="title" required maxlength="160" value="${esc(job?.title)}"></label><label>Company<input name="company" required maxlength="120" value="${esc(job?.company)}"></label><label>Location<input name="location" value="${esc(job?.location)}"></label><label>Job description<textarea name="description" rows="5">${esc(job?.description)}</textarea></label><div><button>Save job</button></div></form>`,
  );
}
export function addContact(job) {
  dialog(
    "Add recruiting contact",
    `<form id="contact-form" class="stack" data-id="${esc(job.id)}"><label>Name<input name="name" required></label><label>Role<input name="role" placeholder="Recruiter or hiring manager"></label><label>Work email<input name="email" type="email"></label><label>LinkedIn profile URL<input name="profile" type="url"></label><div><button>Save contact</button></div></form>`,
  );
}
export function draft(job, contact) {
  const message = `Hi ${contact.name},\n\nI’m interested in the ${job.title} role at ${job.company}. My experience with [relevant skill or project] aligns with [specific responsibility]. Would you be open to sharing what the team is looking for in this hire?\n\nThank you,\n[Your name]${state.linkedin ? "\n" + state.linkedin : ""}`;
  dialog(
    "Draft outreach",
    `<form id="draft-form" class="stack" data-id="${esc(job.id)}" data-contact="${esc(contact.id)}"><label>Subject<input name="subject" required value="${esc(job.title + " at " + job.company)}"></label><label>Message<textarea name="message" required rows="9">${esc(message)}</textarea></label><label>Channel for outreach log<select name="channel">${contact.email ? "<option>Email</option>" : ""}<option>LinkedIn</option><option>Other</option></select></label><div class="actions">${contact.email ? '<button type="button" class="secondary" data-act="email">Open email composer</button>' : ""}<button type="button" class="secondary" data-act="copy">Copy message</button>${urlLink(contact.profile || "https://www.linkedin.com/messaging/", "Open LinkedIn")}<button>Log as sent</button></div></form>`,
  );
}
export function tailor(job) {
  const terms = skills(job);
  const matches = state.base
    .split("\n")
    .filter(
      (line) => line.trim() && terms.some((term) => includesSkill(line, term)),
    );
  dialog(
    "Tailor resume",
    `<p class="muted">${esc(job.title)} at ${esc(job.company)}</p><p><strong>Role keywords</strong> ${terms.length ? terms.map(esc).join(", ") : "Add a detailed description to find keywords."}</p>${matches.length ? `<details><summary>Matching lines from your master resume</summary><ul>${matches.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></details>` : ""}<form id="variant-form" class="stack" data-id="${esc(job.id)}"><label>Editable draft<textarea name="text" rows="12" required>${esc(state.variants[job.id] ?? state.base)}</textarea></label><div class="actions"><button>Save version</button><button type="button" class="secondary" data-act="download" data-id="${esc(job.id)}">Download resume</button></div></form>`,
  );
}
