import { collectJobs, readJobFile } from "./modules/job-import.js";
import { searchPeople } from "./modules/people-search.js";
import {
  accountPanel,
  loadSession,
  session,
  showSignIn,
} from "./modules/session.js";
import { onDemandSources, searchJobSource } from "./modules/job-search-api.js";
import {
  state,
  initializeWorkspace,
  importPreviousWorkspace,
  saveWorkspace,
  replaceWorkspace,
  isWorkspace,
} from "./modules/workspace.js";
import { esc, safe, urlLink } from "./modules/html.js";
import {
  availableJobs,
  feedSources,
  feedReady,
  feedError,
  refreshing,
  refreshFeed,
} from "./modules/feeds.js";
import { matchingJobs, payLabel } from "./modules/search.js";
import {
  fillFromLink,
  previewJob,
  generateOpening,
  updateOpeningCount,
} from "./modules/link-preview.js";
import { linkedinAudiences, linkedinOpeningLimit } from "./modules/outreach.js";
import { localDatabase, readBackup, writeBackup } from "./modules/backup.js";
import { modal, notify, formData, dialog } from "./modules/ui.js";
import { findJob, removeSavedJobs } from "./modules/workspace-model.js";
import {
  overview,
  tracker,
  outreach,
  resume,
  planner,
  settings,
  taskForm,
} from "./modules/workspace-views.js";
import {
  linkedinDraft,
  detail,
  editJob,
  addContact,
  draft,
  tailor,
} from "./modules/job-dialogs.js";

const searchKey = "nextrole-search-v1";
let accountSearchKey = searchKey;
const pageSize = 12;
let resultPage = 1;
let remoteResults = {
  jobs: [],
  cursor: null,
  error: "",
  loading: false,
  queried: false,
};

const view = document.querySelector("#view");
const pages = [
  ["overview", "◈", "Overview"],
  ["discover", "⌕", "Find jobs"],
  ["tracker", "▤", "Applications"],
  ["outreach", "✉", "Outreach"],
  ["resume", "▧", "Resume studio"],
  ["planner", "◷", "Planner"],
  ["settings", "⚙", "Settings"],
];
const defaultTitle = "Software Engineer";
let search = {
  keyword: defaultTitle,
  location: "",
  minPay: "",
  maxPay: "",
  fresh: false,
  tracks: [],
  specialties: [],
  source: "",
  employer: "",
};

let trackerFilter = "All";
let trackerPage = 1;
const uuid = () => crypto.randomUUID();
function persist() {
  try {
    saveWorkspace();
  } catch {
    notify(
      "Browser storage is unavailable. Changes will last until this page closes.",
    );
  }
}

async function loadJobSource(append = false) {
  const request = remoteResults;
  if (request.loading) return;
  request.loading = true;
  request.error = "";
  renderFeed();
  try {
    const data = await searchJobSource(
      search.source,
      search.keyword,
      search.location,
      search.employer,
      append ? request.cursor : undefined,
    );
    const jobs = new Map(
      (append ? request.jobs : []).map((job) => [job.id, job]),
    );
    for (const job of data.jobs) jobs.set(job.id, job);
    request.jobs = [...jobs.values()];
    request.cursor = data.cursor;
    request.queried = true;
  } catch (error) {
    request.error = error.message;
  } finally {
    request.loading = false;
    if (request === remoteResults) renderFeed();
  }
}
const importedSource = "Imported jobs";
const importedJobs = () => state.importedJobs ?? [];

function browseImportedJobs() {
  search = {
    ...search,
    source: importedSource,
    keyword: "",
    location: "",
    minPay: "",
    maxPay: "",
    fresh: false,
    tracks: [],
    specialties: [],
  };
  resultPage = 1;
  render();
  document.querySelector("#job-results")?.focus();
}

function importedFilters(visible) {
  const group = (label, field, name) => {
    const values = [
      ...new Set(
        importedJobs()
          .map((job) => job[field])
          .filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b));
    return values.length
      ? `<fieldset><legend>${label}</legend>${values
          .map(
            (value) =>
              `<label class="check"><input type="checkbox" name="${name}" value="${esc(value)}" ${search[name]?.includes(value) ? "checked" : ""}>${esc(value)}</label>`,
          )
          .join("")}</fieldset>`
      : "";
  };
  return `<div id="imported-filters" ${visible ? "" : "hidden"}><details ${search.tracks?.length || search.specialties?.length ? "open" : ""}><summary>Job Track and Job Specialty filters</summary><div class="search-fields">${group("Job Track", "track", "tracks")}${group("Job Specialty", "specialty", "specialties")}</div></details></div>`;
}

function discover() {
  const onDemand = onDemandSources.includes(search.source);
  const imported = search.source === importedSource;
  const allJobs = onDemand
    ? remoteResults.jobs
    : matchingJobs(
        imported ? importedJobs() : availableJobs(),
        imported
          ? { ...search, source: "" }
          : { ...search, tracks: [], specialties: [] },
      );
  const totalPages = Math.max(1, Math.ceil(allJobs.length / pageSize));
  resultPage = Math.min(resultPage, totalPages);
  const start = (resultPage - 1) * pageSize;
  const jobs = allJobs.slice(start, start + pageSize);
  const pagination =
    totalPages > 1
      ? `<nav class="inline job-pages" aria-label="Job result pages"><button class="secondary" data-act="page" data-id="${resultPage - 1}" ${resultPage === 1 ? "disabled" : ""}>Previous</button><span>Page ${resultPage} of ${totalPages}</span><button class="secondary" data-act="page" data-id="${resultPage + 1}" ${resultPage === totalPages ? "disabled" : ""}>Next</button></nav>`
      : "";

  const { keyword, location, minPay, maxPay, fresh, source } = search;
  const params = new URLSearchParams({ keywords: keyword, location });
  const google = new URLSearchParams({
    q: [keyword || "jobs", location].filter(Boolean).join(" "),
    udm: "8",
  });
  const updated = feedSources
    .filter((source) => source.cache.updatedAt)
    .map(
      (source) =>
        source.name + " " + new Date(source.cache.updatedAt).toLocaleString(),
    )
    .join(" · ");
  const resultStatus = jobs.length
    ? `Showing ${start + 1}–${start + jobs.length} of ${allJobs.length} matching jobs.`
    : "No jobs match these filters. Try a broader title or open Google Jobs.";
  const status = imported
    ? importedJobs().length
      ? resultStatus
      : "Import a file to start browsing."
    : onDemand
      ? remoteResults.loading
        ? "Searching " + source + "…"
        : remoteResults.error ||
          (remoteResults.queried
            ? allJobs.length
              ? "Loaded " + allJobs.length + " " + source + " results."
              : "No matching listings on the loaded pages."
            : "Select Search to load " + source + " listings.")
      : refreshing
        ? "Checking for new listings…"
        : updated
          ? resultStatus
          : "The feeds have not loaded yet.";
  return `<h1>Find jobs</h1><p class="muted">Search for your next role and save promising listings to Applications.</p>
  <section class="panel"><div class="heading"><h2>Imported jobs</h2><button class="secondary" data-act="browse-imported" ${importedJobs().length ? "" : "disabled"}>Browse ${importedJobs().length} imported jobs</button></div><label class="stack">Import jobs from CSV or Excel<input type="file" id="import-jobs" accept=".csv,.xlsx"><small>Use Job Title and Employer or Company columns. Excel import reads the first sheet.</small></label></section>
  <section class="panel"><h2>Job search</h2><form id="search-form" class="stack"><div class="search-fields">
  <label>Job title<input name="keyword" value="${esc(keyword)}" placeholder="Any job title"></label>
  <label>Location<input name="location" value="${esc(location)}" placeholder="City, country, or remote"></label>
  <label>Minimum salary<input type="number" name="minPay" value="${esc(minPay)}" min="1" step="1" placeholder="e.g. 100000"></label>
  <label>Maximum salary<input type="number" name="maxPay" value="${esc(maxPay)}" min="1" step="1" placeholder="Any maximum"></label>
  <label>Job board<select name="source"><option value="">All public feeds</option><option ${imported ? "selected" : ""}>${importedSource}</option><optgroup label="Public feeds">${feedSources.map((board) => `<option ${source === board.name ? "selected" : ""}>${board.name}</option>`).join("")}</optgroup><optgroup label="On-demand boards">${onDemandSources.map((name) => `<option ${source === name ? "selected" : ""}>${name}</option>`).join("")}</optgroup></select></label><label id="lever-employer-field" ${source === "Lever" ? "" : "hidden"}>Lever employer slug<input name="employer" value="${esc(search.employer || "")}" placeholder="e.g. the name after jobs.lever.co/"></label></div>
  ${importedJobs().length ? importedFilters(imported) : ""}
  <label class="check filter-check"><input type="checkbox" name="fresh" ${fresh ? "checked" : ""}>Posted in the last 24 hours</label><div><button>Search</button></div></form>
  <p class="muted feed-status">On-demand boards run only when selected and searched. Repeating the same search or page within 15 minutes reuses results in this tab. Salary and posting-date filters apply to public and imported jobs when comparable data is available. On-demand boards use title and location. Lever searches one employer at a time. Adzuna and JSearch use U.S. results. Salary uses Remote OK’s reported figures and Jobicy’s annual USD ranges. Remotive pay is displayed as published. Listings without comparable pay are excluded when a range is set.</p></section>
  <div class="grid"><section class="panel"><div class="heading"><h2 id="job-results" tabindex="-1">${imported ? "Imported job results" : "Job results"}</h2>${onDemand || imported ? "" : `<button class="secondary" data-act="refresh" ${refreshing ? "disabled" : ""}>Refresh now</button>`}</div>
  <p class="muted feed-status" role="status">${esc(status)}${!onDemand && !imported && feedError ? "<br>" + esc(feedError) : ""}${!onDemand && !imported && updated ? "<br>Last updated · " + esc(updated) : ""}</p>
  ${jobs.map((job) => `<div class="row"><div><h3>${esc(job.title)}</h3><small>${esc(job.company)} · ${esc(job.location)} · ${esc(job.source)}${imported && job.track ? " · " + esc(job.track) : ""}${imported && job.specialty ? " · " + esc(job.specialty) : ""}${job.postedAt ? " · " + esc(new Date(job.postedAt).toLocaleDateString()) : job.postedLabel ? " · " + esc(job.postedLabel) : ""}<br>${esc(job.salaryText || payLabel(job))}${job.source === "Adzuna" ? ' <a class="adzuna-source" href="https://www.adzuna.com/" target="_blank" rel="noopener noreferrer">Adzuna</a>' : ""}</small></div><div class="inline">${urlLink(job.url, onDemand || imported ? "Open posting" : "View on " + esc(job.source))}<button data-act="import" data-id="${esc(job.id)}" ${alreadySaved(job) ? "disabled" : ""}>${alreadySaved(job) ? "Saved" : "Save"}</button></div></div>`).join("")}${pagination}${onDemand && remoteResults.cursor ? `<div class="actions"><button class="secondary" data-act="source-more" ${remoteResults.loading ? "disabled" : ""}>Load more ${esc(source)}</button></div>` : ""}</section>
  <section class="panel guide"><h2>Search more boards</h2><p>Use your title and location to find remote, hybrid, and on-site roles. Save a posting here to track it.</p><div class="actions"><a class="button" href="https://www.google.com/search?${esc(google)}" target="_blank" rel="noopener noreferrer">Open Google Jobs</a>${urlLink("https://www.linkedin.com/jobs/search/?" + params, "LinkedIn Jobs")}${urlLink("https://www.indeed.com/jobs?" + new URLSearchParams({ q: keyword, l: location }), "Indeed")}${urlLink("https://www.dice.com/jobs?" + new URLSearchParams({ q: keyword, location }), "Dice")}${urlLink("https://wellfound.com/jobs", "Wellfound")}${urlLink("https://www.themuse.com/search", "The Muse")}${urlLink("https://www.usajobs.gov/Search/Results?" + new URLSearchParams({ k: keyword, l: location }), "USAJOBS")}</div><button class="secondary" data-act="add">Add a posting</button><p class="muted feed-status">The in-app feeds refresh every 24 hours while NextRole is open and checks again when you return.</p></section></div>`;
}
const alreadySaved = (job) =>
  state.jobs.some(
    (item) => item.id === job.id || (job.url && safe(item.url) === job.url),
  );
function exportWorkspace() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }),
  );
  link.download = "nextrole-backup.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
async function manageBackup(action, button) {
  button.disabled = true;
  const database = localDatabase ? "SQLite" : "cloud";
  try {
    const backup = await readBackup();
    if (action === "backup-workspace") {
      if (
        backup.workspace &&
        !confirm(
          "Replace the existing " + database + " backup with this workspace?",
        )
      )
        return;
      await writeBackup(state, backup.revision);
      notify("Workspace saved to " + database + ".");
    } else if (!isWorkspace(backup.workspace)) {
      notify("No workspace backup is available.");
    } else if (
      confirm(
        "Replace this browser’s workspace with the " + database + " backup?",
      )
    ) {
      replaceWorkspace(backup.workspace);
      render();
      notify("Workspace restored from " + database + ".");
    }
  } catch (error) {
    notify(error.message);
  } finally {
    button.disabled = false;
  }
}
function render() {
  let page = location.hash.slice(1);
  if (!pages.some(([id]) => id === page)) page = "overview";
  document.querySelector("#nav").innerHTML = pages
    .map(
      ([id, icon, name]) =>
        `<a href="#${id}" ${id === page ? 'aria-current="page"' : ""}><i aria-hidden="true">${icon}</i>${name}</a>`,
    )
    .join("");
  view.innerHTML = {
    overview,
    discover,
    tracker: () => tracker(trackerFilter, trackerPage),
    outreach,
    resume,
    planner,
    settings,
  }[page]();
}
function renderFeed() {
  if (location.hash !== "#discover") return;
  const filters = document.querySelector("#search-form");
  const active = document.activeElement;
  const draft = filters ? formData(filters) : null;
  const selections = filters ? new FormData(filters) : null;
  const filterDetailsOpen = filters?.querySelector(
    "#imported-filters details",
  )?.open;
  render();
  if (!draft) return;
  const updated = document.querySelector("#search-form");
  updated.elements.keyword.value = draft.keyword;
  updated.elements.location.value = draft.location;
  updated.elements.minPay.value = draft.minPay;
  updated.elements.maxPay.value = draft.maxPay;
  updated.elements.source.value = draft.source;
  updated.elements.employer.value = draft.employer;
  updated.querySelector("#lever-employer-field").hidden =
    draft.source !== "Lever";
  updated.elements.fresh.checked = Boolean(draft.fresh);
  const importedFields = updated.querySelector("#imported-filters");
  if (importedFields) {
    importedFields.hidden = draft.source !== importedSource;
    importedFields.querySelector("details").open = filterDetailsOpen;
    for (const input of importedFields.querySelectorAll("input"))
      input.checked = selections.getAll(input.name).includes(input.value);
  }
  if (filters.contains(active) && active.name) {
    [...updated.elements]
      .find(
        (input) =>
          input.name === active.name &&
          (active.type !== "checkbox" || input.value === active.value),
      )
      ?.focus();
  }
}
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-act]");
  if (!button) return;
  const { act, id, contact, title } = button.dataset;
  const job = findJob(id);
  if (act === "lookup-job") return void fillFromLink(button, "job");
  if (act === "search-people") return void searchPeople(button, job);
  if (act === "lookup-profile")
    return void fillFromLink(
      button,
      "profile",
      findJob(button.form.dataset.id),
    );
  if (act === "personalize") return void generateOpening(button, job);
  if (act === "add") editJob();
  if (
    act === "import-previous" &&
    confirm(
      "Move this browser’s previous NextRole data to the signed-in workspace? This replaces this account’s browser copy.",
    )
  ) {
    try {
      if (importPreviousWorkspace()) {
        render();
        notify(
          "Previous browser data imported. Use Save to cloud to back it up.",
        );
      }
    } catch {
      notify("Browser storage could not import the previous workspace.");
    }
  }
  if (act === "export-workspace") exportWorkspace();
  if (["backup-workspace", "restore-workspace"].includes(act))
    await manageBackup(act, button);
  if (act === "close") modal.close();
  if (act === "detail") detail(job);
  if (act === "edit") editJob(job);
  if (act === "contact") addContact(job);
  if (act === "linkedin-draft") linkedinDraft(job, button.dataset.audience);
  if (act === "draft")
    draft(
      job,
      job.contacts.find((person) => person.id === contact),
    );
  if (act === "tailor") tailor(job);
  if (act === "task")
    dialog(
      "Plan a task",
      taskForm(id, title || "Follow up with " + job.company),
    );
  if (
    act === "source-more" &&
    onDemandSources.includes(search.source) &&
    remoteResults.cursor
  )
    void loadJobSource(true);
  if (act === "refresh") void refreshFeed(true, renderFeed);
  if (act === "browse-imported") browseImportedJobs();
  if (act === "tracker-page") {
    trackerPage = Number(id);
    render();
    document.querySelector("#applications-heading")?.focus();
  }
  if (act === "page") {
    resultPage = Number(id);
    renderFeed();
    document.querySelector("#job-results").focus();
  }
  if (act === "import") {
    const listing = (
      onDemandSources.includes(search.source)
        ? remoteResults.jobs
        : search.source === importedSource
          ? importedJobs()
          : availableJobs()
    ).find((item) => item.id === id);
    if (listing && !alreadySaved(listing)) {
      const saved = structuredClone(listing);
      state.jobs.unshift(saved);
      persist();
      button.textContent = "Saved";
      button.disabled = true;
      notify("Job saved to Applications.");
      if (
        search.source === importedSource &&
        saved.url &&
        (!saved.description?.trim() || !saved.location?.trim())
      ) {
        notify("Job saved. Checking its posting for missing details…");
        try {
          const fields = await previewJob(saved.url);
          const current = findJob(saved.id);
          if (!current || current.url !== listing.url) return;
          const missing = Object.entries(fields).filter(
            ([field, value]) => value && !current[field]?.trim(),
          );
          if (missing.length) {
            Object.assign(current, Object.fromEntries(missing));
            persist();
          }
          notify(
            missing.length
              ? "Job saved and posting details filled in."
              : "Job saved. The posting had no additional details.",
          );
        } catch (error) {
          notify("Job saved. " + error.message);
        }
      }
    }
  }
  if (act === "remove-job" && job) {
    if (
      !confirm(
        `Remove ${job.title} at ${job.company} from Applications? This also removes its contacts, outreach history, follow-up tasks, and tailored resume.`,
      )
    )
      return;
    removeSavedJobs(new Set([id]));
    persist();
    if (modal.open) modal.close();
    render();
    document.querySelector("#applications-heading")?.focus();
    notify("Job removed from Applications.");
    return;
  }
  if (act === "remove-demo") {
    if (!confirm("Remove sample jobs and their related tasks and drafts?"))
      return;
    const ids = new Set(
      state.jobs
        .filter((item) => item.source === "Sample")
        .map((item) => item.id),
    );
    removeSavedJobs(ids);
    persist();
    render();
  }
  if (act === "remove-task") {
    state.tasks = state.tasks.filter((task) => task.id !== id);
    persist();
    render();
  }
  if (act === "download") {
    const text = modal.querySelector("[name=text]").value;
    if (!text.trim()) {
      notify("Enter resume text to download.");
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    link.download =
      (job.company + "-" + job.title).replace(/[^a-z0-9]+/gi, "-") +
      "-resume.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  if (act === "copy") {
    const field = modal.querySelector("[name=message]");
    if (
      field.form.id === "linkedin-draft-form" &&
      field.value.length > linkedinOpeningLimit
    ) {
      notify("Keep the opening to 200 characters.");
      return;
    }
    try {
      await navigator.clipboard.writeText(field.value);
      notify("Message copied.");
    } catch {
      field.select();
      notify("Message selected for copying.");
    }
  }
  if (act === "email") {
    const form = modal.querySelector("form");
    if (!form.reportValidity()) return;
    const data = formData(form);
    const recipient = findJob(form.dataset.id).contacts.find(
      (person) => person.id === form.dataset.contact,
    );
    location.href =
      "mailto:" +
      encodeURIComponent(recipient.email) +
      "?subject=" +
      encodeURIComponent(data.subject) +
      "&body=" +
      encodeURIComponent(data.message);
  }
});
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (form.id === "public-auth-form") return;
  event.preventDefault();
  if (form.id === "search-form") {
    const filters = formData(form);
    if (
      !onDemandSources.includes(filters.source) &&
      filters.minPay &&
      filters.maxPay &&
      Number(filters.minPay) > Number(filters.maxPay)
    ) {
      notify("Minimum salary must be at or below maximum salary.");
      form.elements.maxPay.focus();
      return;
    }
    if (onDemandSources.includes(filters.source) && remoteResults.loading)
      return;
    if (filters.source === "Google Jobs" && !filters.keyword.trim()) {
      notify("Enter a job title for Google Jobs.");
      form.elements.keyword.focus();
      return;
    }
    if (
      filters.source === "Lever" &&
      !/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(filters.employer.trim())
    ) {
      notify("Enter a Lever employer slug.");
      form.elements.employer.focus();
      return;
    }
    if (
      ["Adzuna", "JSearch", "Active Jobs DB", "LinkedIn Job Search"].includes(
        filters.source,
      ) &&
      !filters.keyword.trim()
    ) {
      notify("Enter a job title for " + filters.source + ".");
      form.elements.keyword.focus();
      return;
    }
    resultPage = 1;
    remoteResults = {
      jobs: [],
      cursor: null,
      error: "",
      loading: false,
      queried: false,
    };
    search = {
      ...filters,
      keyword: filters.keyword.trim(),
      location: filters.location.trim(),
      employer: filters.employer.trim(),
      fresh: Boolean(filters.fresh),
      tracks:
        filters.source === importedSource
          ? new FormData(form).getAll("tracks")
          : [],
      specialties:
        filters.source === importedSource
          ? new FormData(form).getAll("specialties")
          : [],
    };
    try {
      localStorage.setItem(accountSearchKey, JSON.stringify(search));
    } catch {
      notify(
        "Filters are applied for this visit. Browser storage is unavailable.",
      );
    }
    render();
    if (onDemandSources.includes(search.source)) void loadJobSource();
    return;
  }
  const data = formData(form),
    job = findJob(form.dataset.id);
  let message = "Changes saved.";
  if (form.id === "job-form") {
    data.title = data.title.trim();
    data.company = data.company.trim();
    if (!data.title || !data.company) {
      notify("Enter a title and company.");
      return;
    }
    if (data.url && !safe(data.url)) {
      notify("Use an HTTP or HTTPS posting URL.");
      return;
    }
    if (
      data.url &&
      state.jobs.some(
        (item) => item.id !== job?.id && safe(item.url) === safe(data.url),
      )
    ) {
      notify("A job with this URL is already saved.");
      return;
    }
    const host = data.url ? new URL(data.url).hostname : "";
    const source =
      job?.source ||
      (host.endsWith(".linkedin.com") || host === "linkedin.com"
        ? "LinkedIn"
        : host.endsWith(".indeed.com") || host === "indeed.com"
          ? "Indeed"
          : "Manual");
    if (job) Object.assign(job, data);
    else
      state.jobs.unshift({
        ...data,
        id: uuid(),
        source,
        status: "Saved",
        contacts: [],
        log: [],
      });
    message = "Job saved.";
  }
  if (form.id === "task-form") {
    if (!data.title.trim()) {
      notify("Enter a task name.");
      return;
    }
    state.tasks.push({ ...data, id: uuid(), done: false });
    message = "Task saved to Planner.";
  }
  if (form.id === "profile-form") {
    const url = safe(data.linkedin);
    if (
      data.linkedin &&
      (!url ||
        !/^https?:\/\/(?:[a-z]+\.)?linkedin\.com\/in\/[\w%-]+\/?(?:[?#].*)?$/i.test(
          url,
        ))
    ) {
      notify("Enter a LinkedIn public profile URL.");
      return;
    }
    state.linkedin = url;
  }
  if (form.id === "contact-form") {
    if (
      !data.name.trim() ||
      (!data.email && !safe(data.profile)) ||
      (data.profile && !safe(data.profile))
    ) {
      notify("Enter a name and a work email or valid profile URL.");
      return;
    }
    job.contacts.push({ ...data, id: uuid() });
  }
  if (form.id === "draft-form") {
    const person = job.contacts.find(
      (item) => item.id === form.dataset.contact,
    );
    job.log.unshift({
      ...data,
      name: person.name,
      sent: new Date().toISOString(),
    });
    message = "Outreach logged.";
  }
  if (form.id === "linkedin-draft-form") {
    if (!data.message.trim()) {
      notify("Enter a message to log.");
      return;
    }
    if (data.message.length > linkedinOpeningLimit) {
      notify("Keep the opening to 200 characters.");
      return;
    }
    const audience = linkedinAudiences[form.dataset.audience];
    job.log.unshift({
      name: data.recipient.trim() || audience.label,
      channel: "LinkedIn",
      subject: audience.label + " outreach",
      message: data.message,
      sent: new Date().toISOString(),
    });
    message = "LinkedIn outreach logged.";
  }
  if (form.id === "settings-form") state.profile = { name: data.name.trim() };
  if (form.id === "resume-form") {
    state.base = data.base;
    message = "Master resume saved.";
  }
  if (form.id === "tailor-form") {
    tailor(findJob(data.job));
    return;
  }
  if (form.id === "variant-form") {
    state.variants[job.id] = data.text;
    message = "Tailored version saved.";
  }
  persist();
  render();
  if (
    ["contact-form", "draft-form", "linkedin-draft-form", "job-form"].includes(
      form.id,
    ) &&
    job
  )
    detail(job);
  else if (form.id !== "variant-form" && modal.open) modal.close();
  notify(message);
});
document.addEventListener("input", (event) => {
  const { form, name } = event.target;
  if (form?.id === "linkedin-draft-form" && name === "message")
    updateOpeningCount(form);
});
document.addEventListener("change", async (event) => {
  const input = event.target;
  if (input.form?.id === "search-form" && input.name === "source") {
    input.form.querySelector("#lever-employer-field").hidden =
      input.value !== "Lever";
    const importedFields = input.form.querySelector("#imported-filters");
    if (importedFields) importedFields.hidden = input.value !== importedSource;
  }
  if (input.id === "tracker-filter") {
    trackerFilter = input.value;
    trackerPage = 1;
    render();
  }
  if (input.id === "job-stage") {
    findJob(input.dataset.id).status = input.value;
    persist();
    render();
    notify("Stage updated.");
  }
  if (input.dataset.task) {
    state.tasks.find((task) => task.id === input.dataset.task).done =
      input.checked;
    persist();
    render();
  }
  if (input.id === "import-jobs" && input.files[0]) {
    const file = input.files[0];
    input.disabled = true;
    try {
      const { jobs, duplicates, invalid, updates } = collectJobs(
        await readJobFile(file),
        importedJobs(),
      );
      if (jobs.length || updates.size) {
        replaceWorkspace({
          ...state,
          importedJobs: [
            ...jobs,
            ...importedJobs().map((job) =>
              updates.has(job.id) ? { ...job, ...updates.get(job.id) } : job,
            ),
          ],
        });
        if (location.hash === "#discover") browseImportedJobs();
      }
      notify(
        `Imported ${jobs.length} jobs. Updated ${updates.size} existing jobs. Skipped ${duplicates - updates.size} duplicates and ${invalid} incomplete rows.`,
      );
    } catch (error) {
      notify("Could not import jobs. " + error.message);
    } finally {
      input.value = "";
      input.disabled = false;
    }
  }
  if (input.id === "import-workspace" && input.files[0]) {
    const file = input.files[0];
    input.value = "";
    try {
      if (file.size > 2_000_000)
        throw new Error("Choose a backup smaller than 2 MB.");
      const workspace = JSON.parse(await file.text());
      if (!isWorkspace(workspace))
        throw new Error("Choose a valid NextRole backup.");
      if (
        !confirm("Replace this browser’s workspace with the imported backup?")
      )
        return;
      replaceWorkspace(workspace);
      render();
      notify("Workspace imported.");
    } catch (error) {
      notify(error.message);
    }
  }
  if (input.id === "resume-file" && input.files[0]) {
    const file = input.files[0];
    if (!/\.(txt|md)$/i.test(file.name) || file.size > 500000) {
      notify("Choose a plain-text or Markdown file under 500 KB.");
      return;
    }
    try {
      input.form.elements.base.value = await file.text();
      notify("Resume loaded. Save it to keep it here.");
    } catch {
      notify("Could not read that file.");
    }
  }
});
function checkFeed() {
  if (!document.hidden) void refreshFeed(false, renderFeed);
}
async function start() {
  let signedIn;
  try {
    signedIn = await loadSession();
  } catch {
    showSignIn({ failed: true });
    return;
  }
  if (!signedIn || location.pathname === "/sign-in") {
    showSignIn({ signedIn });
    return;
  }
  initializeWorkspace(session.id);
  if (session.id)
    accountSearchKey = searchKey + ":" + encodeURIComponent(session.id);
  try {
    search = {
      ...search,
      ...JSON.parse(localStorage.getItem(accountSearchKey)),
    };
  } catch {}
  document.querySelector("#header-account").innerHTML = accountPanel();
  document.querySelector("#workspace-header").hidden = false;
  window.addEventListener("hashchange", () => {
    if (modal.open) modal.close();
    render();
    checkFeed();
  });
  document.addEventListener("visibilitychange", checkFeed);
  window.addEventListener("online", checkFeed);
  setInterval(checkFeed, 60000);
  render();
  await feedReady;
  renderFeed();
  checkFeed();
}
void start();
