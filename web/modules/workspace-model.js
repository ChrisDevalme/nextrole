import { state } from "./workspace.js";

export const statuses = ["Saved", "Applied", "Interview", "Offer", "Closed"];
export const findJob = (id) => state.jobs.find((job) => job.id === id);
