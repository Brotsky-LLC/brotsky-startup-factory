import 'server-only'
/**
 * Company records the founder enters by hand, for a factory with no AI client connected (or when the
 * founder prefers typing to an interview). Same rules as the MCP setup tools: no revenue, customers
 * or health; the stage gate applies; costs are labeled actual or estimate; nothing is invented. The
 * founder is the reviewer, so these are accepted directly, with provenance "founder".
 */
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import * as s from '@/db/schema'
import { STAGES, type Stage } from '@/data/core'
import { audit, bump, ensureBusinessReview, logActivity, stageGate, uid, type Result, type Tx } from './engine'
import { hueOf, idTaken, initials, nextSort, slug } from './setup'
import { currentUserId } from './session'

const ok = (text: string): Result => ({ ok: true, toasts: [{ text, tone: 'success' }] })
const fail = (text: string): Result => ({ ok: false, toasts: [{ text, tone: 'warning' }] })
const money = z.number().min(0).max(1_000_000)

const business = z.object({
  name: z.string().trim().min(1, 'Give it a name.').max(80),
  kind: z.enum(['owned', 'internal', 'managed', 'proposed']),
  stage: z.enum(STAGES as unknown as [Stage, ...Stage[]]),
  description: z.string().trim().min(1, 'Add a one-line description.').max(1200),
  url: z.union([z.literal(''), z.string().trim().url('That URL does not look right.').max(300)]).optional(),
  costs: z.object({ infra: money.optional(), ai: money.optional(), marketing: money.optional(), tools: money.optional() }).strict().optional(),
  costsBasis: z.enum(['actual', 'estimate']).optional(),
  budget: money.nullable().optional(),
}).strict()
const entity = z.object({ name: z.string().trim().min(1, 'Give it a name.').max(80), kind: z.enum(['client', 'external', 'channel']), description: z.string().trim().min(1, 'Add a one-line description.').max(1200) }).strict()
const relationship = z.object({ from: z.string().min(1), to: z.string().min(1), type: z.enum(['ownership', 'infrastructure', 'data', 'marketing', 'external']), label: z.string().trim().min(2, 'Add a short label.').max(80) }).strict()
const sharedCost = z.object({ name: z.string().trim().min(2, 'Name the cost.').max(80), category: z.enum(['infra', 'ai', 'marketing', 'tools']), amount: money, basis: z.enum(['actual', 'estimate']) }).strict()
const preference = z.object({ title: z.string().trim().min(3, 'Give it a short title.').max(160), summary: z.string().trim().min(1, 'Write the preference.').max(600) }).strict()

export const MANUAL = { business, entity, relationship, sharedCost, preference }
export type ManualKind = keyof typeof MANUAL
export type ManualInput = { [K in ManualKind]: z.input<(typeof MANUAL)[K]> }

/** Revenue, customers and health cannot be entered here either: they come only from a connected billing source. */
const FORBIDDEN = ['mrr', 'revenue', 'customers', 'payingCustomers', 'revenueConnected', 'paid', 'health']

export async function addRecord<K extends ManualKind>(t: Tx, kind: K, raw: unknown, actorLabel = 'Founder'): Promise<Result> {
  if (raw && typeof raw === 'object') for (const k of FORBIDDEN) if (k in raw) return fail(`${k} cannot be entered. Revenue and customers stay Unverified until a billing source is connected.`)
  const parsed = MANUAL[kind].safeParse(raw)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Check the form.')
  const now = { source: 'founder', sourceRunId: null, createdBy: currentUserId(), review: 'accepted' as const }

  if (kind === 'business') {
    const i = parsed.data as z.output<typeof business>
    const id = slug(i.name)
    if (!id) return fail('Give the business a name with letters or digits.')
    if (await idTaken(t, id)) return fail(`Something called “${i.name}” already exists.`)
    const gate = stageGate({ name: i.name, kind: i.kind, customers: null }, i.stage)
    if (gate) return fail(gate)
    const given = Object.fromEntries(Object.entries(i.costs ?? {}).filter(([, v]) => v !== undefined)) as Record<string, number>
    const hasCosts = Object.keys(given).length > 0
    if (hasCosts && !i.costsBasis) return fail('Say whether the costs are actual or an estimate.')
    const costs = hasCosts ? { infra: 0, ai: 0, marketing: 0, tools: 0, ...given } : null
    const [settings] = await t.select({ defaultAutonomy: s.settings.defaultAutonomy }).from(s.settings).where(eq(s.settings.id, 1))
    await t.insert(s.businesses).values({
      id, sortOrder: await nextSort(t, s.businesses), name: i.name, kind: i.kind, url: i.url || null, mark: initials(i.name), hue: hueOf(i.name),
      tagline: '', description: i.description, ecosystemRole: '', stage: i.stage, progress: null, autonomy: settings?.defaultAutonomy ?? 2, health: 'unknown', reviewClass: 'Experiment',
      budget: i.budget ?? null, costs, costsBasis: costs ? i.costsBasis! : null, revenueConnected: false, mrr: null, customers: null, founderHours: null,
      agentIds: [], blockers: [], nextAction: '', ageDays: null, objectives: [], risks: [], growth: null, eng: null, sim: null, simulated: false, internalSavingsHrs: null, ...now,
    })
    if (i.kind !== 'proposed') await ensureBusinessReview(t, { id, kind: 'business', name: i.name })
    for (const [category, amount] of Object.entries(given)) await t.insert(s.costEntries).values({ biz: id, category, amount, basis: i.costsBasis!, note: 'Entered by the founder during setup', source: 'founder' })
    await done(t, actorLabel, `added the business “${i.name}” (${i.kind}, ${i.stage})`, id)
    return ok(`${i.name} added.`)
  }
  if (kind === 'entity') {
    const i = parsed.data as z.output<typeof entity>
    const id = slug(i.name)
    if (!id) return fail('Give the organization a name with letters or digits.')
    if (await idTaken(t, id)) return fail(`Something called “${i.name}” already exists.`)
    await t.insert(s.entities).values({ id, sortOrder: await nextSort(t, s.entities), name: i.name, kind: i.kind, url: null, mark: initials(i.name), hue: hueOf(i.name), tagline: '', description: i.description, ...now })
    if (i.kind === 'external') await ensureBusinessReview(t, { id, kind: 'external', name: i.name })
    await done(t, actorLabel, `added the organization “${i.name}” (${i.kind})`)
    return ok(`${i.name} added.`)
  }
  if (kind === 'relationship') {
    const i = parsed.data as z.output<typeof relationship>
    if (i.from === i.to) return fail('A relationship needs two different records.')
    for (const id of [i.from, i.to]) {
      if (id === 'company') continue
      const [b] = await t.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.id, id))
      const [e] = await t.select({ id: s.entities.id }).from(s.entities).where(eq(s.entities.id, id))
      if (!b && !e) return fail('Pick two records that exist.')
    }
    const [dup] = await t.select().from(s.relationships).where(and(eq(s.relationships.from, i.from), eq(s.relationships.to, i.to), eq(s.relationships.type, i.type)))
    if (dup) return fail('That relationship already exists.')
    await t.insert(s.relationships).values({ id: uid('rel'), from: i.from, to: i.to, type: i.type, label: i.label, ...now })
    await done(t, actorLabel, `connected ${i.from} → ${i.to} (${i.type}: ${i.label})`)
    return ok('Relationship added.')
  }
  if (kind === 'sharedCost') {
    const i = parsed.data as z.output<typeof sharedCost>
    await t.insert(s.sharedCosts).values({ id: uid('sc'), sortOrder: await nextSort(t, s.sharedCosts), name: i.name, category: i.category, amount: i.amount, basis: i.basis, ...now })
    await done(t, actorLabel, `added a shared ${i.category} cost “${i.name}” of $${i.amount}/month (${i.basis})`)
    return ok(`${i.name} added.`)
  }
  const i = parsed.data as z.output<typeof preference>
  const date = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  await t.insert(s.knowledge).values({ id: uid('k'), title: i.title, type: 'Founder preference', biz: 'Portfolio', date, summary: i.summary, body: i.summary, tags: ['founder'], usedBy: 0, ...now })
  await done(t, actorLabel, `saved the preference “${i.title}”`)
  return ok('Preference saved.')
}

async function done(t: Tx, who: string, what: string, biz = 'portfolio') {
  const text = `${who} ${what}`
  await audit(t, { actor: 'founder', kind: 'decision', text })
  await logActivity(t, { agentId: 'founder', biz, text, kind: 'founder' })
  await bump(t)
}
