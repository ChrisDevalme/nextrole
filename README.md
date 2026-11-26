# NextRole

NextRole is a job-search workspace with independent modules for feed adapters and caching, search, outreach drafts, skill matching, and workspace storage. The hosted edition serves the frontend and a workspace API from a Sites Worker.

## Run locally

Use Node.js 24 or newer. Run `npm start` and open [http://localhost:4173](http://localhost:4173). The server listens only on the loopback interface. No dependency installation, API key, or paid service is required.

In **Settings**, export or import a workspace JSON backup. When served locally, Settings can also save and restore a SQLite backup in `.nextrole/workspace.sqlite`. Saving is explicit. Browser data belongs to the current origin. To move it from the hosted site to local development, export it on the hosted site and import it locally. Backups contain private application and resume data.

## Build and deploy

Run `npm run build` to generate the Worker bundle. Sites applies the SQL migration under `drizzle/` before deploying the Worker. The local SQLite server uses the same workspace schema via the local migration. Configure the hosted site as private and let Sites supply the authenticated user ID. Do not expose this entry point on a host that accepts these identity headers directly from visitors.

After deployment, open Settings while signed in. Export a JSON backup for safekeeping, then use **Save to cloud** on the browser holding your existing data. On another device, sign into the same account and choose **Restore from cloud**. Restore replaces the open browser workspace. Cloud storage keeps the latest explicitly saved copy.

## Architecture and cost

- **Current UI.** Native ES modules preserve zero-build hosting. React and TypeScript are the next frontend step when feature screens need shared components or typed data contracts. Migrate one feature at a time.
- **Current database.** SQLite stores a versioned workspace snapshot for one local owner. Revision checks reject concurrent overwrites. The snapshot makes it straightforward to import browser data before introducing per-record editing.
- **Hosted accounts.** Use Sites sign-in to establish the user ID server-side and D1 to store each user's data. Keep application records, tasks, resume versions, and outreach associated with an owner. Move from snapshots to individual rows before enabling automatic multi-device writes. The hosted Worker reads the identity supplied by Sites and uses a D1 binding named DB. Saves and restores are explicit in Settings, with SQLite used for local development. A new browser starts with its own local state until the user chooses Restore from cloud.
- **Job search.** Keep the public feed adapters and add a shared cache with daily refresh when the hosted backend is ready. Paid aggregators are optional and should earn their cost by improving relevant coverage.
- **AI.** Keep the existing drafts and keyword matching as the default. Put any optional AI generation behind a server endpoint with per-user limits, explicit invocation, and draft review. Start within a free allocation, handle exhaustion by returning the standard draft, and measure output quality before adopting paid models. Do not send saved resumes to an AI provider automatically.

Reference quotas and pricing: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), and [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/).

## Google Jobs

Set `SERPAPI_API_KEY` as a **secret** in the private Sites runtime configuration. Use a SerpApi account with a search allowance that fits your budget. The Worker uses SerpApi’s Google Jobs endpoint and keeps the key out of browser requests and results.

In **Find jobs**, select **Google Jobs**, enter a title and optional location, and select **Search**. **Load more Google Jobs** requests another provider page. The site caps Google Jobs requests at 60 in each UTC calendar month, including retries and failed upstream calls. The public job-feed refresh does not use SerpApi. Google Jobs displays pay and age when provided. Salary and posting-date filters apply only to the public feeds.

The local SQLite server does not expose the Google Jobs search route. Test a live search on the hosted Worker after setting the secret.

## Additional job boards

Select a provider from **Find jobs → Job board**, then select **Search**. Use **Load more** to request another page. These providers are searched on demand, separately from the automatic public feeds.

- **Lever** needs no credentials. Enter a company slug from a `jobs.lever.co` employer board, such as `palantir`. The title and location filters apply to the employer pages as they load.
- **USAJOBS** requires `USAJOBS_API_KEY` and `USAJOBS_EMAIL`, the email used for the API registration.
- **Adzuna** requires `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`. This adapter searches the U.S. catalog. Its free access is intended for evaluation and this site caps it at 20 requests per UTC calendar month.
- **JSearch** requires `JSEARCH_RAPIDAPI_KEY` and an active RapidAPI subscription to the JSearch API. This adapter uses the U.S. catalog. Confirm the terms of the specific provider plan before activating it.
- **Arbeitnow** is included in the automatic public feed refresh. **The Muse** is an external link. JobSpy is a Python scraper and has no NextRole adapter.

Add credentials through the private site's server settings. NextRole caps USAJOBS and JSearch at 60 requests each per UTC calendar month. Provider limits can be lower. The local SQLite server does not proxy these providers.
