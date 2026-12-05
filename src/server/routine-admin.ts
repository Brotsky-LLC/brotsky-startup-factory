import 'server-only'
/**
 * Routine create, update and removal requested by AI clients over the Factory MCP.
 *
 * An AI never changes a routine directly: each request becomes an approval carrying the exact change
 * (`approvals.action`). When the founder approves it, applyRoutineAction makes the change. The
 * request is validated twice: when it is filed and again when it is applied, because the routine or
 * the tool catalogue may have changed in between.
 */
import { and, desc, eq, sql } from 'drizzle-orm'
import * as s from '@/db/schema'
import type { Tx } from '@/server/engine'
import { describeCadence, parseSchedule } from '@/lib/cadence'
import { ROUTINES } from '@/data/agents'
import { SETUP_ROUTINE, type ClientId, type RoutineSpec } from '@/data/control'
import type { Autonomy } from '@/data/core'

/** Fields a request may set. Steps, tools and writes become the routine's spec. */
export type RoutineFields = {
  name?: string
  schedule?: string
  steps?: string[]
  tools?: string[]
  writes?: string
  condition?: string
  agentId?: string
  autonomy?: Autonomy
  clientId?: ClientId | null
  accountId?: string | null
  businessId?: string | null
  priority?: number
  maxMinutes?: number
  enabled?: boolean
}
export type RoutineAction =
  | { kind: 'routine.create'; fields: RoutineFields & { name: string; schedule: string; steps: string[] } }
  | { kind: 'routine.update'; routineId: string; fields: RoutineFields }
  | { kind: 'routine.remove'; routineId: string }

/** Built-in routines are returned to the template library instead of deleted. */
const BUILT_IN = new Set([SETUP_ROUTINE.id, ...ROUTINES.map((r) => r.id)])
/** Every routine may report on its runs; these are added to any tool list. */
const ALWAYS = ['start_run', 'finish_run']

class Invalid extends Error {}
const invalid = (m: string): never => { throw new Invalid(m) }
export const isInvalid = (e: unknown): e is Error => e instanceof Invalid

type RoutineRow = typeof s.routines.$inferSelect

/** Checks a request against the current data. Returns readable lines describing the change. */
export async function validateRoutineAction(t: Tx, a: RoutineAction): Promise<{ lines: string[]; title: string; current: RoutineRow | null }> {
  let current: RoutineRow | null = null
  if (a.kind !== 'routine.create') {
    const [r] = await t.select().from(s.routines).where(eq(s.routines.id, a.routineId))
    if (!r) invalid(`No routine with id "${a.routineId}".`)
    if (r.id === SETUP_ROUTINE.id) invalid('Company setup is managed by onboarding and cannot be changed or removed over the MCP.')
    if (r.state !== 'adopted') invalid(`“${r.name}” is a template, not an adopted routine. Use propose_routine to create a routine from scratch, or ask the founder to adopt the template.`)
    if (r.businessChecksActive && (a.kind === 'routine.remove' || Object.keys(a.fields).some((key) => a.fields[key as keyof RoutineFields] !== undefined && key !== 'enabled'))) {
      invalid('Manage this consolidated routine on its business page.')
    }
    current = r
  }
  if (a.kind === 'routine.remove') return { current, title: `Remove routine “${current!.name}”`, lines: [BUILT_IN.has(current!.id) ? 'Returns the built-in routine to the template library (it stops running).' : 'Deletes the routine. Its run history stays.'] }

  const f = a.fields
  const lines: string[] = []
  const show = (label: string, next: unknown, prev?: unknown) => lines.push(prev === undefined ? `${label}: ${fmt(next)}` : `${label}: ${fmt(prev)} → ${fmt(next)}`)
  if (a.kind === 'routine.update' && !Object.values(f).some((v) => v !== undefined)) invalid('Nothing to change. Pass at least one field.')
  if (f.schedule !== undefined) {
    const c = parseSchedule(f.schedule)
    if (c.kind === 'manual' && !/on demand|manual/i.test(f.schedule)) invalid(`${c.reason}. Write it like "Every day, 7:00 AM", "Mondays, 6:00 AM", "Weekdays at 9:00 AM", "1st of each month", "Every 4 hours", or "On demand".`)
    show('Schedule', `${f.schedule} (read as: ${describeCadence(c)})`, current?.schedule)
  }
  if (f.tools !== undefined) {
    const known = new Set((await t.select({ name: s.factoryTools.name }).from(s.factoryTools)).map((x) => x.name))
    const unknown = f.tools.filter((x) => !known.has(x))
    if (unknown.length) invalid(`Unknown tools: ${unknown.join(', ')}. Use names from tools/list.`)
    show('Tools', withAlways(f.tools).join(', '), current?.spec?.tools.join(', '))
  }
  if (f.agentId !== undefined) {
    const [agent] = await t.select({ id: s.agents.id, role: s.agents.role }).from(s.agents).where(eq(s.agents.id, f.agentId))
    if (!agent) invalid(`No agent role with id "${f.agentId}".`)
    show('Agent role', agent.role, current?.agentId)
  }
  if (f.clientId !== undefined && f.clientId !== null) {
    const [client] = await t.select({ id: s.aiClients.id, name: s.aiClients.name }).from(s.aiClients).where(eq(s.aiClients.id, f.clientId))
    if (!client) invalid(`No AI client "${f.clientId}".`)
  }
  if (f.accountId) {
    const [acct] = await t.select().from(s.aiClientAccounts).where(eq(s.aiClientAccounts.id, f.accountId))
    if (!acct || (f.clientId && acct.clientId !== f.clientId)) invalid('That AI account does not exist for this client.')
  }
  if (f.clientId !== undefined) show('Runs in', f.clientId ? `${f.clientId}${f.accountId ? ` · account ${f.accountId}` : ''}` : 'Unassigned', current ? `${current.clientId ?? 'Unassigned'}${current.accountId ? ` · account ${current.accountId}` : ''}` : undefined)
  if (f.businessId) {
    const [biz] = await t.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.id, f.businessId))
    const [ent] = biz ? [] : await t.select({ id: s.entities.id }).from(s.entities).where(and(eq(s.entities.id, f.businessId), eq(s.entities.kind, 'external')))
    if (!biz && !ent) invalid(`No business or external organization with id "${f.businessId}".`)
    show('Business', f.businessId, current?.spec?.subject?.id)
  }
  if (f.name !== undefined) show('Name', f.name, current?.name)
  if (f.autonomy !== undefined) show('Autonomy', `L${f.autonomy}`, current ? `L${current.autonomy}` : undefined)
  if (f.condition !== undefined) show('Condition', f.condition, current?.condition)
  if (f.writes !== undefined) show('What it changes', f.writes, current?.spec?.writes)
  if (f.priority !== undefined) show('Priority', f.priority, current?.priority)
  if (f.maxMinutes !== undefined) show('Claim length (minutes)', f.maxMinutes, current?.maxMinutes)
  if (f.enabled !== undefined) show('Enabled', f.enabled ? 'yes' : 'no', current ? (current.enabled ? 'yes' : 'no') : undefined)
  if (f.steps !== undefined) lines.push(`Steps:\n${f.steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}`)
  const title = a.kind === 'routine.create' ? `New routine “${f.name}”` : `Change routine “${current!.name}”`
  return { lines, title, current }
}

/** A pending request for the same routine and kind, so a client does not file it twice. */
export async function pendingDuplicate(t: Tx, a: RoutineAction) {
  const key = a.kind === 'routine.create' ? sql`${s.approvals.action}->'fields'->>'name' = ${a.fields.name}` : sql`${s.approvals.action}->>'routineId' = ${a.routineId}`
  const [dup] = await t.select({ id: s.approvals.id, title: s.approvals.title }).from(s.approvals)
    .where(and(eq(s.approvals.status, 'pending'), sql`${s.approvals.action}->>'kind' = ${a.kind}`, key)).orderBy(desc(s.approvals.createdAt)).limit(1)
  return dup
}

/** Makes an approved change. Returns a line for the founder's toast. */
export async function applyRoutineAction(t: Tx, a: RoutineAction): Promise<string> {
  const { current } = await validateRoutineAction(t, a)
  if (a.kind === 'routine.remove') {
    const r = current!
    await t.update(s.routineRuns).set({ status: 'stopped', state: null, finishedAt: new Date(), summary: 'Stopped: the routine was removed.' }).where(and(eq(s.routineRuns.routineId, r.id), eq(s.routineRuns.status, 'running')))
    if (BUILT_IN.has(r.id)) {
      await t.update(s.routines).set({ state: 'template', enabled: false, clientId: null, accountId: null, setupDone: false, nextDueAt: null }).where(eq(s.routines.id, r.id))
      return `“${r.name}” is back in the template library.`
    }
    await t.delete(s.routines).where(eq(s.routines.id, r.id))
    return `Removed “${r.name}”.`
  }
  const f = a.fields
  if (a.kind === 'routine.create') {
    const f = a.fields
    const [{ m }] = await t.select({ m: sql<number>`coalesce(max(${s.routines.sortOrder}), 0)::int` }).from(s.routines)
    const subject = await subjectOf(t, f.businessId)
    const id = `r-${slug(f.name)}-${Math.random().toString(36).slice(2, 6)}`
    await t.insert(s.routines).values({
      id, sortOrder: m + 1, name: f.name, schedule: f.schedule, trigger: 'Schedule', condition: f.condition ?? 'Always', agentId: f.agentId ?? 'ops',
      budget: 0, autonomy: f.autonomy ?? 2, enabled: f.enabled ?? true, lastRun: null, nextRun: '', notify: 'Briefing', scope: subject?.name ?? 'Portfolio',
      clientId: f.clientId ?? null, accountId: f.accountId ?? null, setupDone: false, priority: f.priority ?? 0, maxMinutes: f.maxMinutes ?? 45,
      spec: { when: f.schedule, writes: f.writes ?? 'A run summary in Startup Factory.', tools: withAlways(f.tools ?? []), steps: f.steps, ...(subject && { subject: { id: subject.id, kind: subject.kind } }) },
      state: 'adopted',
    })
    return `Created “${f.name}”${f.clientId ? '' : '. Assign it to an AI client in AI Control so it runs'}.`
  }
  const r = current!
  const prev: RoutineSpec = r.spec ?? { when: r.schedule, writes: 'A run summary in Startup Factory.', tools: ALWAYS, steps: [] }
  const subject = f.businessId !== undefined ? await subjectOf(t, f.businessId) : undefined
  const spec: RoutineSpec = {
    ...prev,
    ...(f.schedule !== undefined && { when: f.schedule }),
    ...(f.steps !== undefined && { steps: f.steps }),
    ...(f.tools !== undefined && { tools: withAlways(f.tools) }),
    ...(f.writes !== undefined && { writes: f.writes }),
    ...(subject !== undefined && (subject ? { subject: { id: subject.id, kind: subject.kind } } : { subject: undefined })),
  }
  const rescheduled = (f.schedule !== undefined && f.schedule !== r.schedule) || (f.enabled === true && !r.enabled)
  await t.update(s.routines).set({
    ...(f.name !== undefined && { name: f.name }),
    ...(f.schedule !== undefined && { schedule: f.schedule }),
    ...(f.condition !== undefined && { condition: f.condition }),
    ...(f.agentId !== undefined && { agentId: f.agentId }),
    ...(f.autonomy !== undefined && { autonomy: f.autonomy }),
    ...(f.clientId !== undefined && { clientId: f.clientId, accountId: f.accountId ?? null, setupDone: false }),
    ...(f.priority !== undefined && { priority: f.priority }),
    ...(f.maxMinutes !== undefined && { maxMinutes: f.maxMinutes }),
    ...(f.enabled !== undefined && { enabled: f.enabled }),
    ...(subject !== undefined && { scope: subject?.name ?? 'Portfolio' }),
    ...(rescheduled && { nextDueAt: null }),
    spec, version: r.version + 1,
  }).where(eq(s.routines.id, r.id))
  return `Updated “${f.name ?? r.name}”.`
}

async function subjectOf(t: Tx, id: string | null | undefined) {
  if (!id) return null
  const [biz] = await t.select({ id: s.businesses.id, name: s.businesses.name }).from(s.businesses).where(eq(s.businesses.id, id))
  if (biz) return { ...biz, kind: 'business' as const }
  const [ent] = await t.select({ id: s.entities.id, name: s.entities.name }).from(s.entities).where(eq(s.entities.id, id))
  return ent ? { ...ent, kind: 'external' as const } : null
}

const withAlways = (tools: string[]) => Array.from(new Set([...ALWAYS.slice(0, 1), ...tools.filter((x) => !ALWAYS.includes(x)), ...ALWAYS.slice(1)]))
const slug = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'routine'
const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v))
