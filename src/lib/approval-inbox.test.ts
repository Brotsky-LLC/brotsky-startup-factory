import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Approval } from '@/data/misc'
import {
  activeFilterCount, bulkToasts, DEFAULT_QUERY, filterApprovals, inboxFacets, inboxList, matchesText, nextAfterDecision,
  parseBulkRequest, pruneOverrides, pruneSelection, queryFromParams, queryToParams, selectionSummary, sortApprovals, withOverrides,
  type InboxQuery,
} from './approval-inbox'

const ap = (id: string, o: Partial<Approval> = {}): Approval => ({
  id, title: `Request ${id}`, type: 'Publishing external content', agentId: 'sales', biz: 'acme', rationale: 'Because.', evidence: [], cost: 0,
  benefit: 'Something.', risks: [], alternatives: [], noAction: 'Nothing happens.', priority: 'medium', status: 'pending', age: '1 day', ...o,
})

// Server order: newest first.
const LIST = [
  ap('a', { title: 'Send outreach emails', biz: 'mergeboat', priority: 'high', cost: 0, agentId: 'sales' }),
  ap('b', { title: 'Raise the AI budget', biz: 'echofinch', priority: 'medium', cost: 60, type: 'Increasing operating budgets', agentId: 'finance', evidence: ['$188 of $200 used'] }),
  ap('c', { title: 'Run a database migration', biz: 'postpuffin', priority: 'low', cost: 0, type: 'Approving sensitive production changes' }),
  ap('d', { title: 'Directory listing sprint', biz: 'postpuffin', priority: 'high', cost: 45 }),
  ap('e', { title: 'Old decision', biz: 'echofinch', status: 'approved', cost: 10 }),
]
const names = { biz: (id: string) => ({ mergeboat: 'Mergeboat', echofinch: 'Echofinch', postpuffin: 'Postpuffin' })[id] ?? id, agent: (id: string) => (id === 'finance' ? 'Finance Manager' : id) }
const q = (p: Partial<InboxQuery> = {}): InboxQuery => ({ ...DEFAULT_QUERY, ...p })
const ids = (l: Approval[]) => l.map((a) => a.id)

test('the default view shows pending requests in server order', () => {
  assert.deepEqual(ids(inboxList(LIST, q(), names)), ['a', 'b', 'c', 'd'])
  assert.deepEqual(ids(inboxList(LIST, q({ view: 'decided' }), names)), ['e'])
  assert.deepEqual(ids(inboxList(LIST, q({ view: 'all' }), names)), ['a', 'b', 'c', 'd', 'e'])
})

test('filters by business, priority, type and cost', () => {
  assert.deepEqual(ids(filterApprovals(LIST, q({ biz: 'postpuffin' }))), ['c', 'd'])
  assert.deepEqual(ids(filterApprovals(LIST, q({ priority: 'high' }))), ['a', 'd'])
  assert.deepEqual(ids(filterApprovals(LIST, q({ type: 'Increasing operating budgets' }))), ['b'])
  assert.deepEqual(ids(filterApprovals(LIST, q({ costly: true }))), ['b', 'd'])
  assert.deepEqual(ids(filterApprovals(LIST, q({ biz: 'postpuffin', priority: 'high' }))), ['d'])
})

test('text search matches every word anywhere, case-insensitively, including business and agent names', () => {
  assert.equal(matchesText(LIST[1], 'BUDGET'), true)
  assert.equal(matchesText(LIST[1], '$188'), true, 'evidence is searchable')
  assert.equal(matchesText(LIST[1], 'echofinch finance manager', names), true)
  assert.equal(matchesText(LIST[1], 'budget mergeboat', names), false, 'all words must match')
  assert.equal(matchesText(LIST[1], '   '), true)
  assert.deepEqual(ids(filterApprovals(LIST, q({ q: 'postpuffin' }), names)), ['c', 'd'])
})

test('sorts by age, priority, cost and business, with server order breaking ties', () => {
  const pending = LIST.filter((a) => a.status === 'pending')
  assert.deepEqual(ids(sortApprovals(pending, 'newest')), ['a', 'b', 'c', 'd'])
  assert.deepEqual(ids(sortApprovals(pending, 'oldest')), ['d', 'c', 'b', 'a'])
  assert.deepEqual(ids(sortApprovals(pending, 'priority')), ['a', 'd', 'b', 'c'])
  assert.deepEqual(ids(sortApprovals(pending, 'cost-high')), ['b', 'd', 'a', 'c'])
  assert.deepEqual(ids(sortApprovals(pending, 'cost-low')), ['a', 'c', 'd', 'b'])
  assert.deepEqual(ids(sortApprovals(pending, 'business', names)), ['b', 'a', 'c', 'd'])
  assert.deepEqual(ids(pending), ['a', 'b', 'c', 'd'], 'sorting does not mutate the input')
})

test('facets count within the current view', () => {
  const f = inboxFacets(LIST, 'pending')
  assert.equal(f.biz.get('postpuffin'), 2)
  assert.equal(f.biz.get('echofinch'), 1, 'the decided Echofinch request is not counted')
  assert.deepEqual(f.priority, { high: 2, medium: 1, low: 1 })
  assert.equal(f.type.get('Publishing external content'), 2)
})

test('counts active filters, ignoring view and sort', () => {
  assert.equal(activeFilterCount(q({ view: 'all', sort: 'oldest' })), 0)
  assert.equal(activeFilterCount(q({ biz: 'x', priority: 'low', type: 't', q: ' hi ', costly: true })), 5)
  assert.equal(activeFilterCount(q({ q: '   ' })), 0)
})

test('the inbox state round-trips through the URL and keeps unrelated params', () => {
  const state = q({ view: 'all', biz: 'postpuffin', priority: 'high', type: 'Publishing external content', q: 'directory sprint', sort: 'cost-high', costly: true })
  const params = queryToParams(state, new URLSearchParams('focus=ap-1'))
  assert.equal(params.get('focus'), 'ap-1')
  assert.deepEqual(queryFromParams(params), state)
  assert.equal(queryToParams(DEFAULT_QUERY, new URLSearchParams('q=old&biz=x')).toString(), '', 'defaults clear the params')
})

test('bad URL values fall back to defaults', () => {
  assert.deepEqual(queryFromParams(new URLSearchParams('view=nope&sort=random&priority=urgent&costly=yes')), DEFAULT_QUERY)
  assert.equal(queryFromParams(new URLSearchParams(`q=${'x'.repeat(500)}`)).q.length, 200)
})

test('selection summary totals only pending requests', () => {
  assert.deepEqual(selectionSummary(LIST, ['a', 'b', 'd', 'e']), { count: 4, pending: 3, cost: 105, high: 2 })
  assert.deepEqual(selectionSummary(LIST, []), { count: 0, pending: 0, cost: 0, high: 0 })
})

test('pruning the selection drops hidden and decided requests', () => {
  const visible = inboxList(LIST, q({ biz: 'postpuffin' }))
  assert.deepEqual(pruneSelection(['a', 'c', 'd', 'e'], visible), ['c', 'd'])
})

test('after a decision the inbox moves to the next pending request, then the one above', () => {
  const l = inboxList(LIST, q({ view: 'all' }))
  assert.equal(nextAfterDecision(l, 'b', ['b']), 'c')
  assert.equal(nextAfterDecision(l, 'd', ['d']), 'c', 'the decided e below is skipped, so it goes up')
  assert.equal(nextAfterDecision(l, 'a', ['a', 'b', 'c']), 'd', 'bulk-decided requests are skipped')
  assert.equal(nextAfterDecision(l, 'a', ['a', 'b', 'c', 'd']), null)
  assert.equal(nextAfterDecision(l, 'missing', []), 'a')
  assert.equal(nextAfterDecision([], null, []), null)
})

test('optimistic decisions show until the server reports another status', () => {
  const overrides = { b: { from: 'pending' as const, to: 'approved' as const, note: 'ok' }, d: { from: 'pending' as const, to: 'modified' as const, cost: 20 } }
  const shown = withOverrides(LIST, overrides)
  assert.equal(shown.find((a) => a.id === 'b')?.status, 'approved')
  assert.equal(shown.find((a) => a.id === 'b')?.note, 'ok')
  assert.equal(shown.find((a) => a.id === 'd')?.cost, 20)
  assert.equal(LIST[1].status, 'pending', 'the server list is not mutated')
  // The server answered differently (another session rejected it): the server wins.
  const server = LIST.map((a) => (a.id === 'b' ? { ...a, status: 'rejected' as const } : a))
  assert.equal(withOverrides(server, overrides).find((a) => a.id === 'b')?.status, 'rejected')
  assert.deepEqual(Object.keys(pruneOverrides(server, overrides)), ['d'])
  assert.equal(withOverrides(LIST, {}), LIST)
})

test('bulk results become one or two toasts', () => {
  const ok = (id: string) => ({ id, title: `T ${id}`, ok: true, toasts: [{ text: 'Approved.', tone: 'success' as const }] })
  const bad = (id: string) => ({ id, title: `T ${id}`, ok: false, toasts: [{ text: 'This approval has already been decided.', tone: 'warning' as const }] })
  assert.deepEqual(bulkToasts('approved', [ok('1'), ok('2')]), [{ text: 'Approved 2 requests.', tone: 'success' }])
  assert.deepEqual(bulkToasts('rejected', [ok('1')]), [{ text: 'Rejected 1 request.', tone: 'info' }])
  assert.deepEqual(bulkToasts('deferred', [ok('1'), bad('2')]), [
    { text: 'Deferred 1 request.', tone: 'info' },
    { text: '1 request not changed (“T 2”): This approval has already been decided.', tone: 'warning' },
  ])
  assert.equal(bulkToasts('approved', [bad('1'), bad('2')])[0].text, '2 requests not changed: This approval has already been decided.')
  assert.deepEqual(bulkToasts('approved', []), [{ text: 'Nothing to change.', tone: 'info' }])
})

test('bulk requests from the browser are validated', () => {
  assert.deepEqual(parseBulkRequest(['a', 'a', 'b'], 'approved'), { ids: ['a', 'b'], status: 'approved' })
  assert.ok('error' in parseBulkRequest(['a'], 'modified'), 'modify needs an amount, so it is single-only')
  assert.ok('error' in parseBulkRequest(['a'], 'pending'))
  assert.ok('error' in parseBulkRequest([], 'approved'))
  assert.ok('error' in parseBulkRequest('a', 'approved'))
  assert.ok('error' in parseBulkRequest([1], 'approved'))
  assert.ok('error' in parseBulkRequest(Array.from({ length: 101 }, (_, i) => `id${i}`), 'rejected'))
})
