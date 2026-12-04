# Portfolio integrations (read-only)

The Integrations page shows one live, read-only view of seven priority providers across every
business: **PRLane, MentionMoth, Blabadoo, Stripe, Neon, Vercel and GitHub**. Providers are read on
the server. Credentials never reach the browser, are never logged and are never part of a result.
Nothing on the page can change a provider.

## What each adapter reads

| Provider | Contract | Reads | Summary shown |
| --- | --- | --- | --- |
| PRLane | TaskVoice workspace MCP, `POST https://www.taskvoice.com/api/orgs/{org}/workspaces/{workspace}/mcp`, `Bearer tvmcp_…` | `get_fleet_metrics {timeframeDays: 7}` (read-only, cache only, no GitHub calls) | merged, closed without merge, created in 24 h; cache `asOf`; inventory completeness as reported (unverified) |
| MentionMoth | MentionMoth MCP, `POST https://app.mentionmoth.com/api/mcp`, `Bearer mm_mcp_…` | `list_projects`, `get_visibility_report` (30 days) | mention rate, samples, latest observed answer (run status is not part of the contract) |
| Blabadoo | API v1, `Bearer bbd_…` with `posts:read` | `GET /api/v1/me`, `GET /api/v1/posts?brandId=…&limit=100` | drafts, in review, queued, failed; newest post update |
| Stripe | `GET /v1/balance`, `GET /v1/subscriptions?status=active&limit=100`, `GET /v1/account` | restricted key only (`rk_live_…` / `rk_test_…`); full secret keys are refused unused | balance per currency, live or test as Stripe reports it, the account id Stripe confirms, active subscriptions |
| Neon | API v2: project, endpoints, last 10 operations | per mapped project id | computes active/idle, failed operations, last compute activity |
| Vercel | `GET /v7/deployments?projectId&target=production&limit=1` | per mapped project | latest production deployment state and time |
| GitHub | REST GETs on api.github.com only: repo, open pulls (one page of 100), check runs on the default branch | per mapped repository; with no token, only repositories GitHub reports as public (results reused 10 min to respect the 60/hour anonymous limit) | open PRs, idle PRs, default-branch checks |

States are truthful: **Healthy**, **Needs attention**, **Offline** (timeout, network, 5xx, 429),
**Unavailable** (the provider declined to produce figures: scope denied, tool missing,
`scope_too_large`; never a zero), **Credential needed**, **Not supported** (endpoint not enabled),
**Mapping error** and **Not mapped**. Every state that is not healthy carries a next step.

Bounds: 6 s per request, 15 s per mapping, 6 mappings at a time, responses over 2 MB refused,
redirects never followed (a credential is never replayed to another host), results cached 60 s per
server instance, manual refresh at most every 15 s.

## Configuration

Everything is server-side environment configuration. No database schema is involved.

`SF_PORTFOLIO_INTEGRATIONS` is a JSON mapping. Nothing is discovered: a business only sees what is
listed for it.

```json
{
  "operatingCompany": "Brotsky, LLC",
  "businesses": [
    {
      "key": "mentionmoth",
      "name": "MentionMoth",
      "businessId": "<Startup Factory business id, optional>",
      "github": { "repos": ["Brotsky-LLC/mentionmoth"] },
      "vercel": { "projects": [{ "project": "mentionmoth", "teamId": "team_…" }] },
      "neon": { "projects": ["<neon project id>"] },
      "stripe": { "credential": "SF_STRIPE_KEY_MENTIONMOTH" },
      "mentionmoth": { "projects": ["prj_…"] },
      "prlane": { "org": "<org alias>", "workspace": "<workspace slug>", "timeZone": "America/Los_Angeles" }
    },
    {
      "key": "client-site",
      "name": "Client site",
      "organization": "Client Co",
      "github": { "repos": ["client-co/site"], "credential": "SF_GITHUB_TOKEN_CLIENT" }
    }
  ]
}
```

- `organization` defaults to `operatingCompany`. Any other organization is **external**: its Stripe
  balances are listed separately and never added to the operating company's totals. Test-mode
  balances are never totalled. Currencies are never converted.
- One PRLane workspace maps to exactly one business; one Stripe account to one business.
- Stripe totals only include live balances whose account id Stripe itself returned (`GET /v1/account`)
  and that appear once across the whole portfolio. Different credential variables can point at the
  same account, so an account seen twice is shown on each row, flagged, and left out of every total.
  A balance whose identity cannot be confirmed is shown on its row only.
- Failures expose only a status class and HTTP status. Upstream error text is never shown or kept,
  because an error body can echo a header, the request or a credential.
- Each provider block may name its own credential variable with `credential`. Only `SF_*` names are
  accepted, so a mapping can never read `DATABASE_URL` or other app secrets.

Default credential variables (each optional; a missing one shows **Credential needed** with the
next step):

| Variable | What to put there |
| --- | --- |
| `SF_GITHUB_TOKEN` | Optional. Without it, public repositories are read anonymously and missing or private ones show **Unavailable**. With it: a fine-grained token, read-only Metadata, Pull requests and Checks, limited to the mapped repos. `GITHUB_TOKEN`/`GH_TOKEN` are never read. |
| `SF_VERCEL_TOKEN` | Token scoped to the team that owns the mapped projects |
| `SF_NEON_API_KEY` | API key for the organization owning the mapped projects |
| `SF_STRIPE_KEY` | Restricted key with read access to Balance, Subscriptions and Account details only |
| `SF_MENTIONMOTH_TOKEN` | MentionMoth MCP read token granted only to the mapped projects |
| `SF_BLABADOO_API_KEY` | Viewer key with `posts:read`, optionally restricted to the brand |
| `SF_PRLANE_TOKEN` | TaskVoice workspace MCP token (`tvmcp_…`) for the mapped workspace |

Use credentials created for Startup Factory. Do not reuse or widen the credentials of other apps or
connectors (for example an AI client's PRLane connector): those stay separate.

## Engineering and PRLane

Engineering uses the same business mappings and per-workspace credentials as Integrations. Map
`prlane.org` and `prlane.workspace`, and set `businessId` to enable links from a specific Startup
Factory business or external workspace. Set `prlane.credential` on each mapping that uses a separate
workspace token. The token needs Fleet read access for that workspace.

The Engineering page reads `get_fleet_dashboard` for cached open PRs and their CI evidence and
`get_fleet_metrics` for seven-day throughput. It shows the 10 highest-risk open PRs per workspace and
links to the workspace's full Fleet in PRLane. CI estimates come from the observed GitHub Actions job
ledger when available. GitHub repository summaries are shown when the matching PRLane queue is
unavailable. Default-branch checks are labeled separately from PR-level CI. An unavailable source
stays unknown. Updates, approvals and merges are handled in PRLane.

## Tests

`npm test` runs the adapter tests with mocked transports (no network). PRLane and MentionMoth are
tested against an in-process MCP server over the SDK's Streamable HTTP transport.
