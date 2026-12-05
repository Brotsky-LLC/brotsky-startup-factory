# Startup Factory

An operating system for one founder running a portfolio of small businesses. It keeps the portfolio, the startup pipeline, approvals, budgets, routines and an append-only audit log in one place, and exposes them to your own AI clients (Claude, Claude Code, ChatGPT, Cursor, Grok or any MCP client) through a single MCP server that checks every call.

- **The app never calls a model and holds no model keys.** The thinking happens in AI subscriptions you already pay for.
- **It starts empty.** You set up your company during onboarding, either with an AI client interviewing you or by hand. Nothing an AI creates counts until you accept it.
- **Connecting an AI client is optional.** Every page works with zero clients.
- **Revenue is never invented.** Revenue and paying customers stay *Unverified* until a real billing source is connected, and no AI client can write them.

![Command Center with the demo data loaded](docs/screenshots/command-center.png)

| Ecosystem map | AI Control (dark) | Onboarding: choose a client |
| --- | --- | --- |
| ![Ecosystem](docs/screenshots/ecosystem.png) | ![AI Control](docs/screenshots/ai-control.png) | ![Onboarding](docs/screenshots/onboarding.png) |

The screenshots show the optional **demo data**: a made-up company with fictional businesses (Mergeboat, Postpuffin, Echofinch, Tackpin, Gridline and the proposed Leakwatch). None of them are real.

## Stack

- Next.js 16 (App Router), TypeScript, Tailwind CSS v4
- [coss ui](https://coss.com/ui) components on Base UI (thin wrappers in `src/components/kit/`)
- Postgres 17 with Drizzle ORM (`postgres.js` driver)
- MCP server built on `@modelcontextprotocol/sdk`, stateless Streamable HTTP
- Docker Compose for local development

## Quick start (Docker)

Requires Docker with Compose v2.

```bash
git clone https://github.com/Brotsky-LLC/brotsky-startup-factory.git
cd brotsky-startup-factory
cp .env.example .env
docker compose up --build
```

Open http://localhost:3000. A fresh database sends you to onboarding. The `migrate` service applies migrations and refreshes the reference data (tool catalogue, stages, templates) on every start. It never adds or changes your company data. Data lives in the `factory-pgdata` volume.

If port 3000 or 5432 is taken, set `APP_PORT` and/or `DB_PORT` in `.env` and update the port in `DATABASE_URL`. If the Compose network range `10.247.31.0/24` clashes with your network, set `FACTORY_SUBNET`.

To look around with sample data first:

```bash
npm install
npm run db:seed:demo   # replaces everything in the database with the labeled demo company
npm run db:reset       # back to an empty factory
```

## Run with npm (database in Docker)

Requires Node.js 22 or later.

```bash
cp .env.example .env
npm install
docker compose up -d db
npm run db:migrate
npm run dev                # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | Apply pending migrations and update reference data. Never touches company data |
| `npm run db:reset` | Drop everything (the audit log included) and leave an empty factory. **Destroys your data** |
| `npm run db:seed:demo` | Reset, then load the fictional demo company, labeled **Demo data** everywhere. **Destroys your data** |
| `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `npm run typecheck`, `npm run lint`, `npm run build` | Checks |
| `npm run mcp:smoke` | Drive the MCP server like an AI client and check its rules (app must be running) |
| `npm run tunnel` | Public HTTPS URL for the local app via ngrok (see below) |

## Sign-in (Clerk)

Every page, server action and API route requires a signed-in user, through [Clerk](https://clerk.com). The MCP endpoint is the exception: it checks its own per-client tokens and never uses Clerk.

1. Create an application in the [Clerk dashboard](https://dashboard.clerk.com) and copy its keys from **API keys** into `.env`:
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. For a quick local try without an account, `npx clerk@latest init` creates a temporary development instance and writes its keys to `.env.local`.
2. **Stop strangers from signing up.** The app shows no sign-up link, but Clerk would still accept a sign-up request. In the dashboard, turn on **Restricted** sign-up mode (User & authentication → Restrictions) and invite yourself, or use an allowlist of email addresses.
3. Restart the app. Docker Compose passes both keys to the container (the publishable key is also a build argument, so rebuild with `docker compose up --build`).

Without both keys the app fails closed: every page answers `503` with an explanation, and the MCP endpoint keeps working. On a local machine only, `FACTORY_AUTH=off` turns sign-in off (ignored on Vercel; never combine it with a tunnel).

The signed-in user's Clerk ID is recorded in the audit log for every founder action and on records entered by hand.

### Admins and members

Admins can do everything. Members can work in the app but cannot change settings, guardrails or approval policies, connect or change AI clients and tokens, decide approvals, use the emergency stop, or accept and delete AI-created records. The server enforces this; the UI hides those controls from members and shows the role under the user's name.

- List admins in `FACTORY_ADMINS`, comma-separated: verified email addresses or Clerk user IDs.
- Or set a user's **public metadata** in the Clerk dashboard to `{"role": "admin"}` (or `{"role": "member"}`). Metadata wins over the list.
- While `FACTORY_ADMINS` is unset, every signed-in user is an admin, so a one-person factory needs nothing. Set it before you invite anyone.
- With `FACTORY_AUTH=off` the local user is an admin.
- Admins see an **Admin** link at the foot of the sidebar. The Admin page lists everyone who can sign in, lets an admin make someone an admin or a member (saved as Clerk public metadata), and links to the admin-only pages. You can't change your own role there.

### Clients

A client login sees one business (or a few), and only what you grant. Invite a client from the Admin page: enter their email, pick **Client**, tick the businesses and the sections they can see (Overview is always on; Numbers, Projects, Experiments, Knowledge and Activity are optional), and send. The email links to `/sign-up`, which works only with an invitation while Clerk sign-up is Restricted. You can make an existing person a client, or change a client's access, from the People list.

- Clients land on `/portal`, a read-only page. Every other page redirects them there.
- Enforced on the server: the portal's queries are filtered to the granted businesses in SQL and only the granted sections' fields are sent. Every server action, `/api/tick` and every page that loads the factory snapshot refuse client logins. The MCP endpoint takes only tokens, which only admins can create.
- Live updates: the portal subscribes to the same change counter as the app (a number, no data) and re-reads its own filtered data when it moves.
- Grants are Clerk public metadata (`role: "client"`, `clientAccess: { businesses, sections }`). Malformed grants show nothing. Role checks are cached for up to 15 seconds per server instance; the portal page re-reads grants on every load.

## Onboarding

1. **Company.** Your company name and your name. These are the only place the app gets them from.
2. **AI client** *(optional).* Pick a client. The app shows what that client's current documentation confirms: remote MCP support and plans, transport, whether it can send a bearer header, whether it needs a public HTTPS URL, and whether it can run scheduled work. Anything not confirmed is marked *unverified* with its sources. Create a token for it: it is shown once and stored only as a SHA-256 hash.
3. **Connect** *(optional).* The exact command, config file or connector fields for that client, with your token filled in. The indicator turns green on the first call.
4. **Company setup.** Either paste the setup prompt into your AI client, which interviews you and creates records that wait for your review, or add businesses, organizations, relationships, shared costs and preferences yourself. Records you enter are accepted directly and marked as entered by you.
5. **Routines** *(optional).* Adopt routine and playbook templates. A routine can be assigned to a client that supports scheduled work, or left unassigned, in which case it is clearly marked as not running.
6. **Guardrails** and **Finish.** Default autonomy, an optional portfolio budget, approval policies.

Every AI step has **Skip for now**. You can connect a client later from **AI Control** or **Settings → Open setup**.

## Connecting AI clients

The MCP endpoint is `POST /api/mcp` with `Authorization: Bearer <token>`. Each client gets its own token, so the audit log and routines know who is calling. A missing, unknown or revoked token gets `401`.

For clients that cannot send a custom header, each token also works in the URL: `POST /api/mcp/t/<token>`. These URLs are per client, revocable and audited, and the app keeps them out of its request log. Treat such a URL like a password.

| Client | How it connects | Public HTTPS URL needed |
| --- | --- | --- |
| Claude Code | `claude mcp add --transport http startup-factory <url> --header "Authorization: Bearer <token>"` | No, for local sessions |
| Cursor | `mcpServers` entry with `url` and `headers` in `mcp.json` | No, for the desktop app |
| Claude (web, desktop, mobile) | Custom connector with the token URL | Yes |
| ChatGPT | Connector in developer mode with the token URL | Yes |
| Grok | Remote MCP with the token URL | Yes |
| Other | Generic URL plus header, or the token URL | Depends on the client |

The app shows the exact, current instructions per client, with sources, in onboarding and in **AI Control → Clients and tokens**. Client capabilities change often. Check the linked documentation if something does not match.

**Public URL for local development.** `npm run tunnel` runs `ngrok http ${APP_PORT:-3000}`. While it runs, the connect instructions use the public URL. Note that ngrok's local inspector (`http://127.0.0.1:4040`) records full request URLs, including any token URL.

### Routines: one hourly task per AI

Routines live in the factory. Each AI client gets one scheduled task that runs every hour with the same runner prompt (copy it from **AI Control → Routine setup**):

1. `check_in` lists the AI's own open runs, the routines due now with their last runs, and what comes next. No run id needed.
2. `start_run` claims a due routine. One scheduled run per routine can be open. GitHub events use separate claims by pull request.
3. `set_run_status` reports `working` (with the current step), `blocked` (with what is missing and who can unblock it) or `waiting_approval`. A blocked run notifies the founder.
4. `finish_run` closes the run with an outcome (`done`, `skipped`, `failed`, `partial`) and a note for the next run. The factory computes the next due time from the routine's schedule text in the company time zone (`src/lib/cadence.ts`).

A claim lasts the routine's `max_minutes` (45 by default) and every status update or allowed tool call renews it. A run with no activity past its claim is marked abandoned and the routine is due again. Failed or partial runs are retried within the hour, up to twice in a row. Routines still set up as their own scheduled tasks keep working.

Any connected AI can also manage routines, with or without a run: `list_routines` and `get_routine` read them, and `propose_routine`, `propose_routine_change` and `propose_routine_removal` file an approval that carries the exact change. Nothing changes until the founder approves it in the Approval Center; approving applies that change (removing a built-in routine returns it to the template library). Company setup cannot be changed this way.

### Consolidated business routines

In a business or external organization's workspace, open **Business routine → Set up checks**. Save the schedule and instructions for each check in the signed-in Factory. Use one or more recurring schedule strings in `schedules`, or an exact ISO timestamp with an offset in `onceAt` for a one-time reminder. Give each check a stable `id`, a `name`, and `instructions`. Optional `source` records where the schedule came from, `enabled: false` preserves a paused check, and `signals` requests read-only data for this business (`engineering`, `mentionmoth`, `blabadoo` or `prlane`).

Use the hourly runner prompt from AI Control. The assigned account needs a recent check-in before activation. An optional `routine_ids` filter scopes a check-in to an initial rollout. Call `start_run` with `from_runner: true` and pass one `check_results` item per due check to `finish_run`. The factory saves completed findings privately and retries blocked checks independently. Saving reuses the existing routine ID and history. **Restore standalone review** switches the original review back to direct scheduling.

### Business goals

In the business overview, create a draft under **Business goal**. Set a metric, target, deadline, evidence sources and an enabled recurring check from that business's routine. Enter a baseline and later measurements when you have source evidence. Factory labels these as founder-recorded and keeps missing measurements blank. For Brotsky, LLC and MentionMoth, the pilot presets fill in an editable offer, target and 30-day deadline.

Activate the draft when the assigned account has checked in and the linked check is ready. Only that check receives the active goal and its previous cycle. Each completed cycle records the previous action's assessment, one next action and, when authorized, a private draft. Founder approvals still use the existing approval queue. Goals stop appearing on runner claims when paused, past their deadline or at their recorded target. Source links point to the evidence the founder or runner should consult.

After running migrations on a disposable local database, use `node --conditions=react-server --import tsx scripts/business-goal-smoke.ts` to exercise draft and pause controls and verify that two MCP runner claims carry work forward.

### GitHub-triggered routines

Keep native event subscriptions during migration. For each `r-pr` event pass `pr_event` to `start_run` with `repository`, `number`, the full `head_sha`, and `kind` (`check`, `pull_request` or `review`). Include a stable `event_id` when available so retries of a completed delivery stop. Independent PRs can be processed concurrently. A conflicting claim for the same PR returns stop, and the event source can retry after the existing claim closes. A declined claim never authorizes use of another PR's run.

In **AI Control → Routine setup**, compare **Verified trigger** and its result against the provider's run history. A setup flag is an operator acknowledgment. Verify equivalent trigger, timing, and output coverage before pausing the source schedules. Keep event subscriptions active until their Factory event path is verified.

### What the MCP enforces

- `start_run` returns `stop` or `go`. A `go` comes with a run id and the exact tools that run may use. Every other tool call except `check_in` needs that run id.
- Calls are refused when the run is closed or belongs to another client, the tool is not on the routine's list, the autonomy level is too low, the client is read-only, or emergency stop is on.
- Revenue, customers and paid conversions are never writable. Stage moves pass the same gate as the UI. Costs are labeled `actual` or `estimate`.
- There is no approve tool. Requests land in the Approval Center for the founder.
- Every call, allowed or refused, is appended to `audit_log`. A database trigger blocks updates and deletes on that table.

`npm run mcp:smoke` exercises all of this against a running app and cleans up after itself.

## Prompt this spot

Admins can press ⌘/Ctrl + Shift + P (or click the launcher in the corner) to open [Prompt this spot](https://www.npmjs.com/package/@brotskyllc/prompt-this-spot). Click the parts of the page you want changed, describe the change, and copy the prompt or send it straight to Claude Code. The prompt names this repository, the page and each element you picked.

Screenshots of each pick are stored in a Vercel Blob store through `/api/prompt-this-spot/screenshot`. Connect one to the Vercel project (it sets `BLOB_READ_WRITE_TOKEN`). Without it, untick "Capture screenshots" in the drawer and prompts carry DOM detail only.

## Deploy

The app runs on Vercel with a Neon Postgres database. `vercel.json` sets the build command for production and previews.

1. **Project.** Create a Vercel project and link it: `vercel link`. You can connect the GitHub repository for automatic deploys or deploy from the CLI with `vercel deploy --prod`.
2. **Database.** Add Neon from the Vercel Marketplace (Storage → Neon, or `vercel integration add neon`). This sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED`. On Vercel the app keeps a small pool and turns prepared statements off, so the pooled URL works.
3. **Migrations.** Enable Vercel system environment variables. After compiling a production build, Vercel runs `npm run db:migrate` with Production's `DATABASE_URL_UNPOOLED`. A migration failure fails the build and blocks the release. Preview builds skip the migration. The **Database release** GitHub Actions workflow runs the same build command against a disposable Postgres database. Keep production migrations compatible with the live version until the new build takes over. A new database starts empty and opens on onboarding. Never run `db:reset` or `db:seed:demo` against it.
4. **Sign-in.** Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to the project (`vercel env add`). Preview deployments can use a Clerk development instance. For a custom domain, create a Clerk **production** instance, add the DNS records it lists under **Domains** (a `clerk.` CNAME for the sign-in API, plus `accounts.` and the email records), and use its `pk_live_`/`sk_live_` keys in Production. Turn on **Restricted** sign-up mode in that instance too. Without the keys every page answers `503`. `FACTORY_AUTH=off` is ignored on Vercel.
5. **Domain.** `vercel domains add <your domain> <project>` prints the record to create. With Cloudflare, set the CNAME to **DNS only** so Vercel can issue the certificate.
6. **Live updates (optional).** Open pages update within a moment when any row changes, through [Neon Realtime](https://neon.com/docs/realtime/overview) (public beta). It needs Postgres 18 in a supported region (such as AWS us-east-1), with no IP Allow or Private Networking. In the Neon Console open the database, then **Realtime → Enable Realtime**. Enabling turns on logical replication for the whole project and restarts its computes once. Add the endpoint URL as `NEON_REALTIME_URL` and the copied secret as `NEON_REALTIME_SECRET` (`vercel env add`), then redeploy. Without them, pages poll every 3 seconds instead.

The MCP endpoint is then `https://<your domain>/api/mcp`, and the connect instructions use that address automatically. MCP requests are capped at 60 seconds. Open tabs drive `/api/tick`, so no cron job or background worker is needed.

How live updates work: every committed change to a factory table moves `settings.version` through a database trigger (`drizzle/0013_realtime_change_feed.sql`), including changes made outside the app. Each open page holds one Neon Realtime live query on that counter and refreshes its data when it moves. The browser receives only the Realtime URL and a short-lived sealed query for that one read-only query. The secret stays on the server, and `/api/realtime` renews the sealed query for signed-in users. While the live query is connected, `/api/tick` polling slows to every 30 seconds, except while simulated runs are in progress.

## What is real and what is simulated

Real and persisted: your edits and decisions, accepted records, approvals and policies, stage moves and the stage gate, budgets, routines, templates, client tokens, knowledge entries, notifications, the MCP server and the audit log.

Not real, and labeled in the UI:

- **Integrations** (Stripe, GitHub, Vercel and others) are not connected. No credentials are stored, and nothing is purchased, posted, emailed or deployed.
- **Revenue and customers** are *Unverified* until a billing source is connected, which does not exist yet.
- **Playbook execution and launch workflows** run only as simulations in demo mode.
- **Demo data**: the fictional portfolio, its walkthrough, scenario projections, agent stats, history charts and plan prices.
- **The Assistant panel** gives scripted answers. It makes no model calls.
- **"Connected"** means a client has a valid token and has called in. The app cannot see a client's own configuration.

## How it works

- Each page is a server route that loads a snapshot of the database; the views are client components.
- Every change goes through a server action into one engine (`src/server/engine.ts`, plus `setup.ts` and `manual.ts`) inside a transaction.
- Open tabs call `POST /api/tick` while visible. It advances simulated runs and refreshes the page when anything changed, including changes an AI client made.
- Every record carries its provenance: entered by the founder, created by a client in a given run, or demo data, and whether it is pending or accepted.

```
src/app/(app)/…        one folder per page
src/app/onboarding     onboarding (no app shell)
src/app/actions.ts     server actions
src/app/api/mcp        MCP endpoint (header token), /t/[token] (token in URL)
src/server/            engine, setup, manual entry, MCP tools, snapshot
src/data/clients.ts    per-client capabilities with sources
src/views/             page views
src/db/                schema, reference data, demo data
drizzle/               SQL migrations
scripts/               migrate, reset, demo seed, MCP smoke test
```

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Brotsky, LLC
