import assert from "node:assert/strict";
import { test } from "node:test";
import Papa from "papaparse";
import { collectJobs } from "../web/modules/job-import.js";

test("imports report-style CSV columns and skips duplicate or incomplete jobs", () => {
  const { data } = Papa.parse(
    "Date Posted,City,Employer,Job Title,Salary,Main Link to Posting,Secondary Link\n" +
      '2026-11-30,"Boston, MA",Acme,Engineer,$100000,https://www.indeed.com/viewjob?jk=abc&utm_source=report,\n' +
      "2026-11-30,Boston,Acme,Engineer,,https://www.indeed.com/viewjob?jk=abc,\n" +
      ",,Acme,,,,\n" +
      ",Remote,Other,Designer,,javascript:alert(1),https://example.com/role",
  );
  const result = collectJobs(data, [], () => "id");
  assert.equal(result.jobs.length, 2);
  assert.equal(result.duplicates, 1);
  assert.equal(result.invalid, 1);
  assert.equal(result.jobs[0].postedAt, Date.UTC(2026, 10, 30));
  assert.equal(result.jobs[0].salaryText, "$100000");
  assert.equal(result.jobs[0].location, "Boston, MA");
  assert.equal(result.jobs[1].url, "https://example.com/role");
  assert.equal(collectJobs(data, result.jobs).duplicates, 3);
});

test("imported listings can persist in a workspace without becoming applications", async () => {
  const { isWorkspace } = await import("../web/modules/workspace-schema.js");
  const workspace = {
    jobs: [],
    tasks: [],
    base: "",
    linkedin: "",
    variants: {},
  };
  const { jobs } = collectJobs(
    [
      ["Job Title", "Employer"],
      ["Engineer", "Acme"],
    ],
    [],
  );
  assert.equal(isWorkspace(workspace), true);
  const restored = JSON.parse(
    JSON.stringify({ ...workspace, importedJobs: jobs }),
  );
  assert.equal(isWorkspace(restored), true);
  assert.equal(restored.jobs.length, 0);
  assert.equal(restored.importedJobs[0].title, "Engineer");
  assert.equal(isWorkspace({ ...workspace, importedJobs: [{}] }), false);
});

test("reimport adds classifications without duplicating jobs and filters combine correctly", async () => {
  const { matchingJobs } = await import("../web/modules/search.js");
  const rows = [
    ["Job Title", "Employer", "Job Track", "Job Specialty", "Posting URL"],
    ["Engineer", "Acme", "Technology", "Software", "https://example.com/1"],
    ["Analyst", "Acme", "Business", "Finance", "https://example.com/2"],
    ["Auditor", "Acme", "Business", "Compliance", "https://example.com/3"],
  ];
  const { jobs } = collectJobs(rows, []);
  const older = jobs.map(({ track, specialty, ...job }) => job);
  const reimport = collectJobs(rows, older);
  assert.equal(reimport.jobs.length, 0);
  assert.equal(reimport.updates.size, 3);
  assert.deepEqual(reimport.updates.get(jobs[0].id), {
    track: "Technology",
    specialty: "Software",
  });
  const matched = matchingJobs(jobs, {
    tracks: ["Technology", "Business"],
    specialties: ["Software", "Finance"],
  });
  assert.deepEqual(
    matched.map((job) => job.title),
    ["Engineer", "Analyst"],
  );
});
