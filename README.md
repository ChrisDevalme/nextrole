# NextRole

NextRole brings job discovery, application tracking, recruiter outreach, and resume preparation into one workspace.

## Develop locally

Use Node.js 24 or newer.

```sh
npm ci
npm start
npm test
npm run format:check
```

Open [localhost:4173](http://localhost:4173). Local development uses a loopback-only server and a SQLite backup in `.nextrole/workspace.sqlite`. Public feeds work without credentials. Hosted sign-in and the keyed job searches require the deployed Worker.

## Where to make changes

- `web/app.js` wires navigation, search, and user actions.
- `web/modules/workspace-views.js` and `job-dialogs.js` render workspace screens and dialogs. `workspace.js` persists browser state per account. `workspace-schema.js` validates snapshots on both sides.
- `web/modules/feeds.js` contains the public browser-fed sources. `job-search-api.js` lists the on-demand sources.
- `worker/index.js` routes requests. `session.js` exposes the verified platform identity, and `workspace.js` reads and writes cloud backups. Server-side credential use lives in `worker/google-jobs.js` and `worker/job-sources.js`.
- `drizzle/` contains sequential D1 migrations. Keep applied migrations immutable. The first migration also initializes the local SQLite workspace table.
- `scripts/build-worker.js` bundles the Worker and frontend into the Sites deployment artifact. Build output under `dist/` is generated.

## Deploy privately with the existing Site

1. Use the existing ChatGPT/Sites account that owns NextRole. Sites hosts the site and provisions the D1 database through the `DB` binding in `.openai/hosting.json`. You do not need a separate Cloudflare account, database subscription, or custom domain for this setup.
2. Run `npm ci`, `npm test`, and `npm run build`. Publish the generated Worker and migrations through the existing Sites project. Preserve the project ID and private access settings. The public GitHub repo is source hosting and does not deploy the private Site.
3. Open the Site and continue with ChatGPT sign-in. If Settings shows **Import previous browser data**, use it on the device holding your pre-account workspace. Then select **Save to cloud**. On another device, sign in with the same account and select **Restore from cloud**. Before restoring over an active browser workspace, export its JSON backup.
4. Verify sign-in and sign-out, account-scoped cloud save and restore, and a search from any provider you enable. The current cloud copy is an explicit snapshot. Browser edits do not automatically sync.

Check [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) before choosing a self-hosted plan.

## Job-provider accounts and credentials

Add values as secrets in the private Site’s **server environment settings**. The code reads them from the Worker environment. Keep values out of JavaScript, Git, the browser, and the hosting manifest.

- **Google Jobs** — Create a [SerpApi account](https://serpapi.com/google-jobs-api) and add `SERPAPI_API_KEY`. NextRole caps usage at 60 requests per UTC calendar month.
- **USAJOBS** — [Request API access](https://developer.usajobs.gov/guides/authentication) and add `USAJOBS_API_KEY` and `USAJOBS_EMAIL`, the email used for registration. Cap of 60 monthly requests.
- **Adzuna** — [Register an application](https://developer.adzuna.com/overview) and add `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`. The U.S. adapter has a cap of 20 monthly requests. Free access is for evaluation. Verify your allowance and the provider’s [terms](https://developer.adzuna.com/docs/terms_of_service) before enabling it for other users.
- **JSearch** — Create a RapidAPI account, choose an allowance on the [JSearch listing](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch), and add `JSEARCH_RAPIDAPI_KEY`. The U.S. adapter has a cap of 60 monthly requests. Check the plan and possible overage fees first.
- **Active Jobs DB and LinkedIn Job Search** — Add the RapidAPI app key as `RAPIDAPI_KEY` and set `ACTIVE_JOBS_DB_MONTHLY_LIMIT` and/or `LINKEDIN_JOB_SEARCH_MONTHLY_LIMIT` to enable each feed. Each limit is a positive integer counting requests per UTC calendar month. Each request can return up to 10 jobs, so for a plan metered by returned jobs, divide the available job allowance by 10 and round down when setting the request budget. Check the subscription's billing window and hard limits before enabling it.
- **No account or key needed** — Remote OK, Jobicy, Remotive, Arbeitnow, and public Lever employer boards. Lever searches an employer slug such as `palantir`.
- **External search links** — LinkedIn, Indeed, Dice, Wellfound, The Muse, and external Google Jobs or USAJOBS searches run on the provider’s site. These links require no app credentials.

The keyed providers run only when you search or load another page. Your provider’s quota can be lower than NextRole’s cap.

## Authentication and a future public launch

Sites handles authentication and supplies a signed-in account ID at the hosting boundary. D1 records use that ID as their owner. NextRole checks ownership server-side and uses the selected account to separate browser copies. It stores job-search data and does not store provider passwords or OAuth tokens. The Sites identity headers are trusted only behind the verified Sites gateway. A separate hosting provider must verify user identity instead of trusting headers sent by a browser.

Keep Sites sign-in if it fits your public audience. Dedicated **Sign in with Google** or **Sign in with LinkedIn** buttons would need a supported identity host, provider app registration, verified callback and session handling, and account linking. Plan account migration before changing identity providers because existing D1 records use Sites-specific IDs. Before opening access, add per-account provider quotas, account deletion and export, and verify the job providers’ terms for the new audience.

## Deploy independently with public accounts

The standalone Worker is published at [nextrole.cdevalme.workers.dev](https://nextrole.cdevalme.workers.dev/). Cloudflare hosts the app and its D1 workspace database. Supabase handles password hashing, email verification, password resets, and OAuth. Public users never need a ChatGPT account or a Cloudflare Access invitation.

1. Create a Supabase project for authentication. In Authentication, enable email/password signup, leave email confirmation enabled, set the minimum password length to at least 12, and add custom SMTP for delivering verification and reset emails to public users. The default SMTP delivery is limited to the Supabase project team.
2. Set the Supabase Site URL to `https://nextrole.cdevalme.workers.dev` and allow the exact redirect URLs `https://nextrole.cdevalme.workers.dev/sign-in` and `https://nextrole.cdevalme.workers.dev/sign-in?mode=reset`.
3. In **Cloudflare → Workers & Pages → nextrole → Settings → Variables and Secrets**, add `NEXTROLE_AUTH_URL` (the Supabase project URL) and `NEXTROLE_AUTH_PUBLISHABLE_KEY` (an `sb_publishable_` key). The browser needs the publishable key by design. Never enter a service-role or secret key here. Account data and authorization are verified server-side using Supabase Auth before accessing D1.
4. To enable social sign-in, configure Google and/or LinkedIn (OIDC) in Supabase following their provider guides. Add `NEXTROLE_AUTH_GOOGLE=true` and/or `NEXTROLE_AUTH_LINKEDIN=true` as Cloudflare runtime variables after configuring the corresponding provider. OAuth secrets belong in Supabase, not Git or the frontend.
5. The production URL must be reachable without a Cloudflare Access gate. Keep any private Access policy on a different deployment or hostname.
6. Test registration from a non-team email, email verification, password login, reset, sign-out, and workspace isolation. **Settings → Save to cloud** saves an explicit copy to D1. From the prior Sites deployment, export JSON and import it into your new signed-in account to move existing workspace data.

The Git-connected Cloudflare Worker builds with `npm run build` and deploys with `npx wrangler deploy`. `wrangler.jsonc` binds the production `nextrole` D1 database to `DB`. Its three initial tables were applied in the D1 Dashboard console. For a fresh database, bind its own database ID and apply the SQL in `drizzle/` in order.

References: [password authentication](https://supabase.com/docs/guides/auth/passwords), [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [LinkedIn OpenID Connect](https://supabase.com/docs/guides/auth/social-sign-in/auth-linkedin).
