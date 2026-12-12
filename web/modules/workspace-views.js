import { esc, urlLink } from "./html.js";
import { readPreviousWorkspace, state } from "./workspace.js";
import { localDatabase } from "./backup.js";
import { accountPanel } from "./session.js";
import { findJob, statuses } from "./workspace-model.js";

const day = (value) =>
  value
    ? new Date(value + "T12:00:00").toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No date";
function jobRows(jobs) {
  return jobs.length
    ? jobs
        .map(
          (job) =>
            `<div class="row"><div class="identity"><span class="mark">${esc(job.company.slice(0, 2).toUpperCase())}</span><div><h3>${esc(job.title)}</h3><small>${esc(job.company)} · ${esc(job.location || job.source)}${job.source === "Sample" ? " · Sample role" : ""}</small></div></div><div class="inline"><span class="tag">${esc(job.status)}</span><button class="secondary" data-act="detail" data-id="${esc(job.id)}">View</button></div></div>`,
        )
        .join("")
    : '<p class="empty">No jobs here yet.</p>';
}
function taskRows(tasks) {
  return tasks.length
    ? tasks
        .map(
          (task) =>
            `<div class="row"><label class="check"><input type="checkbox" data-task="${esc(task.id)}" ${task.done ? "checked" : ""}><span class="${task.done ? "task-done" : ""}">${esc(task.title)}<br><small>${day(task.date)}${findJob(task.job) ? " · " + esc(findJob(task.job).company) : ""}</small></span></label><button class="secondary" data-act="remove-task" data-id="${esc(task.id)}">Remove</button></div>`,
        )
        .join("")
    : '<p class="empty">No tasks scheduled.</p>';
}
const sortedTasks = () =>
  [...state.tasks].sort((a, b) =>
    (a.date || "9999").localeCompare(b.date || "9999"),
  );
export function overview() {
  return `<section class="hero"><div class="eyebrow">Your job search</div><h1>Make your next move.</h1><p>Find opportunities, build relationships, and keep every application moving.</p><a class="button" href="#discover">Explore jobs</a></section><section class="stats" aria-label="Application counts">${statuses
    .slice(0, 4)
    .map(
      (status) =>
        `<div class="card"><small>${status === "Interview" ? "Interviews" : status === "Offer" ? "Offers" : status}</small><strong class="stat">${state.jobs.filter((job) => job.status === status).length}</strong></div>`,
    )
    .join(
      "",
    )}</section><div class="grid"><section class="panel"><div class="heading"><h2>Recent applications</h2><a href="#tracker">View all</a></div>${jobRows(state.jobs.slice(0, 5))}</section><section class="panel"><div class="heading"><h2>Coming up</h2><a href="#planner">Open planner</a></div>${taskRows(
    sortedTasks()
      .filter((task) => !task.done)
      .slice(0, 4),
  )}</section></div>`;
}
export function tracker(trackerFilter, requestedPage) {
  const jobs = state.jobs.filter(
    (job) => trackerFilter === "All" || job.status === trackerFilter,
  );
  const pageSize = 50;
  const pages = Math.max(1, Math.ceil(jobs.length / pageSize));
  const page = Math.min(requestedPage, pages);
  const start = (page - 1) * pageSize;
  const pagination =
    pages > 1
      ? `<nav class="inline job-pages" aria-label="Application pages"><button class="secondary" data-act="tracker-page" data-id="${page - 1}" ${page === 1 ? "disabled" : ""}>Previous</button><span>Page ${page} of ${pages} · ${jobs.length} jobs</span><button class="secondary" data-act="tracker-page" data-id="${page + 1}" ${page === pages ? "disabled" : ""}>Next</button></nav>`
      : "";
  return `<h1 id="applications-heading" tabindex="-1">Applications</h1><p class="muted">Track each opportunity from saved posting to offer.</p><label class="stack">Import jobs from CSV or Excel<input type="file" id="import-jobs" accept=".csv,.xlsx"><small>Use Job Title and Employer or Company columns. Excel import reads the first sheet.</small></label><section class="panel"><div class="heading"><label class="inline">Stage <select id="tracker-filter">${["All", ...statuses].map((status) => `<option ${status === trackerFilter ? "selected" : ""}>${status}</option>`).join("")}</select></label>${state.jobs.some((job) => job.source === "Sample") ? '<button class="secondary" data-act="remove-demo">Remove sample jobs</button>' : ""}</div>${jobRows(jobs.slice(start, start + pageSize))}${pagination}</section>`;
}
function jobOptions(selected = "") {
  return state.jobs
    .map(
      (job) =>
        `<option value="${esc(job.id)}" ${job.id === selected ? "selected" : ""}>${esc(job.title)} at ${esc(job.company)}</option>`,
    )
    .join("");
}
export function outreach() {
  const jobs = state.jobs.filter(
    (job) => job.contacts.length || job.log.length,
  );
  return `<h1>Outreach</h1><p class="muted">Find recruiting contacts, draft messages, and log conversations.</p><div class="grid"><section class="panel"><h2>Contacts and activity</h2>${jobs.length ? jobs.map((job) => `<div class="row"><div><h3>${esc(job.company)}</h3><small>${job.contacts.length} contacts · ${job.log.length} logged messages</small></div><button class="secondary" data-act="detail" data-id="${esc(job.id)}">Open job</button></div>`).join("") : '<p class="empty">Open a saved job to find or add a contact.</p>'}<a href="#tracker">View applications</a></section><section class="panel"><h2>LinkedIn profile</h2><form id="profile-form" class="stack"><label>Your public profile URL<input type="url" name="linkedin" value="${esc(state.linkedin)}" placeholder="https://www.linkedin.com/in/your-name"><small>Include this link in your outreach drafts.</small></label><div class="actions"><button>Save profile</button>${urlLink(state.linkedin, "Open profile")}</div></form></section></div>`;
}
export function resume() {
  return `<h1>Resume studio</h1><p class="muted">Keep a master resume and create an editable version for each role.</p><div class="grid"><section class="panel"><h2>Master resume</h2><form id="resume-form" class="stack"><label>Import plain-text resume<input type="file" id="resume-file" accept=".txt,.md,text/plain,text/markdown"><small>For PDF or Word resumes, paste the text below.</small></label><label>Resume text<textarea name="base" rows="13" placeholder="Paste your experience, education, and skills here.">${esc(state.base)}</textarea></label><div><button>Save master resume</button></div></form></section><section class="panel guide"><h2>Tailor to a role</h2>${state.jobs.length ? `<form id="tailor-form" class="stack"><label>Target job<select name="job">${jobOptions()}</select></label><div><button>Open tailored draft</button></div></form>` : "<p>Save a job first to create a tailored version.</p>"}<p class="muted">Review role keywords and suggested bullets from your existing resume before exporting.</p></section></div>`;
}
export function planner() {
  return `<h1>Planner</h1><p class="muted">Schedule applications, follow-ups, interview prep, and skill practice.</p><div class="grid"><section class="panel"><h2>Your tasks</h2>${taskRows(sortedTasks())}</section><section class="panel"><h2>Add a task</h2>${taskForm()}</section></div>`;
}
export function taskForm(job = "", title = "") {
  return `<form id="task-form" class="stack"><label>Task<input name="title" required maxlength="160" value="${esc(title)}"></label><label>Due date<input type="date" name="date"></label><label>Related job<select name="job"><option value="">None</option>${jobOptions(job)}</select></label><div><button>Save task</button></div></form>`;
}
export function settings() {
  const database = localDatabase ? "SQLite" : "cloud";
  return `<h1>Settings</h1><div class="grid"><section class="panel"><h2>Account</h2>${accountPanel()}
  <form id="settings-form" class="stack"><label>Display name<input name="name" maxlength="120" value="${esc(state.profile?.name)}"></label><div><button>Save profile</button></div></form></section>
  <section class="panel"><h2>Workspace data</h2><p>Export applications, contacts, resumes, and tasks as a JSON backup.</p>
  <div class="actions"><button class="secondary" data-act="export-workspace">Export backup</button>
  ${readPreviousWorkspace() ? '<button class="secondary" data-act="import-previous">Import previous browser data</button>' : ""}
  <button class="secondary" data-act="backup-workspace">Save to ${database}</button><button class="secondary" data-act="restore-workspace">Restore from ${database}</button></div>
  <label class="stack">Import a JSON backup<input type="file" id="import-workspace" accept=".json,application/json"></label>
  ${localDatabase ? '<p class="muted feed-status">SQLite backups are stored on this computer. Save a backup again after making changes.</p>' : '<p class="muted feed-status">Cloud backups belong to your signed-in account. Save after making changes, then restore on another device to open that copy.</p>'}</section></div>`;
}
