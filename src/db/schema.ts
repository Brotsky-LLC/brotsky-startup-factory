import type { BusinessCheckState } from '@/lib/business-routine'
import type { BusinessGoalInput, BusinessGoalStatus } from '@/lib/business-goals'
import type { PullRequestEvent } from '@/lib/pr-event'
/**
 * Postgres schema for Startup Factory.
 *
 * Column names mirror the prototype's TypeScript fields (camelCase in code, snake_case in the
 * database via Drizzle's `casing: 'snake_case'`). Nested structures that the prototype keeps as
 * objects or lists (cost breakdowns, claims, task graphs) are stored as jsonb.
 *
 * Honesty rules encoded here:
 * - businesses.mrr and businesses.customers are nullable. Null means "Unverified": no billing
 *   source is connected. Nothing in the app or the MCP server writes them.
 * - audit_log is append-only (a trigger in the migrations rejects UPDATE and DELETE).
 */
import { sql } from 'drizzle-orm'
import { bigserial, boolean, check, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import type { Autonomy, Business, EntityKind, Health, ProjectStatus, ReviewClass, Stage, TagRecordKind } from '@/data/core'
import type { Claim, CriterionKey, OppStatus, WeeklyRecord } from '@/data/opportunities'
import type { Approval, ExpStatus, Integration, McpServer } from '@/data/misc'
import type { Playbook, TaskDef } from '@/data/workflows'
import type { ClientId, RoutineSpec, ToolMode } from '@/data/control'
import type { RoutineAction } from '@/server/routine-admin'

const created = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/**
 * Provenance and review, on every record the founder or an AI client can create.
 * source: 'founder', 'demo', or an AI client id. sourceRunId: the MCP run that wrote it.
 * review: 'pending' until the founder accepts an AI-created record; founder records are 'accepted'.
 */
export type Review = 'pending' | 'accepted'
const provenance = () => ({
  source: text().notNull().default('founder'),
  sourceRunId: text(),
  /** Clerk user ID when the founder entered the record by hand. */
  createdBy: text(),
  review: text().$type<Review>().notNull().default('accepted'),
})
/** Built-in templates (agent roles, routines, playbooks, policies) start as 'template' and are adopted by the founder. */
export type TemplateState = 'template' | 'suggested' | 'adopted'
const templateState = () => ({
  state: text().$type<TemplateState>().notNull().default('template'),
  /** AI client that suggested adopting this template during setup (state 'suggested'). */
  suggestedBy: text(),
})

/** Single-row app settings plus change counters the client polls. */
export const settings = pgTable('settings', {
  id: integer().primaryKey().default(1),
  emergencyStop: boolean().notNull().default(false),
  simStep: integer().notNull().default(0),
  validationReviewed: boolean().notNull().default(false),
  /** IANA time zone used to stamp clock times on new activity, notes and audit entries (set by the browser). */
  timeZone: text().notNull().default('UTC'),
  /** Bumped on every persisted change (app or MCP). The client refreshes when it moves. */
  version: integer().notNull().default(0),
  /** 'live' (real data, starts empty) or 'demo' (the prototype's sample data, opt-in). */
  mode: text().$type<'live' | 'demo'>().notNull().default('live'),
  companyName: text(),
  founderName: text(),
  /** The founder's own description of what they run and want. The setup routine works from it. */
  brief: text(),
  /** Furthest onboarding step reached (resumable). */
  onboardingStep: integer().notNull().default(0),
  onboardedAt: timestamp({ withTimezone: true }),
  /** Portfolio-wide monthly budget the founder set during onboarding (null = not set). */
  portfolioBudget: doublePrecision(),
  defaultAutonomy: integer().$type<Autonomy>().notNull().default(2),
  reviewMilestoneDays: integer().array(),
  updatedAt: created(),
})

export const businesses = pgTable('businesses', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  kind: text().$type<EntityKind>().notNull(),
  url: text(),
  /** Uploaded icon (public Vercel Blob URL). Null = use the app icon found at url, then the mark. */
  iconUrl: text(),
  mark: text().notNull(),
  hue: integer().notNull(),
  tagline: text().notNull(),
  description: text().notNull(),
  ecosystemRole: text().notNull(),
  stage: text().$type<Stage>().notNull(),
  /** When the business entered its current stage. Days in stage are computed from it. */
  stageSince: created(),
  /** Progress through the current stage, when someone has measured it. */
  progress: integer(),
  autonomy: integer().$type<Autonomy>().notNull(),
  health: text().$type<Health>().notNull(),
  reviewClass: text().$type<ReviewClass>().notNull(),
  reviewMilestoneDays: integer().array(),
  /** Monthly budget. Null = not set. */
  budget: doublePrecision(),
  /** Monthly cost breakdown. Null = not known yet. */
  costs: jsonb().$type<NonNullable<Business['costs']>>(),
  costsBasis: text().$type<'actual' | 'estimate'>(),
  revenueConnected: boolean().notNull(),
  /** Null = Unverified. Only a connected billing source may ever set this. */
  mrr: doublePrecision(),
  /** Null = Unverified. Only a connected billing source may ever set this. */
  customers: integer(),
  founderHours: real(),
  agentIds: jsonb().$type<string[]>().notNull(),
  blockers: jsonb().$type<string[]>().notNull(),
  nextAction: text().notNull(),
  ageDays: integer(),
  objectives: jsonb().$type<string[]>().notNull(),
  risks: jsonb().$type<string[]>().notNull(),
  /** Growth and engineering metrics. Null until an integration or AI client reports them. */
  growth: jsonb().$type<NonNullable<Business['growth']>>(),
  eng: jsonb().$type<NonNullable<Business['eng']>>(),
  /** Demo-mode scenario projection. Always null in live mode. */
  sim: jsonb().$type<NonNullable<Business['sim']>>(),
  simulated: boolean().notNull().default(false),
  internalSavingsHrs: real(),
  ...provenance(),
  createdAt: created(),
})

/** Non-business entities on the ecosystem map: parent, orchestrator, channel, client, external. */
export const entities = pgTable('entities', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  kind: text().$type<EntityKind>().notNull(),
  url: text(),
  mark: text().notNull(),
  hue: integer().notNull(),
  tagline: text().notNull(),
  description: text().notNull(),
  ...provenance(),
  createdAt: created(),
})

export const portfolioProjects = pgTable('portfolio_projects', {
  id: text().primaryKey(),
  businessId: text().references(() => businesses.id, { onDelete: 'cascade' }),
  entityId: text().references(() => entities.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  description: text().notNull().default(''),
  status: text().$type<ProjectStatus>().notNull().default('Planned'),
  nextAction: text().notNull().default(''),
  url: text(),
  createdAt: created(),
}, (p) => [
  check('portfolio_projects_one_parent', sql`num_nonnulls(${p.businessId}, ${p.entityId}) = 1`),
  check('portfolio_projects_valid_status', sql`${p.status} in ('Planned', 'Active', 'Blocked', 'Done', 'Archived')`),
  uniqueIndex('portfolio_projects_business_name').on(p.businessId, sql`lower(${p.name})`),
  uniqueIndex('portfolio_projects_entity_name').on(p.entityId, sql`lower(${p.name})`),
])

export const recordTags = pgTable('record_tags', {
  recordKind: text().$type<TagRecordKind>().notNull(),
  recordId: text().notNull(),
  tags: jsonb().$type<string[]>().notNull(),
}, (t) => [primaryKey({ columns: [t.recordKind, t.recordId] })])

export type RelType = 'ownership' | 'infrastructure' | 'data' | 'marketing' | 'external'
/** Edges on the ecosystem map. Created by the founder or by an AI client during setup. */
export const relationships = pgTable('relationships', {
  id: text().primaryKey(),
  from: text().notNull(),
  to: text().notNull(),
  type: text().$type<RelType>().notNull(),
  label: text().notNull(),
  ...provenance(),
  createdAt: created(),
})

export const opportunities = pgTable('opportunities', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  concept: text().notNull(),
  problem: text().notNull(),
  icp: text().notNull(),
  signal: text().notNull(),
  scores: jsonb().$type<Record<CriterionKey, number>>().notNull(),
  demand: jsonb().$type<Claim[]>().notNull(),
  competitors: jsonb().$type<{ name: string; note: string }[]>().notNull(),
  wtp: jsonb().$type<Claim[]>().notNull(),
  pricing: text().notNull(),
  market: jsonb().$type<Claim>().notNull(),
  acquisition: jsonb().$type<string[]>().notNull(),
  devEffort: text().notNull(),
  opCost: text().notNull(),
  maintenance: text().notNull(),
  reuse: jsonb().$type<string[]>().notNull(),
  ecosystem: jsonb().$type<string[]>().notNull(),
  risks: jsonb().$type<Claim[]>().notNull(),
  experiment: jsonb().$type<{ name: string; budget: number; days: number; steps: string[]; success: string[]; failure: string[] }>().notNull(),
  status: text().$type<OppStatus>().notNull(),
  depth: text().$type<'deep' | 'scan'>().notNull(),
  week: integer().notNull(),
  bizId: text(),
  ideaOfWeek: boolean().notNull().default(false),
  source: text().notNull().default('founder'),
  sourceRunId: text(),
  /** Clerk user ID when the founder entered the record by hand. */
  createdBy: text(),
})

export const weeklyArchive = pgTable('weekly_archive', {
  week: integer().primaryKey(),
  date: text().notNull(),
  idea: text().notNull(),
  oppId: text(),
  score: integer().notNull(),
  recommendation: text().$type<WeeklyRecord['recommendation']>().notNull(),
  decision: text().$type<WeeklyRecord['decision']>().notNull(),
  experiment: text().notNull(),
  budget: doublePrecision().notNull(),
  spent: doublePrecision(),
  outcome: text().notNull(),
  lesson: text().notNull(),
})

export const approvals = pgTable('approvals', {
  id: text().primaryKey(),
  title: text().notNull(),
  type: text().notNull(),
  agentId: text().notNull(),
  biz: text().notNull(),
  rationale: text().notNull(),
  evidence: jsonb().$type<string[]>().notNull(),
  cost: doublePrecision().notNull(),
  benefit: text().notNull(),
  risks: jsonb().$type<string[]>().notNull(),
  alternatives: jsonb().$type<string[]>().notNull(),
  noAction: text().notNull(),
  priority: text().$type<Approval['priority']>().notNull(),
  status: text().$type<Approval['status']>().notNull(),
  note: text(),
  age: text().notNull(),
  rollback: text(),
  simulated: boolean().notNull().default(false),
  /** Who filed it: 'seed', 'founder', 'engine' or an AI client id via MCP. */
  source: text().notNull().default('seed'),
  /** The exact change this approval makes when approved (routine create, update or removal over the MCP). */
  action: jsonb().$type<RoutineAction>(),
  createdAt: created(),
})

export const policies = pgTable('policies', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  rule: text().notNull(),
  limit: doublePrecision(),
  unit: text(),
  enabled: boolean().notNull(),
  handled: integer().notNull(),
  locked: boolean().notNull().default(false),
  ...templateState(),
})

export const experiments = pgTable('experiments', {
  id: text().primaryKey(),
  biz: text().notNull(),
  name: text().notNull(),
  channel: text().notNull(),
  hypothesis: text().notNull(),
  budget: doublePrecision().notNull(),
  spent: doublePrecision().notNull(),
  success: text().notNull(),
  status: text().$type<ExpStatus>().notNull(),
  leads: integer().notNull(),
  signups: integer().notNull(),
  /** Paid conversions stay null until billing is connected. MCP cannot write this. */
  paid: integer(),
  recommendation: text().$type<'Scale' | 'Modify' | 'Discontinue'>(),
  result: text(),
  agentId: text().notNull(),
  simulated: boolean().notNull().default(false),
  source: text().notNull().default('founder'),
  createdAt: created(),
})

export const agents = pgTable('agents', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  role: text().notNull(),
  tier: text().$type<'portfolio' | 'manager' | 'specialist'>().notNull(),
  reportsTo: text().notNull(),
  shared: boolean().notNull(),
  businesses: jsonb().$type<string[] | 'all'>().notNull(),
  responsibilities: jsonb().$type<string[]>().notNull(),
  objective: text().notNull(),
  tools: jsonb().$type<string[]>().notNull(),
  mcp: jsonb().$type<string[]>().notNull(),
  autonomy: integer().$type<Autonomy>().notNull(),
  spendLimit: doublePrecision().notNull(),
  /** Demo figures only. Live mode derives activity from real routine runs. */
  spentMo: doublePrecision(),
  runs30: integer(),
  unassisted: integer(),
  permissions: jsonb().$type<string[]>().notNull(),
  approvalRules: jsonb().$type<string[]>().notNull(),
  escalation: jsonb().$type<string[]>().notNull(),
  status: text().$type<'active' | 'idle' | 'paused'>().notNull(),
  /** Which AI client runs this agent's work (AGENT_CLIENT in the prototype). */
  clientId: text().$type<ClientId>().notNull(),
  ...templateState(),
})

/** Routines, including routine-to-client assignment and setup state. */
export const routines = pgTable('routines', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  schedule: text().notNull(),
  trigger: text().notNull(),
  condition: text().notNull(),
  agentId: text().notNull(),
  budget: doublePrecision().notNull(),
  autonomy: integer().$type<Autonomy>().notNull(),
  enabled: boolean().notNull(),
  /** Demo display text only. Live mode reads the last run from routine_runs. */
  lastRun: text(),
  nextRun: text().notNull(),
  notify: text().notNull(),
  scope: text().notNull(),
  /** Null = adopted but not assigned to any client yet. It does not run until one is assigned. */
  clientId: text().$type<ClientId>(),
  accountId: text(),
  /** True once the founder has created the scheduled task inside the AI client. */
  setupDone: boolean().notNull().default(false),
  /** Tools start_run hands out, the steps, what it writes and when it runs. */
  spec: jsonb().$type<RoutineSpec>(),
  businessChecks: jsonb().$type<BusinessCheckState[]>(),
  businessChecksActive: boolean().notNull().default(false),
  /** When the routine is next due, computed from `schedule` (src/lib/cadence.ts). Null = not computed yet. */
  nextDueAt: timestamp({ withTimezone: true }),
  lastRunAt: timestamp({ withTimezone: true }),
  lastOutcome: text().$type<RunOutcome>(),
  /** How long one claim lasts without a status update before the run counts as abandoned. */
  maxMinutes: integer().notNull().default(45),
  /** Higher runs first within one runner check-in. */
  priority: integer().notNull().default(0),
  /** Bumped when the instructions, tools or schedule change. Each run records the version it ran. */
  version: integer().notNull().default(1),
  ...templateState(),
}, (r) => [
  index('routines_next_due_idx').on(r.nextDueAt),
  uniqueIndex('routines_one_consolidated_subject').on(sql`(${r.spec} #>> '{subject,id}')`)
    .where(sql`${r.state} = 'adopted' AND ${r.businessChecksActive} = true`),
])

export const aiClients = pgTable('ai_clients', {
  id: text().$type<ClientId>().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  mark: text().notNull(),
  job: text().notNull(),
  scheduler: text().notNull(),
  trigger: text().notNull(),
  connect: text().notNull(),
  schedule: text().notNull(),
  /** The founder's plan price, when entered. */
  fee: doublePrecision(),
  /** Sign-in email and plan name of the default account, for the founder's own bookkeeping. */
  email: text(),
  plan: text(),
  defaultScope: text().notNull(),
  caveat: text().notNull(),
  /** Founder permission switch: may this client call the factory at all. */
  connected: boolean().notNull().default(true),
  write: boolean().notNull().default(true),
  /** Last authenticated request from this client. Null = it has never called in. */
  lastSeenAt: timestamp({ withTimezone: true }),
})

export const aiClientAccounts = pgTable('ai_client_accounts', {
  id: text().primaryKey(),
  clientId: text().$type<ClientId>().notNull().references(() => aiClients.id),
  name: text().notNull(),
  /** Sign-in email, plan name and monthly price, for the founder's own bookkeeping. */
  email: text(),
  plan: text(),
  fee: doublePrecision(),
  connected: boolean().notNull().default(true),
  write: boolean().notNull().default(false),
  createdAt: created(),
}, (a) => [uniqueIndex('ai_client_accounts_client_name').on(a.clientId, sql`lower(${a.name})`)])

/** Bearer tokens for the Factory MCP, one or more per AI client. Only a SHA-256 hash is stored. */
export const mcpTokens = pgTable('mcp_tokens', {
  id: text().primaryKey(),
  clientId: text().$type<ClientId>().notNull(),
  accountId: text().references(() => aiClientAccounts.id),
  hash: text().notNull().unique(),
  /** Last four characters, so the founder can tell tokens apart. */
  hint: text().notNull(),
  label: text().notNull(),
  createdAt: created(),
  lastUsedAt: timestamp({ withTimezone: true }),
  revokedAt: timestamp({ withTimezone: true }),
})

/** The Factory MCP tool catalogue. Enforcement reads mode and minimum autonomy from here. */
export const factoryTools = pgTable('factory_tools', {
  name: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  domain: text().notNull(),
  mode: text().$type<ToolMode>().notNull(),
  min: integer().$type<Autonomy>().notNull(),
  does: text().notNull(),
  rule: text(),
})

/** Data domains the MCP tools are grouped under (DOMAINS in the prototype). */
export const dataDomains = pgTable('data_domains', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  holds: text().notNull(),
  page: text().notNull(),
  never: text().notNull(),
})

export const playbooks = pgTable('playbooks', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  category: text().$type<Playbook['category']>().notNull(),
  version: text().notNull(),
  description: text().notNull(),
  inputs: jsonb().$type<Playbook['inputs']>().notNull(),
  steps: jsonb().$type<TaskDef[]>().notNull(),
  success: jsonb().$type<string[]>().notNull(),
  failure: text().notNull(),
  retry: text().notNull(),
  runs: jsonb().$type<Playbook['runs']>().notNull(),
  lessons: jsonb().$type<Playbook['lessons']>().notNull(),
  autonomy: integer().$type<Autonomy>().notNull(),
  ...templateState(),
})

/** Task graphs for the simulated launch and validation workflows. */
export const workflowTemplates = pgTable('workflow_templates', {
  id: text().primaryKey(),
  name: text().notNull(),
  tasks: jsonb().$type<TaskDef[]>().notNull(),
})

export const knowledge = pgTable('knowledge', {
  id: text().primaryKey(),
  title: text().notNull(),
  type: text().notNull(),
  biz: text().notNull(),
  date: text().notNull(),
  summary: text().notNull(),
  body: text().notNull(),
  tags: jsonb().$type<string[]>().notNull(),
  usedBy: integer().notNull(),
  source: text().notNull().default('founder'),
  sourceRunId: text(),
  /** Clerk user ID when the founder entered the record by hand. */
  createdBy: text(),
  review: text().$type<Review>().notNull().default('accepted'),
  createdAt: created(),
})

export const integrations = pgTable('integrations', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  category: text().notNull(),
  status: text().$type<Integration['status']>().notNull(),
  capabilities: jsonb().$type<string[]>().notNull(),
  businesses: text().notNull(),
  lastSync: text().notNull(),
  permissions: text().notNull(),
  recent: text().notNull(),
  internal: boolean().notNull().default(false),
  url: text(),
})

/** External MCP servers the agents use (display only; all simulated). */
export const mcpServers = pgTable('mcp_servers', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  transport: text().notNull(),
  status: text().$type<McpServer['status']>().notNull(),
  credential: text().notNull(),
  tools: jsonb().$type<McpServer['tools']>().notNull(),
})

export const activity = pgTable('activity', {
  seq: bigserial({ mode: 'number' }).primaryKey(),
  id: text().notNull().unique(),
  time: text().notNull(),
  agentId: text().notNull(),
  biz: text().notNull(),
  text: text().notNull(),
  kind: text().$type<'done' | 'active' | 'blocked' | 'info' | 'founder'>().notNull(),
  simulated: boolean().notNull().default(false),
  createdAt: created(),
})

/**
 * Append-only audit log: founder decisions and every Factory MCP call, allowed or refused.
 * UPDATE and DELETE are blocked by a trigger (see drizzle/0001_audit_append_only.sql).
 */
export const auditLog = pgTable('audit_log', {
  seq: bigserial({ mode: 'number' }).primaryKey(),
  at: created(),
  /** Display time kept from the prototype's seed entries ("Tue 09:12"). */
  time: text().notNull(),
  /** 'founder', 'system', or an AI client id. */
  actor: text().notNull(),
  accountId: text(),
  kind: text().$type<'decision' | 'tool_call'>().notNull(),
  text: text().notNull(),
  tool: text(),
  runId: text(),
  routineId: text(),
  args: jsonb().$type<Record<string, unknown>>(),
  outcome: text().$type<'allowed' | 'refused' | 'recorded'>().notNull().default('recorded'),
  reason: text(),
  /** Clerk user ID of the signed-in founder, for founder actions. Null for AI clients and the system. */
  userId: text(),
}, (t) => [index('audit_log_kind_idx').on(t.kind, t.seq)])

/** Notifications in the top bar. */
export const notes = pgTable('notes', {
  seq: bigserial({ mode: 'number' }).primaryKey(),
  id: text().notNull().unique(),
  title: text().notNull(),
  body: text().notNull(),
  page: text(),
  time: text().notNull(),
  read: boolean().notNull().default(false),
  tone: text().$type<'info' | 'success' | 'warning'>().notNull(),
})

export const remediations = pgTable('remediations', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  biz: text().notNull(),
  type: text().notNull(),
  issue: text().notNull(),
  ref: text().notNull(),
  status: text().notNull(),
  /** When dispatched: the simulated agent moves it to verifying, then verified, on later ticks. */
  dispatchedAt: timestamp({ withTimezone: true }),
})

export type RunTaskState = { status: 'pending' | 'running' | 'awaiting' | 'error' | 'done'; progress: number; retried: boolean; approved: boolean; errorTicks: number }
export type RunLog = { t: string; agentId: string; text: string; kind: 'done' | 'active' | 'blocked' | 'error' | 'info' }

/** Simulated workflow runs (validation, launch, playbook) stepped by the server tick. */
export const workflowRuns = pgTable('workflow_runs', {
  id: text().primaryKey(),
  kind: text().$type<'launch' | 'validation' | 'playbook'>().notNull(),
  bizId: text().notNull(),
  title: text().notNull(),
  tasks: jsonb().$type<TaskDef[]>().notNull(),
  state: jsonb().$type<Record<string, RunTaskState>>().notNull(),
  logs: jsonb().$type<RunLog[]>().notNull(),
  status: text().$type<'running' | 'paused' | 'done'>().notNull(),
  cost: doublePrecision().notNull().default(0),
  ticks: integer().notNull().default(0),
  simulated: boolean().notNull().default(true),
  playbookId: text(),
  createdAt: created(),
  tickedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

export type RunOutcome = 'done' | 'skipped' | 'failed' | 'partial'
/** What an open run is doing right now, reported by the AI with set_run_status. */
export type RunState = 'claimed' | 'working' | 'blocked' | 'waiting_approval'
export type RunNeeds = 'founder' | 'another_ai' | 'retry_later'

/**
 * Routine runs started by an AI client through the Factory MCP (start_run). A run is also the claim:
 * one run per routine or per triggering PR is open at a time, and it holds a lease that status
 * updates renew. A run whose lease runs out is marked 'abandoned' and the routine is due again.
 */
export const routineRuns = pgTable('routine_runs', {
  id: text().primaryKey(),
  routineId: text().notNull(),
  clientId: text().notNull(),
  accountId: text(),
  autonomy: integer().$type<Autonomy>().notNull(),
  allowedTools: jsonb().$type<string[]>().notNull(),
  status: text().$type<'running' | 'finished' | 'stopped' | 'abandoned'>().notNull(),
  summary: text(),
  startedAt: created(),
  finishedAt: timestamp({ withTimezone: true }),
  /** Live status while open. Null once the run has ended. */
  state: text().$type<RunState>(),
  currentStep: text(),
  progress: integer(),
  blockedOn: text(),
  needs: text().$type<RunNeeds>(),
  statusAt: timestamp({ withTimezone: true }),
  leaseExpiresAt: timestamp({ withTimezone: true }),
  /** The due slot this run satisfies (the routine's next_due_at when it was claimed). */
  dueAt: timestamp({ withTimezone: true }),
  outcome: text().$type<RunOutcome>(),
  /** The AI's note for whoever runs this routine next. */
  nextNote: text(),
  routineVersion: integer(),
  triggerSource: text().$type<'runner' | 'github' | 'direct'>(),
  prEvent: jsonb().$type<PullRequestEvent>(),
  prEventKey: text(),
}, (t) => [
  uniqueIndex('routine_runs_one_open').on(t.routineId).where(sql`${t.status} = 'running' AND ${t.prEvent} IS NULL`),
  uniqueIndex('routine_runs_one_open_pr').on(t.routineId, sql`(${t.prEvent}->>'repository')`, sql`(${t.prEvent}->>'number')`)
    .where(sql`${t.status} = 'running' AND ${t.prEvent} IS NOT NULL`),
  index('routine_runs_routine_idx').on(t.routineId, t.startedAt),
  index('routine_runs_event_idx').on(t.routineId, t.prEventKey).where(sql`${t.prEventKey} IS NOT NULL`),
])

/** One founder-defined goal per business. Metric observations are entered by the founder. */
export const businessGoals = pgTable('business_goals', {
  businessId: text().primaryKey().references(() => businesses.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  offer: text().notNull(),
  metricLabel: text().notNull(),
  targetValue: doublePrecision().notNull(),
  deadline: date().notNull(),
  checkId: text(),
  sources: jsonb().$type<BusinessGoalInput['sources']>().notNull(),
  allowInternalDraft: boolean().notNull().default(false),
  baseline: jsonb().$type<NonNullable<BusinessGoalInput['baseline']>>(),
  latest: jsonb().$type<NonNullable<BusinessGoalInput['latest']>>(),
  status: text().$type<BusinessGoalStatus>().notNull().default('draft'),
  revision: integer().notNull().default(1),
  updatedAt: created(),
}, (t) => [
  check('business_goals_status', sql`${t.status} IN ('draft', 'active', 'paused')`),
  check('business_goals_active_check', sql`${t.status} <> 'active' OR ${t.checkId} IS NOT NULL`),
  check('business_goals_revision', sql`${t.revision} > 0`),
])

/** A completed goal cycle belongs to one claimed routine run, including on retries. */
export const businessGoalCycles = pgTable('business_goal_cycles', {
  runId: text().primaryKey().references(() => routineRuns.id, { onDelete: 'cascade' }),
  businessId: text().notNull().references(() => businessGoals.businessId, { onDelete: 'cascade' }),
  revision: integer().notNull(),
  priorRunId: text().references(() => routineRuns.id, { onDelete: 'set null' }),
  summary: text().notNull(),
  nextAction: text().notNull(),
  draft: text(),
  createdAt: created(),
}, (t) => [index('business_goal_cycles_business_idx').on(t.businessId, t.createdAt)])

/** One row per runner check-in (the hourly check_in call), so the factory can tell when a runner goes quiet. */
export const runnerCheckins = pgTable('runner_checkins', {
  seq: bigserial({ mode: 'number' }).primaryKey(),
  clientId: text().notNull(),
  accountId: text(),
  at: created(),
  routineIds: jsonb().$type<string[]>(),
  dueCount: integer().notNull(),
  openCount: integer().notNull(),
}, (t) => [index('runner_checkins_client_idx').on(t.clientId, t.at)])

export const routineRunSteps = pgTable('routine_run_steps', {
  seq: bigserial({ mode: 'number' }).primaryKey(),
  runId: text().notNull(),
  at: created(),
  text: text().notNull(),
  kind: text().notNull().default('info'),
}, (t) => [index('routine_run_steps_run_idx').on(t.runId)])

/** Costs logged by agents through record_cost. Each carries its basis. */
export const costEntries = pgTable('cost_entries', {
  seq: bigserial({ mode: 'number' }).primaryKey(),
  at: created(),
  biz: text().notNull(),
  category: text().notNull(),
  amount: doublePrecision().notNull(),
  basis: text().$type<'actual' | 'estimate'>().notNull(),
  note: text(),
  source: text().notNull(),
})

export const sharedCosts = pgTable('shared_costs', {
  id: text().primaryKey(),
  sortOrder: integer().notNull().default(0),
  name: text().notNull(),
  category: text().notNull(),
  amount: doublePrecision().notNull(),
  basis: text().$type<'actual' | 'estimate'>().notNull().default('estimate'),
  source: text().notNull().default('founder'),
  sourceRunId: text(),
  /** Clerk user ID when the founder entered the record by hand. */
  createdBy: text(),
  review: text().$type<Review>().notNull().default('accepted'),
})

/** Monthly portfolio history (sample data). One row per metric. */
export const history = pgTable('history', {
  metric: text().primaryKey(),
  months: jsonb().$type<string[]>().notNull(),
  values: jsonb().$type<number[]>().notNull(),
})

/** Per-stage entry/exit requirements, editable on the Startup Pipeline page. */
export const stageConfigs = pgTable('stage_configs', {
  stage: text().$type<Stage>().primaryKey(),
  sortOrder: integer().notNull().default(0),
  entry: jsonb().$type<string[]>().notNull(),
  exit: jsonb().$type<string[]>().notNull(),
  approvals: jsonb().$type<string[]>().notNull(),
  playbooks: jsonb().$type<string[]>().notNull(),
})

/** Remaining prototype sample data that is display-only (calendar, cross-promos, trace...). */
export const referenceData = pgTable('reference_data', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  note: text(),
})
