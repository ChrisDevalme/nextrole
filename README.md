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
- **No account or key needed** — Remote OK, Jobicy, Remotive, Arbeitnow, and public Lever employer boards. Lever searches an employer slug such as `palantir`.
- **External search links** — LinkedIn, Indeed, Dice, Wellfound, The Muse, and external Google Jobs or USAJOBS searches run on the provider’s site. These links require no app credentials.

The keyed providers run only when you search or load another page. Your provider’s quota can be lower than NextRole’s cap.

## Authentication and a future public launch

Sites handles authentication and supplies a signed-in account ID at the hosting boundary. D1 records use that ID as their owner. NextRole checks ownership server-side and uses the selected account to separate browser copies. It stores job-search data and does not store provider passwords or OAuth tokens. The Sites identity headers are trusted only behind the verified Sites gateway. A separate hosting provider must verify user identity instead of trusting headers sent by a browser.

Keep Sites sign-in if it fits your public audience. Dedicated **Sign in with Google** or **Sign in with LinkedIn** buttons would need a supported identity host, provider app registration, verified callback and session handling, and account linking. Plan account migration before changing identity providers because existing D1 records use Sites-specific IDs. Before opening access, add per-account provider quotas, account deletion and export, and verify the job providers’ terms for the new audience.

## Deploy independently with Cloudflare Access

Use a Cloudflare **Worker** deployment for this option. The build bundles the frontend directly into the Worker so the request reaches it with the Cloudflare Access execution context. If your existing deployment is a Pages project or a static-assets-only Worker, deploy this Worker entry point instead.

1. In Cloudflare One, go to **Integrations → Identity providers** and add **One-time PIN**. This lets invited users authenticate by email.
2. In **Workers & Pages → your NextRole Worker → Access**, select **Protect this Worker behind Access** and **All traffic**. In the resulting Access application, use an **Allow** policy that includes your email and your invited friends' email addresses, and enable One-time PIN as a login method. Remove any broad Allow or Bypass policies from this application if it should be invite-only.
3. In Cloudflare, create or identify your D1 database. Copy `wrangler.example.jsonc` to `wrangler.jsonc`. Set the exact existing Worker name, D1 database name and ID, and keep the binding name **DB**. If you already have a Wrangler config, merge these fields while retaining your existing routes and configuration. Do not configure a separate static assets binding for this build.
4. From the repository, run the following commands. If you have already applied the migrations by another method, inspect the database and migration history before reapplying them.

   ```sh
   npm ci
   npm test
   npm run build
   npx wrangler login
   npx wrangler d1 migrations apply DB --remote
   npx wrangler deploy
   ```

   For a GitHub-connected Workers build, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command once the Wrangler configuration is available to the build.

5. Open the Worker's production URL in a private browser window. Cloudflare should present the email code prompt before NextRole loads. After signing in, verify **Settings → Account** displays your email, confirm **Save to cloud** and **Restore from cloud** work, and test **Sign out**. Reopen the production URL to see the Cloudflare prompt again. Friends use that same URL with their allowlisted emails.
6. To carry over your old workspace, export its JSON backup from the Sites deployment, import it on the Cloudflare deployment, and save it to cloud. The two deployments use different account IDs and database bindings.

If Cloudflare displays the email prompt but NextRole still displays a ChatGPT button, the Worker is likely running the previous build. If NextRole says Cloudflare did not authenticate the request, check that the Access policy protects the exact hostname and the Worker is deployed without a separate assets router. If sign-in works but cloud save fails, verify the **DB** binding and applied migrations.

References: [Worker Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), [one-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/), [D1 setup](https://developers.cloudflare.com/d1/get-started/).
