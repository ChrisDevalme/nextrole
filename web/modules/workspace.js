const starter = [
  {
    id: "demo1",
    title: "Product Designer",
    company: "Evergreen Studio",
    location: "Remote",
    status: "Saved",
    description:
      "Design accessible experiences, lead user research, and prototype workflows in Figma. Collaborate with engineering on design systems.",
  },
  {
    id: "demo2",
    title: "Brand Designer",
    company: "Fieldwork Labs",
    location: "New York, NY",
    status: "Applied",
    description:
      "Develop visual identities, present creative concepts, and collaborate with marketing. Experience with typography, Adobe Illustrator, and motion design.",
  },
  {
    id: "demo3",
    title: "UX Researcher",
    company: "Common Ground",
    location: "Hybrid",
    status: "Interview",
    description:
      "Plan usability testing, synthesize interview insights, and communicate findings to product teams.",
  },
].map((job) => ({
  ...job,
  source: "Sample",
  description: job.description,
  contacts: [],
  log: [],
}));
import { isWorkspace } from "./workspace-schema.js";

const legacyKey = "nextrole-v1";
let key = legacyKey;
export const state = {};

function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return isWorkspace(value) ? value : null;
  } catch {
    return null;
  }
}

function setState(workspace) {
  for (const field of Object.keys(state)) delete state[field];
  Object.assign(state, workspace);
}

export function initializeWorkspace(accountId) {
  key = accountId ? legacyKey + ":" + encodeURIComponent(accountId) : legacyKey;
  setState(
    read(key) ?? {
      jobs: structuredClone(starter),
      tasks: [],
      base: "",
      variants: {},
      linkedin: "",
      profile: { name: "" },
    },
  );
}

export function readPreviousWorkspace() {
  return key !== legacyKey ? read(legacyKey) : null;
}

export function importPreviousWorkspace() {
  const workspace = readPreviousWorkspace();
  if (!workspace) return false;
  replaceWorkspace(workspace);
  localStorage.removeItem(legacyKey);
  return true;
}

export function saveWorkspace() {
  localStorage.setItem(key, JSON.stringify(state));
}

export function replaceWorkspace(workspace) {
  localStorage.setItem(key, JSON.stringify(workspace));
  setState(workspace);
}

export { isWorkspace };
