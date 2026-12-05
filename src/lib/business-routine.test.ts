import assert from 'node:assert/strict'
import { test } from 'node:test'
import { businessChecksSchema, dueBusinessChecks, finishBusinessCheck, initializeChecks, nextBusinessCheck } from './business-routine'

const zone = 'America/Los_Angeles'
const now = new Date('2026-12-04T16:40:00Z')
const weekly = { id: 'weekly-review', name: 'Weekly review', instructions: 'Review all projects.', schedules: ['Friday at 9:00 AM'] }
const hourly = { id: 'hourly', name: 'Fleet monitor', instructions: 'Record changes.', schedules: ['Every hour'] }

test('checks follow independent cadences and use the earliest configured slot', () => {
  const checks = initializeChecks([weekly, hourly, {
    ...weekly, id: 'twice', schedules: ['Weekdays at 8:30 AM', 'Weekdays at 17:30'],
  }], now, zone)
  assert.deepEqual(dueBusinessChecks(checks, now).map((check) => check.id), ['hourly'])
  assert.equal(checks[0].dueAt, '2026-12-04T17:00:00.000Z')
  assert.equal(checks[2].dueAt, '2026-12-05T01:30:00.000Z')
  const completed = finishBusinessCheck(checks[1], 'done', now, zone)
  assert.equal(nextBusinessCheck([checks[0], completed])?.toISOString(), checks[0].dueAt)
})

test('blocked checks retry twice without moving other checks', () => {
  const [first] = initializeChecks([hourly], now, zone)
  const retry = finishBusinessCheck(first, 'blocked', now, zone)
  assert.equal(retry.retryAt, '2026-12-04T17:30:00.000Z')
  assert.equal(retry.dueAt, first.dueAt)
  const second = finishBusinessCheck(retry, 'blocked', new Date(retry.retryAt!), zone)
  const exhausted = finishBusinessCheck(second, 'blocked', new Date(second.retryAt!), zone)
  assert.equal(exhausted.retryAt, undefined)
  assert.equal(exhausted.dueAt, '2026-12-04T19:20:00.000Z')
})

test('paused checks stay quiet and completed reminders survive prompt edits', () => {
  const reminder = { ...hourly, schedules: [], onceAt: '2026-12-04T08:30:00-08:00' }
  const [paused] = initializeChecks([{ ...reminder, enabled: false }], now, zone)
  assert.equal(nextBusinessCheck([paused]), null)
  const [ready] = initializeChecks([reminder], now, zone, [paused])
  assert.equal(dueBusinessChecks([ready], now).length, 1)
  const done = finishBusinessCheck(ready, 'done', now, zone)
  const [edited] = initializeChecks([{ ...reminder, instructions: 'Changed prompt' }], now, zone, [done])
  assert.equal(nextBusinessCheck([edited]), null)
  assert.equal(edited.lastOutcome, 'done')
  assert.equal(edited.instructions, 'Changed prompt')
})

test('import requires unique IDs, an explicit time zone for reminders and supported recurring schedules', () => {
  assert.equal(businessChecksSchema.safeParse([weekly, weekly]).success, false)
  assert.equal(businessChecksSchema.safeParse([{ ...weekly, schedules: ['On next event'] }]).success, false)
  assert.equal(businessChecksSchema.safeParse([{ ...weekly, onceAt: '2026-12-04T09:00:00-08:00' }]).success, false)
  assert.equal(businessChecksSchema.safeParse([{ ...weekly, schedules: [], onceAt: '2026-12-04T09:00:00' }]).success, false)
  assert.equal(businessChecksSchema.safeParse([{ ...weekly, schedules: [], onceAt: '2026-12-04T09:00:00-08:00' }]).success, true)
})
