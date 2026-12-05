import 'server-only'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { canSchedule } from '@/data/clients'
import { db, type Tx } from '@/db'
import * as s from '@/db/schema'
import {
  businessGoalCycleInputSchema, businessGoalInputSchema, businessGoalState, businessGoalToday,
  type BusinessGoal, type BusinessGoalCycle, type BusinessGoalCycleInput, type BusinessGoalStatus,
} from '@/lib/business-goals'
import { audit, bump, type Result } from '@/server/engine'

const goalView = ({ updatedAt, ...row }: typeof s.businessGoals.$inferSelect): BusinessGoal => ({ ...row, updatedAt: updatedAt.toISOString() })
const cycleView = ({ businessId: _businessId, createdAt, ...row }: typeof s.businessGoalCycles.$inferSelect): BusinessGoalCycle => ({ ...row, createdAt: createdAt.toISOString() })

export async function readBusinessGoal(businessId: string): Promise<{ goal: BusinessGoal | null; cycles: BusinessGoalCycle[] }> {
  const [[goal], cycles] = await Promise.all([
    db.select().from(s.businessGoals).where(eq(s.businessGoals.businessId, businessId)),
    db.select().from(s.businessGoalCycles).where(eq(s.businessGoalCycles.businessId, businessId))
      .orderBy(desc(s.businessGoalCycles.createdAt), desc(s.businessGoalCycles.runId)).limit(20),
  ])
  return { goal: goal ? goalView(goal) : null, cycles: cycles.map(cycleView) }
}

function fail(message: string): Result<never> {
  return { ok: false, toasts: [{ text: message, tone: 'warning' }] }
}

async function goalBusiness(t: Tx, businessId: string) {
  const [business] = await t.select({ name: s.businesses.name }).from(s.businesses).where(and(
    eq(s.businesses.id, businessId), eq(s.businesses.review, 'accepted'), inArray(s.businesses.kind, ['owned', 'internal', 'managed']),
  )).for('update')
  return business
}

async function factoryTimeZone(t: Tx) {
  const [settings] = await t.select({ timeZone: s.settings.timeZone }).from(s.settings).where(eq(s.settings.id, 1))
  return settings?.timeZone ?? 'UTC'
}

async function checkIssue(t: Tx, businessId: string, checkId: string | null, verifyRunner: boolean) {
  const [routine] = await t.select().from(s.routines).where(and(
    eq(s.routines.state, 'adopted'), eq(s.routines.businessChecksActive, true),
    sql`${s.routines.spec} #>> '{subject,id}' = ${businessId}`,
    sql`${s.routines.spec} #>> '{subject,kind}' = 'business'`,
  )).orderBy(asc(s.routines.sortOrder)).limit(1).for('share')
  const check = routine?.businessChecks?.find((candidate) => candidate.id === checkId)
  if (!routine?.enabled || !check?.schedules.length || check.enabled === false) return 'Choose an enabled recurring check in the business routine.'
  if (!verifyRunner) return null

  if (!routine.clientId || !canSchedule(routine.clientId) || routine.autonomy < 2) return 'Assign this business routine to a scheduled AI account at autonomy L2 or higher.'
  const [[client], [account], [recent]] = await Promise.all([
    t.select().from(s.aiClients).where(eq(s.aiClients.id, routine.clientId)),
    routine.accountId ? t.select().from(s.aiClientAccounts).where(and(
      eq(s.aiClientAccounts.id, routine.accountId), eq(s.aiClientAccounts.clientId, routine.clientId),
    )) : [],
    t.select({ at: s.runnerCheckins.at }).from(s.runnerCheckins).where(and(
      eq(s.runnerCheckins.clientId, routine.clientId),
      routine.accountId ? eq(s.runnerCheckins.accountId, routine.accountId) : sql`${s.runnerCheckins.accountId} IS NULL`,
      sql`${s.runnerCheckins.at} > now() - interval '2 hours'`,
      sql`(${s.runnerCheckins.routineIds} IS NULL OR ${s.runnerCheckins.routineIds} ? ${routine.id})`,
    )).limit(1),
  ])
  if (!client?.connected || !client.write || (routine.accountId && (!account?.connected || !account.write))) return 'The assigned runner needs an active connection with write access.'
  return recent ? null : 'Run the hourly Factory task once with this business in scope, then activate the goal.'
}

export async function saveBusinessGoal(t: Tx, businessId: string, input: unknown, expectedRevision?: number | null): Promise<Result<BusinessGoal>> {
  const parsed = businessGoalInputSchema.safeParse(input)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Enter a valid business goal.')
  const business = await goalBusiness(t, businessId)
  if (!business) return fail('That business is unavailable.')
  const [current] = await t.select().from(s.businessGoals).where(eq(s.businessGoals.businessId, businessId))
  if (expectedRevision !== undefined && expectedRevision !== (current?.revision ?? null)) return fail('This goal changed. Review the latest version and try again.')

  const now = new Date()
  const today = businessGoalToday(now, await factoryTimeZone(t))
  const { baseline, latest, checkId } = parsed.data
  if ((baseline && baseline.observedOn > today) || (latest && latest.observedOn > today)) return fail('Use a date on or before today for metric observations.')
  if (current?.status === 'active') {
    const issue = await checkIssue(t, businessId, checkId, false)
    if (issue) return fail(issue)
  }
  const updatedAt = new Date()
  const [row] = current
    ? await t.update(s.businessGoals).set({ ...parsed.data, revision: current.revision + 1, updatedAt }).where(eq(s.businessGoals.businessId, businessId)).returning()
    : await t.insert(s.businessGoals).values({ ...parsed.data, businessId, updatedAt }).returning()
  await audit(t, { actor: 'founder', kind: 'decision', text: `${current ? 'Updated' : 'Added'} business goal for ${business.name}`, args: { businessId, revision: row.revision } })
  await bump(t)
  return { ok: true, toasts: [{ text: 'Business goal saved.', tone: 'success' }], data: goalView(row) }
}

export async function setBusinessGoalStatus(t: Tx, businessId: string, status: Exclude<BusinessGoalStatus, 'draft'>, expectedRevision?: number): Promise<Result<BusinessGoal>> {
  if (status !== 'active' && status !== 'paused') return fail('Choose a valid goal status.')
  const business = await goalBusiness(t, businessId)
  if (!business) return fail('That business is unavailable.')
  const [current] = await t.select().from(s.businessGoals).where(eq(s.businessGoals.businessId, businessId))
  if (!current) return fail('Save a goal before changing its status.')
  if (expectedRevision !== undefined && expectedRevision !== current.revision) return fail('This goal changed. Review the latest version and try again.')
  if (current.status === status) return { ok: true, toasts: [], data: goalView(current) }

  if (status === 'active') {
    const state = businessGoalState(goalView({ ...current, status }), new Date(), await factoryTimeZone(t))
    if (state === 'expired') return fail('Set a deadline on or after today to activate this goal.')
    if (state === 'target_met') return fail('The recorded metric already meets this goal. Update the target to resume work.')
    const issue = await checkIssue(t, businessId, current.checkId, true)
    if (issue) return fail(issue)
  }
  const [row] = await t.update(s.businessGoals).set({ status, revision: current.revision + 1, updatedAt: new Date() })
    .where(eq(s.businessGoals.businessId, businessId)).returning()
  await audit(t, { actor: 'founder', kind: 'decision', text: `${status === 'active' ? 'Activated' : 'Paused'} business goal for ${business.name}`, args: { businessId, revision: row.revision } })
  await bump(t)
  return { ok: true, toasts: [{ text: status === 'active' ? 'Business goal active.' : 'Business goal paused.', tone: 'success' }], data: goalView(row) }
}

/** Returns goal context only for a run whose claimed checks include the goal's current revision. */
export async function getRunGoal(t: Tx, businessId: string, dueCheckIds: readonly string[], runStartedAt: Date, now: Date, timeZone: string, { lock = false }: { lock?: boolean } = {}): Promise<{ goal: BusinessGoal; previous: BusinessGoalCycle | null } | null> {
  if (!dueCheckIds.length) return null
  const query = t.select().from(s.businessGoals).where(and(eq(s.businessGoals.businessId, businessId), eq(s.businessGoals.status, 'active')))
  const [row] = await (lock ? query.for('update') : query)
  if (!row?.checkId || !dueCheckIds.includes(row.checkId) || row.updatedAt > runStartedAt) return null
  const goal = goalView(row)
  if (businessGoalState(goal, now, timeZone) !== 'active') return null
  const [previous] = await t.select().from(s.businessGoalCycles).where(eq(s.businessGoalCycles.businessId, businessId))
    .orderBy(desc(s.businessGoalCycles.createdAt), desc(s.businessGoalCycles.runId)).limit(1)
  return { goal, previous: previous ? cycleView(previous) : null }
}

type CycleContext = { businessId: string; runId: string; revision: number; priorRunId: string | null }

/** The runner calls this after locking and validating the goal with getRunGoal. */
export async function recordBusinessGoalCycle(t: Tx, context: CycleContext, input: BusinessGoalCycleInput): Promise<{ recorded: boolean }> {
  const result = businessGoalCycleInputSchema.parse(input)
  const [row] = await t.insert(s.businessGoalCycles).values({ ...context, ...result })
    .onConflictDoNothing({ target: s.businessGoalCycles.runId }).returning({ runId: s.businessGoalCycles.runId })
  return { recorded: !!row }
}
