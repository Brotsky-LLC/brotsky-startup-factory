/**
 * DEMO DATA ONLY. Builds the prototype's sample company (src/data/*, copied from prototype/src/data)
 * for the opt-in demo mode (`npm run db:seed:demo`). Live mode never loads this: a live factory
 * starts empty and is filled by the founder and their AI clients during onboarding.
 * Revenue and customers for the named businesses stay null (Unverified) even in the demo.
 */
import { BUSINESSES, HISTORY, MONTHS_FUTURE, MONTHS_PAST, OTHER_ENTITIES, SHARED_COSTS } from '@/data/core'
import { OPPORTUNITIES, WEEKLY_ARCHIVE } from '@/data/opportunities'
import { AGENTS, ROUTINES } from '@/data/agents'
import { PLAYBOOKS } from '@/data/workflows'
import { ACTIVITY, APPROVALS, ASSET_REUSE, CONTENT_CALENDAR, CROSS_PROMOS, EXPERIMENTS, INTEGRATIONS, KNOWLEDGE, MCP_SERVERS, POLICIES, REMEDIATIONS } from '@/data/misc'
import { AGENT_CLIENT, AI_CLIENTS, ROUTINE_CLIENT, ROUTINE_SETUP, ROUTINE_SPEC } from '@/data/control'
import type * as s from './schema'

type Ins<T extends { $inferInsert: unknown }> = T['$inferInsert']
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

const DAY = 86_400_000
const DEMO = 'demo'

/** The demo's ecosystem map edges (in live mode these come from the founder and the setup routine). */
function demoRelationships(businesses: Ins<typeof s.businesses>[]): Ins<typeof s.relationships>[] {
  const out: Omit<Ins<typeof s.relationships>, 'id'>[] = []
  const products = businesses.filter((b) => b.kind === 'owned')
  out.push({ from: 'holdco', to: 'factory', type: 'ownership', label: 'Owns and operates' }, { from: 'holdco', to: 'founder-blog', type: 'ownership', label: 'Founder brand' })
  for (const b of businesses) {
    if (b.kind === 'owned' || b.kind === 'internal') out.push({ from: 'holdco', to: b.id!, type: 'ownership', label: 'Owns' })
    out.push({ from: 'factory', to: b.id!, type: 'data', label: b.kind === 'proposed' ? 'Researching and validating' : 'Orchestrates and monitors' })
  }
  const SERVICE: [string, 'infrastructure' | 'data' | 'marketing', string][] = [
    ['mergeboat', 'infrastructure', 'Pull request automation and CI cost tracking'],
    ['echofinch', 'data', 'AI visibility monitoring'],
    ['postpuffin', 'marketing', 'Content scheduling and blog publishing'],
    ['tackpin', 'data', 'Feedback collection'],
    ['gridline', 'infrastructure', 'Shared data table component'],
  ]
  for (const [from, type, label] of SERVICE) for (const p of products) if (p.id !== from) out.push({ from, to: p.id!, type, label })
  out.push({ from: 'founder-blog', to: 'factory', type: 'marketing', label: 'Distribution channel for the portfolio' })
  out.push({ from: 'consulting', to: 'holdco', type: 'external', label: 'Consulting revenue' }, { from: 'harborline', to: 'holdco', type: 'external', label: 'Professional relationship' }, { from: 'shiftwatch', to: 'holdco', type: 'external', label: 'Professional relationship' }, { from: 'harborline', to: 'shiftwatch', type: 'ownership', label: 'Harborline owns Shiftwatch' })
  return out.map((r, i) => ({ ...r, id: `rel-demo-${i}`, source: DEMO }))
}

export function seedRows() {
  const now = Date.now()
  const businesses: Ins<typeof s.businesses>[] = clone(BUSINESSES).map(({ daysInStage, ...b }, i) => ({
    ...b, sortOrder: i, url: b.url ?? null, simulated: b.simulated ?? false, internalSavingsHrs: b.internalSavingsHrs ?? null, ageDays: b.ageDays ?? null,
    stageSince: new Date(now - daysInStage * DAY), costsBasis: 'estimate', source: DEMO, review: 'accepted',
  }))
  const entities: Ins<typeof s.entities>[] = OTHER_ENTITIES.map((e, i) => ({ ...e, url: 'url' in e ? (e.url as string) : null, sortOrder: i, source: DEMO }))
  const relationships = demoRelationships(businesses)
  const opportunities: Ins<typeof s.opportunities>[] = clone(OPPORTUNITIES).map((o, i) => ({ ...o, sortOrder: i, bizId: o.bizId ?? null, ideaOfWeek: o.id === 'opp-leakwatch', source: DEMO }))
  const weeklyArchive: Ins<typeof s.weeklyArchive>[] = clone(WEEKLY_ARCHIVE).map((w) => ({ ...w, oppId: w.oppId ?? null }))
  const approvals: Ins<typeof s.approvals>[] = clone(APPROVALS).map((a) => ({ ...a, note: a.note ?? null, rollback: a.rollback ?? null, simulated: a.simulated ?? false, source: DEMO }))
  const policies: Ins<typeof s.policies>[] = clone(POLICIES).map((p, i) => ({ ...p, sortOrder: i, limit: p.limit ?? null, unit: p.unit ?? null, locked: p.locked ?? false, state: 'adopted' as const }))
  const experiments: Ins<typeof s.experiments>[] = clone(EXPERIMENTS).map((e) => ({ ...e, recommendation: e.recommendation ?? null, result: e.result ?? null, simulated: e.simulated ?? false, source: DEMO }))
  const agents: Ins<typeof s.agents>[] = clone(AGENTS).map((a, i) => ({ ...a, sortOrder: i, clientId: AGENT_CLIENT[a.id] ?? 'claude', state: 'adopted' as const }))
  const routines: Ins<typeof s.routines>[] = clone(ROUTINES).map((r, i) => ({
    ...r, sortOrder: i, clientId: ROUTINE_CLIENT[r.id] ?? 'claude', setupDone: ROUTINE_SETUP[r.id] ?? false, spec: ROUTINE_SPEC[r.id] ?? null, state: 'adopted' as const,
  }))
  const aiClients: Ins<typeof s.aiClients>[] = clone(AI_CLIENTS).map((c, i) => ({ ...c, sortOrder: i, connected: true, write: true, lastSeenAt: null }))
  const playbooks: Ins<typeof s.playbooks>[] = clone(PLAYBOOKS).map((p, i) => ({ ...p, sortOrder: i, state: 'adopted' as const }))
  const knowledge: Ins<typeof s.knowledge>[] = clone(KNOWLEDGE).map((k) => ({ ...k, source: DEMO }))
  const integrations: Ins<typeof s.integrations>[] = clone(INTEGRATIONS).map((x, i) => ({ ...x, sortOrder: i, internal: x.internal ?? false, url: x.url ?? null }))
  const mcpServers: Ins<typeof s.mcpServers>[] = clone(MCP_SERVERS).map((x, i) => ({ ...x, sortOrder: i }))
  // Seed activity in display order: the newest item first gets the highest sequence number.
  const activity: Ins<typeof s.activity>[] = clone(ACTIVITY).reverse().map((a) => ({ ...a, simulated: a.simulated ?? false }))
  const auditLog: Ins<typeof s.auditLog>[] = [
    { time: 'Mon 10:41', actor: 'founder', kind: 'decision', text: 'Founder deferred DirectoryDash validation' },
    { time: 'Mon 18:03', actor: 'system', kind: 'decision', text: 'Policy “Auto-merge patch dependency updates” merged 3 pull requests' },
    { time: 'Tue 09:12', actor: 'founder', kind: 'decision', text: 'Founder approved monthly review outcome for Mergeboat (stay in Experiment)' },
  ]
  const notes: Ins<typeof s.notes>[] = [
    { id: 'n3', title: 'Revenue is unverified', body: 'Connect Stripe to replace unknown revenue with actuals.', page: 'integrations', time: 'Tue', read: true, tone: 'warning' },
    { id: 'n2', title: 'Echofinch AI budget at 94%', body: 'The visibility routine pauses in about 3 days without a decision.', page: 'approvals', time: '08:40', read: false, tone: 'warning' },
    { id: 'n1', title: 'Idea of the Week is ready', body: 'Leakwatch scored 80. A $50 validation budget is waiting for your decision.', page: 'idea-of-the-week', time: 'Mon', read: false, tone: 'info' },
  ]
  const remediations: Ins<typeof s.remediations>[] = clone(REMEDIATIONS).map((r, i) => ({ ...r, sortOrder: i }))
  const sharedCosts: Ins<typeof s.sharedCosts>[] = clone(SHARED_COSTS).map((c, i) => ({ ...c, sortOrder: i, basis: 'estimate' as const, source: DEMO }))
  const history: Ins<typeof s.history>[] = Object.entries(HISTORY).map(([metric, values]) => ({ metric, months: MONTHS_PAST, values }))
  // Demo-only display data, merged over the reference data.
  const referenceData: Ins<typeof s.referenceData>[] = [
    { key: 'monthsPast', value: MONTHS_PAST, note: 'Demo history months' },
    { key: 'monthsFuture', value: MONTHS_FUTURE, note: 'Demo projection months' },
    { key: 'contentCalendar', value: clone(CONTENT_CALENDAR), note: 'Demo content calendar' },
    { key: 'crossPromos', value: CROSS_PROMOS, note: 'Demo cross-promotion ideas' },
    { key: 'assetReuse', value: ASSET_REUSE, note: 'Demo asset reuse map' },
  ]
  return { businesses, entities, relationships, opportunities, weeklyArchive, approvals, policies, experiments, agents, routines, aiClients, playbooks, knowledge, integrations, mcpServers, activity, auditLog, notes, remediations, sharedCosts, history, referenceData }
}
