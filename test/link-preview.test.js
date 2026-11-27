import assert from "node:assert/strict";
import { test } from "node:test";
import { jobDetails, previewUrl } from "../worker/link-preview.js";
import {
  linkedinAudiences,
  linkedinMessage,
  linkedinOpeningLimit,
} from "../web/modules/outreach.js";

test("link previews only accept supported public posting and profile URLs", () => {
  assert.equal(
    previewUrl(
      "https://www.indeed.com/viewjob?jk=1234567890abcdef&tracking=1",
      "job",
    ).href,
    "https://www.indeed.com/viewjob?jk=1234567890abcdef",
  );
  assert.equal(
    previewUrl("https://linkedin.com/in/alex-example?tracking=1", "profile")
      .href,
    "https://www.linkedin.com/in/alex-example",
  );
  assert.equal(
    previewUrl("https://www.linkedin.com.evil.test/in/alex", "profile"),
    null,
  );
  assert.equal(
    previewUrl("https://www.linkedin.com:8443/in/alex", "profile"),
    null,
  );
  assert.equal(previewUrl("https://127.0.0.1/jobs/view/123", "job"), null);
});

test("job metadata reads nested structured postings and remote location", () => {
  assert.deepEqual(
    jobDetails([
      {
        "@graph": [
          {
            "@type": "JobPosting",
            title: "Software Engineer",
            hiringOrganization: { name: "Example" },
            jobLocationType: "TELECOMMUTE",
            description: "<p>Build tools.</p>",
          },
        ],
      },
    ]),
    {
      title: "Software Engineer",
      company: "Example",
      location: "Remote",
      description: "<p>Build tools.</p>",
    },
  );
});

test("LinkedIn openings use recipient details and stay under the limit", () => {
  const job = {
    title: "Senior Software Engineer ".repeat(8),
    company: "Example ".repeat(10),
  };
  const profile = { name: "Alex Example", role: "Engineering Manager" };
  const openings = Object.keys(linkedinAudiences).map((audience) =>
    linkedinMessage(job, audience, profile),
  );
  for (const opening of openings) {
    assert.match(opening, /^Hi Alex,/);
    assert.match(opening, /Engineering Manager/);
    assert.ok(opening.length <= linkedinOpeningLimit);
  }
  assert.equal(new Set(openings).size, 3);
});
