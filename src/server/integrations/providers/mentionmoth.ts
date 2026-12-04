import 'server-only'
import { credential, type BusinessConfig } from '../config'
import { plural, result, worst, type Ctx } from '../http'
import { mcpFailure, withMcp } from '../mcp-client'
import type { IntegrationResult } from '../types'

/**
 * MentionMoth's own read-only MCP contract (Brotsky-LLC/mentionmoth, lib/mcp/server.ts):
 * - POST https://app.mentionmoth.com/api/mcp, stateless streamable HTTP, `Authorization: Bearer mm_mcp_…`
 * - list_projects                       the projects explicitly granted to the credential
 * - get_visibility_report {projectId}   last 30 days: samples, mentions, brand_citations, judged_samples,
 *                                       recommendations by web mode, and latest_observed_at
 * Read tokens are per-project grants created by a MentionMoth admin. The endpoint answers 404 unless
 * MM_MCP_ENABLED is on. Run status itself is not exposed by that contract, so the latest observed answer
 * stands in for "latest run", and the page says so.
 */
const ENDPOINT = 'https://app.mentionmoth.com/api/mcp'
const STALE_DAYS = 8

interface Totals { samples: number; mentions: number; brand_citations: number; judged_samples: number; recommendations: number }
interface Report { latest_observed_at: string | null; totals_by_web_mode: Record<string, Totals> }

export async function mentionmoth(biz: BusinessConfig, ctx: Ctx): Promise<IntegrationResult> {
  const cfg = biz.mentionmoth!
  const cred = credential('mentionmoth', cfg.credential, ctx.env)
  const app = 'https://app.mentionmoth.com'
  const base = { sourceAt: null, link: app }
  if (!cred.value) return result('mentionmoth', biz.key, ctx, { status: 'credential', headline: 'Awaiting credential', details: ['Needs a MentionMoth MCP read token granted to the mapped projects.'], ...base, nextStep: `Ask a MentionMoth admin for an MCP read token granted only to ${cfg.projects.join(', ')}, and set it as ${cred.name}.` })
  if (!/^mm_mcp_[A-Za-z0-9_-]{43}$/.test(cred.value)) return result('mentionmoth', biz.key, ctx, { status: 'credential', headline: 'Credential is not a MentionMoth MCP read token', details: ['The configured value was not sent.'], ...base, nextStep: `Set ${cred.name} to a token that starts with mm_mcp_.` })

  try {
    return await withMcp(ctx, cfg.endpoint ?? ENDPOINT, cred.value, async (call) => {
    const listed = await call('list_projects', {})
    if (listed.isError) throw new Error('list_projects failed')
    const granted = new Map(((listed.structured as { projects?: { id: string; name: string }[] })?.projects ?? []).map((p) => [p.id, p.name]))
    const w = worst()
    const details: string[] = []
    const sum: Totals = { samples: 0, mentions: 0, brand_citations: 0, judged_samples: 0, recommendations: 0 }
    let latest: string | null = null
    for (const id of cfg.projects) {
      if (!granted.has(id)) { details.push(`${id}: not granted to this token`); w.add('invalid', `Ask a MentionMoth admin to grant ${id} to the token in ${cred.name}, or fix the project id in the mapping.`); continue }
      const r = await call('get_visibility_report', { projectId: id })
      if (r.isError) { details.push(`${granted.get(id)}: report unavailable`); w.add('offline', 'MentionMoth could not load the report. Refresh later.'); continue }
      const rep = r.structured as Report
      const t: Totals = { samples: 0, mentions: 0, brand_citations: 0, judged_samples: 0, recommendations: 0 }
      for (const g of Object.values(rep.totals_by_web_mode ?? {})) for (const k of Object.keys(t) as (keyof Totals)[]) t[k] += Number(g[k]) || 0
      for (const k of Object.keys(sum) as (keyof Totals)[]) sum[k] += t[k]
      if (rep.latest_observed_at && (!latest || rep.latest_observed_at > latest)) latest = rep.latest_observed_at
      details.push(`${granted.get(id)}: mentioned in ${t.mentions} of ${plural(t.samples, 'answer')}, cited ${t.brand_citations}×, recommended in ${t.recommendations} of ${t.judged_samples} judged (30 days)`)
    }
    details.push('Latest run status is not part of MentionMoth’s MCP contract; the latest observed answer is shown instead.')
    if (latest && ctx.now().getTime() - Date.parse(latest) > STALE_DAYS * 86400_000) w.add('attention', `No new answers in ${STALE_DAYS}+ days. Check that MentionMoth runs are still scheduled.`)
    if (!latest && w.status === 'ok') w.add('attention', 'No answers recorded in the last 30 days. Start a run in MentionMoth.')
    const rate = sum.samples ? Math.round((sum.mentions / sum.samples) * 100) : null
    return result('mentionmoth', biz.key, ctx, {
      status: w.status,
      headline: rate === null ? (w.status === 'invalid' ? 'Project not granted' : 'No answers in 30 days') : `Mentioned in ${rate}% of ${plural(sum.samples, 'answer')} (30 days)`,
      details, sourceAt: latest, link: app, nextStep: w.nextStep,
    })
    })
  } catch (e) {
    const f = mcpFailure(e)
    const code = f.code
    const timedOut = f.kind === 'timeout'
    if (code === 401) return result('mentionmoth', biz.key, ctx, { status: 'credential', headline: 'MentionMoth rejected the token', details: ['Tokens expire after at most 90 days.'], ...base, nextStep: `Ask a MentionMoth admin for a new read token for the mapped projects and replace ${cred.name}.` })
    if (code === 404) return result('mentionmoth', biz.key, ctx, { status: 'unsupported', headline: 'MCP endpoint not enabled', details: ['MentionMoth answers 404 at /api/mcp while MM_MCP_ENABLED is off.'], ...base, nextStep: 'MentionMoth’s owner decides whether to enable its read-only MCP endpoint. Nothing is changed from here.' })
    if (code === 403) return result('mentionmoth', biz.key, ctx, { status: 'credential', headline: 'MentionMoth refused the request', details: [], ...base, nextStep: 'MentionMoth rejects requests with a browser Origin. Check that the call is made from the server.' })
    return result('mentionmoth', biz.key, ctx, { status: 'offline', headline: timedOut ? 'MentionMoth did not answer in time' : code && code >= 500 ? `MentionMoth returned an error (${code})` : 'MentionMoth could not be reached', details: [], ...base, nextStep: 'Refresh shortly. If it persists, check app.mentionmoth.com.' })
  }
}
