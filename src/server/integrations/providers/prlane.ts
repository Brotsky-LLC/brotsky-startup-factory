import 'server-only'
import { credential, type BusinessConfig } from '../config'
import { result, type Ctx } from '../http'
import { mcpFailure, withMcp } from '../mcp-client'
import type { IntegrationResult } from '../types'

/**
 * PRLane fleet metrics through TaskVoice's workspace-scoped MCP endpoint (owned source,
 * AEGIS-Security-Investigations/taskvoice):
 * - POST https://www.taskvoice.com/api/orgs/{org}/workspaces/{workspace}/mcp   (route.ts, withMcpAuth)
 *   Streamable HTTP, `Authorization: Bearer tvmcp_…` (a workspace token; resolveMcpScope). The token's
 *   workspace scope is fixed and revalidated on every request; no session fallback.
 * - get_fleet_metrics {timeframeDays: 7, timeZone?, repositoryIds?}  (registerFleetMetricsTools.ts)
 *   read-only, no GitHub calls. Text content is JSON (readFleetMetrics.ts):
 *   { source: "taskvoice-cache", asOf, inventoryCompleteness: "unverified", agentAttribution, ...,
 *     aggregates: { mergedCount, closedWithoutMerge, prsCreatedLast24Hours, avgHoursToMerge, ... } }
 *   A denied scope, a tool missing for this token, or { error: "scope_too_large" } is unavailable, never zero.
 * The machine route is always on www.taskvoice.com; www.prlane.com is only the human-facing link.
 */
const MCP_HOST = 'https://www.taskvoice.com'
export const PRLANE_TIMEFRAME_DAYS = 7
export const isPrlaneWorkspaceToken = (value: string) => /^tvmcp_[A-Za-z0-9_-]{16,200}$/.test(value)

export function prlaneFleetUrl(org: string, workspace: string) {
  return `https://www.prlane.com/orgs/${encodeURIComponent(org)}/workspaces/${encodeURIComponent(workspace)}/fleet?view=kanban`
}

interface FleetMetrics {
  source?: string
  asOf?: string
  error?: string
  inventoryCompleteness?: string
  agentAttribution?: string
  aggregates?: { mergedCount?: number; closedWithoutMerge?: number; prsCreatedLast24Hours?: number; avgHoursToMerge?: number | null; timeframeDays?: number }
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

export function prlaneEndpoint(org: string, workspace: string) {
  return `${MCP_HOST}/api/orgs/${encodeURIComponent(org)}/workspaces/${encodeURIComponent(workspace)}/mcp`
}

export async function prlane(biz: BusinessConfig, ctx: Ctx): Promise<IntegrationResult> {
  const cfg = biz.prlane!
  const cred = credential('prlane', cfg.credential, ctx.env)
  const where = `${cfg.org}/${cfg.workspace}`
  const link = prlaneFleetUrl(cfg.org, cfg.workspace)
  const base = { sourceAt: null, link }
  if (!cred.value) return result('prlane', biz.key, ctx, {
    status: 'credential', headline: 'Awaiting credential', ...base,
    details: [`Workspace ${where} is mapped. The production connection is pending the founder's approval.`, 'Until then, GitHub shows pull request and CI health for mapped repositories.'],
    nextStep: `Once approved, set ${cred.name} on the Startup Factory server to a TaskVoice workspace MCP token (tvmcp_…) for ${where} only. It is read on the server only.`,
  })
  if (!isPrlaneWorkspaceToken(cred.value)) return result('prlane', biz.key, ctx, {
    status: 'credential', headline: 'Credential is not a TaskVoice workspace token', details: ['The configured value was not sent.'], ...base,
    nextStep: `Set ${cred.name} to a workspace MCP token that starts with tvmcp_.`,
  })
  const unavailable = (why: string) => result('prlane', biz.key, ctx, {
    status: 'unavailable', headline: 'Fleet metrics unavailable', details: [why, 'This is not a zero-count result.'], ...base,
    nextStep: `Check that the token for ${where} has Fleet read access and covers this workspace, or narrow repositoryIds.`,
  })
  try {
    return await withMcp(ctx, prlaneEndpoint(cfg.org, cfg.workspace), cred.value, async (call) => {
      const args: Record<string, unknown> = { timeframeDays: PRLANE_TIMEFRAME_DAYS }
      if (cfg.timeZone) args.timeZone = cfg.timeZone
      if (cfg.repositoryIds?.length) args.repositoryIds = cfg.repositoryIds
      const r = await call('get_fleet_metrics', args)
      let body: FleetMetrics | null = null
      try { body = r.text ? (JSON.parse(r.text) as FleetMetrics) : null } catch { body = null }
      if (body?.error === 'scope_too_large') return unavailable('TaskVoice reported scope_too_large: too many cached pull requests in scope.')
      if (r.isError || !body) return unavailable('TaskVoice reported the scope as denied or the analytics as unavailable.')
      const a = body.aggregates
      if (body.source !== 'taskvoice-cache' || !body.asOf || !a || !isCount(a.mergedCount) || !isCount(a.closedWithoutMerge) || !isCount(a.prsCreatedLast24Hours)) {
        return result('prlane', biz.key, ctx, { status: 'offline', headline: 'Unexpected response from PRLane', details: ['The fleet metrics did not match the documented contract; nothing is shown in their place.'], ...base, nextStep: 'Refresh. If it persists, the TaskVoice contract may have changed.' })
      }
      return result('prlane', biz.key, ctx, {
        status: 'ok',
        headline: `${PRLANE_TIMEFRAME_DAYS}d: ${a.mergedCount} merged · ${a.closedWithoutMerge} closed unmerged · ${a.prsCreatedLast24Hours} new in 24h`,
        details: [
          `Workspace ${where}, from TaskVoice's cache as of ${body.asOf}.`,
          ...(typeof a.avgHoursToMerge === 'number' ? [`Average time to merge: ${a.avgHoursToMerge} h`] : []),
          `Inventory completeness: ${body.inventoryCompleteness ?? 'not stated'}. Counts describe cached rows, not a verified full inventory.`,
          ...(body.agentAttribution ? [`Agent attribution: ${body.agentAttribution}`] : []),
          'CI status per pull request is not part of get_fleet_metrics; GitHub shows default-branch checks.',
        ],
        sourceAt: body.asOf, link,
        nextStep: null,
      })
    })
  } catch (e) {
    const f = mcpFailure(e)
    if (f.kind === 'tool_missing') return unavailable('get_fleet_metrics is not available to this token (Fleet read not granted).')
    if (f.kind === 'unauthorized') return result('prlane', biz.key, ctx, { status: 'credential', headline: 'TaskVoice rejected the token', details: ['Workspace tokens expire and are bound to one workspace.'], ...base, nextStep: `Replace ${cred.name} with a current token for ${where}.` })
    if (f.kind === 'forbidden') return unavailable('TaskVoice refused the request (403).')
    if (f.kind === 'not_found') return result('prlane', biz.key, ctx, { status: 'invalid', headline: 'Workspace route not found', details: [], ...base, nextStep: `Check the org alias and workspace slug (${where}) in the mapping.` })
    return result('prlane', biz.key, ctx, { status: 'offline', headline: f.kind === 'timeout' ? 'PRLane did not answer in time' : f.kind === 'server' ? `PRLane returned an error (${f.code})` : 'PRLane could not be reached', details: [], ...base, nextStep: 'Refresh shortly.' })
  }
}
