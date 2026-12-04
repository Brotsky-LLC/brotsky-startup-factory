import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prEventKey, pullRequestEventSchema } from './pr-event'

test('PR claims distinguish repos, PRs, revisions and individual deliveries', () => {
  const head = 'a'.repeat(40)
  const base = pullRequestEventSchema.parse({ repository: 'Org/Repo', number: 28, head_sha: head.toUpperCase(), kind: 'review', event_id: 'review-1' })
  assert.equal(prEventKey(base), `org/repo:28:${head}:review:review-1`)
  for (const changed of [{ repository: 'org/other' }, { number: 29 }, { head_sha: 'b'.repeat(40) }, { event_id: 'review-2' }]) {
    assert.notEqual(prEventKey({ ...base, ...changed }), prEventKey(base))
  }
  assert.equal(prEventKey({ ...base, event_id: undefined }), null)
  assert.equal(pullRequestEventSchema.safeParse({ ...base, head_sha: 'aabb' }).success, false)
})
