import 'server-only'
/**
 * The runner loop: each AI client checks in hourly (check_in), claims due routines with start_run,
 * reports status while it works and closes each run with finish_run. This module holds the
 * scheduling side: due times, leases, abandoned runs and what check_in returns.
 */
import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm'
import * as s from '@/db/schema'
import * as E from '@/server/engine'
import type { Tx } from '@/server/engine'
import { describeCadence, firstDue, nextSlot, parseSchedule, scheduleTimeZone } from '@/lib/cadence'
import { dueBusinessChecks, nextBusinessCheck } from '@/lib/business-routine'
import type { PullRequestEvent } from '@/lib/pr-event'
import { getRoutineSpec } from '@/data/control'

type RoutineRow = typeof s.routines.$inferSelect
type RunRow = typeof s.routineRuns.$inferSelect
type ClientRow = typeof s.aiClients.$inferSelect

/** The onboarding routine. It runs in whichever client checks in first, until it finishes once. */
export const SETUP = 'r-setup'
/** Routines one check-in may take on, so one wake does not use up a plan's limits. */
export const MAX_ROUTINES_PER_WAKE = 3
/** A blocked run or one waiting on the founder keeps its claim this long. */
const PARKED_MS = 24 * 3_600_000
/** A failed or partial run is retried after this long, up to MAX_RETRIES times in a row. */
const RETRY_MS = 50 * 60_000
const MAX_RETRIES = 2

export const timeZoneOf = (r: Pick<RoutineRow, 'schedule'>, settingsTz: string | null | undefined) => scheduleTimeZone(r.schedule) ?? settingsTz ?? 'UTC'
export const minutes = (n: number) => n * 60_000

/** When a claim in this state runs out, counted from now. */
export function leaseUntil(r: Pick<RoutineRow, 'maxMinutes'>, state: s.RunState, now = new Date()) {
  return new Date(now.getTime() + (state === 'blocked' || state === 'waiting_approval' ? PARKED_MS : minutes(r.maxMinutes)))
}

/** Marks open runs whose lease ran out as abandoned. Their routines are due again. */
export async function sweepLeases(t: Tx, now = new Date()) {
  const expired = await t.update(s.routineRuns)
    .set({ status: 'abandoned', state: null, finishedAt: now, outcome: 'failed', summary: 'No status update before the claim ran out. Marked abandoned by the factory.' })
    .where(and(eq(s.routineRuns.status, 'running'), lt(s.routineRuns.leaseExpiresAt, now)))
    .returning()
  for (const run of expired) {
    await t.insert(s.routineRunSteps).values({ runId: run.id, text: 'Claim ran out with no status update. Marked abandoned; the routine is due again.', kind: 'abandoned' })
    await t.update(s.routines).set({ lastOutcome: 'failed' }).where(eq(s.routines.id, run.routineId))
    const [prev] = await t.select().from(s.routineRuns)
      .where(and(eq(s.routineRuns.routineId, run.routineId), ne(s.routineRuns.id, run.id), ne(s.routineRuns.status, 'running')))
      .orderBy(desc(s.routineRuns.startedAt)).limit(1)
    const [routine] = await t.select({ name: s.routines.name }).from(s.routines).where(eq(s.routines.id, run.routineId))
    if (prev?.status === 'abandoned') await E.notify(t, 'Routine keeps stalling', `“${routine?.name ?? run.routineId}” was abandoned twice in a row by ${run.clientId}. Check that client's scheduled task and usage limits.`, 'ai-control', 'warning')
  }
  return expired.length
}

/** Fills in the next due time for routines that do not have one yet (new, re-enabled or rescheduled). */
export async function ensureDueTimes(t: Tx, routines: RoutineRow[], settingsTz: string, now = new Date()) {
  for (const r of routines) {
    if (r.nextDueAt || r.id === 'r-pr') continue
    const cadence = parseSchedule(r.schedule)
    if (cadence.kind === 'once' && r.lastOutcome === 'done') continue
    const due = r.businessChecksActive && r.businessChecks ? nextBusinessCheck(r.businessChecks) : firstDue(cadence, now, timeZoneOf(r, settingsTz))
    if (!due) continue
    r.nextDueAt = due
    await t.update(s.routines).set({ nextDueAt: due }).where(eq(s.routines.id, r.id))
  }
}

/** After a run ends: when the routine is next due, and whether it is failing repeatedly. */
export async function nextDueAfter(t: Tx, routine: RoutineRow, run: RunRow, outcome: s.RunOutcome, settingsTz: string, now = new Date()) {
  const cadence = parseSchedule(routine.schedule)
  if (outcome === 'failed' || outcome === 'partial') {
    const recent = await t.select({ status: s.routineRuns.status, outcome: s.routineRuns.outcome }).from(s.routineRuns)
      .where(and(eq(s.routineRuns.routineId, routine.id), ne(s.routineRuns.id, run.id), ne(s.routineRuns.status, 'running')))
      .orderBy(desc(s.routineRuns.startedAt)).limit(MAX_RETRIES)
    const streak = recent.findIndex((x) => x.outcome !== 'failed' && x.outcome !== 'partial')
    const failuresBefore = streak === -1 ? recent.length : streak
    if (failuresBefore < MAX_RETRIES) return { nextDueAt: new Date(now.getTime() + RETRY_MS), failing: false }
    return { nextDueAt: nextSlot(cadence, now, timeZoneOf(routine, settingsTz)), failing: true }
  }
  if (cadence.kind === 'once') return { nextDueAt: outcome === 'done' ? null : now, failing: false }
  return { nextDueAt: nextSlot(cadence, now, timeZoneOf(routine, settingsTz)), failing: false }
}

/** Whether this client (and account) runs this routine. */
export function runsHere(r: RoutineRow, clientId: string, accountId: string | null, onboarded: boolean) {
  if (r.state !== 'adopted' || !r.enabled) return false
  if (r.id === SETUP) return !onboarded && r.lastOutcome !== 'done'
  return r.clientId === clientId && (r.accountId ?? null) === accountId
}

const firstLine = (v: string | null, n = 220) => (v ? v.split('\n')[0].slice(0, n) : null)
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

function runView(r: RunRow, names: Map<string, string>) {
  return {
    run_id: r.id, started_at: iso(r.startedAt), finished_at: iso(r.finishedAt), by: names.get(r.clientId) ?? r.clientId,
    status: r.status, outcome: r.outcome, summary: firstLine(r.summary), next_note: r.nextNote,
  }
}

/** What check_in answers: the runner's own open runs, the routines due now, and what comes next. */
export async function checkIn(t: Tx, client: ClientRow, account: { id: string; name: string } | undefined, now = new Date(), routineIds?: string[]) {
  const accountId = account?.id ?? null
  const [st] = await t.select().from(s.settings).where(eq(s.settings.id, 1))
  const tz = st?.timeZone || 'UTC'
  await sweepLeases(t, now)
  const all = await t.select().from(s.routines).where(and(eq(s.routines.state, 'adopted'), eq(s.routines.enabled, true)))
  const mine = all.filter((r) => runsHere(r, client.id, accountId, Boolean(st?.onboardedAt)) && (!routineIds || routineIds.includes(r.id)))
  await ensureDueTimes(t, mine, tz, now)
  const ids = mine.map((r) => r.id)
  const clients = await t.select({ id: s.aiClients.id, name: s.aiClients.name }).from(s.aiClients)
  const names = new Map(clients.map((c) => [c.id as string, c.name]))
  const open = ids.length ? await t.select().from(s.routineRuns).where(and(inArray(s.routineRuns.routineId, ids), eq(s.routineRuns.status, 'running'))) : []
  const history = ids.length
    ? await t.select().from(s.routineRuns).where(and(inArray(s.routineRuns.routineId, ids), ne(s.routineRuns.status, 'running'), sql`${s.routineRuns.startedAt} > now() - interval '90 days'`)).orderBy(desc(s.routineRuns.startedAt)).limit(400)
    : []
  const lastRuns = (id: string) => history.filter((h) => h.routineId === id).slice(0, 3).map((h) => runView(h, names))
  const byId = new Map(mine.map((r) => [r.id, r]))

  const ownOpen = open.filter((r) => r.routineId !== 'r-pr' && r.clientId === client.id && (r.accountId ?? null) === accountId)
  const elsewhere = open.filter((r) => !ownOpen.includes(r))
  const busy = new Set(open.map((r) => r.routineId))
  const openChecks = (run: RunRow) => {
    const routine = byId.get(run.routineId)
    const checks = routine?.businessChecksActive && routine.businessChecks
    if (!checks) return {}
    return { due_checks: dueBusinessChecks(checks, run.startedAt).map(({ id, name, dueAt, instructions }) => ({ check_id: id, name, scheduled_for: dueAt, instructions })) }
  }
  const due = mine
    .filter((r) => r.id !== 'r-pr' && r.nextDueAt && r.nextDueAt.getTime() <= now.getTime() && !busy.has(r.id))
    .sort((a, b) => b.priority - a.priority || a.nextDueAt!.getTime() - b.nextDueAt!.getTime())
  const upcoming = mine
    .filter((r) => r.id !== 'r-pr' && !busy.has(r.id) && !due.includes(r))
    .sort((a, b) => (a.nextDueAt?.getTime() ?? Infinity) - (b.nextDueAt?.getTime() ?? Infinity))

  await t.insert(s.runnerCheckins).values({ clientId: client.id, accountId, at: now, routineIds: routineIds ?? null, dueCount: due.length, openCount: ownOpen.length })
  return {
    status: 'go' as const,
    runner: { client: client.name, account: account?.name ?? null },
    now: now.toISOString(), time_zone: tz,
    max_routines_this_wake: MAX_ROUTINES_PER_WAKE,
    your_open_runs: ownOpen.map((r) => ({
      run_id: r.id, routine_id: r.routineId, routine: byId.get(r.routineId)?.name ?? r.routineId, state: r.state, current_step: r.currentStep,
      blocked_on: r.blockedOn, needs: r.needs, started_at: iso(r.startedAt), last_update: iso(r.statusAt), claim_expires_at: iso(r.leaseExpiresAt), ...openChecks(r),
    })),
    due: due.map((r) => {
      const spec = getRoutineSpec(r)
      return {
        routine_id: r.id, name: r.name, purpose: spec?.writes ?? null, schedule: r.businessChecksActive ? 'Business check schedules' : describeCadence(parseSchedule(r.schedule)),
        condition: r.condition && r.condition !== 'Always' ? r.condition : null,
        due_at: iso(r.nextDueAt), overdue_minutes: Math.max(0, Math.round((now.getTime() - r.nextDueAt!.getTime()) / 60_000)),
        priority: r.priority, last_runs: lastRuns(r.id),
        ...(r.businessChecksActive && r.businessChecks && { due_checks: dueBusinessChecks(r.businessChecks, now).map((check) => check.name) }),
      }
    }),
    running_elsewhere: elsewhere.map((r) => ({ routine_id: r.routineId, routine: byId.get(r.routineId)?.name ?? r.routineId, by: names.get(r.clientId) ?? r.clientId, state: r.state, since: iso(r.startedAt) })),
    upcoming: upcoming.map((r) => ({ routine_id: r.id, name: r.name, schedule: r.businessChecksActive ? 'Business check schedules' : describeCadence(parseSchedule(r.schedule)), next_due_at: iso(r.nextDueAt), last_run: lastRuns(r.id)[0] ?? null })),
    next_steps: [
      ownOpen.length ? 'First finish or update your open runs (set_run_status, then finish_run) using their run_id.' : null,
      due.length
        ? `Then take up to ${MAX_ROUTINES_PER_WAKE} due routines, highest first. For each: decide from last_runs whether it is worth running now; call start_run with its routine_id and from_runner: true to claim it (skip it if start_run answers stop); report progress with set_run_status; close it with finish_run (outcome done, skipped, failed or partial, and a next_note).`
        : 'Nothing is due. End here.',
    ].filter(Boolean),
  }
}

/** True when the routine has an open run (any client). Callers hold the routine row lock. */
export async function openRunOf(t: Tx, routineId: string, event?: PullRequestEvent) {
  const scope = event
    ? sql`(${s.routineRuns.prEvent} IS NULL OR
      (${s.routineRuns.prEvent}->>'repository' = ${event.repository} AND ${s.routineRuns.prEvent}->>'number' = ${String(event.number)}))`
    : routineId === 'r-pr' ? undefined : isNull(s.routineRuns.prEvent)
  const [run] = await t.select().from(s.routineRuns).where(and(eq(s.routineRuns.routineId, routineId), eq(s.routineRuns.status, 'running'), scope)).limit(1)
  return run
}

/** The last ended run, so start_run can hand the AI the previous summary and note. */
export async function previousRun(t: Tx, routineId: string, event?: PullRequestEvent) {
  const [run] = await t.select().from(s.routineRuns).where(and(eq(s.routineRuns.routineId, routineId), event ? sql`(
    ${s.routineRuns.prEvent}->>'repository' = ${event.repository}
    AND ${s.routineRuns.prEvent}->>'number' = ${String(event.number)}
    AND ${s.routineRuns.prEvent}->>'head_sha' = ${event.head_sha}
  )` : isNull(s.routineRuns.prEvent), or(eq(s.routineRuns.status, 'finished'), eq(s.routineRuns.status, 'abandoned'), eq(s.routineRuns.status, 'stopped')))).orderBy(desc(s.routineRuns.startedAt)).limit(1)
  return run ? { started_at: iso(run.startedAt), finished_at: iso(run.finishedAt), by: run.clientId, outcome: run.outcome, summary: run.summary, next_note: run.nextNote } : null
}

/** Renews the claim after allowed activity in a run, never shortening a longer (parked) lease. */
export async function renewLease(t: Tx, run: RunRow, routine: RoutineRow | null, now = new Date()) {
  const until = new Date(now.getTime() + minutes(routine?.maxMinutes ?? 45))
  if (run.leaseExpiresAt && run.leaseExpiresAt.getTime() >= until.getTime()) return
  await t.update(s.routineRuns).set({ leaseExpiresAt: until }).where(and(eq(s.routineRuns.id, run.id), eq(s.routineRuns.status, 'running')))
}

