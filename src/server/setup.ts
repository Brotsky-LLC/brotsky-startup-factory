import 'server-only'
/**
 * Onboarding, MCP tokens, review of AI-created records and the template library.
 *
 * The factory starts empty. The founder names the company, creates a token per AI client, and the
 * client's "Company setup" run creates businesses, organizations, relationships, costs and
 * preferences through the MCP. Every record it creates is stored with review = 'pending' and its
 * provenance (client and run). Nothing pending counts anywhere until the founder accepts it here.
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import * as s from '@/db/schema'
import { STAGES, type Autonomy, type EntityKind, type Stage } from '@/data/core'
import type { ClientId } from '@/data/control'
import { audit, bump, ensureBusinessReview, logActivity, notify, quiet, uid, type Result, type Tx } from './engine'

const ok = <T,>(toasts: Result['toasts'] = [], data?: T): Result<T> => ({ ok: true, toasts, data })
const fail = (text: string): Result<never> => ({ ok: false, toasts: [{ text, tone: 'warning' }] })

async function settings(t: Tx) {
  const [row] = await t.select().from(s.settings).where(eq(s.settings.id, 1))
  return row
}
const reach = (t: Tx, step: number) => t.update(s.settings).set({ onboardingStep: sql`greatest(${s.settings.onboardingStep}, ${step})` }).where(eq(s.settings.id, 1))

// ---------------------------------------------------------------------------------------------
// Onboarding steps
// ---------------------------------------------------------------------------------------------

export async function saveCompany(t: Tx, p: { companyName: string; founderName: string }): Promise<Result> {
  const companyName = p.companyName.trim().slice(0, 120)
  const founderName = p.founderName.trim().slice(0, 120)
  if (!companyName || !founderName) return fail('Enter the company name and your name.')
  const before = await settings(t)
  await t.update(s.settings).set({ companyName, founderName }).where(eq(s.settings.id, 1))
  await reach(t, 1)
  if (before?.companyName !== companyName || before?.founderName !== founderName) await audit(t, { actor: 'founder', kind: 'decision', text: `Founder set the company to “${companyName}” and the founder to “${founderName}”` })
  await bump(t)
  return ok()
}

export async function saveBrief(t: Tx, brief: string): Promise<Result> {
  const text = brief.trim().slice(0, 8000)
  await t.update(s.settings).set({ brief: text || null }).where(eq(s.settings.id, 1))
  await bump(t)
  return ok()
}

export async function setOnboardingStep(t: Tx, step: number): Promise<Result> {
  if (!Number.isInteger(step) || step < 0 || step > 7) return fail('Unknown step.')
  await reach(t, step)
  await bump(t)
  return ok()
}

export async function saveGuardrails(t: Tx, p: { defaultAutonomy: Autonomy; portfolioBudget: number | null; policies: Record<string, boolean> }): Promise<Result> {
  if (![1, 2, 3, 4].includes(p.defaultAutonomy)) return fail('Pick an autonomy level from 1 to 4.')
  if (p.portfolioBudget !== null && !(p.portfolioBudget >= 0)) return fail('The budget must be zero or more.')
  await t.update(s.settings).set({ defaultAutonomy: p.defaultAutonomy, portfolioBudget: p.portfolioBudget }).where(eq(s.settings.id, 1))
  const rows = await t.select().from(s.policies)
  for (const pol of rows) {
    if (pol.locked || !(pol.id in p.policies)) continue
    const on = p.policies[pol.id]
    await t.update(s.policies).set({ state: on ? 'adopted' : 'template', enabled: on }).where(eq(s.policies.id, pol.id))
  }
  await reach(t, 6)
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder set default autonomy L${p.defaultAutonomy}${p.portfolioBudget !== null ? ` and a $${p.portfolioBudget} monthly portfolio budget` : ''}; approval policies: ${rows.filter((r) => r.locked || p.policies[r.id]).map((r) => r.name).join(', ') || 'locked ones only'}` })
  await bump(t)
  return ok([{ text: 'Guardrails saved', tone: 'success' }])
}

export async function finishOnboarding(t: Tx): Promise<Result> {
  const st = await settings(t)
  if (!st?.companyName) return fail('Name the company first.')
  await t.update(s.settings).set({ onboardedAt: new Date(), onboardingStep: 7 }).where(eq(s.settings.id, 1))
  await audit(t, { actor: 'founder', kind: 'decision', text: 'Founder finished onboarding' })
  await bump(t)
  return ok([{ text: 'Setup finished. The Command Center shows only what exists.', tone: 'success' }])
}

// ---------------------------------------------------------------------------------------------
// Per-client MCP tokens. Shown once, stored as a SHA-256 hash.
// ---------------------------------------------------------------------------------------------

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export async function createToken(t: Tx, clientId: ClientId, label?: string, accountId?: string): Promise<Result<{ token: string; id: string }>> {
  const [client] = await t.select().from(s.aiClients).where(eq(s.aiClients.id, clientId))
  if (!client) return fail('Unknown AI client.')
  const [account] = accountId ? await t.select().from(s.aiClientAccounts).where(and(eq(s.aiClientAccounts.id, accountId), eq(s.aiClientAccounts.clientId, clientId))) : []
  if (accountId && !account) return fail('That account is unavailable for this AI client.')
  const connection = account ? `${client.name} · ${account.name}` : client.name
  const token = `bsf_${clientId}_${randomBytes(24).toString('base64url')}`
  const id = uid('tok')
  await t.insert(s.mcpTokens).values({ id, clientId, accountId: account?.id ?? null, hash: hashToken(token), hint: token.slice(-4), label: (label?.trim() || `${connection} token`).slice(0, 80) })
  if (!account) await t.update(s.aiClients).set({ connected: true }).where(eq(s.aiClients.id, clientId))
  await reach(t, 2)
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder created an MCP token for ${connection} (ends …${token.slice(-4)})` })
  await bump(t)
  return ok([], { token, id })
}

/** Only "Other" takes a founder-given name (for example "Windsurf"); the named clients keep theirs. */
export async function renameClient(t: Tx, id: ClientId, name: string): Promise<Result> {
  if (id !== 'other') return fail('Only the “Other” client can be renamed.')
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40)
  if (clean.length < 2) return fail('Give the client a name.')
  const [c] = await t.select().from(s.aiClients).where(eq(s.aiClients.id, id))
  if (!c || c.name === clean) return ok()
  await t.update(s.aiClients).set({ name: clean }).where(eq(s.aiClients.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder named the other MCP client “${clean}”` })
  await bump(t)
  return ok()
}

export async function revokeToken(t: Tx, id: string): Promise<Result> {
  const [tok] = await t.select().from(s.mcpTokens).where(eq(s.mcpTokens.id, id))
  if (!tok || tok.revokedAt) return fail('That token is already revoked.')
  await t.update(s.mcpTokens).set({ revokedAt: new Date() }).where(eq(s.mcpTokens.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder revoked MCP token …${tok.hint} (${tok.label})` })
  await bump(t)
  return ok([{ text: `Token …${tok.hint} revoked. Calls with it are refused from now on.`, tone: 'info' }])
}

/** Resolves a bearer token to its client. Used by the MCP route. Records when it was last used. */
export async function clientForToken(t: Tx, token: string) {
  // Recording the call is not a change worth a page refresh on every call; the throttled bump below is.
  await quiet(t)
  const [row] = await t.select().from(s.mcpTokens).where(and(eq(s.mcpTokens.hash, hashToken(token)), isNull(s.mcpTokens.revokedAt)))
  if (!row) return null
  const [client] = await t.select().from(s.aiClients).where(eq(s.aiClients.id, row.clientId))
  if (!client) return null
  const now = new Date()
  await t.update(s.mcpTokens).set({ lastUsedAt: now }).where(eq(s.mcpTokens.id, row.id))
  await t.update(s.aiClients).set({ lastSeenAt: now }).where(eq(s.aiClients.id, client.id))
  // First call from this client, or the first in a while: let open pages refresh their indicator.
  if (!client.lastSeenAt || now.getTime() - client.lastSeenAt.getTime() > 20_000) {
    if (!client.lastSeenAt) await notify(t, `${client.name} connected`, `${client.name} made its first call to the Factory MCP.`, 'ai-control', 'success')
    await bump(t)
  }
  return { clientId: client.id, accountId: row.accountId }
}

// ---------------------------------------------------------------------------------------------
// Review of AI-created records
// ---------------------------------------------------------------------------------------------

export type ReviewKind = 'business' | 'entity' | 'relationship' | 'knowledge' | 'sharedCost'
const TABLE = { business: s.businesses, entity: s.entities, relationship: s.relationships, knowledge: s.knowledge, sharedCost: s.sharedCosts } as const
const LABEL: Record<ReviewKind, string> = { business: 'business', entity: 'organization', relationship: 'relationship', knowledge: 'preference', sharedCost: 'shared cost' }

async function pendingRow(t: Tx, kind: ReviewKind, id: string) {
  const table = TABLE[kind]
  const [row] = await t.select().from(table).where(eq(table.id, id))
  return row as (Record<string, unknown> & { id: string; review: string; source: string; sourceRunId: string | null }) | undefined
}
const nameOf = (kind: ReviewKind, row: Record<string, unknown>) =>
  kind === 'relationship' ? `${row.from} → ${row.to} (${row.type})` : String(row.name ?? row.title ?? row.id)

export async function acceptRecord(t: Tx, kind: ReviewKind, id: string): Promise<Result> {
  const row = await pendingRow(t, kind, id)
  if (!row || row.review !== 'pending') return fail('That record is not waiting for review.')
  const table = TABLE[kind]
  await t.update(table).set({ review: 'accepted' } as never).where(eq(table.id, id))
  if (kind === 'business') await t.update(s.businesses).set({ stageSince: new Date() }).where(eq(s.businesses.id, id))
  if (kind === 'business' && row.kind !== 'proposed') await ensureBusinessReview(t, { id, kind: 'business', name: nameOf(kind, row) })
  if (kind === 'entity' && row.kind === 'external') await ensureBusinessReview(t, { id, kind: 'external', name: nameOf(kind, row) })
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder accepted ${LABEL[kind]} “${nameOf(kind, row)}” proposed by ${row.source}${row.sourceRunId ? ` in run ${row.sourceRunId}` : ''}` })
  await bump(t)
  return ok()
}

export async function deleteRecord(t: Tx, kind: ReviewKind, id: string): Promise<Result> {
  const row = await pendingRow(t, kind, id)
  if (!row || row.review !== 'pending') return fail('Only records waiting for review can be deleted here.')
  const table = TABLE[kind]
  await t.delete(table).where(eq(table.id, id))
  // A pending relationship to a deleted record has nothing to point at.
  if (kind === 'business' || kind === 'entity') await t.delete(s.relationships).where(and(eq(s.relationships.review, 'pending'), or(eq(s.relationships.from, id), eq(s.relationships.to, id))))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder deleted ${LABEL[kind]} “${nameOf(kind, row)}” proposed by ${row.source}${row.sourceRunId ? ` in run ${row.sourceRunId}` : ''}` })
  await bump(t)
  return ok()
}

export type PendingBusinessPatch = Partial<{ name: string; kind: 'owned' | 'internal' | 'managed' | 'proposed'; stage: Stage; tagline: string; description: string; url: string | null; budget: number | null; founderHours: number | null; costs: { infra: number; ai: number; marketing: number; tools: number } | null; costsBasis: 'actual' | 'estimate' | null }>
export type PendingEntityPatch = Partial<{ name: string; kind: 'client' | 'external' | 'channel'; tagline: string; description: string; url: string | null }>
export type PendingKnowledgePatch = Partial<{ title: string; summary: string; body: string }>
export type PendingSharedCostPatch = Partial<{ name: string; category: string; amount: number; basis: 'actual' | 'estimate' }>

/** Founder edits to a record before accepting it. Revenue and customers are not editable here either. */
export async function editRecord(t: Tx, kind: ReviewKind, id: string, patch: Record<string, unknown>): Promise<Result> {
  const row = await pendingRow(t, kind, id)
  if (!row || row.review !== 'pending') return fail('Only records waiting for review can be edited here.')
  const allowed: Record<ReviewKind, string[]> = {
    business: ['name', 'kind', 'stage', 'tagline', 'description', 'url', 'budget', 'founderHours', 'costs', 'costsBasis'],
    entity: ['name', 'kind', 'tagline', 'description', 'url'],
    relationship: ['type', 'label'],
    knowledge: ['title', 'summary', 'body'],
    sharedCost: ['name', 'category', 'amount', 'basis'],
  }
  const p = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed[kind].includes(k)))
  if (!Object.keys(p).length) return fail('Nothing to change.')
  if (kind === 'business') {
    if (p.stage && !STAGES.includes(p.stage as Stage)) return fail('Unknown stage.')
    if (p.kind && !['owned', 'internal', 'managed', 'proposed'].includes(String(p.kind))) return fail('A business is owned, internal, managed or proposed.')
    if (p.costs && !p.costsBasis && !row.costsBasis) return fail('Label the costs as actual or estimate.')
    if (typeof p.name === 'string') p.mark = initials(p.name)
  }
  if (kind === 'entity' && p.kind && !['client', 'external', 'channel'].includes(String(p.kind))) return fail('An organization is a consulting client, an external relationship or a channel.')
  if (kind === 'knowledge' && typeof p.summary === 'string' && !('body' in p)) p.body = p.summary
  const table = TABLE[kind]
  await t.update(table).set(p as never).where(eq(table.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder edited ${LABEL[kind]} “${nameOf(kind, row)}” before review: ${Object.keys(p).join(', ')}` })
  await bump(t)
  return ok()
}

export async function acceptAll(t: Tx): Promise<Result> {
  const kinds: ReviewKind[] = ['business', 'entity', 'relationship', 'knowledge', 'sharedCost']
  let n = 0
  for (const kind of kinds) {
    const table = TABLE[kind]
    const rows = await t.select({ id: table.id }).from(table).where(eq(table.review, 'pending'))
    for (const r of rows) { const res = await acceptRecord(t, kind, r.id); if (res.ok) n++ }
  }
  return ok(n ? [{ text: `Accepted ${n} record${n === 1 ? '' : 's'}`, tone: 'success' }] : [])
}

// ---------------------------------------------------------------------------------------------
// Template library
// ---------------------------------------------------------------------------------------------

export type TemplateKind = 'routine' | 'agent' | 'playbook' | 'policy'
const TEMPLATE_TABLE = { routine: s.routines, agent: s.agents, playbook: s.playbooks, policy: s.policies } as const

/** Adopt a template (it becomes part of the company), or put it back in the library. */
export async function setTemplate(t: Tx, kind: TemplateKind, id: string, adopt: boolean, clientId?: ClientId | null): Promise<Result> {
  const table = TEMPLATE_TABLE[kind]
  const [row] = (await t.select().from(table).where(eq(table.id, id))) as { id: string; name?: string; role?: string; state: string; locked?: boolean }[]
  if (!row) return fail('Unknown template.')
  if (kind === 'policy' && row.locked && !adopt) return fail('This policy cannot be turned off.')
  if (kind === 'routine' && id === 'r-setup' && !adopt) return fail('The setup routine stays available.')
  const name = row.name ?? row.role ?? id
  if (kind === 'routine') {
    const [r] = await t.select().from(s.routines).where(eq(s.routines.id, id))
    await t.update(s.routines).set({ state: adopt ? 'adopted' : 'template', enabled: adopt, setupDone: false, suggestedBy: null, ...(clientId !== undefined ? { clientId } : {}) }).where(eq(s.routines.id, id))
    // A routine runs as an agent role, so adopting it adopts its role too.
    if (adopt && r) await t.update(s.agents).set({ state: 'adopted', suggestedBy: null, status: 'active' }).where(and(eq(s.agents.id, r.agentId), inArray(s.agents.state, ['template', 'suggested'])))
  } else if (kind === 'agent') {
    await t.update(s.agents).set({ state: adopt ? 'adopted' : 'template', suggestedBy: null, status: adopt ? 'active' : 'idle' }).where(eq(s.agents.id, id))
  } else if (kind === 'playbook') {
    await t.update(s.playbooks).set({ state: adopt ? 'adopted' : 'template', suggestedBy: null }).where(eq(s.playbooks.id, id))
  } else {
    await t.update(s.policies).set({ state: adopt ? 'adopted' : 'template', suggestedBy: null, enabled: adopt }).where(eq(s.policies.id, id))
  }
  if (adopt) await reach(t, 5)
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder ${adopt ? 'adopted' : row.state === 'suggested' ? 'dismissed the suggestion of' : 'removed'} ${kind} “${name}”${adopt && clientId ? ` (runs in ${clientId})` : adopt && kind === 'routine' && clientId === null ? ' (unassigned)' : ''}` })
  await bump(t)
  return ok()
}

// ---------------------------------------------------------------------------------------------
// Records created by AI clients through the MCP (always pending review)
// ---------------------------------------------------------------------------------------------

export const slug = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
export const initials = (name: string) => (name.match(/[A-Za-z0-9]+/g) ?? [name]).slice(0, 2).map((w) => w[0]).join('').toUpperCase().slice(0, 2) || name.slice(0, 2).toUpperCase()
export const hueOf = (name: string) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)

export async function idTaken(t: Tx, id: string) {
  if (id === 'company' || id === 'factory' || id === 'portfolio' || id === 'shared') return true
  const [b] = await t.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.id, id))
  const [e] = await t.select({ id: s.entities.id }).from(s.entities).where(eq(s.entities.id, id))
  return Boolean(b || e)
}

export async function nextSort(t: Tx, table: typeof s.businesses | typeof s.entities | typeof s.sharedCosts) {
  const [row] = await t.select({ m: sql<number>`coalesce(max(${table.sortOrder}), 0)::int` }).from(table)
  return row.m + 1
}

export async function logAiCreate(t: Tx, client: { id: string; name: string }, what: string) {
  await logActivity(t, { agentId: 'coo', biz: 'portfolio', text: `${client.name} proposed ${what}. Waiting for your review.`, kind: 'info' })
}

export const ENTITY_KINDS: EntityKind[] = ['client', 'external', 'channel']
export { ok as okResult }
