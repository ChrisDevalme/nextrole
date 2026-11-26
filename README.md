# NextRole

NextRole is a job-search workspace with independent modules for feed adapters and caching, search, outreach drafts, skill matching, and workspace storage. The hosted edition still works as a static site.

## Run locally

Use Node.js 24 or newer. Run `npm start` and open [http://localhost:4173](http://localhost:4173). The server listens only on the loopback interface. No dependency installation, API key, or paid service is required.

In **Settings**, export or import a workspace JSON backup. When served locally, Settings can also save and restore a SQLite backup in `.nextrole/workspace.sqlite`. Saving is explicit. Browser data belongs to the current origin. To move it from the hosted site to local development, export it on the hosted site and import it locally. Backups contain private application and resume data.

## Architecture and cost

- **Current UI.** Native ES modules preserve zero-build hosting. React and TypeScript are the next frontend step when feature screens need shared components or typed data contracts. Migrate one feature at a time.
- **Current database.** SQLite stores a versioned workspace snapshot for one local owner. Revision checks reject concurrent overwrites. The snapshot makes it straightforward to import browser data before introducing per-record editing.
- **Hosted accounts.** Use Sites sign-in to establish the user ID server-side and D1 to store each user's data. Keep application records, tasks, resume versions, and outreach associated with an owner. Move from snapshots to individual rows before enabling automatic multi-device writes. Hosted authentication and database bindings are separate deployment work.
- **Job search.** Keep the public feed adapters and add a shared cache with daily refresh when the hosted backend is ready. Paid aggregators are optional and should earn their cost by improving relevant coverage.
- **AI.** Keep the existing drafts and keyword matching as the default. Put any optional AI generation behind a server endpoint with per-user limits, explicit invocation, and draft review. Start within a free allocation, handle exhaustion by returning the standard draft, and measure output quality before adopting paid models. Do not send saved resumes to an AI provider automatically.

Reference quotas and pricing: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), and [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/).
