import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPortal, type PortalRows } from './portal'

const biz = (id: string, name: string) => ({
  id, name, tagline: '', description: `${name} description`, url: null, stage: 'Launched', health: 'healthy', stageSince: new Date(Date.now() - 3 * 86_400_000),
  objectives: ['Grow'], nextAction: 'Ship', risks: [], revenueConnected: false, mrr: 999, customers: 9, budget: 100, costs: { infra: 10, ai: 5 }, costsBasis: 'estimate',
  // Fields the portal must never pass through, even if a loader selected them by mistake.
  autonomy: 4, agentIds: ['coo'], sim: { secret: true },
})

const rows: PortalRows = {
  businesses: [biz('acme', 'Acme'), biz('other', 'Other')] as never,
  projects: [{ id: 'p1', businessId: 'acme', name: 'Site', description: '', status: 'Active', nextAction: '', url: null }, { id: 'p2', businessId: 'other', name: 'Secret', description: '', status: 'Active', nextAction: '', url: null }],
  experiments: [{ id: 'e1', biz: 'acme', name: 'Ads', channel: 'Paid', hypothesis: 'h', status: 'Running', leads: 1, signups: 0, result: null, success: 's' }, { id: 'e2', biz: 'other', name: 'Hidden', channel: 'x', hypothesis: 'h', status: 'Running', leads: 1, signups: 0, result: null, success: 's' }],
  knowledge: [{ id: 'k1', biz: 'Acme', title: 'By name', type: 'Note', date: '', summary: '', body: 'b' }, { id: 'k2', biz: 'other', title: 'Hidden', type: 'Note', date: '', summary: '', body: 'b' }],
  activity: [{ id: 'a1', biz: 'acme', time: '10:00', text: 'did a thing', kind: 'done' }, { id: 'a2', biz: 'other', time: '10:00', text: 'hidden', kind: 'done' }],
}

test('only granted businesses come out', () => {
  const out = buildPortal({ businesses: ['acme', 'missing'], sections: ['overview'] }, rows)
  assert.deepEqual(out.map((b) => b.id), ['acme'])
  assert.deepEqual(buildPortal({ businesses: [], sections: ['overview', 'projects'] }, rows), [])
})

test('sections that were not granted are absent, not empty', () => {
  const [b] = buildPortal({ businesses: ['acme'], sections: ['overview'] }, rows)
  for (const k of ['metrics', 'projects', 'experiments', 'knowledge', 'activity']) assert.equal(k in b, false, k)
  assert.equal(b.daysInStage, 3)
  assert.equal('autonomy' in b || 'agentIds' in b || 'sim' in b, false)
})

test('granted sections hold only that business’s rows', () => {
  const [b] = buildPortal({ businesses: ['acme'], sections: ['overview', 'metrics', 'projects', 'experiments', 'knowledge', 'activity'] }, rows)
  assert.deepEqual(b.projects?.map((p) => p.id), ['p1'])
  assert.deepEqual(b.experiments?.map((e) => e.id), ['e1'])
  assert.deepEqual(b.knowledge?.map((k) => k.id), ['k1'])
  assert.deepEqual(b.activity?.map((a) => a.id), ['a1'])
  // Unverified revenue is never shown as a number.
  assert.deepEqual(b.metrics, { mrr: null, customers: null, cost: 15, costBasis: 'estimate', budget: 100 })
})
