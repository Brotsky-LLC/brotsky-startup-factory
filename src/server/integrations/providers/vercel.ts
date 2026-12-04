import 'server-only'
import { credential, type BusinessConfig } from '../config'
import { failureState, getJson, missingCredential, result, worst, type Ctx } from '../http'
import type { IntegrationResult } from '../types'

/**
 * Vercel REST API, read-only: GET /v7/deployments?projectId=…&target=production&limit=1[&teamId=…]
 * (the path and fields used by the official @vercel/sdk getDeployments). One request per mapped
 * project, at most five. The token should be scoped to the team that owns the projects.
 */
const API = 'https://api.vercel.com'
type ReadyState = 'BUILDING' | 'ERROR' | 'INITIALIZING' | 'QUEUED' | 'READY' | 'CANCELED' | 'DELETED' | 'BLOCKED'
interface Deployment { uid: string; url: string; readyState?: ReadyState; state?: ReadyState; created: number; inspectorUrl: string | null; meta?: Record<string, string> }

export async function vercel(biz: BusinessConfig, ctx: Ctx): Promise<IntegrationResult> {
  const cfg = biz.vercel!
  const cred = credential('vercel', cfg.credential, ctx.env)
  if (!cred.value) return missingCredential('vercel', 'Vercel', biz.key, ctx, cred.name, 'read-only access token scoped to the owning team', 'https://vercel.com/dashboard')
  const rows = await Promise.all(cfg.projects.map(async (p) => {
    const q = new URLSearchParams({ projectId: p.project, target: 'production', limit: '1' })
    if (p.teamId) q.set('teamId', p.teamId)
    const r = await getJson<{ deployments: Deployment[] }>(ctx, `${API}/v7/deployments?${q}`, { headers: { Authorization: `Bearer ${cred.value}` } })
    return { p, r }
  }))
  const details: string[] = []
  const w = worst()
  let latest: Deployment | null = null
  let headline = ''
  for (const { p, r } of rows) {
    if (!r.ok) { const f = failureState('Vercel', r, cred.name); details.push(`${p.project}: ${f.headline}`); w.add(f.status, f.nextStep); headline ||= f.headline; continue }
    const d = r.data.deployments?.[0]
    if (!d) { details.push(`${p.project}: no production deployment`); w.add('attention', `Deploy ${p.project} to production, or check the project name in the mapping.`); headline ||= 'No production deployment'; continue }
    const state = d.readyState ?? d.state ?? 'QUEUED'
    const sha = d.meta?.githubCommitSha?.slice(0, 7)
    details.push(`${p.project}: ${state.toLowerCase()} · https://${d.url}${sha ? ` · ${sha}` : ''}${d.meta?.githubCommitRef ? ` (${d.meta.githubCommitRef})` : ''}`)
    if (state === 'ERROR' || state === 'CANCELED' || state === 'BLOCKED') w.add('attention', `Open the ${p.project} deployment in Vercel to see why it ${state === 'ERROR' ? 'failed' : state === 'BLOCKED' ? 'was blocked' : 'was canceled'}.`)
    else if (state !== 'READY') w.add('attention', null)
    if (!latest || d.created > latest.created) latest = d
  }
  if (latest && (w.status === 'ok' || w.status === 'attention')) {
    const state = (latest.readyState ?? latest.state ?? 'QUEUED')
    headline = `Production ${state === 'READY' ? 'ready' : state.toLowerCase()}${rows.length > 1 ? ` · ${rows.length} projects` : ''}`
  }
  return result('vercel', biz.key, ctx, {
    status: w.status, headline, details,
    sourceAt: latest ? new Date(latest.created).toISOString() : null,
    link: latest?.inspectorUrl ?? 'https://vercel.com/dashboard',
    nextStep: w.nextStep,
  })
}
