import 'server-only'
import { credential, type BusinessConfig } from '../config'
import { failureState, getJson, result, worst, type Ctx } from '../http'
import type { IntegrationResult } from '../types'

/**
 * Blabadoo's public API v1 (Brotsky-LLC/blabadoo, docs/api.md and lib/api/openapi.ts):
 * - GET /api/v1/me                               key id, organization, role, scopes, optional brand restriction
 * - GET /api/v1/posts?brandId=…&limit=100        newest-first social posts with their status
 * Needs a key with the `posts:read` scope (a viewer key is enough). If the key is restricted to one
 * brand, other brands are reported as out of scope rather than requested. Two requests per brand at
 * most (one /me per business), three brands per business.
 */
const BASE = 'https://www.blabadoo.com'
const DRAFT = new Set(['draft', 'changes_requested'])
const REVIEW = new Set(['in_review'])
const QUEUE = new Set(['approved', 'scheduled'])
const PUBLISHING = new Set(['agent_posting', 'publishing', 'awaiting_merge', 'awaiting_creator'])
const PROBLEM = new Set(['failed', 'needs_reconciliation'])
/** Documented scopes. Anything else the upstream returns is not echoed. */
const KNOWN_SCOPES = new Set(['brands:read', 'blog:read', 'blog:write', 'posts:read', 'posts:write'])

interface Me { data: { keyId: string; role: string; scopes: string[]; brandId: string | null } }
interface Post { status: string; updatedAt: string; scheduledAt: string | null; channel: string }

export async function blabadoo(biz: BusinessConfig, ctx: Ctx): Promise<IntegrationResult> {
  const cfg = biz.blabadoo!
  const cred = credential('blabadoo', cfg.credential, ctx.env)
  const base = cfg.baseUrl ?? BASE
  const link = `${base}/workspace`
  if (!cred.value) return result('blabadoo', biz.key, ctx, { status: 'credential', headline: 'Awaiting credential', details: ['Needs a Blabadoo API key with the posts:read scope.'], sourceAt: null, link, nextStep: `An organization admin can create a viewer key with only posts:read (optionally restricted to the brand) under Workspace → Developers. Set it as ${cred.name}.` })
  const headers = { Authorization: `Bearer ${cred.value}`, Accept: 'application/json' }
  const me = await getJson<Me>(ctx, `${base}/api/v1/me`, { headers })
  if (!me.ok) { const f = failureState('Blabadoo', me, cred.name); return result('blabadoo', biz.key, ctx, { status: f.status, headline: f.headline, details: [], sourceAt: null, link, nextStep: f.nextStep }) }
  const key = me.data.data
  if (!key?.scopes?.includes('posts:read')) return result('blabadoo', biz.key, ctx, { status: 'credential', headline: 'Key lacks posts:read', details: [`Key scopes: ${(key?.scopes ?? []).filter((x) => KNOWN_SCOPES.has(x)).join(', ') || 'none recognised'}.`], sourceAt: null, link, nextStep: `Create a key with the posts:read scope and replace ${cred.name}.` })
  const w = worst()
  const details: string[] = []
  const writes = key.scopes.filter((s) => KNOWN_SCOPES.has(s) && s.endsWith(':write'))
  const tally = { draft: 0, review: 0, queue: 0, publishing: 0, published: 0, problem: 0 }
  let truncated = false
  let latest: string | null = null
  let lastPublished: string | null = null
  let nextScheduled: string | null = null
  for (const brand of cfg.brands) {
    if (key.brandId && key.brandId !== brand) { details.push(`${brand}: outside this key's brand restriction`); w.add('invalid', `The key in ${cred.name} is restricted to another brand. Use a key for ${brand}, or fix the mapping.`); continue }
    const q = new URLSearchParams({ brandId: brand, limit: '100' })
    const r = await getJson<{ data: Post[]; nextCursor: string | null }>(ctx, `${base}/api/v1/posts?${q}`, { headers })
    if (!r.ok) { const f = failureState('Blabadoo', r, cred.name); details.push(`${brand}: ${f.headline}`); w.add(f.status, f.nextStep); continue }
    const posts = Array.isArray(r.data.data) ? r.data.data : []
    if (r.data.nextCursor) truncated = true
    const t = { draft: 0, review: 0, queue: 0, publishing: 0, published: 0, problem: 0 }
    for (const p of posts) {
      if (DRAFT.has(p.status)) t.draft++
      else if (REVIEW.has(p.status)) t.review++
      else if (QUEUE.has(p.status)) { t.queue++; if (p.scheduledAt && Date.parse(p.scheduledAt) > ctx.now().getTime() && (!nextScheduled || p.scheduledAt < nextScheduled)) nextScheduled = p.scheduledAt }
      else if (PUBLISHING.has(p.status)) t.publishing++
      else if (PROBLEM.has(p.status)) t.problem++
      else if (p.status === 'published') { t.published++; if (!lastPublished || p.updatedAt > lastPublished) lastPublished = p.updatedAt }
      if (!latest || p.updatedAt > latest) latest = p.updatedAt
    }
    for (const k of Object.keys(t) as (keyof typeof t)[]) tally[k] += t[k]
    details.push(`${brand}: ${t.draft} draft, ${t.review} in review, ${t.queue} queued, ${t.publishing} publishing, ${t.published} published, ${t.problem} failed or unreconciled${r.data.nextCursor ? ' (newest 100 posts)' : ''}`)
    if (t.problem) w.add('attention', `Open Blabadoo and resolve the ${t.problem} failed or unreconciled post${t.problem === 1 ? '' : 's'} for ${brand}.`)
  }
  if (nextScheduled) details.push(`Next scheduled: ${nextScheduled}`)
  if (lastPublished) details.push(`Most recently updated published post: ${lastPublished}`)
  if (truncated) details.push('Counts cover each brand’s newest 100 posts.')
  if (writes.length) details.push(`This key can also write (${writes.join(', ')}). Startup Factory only reads; a viewer key with posts:read is enough.`)
  const le = truncated ? '≥' : ''
  return result('blabadoo', biz.key, ctx, {
    status: w.status,
    headline: w.status === 'invalid' && !latest ? 'Brand outside key scope' : `${le}${tally.draft} draft · ${le}${tally.review} in review · ${le}${tally.queue} queued${tally.problem ? ` · ${tally.problem} failed` : ''}`,
    details, sourceAt: latest, link, nextStep: w.nextStep,
  })
}
