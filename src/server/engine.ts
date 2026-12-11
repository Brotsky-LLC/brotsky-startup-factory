import 'server-only'
import { currentUserId } from './actor'
/**
 * Factory engine: the prototype's store logic (src/store.ts in prototype/), ported to run against
 * Postgres inside a transaction. Server actions, the tick route and the Factory MCP server all go
 * through these functions, so the same rules apply whoever makes the change.
 *
 * Every function takes a transaction and returns the toasts the founder should see. Changes bump
 * settings.version so open browsers refresh.
 */
import { and, asc, desc, eq, inArray, like, lt, ne, or, sql } from 'drizzle-orm'
import { z } from 'zod/v4'
import { db, type Tx } from '@/db'
export type { Tx }
import * as s from '@/db/schema'
import { applyRoutineAction, isInvalid } from '@/server/routine-admin'
import type { RunLog, RunTaskState } from '@/db/schema'
import { PROJECT_STATUSES, STAGES, STAGE_PHASE, TAG_RECORD_KINDS, validReviewMilestoneDays, type Business, type ProjectSubject, type Stage, type TagRecordKind } from '@/data/core'
import type { OppStatus } from '@/data/opportunities'
import { EXPERIMENT_STAGES, requestedMonthlyBudget, type Approval, type Experiment, type Policy, type KnowledgeDoc } from '@/data/misc'
import type { Playbook, TaskDef } from '@/data/workflows'
import type { Routine, Agent } from '@/data/agents'
import type { ClientId } from '@/data/control'
import { canSchedule } from '@/data/clients'
import { businessChecksSchema, initializeChecks, nextBusinessCheck, type BusinessCheckState } from '@/lib/business-routine'
import { seedRows } from '@/db/seed-data'
import { bulkToasts, type BulkItemResult, type BulkStatus } from '@/lib/approval-inbox'

export type Tone = 'success' | 'info' | 'warning' | 'danger'
export type Toast = { text: string; tone: Tone }
export type Result<T = undefined> = { ok: boolean; toasts: Toast[]; data?: T }

const ok = <T,>(toasts: Toast[] = [], data?: T): Result<T> => ({ ok: true, toasts, data })
const fail = (text: string, tone: Tone = 'warning'): Result<never> => ({ ok: false, toasts: [{ text, tone }] })
export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 8)}`

/** Run fn in a transaction. */
export const tx = <T,>(fn: (t: Tx) => Promise<T>) => db.transaction(fn)

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

async function settingsRow(t: Tx) {
  const [row] = await t.select().from(s.settings).where(eq(s.settings.id, 1))
  if (row) return row
  const [created] = await t.insert(s.settings).values({ id: 1 }).returning()
  return created
}

/** "HH:MM:SS" in the founder's time zone (stored in settings by the browser). */
async function clock(t: Tx) {
  const { timeZone } = await settingsRow(t)
  try { return new Date().toLocaleTimeString('en-US', { hour12: false, timeZone }) } catch { return new Date().toLocaleTimeString('en-US', { hour12: false }) }
}
const hhmm = async (t: Tx) => (await clock(t)).slice(0, 5)

/**
 * Keeps this transaction's writes from moving settings.version through the change-feed trigger
 * (drizzle/0013). For bookkeeping that open pages already learn about another way.
 */
export async function quiet(t: Tx) {
  await t.execute(sql`select set_config('bsf.quiet', 'on', true)`)
}

export async function bump(t: Tx) {
  await t.update(s.settings).set({ version: sql`${s.settings.version} + 1`, updatedAt: new Date() }).where(eq(s.settings.id, 1))
}

export async function logActivity(t: Tx, a: { agentId: string; biz: string; text: string; kind: 'done' | 'active' | 'blocked' | 'info' | 'founder'; simulated?: boolean }) {
  await t.insert(s.activity).values({ id: uid('a'), time: await hhmm(t), simulated: false, ...a })
}

export async function audit(t: Tx, e: { actor: string; accountId?: string | null; kind: 'decision' | 'tool_call'; text: string; tool?: string; runId?: string | null; routineId?: string | null; args?: Record<string, unknown>; outcome?: 'allowed' | 'refused' | 'recorded'; reason?: string | null }) {
  await t.insert(s.auditLog).values({ time: await hhmm(t), outcome: 'recorded', userId: currentUserId(), ...e })
}

export async function notify(t: Tx, title: string, body: string, page?: string, tone: 'info' | 'success' | 'warning' = 'info') {
  await t.insert(s.notes).values({ id: uid('n'), title, body, page: page ?? null, time: await hhmm(t), read: false, tone })
}

async function getBiz(t: Tx, id: string) {
  const [b] = await t.select().from(s.businesses).where(eq(s.businesses.id, id))
  return b
}
async function updateBizRow(t: Tx, id: string, p: Partial<typeof s.businesses.$inferInsert>) {
  await t.update(s.businesses).set(p).where(eq(s.businesses.id, id))
}

// ---------------------------------------------------------------------------------------------
// Simulated workflow runs (ported stepRun)
// ---------------------------------------------------------------------------------------------

type RunRow = typeof s.workflowRuns.$inferSelect

function newRun(kind: RunRow['kind'], bizId: string, title: string, tasks: TaskDef[], time: string, extra: Partial<RunRow> = {}): typeof s.workflowRuns.$inferInsert {
  return {
    id: uid('run'), kind, bizId, title, tasks, status: 'running', cost: 0, ticks: 0, simulated: true,
    logs: [{ t: time, agentId: 'coo', text: `Started: ${title}`, kind: 'info' }],
    state: Object.fromEntries(tasks.map((x) => [x.id, { status: 'pending', progress: 0, retried: false, approved: false, errorTicks: 0 } satisfies RunTaskState])),
    ...extra,
  }
}

/** Advance one run by one tick. Pure: returns a new run object. Same rules as the prototype. */
export function stepRun<R extends Pick<RunRow, 'status' | 'tasks' | 'state' | 'logs' | 'cost' | 'ticks' | 'title'>>(run: R, time: string, autoApprove = false): R {
  if (run.status !== 'running') return run
  const state = { ...run.state }
  const logs = [...run.logs]
  let cost = run.cost
  const log = (agentId: string, text: string, kind: RunLog['kind']) => logs.push({ t: time, agentId, text, kind })
  let active = run.tasks.filter((x) => state[x.id].status === 'running' || state[x.id].status === 'error').length
  for (const task of run.tasks) {
    const st = { ...state[task.id] }
    if (st.status === 'pending' && task.deps.every((d) => state[d]?.status === 'done')) {
      if (task.approval && !st.approved && !autoApprove) { st.status = 'awaiting'; log(task.agentId, `Approval requested: ${task.name}`, 'blocked') }
      else if (active < 6) { st.status = 'running'; active++; log(task.agentId, `Started: ${task.name}`, 'active') }
    } else if (st.status === 'awaiting' && (st.approved || autoApprove)) {
      st.status = 'running'; st.approved = true; log(task.agentId, `Approved. Started: ${task.name}`, 'active')
    } else if (st.status === 'error') {
      st.errorTicks++
      if (st.errorTicks >= 3) { st.status = 'running'; st.progress = Math.floor(task.dur / 2); st.retried = true; log(task.agentId, `Retry 1 of 2: ${task.name}`, 'active') }
    } else if (st.status === 'running') {
      st.progress++
      if (task.failOnce && !st.retried && st.progress >= task.dur - 1) { st.status = 'error'; st.errorTicks = 0; log(task.agentId, `Error: ${task.failOnce}`, 'error') }
      else if (st.progress >= task.dur) { st.status = 'done'; cost += task.cost; log(task.agentId, `Completed: ${task.name}${task.cost ? ` ($${task.cost.toFixed(2)})` : ''}`, 'done') }
    }
    state[task.id] = st
  }
  const done = run.tasks.every((x) => state[x.id].status === 'done')
  if (done) log('coo', `Finished: ${run.title}. Total cost $${cost.toFixed(2)} (simulated).`, 'done')
  return { ...run, state, logs: logs.slice(-200), cost, ticks: run.ticks + 1, status: done ? 'done' : 'running' }
}

async function startRun(t: Tx, run: typeof s.workflowRuns.$inferInsert) {
  if (run.kind !== 'playbook') await t.delete(s.workflowRuns).where(and(eq(s.workflowRuns.kind, run.kind), eq(s.workflowRuns.bizId, run.bizId)))
  await t.insert(s.workflowRuns).values(run)
}

async function template(t: Tx, id: 'launch' | 'validation') {
  const [row] = await t.select().from(s.workflowTemplates).where(eq(s.workflowTemplates.id, id))
  return row?.tasks ?? []
}

/** Effects when a simulated run finishes (ported onRunDone). */
async function onRunDone(t: Tx, run: RunRow) {
  const biz = await getBiz(t, run.bizId)
  if (run.kind === 'validation' && run.bizId === 'leakwatch') {
    const [existing] = await t.select({ id: s.approvals.id }).from(s.approvals).where(eq(s.approvals.id, 'ap-lw-launch'))
    if (existing) return
    await updateBizRow(t, 'leakwatch', { stage: 'Awaiting Approval', stageSince: new Date(), progress: 15, nextAction: 'Review validation results and decide on launch' })
    await t.insert(s.approvals).values({ id: 'ap-lw-launch', title: 'Approve the launch of Leakwatch', type: 'Approving a new business', agentId: 'strategist', biz: 'leakwatch', rationale: 'The validation experiment met all three success criteria. Intent is not revenue, so the launch plan keeps the build small and sets a day-30 paying customer target.', evidence: ['27 waitlist sign-ups (simulated result)', '9 stated a price of $29 or more, median $39 (simulated result)', '4 calls booked (simulated result)', 'Validation spend $46.50 of $50'], cost: 250, benefit: 'A live product in the portfolio with billing, monitoring and two acquisition experiments.', risks: ['Stated intent may not convert to payment', 'Median stated price is below the proposed $49', 'Adds a seventh product to maintain'], alternatives: ['Run a paid pilot with the 4 call bookings before building', 'Ship as a Mergeboat feature instead of a new brand'], noAction: 'Leakwatch stays in Awaiting Approval. The waitlist goes cold in about two weeks.', priority: 'high', status: 'pending', age: 'Just now', rollback: 'Launch can be paused at any task. Infrastructure is torn down by the sunset playbook.', simulated: true, source: 'engine' })
    await t.insert(s.knowledge).values({ id: 'k-lw', title: 'Leakwatch validation result (simulated)', type: 'Validation result', biz: 'Leakwatch', date: 'Dec 2026', summary: 'Free leak-audit offer: 27 sign-ups, 9 priced at $29 or more, 4 calls. Met all pre-set criteria. Zero revenue.', body: 'Simulated experiment. Lesson recorded for future validations: showing a dollar figure from an audit of our own products made the offer credible. Stated prices clustered below the proposed price.', tags: ['validation', 'simulated'], usedBy: 0, source: 'engine' }).onConflictDoNothing()
    await notify(t, 'Leakwatch validation finished', 'All three success criteria were met (simulated). A launch decision is waiting.', 'approvals', 'success')
  } else if (run.kind === 'launch' && biz) {
    // Revenue and customers are deliberately not touched: a simulated launch has no paying customers.
    await updateBizRow(t, run.bizId, { stage: 'Launched', kind: 'owned', simulated: true, stageSince: new Date(), progress: 55, health: 'healthy', autonomy: 3, founderHours: 2, costs: { infra: 58, ai: 96, marketing: 60, tools: 18 }, budget: Math.max(biz.budget ?? 0, 250), blockers: [], nextAction: 'Start acquisition experiments. First paying customer target: day 30.', agentIds: ['swe', 'qa', 'devops', 'marketing', 'content', 'seo', 'finance', 'ops'], ageDays: 0, eng: { openPRs: 2, brokenCI: 0, conflicts: 0, mergedMo: 37, ciSpend: 9, deploy: 'healthy', prodErrors: 0, coverage: 68, debt: 6, maintenanceRuns: 3 }, growth: { visits: 412, leads: 27, signups: 0, activated: 0, aiVisibility: 3, organic: 2, sources: { Community: 240, Direct: 96, Newsletter: 76 } }, objectives: ['First paying customer by day 30', 'Convert 4 booked calls into paid pilots', 'Keep founder time under 2 hours a week'] })
    await t.delete(s.experiments).where(like(s.experiments.id, 'ex-rg%'))
    await t.insert(s.experiments).values([
      { id: 'ex-rg1', biz: run.bizId, name: 'Free leak audit for waitlist', channel: 'Direct outreach', hypothesis: 'Founders who see a dollar figure from their own data will start a paid plan.', budget: 40, spent: 0, success: '3 paying customers in 30 days', status: 'Approved', leads: 27, signups: 0, paid: 0, agentId: 'sales', simulated: true },
      { id: 'ex-rg2', biz: run.bizId, name: 'Webhook failure-mode article series', channel: 'Content marketing', hypothesis: 'Technical posts on billing drift rank and bring qualified sign-ups.', budget: 30, spent: 0, success: '15 qualified sign-ups in 30 days', status: 'Approved', leads: 0, signups: 0, paid: 0, agentId: 'content', simulated: true },
    ])
    const [maxSort] = await t.select({ m: sql<number>`coalesce(max(${s.routines.sortOrder}), 0)::int` }).from(s.routines)
    await t.insert(s.routines).values({ id: 'r-rg', sortOrder: maxSort.m + 1, name: `${biz.name}: nightly billing reconciliation check`, schedule: 'Every day, 2:00 AM', trigger: 'Schedule', condition: 'Always', agentId: 'finance', budget: 1, autonomy: 4, enabled: true, lastRun: 'Not yet', nextRun: 'Tonight 2:00 AM', notify: 'Only on mismatch', scope: biz.name, clientId: 'claude', setupDone: false, spec: { when: 'Every day at 2:00 AM', writes: 'A cost entry and an activity line when it finds a mismatch.', tools: ['start_run', 'get_business', 'get_finance_summary', 'record_cost', 'log_activity', 'finish_run'], steps: ['Read the business and its finance summary.', 'Compare billing records with entitlements. Report mismatches only.', 'Log the result with log_activity and finish the run.'] } }).onConflictDoNothing()
    const ags = await t.select().from(s.agents).where(inArray(s.agents.id, ['pm', 'content', 'sales', 'success']))
    for (const a of ags) if (Array.isArray(a.businesses) && !a.businesses.includes(run.bizId)) await t.update(s.agents).set({ businesses: [...a.businesses, run.bizId] }).where(eq(s.agents.id, a.id))
    await notify(t, `${biz.name} is live (simulated)`, 'Registered in the portfolio. Mergeboat, Postpuffin, Echofinch and Tackpin are connected.', 'business', 'success')
    await logActivity(t, { agentId: 'ops', biz: run.bizId, text: `${biz.name} registered in the portfolio. First Paying Customer milestone opened.`, kind: 'done', simulated: true })
  } else if (run.kind === 'playbook') {
    const [pb] = await t.select().from(s.playbooks).where(eq(s.playbooks.id, run.playbookId ?? ''))
    if (pb) await t.update(s.playbooks).set({ runs: [{ when: 'Just now', biz: biz?.name ?? 'Portfolio', result: 'Succeeded', cost: +run.cost.toFixed(2), note: 'Simulated run' }, ...pb.runs] }).where(eq(s.playbooks.id, pb.id))
    await notify(t, 'Playbook finished', `${run.title} completed for $${run.cost.toFixed(2)} (simulated).`, 'playbooks', 'success')
  }
}

/**
 * Advance every running simulated run by one step and progress dispatched remediations.
 * Skips runs stepped less than `minGapMs` ago so several open tabs do not speed the simulation up.
 */
export async function tick(t: Tx, minGapMs = 600) {
  // Run steps reach open pages through the tick response; only finished work bumps (below).
  await quiet(t)
  const st = await settingsRow(t)
  let changed = false
  if (!st.emergencyStop) {
    const cutoff = new Date(Date.now() - minGapMs)
    const runs = await t.select().from(s.workflowRuns).where(and(eq(s.workflowRuns.status, 'running'), lt(s.workflowRuns.tickedAt, cutoff))).for('update', { skipLocked: true })
    const time = await clock(t)
    for (const r of runs) {
      const next = stepRun(r, time)
      await t.update(s.workflowRuns).set({ state: next.state, logs: next.logs, cost: next.cost, ticks: next.ticks, status: next.status, tickedAt: new Date() }).where(eq(s.workflowRuns.id, r.id))
      if (next.status === 'done') { await onRunDone(t, { ...r, ...next }); changed = true }
    }
    // Dispatched remediations: verifying after ~2.5s, verified after ~5.5s (simulated agent work).
    const rems = await t.select().from(s.remediations).where(inArray(s.remediations.status, ['dispatched', 'verifying']))
    for (const r of rems) {
      const age = Date.now() - (r.dispatchedAt?.getTime() ?? 0)
      if (r.status === 'dispatched' && age >= 2500) { await t.update(s.remediations).set({ status: 'verifying' }).where(eq(s.remediations.id, r.id)); changed = true }
      if (age >= 5500) {
        await t.update(s.remediations).set({ status: 'verified' }).where(eq(s.remediations.id, r.id))
        await logActivity(t, { agentId: 'qa', biz: r.biz, text: `Verified fix on preview: ${r.issue}`, kind: 'done', simulated: true })
        changed = true
      }
    }
  }
  if (changed) await bump(t)
}

// ---------------------------------------------------------------------------------------------
// Founder actions (ported from the prototype store)
// ---------------------------------------------------------------------------------------------

/** Stage gating shared by the app and the MCP move_stage tool. Returns a refusal reason or null. */
export function stageGate(b: Pick<Business, 'name' | 'kind' | 'customers'>, stage: Stage): string | null {
  const idx = STAGES.indexOf(stage)
  if (idx < 0) return `${stage} is not a pipeline stage.`
  const needsRevenue = idx >= STAGES.indexOf('Revenue Generating') && STAGE_PHASE[stage] === 'grow' && (stage !== 'Autonomous Operations' || b.kind === 'owned')
  if (needsRevenue && !(b.customers && b.customers > 0)) return `${b.name} cannot move to ${stage}. That stage needs a verified paying customer, and none is on record.`
  if (b.kind === 'proposed' && STAGE_PHASE[stage] !== 'create' && STAGE_PHASE[stage] !== 'end') return `${b.name} is unvalidated. Approve validation and launch before moving it past Awaiting Approval.`
  return null
}

export async function moveStage(t: Tx, id: string, stage: Stage, actor = 'founder'): Promise<Result> {
  const b = await getBiz(t, id)
  if (!b || b.stage === stage) return { ok: false, toasts: [] }
  const refused = stageGate(b, stage)
  if (refused) return fail(refused)
  await updateBizRow(t, id, { stage, stageSince: new Date() })
  const who = actor === 'founder' ? 'Founder' : actor
  await audit(t, { actor, kind: 'decision', text: `${who} moved ${b.name} from ${b.stage} to ${stage}` })
  await logActivity(t, { agentId: actor === 'founder' ? 'founder' : 'ops', biz: id, text: `Moved ${b.name} to ${stage}`, kind: actor === 'founder' ? 'founder' : 'info' })
  await bump(t)
  return ok([{ text: `${b.name} moved to ${stage}`, tone: 'success' }])
}

export async function setOppStatus(t: Tx, id: string, status: OppStatus): Promise<Result> {
  const [o] = await t.select().from(s.opportunities).where(eq(s.opportunities.id, id))
  if (!o) return { ok: false, toasts: [] }
  await t.update(s.opportunities).set({ status }).where(eq(s.opportunities.id, id))
  const verb = { saved: 'saved', rejected: 'rejected. It will not be recommended again without new evidence', researching: 'sent back for deeper research', approved: 'approved for validation', new: 'restored' }[status]
  const toasts: Toast[] = [{ text: `${o.name} ${verb}.`, tone: status === 'rejected' ? 'info' : 'success' }]
  await logActivity(t, { agentId: 'founder', biz: o.bizId ?? 'portfolio', text: `Opportunity ${o.name} ${verb}`, kind: 'founder' })
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder marked opportunity ${o.name} as ${status}` })
  if (status === 'approved' && id === 'opp-leakwatch') toasts.push(...(await decideApproval(t, 'ap-lw-validation', 'approved')).toasts)
  await bump(t)
  return ok(toasts)
}

export async function decideApproval(t: Tx, id: string, status: Approval['status'], note?: string, amount?: number): Promise<Result> {
  const [a] = await t.select().from(s.approvals).where(eq(s.approvals.id, id)).for('update')
  if (!a || a.status === status) return { ok: false, toasts: [] }
  const canReopen = status === 'pending' && (a.status === 'deferred' || a.status === 'info-requested')
  if (a.status !== 'pending' && !canReopen) return fail('This approval has already been decided.')
  const requestedBudget = requestedMonthlyBudget(a)
  const approving = status === 'approved' || status === 'modified'
  const sunset = approving && a.type === 'Discontinuing a business' && id === `ap-sunset-${a.biz}`
  if (sunset) {
    const business = await getBiz(t, a.biz)
    if (!business) return fail('The business for this request no longer exists.')
    const [playbook] = await t.select().from(s.playbooks).where(eq(s.playbooks.id, 'pb-sunset'))
    if (!playbook) return fail('The sunset playbook is unavailable.')
    const st = await settingsRow(t)
    if (st.mode === 'demo' && st.emergencyStop) return fail('Emergency stop is on. Resume work before approving this simulation.', 'danger')

    await t.update(s.approvals).set({ status, note: note ?? null }).where(eq(s.approvals.id, id))
    await audit(t, { actor: 'founder', kind: 'decision', text: `Founder ${status} “${a.title}”${note ? ` (${note})` : ''}` })
    await logActivity(t, { agentId: 'founder', biz: a.biz, text: `Approved: ${a.title}`, kind: 'founder' })
    if (st.mode === 'demo') {
      return executePlaybook(t, playbook.id, business.id)
    }

    const title = `Sunset checklist · ${business.name}`
    const summary = 'Wind-down decision approved. Review and carry out the checklist manually.'
    const steps = playbook.steps.map((step, index) => `${index + 1}. ${step.name}${step.approval ? ` (${step.approval} approval)` : ''}`)
    const body = [summary, '', ...steps, '', 'Confirm customer notice, required approvals, and recoverable exports before changing billing or infrastructure.'].join('\n')
    await addKnowledge(t, { title, type: 'Sunset checklist', biz: business.name, summary, body, tags: ['sunset'], date: new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: st.timeZone }).format(new Date()) })
    await notify(t, title, summary, 'knowledge-base', 'info')
    return ok([{ text: 'Approved. Review the manual sunset checklist in the Knowledge Base.', tone: 'success' }])
  }
  // Routine changes requested over the MCP carry the exact change; approving applies it.
  let actionResult: string | null = null
  if (approving && a.action) {
    try { actionResult = await applyRoutineAction(t, a.action) } catch (e) {
      if (isInvalid(e)) return fail(`This change can no longer be applied: ${e.message}`)
      throw e
    }
  }
  const modifiedAmount = status === 'modified' ? amount : undefined
  if (status === 'modified' && (modifiedAmount === undefined || !Number.isFinite(modifiedAmount) || modifiedAmount < 0)) return fail('Enter a valid approved amount.')
  const approvedBudget = modifiedAmount ?? requestedBudget
  let approvedCost = modifiedAmount ?? a.cost
  if (requestedBudget !== null && (status === 'approved' || status === 'modified')) {
    const [business] = await t.select({ budget: s.businesses.budget }).from(s.businesses).where(eq(s.businesses.id, a.biz)).for('update')
    if (!business) return fail('The business for this request no longer exists.')
    if (approvedBudget === null || approvedBudget > 100_000) return fail('Enter a monthly budget of $100,000 or less.')
    approvedCost = Math.max(0, approvedBudget - (business.budget ?? 0))
  }
  if (id.startsWith('ap-exp-') && approvedCost > 10_000) return fail('Enter an experiment budget of $10,000 or less.')
  await t.update(s.approvals).set({ status, note: note ?? null, cost: approvedCost }).where(eq(s.approvals.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder ${status === 'info-requested' ? 'requested more information on' : status} “${a.title}”${note ? ` (${note})` : ''}` })
  await logActivity(t, { agentId: 'founder', biz: a.biz, text: `${status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : status === 'deferred' ? 'Deferred' : status === 'modified' ? 'Approved with changes' : status === 'pending' ? 'Reopened' : 'Asked for more information on'}: ${a.title}`, kind: 'founder' })
  await bump(t)
  if (!approving) return ok([{ text: `Recorded: ${status.replace('-', ' ')}`, tone: 'info' }])
  const toasts: Toast[] = [{ text: actionResult ? `Approved. ${actionResult}` : 'Approved. The requesting agent has been notified.', tone: 'success' }]
  if (id === 'ap-lw-validation') {
    await t.update(s.opportunities).set({ status: 'approved' }).where(eq(s.opportunities.id, 'opp-leakwatch'))
    await updateBizRow(t, 'leakwatch', { stage: 'Validating', stageSince: new Date(), budget: 50, progress: 8, nextAction: 'Validation experiment is running', agentIds: ['research', 'content', 'marketing', 'sales', 'strategist', 'swe'] })
    await startRun(t, newRun('validation', 'leakwatch', 'Leakwatch validation experiment', await template(t, 'validation'), await clock(t)))
  } else if (id === 'ap-lw-launch') {
    await updateBizRow(t, 'leakwatch', { budget: 250 })
    await launchBusiness(t, 'leakwatch')
  } else if (id === 'ap-pp-directories') await t.update(s.experiments).set({ status: 'Running' }).where(eq(s.experiments.id, 'ex3'))
  else if (id === 'ap-mergeboat-outreach') await t.update(s.experiments).set({ status: 'Running' }).where(eq(s.experiments.id, 'ex4'))
  else if (id === 'ap-ef-budget') await updateBizRow(t, 'echofinch', { budget: 410 })
  else if (id === 'ap-pp-migration') {
    await t.update(s.remediations).set({ status: 'verified' }).where(eq(s.remediations.id, 'rm5'))
    const b = await getBiz(t, 'postpuffin')
    if (b?.eng) await updateBizRow(t, 'postpuffin', { eng: { ...b.eng, prodErrors: 2, deploy: 'healthy' } })
  } else if (id.startsWith('ap-exp-')) {
    await t.update(s.experiments).set({ status: 'Approved', budget: approvedCost }).where(eq(s.experiments.id, id.slice(7)))
  } else if (requestedBudget !== null && approvedBudget !== null) {
    await updateBizRow(t, a.biz, { budget: approvedBudget })
  }
  return ok(toasts)
}

/**
 * Decides several approvals in one transaction (Approval Center bulk actions). Each request goes
 * through decideApproval, so every rule, audit entry and side effect is the same as deciding it alone.
 * Returns one summary instead of a toast per request; `data.decided` lists the ids that changed.
 */
export async function decideApprovals(t: Tx, ids: string[], status: BulkStatus, note?: string): Promise<Result<{ decided: string[] }>> {
  const results: BulkItemResult[] = []
  for (const id of ids) {
    const [a] = await t.select({ title: s.approvals.title }).from(s.approvals).where(eq(s.approvals.id, id))
    if (!a) { results.push({ id, title: id, ok: false, toasts: [{ text: 'This request no longer exists.', tone: 'warning' }] }); continue }
    const r = await decideApproval(t, id, status, note)
    results.push({ id, title: a.title, ok: r.ok, toasts: r.toasts })
  }
  const decided = results.filter((r) => r.ok).map((r) => r.id)
  return { ok: decided.length > 0, toasts: bulkToasts(status, results), data: { decided } }
}

export async function launchBusiness(t: Tx, bizId: string) {
  const b = await getBiz(t, bizId)
  if (!b) return
  await updateBizRow(t, bizId, { stage: 'Building', stageSince: new Date(), progress: 20, nextAction: 'Launch Factory is executing', agentIds: ['swe', 'qa', 'devops', 'marketing', 'content', 'seo', 'ops'] })
  const tasks = await template(t, 'launch')
  await startRun(t, newRun('launch', bizId, `Launch ${b.name}`, tasks, await clock(t)))
  await notify(t, `Launch started: ${b.name}`, `${tasks.length} tasks across infrastructure, application, marketing and ecosystem. Simulated.`, 'launch-factory')
  await bump(t)
}

export async function launchBusinessAction(t: Tx, bizId: string): Promise<Result> {
  const st = await settingsRow(t)
  if (st.mode !== 'demo') return fail('Simulated launches are available in demo mode.')
  if (st.emergencyStop) return fail('Emergency stop is on. Turn it off before starting new work.', 'danger')
  await launchBusiness(t, bizId)
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder started the simulated launch of ${bizId}` })
  return ok([{ text: 'Launch started (simulated run)', tone: 'success' }])
}

export async function createBusiness(t: Tx, name: string, description: string, budget: number): Promise<Result<string>> {
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid('biz')
  const existing = await getBiz(t, id)
  if (existing && !existing.simulated) return fail(`${existing.name} already exists.`)
  const base = seedRows().businesses.find((x) => x.id === 'leakwatch')!
  const [maxSort] = await t.select({ m: sql<number>`coalesce(max(${s.businesses.sortOrder}), 0)::int` }).from(s.businesses)
  await t.delete(s.businesses).where(eq(s.businesses.id, id))
  await t.insert(s.businesses).values({
    ...base, id, sortOrder: maxSort.m + 1, name, mark: name.slice(0, 2), hue: 200, tagline: 'Manually entered idea', description, ecosystemRole: 'To be defined after launch.',
    stage: 'Planning', budget, simulated: true, kind: 'proposed', nextAction: 'Approve the generated launch plan', objectives: ['Reach a verified first paying customer by day 30'], risks: ['Entered manually. No validation experiment has been run.'], sim: { mrr6: 0, price: 0 },
    // Never carries revenue: a manually entered idea has no billing source.
    mrr: null, customers: null, revenueConnected: false,
  })
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder created ${name} (simulated, manually entered) with a ${budget} dollar budget` })
  await bump(t)
  return ok([], id)
}

export type BizPatch = Partial<Pick<Business, 'budget' | 'autonomy' | 'reviewClass' | 'objectives' | 'nextAction' | 'founderHours' | 'agentIds'>>

export async function saveReviewMilestoneDays(t: Tx, businessId: string | null, days: number[] | null): Promise<Result> {
  if (days !== null && !validReviewMilestoneDays(days)) return fail('Enter a positive whole day for each milestone.')
  let subject = 'the portfolio'
  if (businessId === null) {
    await t.update(s.settings).set({ reviewMilestoneDays: days }).where(eq(s.settings.id, 1))
  } else {
    const [business] = await t.update(s.businesses).set({ reviewMilestoneDays: days })
      .where(and(eq(s.businesses.id, businessId), eq(s.businesses.review, 'accepted')))
      .returning({ name: s.businesses.name })
    if (!business) return fail('Business not found.')
    subject = business.name
  }
  const change = days ? `set the review milestone days for ${subject} to ${days.join(', ')}` : `reset the review milestone days for ${subject}`
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder ${change}` })
  await bump(t)
  return ok([{ text: 'Review schedule saved', tone: 'success' }])
}

export async function updateBiz(t: Tx, id: string, p: BizPatch): Promise<Result> {
  const b = await getBiz(t, id)
  if (!b) return { ok: false, toasts: [] }
  const allowed = (['budget', 'autonomy', 'reviewClass', 'objectives', 'nextAction', 'founderHours', 'agentIds'] as const).filter((k) => k in p)
  if (!allowed.length) return { ok: false, toasts: [] }
  await updateBizRow(t, id, Object.fromEntries(allowed.map((k) => [k, p[k]])))
  const desc = allowed.map((k) => (k === 'budget' ? `budget $${b.budget} → $${p.budget}` : k === 'autonomy' ? `autonomy L${b.autonomy} → L${p.autonomy}` : k === 'agentIds' ? 'assigned agents' : k)).join(', ')
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder changed ${b.name}: ${desc}` })
  await bump(t)
  return ok()
}

/**
 * Turns an external organization into a managed business: one the founder runs for its owner. It
 * keeps its id, projects, tags and weekly review, gains the full business workspace (stage, health,
 * autonomy, agents, routines, icon), and stays out of company totals.
 */
export async function manageEntity(t: Tx, id: string): Promise<Result<string>> {
  const [e] = await t.select().from(s.entities).where(and(eq(s.entities.id, id), eq(s.entities.kind, 'external'), eq(s.entities.review, 'accepted'))).for('update')
  if (!e) return fail('That organization is unavailable.')
  if (await getBiz(t, id)) return fail(`A business with the id “${id}” already exists.`)
  const { defaultAutonomy } = await settingsRow(t)
  const [{ m }] = await t.select({ m: sql<number>`coalesce(max(${s.businesses.sortOrder}), 0)::int` }).from(s.businesses)
  const url = e.url ?? e.description.match(/https?:\/\/[^\s)<>"']+/)?.[0]?.replace(/[.,;]+$/, '') ?? null
  await t.insert(s.businesses).values({
    id, sortOrder: m + 1, name: e.name, kind: 'managed', url, mark: e.mark, hue: e.hue, tagline: e.tagline, description: e.description,
    ecosystemRole: 'Managed for its owner', stage: 'Launched', autonomy: Math.min(defaultAutonomy, 2) as 1 | 2, health: 'unknown', reviewClass: 'Maintain',
    revenueConnected: false, agentIds: [], blockers: [], nextAction: '', objectives: [], risks: [],
    source: e.source, sourceRunId: e.sourceRunId, createdBy: e.createdBy, review: 'accepted',
  })
  // Move what hung off the organization before it is deleted (projects would cascade away).
  await t.update(s.portfolioProjects).set({ businessId: id, entityId: null }).where(eq(s.portfolioProjects.entityId, id))
  await t.update(s.recordTags).set({ recordKind: 'business' }).where(and(eq(s.recordTags.recordKind, 'external'), eq(s.recordTags.recordId, id)))
  await t.execute(sql`update routines set spec = jsonb_set(spec, '{subject,kind}', '"business"') where spec->'subject'->>'id' = ${id} and spec->'subject'->>'kind' = 'external'`)
  await t.delete(s.entities).where(eq(s.entities.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder now manages ${e.name} as a business (run for its owner, kept out of company totals)` })
  await bump(t)
  return ok([{ text: `${e.name} is now a managed business.`, tone: 'success' }], id)
}

/** Sets or clears (null) a business's uploaded icon. Returns the icon it replaced, so the caller can delete that blob. */
export async function setBizIcon(t: Tx, id: string, iconUrl: string | null): Promise<Result<{ previous: string | null }>> {
  const b = await getBiz(t, id)
  if (!b) return fail('Business not found.')
  await updateBizRow(t, id, { iconUrl })
  await audit(t, { actor: 'founder', kind: 'decision', text: iconUrl ? `Founder uploaded a new icon for ${b.name}` : `Founder reset ${b.name} to its app icon` })
  await bump(t)
  return ok([], { previous: b.iconUrl })
}

async function fileExperimentApproval(t: Tx, e: Pick<Experiment, 'id' | 'biz' | 'name' | 'hypothesis' | 'success' | 'budget' | 'agentId'>, source: string) {
  const business = await getBiz(t, e.biz)
  const result = await t.insert(s.approvals).values({
    id: `ap-exp-${e.id}`, title: `Run “${e.name}” for ${business?.name ?? e.biz} ($${e.budget})`,
    type: 'Experiment', biz: e.biz, agentId: e.agentId, rationale: e.hypothesis, cost: e.budget,
    evidence: [], risks: [], alternatives: [], benefit: `Success means: ${e.success}`,
    noAction: 'The experiment stays proposed and nothing is spent.', priority: 'medium', status: 'pending',
    age: 'Just now', source,
  }).onConflictDoNothing().returning({ id: s.approvals.id })
  if (result.length) await notify(t, 'New approval request', `Review the budget for “${e.name}”.`, 'approvals')
}

export async function addExperiment(t: Tx, e: Omit<Experiment, 'id'>, actor = 'founder', toast = true, source = actor): Promise<Result<string>> {
  const id = uid('ex')
  if (!Number.isFinite(e.budget) || e.budget < 0 || e.budget > 10_000) return fail('Enter an experiment budget between $0 and $10,000.')
  const business = await getBiz(t, e.biz)
  if (business?.kind !== 'owned' || business.review !== 'accepted') return fail('Choose an active business for the experiment.')
  // Paid conversions are never entered by hand or by an agent: they wait for a billing source.
  await t.insert(s.experiments).values({ ...e, id, status: 'Proposed', spent: 0, paid: null, recommendation: null, result: null, simulated: false, source })
  if (e.budget > 0) await fileExperimentApproval(t, { ...e, id }, source)
  await audit(t, { actor, kind: 'decision', text: `${actor === 'founder' ? 'Founder' : actor} proposed experiment “${e.name}” (${e.channel}, $${e.budget})` })
  await bump(t)
  return ok(toast ? [{ text: 'Experiment proposed. It runs once you approve it.', tone: 'success' }] : [], id)
}

export type ExpPatch = Partial<Pick<Experiment, 'status' | 'recommendation' | 'result'>>
export async function updateExperiment(t: Tx, id: string, p: ExpPatch): Promise<Result> {
  const [e] = await t.select().from(s.experiments).where(eq(s.experiments.id, id)).for('update')
  if (!e) return fail('Experiment not found.')
  const st = await settingsRow(t)
  const status = p.status ?? e.status
  if (status !== e.status) {
    if (st.emergencyStop) return fail('Emergency stop is on.', 'danger')
    if (status !== EXPERIMENT_STAGES[EXPERIMENT_STAGES.indexOf(e.status) + 1]) return fail('Refresh the experiment before changing its status.')
    if (status === 'Approved' && e.budget > 0 && (st.mode === 'live' || e.source !== 'demo')) {
      const [approval] = await t.select({ id: s.approvals.id }).from(s.approvals).where(eq(s.approvals.id, `ap-exp-${id}`))
      if (!approval) {
        await fileExperimentApproval(t, e, e.source)
        await bump(t)
      }
      return ok([{ text: 'Review the budget in Approval Center.', tone: 'info' }])
    }
  }
  const demoSpend = st.mode === 'demo' && e.source === 'demo' && e.status === 'Running' && status === 'Measuring'
  await t.update(s.experiments).set({
    status,
    ...(p.recommendation !== undefined && { recommendation: p.recommendation }),
    ...(p.result !== undefined && { result: p.result }),
    ...(demoSpend && { spent: Math.max(e.spent, Math.round(e.budget * 0.8)) }),
  }).where(eq(s.experiments.id, id))
  await bump(t)
  return ok(status !== e.status ? [{ text: `Experiment moved to ${status}`, tone: 'success' }] : [])
}

export type AgentPatch = Partial<Pick<Agent, 'autonomy' | 'spendLimit' | 'status' | 'businesses' | 'mcp'>>
export async function updateAgent(t: Tx, id: string, p: AgentPatch): Promise<Result> {
  const [a] = await t.select().from(s.agents).where(eq(s.agents.id, id))
  if (!a) return { ok: false, toasts: [] }
  await t.update(s.agents).set(p).where(eq(s.agents.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder updated agent ${a.role}: ${Object.entries(p).map(([k, v]) => (Array.isArray(v) ? `${k} → ${v.join(', ') || 'none'}` : `${k} ${v}`)).join('; ')}` })
  await bump(t)
  return ok()
}

export async function updateRoutine(t: Tx, id: string, p: Partial<Omit<Routine, 'id'>>): Promise<Result> {
  const [r] = await t.select().from(s.routines).where(eq(s.routines.id, id))
  if (!r) return { ok: false, toasts: [] }
  if (r.businessChecksActive && Object.keys(p).some((field) => field !== 'enabled')) return fail('Manage the schedule on the business routine page.')
  // A new schedule, or turning a paused routine back on, recomputes when it is next due (from now).
  const reschedule = ('schedule' in p && p.schedule !== r.schedule) || (p.enabled === true && !r.enabled)
  const changesInstructions = (['schedule', 'trigger', 'condition', 'autonomy', 'agentId'] as const).some((k) => k in p && p[k] !== r[k])
  await t.update(s.routines).set({ ...p, ...(reschedule && { nextDueAt: r.businessChecksActive && r.businessChecks ? nextBusinessCheck(r.businessChecks) : null }), ...(changesInstructions && { version: r.version + 1 }) }).where(eq(s.routines.id, id))
  if ('enabled' in p) await audit(t, { actor: 'founder', kind: 'decision', text: `Founder ${p.enabled ? 'enabled' : 'paused'} routine “${r.name}”` })
  else if ('autonomy' in p || 'budget' in p) await audit(t, { actor: 'founder', kind: 'decision', text: `Founder changed routine “${r.name}”: ${Object.entries(p).map(([k, v]) => `${k} ${v}`).join(', ')}` })
  await bump(t)
  return ok()
}

export async function addRoutine(t: Tx): Promise<Result<string>> {
  const id = uid('r')
  const { defaultAutonomy } = await settingsRow(t)
  const [maxSort] = await t.select({ m: sql<number>`coalesce(max(${s.routines.sortOrder}), 0)::int` }).from(s.routines)
  await t.insert(s.routines).values({ id, sortOrder: maxSort.m + 1, name: 'New automation', schedule: 'Every day, 9:00 AM', trigger: 'Schedule', condition: 'Always', agentId: 'ops', budget: 1, autonomy: defaultAutonomy, enabled: false, lastRun: 'Never', nextRun: 'When enabled', notify: 'Briefing', scope: 'Portfolio', clientId: null, setupDone: false, spec: null, state: 'adopted' })
  await bump(t)
  return ok([], id)
}

function businessReviewRow(subject: ProjectSubject & { name: string }, sortOrder: number, schedule: string, assigned: boolean): typeof s.routines.$inferInsert {
  const { id, kind, name } = subject
  return {
    id: `r-weekly-review-${kind}-${id}`, sortOrder, name: `${name} weekly review`,
    schedule, trigger: 'Schedule', condition: 'Weekly review', agentId: 'ops', budget: 0, autonomy: 2,
    enabled: assigned, lastRun: null, nextRun: schedule, notify: 'Knowledge base', scope: name,
    clientId: assigned ? 'claude' : null, state: 'adopted',
    spec: {
      subject: { id, kind }, when: schedule,
      writes: 'One private weekly review in the knowledge base, linked to this portfolio entry.',
      tools: ['start_run', 'get_business', 'search_knowledge', 'save_knowledge', 'finish_run'],
      steps: [
        `Call get_business with business_id ${JSON.stringify(id)}. Review only the returned entry.`,
        'Use search_knowledge to find this week’s review and any addenda. Skip only if together they cover every non-archived project. Add one private note covering omitted projects if an earlier note is incomplete.',
        'Cover every non-archived project, including Planned work. Group by area, count coverage, state missing objectives or evidence, and record one measurable next action. Check the prior recommendation against verified evidence.',
        ...(kind === 'external' ? ['Use only authorized information about this organization. Keep its finances and metrics out of company rollups.'] : []),
        'Save one private note with save_knowledge, type "Business review", titled with the entry name and the date (YYYY-MM-DD). The server links it to the entry.',
      ],
    },
  }
}

export async function ensureBusinessReview(t: Tx, subject: ProjectSubject & { name: string }) {
  const [{ timeZone }, [{ m }]] = await Promise.all([
    settingsRow(t),
    t.select({ m: sql<number>`coalesce(max(${s.routines.sortOrder}), 0)::int` }).from(s.routines),
  ])
  await t.insert(s.routines).values(businessReviewRow(subject, m + 1, `Monday at 9:00 AM (${timeZone})`, false)).onConflictDoNothing()
}

export async function addPortfolioReviews(t: Tx): Promise<Result> {
  const [businesses, entities, [maxSort], { timeZone }] = await Promise.all([
    t.select({ id: s.businesses.id, name: s.businesses.name }).from(s.businesses)
      .where(and(eq(s.businesses.review, 'accepted'), inArray(s.businesses.kind, ['owned', 'internal', 'managed'])))
      .orderBy(asc(s.businesses.sortOrder), asc(s.businesses.id)),
    t.select({ id: s.entities.id, name: s.entities.name }).from(s.entities)
      .where(and(eq(s.entities.review, 'accepted'), eq(s.entities.kind, 'external')))
      .orderBy(asc(s.entities.sortOrder), asc(s.entities.id)),
    t.select({ m: sql<number>`coalesce(max(${s.routines.sortOrder}), 0)::int` }).from(s.routines),
    settingsRow(t),
  ])
  // Match on the reviewed entry, not the routine id: an organization later managed as a business keeps its old review.
  const reviewed = new Set((await t.select({ id: sql<string>`${s.routines.spec}->'subject'->>'id'` }).from(s.routines)
    .where(sql`${s.routines.condition} = 'Weekly review' and ${s.routines.spec}->'subject'->>'id' is not null`)).map((r) => r.id))
  const all = [
    ...businesses.map((b) => ({ ...b, kind: 'business' as const })),
    ...entities.map((e) => ({ ...e, kind: 'external' as const })),
  ]
  if (!all.length) return fail('Add a business or external organization first.')
  const subjects = all.filter((x) => !reviewed.has(x.id))
  if (!subjects.length) return ok([{ text: 'Every portfolio entry already has a weekly review.', tone: 'info' }])

  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
  const inserted = await t.insert(s.routines).values(subjects.map((subject, index) => {
    const schedule = `${weekdays[index % weekdays.length]} at ${index % 10 < 5 ? '8:00' : '9:00'} AM (${timeZone})`
    return businessReviewRow(subject, maxSort.m + index + 1, schedule, true)
  })).onConflictDoNothing().returning({ id: s.routines.id })
  if (!inserted.length) return ok([{ text: 'Every portfolio entry already has a weekly review.', tone: 'info' }])

  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder added ${inserted.length} weekly portfolio entry reviews` })
  await bump(t)
  return ok([{ text: `Added ${inserted.length} weekly reviews. Set up their schedules in Claude.`, tone: 'success' }])
}

/** Reuse the existing business review and its history when adopting the shared runner. */
export async function saveBusinessChecks(t: Tx, subject: ProjectSubject, input: unknown): Promise<Result> {
  if (!subject || typeof subject.id !== 'string' || !['business', 'external'].includes(subject.kind)) return fail('Choose a business.')
  const parsed = input === null ? null : businessChecksSchema.safeParse(input)
  if (parsed && !parsed.success) return fail(parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message].filter(Boolean).join(': ')).join(' '))
  const [entry] = subject.kind === 'business'
    ? await t.select({ name: s.businesses.name }).from(s.businesses).where(and(eq(s.businesses.id, subject.id), eq(s.businesses.review, 'accepted'), inArray(s.businesses.kind, ['owned', 'internal', 'managed']))).for('update')
    : await t.select({ name: s.entities.name }).from(s.entities).where(and(eq(s.entities.id, subject.id), eq(s.entities.review, 'accepted'), eq(s.entities.kind, 'external'))).for('update')
  if (!entry) return fail('That business is unavailable.')
  const [routine] = await t.select().from(s.routines).where(and(
    eq(s.routines.state, 'adopted'),
    or(eq(s.routines.condition, 'Weekly review'), sql`${s.routines.businessChecks} IS NOT NULL`),
    sql`${s.routines.spec} #>> '{subject,id}' = ${subject.id}`,
    sql`${s.routines.spec} #>> '{subject,kind}' = ${subject.kind}`,
  )).orderBy(sql`(${s.routines.businessChecks} IS NOT NULL) DESC`, asc(s.routines.sortOrder)).limit(1).for('update')
  if (!routine) return fail('Add a weekly business review in AI Control first.')
  const [open] = await t.select({ id: s.routineRuns.id }).from(s.routineRuns)
    .where(and(eq(s.routineRuns.routineId, routine.id), eq(s.routineRuns.status, 'running'))).limit(1)
  if (open) return fail('Wait for the current review to finish before changing its checks.')

  if (subject.kind === 'business') {
    const [goal] = await t.select({ checkId: s.businessGoals.checkId }).from(s.businessGoals)
      .where(and(eq(s.businessGoals.businessId, subject.id), eq(s.businessGoals.status, 'active')))
    if (goal && !parsed?.data?.some((check) => check.id === goal.checkId && check.enabled !== false && !check.onceAt)) {
      return fail('Pause the business goal before removing its recurring check or restoring the standalone review.')
    }
  }

  let businessChecks: BusinessCheckState[] | null = routine.businessChecks
  if (parsed?.success) {
    if (!routine.businessChecksActive) {
      if (!routine.clientId || !canSchedule(routine.clientId) || routine.autonomy < 2) return fail('Assign this review to a scheduled AI client at autonomy L2 or higher.')
      const [client] = await t.select().from(s.aiClients).where(eq(s.aiClients.id, routine.clientId))
      const [account] = routine.accountId ? await t.select().from(s.aiClientAccounts)
        .where(and(eq(s.aiClientAccounts.id, routine.accountId), eq(s.aiClientAccounts.clientId, routine.clientId))) : []
      if (!client?.connected || !client.write || (routine.accountId && (!account?.connected || !account.write))) {
        return fail('The assigned runner needs an active connection with write access.')
      }
      const [recent] = await t.select({ at: s.runnerCheckins.at }).from(s.runnerCheckins).where(and(
        eq(s.runnerCheckins.clientId, routine.clientId),
        routine.accountId ? eq(s.runnerCheckins.accountId, routine.accountId) : sql`${s.runnerCheckins.accountId} IS NULL`,
        sql`${s.runnerCheckins.at} > now() - interval '2 hours'`,
        sql`(${s.runnerCheckins.routineIds} IS NULL OR ${s.runnerCheckins.routineIds} ? ${routine.id})`,
      )).limit(1)
      if (!recent) return fail('Run the hourly Factory task once with this business in scope, then save the checks.')
    }
    const { timeZone } = await settingsRow(t)
    businessChecks = initializeChecks(parsed.data, new Date(), timeZone, routine.businessChecks ?? [])
    if (!routine.businessChecksActive && routine.nextDueAt) {
      const weekly = businessChecks.find((check) => !check.onceAt && check.schedules.length === 1 && check.schedules[0] === routine.schedule)
      if (weekly) weekly.dueAt = routine.nextDueAt.toISOString()
    }
  }
  await t.update(s.routines).set({
    businessChecks, businessChecksActive: !!parsed, nextDueAt: parsed && businessChecks ? nextBusinessCheck(businessChecks) : null, version: routine.version + 1,
  }).where(eq(s.routines.id, routine.id))
  await audit(t, { actor: 'founder', kind: 'decision', text: parsed && businessChecks ? `Saved ${businessChecks.length} business checks for ${entry.name}` : `Restored the standalone review for ${entry.name}`, routineId: routine.id })
  await bump(t)
  return ok([{ text: parsed ? 'Business checks saved.' : 'Standalone review restored.', tone: 'success' }])
}

const projectSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000),
  status: z.enum(PROJECT_STATUSES),
  nextAction: z.string().trim().max(400),
  url: z.string().trim().max(2000).pipe(z.union([z.literal(''), z.url({ protocol: /^https?$/ })])),
})
export type ProjectInput = z.input<typeof projectSchema>

export function portfolioProjectScope(subject: ProjectSubject) {
  return subject.kind === 'business' ? eq(s.portfolioProjects.businessId, subject.id) : eq(s.portfolioProjects.entityId, subject.id)
}

export async function savePortfolioProject(t: Tx, subject: ProjectSubject, projectId: string | null, input: ProjectInput): Promise<Result> {
  const parsed = projectSchema.safeParse(input)
  if (!parsed.success) return fail('Enter a project name, a valid status and an optional HTTP or HTTPS link.')
  if (!subject || typeof subject.id !== 'string' || (subject.kind !== 'business' && subject.kind !== 'external')) return fail('Choose a portfolio entry first.')

  const [parent] = subject.kind === 'business'
    ? await t.select({ name: s.businesses.name }).from(s.businesses).where(and(eq(s.businesses.id, subject.id), eq(s.businesses.review, 'accepted'))).for('key share')
    : await t.select({ name: s.entities.name }).from(s.entities).where(and(eq(s.entities.id, subject.id), eq(s.entities.kind, 'external'), eq(s.entities.review, 'accepted'))).for('key share')
  if (!parent) return fail('That portfolio entry is unavailable.')

  const data = { ...parsed.data, url: parsed.data.url || null }
  try {
    const [saved] = await t.transaction(async (inner) => projectId
      ? inner.update(s.portfolioProjects).set(data).where(and(eq(s.portfolioProjects.id, projectId), portfolioProjectScope(subject))).returning({ id: s.portfolioProjects.id })
      : inner.insert(s.portfolioProjects).values({ id: crypto.randomUUID(), ...data, ...(subject.kind === 'business' ? { businessId: subject.id } : { entityId: subject.id }) }).returning({ id: s.portfolioProjects.id }))
    if (!saved) return fail('That project is unavailable in this workspace.')
  } catch (e) {
    const pg = (e as { cause?: { code?: string; constraint_name?: string; constraint?: string } }).cause
    if (pg?.code === '23505' && (pg.constraint_name ?? pg.constraint)?.startsWith('portfolio_projects_')) return fail('A project with that name already exists in this workspace.')
    throw e
  }

  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder ${projectId ? 'updated' : 'added'} “${data.name}” in ${parent.name}` })
  await bump(t)
  return ok([{ text: projectId ? 'Project updated.' : 'Project added.', tone: 'success' }])
}

const tagInput = z.array(z.string().trim().min(1).max(40).regex(/^[^,\p{C}]+$/u)).max(20)

export async function setRecordTags(t: Tx, kind: TagRecordKind, id: string, input: string[]): Promise<Result> {
  const parsed = tagInput.safeParse(input)
  if (!parsed.success) return fail('Use up to 20 tags with 1–40 characters per tag.')
  if (!TAG_RECORD_KINDS.includes(kind) || typeof id !== 'string') return fail('That record is unavailable.')
  const records = { business: s.businesses, external: s.entities, project: s.portfolioProjects, knowledge: s.knowledge } as const
  const record = records[kind]
  const [found] = await t.select({ id: record.id }).from(record).where(and(
    eq(record.id, id),
    kind === 'project' ? undefined : eq(records[kind].review, 'accepted'),
    kind === 'external' ? eq(s.entities.kind, 'external') : undefined,
  )).for('update')
  if (!found) return fail('That record is unavailable.')

  const tags = [...new Set(parsed.data.map((tag) => tag.normalize('NFC').replace(/\s+/g, ' ').toLowerCase()))].sort()
  const key = and(eq(s.recordTags.recordKind, kind), eq(s.recordTags.recordId, id))
  if (tags.length) await t.insert(s.recordTags).values({ recordKind: kind, recordId: id, tags }).onConflictDoUpdate({ target: [s.recordTags.recordKind, s.recordTags.recordId], set: { tags } })
  else await t.delete(s.recordTags).where(key)
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder updated tags for ${kind} ${id}` })
  await bump(t)
  return ok([{ text: 'Tags saved.', tone: 'success' }])
}

export async function addClientAccount(t: Tx, clientId: ClientId, name: string): Promise<Result<string>> {
  const parsed = z.string().trim().min(2).max(60).safeParse(name)
  if (!parsed.success) return fail('Enter an account label with 2–60 characters.')
  const [client] = await t.select({ name: s.aiClients.name }).from(s.aiClients).where(eq(s.aiClients.id, clientId))
  if (!client) return fail('Unknown AI client.')
  const label = parsed.data.replace(/\s+/g, ' ')
  const [created] = await t.insert(s.aiClientAccounts).values({ id: crypto.randomUUID(), clientId, name: label }).onConflictDoNothing().returning({ id: s.aiClientAccounts.id })
  if (!created) return fail('An account with that label already exists for this client.')
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder added the ${client.name} account “${label}”` })
  await bump(t)
  return ok([{ text: 'Account added. Create a token to connect it.', tone: 'success' }], created.id)
}

const accountProfile = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(''), z.email().max(200)])).optional(),
  plan: z.string().trim().max(60).optional(),
  fee: z.number().min(0).max(100_000).nullable().optional(),
}).strict()
export type AccountProfile = z.input<typeof accountProfile>

/**
 * Email, plan, monthly price and (for additional accounts) label of one AI account. accountId null
 * is the client's default account, which keeps its profile on the ai_clients row.
 */
export async function setAccountProfile(t: Tx, clientId: ClientId, accountId: string | null, input: AccountProfile): Promise<Result> {
  const parsed = accountProfile.safeParse(input)
  if (!parsed.success) return fail('Check the email address, and keep the plan under 60 characters and the price between $0 and $100,000.')
  const { name, email, plan, fee } = parsed.data
  const patch = {
    ...(email !== undefined && { email: email || null }),
    ...(plan !== undefined && { plan: plan.replace(/\s+/g, ' ') || null }),
    ...(fee !== undefined && { fee }),
  }
  let label: string | undefined
  if (accountId) {
    try {
      const [row] = await t.update(s.aiClientAccounts).set({ ...patch, ...(name && { name: name.replace(/\s+/g, ' ') }) })
        .where(and(eq(s.aiClientAccounts.id, accountId), eq(s.aiClientAccounts.clientId, clientId))).returning({ name: s.aiClientAccounts.name })
      label = row?.name
    } catch (e) {
      if ((e as { cause?: { code?: string } }).cause?.code === '23505') return fail('Another account of this client already has that label.')
      throw e
    }
  } else {
    if (name) return fail('The default account has no label to change.')
    const [row] = Object.keys(patch).length
      ? await t.update(s.aiClients).set(patch).where(eq(s.aiClients.id, clientId)).returning({ name: s.aiClients.name })
      : await t.select({ name: s.aiClients.name }).from(s.aiClients).where(eq(s.aiClients.id, clientId))
    label = row && `${row.name} (default)`
  }
  if (!label) return fail('That account is unavailable.')
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder updated the account details for “${label}”` })
  await bump(t)
  return ok([{ text: 'Account details saved.', tone: 'success' }])
}

export async function setAccountAccess(t: Tx, id: string, input: Partial<{ connected: boolean; write: boolean }>): Promise<Result> {
  const parsed = z.object({ connected: z.boolean().optional(), write: z.boolean().optional() }).strict().safeParse(input)
  if (!parsed.success || !Object.keys(parsed.data).length) return fail('Choose an account permission to update.')
  const [account] = await t.update(s.aiClientAccounts).set(parsed.data).where(eq(s.aiClientAccounts.id, id)).returning({ name: s.aiClientAccounts.name })
  if (!account) return fail('That account is unavailable.')
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder updated access for “${account.name}”: ${JSON.stringify(parsed.data)}` })
  await bump(t)
  return ok()
}

export async function setRoutineClient(t: Tx, id: string, clientId: ClientId | null, accountId: string | null = null): Promise<Result> {
  const [r] = await t.select().from(s.routines).where(eq(s.routines.id, id))
  if (!r) return { ok: false, toasts: [] }
  if (clientId === null) {
    await t.update(s.routines).set({ clientId: null, accountId: null, setupDone: false }).where(eq(s.routines.id, id))
    await audit(t, { actor: 'founder', kind: 'decision', text: `Founder unassigned routine “${r.name}”` })
    await bump(t)
    return ok([{ text: 'Unassigned. It will not run until you pick a client.', tone: 'info' }])
  }
  const [c] = await t.select().from(s.aiClients).where(eq(s.aiClients.id, clientId))
  if (!c) return { ok: false, toasts: [] }
  const [account] = accountId ? await t.select().from(s.aiClientAccounts).where(and(eq(s.aiClientAccounts.id, accountId), eq(s.aiClientAccounts.clientId, clientId))) : []
  if (accountId && !account) return fail('That account is unavailable for this AI client.')
  if (r.businessChecksActive && (!canSchedule(clientId) || !c.connected || !c.write || (accountId && (!account?.connected || !account.write)))) return fail('Choose a connected and write-enabled account that supports the hourly runner.')
  if (!canSchedule(clientId) && !account) return fail(`${c.name} runs on demand. Select a named account to use it for this routine.`)
  await t.update(s.routines).set({ clientId, accountId, setupDone: false }).where(eq(s.routines.id, id))
  const connection = account ? `${c.name} · ${account.name}` : c.name
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder reassigned routine “${r.name}” to ${connection}` })
  await bump(t)
  return ok([{ text: `Moved to ${connection}. ${canSchedule(clientId) ? 'Set it up there to start running.' : 'Use it on demand.'}`, tone: 'info' }])
}

export async function setRoutineSetup(t: Tx, id: string, setupDone: boolean): Promise<Result> {
  await t.update(s.routines).set({ setupDone }).where(eq(s.routines.id, id))
  await bump(t)
  return ok()
}

export async function setClientAccess(t: Tx, id: ClientId, p: Partial<{ connected: boolean; write: boolean }>): Promise<Result> {
  const [c] = await t.select().from(s.aiClients).where(eq(s.aiClients.id, id))
  if (!c) return { ok: false, toasts: [] }
  await t.update(s.aiClients).set(p).where(eq(s.aiClients.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder set ${c.name} access: ${Object.entries(p).map(([k, v]) => `${k === 'write' ? 'write access' : 'connected'} ${v ? 'on' : 'off'}`).join(', ')}` })
  await bump(t)
  return ok()
}

export async function updatePolicy(t: Tx, id: string, p: Partial<Pick<Policy, 'enabled' | 'limit'>>): Promise<Result> {
  const [pol] = await t.select().from(s.policies).where(eq(s.policies.id, id))
  if (!pol || pol.locked) return fail('This policy is locked. These actions always ask you.')
  await t.update(s.policies).set(p).where(eq(s.policies.id, id))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder changed policy “${pol.name}”: ${Object.entries(p).map(([k, v]) => `${k} ${v}`).join(', ')}` })
  await bump(t)
  return ok()
}

export async function addPolicy(t: Tx, p: Omit<Policy, 'id' | 'handled'>): Promise<Result> {
  const [maxSort] = await t.select({ m: sql<number>`coalesce(max(${s.policies.sortOrder}), 0)::int` }).from(s.policies)
  await t.insert(s.policies).values({ ...p, id: uid('pol'), handled: 0, sortOrder: maxSort.m + 1, limit: p.limit ?? null, unit: p.unit ?? null, locked: false })
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder created policy “${p.name}”` })
  await bump(t)
  return ok([{ text: 'Policy created. Similar requests are handled automatically from now on.', tone: 'success' }])
}

export async function requestSunset(t: Tx, bizId: string): Promise<Result> {
  const b = await getBiz(t, bizId)
  if (!b) return { ok: false, toasts: [] }
  const monthly = b.costs ? b.costs.infra + b.costs.ai + b.costs.marketing + b.costs.tools : null
  const { mode } = await settingsRow(t)
  const approvedWork = mode === 'demo' ? 'Approval starts the simulated sunset playbook.' : 'Approval creates a manual wind-down checklist in the Knowledge Base.'
  const rationale = `Requested by the founder from the business settings. ${approvedWork}`
  await t.insert(s.approvals).values({ id: `ap-sunset-${b.id}`, title: `Discontinue ${b.name}`, type: 'Discontinuing a business', agentId: 'strategist', biz: b.id, rationale, evidence: ['Founder request'], cost: 0, benefit: [monthly !== null && `Frees about $${monthly} a month`, b.founderHours !== null && `${b.founderHours} founder hours a week`].filter(Boolean).join(' and ') || 'Frees the costs and founder time this business uses.', risks: ['Customers, if any, need notice and data export', 'Other businesses may depend on it'], alternatives: ['Pause instead', 'Move to Maintain with a lower budget'], noAction: 'The business continues as it is.', priority: 'high', status: 'pending', age: 'Just now', rollback: 'Not reversible after infrastructure teardown.', source: 'founder' }).onConflictDoUpdate({ target: s.approvals.id, set: { status: 'pending', age: 'Just now', rationale, createdAt: new Date() } })
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder requested discontinuing ${b.name}` })
  await bump(t)
  return ok([{ text: 'Sunset request filed in the Approval Center. Nothing runs until you approve it.', tone: 'info' }])
}

export async function updatePlaybook(t: Tx, id: string, p: Partial<Omit<Playbook, 'id'>>): Promise<Result> {
  await t.update(s.playbooks).set(p).where(eq(s.playbooks.id, id))
  await bump(t)
  return ok()
}

export async function duplicatePlaybook(t: Tx, id: string): Promise<Result<string>> {
  const [pb] = await t.select().from(s.playbooks).where(eq(s.playbooks.id, id))
  if (!pb) return { ok: false, toasts: [] }
  const nid = uid('pb')
  // The copy is part of the company like the original, so it shows on the Playbooks page.
  await t.insert(s.playbooks).values({ ...pb, id: nid, sortOrder: pb.sortOrder + 1000, name: `${pb.name} (copy)`, version: 'v0.1 draft', runs: [], lessons: [], state: 'adopted', suggestedBy: null })
  await bump(t)
  return ok([{ text: 'Playbook duplicated as a draft', tone: 'success' }], nid)
}

export async function addPlaybook(t: Tx): Promise<Result<string>> {
  const id = uid('pb')
  const [maxSort] = await t.select({ m: sql<number>`coalesce(max(${s.playbooks.sortOrder}), 0)::int` }).from(s.playbooks)
  await t.insert(s.playbooks).values({ id, sortOrder: maxSort.m + 1, name: 'Untitled playbook', category: 'Operate', version: 'v0.1 draft', autonomy: 2, description: 'Describe what this playbook standardizes.', inputs: [{ key: 'scope', label: 'Scope', value: 'One business' }], steps: [{ id: 's1', name: 'First step', group: 'Playbook', agentId: 'ops', deps: [], dur: 3, cost: 0 }], success: ['Define a measurable outcome'], failure: 'Escalate to the founder', retry: 'Retry once, then escalate', runs: [], lessons: [], state: 'adopted' })
  await bump(t)
  return ok([], id)
}

export async function executePlaybook(t: Tx, pbId: string, bizId: string): Promise<Result> {
  const [pb] = await t.select().from(s.playbooks).where(eq(s.playbooks.id, pbId))
  if (!pb) return { ok: false, toasts: [] }
  const st = await settingsRow(t)
  if (st.mode !== 'demo') return fail('Simulated playbook runs are available in demo mode.')
  if (st.emergencyStop) return fail('Emergency stop is on. Turn it off before starting new work.', 'danger')
  const biz = await getBiz(t, bizId)
  await startRun(t, newRun('playbook', bizId, `${pb.name} · ${biz?.name ?? 'Portfolio'}`, pb.steps, await clock(t), { playbookId: pbId }))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder started playbook “${pb.name}” for ${biz?.name ?? 'the portfolio'} (simulated run)` })
  await bump(t)
  return ok([{ text: `Started “${pb.name}” for ${biz?.name ?? 'the portfolio'} (simulated run)`, tone: 'success' }])
}

export async function addKnowledge(t: Tx, k: Pick<KnowledgeDoc, 'title' | 'type' | 'summary'> & Partial<KnowledgeDoc>, actor = 'founder'): Promise<Result<string>> {
  const id = uid('k')
  await t.insert(s.knowledge).values({ id, title: k.title, type: k.type, biz: k.biz ?? 'Portfolio', date: k.date ?? 'Dec 2026', summary: k.summary, body: k.body ?? k.summary, tags: k.tags ?? ['founder-entered'], usedBy: 0, source: actor })
  await bump(t)
  return ok([], id)
}

export async function setStageConfig(t: Tx, stage: Stage, p: Partial<{ entry: string[]; exit: string[]; approvals: string[] }>): Promise<Result> {
  await t.update(s.stageConfigs).set(p).where(eq(s.stageConfigs.stage, stage))
  await bump(t)
  return ok()
}

export async function markNotesRead(t: Tx): Promise<Result> {
  await t.update(s.notes).set({ read: true }).where(eq(s.notes.read, false))
  await bump(t)
  return ok()
}

export async function toggleRun(t: Tx, id: string): Promise<Result> {
  const [r] = await t.select().from(s.workflowRuns).where(eq(s.workflowRuns.id, id))
  if (!r || r.status === 'done') return { ok: false, toasts: [] }
  const time = await clock(t)
  await t.update(s.workflowRuns).set({ status: r.status === 'paused' ? 'running' : 'paused', logs: [...r.logs, { t: time, agentId: 'founder', text: r.status === 'paused' ? 'Resumed by founder' : 'Paused by founder', kind: 'info' }] }).where(eq(s.workflowRuns.id, id))
  await bump(t)
  return ok()
}

export async function approveTask(t: Tx, runId: string, taskId: string): Promise<Result> {
  const [r] = await t.select().from(s.workflowRuns).where(eq(s.workflowRuns.id, runId))
  if (!r || !r.state[taskId]) return { ok: false, toasts: [] }
  const task = r.tasks.find((x) => x.id === taskId)
  await t.update(s.workflowRuns).set({ state: { ...r.state, [taskId]: { ...r.state[taskId], approved: true } } }).where(eq(s.workflowRuns.id, runId))
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder approved task “${task?.name ?? taskId}” in ${r.title}` })
  await bump(t)
  return ok([{ text: 'Approved. The task will start on the next cycle.', tone: 'success' }])
}

export async function fastForward(t: Tx, runId: string): Promise<Result> {
  const [r] = await t.select().from(s.workflowRuns).where(eq(s.workflowRuns.id, runId))
  if (!r) return { ok: false, toasts: [] }
  const time = await clock(t)
  let run = { ...r, status: 'running' as RunRow['status'] }
  for (let i = 0; i < 600 && run.status !== 'done'; i++) run = stepRun(run, time, true)
  await t.update(s.workflowRuns).set({ state: run.state, logs: run.logs, cost: run.cost, ticks: run.ticks, status: run.status, tickedAt: new Date() }).where(eq(s.workflowRuns.id, runId))
  if (run.status === 'done' && r.status !== 'done') await onRunDone(t, run)
  await bump(t)
  return ok()
}

export async function dispatchRemediation(t: Tx, id: string): Promise<Result> {
  const st = await settingsRow(t)
  if (st.emergencyStop) return fail('Emergency stop is on. No agents can be dispatched.', 'danger')
  const [r] = await t.select().from(s.remediations).where(eq(s.remediations.id, id))
  if (!r) return { ok: false, toasts: [] }
  await t.update(s.remediations).set({ status: 'dispatched', dispatchedAt: new Date() }).where(eq(s.remediations.id, id))
  await logActivity(t, { agentId: 'swe', biz: r.biz, text: `Dispatched to coding agent: ${r.issue} (${r.ref})`, kind: 'active', simulated: true })
  await audit(t, { actor: 'founder', kind: 'decision', text: `Founder dispatched a coding agent: ${r.issue} (${r.ref}, simulated)` })
  await bump(t)
  return ok()
}

export async function toggleEmergency(t: Tx): Promise<Result> {
  const st = await settingsRow(t)
  const on = !st.emergencyStop
  await t.update(s.settings).set({ emergencyStop: on }).where(eq(s.settings.id, 1))
  await t.update(s.workflowRuns).set({ status: on ? 'paused' : 'running' }).where(ne(s.workflowRuns.status, 'done'))
  if (on) await t.update(s.routineRuns).set({ status: 'stopped', finishedAt: new Date(), summary: 'Halted by emergency stop' }).where(eq(s.routineRuns.status, 'running'))
  await audit(t, { actor: 'founder', kind: 'decision', text: on ? 'Founder activated emergency stop. All agents and routines halted.' : 'Founder released emergency stop.' })
  await bump(t)
  return ok([{ text: on ? 'Emergency stop is on. All agent execution is halted.' : 'Emergency stop released. Agents resumed.', tone: on ? 'danger' : 'success' }])
}

export async function setValidationReviewed(t: Tx): Promise<Result> {
  await t.update(s.settings).set({ validationReviewed: true }).where(eq(s.settings.id, 1))
  await bump(t)
  return ok()
}

export async function setTimeZone(t: Tx, timeZone: string) {
  try { new Intl.DateTimeFormat('en-US', { timeZone }) } catch { return }
  await t.update(s.settings).set({ timeZone }).where(eq(s.settings.id, 1))
}

// ---------------------------------------------------------------------------------------------
// Leakwatch simulation (12 steps)
// ---------------------------------------------------------------------------------------------

export const SIM_PAGES = ['idea-of-the-week', 'opportunity-discovery', 'approvals', 'idea-of-the-week', 'idea-of-the-week', 'approvals', 'launch-factory', 'business', 'ecosystem', 'growth', 'ai-workforce', 'executive-briefing'] as const

export async function simGo(t: Tx, step: number): Promise<Result<{ page: string; bizId?: string; focusApprovalId: string | null; selectedOppId: string | null; focusNodeId: string | null; scope: string | null }>> {
  step = Math.max(1, Math.min(12, Math.round(step)))
  const runOf = async (kind: 'validation' | 'launch') => (await t.select().from(s.workflowRuns).where(and(eq(s.workflowRuns.kind, kind), eq(s.workflowRuns.bizId, 'leakwatch'))))[0]
  const approvalStatus = async (id: string) => (await t.select({ st: s.approvals.status }).from(s.approvals).where(eq(s.approvals.id, id)))[0]?.st
  if (step >= 4 && (await approvalStatus('ap-lw-validation')) === 'pending') await decideApproval(t, 'ap-lw-validation', 'approved')
  if (step >= 5) { const r = await runOf('validation'); if (r && r.status !== 'done') await fastForward(t, r.id) }
  if (step >= 6) await t.update(s.settings).set({ validationReviewed: true }).where(eq(s.settings.id, 1))
  if (step >= 7 && (await approvalStatus('ap-lw-launch')) === 'pending') await decideApproval(t, 'ap-lw-launch', 'approved')
  if (step >= 8) { const r = await runOf('launch'); if (r && r.status !== 'done') await fastForward(t, r.id) }
  if (step >= 10) {
    const rg = await getBiz(t, 'leakwatch')
    if (rg?.stage === 'Launched') {
      await updateBizRow(t, 'leakwatch', { stage: 'Acquiring Customers', stageSince: new Date(), nextAction: 'Watch the two acquisition experiments. First paying customer target: day 30.' })
      await t.update(s.experiments).set({ status: 'Running' }).where(eq(s.experiments.biz, 'leakwatch'))
    }
  }
  await t.update(s.settings).set({ simStep: step }).where(eq(s.settings.id, 1))
  await bump(t)
  const page = SIM_PAGES[step - 1]
  return ok([], {
    page, bizId: page === 'business' ? 'leakwatch' : undefined,
    focusApprovalId: step === 3 ? 'ap-lw-validation' : step === 6 ? 'ap-lw-launch' : null,
    selectedOppId: step === 2 ? 'opp-leakwatch' : null,
    focusNodeId: step === 9 ? 'leakwatch' : null,
    scope: step === 10 ? 'leakwatch' : step > 10 ? 'all' : null,
  })
}

/**
 * Reset the Leakwatch simulation. Only the records the simulation touches are restored to the
 * seed; the founder's other decisions (approvals, budgets, policies...) are left alone. The audit
 * log keeps its history and records the reset.
 */
export async function resetSim(t: Tx): Promise<Result> {
  const seed = seedRows()
  const rgBiz = seed.businesses.find((b) => b.id === 'leakwatch')!
  const rgOpp = seed.opportunities.find((o) => o.id === 'opp-leakwatch')!
  const rgApproval = seed.approvals.find((a) => a.id === 'ap-lw-validation')!
  await t.delete(s.businesses).where(eq(s.businesses.id, 'leakwatch'))
  await t.insert(s.businesses).values(rgBiz)
  await t.update(s.opportunities).set({ status: rgOpp.status }).where(eq(s.opportunities.id, 'opp-leakwatch'))
  await t.delete(s.approvals).where(inArray(s.approvals.id, ['ap-lw-validation', 'ap-lw-launch']))
  await t.insert(s.approvals).values(rgApproval)
  await t.delete(s.experiments).where(like(s.experiments.id, 'ex-rg%'))
  await t.delete(s.knowledge).where(eq(s.knowledge.id, 'k-lw'))
  await t.delete(s.routines).where(eq(s.routines.id, 'r-rg'))
  await t.delete(s.workflowRuns).where(eq(s.workflowRuns.bizId, 'leakwatch'))
  for (const seedAgent of seed.agents) {
    if (!Array.isArray(seedAgent.businesses)) continue
    const [a] = await t.select().from(s.agents).where(eq(s.agents.id, seedAgent.id))
    if (a && Array.isArray(a.businesses) && a.businesses.includes('leakwatch') && !seedAgent.businesses.includes('leakwatch')) {
      await t.update(s.agents).set({ businesses: a.businesses.filter((x) => x !== 'leakwatch') }).where(eq(s.agents.id, a.id))
    }
  }
  await t.update(s.settings).set({ simStep: 0, validationReviewed: false }).where(eq(s.settings.id, 1))
  await audit(t, { actor: 'founder', kind: 'decision', text: 'Founder reset the Leakwatch simulation to its starting state' })
  await bump(t)
  return ok([{ text: 'Simulation reset to the starting state', tone: 'info' }])
}

// ---------------------------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------------------------

export async function readVersion() {
  const [row] = await db.select({ version: s.settings.version, emergencyStop: s.settings.emergencyStop }).from(s.settings).where(eq(s.settings.id, 1))
  return row ?? { version: 0, emergencyStop: false }
}

export async function readRuns() {
  return db.select().from(s.workflowRuns).orderBy(desc(s.workflowRuns.createdAt))
}

export { asc, desc }
