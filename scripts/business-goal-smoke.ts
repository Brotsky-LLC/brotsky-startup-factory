/**
 * Runs the goal workflow through the existing MCP handler and a disposable local Postgres.
 * Run after db:migrate: node --conditions=react-server --import tsx scripts/business-goal-smoke.ts
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db, schema as s } from '@/db'
import type { BusinessGoalInput } from '@/lib/business-goals'
import { readBusinessGoal, saveBusinessGoal, setBusinessGoalStatus } from '@/server/business-goals'
import { saveBusinessChecks } from '@/server/engine'
import { handleMcpRequest } from '@/server/mcp'

const suffix = randomUUID().slice(0, 8)
const businessId = `test-goal-${suffix}`
const routineId = `r-${businessId}`
const checkId = 'goal-review'
const invoiceSource = 'https://example.test/paid-invoices'
const draft = 'Private draft: qualify software service leads by project scope and delivery capacity.'
const identity = { clientId: 'claude', accountId: null } as const

async function call(name: string, args: Record<string, unknown> = {}) {
  const response = await handleMcpRequest(new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }), identity)
  assert.equal(response.status, 200)
  const { result } = await response.json()
  assert.ok(result?.content?.[0]?.text, `Missing tool response for ${name}`)
  return result
}

async function tool(name: string, args?: Record<string, unknown>) {
  const result = await call(name, args)
  assert.ok(!result.isError, result.content[0].text)
  return JSON.parse(result.content[0].text)
}

async function advanceCheck() {
  // Advance the fixture schedule without waiting in real time. The production claim logic stays in use.
  const [routine] = await db.select().from(s.routines).where(eq(s.routines.id, routineId))
  const due = new Date(Date.now() - 60_000)
  await db.update(s.routines).set({
    nextDueAt: due,
    businessChecks: routine.businessChecks!.map((check) => ({ ...check, dueAt: due.toISOString() })),
  }).where(eq(s.routines.id, routineId))
}

async function claim() {
  await advanceCheck()
  const wake = await tool('check_in', { routine_ids: [routineId] })
  assert.ok(wake.due.some((item: { routine_id: string }) => item.routine_id === routineId))
  const run = await tool('start_run', { routine_id: routineId, from_runner: true })
  assert.equal(run.status, 'go', run.reason)
  return run
}

function finishArgs(runId: string, summary: string, progress?: Record<string, unknown>) {
  return {
    run_id: runId,
    outcome: 'done',
    summary,
    check_results: [{
      check_id: checkId, outcome: 'done', summary, evidence: [invoiceSource],
      ...(progress && { goal_progress: progress }),
    }],
  }
}

async function main() {
  assert.ok(process.env.DATABASE_URL, 'Provide the URL of a disposable, migrated local Postgres database.')
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname), 'This smoke test uses local Postgres only.')

  const today = new Date().toISOString().slice(0, 10)
  const deadline = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  const config: BusinessGoalInput = {
    title: 'Test pilot for the software-building service',
    offer: 'Monthly software-building service',
    metricLabel: 'Clients with a paid first invoice',
    targetValue: 2,
    deadline,
    checkId,
    sources: [{ label: 'Paid invoices (fixture)', url: invoiceSource }],
    allowInternalDraft: true,
    baseline: { value: 0, sourceUrl: invoiceSource, observedOn: today },
    latest: null,
  }

  await db.insert(s.businesses).values({
    id: businessId, name: 'Test goal business', kind: 'owned', description: 'Business goal smoke test fixture.',
    mark: 'T', hue: 0, tagline: '', ecosystemRole: '', stage: 'Launched', autonomy: 2, health: 'unknown',
    reviewClass: 'Experiment', revenueConnected: false, agentIds: [], blockers: [], nextAction: '', objectives: [], risks: [],
  })
  await db.insert(s.routines).values({
    id: routineId, name: 'Test goal routine', schedule: 'Every day, 9:00 AM', trigger: 'Schedule',
    condition: 'Weekly review', agentId: 'ops', budget: 0, autonomy: 2, enabled: true,
    nextRun: '', notify: 'Knowledge base', scope: 'Test goal business', clientId: 'claude', state: 'adopted',
    spec: { subject: { id: businessId, kind: 'business' }, when: 'Every day, 9:00 AM', writes: 'Test findings.', tools: [], steps: [] },
  })
  await tool('check_in', { routine_ids: [routineId] })
  const checks = await db.transaction((t) => saveBusinessChecks(t, { id: businessId, kind: 'business' }, [
    { id: checkId, name: 'Review goal progress', schedules: ['Every day, 9:00 AM'], instructions: 'Check the founder’s invoice evidence and choose the next action.' },
  ]))
  assert.ok(checks.ok, JSON.stringify(checks))

  const saved = await db.transaction((t) => saveBusinessGoal(t, businessId, config, null))
  assert.ok(saved.ok, JSON.stringify(saved))
  const draftGoal = await readBusinessGoal(businessId)
  assert.equal(draftGoal.goal?.status, 'draft')
  const inactive = await claim()
  assert.equal(inactive.business_goal, undefined)
  await tool('finish_run', finishArgs(inactive.run_id, 'Ordinary check while goal is in draft.'))
  assert.deepEqual((await readBusinessGoal(businessId)).cycles, [])

  const activated = await db.transaction((t) => setBusinessGoalStatus(t, businessId, 'active', draftGoal.goal!.revision))
  assert.ok(activated.ok, JSON.stringify(activated))
  const first = await claim()
  assert.equal(first.business_goal.baseline.value, 0)
  assert.equal(first.business_goal.baseline.sourceUrl, invoiceSource)
  assert.equal(first.business_goal.previous, null)
  assert.equal(first.business_goal.target, 2)
  assert.ok((await call('get_business', { run_id: first.run_id, business_id: 'other-business' })).isError, 'The goal runner must stay scoped to its own business.')
  const firstFinish = finishArgs(first.run_id, 'Established the founder-recorded baseline and prepared an internal sales qualification draft.', {
    revision: first.business_goal.revision, previous_run_id: null,
    next_action: 'Draft criteria for qualifying new software-building leads.', private_draft: draft,
  })
  await tool('finish_run', firstFinish)
  assert.equal((await readBusinessGoal(businessId)).cycles[0].draft, draft)
  assert.ok((await call('finish_run', firstFinish)).isError, 'A replay must not insert a duplicate cycle.')
  console.log('Run 1 read the invoice baseline and saved a private draft.')

  const second = await claim()
  const resumed = await tool('get_business', { run_id: second.run_id, business_id: businessId })
  assert.equal(second.business_goal.previous.run_id, first.run_id)
  assert.equal(resumed.business_goal.previous.private_draft, draft)
  const missingPrior = await call('finish_run', finishArgs(second.run_id, 'New work.', {
    revision: second.business_goal.revision, previous_run_id: null, next_action: 'Prepare an intake checklist.',
  }))
  assert.ok(missingPrior.isError, 'A completed cycle must assess the prior action.')
  await tool('finish_run', finishArgs(second.run_id, 'No new paid invoice evidence. The draft identified delivery capacity as an intake criterion.', {
    revision: second.business_goal.revision, previous_run_id: first.run_id,
    prior_review: 'The internal draft captured qualification criteria. It was not sent and has no sales outcome yet.',
    next_action: 'Prepare an intake checklist to apply the qualification criteria consistently.',
  }))
  const { goal, cycles } = await readBusinessGoal(businessId)
  assert.equal(cycles.length, 2)
  assert.equal(cycles[0].priorRunId, first.run_id)
  assert.match(cycles[0].summary, /has no sales outcome yet/)
  assert.match(cycles[0].nextAction, /intake checklist/)
  assert.equal(goal?.latest, null, 'A run cannot populate the founder’s official measurement.')
  console.log('Run 2 read the private draft from Run 1, assessed it, and recorded a different next action.')

  const paused = await db.transaction((t) => setBusinessGoalStatus(t, businessId, 'paused', goal!.revision))
  assert.ok(paused.ok, JSON.stringify(paused))
  const ordinary = await claim()
  assert.equal(ordinary.business_goal, undefined)
  await tool('finish_run', finishArgs(ordinary.run_id, 'Ordinary check while goal is paused.'))
  assert.equal((await readBusinessGoal(businessId)).cycles.length, 2)
  console.log('Draft and paused goals stayed outside the scheduled goal loop.')
}

// The fixture and its audit trail belong to the disposable test database.
void main().then(() => process.exit(0), (error) => {
  console.error(error)
  process.exit(1)
})
