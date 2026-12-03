/**
 * System reference data: how the factory works, not facts about the founder's companies.
 *
 * - Catalogues that the code owns and refreshes on every migrate: the MCP tool catalogue and its
 *   data domains, lifecycle stage criteria, scoring criteria, channels, document types.
 * - Built-in templates the founder may adopt (agent roles, routines, playbooks, approval
 *   policies, launch and validation checklists). They start in state 'template' with no run
 *   history, costs or stats, and only become part of the company when adopted.
 * - Third-party integrations that could be connected. All start "Not connected".
 *
 * Nothing here names a portfolio business. The prototype's sample company lives in seed-data.ts and
 * is loaded only by the opt-in demo command.
 */
import { REVIEW_MILESTONES, STAGES, STAGE_CONFIG } from '@/data/core'
import { CRITERIA } from '@/data/opportunities'
import { AGENTS, ROUTINES } from '@/data/agents'
import { LAUNCH_TASKS, PLAYBOOKS, VALIDATION_TASKS } from '@/data/workflows'
import { CHANNELS, INTEGRATIONS, KNOWLEDGE_TYPES, MCP_SERVERS, POLICIES } from '@/data/misc'
import { AGENT_CLIENT, AI_CLIENTS, DOMAINS, ROUTINE_CLIENT, ROUTINE_SPEC, SETUP_ROUTINE, TRACE } from '@/data/control'
import type * as s from './schema'

type Ins<T extends { $inferInsert: unknown }> = T['$inferInsert']
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

/** Integrations for the founder's own products are added when those businesses exist. */
const OWN_PRODUCT_INTEGRATIONS = new Set(['mergeboat', 'echofinch', 'postpuffin', 'tackpin'])

export function referenceRows() {
  let n = 0
  const factoryTools: Ins<typeof s.factoryTools>[] = DOMAINS.flatMap((d) => d.tools.map((t) => ({ name: t.name, domain: d.id, mode: t.mode, min: t.min, does: t.does, rule: t.rule ?? null, sortOrder: n++ })))
  const dataDomains: Ins<typeof s.dataDomains>[] = DOMAINS.map((d, i) => ({ id: d.id, name: d.name, holds: d.holds, page: d.page, never: d.never, sortOrder: i }))
  const stageConfigs: Ins<typeof s.stageConfigs>[] = STAGES.map((stage, i) => ({ stage, sortOrder: i, ...clone(STAGE_CONFIG[stage]) }))
  const referenceData: Ins<typeof s.referenceData>[] = [
    { key: 'reviewMilestones', value: REVIEW_MILESTONES, note: 'Day-1/7/30 review milestones' },
    { key: 'criteria', value: CRITERIA, note: 'Opportunity scoring weights' },
    { key: 'channels', value: CHANNELS, note: 'Acquisition channels' },
    { key: 'knowledgeTypes', value: KNOWLEDGE_TYPES, note: 'Knowledge base document types' },
    { key: 'trace', value: TRACE, note: 'Illustrative walk-through of one MCP run (explainer, not a record)' },
  ]
  const workflowTemplates: Ins<typeof s.workflowTemplates>[] = [
    { id: 'launch', name: 'Launch Factory', tasks: clone(LAUNCH_TASKS) },
    { id: 'validation', name: 'Validation experiment', tasks: clone(VALIDATION_TASKS) },
  ]
  const aiClients: Ins<typeof s.aiClients>[] = clone(AI_CLIENTS).map((c, i) => ({ ...c, fee: null, sortOrder: i, connected: true, write: true }))
  const agents: Ins<typeof s.agents>[] = clone(AGENTS).map((a, i) => ({
    ...a, sortOrder: i, businesses: a.shared ? 'all' : [], spentMo: null, runs30: null, unassisted: null, status: 'idle',
    clientId: AGENT_CLIENT[a.id] ?? 'claude', state: 'template', suggestedBy: null,
  }))
  const routines: Ins<typeof s.routines>[] = [SETUP_ROUTINE, ...clone(ROUTINES)].map((r, i) => ({
    ...r, sortOrder: i, enabled: r.id === SETUP_ROUTINE.id, lastRun: null, nextRun: 'Set in the AI client', clientId: ROUTINE_CLIENT[r.id] ?? null,
    setupDone: false, spec: ROUTINE_SPEC[r.id] ?? null, state: r.id === SETUP_ROUTINE.id ? 'adopted' : 'template', suggestedBy: null,
  }))
  const playbooks: Ins<typeof s.playbooks>[] = clone(PLAYBOOKS).map((p, i) => ({ ...p, sortOrder: i, runs: [], lessons: [], state: 'template', suggestedBy: null }))
  const policies: Ins<typeof s.policies>[] = clone(POLICIES).map((p, i) => ({ ...p, sortOrder: i, limit: p.limit ?? null, unit: p.unit ?? null, locked: p.locked ?? false, handled: 0, enabled: p.locked ? true : p.enabled, state: p.locked ? 'adopted' : 'template', suggestedBy: null }))
  const integrations: Ins<typeof s.integrations>[] = clone(INTEGRATIONS).filter((x) => !OWN_PRODUCT_INTEGRATIONS.has(x.id)).map((x, i) => ({
    ...x, sortOrder: i, status: 'Not connected', businesses: '', lastSync: '', recent: '', internal: false, url: x.url ?? null,
  }))
  const mcpServers: Ins<typeof s.mcpServers>[] = clone(MCP_SERVERS).filter((x) => !OWN_PRODUCT_INTEGRATIONS.has(x.id)).map((x, i) => ({
    ...x, sortOrder: i, status: x.id === 'factory-core' ? 'Healthy' : 'Not configured', credential: x.id === 'factory-core' ? 'Per-client tokens (AI Control)' : 'Not connected',
  }))
  return { factoryTools, dataDomains, stageConfigs, referenceData, workflowTemplates, aiClients, agents, routines, playbooks, policies, integrations, mcpServers }
}
