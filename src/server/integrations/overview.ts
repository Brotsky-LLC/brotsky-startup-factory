import 'server-only'
import { credential, readConfig, type BusinessConfig } from './config'
import { pool, REQUEST_TIMEOUT_MS, result, type Ctx } from './http'
import { blabadoo } from './providers/blabadoo'
import { github } from './providers/github'
import { mentionmoth } from './providers/mentionmoth'
import { neon } from './providers/neon'
import { prlane } from './providers/prlane'
import { stripe } from './providers/stripe'
import { vercel } from './providers/vercel'
import { PROVIDERS, type CurrencyTotal, type IntegrationResult, type IntegrationsOverview, type ProviderId } from './types'

/**
 * Builds the read-only portfolio Integrations overview.
 *
 * Bounds: at most 6 mappings are read at once, every HTTP request times out after 6 s, and a mapping
 * that has not finished after 15 s is reported offline. Results are cached in memory for 60 s per
 * server instance so page loads do not multiply provider calls. Nothing is written anywhere.
 */
const ADAPTERS: Record<ProviderId, (b: BusinessConfig, ctx: Ctx) => Promise<IntegrationResult>> = { prlane, mentionmoth, blabadoo, stripe, neon, vercel, github }
const CACHE_SECONDS = 60
const MAPPING_DEADLINE_MS = 15_000
const CONCURRENCY = 6

export const PROVIDER_LINKS: Record<ProviderId, string> = {
  prlane: 'https://www.prlane.com', mentionmoth: 'https://app.mentionmoth.com', blabadoo: 'https://www.blabadoo.com/workspace',
  stripe: 'https://dashboard.stripe.com', neon: 'https://console.neon.tech', vercel: 'https://vercel.com/dashboard', github: 'https://github.com',
}

function deadline(p: Promise<IntegrationResult>, ms: number, fallback: () => IntegrationResult) {
  let t: ReturnType<typeof setTimeout>
  return Promise.race([p, new Promise<IntegrationResult>((res) => { t = setTimeout(() => res(fallback()), ms) })]).finally(() => clearTimeout(t))
}

/**
 * Live balances that may be summed: Stripe confirmed the account id, and that id appears exactly once
 * across the whole portfolio (different credential variables can point at the same account). Test
 * mode is never summed. Everything else is shown on its own row only.
 */
function totalable(results: IntegrationResult[]) {
  const live = results.filter((r) => r.stripe?.mode === 'live' && r.businessKey)
  const seen = new Map<string, number>()
  for (const r of live) if (r.stripe!.accountId) seen.set(r.stripe!.accountId, (seen.get(r.stripe!.accountId) ?? 0) + 1)
  const ok = new Set<IntegrationResult>()
  const untotalled: IntegrationsOverview['billing']['untotalled'] = []
  for (const r of live) {
    const id = r.stripe!.accountId
    if (!id) untotalled.push({ businessKey: r.businessKey!, reason: 'unverified_identity' })
    else if (seen.get(id)! > 1) untotalled.push({ businessKey: r.businessKey!, reason: 'duplicate_account' })
    else ok.add(r)
  }
  return { ok, untotalled }
}

function totals(results: IntegrationResult[]): CurrencyTotal[] {
  const m = new Map<string, CurrencyTotal>()
  for (const r of results) {
    if (!r.stripe || r.stripe.mode !== 'live') continue
    const seen = new Set<string>()
    for (const [kind, rows] of [['available', r.stripe.available], ['pending', r.stripe.pending]] as const) {
      for (const a of rows) {
        const t = m.get(a.currency) ?? { currency: a.currency, available: 0, pending: 0, accounts: 0 }
        t[kind] += a.minor
        if (!seen.has(a.currency)) { t.accounts++; seen.add(a.currency) }
        m.set(a.currency, t)
      }
    }
  }
  return [...m.values()].sort((a, b) => a.currency.localeCompare(b.currency))
}

export async function buildOverview(opts: { env?: Record<string, string | undefined>; fetch?: Ctx['fetch']; now?: () => Date; operatingCompany?: string | null } = {}): Promise<IntegrationsOverview> {
  const env = opts.env ?? process.env
  const ctx: Ctx = { env, fetch: opts.fetch ?? ((u, i) => fetch(u, i)), now: opts.now ?? (() => new Date()), timeoutMs: REQUEST_TIMEOUT_MS }
  const { config, errors } = readConfig(env)
  const operatingCompany = config?.operatingCompany ?? opts.operatingCompany ?? 'Operating company'
  const businesses = (config?.businesses ?? []).map((b) => {
    const organization = b.organization ?? operatingCompany
    return { key: b.key, name: b.name, businessId: b.businessId ?? null, organization, external: organization.trim().toLowerCase() !== operatingCompany.trim().toLowerCase() }
  })
  const jobs = (config?.businesses ?? []).flatMap((b) => PROVIDERS.filter((p) => b[p]).map((p) => ({ b, p })))
  const mapped = await pool(jobs, CONCURRENCY, ({ b, p }) => deadline(
    ADAPTERS[p](b, ctx).catch(() => result(p, b.key, ctx, { status: 'offline', headline: 'Could not read this provider', details: [], sourceAt: null, link: PROVIDER_LINKS[p], nextStep: 'Refresh. If it persists, check the server logs for the provider name (no credentials are logged).' })),
    MAPPING_DEADLINE_MS,
    () => result(p, b.key, ctx, { status: 'offline', headline: 'Did not finish in time', details: [`Stopped after ${MAPPING_DEADLINE_MS / 1000} s.`], sourceAt: null, link: PROVIDER_LINKS[p], nextStep: 'Refresh shortly.' }),
  ))
  // A provider with no business mapped still gets a row, so all seven are always visible.
  const unmapped = PROVIDERS.filter((p) => !jobs.some((j) => j.p === p)).map((p) => result(p, null, ctx, {
    status: 'unmapped', headline: 'No business mapped', details: [credential(p, undefined, env).value ? 'A default credential is configured.' : 'No default credential is configured.'], sourceAt: null, link: PROVIDER_LINKS[p],
    nextStep: `Add a "${p}" entry to a business in SF_PORTFOLIO_INTEGRATIONS. See docs/integrations.md.`,
  }))
  const results = [...mapped, ...unmapped]
  for (const r of mapped) if (r.status === 'offline') console.warn(`[integrations] ${r.provider} for ${r.businessKey}: ${r.headline}`)
  const byKey = new Map(businesses.map((b) => [b.key, b]))
  const { ok: summable, untotalled } = totalable(results)
  const sum = (keep: (b: (typeof businesses)[number]) => boolean) => totals([...summable].filter((r) => { const b = byKey.get(r.businessKey!); return !!b && keep(b) }))
  for (const u of untotalled) {
    const r = results.find((x) => x.provider === 'stripe' && x.businessKey === u.businessKey)!
    if (u.reason === 'duplicate_account') {
      r.status = r.status === 'ok' ? 'attention' : r.status
      r.details.push('The same Stripe account is mapped to more than one business, so its balance is not added to any total.')
      r.nextStep = 'Map each Stripe account to one business only.'
    }
  }
  const external = [...new Set(businesses.filter((b) => b.external).map((b) => b.organization))].map((organization) => ({ organization, totals: sum((b) => b.organization === organization) }))
  return {
    configured: !!config,
    configErrors: errors,
    operatingCompany,
    businesses,
    results,
    credentials: Object.fromEntries(PROVIDERS.map((p) => [p, !!credential(p, undefined, env).value])) as Record<ProviderId, boolean>,
    billing: {
      operating: sum((b) => !b.external),
      external,
      testAccounts: results.filter((r) => r.stripe?.mode === 'test').length,
      untotalled,
    },
    generatedAt: ctx.now().toISOString(),
    cacheSeconds: CACHE_SECONDS,
  }
}

/** Read only the selected business’s approved signals, using the same read-only adapters as the UI. */
export async function loadBusinessSignals(id: string, providers: ProviderId[]) {
  const env = process.env
  const ctx: Ctx = { env, fetch: (url, init) => fetch(url, init), now: () => new Date(), timeoutMs: REQUEST_TIMEOUT_MS }
  const business = readConfig(env).config?.businesses.find((entry) => (entry.businessId ?? entry.key) === id)
  return Promise.all(providers.map(async (provider) => {
    if (!business?.[provider]) return { provider, status: 'unmapped' }
    const signal = await ADAPTERS[provider](business, ctx).catch(() => null)
    if (!signal) return { provider, status: 'offline' }
    const { status, headline, details, sourceAt, link } = signal
    return { provider, status, headline, details, sourceAt, link }
  }))
}

let cache: { at: number; value: Promise<IntegrationsOverview> } | null = null

/** Cached overview for the page. Concurrent callers share one in-flight read. */
export function loadIntegrationsOverview(operatingCompany: string | null, force = false): Promise<IntegrationsOverview> {
  const now = Date.now()
  if (!force && cache && now - cache.at < CACHE_SECONDS * 1000) return cache.value
  const value = buildOverview({ operatingCompany })
  cache = { at: now, value }
  value.catch(() => { if (cache?.value === value) cache = null })
  return value
}

/** Seconds since the cached overview was built, or null when there is none. */
export function cacheAge() { return cache ? Math.round((Date.now() - cache.at) / 1000) : null }
