import 'server-only'
import { credential, type BusinessConfig } from '../config'
import { failureState, getJson, missingCredential, plural, result, worst, type Ctx } from '../http'
import type { IntegrationResult } from '../types'

/**
 * Neon API v2 (https://console.neon.tech/api/v2, fields as in the official @neondatabase/api-client):
 * - GET /projects/{project_id}                      name, region_id, pg_version, compute_last_active_at
 * - GET /projects/{project_id}/endpoints            computes: type, current_state (init|active|idle), disabled, last_active
 * - GET /projects/{project_id}/operations?limit=10  recent operations and their status
 * Three requests per mapped project, at most five projects. Only the mapped project ids are read.
 */
const API = 'https://console.neon.tech/api/v2'
interface Project { id: string; name: string; region_id: string; pg_version: number; compute_last_active_at?: string; updated_at: string }
interface Endpoint { id: string; type: 'read_write' | 'read_only'; current_state: 'init' | 'active' | 'idle'; disabled: boolean; last_active?: string; branch_id: string }
interface Operation { action: string; status: string; created_at: string; error?: string }

export async function neon(biz: BusinessConfig, ctx: Ctx): Promise<IntegrationResult> {
  const cfg = biz.neon!
  const cred = credential('neon', cfg.credential, ctx.env)
  const link = cfg.projects.length === 1 ? `https://console.neon.tech/app/projects/${cfg.projects[0]}` : 'https://console.neon.tech/app/projects'
  if (!cred.value) return missingCredential('neon', 'Neon', biz.key, ctx, cred.name, 'API key for the organization that owns these projects (Startup Factory only reads)', link)
  const headers = { Authorization: `Bearer ${cred.value}`, Accept: 'application/json' }
  const w = worst()
  const details: string[] = []
  let computes = 0, active = 0, idle = 0, failedOps = 0, readable = 0
  let lastActive: string | null = null
  let firstFailure: string | null = null
  for (const id of cfg.projects) {
    const [p, e, o] = await Promise.all([
      getJson<{ project: Project }>(ctx, `${API}/projects/${id}`, { headers }),
      getJson<{ endpoints: Endpoint[] }>(ctx, `${API}/projects/${id}/endpoints`, { headers }),
      getJson<{ operations: Operation[] }>(ctx, `${API}/projects/${id}/operations?limit=10`, { headers }),
    ])
    if (!p.ok) { const f = failureState('Neon', p, cred.name); details.push(`${id}: ${f.headline}`); w.add(f.status, f.nextStep); firstFailure ??= f.headline; continue }
    readable++
    const project = p.data.project
    const eps = e.ok ? e.data.endpoints ?? [] : []
    const ops = o.ok ? o.data.operations ?? [] : []
    const failed = ops.filter((x) => x.status === 'failed' || x.status === 'error')
    computes += eps.length; active += eps.filter((x) => x.current_state === 'active').length; idle += eps.filter((x) => x.current_state === 'idle').length
    failedOps += failed.length
    const disabled = eps.filter((x) => x.disabled).length
    const seen = [project.compute_last_active_at, ...eps.map((x) => x.last_active)].filter((x): x is string => !!x).sort().at(-1) ?? null
    if (seen && (!lastActive || seen > lastActive)) lastActive = seen
    details.push(`${project.name} (${project.region_id}, Postgres ${project.pg_version}): ${e.ok ? `${plural(eps.length, 'compute')}, ${eps.filter((x) => x.current_state === 'active').length} active` : 'computes not readable'}${disabled ? `, ${disabled} disabled` : ''}${o.ok ? ` · ${failed.length} failed of last ${ops.length} operations` : ''}`)
    if (!e.ok) { const f = failureState('Neon', e, cred.name); w.add(f.status === 'offline' ? 'offline' : 'attention', f.nextStep) }
    if (disabled) w.add('attention', `A compute in ${project.name} is disabled. Check it in the Neon console.`)
    if (failed.length) w.add('attention', `Review the failed ${failed[0].action} operation in ${project.name}.`)
    if (!eps.some((x) => x.type === 'read_write') && e.ok) w.add('attention', `${project.name} has no read-write compute.`)
  }
  return result('neon', biz.key, ctx, {
    status: w.status,
    headline: readable ? `${plural(computes, 'compute')} · ${active} active, ${idle} idle${failedOps ? ` · ${plural(failedOps, 'failed operation')}` : ''}` : firstFailure ?? 'No project readable',
    details, sourceAt: lastActive, link, nextStep: w.nextStep,
  })
}
