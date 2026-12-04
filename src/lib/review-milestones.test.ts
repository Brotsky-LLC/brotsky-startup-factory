import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REVIEW_DAY_MAX, reviewMilestoneDays, validReviewMilestoneDays } from '@/data/core'

test('milestone schedules inherit standard days until saved', () => {
  assert.deepEqual(reviewMilestoneDays(), [1, 7, 30, 60, 90, 180])
  assert.deepEqual(reviewMilestoneDays(null, null), [1, 7, 30, 60, 90, 180])
})

test('a business override takes priority and clearing it inherits the current portfolio days', () => {
  const portfolio = [2, 8, 31, 61, 91, 181]
  const override = [3, 10, 35, 65, 95, 185]
  assert.deepEqual(reviewMilestoneDays(portfolio, override), override)
  assert.deepEqual(reviewMilestoneDays(portfolio, null), portfolio)
})

test('a saved schedule requires a positive PostgreSQL integer for every milestone', () => {
  const standard = reviewMilestoneDays()
  assert.equal(validReviewMilestoneDays(standard), true)
  assert.equal(validReviewMilestoneDays(standard.slice(1)), false)
  assert.equal(validReviewMilestoneDays([...standard, 190]), false)
  for (const day of [0, -1, 1.5, NaN, Infinity, REVIEW_DAY_MAX + 1, '1', null]) {
    assert.equal(validReviewMilestoneDays([day, ...standard.slice(1)]), false)
  }
  const incomplete = [...standard]
  delete incomplete[0]
  assert.equal(validReviewMilestoneDays(incomplete), false)
})
