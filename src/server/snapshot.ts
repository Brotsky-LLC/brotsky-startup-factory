import 'server-only'
import { and, asc, desc, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import type { Business, OTHER_ENTITIES } from '@/data/core'
import type { Opportunity, WeeklyRecord } from '@/data/opportunities'
import type { ActivityItem, Approval, Experiment, Integration, KnowledgeDoc, McpServer, Policy } from '@/data/misc'
import type { BusinessCheckState } from '@/lib/business-routine'
import type { Agent, Routine } from '@/data/agents'
import type { Playbook, TaskDef } from '@/data/workflows'
import { getRoutineSpec, type AiClient, type ClientId, type DataDomain, type RoutineSpec, type TraceStep } from '@/data/control'
export type { Business }

/** Strip nulls to undefined so rows match the prototype's optional-field types. */
function clean<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) if (v !== null && k !== 'sortOrder' && k !== 'createdAt' && k !== 'seq') out[k] = v
  return out as T
}

export type RoutineRow = Routine & { clientId: ClientId | null; accountId?: string; setupDone: boolean; spec?: RoutineSpec; businessChecks?: BusinessCheckState[]; businessChecksActive?: boolean; lastVerifiedRun?: { at: string; source: 'runner' | 'github'; outcome: string }; nextDueAt?: string; lastRunAt?: string; lastOutcome?: string; priority?: number; maxMinutes?: number; version?: number }
export type AgentRow = Agent & { clientId: ClientId }
export type ClientRow = AiClient & { connected: boolean; write: boolean; lastSeenAt?: string; tokens: { id: string; accountId?: string; hint: string; label: string; createdAt: string; lastUsedAt?: string }[] }
export type ClientAccount = Pick<typeof s.aiClientAccounts.$inferSelect, 'id' | 'clientId' | 'name' | 'email' | 'plan' | 'fee' | 'connected' | 'write'>
export type EntityRow = (typeof OTHER_ENTITIES)[number] & { source?: string; sourceRunId?: string; review?: 'pending' | 'accepted' }
export type RelationshipRow = { id: string; from: string; to: string; type: s.RelType; label: string; source: string; sourceRunId?: string; review: 'pending' | 'accepted' }
export type KnowledgeRow = KnowledgeDoc & { source: string; sourceRunId?: string; review: 'pending' | 'accepted'; createdAt: string }
export type Mode = 'live' | 'demo'

const DAY = 86_400_000
/** The last n month labels ending with the current month, e.g. ["Jul", …, "Dec"]. */
function recentMonths(n: number, offset = 0) {
  const now = new Date()
  return Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (offset < 0 ? n - 1 - i : -(i + 1)), 1).toLocaleString('en-US', { month: 'short' }))
}
export type AuditRow = { seq: number; at: string; time: string; actor: string; accountId?: string; kind: 'decision' | 'tool_call'; text: string; tool?: string; runId?: string; routineId?: string; args?: Record<string, unknown>; outcome: 'allowed' | 'refused' | 'recorded'; reason?: string }
export type RunRow = typeof s.workflowRuns.$inferSelect
export type ClientRun = Omit<RunRow, 'createdAt' | 'tickedAt'>
export type RoutineRunRow = { id: string; routineId: string; clientId: string; accountId?: string; autonomy: number; allowedTools: string[]; status: string; summary?: string; startedAt: string; finishedAt?: string; state?: 'claimed' | 'working' | 'blocked' | 'waiting_approval'; currentStep?: string; progress?: number; blockedOn?: string; needs?: string; statusAt?: string; leaseExpiresAt?: string; dueAt?: string; outcome?: string; nextNote?: string; routineVersion?: number; prEvent?: NonNullable<typeof s.routineRuns.$inferSelect['prEvent']>; steps: { at: string; text: string; kind: string }[] }

export async function loadSnapshot() {
  const [
    settingsRows, businesses, entities, opportunities, weeklyArchive, approvals, policies, experiments, agents, routines, clients, domains, tools,
    playbooks, knowledge, integrations, mcpServers, activity, audit, notes, remediations, runs, sharedCosts, history, stageConfigs, refRows, routineRuns, routineSteps, templates,
    relationships, tokens, recentRuns, portfolioProjects, recordTags, clientAccounts, verifiedRuns,
  ] = await Promise.all([
    db.select().from(s.settings).where(eq(s.settings.id, 1)),
    db.select().from(s.businesses).orderBy(asc(s.businesses.sortOrder)),
    db.select().from(s.entities).orderBy(asc(s.entities.sortOrder)),
    db.select().from(s.opportunities).orderBy(asc(s.opportunities.sortOrder)),
    db.select().from(s.weeklyArchive).orderBy(desc(s.weeklyArchive.week)),
    db.select().from(s.approvals).orderBy(desc(s.approvals.createdAt), asc(s.approvals.id)),
    db.select().from(s.policies).orderBy(asc(s.policies.sortOrder)),
    db.select().from(s.experiments).orderBy(desc(s.experiments.createdAt), asc(s.experiments.id)),
    db.select().from(s.agents).orderBy(asc(s.agents.sortOrder)),
    db.select().from(s.routines).orderBy(asc(s.routines.sortOrder)),
    db.select().from(s.aiClients).orderBy(asc(s.aiClients.sortOrder)),
    db.select().from(s.dataDomains).orderBy(asc(s.dataDomains.sortOrder)),
    db.select().from(s.factoryTools).orderBy(asc(s.factoryTools.sortOrder)),
    db.select().from(s.playbooks).orderBy(asc(s.playbooks.sortOrder)),
    db.select().from(s.knowledge).orderBy(desc(s.knowledge.createdAt), asc(s.knowledge.id)),
    db.select().from(s.integrations).orderBy(asc(s.integrations.sortOrder)),
    db.select().from(s.mcpServers).orderBy(asc(s.mcpServers.sortOrder)),
    db.select().from(s.activity).orderBy(desc(s.activity.seq)).limit(150),
    db.select().from(s.auditLog).orderBy(desc(s.auditLog.seq)).limit(300),
    db.select().from(s.notes).orderBy(desc(s.notes.seq)).limit(60),
    db.select().from(s.remediations).orderBy(asc(s.remediations.sortOrder)),
    db.select().from(s.workflowRuns).orderBy(desc(s.workflowRuns.createdAt)),
    db.select().from(s.sharedCosts).orderBy(asc(s.sharedCosts.sortOrder)),
    db.select().from(s.history),
    db.select().from(s.stageConfigs).orderBy(asc(s.stageConfigs.sortOrder)),
    db.select().from(s.referenceData),
    db.select().from(s.routineRuns).orderBy(desc(s.routineRuns.startedAt)).limit(40),
    db.select().from(s.routineRunSteps).orderBy(asc(s.routineRunSteps.seq)),
    db.select().from(s.workflowTemplates),
    db.select().from(s.relationships).orderBy(asc(s.relationships.createdAt)),
    db.select().from(s.mcpTokens).where(isNull(s.mcpTokens.revokedAt)).orderBy(desc(s.mcpTokens.createdAt)),
    db.select({ routineId: s.routineRuns.routineId, startedAt: s.routineRuns.startedAt }).from(s.routineRuns).where(gte(s.routineRuns.startedAt, new Date(Date.now() - 30 * DAY))),
    db.select({
      id: s.portfolioProjects.id, businessId: s.portfolioProjects.businessId, entityId: s.portfolioProjects.entityId,
      name: s.portfolioProjects.name, description: s.portfolioProjects.description, status: s.portfolioProjects.status,
      nextAction: s.portfolioProjects.nextAction, url: s.portfolioProjects.url,
    }).from(s.portfolioProjects).orderBy(asc(s.portfolioProjects.createdAt), asc(s.portfolioProjects.id)),
    db.select().from(s.recordTags),
    db.select({ id: s.aiClientAccounts.id, clientId: s.aiClientAccounts.clientId, name: s.aiClientAccounts.name, email: s.aiClientAccounts.email, plan: s.aiClientAccounts.plan, fee: s.aiClientAccounts.fee, connected: s.aiClientAccounts.connected, write: s.aiClientAccounts.write }).from(s.aiClientAccounts).orderBy(asc(s.aiClientAccounts.name)),
    db.selectDistinctOn([s.routineRuns.routineId], {
      routineId: s.routineRuns.routineId, startedAt: s.routineRuns.startedAt, source: s.routineRuns.triggerSource,
      outcome: s.routineRuns.outcome, status: s.routineRuns.status,
    }).from(s.routineRuns).innerJoin(s.routines, and(
      eq(s.routines.id, s.routineRuns.routineId), eq(s.routines.clientId, s.routineRuns.clientId),
      sql`${s.routines.accountId} IS NOT DISTINCT FROM ${s.routineRuns.accountId}`,
    )).where(and(inArray(s.routineRuns.triggerSource, ['runner', 'github']), ne(s.routineRuns.status, 'running')))
      .orderBy(asc(s.routineRuns.routineId), desc(s.routineRuns.startedAt)),

  ])
  const st = settingsRows[0]
  const mode: Mode = st?.mode ?? 'live'
  const live = mode === 'live'
  const accepted = <T extends { review: string }>(rows: T[]) => rows.filter((r) => r.review === 'accepted')
  const pendingOf = <T extends { review: string }>(rows: T[]) => rows.filter((r) => r.review === 'pending')
  const toBusiness = (b: (typeof businesses)[number]) => ({
    ...clean<Business>(b), daysInStage: Math.max(0, Math.floor((Date.now() - b.stageSince.getTime()) / DAY)),
    // Null is meaningful on these: "Unverified" or "not known yet".
    mrr: b.mrr, customers: b.customers, ageDays: b.ageDays, budget: b.budget, costs: b.costs, costsBasis: b.costsBasis, progress: b.progress,
    founderHours: b.founderHours, growth: b.growth, eng: b.eng, sim: b.sim, sourceRunId: b.sourceRunId, createdAt: b.createdAt.toISOString(),
  }) as Business & { createdAt: string }
  const verified = new Map(verifiedRuns.map((run) => [run.routineId, run]))
  const lastRunOf = (routineId: string) => routineRuns.find((r) => r.routineId === routineId)?.startedAt
  const runsByRoutine = new Map<string, number>()
  for (const r of recentRuns) runsByRoutine.set(r.routineId, (runsByRoutine.get(r.routineId) ?? 0) + 1)
  const toKnowledge = (k: (typeof knowledge)[number]) => ({ ...clean<KnowledgeRow>(k), createdAt: k.createdAt.toISOString() }) as KnowledgeRow
  const ref = Object.fromEntries(refRows.map((r) => [r.key, r.value])) as Record<string, unknown>
  const hist = Object.fromEntries(history.map((h) => [h.metric, h.values])) as Record<'expenses' | 'aiCost' | 'founderHours' | 'hoursSaved' | 'autonomousTasks' | 'humanTasks', number[]>

  return {
    settings: {
      emergencyStop: st?.emergencyStop ?? false, simStep: st?.simStep ?? 0, validationReviewed: st?.validationReviewed ?? false, version: st?.version ?? 0, timeZone: st?.timeZone ?? 'UTC',
      mode, companyName: st?.companyName ?? null, founderName: st?.founderName ?? null, brief: st?.brief ?? null, onboardingStep: st?.onboardingStep ?? 0,
      onboardedAt: st?.onboardedAt?.toISOString() ?? null, portfolioBudget: st?.portfolioBudget ?? null, defaultAutonomy: st?.defaultAutonomy ?? 2,
      reviewMilestoneDays: st?.reviewMilestoneDays ?? null,
    },
    businesses: accepted(businesses).map(toBusiness),
    entities: accepted(entities).map((e) => clean<EntityRow>(e)),
    portfolioProjects,
    recordTags: Object.fromEntries(recordTags.map(({ recordKind, recordId, tags }) => [`${recordKind}:${recordId}`, tags])),
    relationships: accepted(relationships).map((r) => clean<RelationshipRow>(r)),
    /** Records an AI client created that wait for the founder's review. */
    pending: {
      businesses: pendingOf(businesses).map(toBusiness),
      entities: pendingOf(entities).map((e) => clean<EntityRow>(e)),
      relationships: pendingOf(relationships).map((r) => clean<RelationshipRow>(r)),
      knowledge: pendingOf(knowledge).map(toKnowledge),
      sharedCosts: pendingOf(sharedCosts).map((c) => clean<{ id: string; name: string; category: string; amount: number; basis: 'actual' | 'estimate'; source: string; sourceRunId?: string }>(c)),
    },
    opportunities: opportunities.map((o) => clean<Opportunity & { ideaOfWeek: boolean }>(o)),
    weeklyArchive: weeklyArchive.map((w) => ({ ...clean<WeeklyRecord>(w), spent: w.spent })),
    approvals: approvals.map((a) => ({ ...clean<Approval & { source: string }>(a), createdAt: a.createdAt.toISOString() })),
    policies: policies.filter((p) => p.state === 'adopted').map((p) => clean<Policy>(p)),
    experiments: experiments.map((e) => ({ ...clean<Experiment>(e), paid: e.paid })),
    agents: agents.filter((a) => a.state === 'adopted').map((a) => {
      const row = clean<AgentRow>(a)
      if (!live) return row
      // Live: activity comes from real runs only. Spend and unassisted rate are not measured.
      const runs30 = routines.filter((r) => r.agentId === a.id).reduce((n, r) => n + (runsByRoutine.get(r.id) ?? 0), 0)
      return { ...row, runs30, spentMo: null, unassisted: null }
    }),
    routines: routines.filter((r) => r.state === 'adopted').map((r) => {
      const row = { ...clean<RoutineRow>(r), spec: getRoutineSpec(r), nextDueAt: r.nextDueAt?.toISOString(), lastRunAt: r.lastRunAt?.toISOString() }
      if (!live) return row
      const last = lastRunOf(r.id)
      const run = verified.get(r.id)
      const lastVerifiedRun = run && (run.source === 'runner' || run.source === 'github')
        ? { at: run.startedAt.toISOString(), source: run.source, outcome: run.outcome ?? run.status } : undefined
      return { ...row, lastRun: last ? last.toISOString() : null, lastVerifiedRun }
    }),
    /** Every built-in template with its state, for onboarding and the template pickers. */
    library: {
      agents: agents.map((a) => clean<AgentRow & { state: string; suggestedBy?: string }>(a)),
      routines: routines.map((r) => ({ ...clean<RoutineRow & { state: string; suggestedBy?: string }>(r), spec: getRoutineSpec(r), nextDueAt: r.nextDueAt?.toISOString(), lastRunAt: r.lastRunAt?.toISOString() })),
      playbooks: playbooks.map((p) => ({ id: p.id, name: p.name, category: p.category, description: p.description, state: p.state, suggestedBy: p.suggestedBy ?? undefined })),
      policies: policies.map((p) => clean<Policy & { state: string; suggestedBy?: string }>(p)),
    },
    clients: clients.map((c) => ({
      ...clean<ClientRow>(c), fee: c.fee, lastSeenAt: c.lastSeenAt?.toISOString(),
      tokens: tokens.filter((t) => t.clientId === c.id).map((t) => ({ id: t.id, accountId: t.accountId ?? undefined, hint: t.hint, label: t.label, createdAt: t.createdAt.toISOString(), lastUsedAt: t.lastUsedAt?.toISOString() })),
    })) as ClientRow[],
    clientAccounts,
    domains: domains.map((d) => ({ ...clean<Omit<DataDomain, 'tools'>>(d), tools: tools.filter((x) => x.domain === d.id).map((x) => clean<DataDomain['tools'][number]>(x)) })) as DataDomain[],
    playbooks: playbooks.filter((p) => p.state === 'adopted').map((p) => clean<Playbook>(p)),
    knowledge: accepted(knowledge).map(toKnowledge),
    integrations: integrations.map((i) => clean<Integration>(i)),
    mcpServers: mcpServers.map((m) => clean<McpServer>(m)),
    activity: activity.map((a) => clean<ActivityItem>(a)),
    audit: audit.map((a) => ({ ...clean<Omit<AuditRow, 'at' | 'seq'>>(a), seq: a.seq, at: a.at.toISOString() })) as AuditRow[],
    notes: notes.map((n) => clean<{ id: string; title: string; body: string; page?: string; time: string; read: boolean; tone: 'info' | 'success' | 'warning' }>(n)),
    remediations: remediations.map((r) => ({ id: r.id, biz: r.biz, type: r.type, issue: r.issue, ref: r.ref, status: r.status })),
    runs: runs.map(({ createdAt: _c, tickedAt: _t, ...r }) => ({ ...r, playbookId: r.playbookId ?? undefined })) as unknown as ClientRun[],
    routineRuns: routineRuns.map((r) => ({ ...clean<RoutineRunRow>(r), startedAt: r.startedAt.toISOString(), finishedAt: r.finishedAt?.toISOString(), statusAt: r.statusAt?.toISOString(), leaseExpiresAt: r.leaseExpiresAt?.toISOString(), dueAt: r.dueAt?.toISOString(), steps: routineSteps.filter((x) => x.runId === r.id).map((x) => ({ at: x.at.toISOString(), text: x.text, kind: x.kind })) })) as RoutineRunRow[],
    sharedCosts: accepted(sharedCosts).map((c) => clean<{ id: string; name: string; category: string; amount: number; basis: 'actual' | 'estimate'; source: string }>(c)),
    /** Monthly history. Empty in live mode until real months of data exist. */
    history: hist as Partial<typeof hist>,
    templates: Object.fromEntries(templates.map((x) => [x.id, x.tasks])) as Record<string, TaskDef[]>,
    stageConfig: Object.fromEntries(stageConfigs.map((c) => [c.stage, { entry: c.entry, exit: c.exit, approvals: c.approvals, playbooks: c.playbooks }])) as Record<string, { entry: string[]; exit: string[]; approvals: string[]; playbooks: string[] }>,
    ref: {
      monthsPast: (ref.monthsPast as string[] | undefined) ?? recentMonths(6, -1), monthsFuture: (ref.monthsFuture as string[] | undefined) ?? recentMonths(6),
      reviewMilestones: ref.reviewMilestones as { day: number; label: string; detail: string }[],
      channels: ref.channels as string[], knowledgeTypes: ref.knowledgeTypes as string[],
      contentCalendar: (ref.contentCalendar ?? []) as { day: number; dow: number; items: { biz: string; type: string; title: string; status: 'Published' | 'Scheduled' | 'Draft' }[] }[],
      crossPromos: (ref.crossPromos ?? []) as { from: string; to: string; idea: string }[],
      assetReuse: (ref.assetReuse ?? []) as { asset: string; adapted: string[] }[],
      trace: ref.trace as TraceStep[],
    },
  }
}
export type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>
