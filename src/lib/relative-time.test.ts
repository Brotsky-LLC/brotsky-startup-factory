import { test } from 'node:test'
import assert from 'node:assert/strict'
import { relativeTime } from './relative-time'

const now = Date.parse('2026-12-11T21:00:00Z')

test('formats elapsed time from the timestamp, not a stored label', () => {
  assert.equal(relativeTime('2026-12-11T20:59:30Z', now), '30s ago')
  assert.equal(relativeTime('2026-12-11T20:45:00Z', now), '15m ago')
  assert.equal(relativeTime('2026-12-11T18:00:00Z', now), '3h ago')
  assert.equal(relativeTime('2026-12-04T21:00:00Z', now), '7d ago')
})

test('handles missing, invalid and future timestamps', () => {
  assert.equal(relativeTime(undefined, now), null)
  assert.equal(relativeTime('not a date', now), null)
  assert.equal(relativeTime('2026-12-11T21:05:00Z', now), 'just now')
})
