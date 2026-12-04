import 'server-only'
import { z } from 'zod'
import { credential, readConfig, type BusinessConfig } from './config'
import { MAX_RESPONSE_BYTES, pool, REQUEST_TIMEOUT_MS, type Ctx } from './http'
import { mcpFailure, withMcp } from './mcp-client'
import { github } from './providers/github'
import { isPrlaneWorkspaceToken, prlaneEndpoint, prlaneFleetUrl, PRLANE_TIMEFRAME_DAYS } from './providers/prlane'

const ROW_LIMIT = 10
const CACHE_MS = 60_000
const count = z.number().int().nonnegative()
const timestamp = z.iso.datetime({ offset: true })
const metrics = z.object({
  open: count, ready: count, waitingReview: count, conflicts: count, failedCI: count, queued: count,
})
const pull = z.object({
  id: z.string().min(1).max(200),
  number: count.positive(),
  title: z.string().max(1024),
  repoFullName: z.string().regex(/^[\w.-]{1,100}\/[\w.-]{1,100}$/).refine((name) => name.split('/').every((part) => part !== '.' && part !== '..')),
  repositoryId: z.string(),
  workspaceSlug: z.string(),
  readiness: z.string().max(32),
  checkStatus: z.string().max(32).nullish(),
  checkStatusUpdatedAt: timestamp.nullish(),
  triage: z.object({ facts: z.object({
    checks: z.object({ freshness: z.string(), headBinding: z.string() }).nullish(),
  }).optional() }).nullish(),
  cost: z.object({
    kind: z.string(),
    currency: z.string(),
    estimatedCents: z.number().finite().nonnegative().nullable(),
    coverage: z.string(),
  }).nullish(),
})
const dashboard = z.object({
  source: z.literal('taskvoice-cache'),
  asOf: timestamp,
  totalCount: count,
  metrics,
  rows: z.array(pull).max(ROW_LIMIT),
})
const throughput = z.object({
  source: z.literal('taskvoice-cache'),
  asOf: timestamp,
  aggregates: z.object({
    timeframeDays: z.literal(PRLANE_TIMEFRAME_DAYS),
    mergedCount: count,
    avgHoursToMerge: z.number().finite().nonnegative().nullish(),
    mergeAverageSample: z.object({ truncated: z.boolean() }).optional(),
  }),
})

function payload(response: { isError: boolean; structured: unknown; text: string | null }): unknown {
  if (response.isError) return null
  if (response.structured !== null) return response.structured
  if (!response.text || response.text.length > MAX_RESPONSE_BYTES) return null
  try { return JSON.parse(response.text) } catch { return null }
}

function safePull(row: z.infer<typeof pull>) {
  const [owner, repo] = row.repoFullName.split('/')
  const cost = row.cost
  const checks = row.triage?.facts?.checks
  return {
    id: row.id, number: row.number, title: row.title, repository: row.repoFullName,
    url: `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pull/${row.number}`,
    readiness: row.readiness, checkStatus: row.checkStatus ?? null,
    checkedAt: row.checkStatusUpdatedAt ?? null,
    checksCurrent: checks?.freshness === 'fresh' && checks.headBinding === 'current_head',
    checksStale: checks?.freshness === 'stale',
    estimateCents: cost?.kind === 'estimated' && cost.currency === 'USD' && cost.coverage === 'observed' ? cost.estimatedCents : null,
  }
}

type FleetData = {
  asOf: string
  metrics: z.infer<typeof metrics>
  totalCount: number
  pulls: ReturnType<typeof safePull>[]
}
type ThroughputData = { asOf: string; merged: number; averageHours: number | null; sampled: boolean }

interface FleetRead {
  fleetUrl: string
  problem: string | null
  fleet: FleetData | null
  throughput: ThroughputData | null
}

function problemFor(error: unknown, credentialName: string) {
  switch (mcpFailure(error).kind) {
    case 'unauthorized': return `PRLane rejected the workspace token. Check ${credentialName}.`
    case 'tool_missing':
    case 'forbidden': return 'The PRLane token cannot read Fleet for this workspace.'
    case 'not_found': return 'PRLane could not find the mapped workspace.'
    case 'timeout': return 'PRLane did not answer in time.'
    default: return 'PRLane could not be reached.'
  }
}

async function readFleet(config: NonNullable<BusinessConfig['prlane']>, ctx: Ctx): Promise<FleetRead> {
  const fleetUrl = prlaneFleetUrl(config.org, config.workspace)
  const { name, value } = credential('prlane', config.credential, ctx.env)
  const unavailable = (problem: string): FleetRead => ({ fleetUrl, problem, fleet: null, throughput: null })
  if (!value) return unavailable(`Awaiting a Fleet read token in ${name}.`)
  if (!isPrlaneWorkspaceToken(value)) return unavailable(`Check ${name}. It needs a PRLane workspace token.`)
  const scope = config.repositoryIds?.length ? { repositoryIds: config.repositoryIds } : {}
  try {
    return await withMcp(ctx, prlaneEndpoint(config.org, config.workspace), value, async (call) => {
      const [open, recent] = await Promise.allSettled([
        call('get_fleet_dashboard', { ...scope, lifecycle: 'open', limit: ROW_LIMIT, sort: 'risk', direction: 'desc' }),
        call('get_fleet_metrics', { ...scope, timeframeDays: PRLANE_TIMEFRAME_DAYS, ...(config.timeZone ? { timeZone: config.timeZone } : {}) }),
      ])
      const data = open.status === 'fulfilled' ? payload(open.value) : null
      const d = dashboard.safeParse(data)
      const m = throughput.safeParse(recent.status === 'fulfilled' ? payload(recent.value) : null)
      const valid = d.success && d.data.totalCount >= d.data.rows.length && d.data.rows.every((row) =>
        row.workspaceSlug.toLowerCase() === config.workspace.toLowerCase() &&
        (!scope.repositoryIds || scope.repositoryIds.includes(row.repositoryId)))
      const a = m.success ? m.data.aggregates : null
      return {
        fleetUrl,
        fleet: valid ? { asOf: d.data.asOf, totalCount: d.data.totalCount, metrics: d.data.metrics, pulls: d.data.rows.map(safePull) } : null,
        problem: valid ? null : open.status === 'rejected' ? problemFor(open.reason, name)
          : 'PRLane did not provide an open PR queue. Check Fleet read access and the repository scope.',
        throughput: a && m.success ? { asOf: m.data.asOf, merged: a.mergedCount, averageHours: a.avgHoursToMerge ?? null, sampled: a.mergeAverageSample?.truncated ?? false } : null,
      }
    })
  } catch (error) {
    return unavailable(problemFor(error, name))
  }
}

async function readBusiness(business: BusinessConfig, ctx: Ctx) {
  const prlane = business.prlane ? await readFleet(business.prlane, ctx) : null
  // GitHub's default-branch checks are a separate source. Never substitute them for PR-level CI.
  const fallback = !prlane?.fleet && business.github ? await github(business, ctx).catch(() => null) : null
  return { key: business.key, businessId: business.businessId ?? null, name: business.name, organization: business.organization ?? null, prlane, github: fallback }
}

export async function buildEngineeringOverview(ctx: Ctx, subject?: string) {
  const { config, errors } = readConfig(ctx.env)
  const covered = config?.businesses.filter((business) => business.prlane || business.github) ?? []
  const selected = subject ? covered.filter((business) => (business.businessId ?? business.key) === subject) : covered
  return { errors, businesses: await pool(selected, 6, (business) => readBusiness(business, ctx)) }
}

export type EngineeringOverview = Awaited<ReturnType<typeof buildEngineeringOverview>>

const cache = new Map<string, { time: number; value: Promise<EngineeringOverview> }>()

export function loadEngineeringOverview(subject?: string): Promise<EngineeringOverview> {
  const env = process.env
  // Only known mappings can create a cache entry for a business.
  if (subject) {
    const { config, errors } = readConfig(env)
    if (!config?.businesses.some((business) => (business.businessId ?? business.key) === subject)) {
      return Promise.resolve({ errors, businesses: [] })
    }
  }
  const key = subject ?? ''
  const time = Date.now()
  const previous = cache.get(key)
  if (previous && time - previous.time < CACHE_MS) return previous.value
  const value = buildEngineeringOverview({ env, fetch: (url, init) => fetch(url, init), now: () => new Date(), timeoutMs: REQUEST_TIMEOUT_MS }, subject)
  cache.set(key, { time, value })
  value.catch(() => { if (cache.get(key)?.value === value) cache.delete(key) })
  return value
}
