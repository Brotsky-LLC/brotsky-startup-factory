import 'server-only'
import { credential, type BusinessConfig } from '../config'
import { failureState, getJson, plural, pool, result, type Ctx, type HttpResult } from '../http'
import type { IntegrationResult } from '../types'

/**
 * GitHub REST API (https://docs.github.com/en/rest), read-only, fixed GET endpoints on api.github.com:
 * - GET /repos/{owner}/{repo}                                  visibility, default branch, archived, pushed_at
 * - GET /repos/{owner}/{repo}/pulls?state=open&per_page=100    open pull requests (one page)
 * - GET /repos/{owner}/{repo}/commits/{branch}/check-runs      check runs on the default branch head
 *
 * Two modes:
 * - With SF_GITHUB_TOKEN (or the mapping's own SF_* credential): a fine-grained read-only token
 *   (Metadata, Pull requests, Checks) limited to the mapped repositories. Private repos work.
 * - Without one: anonymous reads of repositories GitHub confirms are public. Anonymous requests share
 *   GitHub's 60-per-hour limit per server IP, so each repository's result is reused for 10 minutes.
 *   A missing or private repository is reported unavailable. No other token (GITHUB_TOKEN, GH_TOKEN,
 *   a developer session) is ever read.
 * Three requests per repository, at most ten repositories per business.
 */
const API = 'https://api.github.com'
const FAILING = new Set(['failure', 'timed_out', 'action_required', 'startup_failure'])
const STALE_DAYS = 14
export const PUBLIC_CACHE_MS = 10 * 60_000

interface Repo { html_url: string; default_branch: string; archived: boolean; pushed_at: string | null; private: boolean; visibility?: string }
interface Pull { draft?: boolean; updated_at: string }
interface CheckRuns { total_count: number; check_runs: { status: string; conclusion: string | null }[] }

interface RepoHealth { repo: string; ok: true; url: string; open: number; more: boolean; drafts: number; stale: number; checks: 'passing' | 'failing' | 'pending' | 'none' | 'unreadable'; failing: number; archived: boolean; pushedAt: string | null; readAt: string }
type RepoOutcome = RepoHealth | { repo: string; ok: false; failure: Extract<HttpResult<unknown>, { ok: false }>; notPublic?: boolean }

/** Anonymous results per repository (successes only), so page loads do not exhaust the shared limit. */
const publicCache = new Map<string, { at: number; value: RepoHealth }>()
export const clearGithubPublicCache = () => publicCache.clear()

async function readRepo(ctx: Ctx, token: string | null, repo: string): Promise<RepoOutcome> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'startup-factory-integrations' }
  if (token) headers.Authorization = `Bearer ${token}`
  const info = await getJson<Repo>(ctx, `${API}/repos/${repo}`, { headers })
  // Anonymous 401/403/404 (other than an exhausted rate limit) means GitHub will not show it publicly.
  if (!info.ok) return { repo, ok: false, failure: info, notPublic: !token && (info.failure === 'not_found' || info.failure === 'forbidden' || info.failure === 'unauthorized') }
  // Without a token only repositories GitHub reports as public are shown.
  if (!token && (info.data.private !== false || (info.data.visibility && info.data.visibility !== 'public'))) return { repo, ok: false, failure: { ok: false, failure: 'not_found', status: 200 }, notPublic: true }
  const [pulls, checks] = await Promise.all([
    getJson<Pull[]>(ctx, `${API}/repos/${repo}/pulls?state=open&per_page=100`, { headers }),
    getJson<CheckRuns>(ctx, `${API}/repos/${repo}/commits/${encodeURIComponent(info.data.default_branch)}/check-runs?per_page=100`, { headers }),
  ])
  if (!pulls.ok) return { repo, ok: false, failure: pulls }
  const now = ctx.now().getTime()
  const list = Array.isArray(pulls.data) ? pulls.data : []
  let state: RepoHealth['checks'] = 'unreadable'
  let failing = 0
  if (checks.ok) {
    const runs = checks.data.check_runs ?? []
    failing = runs.filter((r) => r.status === 'completed' && r.conclusion && FAILING.has(r.conclusion)).length
    state = runs.length === 0 ? 'none' : failing ? 'failing' : runs.some((r) => r.status !== 'completed') ? 'pending' : 'passing'
  }
  return {
    repo, ok: true, url: info.data.html_url, open: list.length, more: /rel="next"/.test(pulls.headers.get('link') ?? ''),
    drafts: list.filter((p) => p.draft).length,
    stale: list.filter((p) => now - Date.parse(p.updated_at) > STALE_DAYS * 86400_000).length,
    checks: state, failing, archived: info.data.archived, pushedAt: info.data.pushed_at, readAt: ctx.now().toISOString(),
  }
}

async function readPublic(ctx: Ctx, repo: string): Promise<RepoOutcome> {
  const key = repo.toLowerCase()
  const hit = publicCache.get(key)
  if (hit && ctx.now().getTime() - hit.at < PUBLIC_CACHE_MS) return hit.value
  const out = await readRepo(ctx, null, repo)
  if (out.ok) publicCache.set(key, { at: ctx.now().getTime(), value: out })
  return out
}

const CHECK_DETAIL: Record<RepoHealth['checks'], string> = { passing: 'checks passing', failing: 'checks failing', pending: 'checks running', none: 'no check runs reported', unreadable: 'checks not readable' }

/**
 * One phrase for default-branch checks across repositories. "Passing" is said only of repositories whose
 * check runs were read and all succeeded; an empty check-run list is reported as no checks, never as passing.
 */
export function summarizeChecks(good: Pick<RepoHealth, 'checks'>[]): string {
  const n = good.length
  const count = (c: RepoHealth['checks']) => good.filter((r) => r.checks === c).length
  const failing = count('failing'), pending = count('pending'), passing = count('passing'), none = count('none'), unreadable = count('unreadable')
  if (failing === n) return `${plural(n, 'repo')} failing checks`
  if (pending === n) return 'checks running'
  if (passing === n) return 'default branch checks passing'
  if (none === n) return 'no checks reported'
  if (unreadable === n) return 'checks not readable'
  const parts: string[] = []
  if (failing) parts.push(`${plural(failing, 'repo')} failing checks`)
  if (pending) parts.push(`checks running in ${pending} of ${n}`)
  if (passing) parts.push(`checks passing in ${passing} of ${n}`)
  if (none) parts.push(`no checks reported in ${none} of ${n}`)
  if (unreadable) parts.push(`checks not readable in ${unreadable} of ${n}`)
  return parts.join(' · ')
}

export async function github(biz: BusinessConfig, ctx: Ctx): Promise<IntegrationResult> {
  const cfg = biz.github!
  const cred = credential('github', cfg.credential, ctx.env)
  const token = cred.value
  const first = `https://github.com/${cfg.repos[0]}`
  const outcomes = await pool(cfg.repos, 3, (r) => (token ? readRepo(ctx, token, r) : readPublic(ctx, r)))
  const good = outcomes.filter((o): o is RepoHealth => o.ok)
  const bad = outcomes.filter((o): o is Extract<RepoOutcome, { ok: false }> => !o.ok)
  const badLine = (b: (typeof bad)[number]) => `${b.repo}: ${b.notPublic ? `missing, private or refused for anonymous reads${b.failure.status && b.failure.status !== 200 ? ` (HTTP ${b.failure.status})` : ''}` : failureState('GitHub', b.failure, cred.name).headline}`
  const badStep = (b: (typeof bad)[number]) => b.notPublic ? `${b.repo} is missing or private. Fix the name, or set ${cred.name} to a read-only token that can see it.` : failureState('GitHub', b.failure, cred.name).nextStep
  const mode = token ? `Read with ${cred.name}.` : `Public read without a token (GitHub allows 60 requests an hour per server IP; results reused for ${PUBLIC_CACHE_MS / 60_000} minutes). Private repositories need ${cred.name}.`
  if (!good.length) {
    const b = bad[0]
    const f = b.notPublic ? { status: 'unavailable' as const, headline: cfg.repos.length === 1 ? 'Repository missing or private' : 'Repositories missing or private' } : failureState('GitHub', b.failure, cred.name)
    return result('github', biz.key, ctx, { status: f.status, headline: f.headline, details: [...bad.map(badLine), mode], sourceAt: null, link: first, nextStep: badStep(b) })
  }
  const open = good.reduce((s, r) => s + r.open, 0)
  const more = good.some((r) => r.more)
  const failingRepos = good.filter((r) => r.checks === 'failing')
  const stale = good.reduce((s, r) => s + r.stale, 0)
  const unreadable = good.filter((r) => r.checks === 'unreadable')
  const unchecked = good.filter((r) => r.checks === 'none')
  const checks = summarizeChecks(good)
  // Only verified passing (or running) checks count as healthy: no check runs, or unreadable ones, are not proof of a green branch.
  const attention = failingRepos.length > 0 || unchecked.length > 0 || unreadable.length > 0 || bad.length > 0 || good.some((r) => r.archived)
  const details = [
    ...good.map((r) => `${r.repo}: ${r.open}${r.more ? '+' : ''} open (${r.drafts} draft, ${r.stale} idle > ${STALE_DAYS}d) · ${CHECK_DETAIL[r.checks]}${r.failing ? ` (${r.failing} failing)` : ''}${r.archived ? ' · archived' : ''}`),
    ...bad.map(badLine),
    mode,
  ]
  const pushed = good.map((r) => r.pushedAt).filter((x): x is string => !!x).sort().at(-1) ?? null
  const out = result('github', biz.key, ctx, {
    status: attention ? 'attention' : 'ok',
    headline: `${open}${more ? '+' : ''} open PR${open === 1 && !more ? '' : 's'}${stale ? ` (${stale} idle)` : ''} · ${checks}`,
    details, sourceAt: pushed, link: good.length === 1 ? `${good[0].url}/pulls` : first,
    nextStep: bad.length ? badStep(bad[0])
      : failingRepos.length ? `Open ${failingRepos[0].repo} and fix the failing checks on ${failingRepos.length === 1 ? 'its' : 'each'} default branch.`
        : unreadable.length ? (token ? `Give ${cred.name} read access to Checks to see CI status.` : `Refresh later; check runs for ${unreadable[0].repo} could not be read.`)
          : unchecked.length ? `No check runs are reported on the default branch of ${unchecked.map((r) => r.repo).join(', ')}. Add CI that reports GitHub checks to verify it.` : null,
  })
  // A reused public result is as fresh as its oldest read, not as this page load.
  if (!token) out.checkedAt = good.map((r) => r.readAt).sort()[0]
  return out
}
