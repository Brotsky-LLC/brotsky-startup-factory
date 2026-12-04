/**
 * Focused adapter tests. No network: every provider is answered by a mocked fetch. The MCP providers
 * (PRLane through TaskVoice, MentionMoth) are answered by a real in-process MCP server over the SDK's
 * web-standard Streamable HTTP transport, the same transport those products use.
 *
 * Run: npm test
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { z } from 'zod'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { readConfig, type BusinessConfig } from './config'
import { buildEngineeringOverview } from './engineering'
import type { Ctx, FetchLike } from './http'
import { buildOverview } from './overview'
import { blabadoo } from './providers/blabadoo'
import { clearGithubPublicCache, github } from './providers/github'
import { mentionmoth } from './providers/mentionmoth'
import { neon } from './providers/neon'
import { prlane } from './providers/prlane'
import { stripe } from './providers/stripe'
import { vercel } from './providers/vercel'

const NOW = new Date('2026-12-04T12:00:00Z')
const TOKENS = {
  SF_GITHUB_TOKEN: 'ghp_testtoken_github_0000000000',
  SF_VERCEL_TOKEN: 'vercel_test_token_0000',
  SF_NEON_API_KEY: 'neon_test_key_0000',
  SF_STRIPE_KEY: 'rk_live_testkey000000000000',
  SF_MENTIONMOTH_TOKEN: 'mm_mcp_' + 'a'.repeat(43),
  SF_BLABADOO_API_KEY: 'bbd_testkey0000',
  SF_PRLANE_TOKEN: 'tvmcp_testtoken0000000000000',
}

type Route = (url: URL, init: RequestInit) => Response | Promise<Response>
function fakeFetch(route: Route) {
  const calls: { url: string; init: RequestInit }[] = []
  const f: FetchLike = async (input, init) => { calls.push({ url: input, init }); return route(new URL(input), init) }
  return { f, calls }
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const ctx = (f: FetchLike, env: Record<string, string | undefined> = TOKENS): Ctx => ({ fetch: f, env, now: () => NOW, timeoutMs: 1000 })
const biz = (p: Partial<BusinessConfig>): BusinessConfig => ({ key: 'acme', name: 'Acme', ...p })
const noLeak = (r: unknown) => { for (const v of Object.values(TOKENS)) assert.ok(!JSON.stringify(r).includes(v), 'result must not contain a credential') }

/** A stateless MCP server per request, like MentionMoth and TaskVoice. */
function mcpFetch(register: (s: McpServer) => void, opts: { status?: number; onRequest?: (req: Request) => void } = {}) {
  return fakeFetch(async (url, init) => {
    const req = new Request(url, init)
    opts.onRequest?.(req)
    if (opts.status) return new Response('nope', { status: opts.status })
    if (req.method !== 'POST') return new Response(null, { status: 405 })
    const server = new McpServer({ name: 'fake', version: '1.0.0' })
    register(server)
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
    await server.connect(transport)
    return transport.handleRequest(req)
  })
}
const text = (o: unknown, isError = false) => ({ isError, content: [{ type: 'text' as const, text: typeof o === 'string' ? o : JSON.stringify(o) }] })

/* ------------------------------------ config ------------------------------------ */
test('config: rejects bad JSON, foreign credential names, shared workspaces and double-counted Stripe accounts', () => {
  assert.deepEqual(readConfig({}), { config: null, errors: [] })
  assert.match(readConfig({ SF_PORTFOLIO_INTEGRATIONS: '{' }).errors[0], /not valid JSON/)
  const foreign = readConfig({ SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({ businesses: [{ key: 'a', name: 'A', github: { repos: ['o/r'], credential: 'DATABASE_URL' } }] }) })
  assert.equal(foreign.config, null)
  assert.match(foreign.errors[0], /SF_\* environment variable/)
  const ws = { org: 'brotsky', workspace: 'main' }
  assert.match(readConfig({ SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({ businesses: [{ key: 'a', name: 'A', prlane: ws }, { key: 'b', name: 'B', prlane: ws }] }) }).errors[0], /one workspace to one business/)
  assert.match(readConfig({ SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({ businesses: [{ key: 'a', name: 'A', stripe: {} }, { key: 'b', name: 'B', stripe: {} }] }) }).errors[0], /count its balance twice/)
  assert.match(readConfig({ SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({ businesses: [{ key: 'a', name: 'A', prlane: { ...ws, timeZone: 'Mars/Base' } }] }) }).errors[0], /IANA/)
})

/* -------------------------------- missing credentials -------------------------------- */
test('missing credentials: every credentialed adapter says what to set and calls nothing', async () => {
  const { f, calls } = fakeFetch(() => { throw new Error('must not be called') })
  const b = biz({
    github: { repos: ['o/r'] }, vercel: { projects: [{ project: 'p' }] }, neon: { projects: ['proj-1'] }, stripe: {},
    mentionmoth: { projects: ['prj_Ab3dE9xK'] }, blabadoo: { brands: ['brand1'] }, prlane: { org: 'brotsky', workspace: 'main' },
  })
  for (const a of [vercel, neon, stripe, mentionmoth, blabadoo, prlane]) {
    const r = await a(b, ctx(f, {}))
    assert.equal(r.status, 'credential', r.provider)
    assert.match(r.nextStep ?? '', /SF_[A-Z_]+/, r.provider)
  }
  assert.equal(calls.length, 0)
})

/* ------------------------------------ GitHub ------------------------------------ */
test('github: counts open PRs, flags failing default-branch checks, sends only the bearer to api.github.com', async () => {
  const { f, calls } = fakeFetch((u) => {
    if (u.pathname === '/repos/o/r') return json({ html_url: 'https://github.com/o/r', default_branch: 'main', archived: false, pushed_at: '2026-12-04T10:00:00Z' })
    if (u.pathname === '/repos/o/r/pulls') return json([{ draft: true, updated_at: '2026-12-03T00:00:00Z' }, { draft: false, updated_at: '2026-10-01T00:00:00Z' }])
    if (u.pathname === '/repos/o/r/commits/main/check-runs') return json({ total_count: 2, check_runs: [{ status: 'completed', conclusion: 'success' }, { status: 'completed', conclusion: 'failure' }] })
    return json({ message: 'Not Found' }, 404)
  })
  const r = await github(biz({ github: { repos: ['o/r'] } }), ctx(f))
  assert.equal(r.status, 'attention')
  assert.match(r.headline, /^2 open PRs \(1 idle\) · 1 repo failing checks$/)
  assert.equal(r.sourceAt, '2026-12-04T10:00:00Z')
  assert.equal(r.link, 'https://github.com/o/r/pulls')
  assert.ok(calls.every((c) => c.url.startsWith('https://api.github.com/') && c.init.redirect === 'manual'))
  noLeak(r)
})

test('github: a rejected token and a timeout are reported truthfully', async () => {
  const rejected = await github(biz({ github: { repos: ['o/r'] } }), ctx(fakeFetch(() => json({ message: 'Bad credentials' }, 401)).f))
  assert.equal(rejected.status, 'credential')
  assert.doesNotMatch(JSON.stringify(rejected), /Bad credentials/, 'upstream error text is never exposed')
  const slow = await github(biz({ github: { repos: ['o/r'] } }), ctx(fakeFetch(() => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }) }).f))
  assert.equal(slow.status, 'offline')
  assert.match(slow.headline, /did not answer in time/)
})

test('github without a token: reads verified public repos anonymously and never uses a developer token', async () => {
  clearGithubPublicCache()
  const { f, calls } = fakeFetch((u) => {
    if (u.pathname === '/repos/Brotsky-LLC/mentionmoth') return json({ html_url: 'https://github.com/Brotsky-LLC/mentionmoth', default_branch: 'main', archived: false, pushed_at: '2026-12-02T20:01:20Z', private: false, visibility: 'public' })
    if (u.pathname.endsWith('/pulls')) return json([])
    if (u.pathname.endsWith('/check-runs')) return json({ total_count: 1, check_runs: [{ status: 'completed', conclusion: 'success' }] })
    return json({ message: 'Not Found' }, 404)
  })
  // A developer or CI token in the environment must be ignored: only SF_GITHUB_TOKEN is ever read.
  const env = { GITHUB_TOKEN: 'ghs_developer_session', GH_TOKEN: 'gho_developer_session' }
  const b = biz({ github: { repos: ['Brotsky-LLC/mentionmoth'] } })
  const r = await github(b, ctx(f, env))
  assert.equal(r.status, 'ok')
  assert.equal(r.headline, '0 open PRs · default branch checks passing')
  assert.ok(r.details.some((d) => /Public read without a token/.test(d)))
  assert.equal(calls.length, 3)
  assert.ok(calls.every((c) => c.url.startsWith('https://api.github.com/repos/') && (c.init.method ?? 'GET') === 'GET' && !('Authorization' in (c.init.headers as Record<string, string>))))
  // Reused for 10 minutes: no further requests.
  await github(b, ctx(f, env))
  assert.equal(calls.length, 3)
  assert.ok(!JSON.stringify(r).includes('developer_session'))
})

test('github without a token: missing or private repositories are unavailable; exhausted rate limit is offline', async () => {
  clearGithubPublicCache()
  const missing = await github(biz({ github: { repos: ['Brotsky-LLC/nope'] } }), ctx(fakeFetch(() => json({ message: 'Not Found' }, 404)).f, {}))
  assert.equal(missing.status, 'unavailable')
  assert.equal(missing.headline, 'Repository missing or private')
  const priv = fakeFetch(() => json({ html_url: 'x', default_branch: 'main', archived: false, pushed_at: null, private: true }))
  const p = await github(biz({ github: { repos: ['Brotsky-LLC/secret'] } }), ctx(priv.f, {}))
  assert.equal(p.status, 'unavailable')
  assert.equal(priv.calls.length, 1, 'nothing more is read from a repository that is not public')
  const refused = await github(biz({ github: { repos: ['Brotsky-LLC/refused'] } }), ctx(fakeFetch(() => json({ message: 'Forbidden' }, 403, { 'x-ratelimit-remaining': '42' })).f, {}))
  assert.equal(refused.status, 'unavailable')
  assert.doesNotMatch(refused.headline + refused.details.join(' '), /[Cc]redential lacks/)
  const limited = await github(biz({ github: { repos: ['Brotsky-LLC/busy'] } }), ctx(fakeFetch(() => json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' })).f, {}))
  assert.equal(limited.status, 'offline')
  assert.match(limited.headline, /rate limit/)
})

test('github: an empty check-run list is "no checks reported", never passing, alone or mixed across repos', async () => {
  clearGithubPublicCache()
  const runs: Record<string, unknown[]> = {
    'Brotsky-LLC/mentionmoth': [],
    'Brotsky-LLC/green': [{ status: 'completed', conclusion: 'success' }],
    'Brotsky-LLC/red': [{ status: 'completed', conclusion: 'failure' }],
  }
  const { f } = fakeFetch((u) => {
    const repo = u.pathname.split('/').slice(2, 4).join('/')
    if (u.pathname === `/repos/${repo}`) return json({ html_url: `https://github.com/${repo}`, default_branch: 'main', archived: false, pushed_at: '2026-12-02T20:01:20Z', private: false, visibility: 'public' })
    if (u.pathname.endsWith('/pulls')) return json([])
    if (u.pathname.endsWith('/check-runs')) return json({ total_count: runs[repo].length, check_runs: runs[repo] })
    return json({ message: 'Not Found' }, 404)
  })
  // The production case: one public repository whose default branch reports no check runs.
  const alone = await github(biz({ github: { repos: ['Brotsky-LLC/mentionmoth'] } }), ctx(f, {}))
  assert.equal(alone.headline, '0 open PRs · no checks reported')
  assert.doesNotMatch(alone.headline, /passing/)
  assert.equal(alone.status, 'attention')
  assert.ok(alone.details.some((d) => d.startsWith('Brotsky-LLC/mentionmoth:') && d.includes('no check runs reported')))
  assert.match(alone.nextStep ?? '', /No check runs are reported on the default branch of Brotsky-LLC\/mentionmoth/)

  // Verified passing stays ok.
  const green = await github(biz({ github: { repos: ['Brotsky-LLC/green'] } }), ctx(f, {}))
  assert.equal(green.headline, '0 open PRs · default branch checks passing')
  assert.equal(green.status, 'ok')

  // Mixed: passing in one, none in another is not "passing".
  const mixed = await github(biz({ github: { repos: ['Brotsky-LLC/green', 'Brotsky-LLC/mentionmoth'] } }), ctx(f, {}))
  assert.equal(mixed.headline, '0 open PRs · checks passing in 1 of 2 · no checks reported in 1 of 2')
  assert.equal(mixed.status, 'attention')

  // Failing still leads, and the unchecked repository is still named.
  const all = await github(biz({ github: { repos: ['Brotsky-LLC/green', 'Brotsky-LLC/mentionmoth', 'Brotsky-LLC/red'] } }), ctx(f, {}))
  assert.equal(all.headline, '0 open PRs · 1 repo failing checks · checks passing in 1 of 3 · no checks reported in 1 of 3')
  assert.equal(all.status, 'attention')
  assert.match(all.nextStep ?? '', /Brotsky-LLC\/red/)
})

/* ------------------------------------ Vercel ------------------------------------ */
test('vercel: latest production deployment, failed deploys need attention', async () => {
  let state = 'READY'
  const { f, calls } = fakeFetch((u) => {
    assert.equal(u.pathname, '/v7/deployments')
    return json({ deployments: [{ uid: 'dpl_1', url: 'acme-abc.vercel.app', readyState: state, created: Date.parse('2026-12-04T09:00:00Z'), inspectorUrl: 'https://vercel.com/t/acme/dpl_1', meta: { githubCommitSha: 'abcdef123456', githubCommitRef: 'main' } }] })
  })
  const ok = await vercel(biz({ vercel: { projects: [{ project: 'acme', teamId: 'team_abc' }] } }), ctx(f))
  assert.equal(ok.status, 'ok')
  assert.equal(ok.headline, 'Production ready')
  assert.equal(ok.sourceAt, '2026-12-04T09:00:00.000Z')
  const q = new URL(calls[0].url).searchParams
  assert.deepEqual([q.get('projectId'), q.get('target'), q.get('limit'), q.get('teamId')], ['acme', 'production', '1', 'team_abc'])
  state = 'ERROR'
  const bad = await vercel(biz({ vercel: { projects: [{ project: 'acme' }] } }), ctx(f))
  assert.equal(bad.status, 'attention')
  assert.match(bad.nextStep ?? '', /failed/)
})

/* ------------------------------------- Neon ------------------------------------- */
test('neon: compute health and failed operations for the mapped project only', async () => {
  const { f, calls } = fakeFetch((u) => {
    if (u.pathname.endsWith('/endpoints')) return json({ endpoints: [{ id: 'ep-1', type: 'read_write', current_state: 'idle', disabled: false, last_active: '2026-12-04T08:00:00Z', branch_id: 'br-1' }] })
    if (u.pathname.endsWith('/operations')) return json({ operations: [{ action: 'start_compute', status: 'failed', created_at: '2026-12-04T07:00:00Z' }] })
    return json({ project: { id: 'proj-1', name: 'acme', region_id: 'aws-us-east-2', pg_version: 17, updated_at: '2026-12-01T00:00:00Z' } })
  })
  const r = await neon(biz({ neon: { projects: ['proj-1'] } }), ctx(f))
  assert.equal(r.status, 'attention')
  assert.equal(r.headline, '1 compute · 0 active, 1 idle · 1 failed operation')
  assert.equal(r.sourceAt, '2026-12-04T08:00:00Z')
  assert.ok(calls.every((c) => c.url.startsWith('https://console.neon.tech/api/v2/projects/proj-1')))
})

/* ------------------------------------ Stripe ------------------------------------ */
const balance = (livemode: boolean) => json({ object: 'balance', livemode, available: [{ amount: 123456, currency: 'usd' }, { amount: 500, currency: 'jpy' }], pending: [{ amount: 1000, currency: 'usd' }] })

test('stripe: refuses full secret keys without using them', async () => {
  const { f, calls } = fakeFetch(() => balance(true))
  const r = await stripe(biz({ stripe: {} }), ctx(f, { SF_STRIPE_KEY: 'sk_live_000' }))
  assert.equal(r.status, 'credential')
  assert.match(r.headline, /not a restricted key/)
  assert.equal(calls.length, 0)
})

test('stripe: verified balance carries currency and the mode Stripe reports', async () => {
  const { f, calls } = fakeFetch((u) => (u.pathname === '/v1/balance' ? balance(true) : u.pathname === '/v1/account' ? json({ id: 'acct_123', object: 'account' }) : json({ object: 'list', has_more: true, data: new Array(100).fill({}) })))
  const r = await stripe(biz({ stripe: { account: 'acct_123' } }), ctx(f))
  assert.equal(r.stripe?.accountId, 'acct_123')
  assert.equal(r.status, 'ok')
  assert.equal(r.stripe?.mode, 'live')
  assert.deepEqual(r.stripe?.available, [{ currency: 'jpy', minor: 500 }, { currency: 'usd', minor: 123456 }])
  assert.match(r.headline, /^Live · ¥500 \+ \$1,234\.56 available · 100\+ active subscriptions$/)
  assert.equal((calls[0].init.headers as Record<string, string>)['Stripe-Account'], 'acct_123')
  noLeak(r)
})

test('stripe: a key/mode mismatch shows no balance', async () => {
  const r = await stripe(biz({ stripe: {} }), ctx(fakeFetch((u) => (u.pathname === '/v1/balance' ? balance(false) : json({ has_more: false, data: [] }))).f))
  assert.equal(r.status, 'invalid')
  assert.equal(r.stripe, undefined)
})

/* ---------------------------------- MentionMoth ---------------------------------- */
test('mentionmoth: reads visibility for granted projects over MCP', async () => {
  let auth: string | null = null
  const { f } = mcpFetch((s) => {
    s.registerTool('list_projects', { inputSchema: z.object({}).strict() }, async () => ({ structuredContent: { projects: [{ id: 'prj_Ab3dE9xK', name: 'Acme' }] }, content: [] }))
    s.registerTool('get_visibility_report', { inputSchema: z.object({ projectId: z.string() }) }, async () => ({
      structuredContent: { latest_observed_at: '2026-12-03T00:00:00.000Z', totals_by_web_mode: { enabled: { samples: 40, mentions: 10, brand_citations: 4, judged_samples: 20, recommendations: 5 }, disabled: { samples: 10, mentions: 0, brand_citations: 0, judged_samples: 0, recommendations: 0 } } },
      content: [],
    }))
  }, { onRequest: (req) => { auth = req.headers.get('authorization'); assert.equal(req.headers.get('origin'), null) } })
  const r = await mentionmoth(biz({ mentionmoth: { projects: ['prj_Ab3dE9xK'] } }), ctx(f))
  assert.equal(r.status, 'ok')
  assert.equal(r.headline, 'Mentioned in 20% of 50 answers (30 days)')
  assert.equal(r.sourceAt, '2026-12-03T00:00:00.000Z')
  assert.equal(auth, `Bearer ${TOKENS.SF_MENTIONMOTH_TOKEN}`)
  noLeak(r)
})

test('mentionmoth: a project outside the grant and a disabled endpoint are truthful states', async () => {
  const notGranted = await mentionmoth(biz({ mentionmoth: { projects: ['prj_Zz9zZ9zZ'] } }), ctx(mcpFetch((s) => {
    s.registerTool('list_projects', { inputSchema: z.object({}).strict() }, async () => ({ structuredContent: { projects: [{ id: 'prj_Ab3dE9xK', name: 'Other' }] }, content: [] }))
  }).f))
  assert.equal(notGranted.status, 'invalid')
  const disabled = await mentionmoth(biz({ mentionmoth: { projects: ['prj_Ab3dE9xK'] } }), ctx(mcpFetch(() => {}, { status: 404 }).f))
  assert.equal(disabled.status, 'unsupported')
})

/* ----------------------------------- Blabadoo ----------------------------------- */
test('blabadoo: draft, review, queue and failures for the mapped brand; respects brand restriction', async () => {
  const posts = [{ status: 'draft' }, { status: 'changes_requested' }, { status: 'in_review' }, { status: 'scheduled', scheduledAt: '2026-12-05T09:00:00Z' }, { status: 'published' }, { status: 'failed' }]
    .map((p, i) => ({ channel: 'linkedin', scheduledAt: null, updatedAt: `2026-12-0${i + 1}T00:00:00Z`, ...p }))
  let restricted: string | null = null
  const { f, calls } = fakeFetch((u) => {
    if (u.pathname === '/api/v1/me') return json({ data: { keyId: 'k', role: 'viewer', scopes: ['posts:read'], brandId: restricted } })
    return json({ data: posts, nextCursor: null })
  })
  const r = await blabadoo(biz({ blabadoo: { brands: ['brand1'] } }), ctx(f))
  assert.equal(r.status, 'attention')
  assert.equal(r.headline, '2 draft · 1 in review · 1 queued · 1 failed')
  assert.equal(r.sourceAt, '2026-12-06T00:00:00Z')
  assert.equal(new URL(calls[1].url).searchParams.get('brandId'), 'brand1')
  restricted = 'brand2'
  calls.length = 0
  const out = await blabadoo(biz({ blabadoo: { brands: ['brand1'] } }), ctx(f))
  assert.equal(out.status, 'invalid')
  assert.equal(calls.length, 1, 'only /me is called for a brand outside the key restriction')
})

/* ------------------------------------ PRLane ------------------------------------ */
const fleet = { source: 'taskvoice-cache', asOf: '2026-12-04T11:55:00.000Z', version: 'x', githubCalls: 0, countBasis: 'matching cached rows', inventoryCompleteness: 'unverified', agentAttribution: 'heuristic', unchanged: false, charts: [], aggregates: { mergedCount: 12, closedWithoutMerge: 2, prsCreatedLast24Hours: 3, avgHoursToMerge: 5, timeframeDays: 7 } }

test('prlane: calls get_fleet_metrics on the TaskVoice workspace route with timeframeDays 7', async () => {
  let args: unknown = null
  const urls: string[] = []
  const { f } = mcpFetch((s) => {
    s.registerTool('get_fleet_metrics', { inputSchema: z.object({ timeframeDays: z.number(), timeZone: z.string().optional(), repositoryIds: z.array(z.string()).optional() }).strict(), annotations: { readOnlyHint: true } }, async (a) => { args = a; return text(fleet) })
  }, { onRequest: (req) => { urls.push(req.url); assert.equal(req.headers.get('authorization'), `Bearer ${TOKENS.SF_PRLANE_TOKEN}`) } })
  const r = await prlane(biz({ prlane: { org: 'brotsky', workspace: 'main', timeZone: 'America/Los_Angeles' } }), ctx(f))
  assert.equal(r.status, 'ok')
  assert.equal(r.headline, '7d: 12 merged · 2 closed unmerged · 3 new in 24h')
  assert.equal(r.sourceAt, fleet.asOf)
  assert.deepEqual(args, { timeframeDays: 7, timeZone: 'America/Los_Angeles' })
  assert.ok(urls.every((u) => u === 'https://www.taskvoice.com/api/orgs/brotsky/workspaces/main/mcp'), 'machine route is on www.taskvoice.com, never prlane.com')
  assert.ok(r.details.some((d) => /Inventory completeness: unverified/.test(d)))
  noLeak(r)
})

test('prlane: denied, missing and scope_too_large are unavailable, never zero', async () => {
  const b = biz({ prlane: { org: 'brotsky', workspace: 'main' } })
  const tooLarge = await prlane(b, ctx(mcpFetch((s) => { s.registerTool('get_fleet_metrics', { inputSchema: z.object({ timeframeDays: z.number() }).passthrough() }, async () => text({ error: 'scope_too_large', narrowFilters: true, maxCandidates: 2000 }, true)) }).f))
  const denied = await prlane(b, ctx(mcpFetch((s) => { s.registerTool('get_fleet_metrics', { inputSchema: z.object({ timeframeDays: z.number() }).passthrough() }, async () => text('Fleet analytics unavailable or scope denied. This is not a zero-count result.', true)) }).f))
  const missing = await prlane(b, ctx(mcpFetch((s) => { s.registerTool('get_other', { inputSchema: z.object({}) }, async () => text({})) }).f))
  for (const r of [tooLarge, denied, missing]) {
    assert.equal(r.status, 'unavailable')
    assert.ok(!/\b0 merged\b/.test(r.headline))
  }
  assert.match(tooLarge.details[0], /scope_too_large/)
  const rejected = await prlane(b, ctx(mcpFetch(() => {}, { status: 401 }).f))
  assert.equal(rejected.status, 'credential')
})

test('prlane: a malformed payload is not shown as data', async () => {
  const r = await prlane(biz({ prlane: { org: 'brotsky', workspace: 'main' } }), ctx(mcpFetch((s) => { s.registerTool('get_fleet_metrics', { inputSchema: z.object({ timeframeDays: z.number() }).passthrough() }, async () => text({ ...fleet, source: 'somewhere-else' })) }).f))
  assert.equal(r.status, 'offline')
  assert.match(r.headline, /Unexpected/)
})

/* ---------------------------------- Engineering ---------------------------------- */
const engineeringPull = {
  id: 'open-pr-1', number: 22, title: 'Fix flaky check', repoFullName: 'o/r', repositoryId: 'repo-1', workspaceSlug: 'main',
  readiness: 'blocked', checkStatus: 'failure', checkStatusUpdatedAt: fleet.asOf,
  triage: { facts: { checks: { freshness: 'fresh', headBinding: 'unbound' } } },
  cost: { kind: 'estimated', currency: 'USD', coverage: 'observed', estimatedCents: 58.05, actualCents: 100 },
  url: 'https://untrusted.example/misleading',
}
const engineeringQueue = {
  source: fleet.source, asOf: fleet.asOf, totalCount: 15,
  metrics: { open: 15, ready: 3, waitingReview: 4, conflicts: 1, failedCI: 4, queued: 3 },
  rows: [engineeringPull],
}
const engineeringBusiness = biz({ businessId: 'studio', prlane: { org: 'acme', workspace: 'main', repositoryIds: ['repo-1'], timeZone: 'America/Los_Angeles' } })
const engineeringEnv = (businesses: BusinessConfig[], tokens: Record<string, string> = TOKENS) => ({
  ...tokens, SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({ businesses }),
})

test('engineering: reads one business scope and keeps Fleet counts, CI evidence and estimates separate', async () => {
  const observed: Record<string, unknown> = {}
  const { f, calls } = mcpFetch((s) => {
    s.registerTool('get_fleet_dashboard', { inputSchema: z.object({}).passthrough() }, async (args) => {
      observed.queue = args
      return text(engineeringQueue)
    })
    s.registerTool('get_fleet_metrics', { inputSchema: z.object({}).passthrough() }, async (args) => {
      observed.metrics = args
      return text({ ...fleet, aggregates: { ...fleet.aggregates, mergeAverageSample: { truncated: true } } })
    })
  })
  const other = { key: 'other', name: 'Other', prlane: { org: 'acme', workspace: 'other' } }
  const view = await buildEngineeringOverview(ctx(f, engineeringEnv([engineeringBusiness, other])), 'studio')
  assert.deepEqual(observed.queue, { repositoryIds: ['repo-1'], lifecycle: 'open', limit: 10, sort: 'risk', direction: 'desc' })
  assert.deepEqual(observed.metrics, { repositoryIds: ['repo-1'], timeframeDays: 7, timeZone: 'America/Los_Angeles' })
  assert.ok(calls.every(({ url, init }) => url === 'https://www.taskvoice.com/api/orgs/acme/workspaces/main/mcp' && init.redirect === 'manual'))
  assert.equal(view.businesses.length, 1)
  const prlane = view.businesses[0].prlane!
  assert.equal(prlane.fleetUrl, 'https://www.prlane.com/orgs/acme/workspaces/main/fleet?view=kanban')
  assert.equal(prlane.fleet?.metrics.open, 15)
  assert.equal(prlane.fleet?.pulls[0].url, 'https://github.com/o/r/pull/22')
  assert.equal(prlane.fleet?.pulls[0].checksCurrent, false)
  assert.equal(prlane.fleet?.pulls[0].estimateCents, 58.05)
  assert.deepEqual(prlane.throughput, { asOf: fleet.asOf, merged: 12, averageHours: 5, sampled: true })
  assert.doesNotMatch(JSON.stringify(view), /untrusted\.example|actualCents/)
  noLeak(view)
})

test('engineering: wrong workspace or repository is unavailable even when throughput returns', async () => {
  for (const row of [{ ...engineeringPull, workspaceSlug: 'other' }, { ...engineeringPull, repositoryId: 'repo-2' }]) {
    const { f } = mcpFetch((s) => {
      s.registerTool('get_fleet_dashboard', { inputSchema: z.object({}).passthrough() }, async () => text({ ...engineeringQueue, rows: [row] }))
      s.registerTool('get_fleet_metrics', { inputSchema: z.object({}).passthrough() }, async () => text(fleet))
    })
    const view = await buildEngineeringOverview(ctx(f, engineeringEnv([engineeringBusiness])))
    assert.equal(view.businesses[0].prlane?.fleet, null)
    assert.equal(view.businesses[0].prlane?.throughput?.merged, 12)
  }
})

test('engineering: an empty Fleet is distinct from refused metrics and requires no GitHub fallback', async () => {
  const zeroQueue = { ...engineeringQueue, totalCount: 0, rows: [], metrics: { open: 0, ready: 0, waitingReview: 0, conflicts: 0, failedCI: 0, queued: 0 } }
  const { f } = mcpFetch((s) => {
    s.registerTool('get_fleet_dashboard', { inputSchema: z.object({}).passthrough() }, async () => text(zeroQueue))
    s.registerTool('get_fleet_metrics', { inputSchema: z.object({}).passthrough() }, async () => text(TOKENS.SF_PRLANE_TOKEN, true))
  })
  const view = await buildEngineeringOverview(ctx(f, engineeringEnv([{ ...engineeringBusiness, github: { repos: ['o/r'] } }])))
  const { prlane, github } = view.businesses[0]
  assert.equal(prlane?.fleet?.metrics.open, 0)
  assert.deepEqual(prlane?.fleet?.pulls, [])
  assert.equal(prlane?.throughput, null)
  assert.equal(github, null)
  noLeak(view)
})

test('engineering: missing PRLane credential shows the GitHub repository summary without inventing Fleet counts', async () => {
  const { f, calls } = fakeFetch((url) => {
    if (url.pathname.endsWith('/pulls')) return json([])
    if (url.pathname.endsWith('/check-runs')) return json({ total_count: 0, check_runs: [] })
    return json({ html_url: 'https://github.com/o/r', default_branch: 'main', archived: false })
  })
  const view = await buildEngineeringOverview(ctx(f, engineeringEnv([{ ...engineeringBusiness, github: { repos: ['o/r'] } }], { SF_GITHUB_TOKEN: TOKENS.SF_GITHUB_TOKEN })))
  const { prlane, github } = view.businesses[0]
  assert.match(prlane?.problem ?? '', /Awaiting a Fleet read token/)
  assert.equal(prlane?.fleet, null)
  assert.equal(github?.headline, '0 open PRs · no checks reported')
  assert.ok(calls.every(({ url }) => url.startsWith('https://api.github.com/')))
  noLeak(view)
})

/* ----------------------------------- Overview ----------------------------------- */
test('overview: all seven providers appear even when nothing is mapped', async () => {
  const o = await buildOverview({ env: {}, fetch: () => { throw new Error('no calls') }, now: () => NOW })
  assert.equal(o.configured, false)
  assert.equal(o.results.length, 7)
  assert.ok(o.results.every((r) => r.status === 'unmapped'))
})

test('overview: external organizations stay out of the operating company totals; test mode is never totalled', async () => {
  const env = {
    SF_STRIPE_KEY: 'rk_live_opco', SF_STRIPE_KEY_EXT: 'rk_live_ext', SF_STRIPE_KEY_TEST: 'rk_test_t',
    SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({
      operatingCompany: 'Brotsky, LLC',
      businesses: [
        { key: 'a', name: 'A', stripe: {} },
        { key: 'b', name: 'B', stripe: { credential: 'SF_STRIPE_KEY_TEST' } },
        { key: 'c', name: 'C', organization: 'Client Co', stripe: { credential: 'SF_STRIPE_KEY_EXT' } },
      ],
    }),
  }
  const { f } = fakeFetch((u, init) => {
    const key = String((init.headers as Record<string, string>).Authorization)
    if (u.pathname === '/v1/subscriptions') return json({ has_more: false, data: [] })
    if (u.pathname === '/v1/account') return json({ id: key.endsWith('rk_live_ext') ? 'acct_ext' : key.endsWith('rk_test_t') ? 'acct_test' : 'acct_opco', object: 'account' })
    if (key.endsWith('rk_test_t')) return json({ object: 'balance', livemode: false, available: [{ amount: 999999, currency: 'usd' }], pending: [] })
    if (key.endsWith('rk_live_ext')) return json({ object: 'balance', livemode: true, available: [{ amount: 50000, currency: 'eur' }], pending: [] })
    return json({ object: 'balance', livemode: true, available: [{ amount: 10000, currency: 'usd' }], pending: [{ amount: 2500, currency: 'usd' }] })
  })
  const o = await buildOverview({ env, fetch: f, now: () => NOW })
  assert.deepEqual(o.billing.operating, [{ currency: 'usd', available: 10000, pending: 2500, accounts: 1 }])
  assert.deepEqual(o.billing.external, [{ organization: 'Client Co', totals: [{ currency: 'eur', available: 50000, pending: 0, accounts: 1 }] }])
  assert.equal(o.billing.testAccounts, 1)
  assert.equal(o.businesses.find((b) => b.key === 'c')?.external, true)
  assert.equal(o.results.filter((r) => r.status === 'unmapped').length, 6)
  for (const v of ['rk_live_opco', 'rk_live_ext', 'rk_test_t']) assert.ok(!JSON.stringify(o).includes(v))
})

test('overview: one Stripe account behind two credential names is never summed; unverified identities are not summed', async () => {
  const env = {
    SF_STRIPE_KEY: 'rk_live_alpha', SF_STRIPE_KEY_B: 'rk_live_bravo', SF_STRIPE_KEY_C: 'rk_live_charlie', SF_STRIPE_KEY_D: 'rk_live_delta',
    SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({
      operatingCompany: 'Brotsky, LLC',
      businesses: [
        { key: 'a', name: 'A', stripe: {} },
        { key: 'b', name: 'B', stripe: { credential: 'SF_STRIPE_KEY_B' } },
        { key: 'c', name: 'C', stripe: { credential: 'SF_STRIPE_KEY_C' } },
        { key: 'd', name: 'D', stripe: { credential: 'SF_STRIPE_KEY_D' } },
      ],
    }),
  }
  const { f } = fakeFetch((u, init) => {
    const key = String((init.headers as Record<string, string>).Authorization)
    if (u.pathname === '/v1/subscriptions') return json({ has_more: false, data: [] })
    if (u.pathname === '/v1/account') {
      // A and B are different variables for the same account; C cannot read its account; D is unique.
      if (key.endsWith('alpha') || key.endsWith('bravo')) return json({ id: 'acct_same', object: 'account' })
      if (key.endsWith('charlie')) return json({ error: { message: 'permission denied' } }, 403)
      return json({ id: 'acct_delta', object: 'account' })
    }
    return json({ object: 'balance', livemode: true, available: [{ amount: 10000, currency: 'usd' }], pending: [] })
  })
  const o = await buildOverview({ env, fetch: f, now: () => NOW })
  assert.deepEqual(o.billing.operating, [{ currency: 'usd', available: 10000, pending: 0, accounts: 1 }], 'only D is totalled')
  assert.deepEqual(o.billing.untotalled.sort((x, y) => x.businessKey.localeCompare(y.businessKey)), [
    { businessKey: 'a', reason: 'duplicate_account' }, { businessKey: 'b', reason: 'duplicate_account' }, { businessKey: 'c', reason: 'unverified_identity' },
  ])
  const row = (k: string) => o.results.find((r) => r.provider === 'stripe' && r.businessKey === k)!
  assert.equal(row('a').status, 'attention')
  assert.equal(row('c').stripe?.accountId, null)
  assert.equal(row('c').stripe?.available[0].minor, 10000, 'an unverified balance is still shown on its own row')
})

test('overview: upstream error bodies that echo credentials never reach the exposed overview', async () => {
  const secrets = { ...TOKENS, SF_STRIPE_KEY: 'rk_live_echoedsecret0000000000' }
  const echo = (req: Request) => `Unauthorized: got "${req.headers.get('authorization')}" for ${req.url}; token=${Object.values(secrets).join(',')}`
  const { f: mcp } = mcpFetch((s) => {
    s.registerTool('list_projects', { inputSchema: z.object({}).strict() }, async () => text(`denied for ${secrets.SF_MENTIONMOTH_TOKEN}`, true))
    s.registerTool('get_fleet_metrics', { inputSchema: z.object({ timeframeDays: z.number() }).passthrough() }, async () => text({ error: `scope denied for ${secrets.SF_PRLANE_TOKEN}` }, true))
  })
  const fetchAll: FetchLike = async (url, init) => {
    const u = new URL(url)
    if (u.hostname === 'app.mentionmoth.com' || u.hostname === 'www.taskvoice.com') return mcp(url, init)
    const req = new Request(url, init)
    // Every REST provider answers with an error that echoes the Authorization header and the secrets.
    return json({ message: echo(req), error: { message: echo(req) } }, u.hostname === 'api.stripe.com' ? 401 : u.hostname === 'console.neon.tech' ? 500 : 403)
  }
  const env = {
    ...secrets,
    SF_PORTFOLIO_INTEGRATIONS: JSON.stringify({ businesses: [{
      key: 'x', name: 'X', github: { repos: ['o/r'] }, vercel: { projects: [{ project: 'p' }] }, neon: { projects: ['proj-1'] }, stripe: {},
      mentionmoth: { projects: ['prj_Ab3dE9xK'] }, blabadoo: { brands: ['b1'] }, prlane: { org: 'brotsky', workspace: 'main' },
    }] }),
  }
  const o = await buildOverview({ env, fetch: fetchAll, now: () => NOW })
  const exposed = JSON.stringify(o)
  for (const v of Object.values(secrets)) {
    assert.ok(!exposed.includes(v), 'no full secret')
    assert.ok(!exposed.includes(v.slice(-12)), 'no secret fragment')
  }
  assert.ok(!/Unauthorized: got|token=|Bearer /.test(exposed), 'no upstream error text')
  assert.equal(o.results.length, 7)
  assert.ok(o.results.every((r) => r.status !== 'ok'))
})
