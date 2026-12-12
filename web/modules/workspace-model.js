import { state } from "./workspace.js";

export const statuses = ["Saved", "Applied", "Interview", "Offer", "Closed"];
export const findJob = (id) => state.jobs.find((job) => job.id === id);

export function removeSavedJobs(ids) {
  state.jobs = state.jobs.filter((job) => !ids.has(job.id));
  state.tasks = state.tasks.filter((task) => !ids.has(task.job));
  for (const id of ids) delete state.variants[id];
}
