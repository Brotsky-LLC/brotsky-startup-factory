import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeCadence, firstDue, nextSlot, parseSchedule, scheduleTimeZone } from '@/lib/cadence'

test('the built-in template schedules are understood', () => {
  assert.deepEqual(parseSchedule('Every day, 7:00 AM'), { kind: 'daily', at: { h: 7, m: 0 } })
  assert.deepEqual(parseSchedule('Mondays, 6:00 AM'), { kind: 'weekly', days: ['mon'], at: { h: 6, m: 0 } })
  assert.deepEqual(parseSchedule('Fridays, 4:00 PM'), { kind: 'weekly', days: ['fri'], at: { h: 16, m: 0 } })
  assert.deepEqual(parseSchedule('1st of each month'), { kind: 'monthly', day: 1, at: { h: 9, m: 0 } })
  assert.deepEqual(parseSchedule('Continuous'), { kind: 'hourly', every: 1 })
  assert.deepEqual(parseSchedule('Once, during onboarding'), { kind: 'once' })
  assert.deepEqual(parseSchedule('Monday at 8:00 AM (America/Los_Angeles)'), { kind: 'weekly', days: ['mon'], at: { h: 8, m: 0 } })
  assert.equal(scheduleTimeZone('Monday at 8:00 AM (America/Los_Angeles)'), 'America/Los_Angeles')
})

test('free-text schedules the founder may type', () => {
  assert.deepEqual(parseSchedule('every 4 hours'), { kind: 'hourly', every: 4 })
  assert.deepEqual(parseSchedule('Weekdays at 9:30am'), { kind: 'weekly', days: ['mon', 'tue', 'wed', 'thu', 'fri'], at: { h: 9, m: 30 } })
  assert.deepEqual(parseSchedule('Tue and Thu, 12:00 PM'), { kind: 'weekly', days: ['tue', 'thu'], at: { h: 12, m: 0 } })
  assert.deepEqual(parseSchedule('15th of every month at 5 pm'), { kind: 'monthly', day: 15, at: { h: 17, m: 0 } })
  assert.equal(parseSchedule('whenever it feels right').kind, 'manual')
  assert.equal(parseSchedule('').kind, 'manual')
  assert.equal(describeCadence(parseSchedule('Every day, 7:00 AM')), 'Every day at 7:00 AM')
})

test('next slot is the first one after the given time, in the company time zone', () => {
  const daily7 = parseSchedule('Every day, 7:00 AM')
  // 2026-12-04 03:00 UTC is Dec 3, 7 PM in Los Angeles: the next 7 AM there is Dec 4, 15:00 UTC.
  assert.equal(nextSlot(daily7, new Date('2026-12-04T03:00:00Z'), 'America/Los_Angeles')?.toISOString(), '2026-12-04T15:00:00.000Z')
  // A run that finished at 7:20 satisfies today's slot; the next is tomorrow.
  assert.equal(nextSlot(daily7, new Date('2026-12-04T15:20:00Z'), 'America/Los_Angeles')?.toISOString(), '2026-12-05T15:00:00.000Z')
  assert.equal(nextSlot(parseSchedule('Mondays, 6:00 AM'), new Date('2026-12-04T12:00:00Z'), 'UTC')?.toISOString(), '2026-12-07T06:00:00.000Z')
  assert.equal(nextSlot(parseSchedule('1st of each month'), new Date('2026-12-04T12:00:00Z'), 'UTC')?.toISOString(), '2027-01-01T09:00:00.000Z')
  assert.equal(nextSlot(parseSchedule('every 4 hours'), new Date('2026-12-04T12:00:00Z'), 'UTC')?.toISOString(), '2026-12-04T16:00:00.000Z')
  assert.equal(nextSlot(parseSchedule('on demand'), new Date(), 'UTC'), null)
})

test('daylight saving time keeps the local clock time', () => {
  const daily7 = parseSchedule('Every day, 7:00 AM')
  // Los Angeles leaves daylight time on 2026-11-01: 7 AM is 14:00 UTC before and 15:00 UTC after.
  assert.equal(nextSlot(daily7, new Date('2026-10-31T20:00:00Z'), 'America/Los_Angeles')?.toISOString(), '2026-11-01T15:00:00.000Z')
  assert.equal(nextSlot(daily7, new Date('2026-10-30T20:00:00Z'), 'America/Los_Angeles')?.toISOString(), '2026-10-31T14:00:00.000Z')
})

test('missed slots collapse into one: after three missed days the next slot is still just tomorrow', () => {
  const daily7 = parseSchedule('Every day, 7:00 AM')
  const lateRun = new Date('2026-12-07T19:00:00Z') // finished days after the Dec 4 slot
  assert.equal(nextSlot(daily7, lateRun, 'UTC')?.toISOString(), '2026-12-08T07:00:00.000Z')
})

test('first due: hourly and once at once, fixed times at their next slot', () => {
  const now = new Date('2026-12-04T12:00:00Z')
  assert.equal(firstDue(parseSchedule('Continuous'), now, 'UTC')?.toISOString(), now.toISOString())
  assert.equal(firstDue(parseSchedule('Once, during onboarding'), now, 'UTC')?.toISOString(), now.toISOString())
  assert.equal(firstDue(parseSchedule('Every day, 7:00 AM'), now, 'UTC')?.toISOString(), '2026-12-05T07:00:00.000Z')
  assert.equal(firstDue(parseSchedule('on demand'), now, 'UTC'), null)
})
