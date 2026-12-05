import assert from 'node:assert/strict'
import { test } from 'node:test'
import { businessGoalInputSchema, businessGoalState, type BusinessGoal } from './business-goals'

const goal: BusinessGoal = {
  businessId: 'factory', title: 'Sell the service', offer: 'Monthly software delivery', metricLabel: 'Paid pilots',
  targetValue: 2, deadline: '2026-12-04', checkId: 'sales-review', sources: [], allowInternalDraft: false,
  baseline: null, latest: null, revision: 1, status: 'active', updatedAt: '2026-12-01T08:00:00Z',
}
const zone = 'America/Los_Angeles'
const deadlineDay = new Date('2026-12-05T07:59:59Z')
const afterDeadline = new Date('2026-12-05T08:00:00Z')
const observation = { value: 2, sourceUrl: 'https://example.com/invoices', observedOn: '2026-12-04' }

test('a goal remains eligible through the deadline in the company time zone', () => {
  assert.equal(businessGoalState(goal, deadlineDay, zone), 'active')
  assert.equal(businessGoalState(goal, afterDeadline, zone), 'expired')
  assert.equal(businessGoalState({ ...goal, status: 'paused' }, deadlineDay, zone), 'paused')
  assert.equal(businessGoalState({ ...goal, status: 'draft' }, deadlineDay, zone), 'draft')
})

test('a dated metric observation can meet the target through the deadline', () => {
  assert.equal(businessGoalState({ ...goal, latest: observation }, deadlineDay, zone), 'target_met')
  assert.equal(businessGoalState({ ...goal, latest: observation }, afterDeadline, zone), 'target_met')
  assert.equal(businessGoalState({ ...goal, latest: { ...observation, observedOn: '2026-12-05' } }, afterDeadline, zone), 'expired')
})

test('goal inputs require safe evidence links and ordered, real dates', () => {
  const { businessId: _businessId, status: _status, revision: _revision, updatedAt: _updatedAt, ...input } = goal
  assert.equal(businessGoalInputSchema.safeParse({ ...input, checkId: null, latest: observation }).success, true)
  assert.equal(businessGoalInputSchema.safeParse({ ...input, deadline: '2026-02-30' }).success, false)
  assert.equal(businessGoalInputSchema.safeParse({ ...input, latest: { ...observation, sourceUrl: 'javascript:alert(1)' } }).success, false)
  assert.equal(businessGoalInputSchema.safeParse({ ...input, baseline: observation, latest: { ...observation, observedOn: '2026-12-03' } }).success, false)
  assert.equal(businessGoalInputSchema.safeParse({ ...input, targetValue: Infinity }).success, false)
})
