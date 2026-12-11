'use client'
/**
 * Client store. Same shape and action names as the prototype's zustand store, so the ported pages
 * read it unchanged, but the data now comes from Postgres:
 * - Data fields are a snapshot loaded by the server layout (see StoreProvider) and replaced on
 *   every router.refresh().
 * - Actions call server actions, show the toasts they return, then refresh.
 * - UI-only state (palette, panels, focus ids, scope, toasts) stays here.
 */
import type { Role } from '@/lib/roles'
import { useSyncExternalStore } from 'react'
import { createStore } from 'zustand/vanilla'
import type { Stage, Business } from '@/data/core'
import type { OppStatus } from '@/data/opportunities'
import type { Approval, Experiment, Policy } from '@/data/misc'
import type { Agent, Routine } from '@/data/agents'
import type { Playbook, TaskDef } from '@/data/workflows'
import { CLIENT_IDS, type ClientId } from '@/data/control'
import type { ClientRun, Snapshot } from '@/server/snapshot'
import * as A from '@/app/actions'
import { pruneOverrides, type BulkStatus, type Overrides } from '@/lib/approval-inbox'
import { uid } from '@/lib/utils'

export type TaskStatus = 'pending' | 'running' | 'awaiting' | 'error' | 'done'
export type Run = ClientRun & { tasks: TaskDef[] }
export type Note = Snapshot['notes'][number]
export interface Toast { id: string; text: string; tone: 'success' | 'info' | 'warning' | 'danger' }
export type Route = { page: string; bizId?: string }

export const SIM_STEPS = [
  { title: 'Weekly research identifies Leakwatch', desc: 'Monday’s research run scored ten ideas. Leakwatch ranked first.', page: 'idea-of-the-week' },
  { title: 'Review the opportunity report', desc: 'Evidence and assumptions are labeled separately on every claim.', page: 'opportunity-discovery' },
  { title: 'Approve a $50 validation budget', desc: 'The request waits in the Approval Center. Approve it there, or continue to approve it automatically.', page: 'approvals' },
  { title: 'Agents run the validation experiment', desc: 'Eight tasks run in parallel where their dependencies allow.', page: 'idea-of-the-week' },
  { title: 'Review the validation results', desc: 'Results are scored against criteria that were set before the experiment.', page: 'idea-of-the-week' },
  { title: 'Approve the simulated launch', desc: 'A launch request with a $250 monthly operating budget is waiting.', page: 'approvals' },
  { title: 'Launch Factory executes in parallel', desc: 'Infrastructure, application, marketing and ecosystem tasks run with dependencies, costs and logs.', page: 'launch-factory' },
  { title: 'Leakwatch joins the portfolio', desc: 'It now has a workspace, a budget and a First Paying Customer milestone.', page: 'business' },
  { title: 'Ecosystem services are connected', desc: 'Mergeboat, Postpuffin, Echofinch and Tackpin now serve Leakwatch.', page: 'ecosystem' },
  { title: 'Customer acquisition experiments begin', desc: 'Two experiments start. Paying customers stay at zero until a real charge exists.', page: 'growth' },
  { title: 'Operational agents monitor the business', desc: 'Shared agents pick up Leakwatch and recurring routines are scheduled.', page: 'ai-workforce' },
  { title: 'Executive briefing and next actions', desc: 'The briefing summarizes what happened and what needs you.', page: 'executive-briefing' },
]

export const VALIDATION_RESULT = {
  signups: 27, priced: 9, calls: 4, medianPrice: 39, visits: 412, spent: 46.5, founderHours: 1.5,
  verdict: 'Go',
  criteria: [
    { label: '20 or more waitlist sign-ups from non-affiliated founders', actual: '27 sign-ups', met: true },
    { label: '5 or more state a price at or above $29 a month', actual: '9 stated $29 or more (median $39)', met: true },
    { label: '3 or more agree to a 20-minute call', actual: '4 calls booked', met: true },
  ],
  caveats: ['Sign-ups and stated prices are intent, not revenue. Paying customers remain zero.', 'The audit of the portfolio’s own products found 2 entitlement mismatches, which made the post credible.', 'Median stated price ($39) is below the proposed $49.'],
}

type Data = Omit<Snapshot, 'audit' | 'runs'> & {
  runs: Run[]
  /** Founder decisions (the Approval Center's audit trail). */
  audit: { id: string; time: string; text: string }[]
  /** Every audit entry, decisions and MCP tool calls, newest first. */
  auditLog: Snapshot['audit']
  routineClient: Record<string, ClientId | null>
  routineSetup: Record<string, boolean>
  clientAccess: Record<ClientId, { connected: boolean; write: boolean }>
  emergencyStop: boolean
  simStep: number
  validationReviewed: boolean
  version: number
}

interface UI {
  route: Route
  scope: string
  scenario: 'actual' | 'sim'
  theme: 'light' | 'dark'
  collapsed: boolean
  paletteOpen: boolean
  assistantOpen: boolean
  mobileNav: boolean
  selectedOppId: string | null
  focusApprovalId: string | null
  /** Approval decisions shown before the server confirms them (see src/lib/approval-inbox.ts). */
  approvalOverrides: Overrides
  focusNodeId: string | null
  toasts: Toast[]
  simOpen: boolean
  speed: number
  hydrated: boolean
  /** Absolute URL of the local Factory MCP endpoint. */
  mcpUrl: string
  /** Public HTTPS MCP address (this page's own, or a running tunnel's). Null when there is none. */
  publicMcpUrl: string | null
  /** True when Clerk protects the app (the sidebar then shows the signed-in user). */
  auth: boolean
  /** The signed-in user's role. The server enforces it; the UI hides what a member cannot do. */
  role: Role
}

interface Actions {
  /** Set by StoreProvider: navigation and refresh come from the Next router. */
  _router: { push: (href: string) => void; refresh: () => void }
  nav: (page: string, bizId?: string) => void
  set: (p: Partial<UI>) => void
  toast: (text: string, tone?: Toast['tone']) => void
  refresh: () => void
  moveStage: (id: string, stage: Stage) => Promise<boolean>
  setOppStatus: (id: string, status: OppStatus) => void
  /** Optimistic: the inbox shows the decision at once and rolls it back if the server refuses. */
  decideApproval: (id: string, status: Approval['status'], note?: string, amount?: number) => Promise<boolean>
  /** Bulk approve, reject or defer. Optimistic like decideApproval. Resolves to the ids the server changed. */
  decideApprovals: (ids: string[], status: BulkStatus, note?: string) => Promise<string[]>
  toggleRun: (id: string) => void
  approveTask: (runId: string, taskId: string) => void
  fastForward: (runId: string) => void
  executePlaybook: (pbId: string, bizId: string) => void
  launchBusiness: (bizId: string) => void
  createBusiness: (name: string, description: string, budget: number) => Promise<string | undefined>
  addExperiment: (e: Omit<Experiment, 'id'>) => Promise<boolean>
  updateExperiment: (id: string, p: Partial<Pick<Experiment, 'status' | 'recommendation' | 'result'>>) => void
  updateBiz: (id: string, p: Partial<Pick<Business, 'budget' | 'autonomy' | 'reviewClass' | 'objectives' | 'nextAction' | 'founderHours' | 'agentIds'>>) => void
  updateAgent: (id: string, p: Partial<Pick<Agent, 'autonomy' | 'spendLimit' | 'status' | 'businesses' | 'mcp'>>) => void
  reviewValidation: () => void
  updateRoutine: (id: string, p: Partial<Omit<Routine, 'id'>>) => void
  addRoutine: () => Promise<string | undefined>
  setRoutineClient: (id: string, c: ClientId | null, accountId?: string | null) => void
  setRoutineSetup: (id: string, v: boolean) => void
  setClientAccess: (id: ClientId, p: Partial<{ connected: boolean; write: boolean }>) => void
  updatePolicy: (id: string, p: Partial<Pick<Policy, 'enabled' | 'limit'>>) => void
  addPolicy: (p: Omit<Policy, 'id' | 'handled'>) => void
  requestSunset: (bizId: string) => void
  updatePlaybook: (id: string, p: Partial<Omit<Playbook, 'id'>>) => void
  duplicatePlaybook: (id: string) => void
  addPlaybook: () => Promise<string | undefined>
  addKnowledge: (k: { title: string; type: string; summary: string }) => void
  setStageConfig: (stage: Stage, p: Partial<{ entry: string[]; exit: string[]; approvals: string[] }>) => void
  markNotesRead: () => void
  dispatchRemediation: (id: string) => void
  toggleEmergency: () => void
  simGo: (step: number) => void
  resetSim: () => void
  /** Run any server action: shows its toasts and refreshes the snapshot. */
  call: <T,>(p: Promise<A.ActionResult<T>>) => Promise<A.ActionResult<T> | undefined>
}

export type State = Data & UI & Actions

/** Turn a server snapshot into store data. */
export function fromSnapshot(s: Snapshot): Data {
  return {
    ...s,
    runs: s.runs as Run[],
    audit: s.audit.filter((a) => a.kind === 'decision').map((a) => ({ id: `au-${a.seq}`, time: a.time, text: a.text })),
    auditLog: s.audit,
    routineClient: Object.fromEntries(s.routines.map((r) => [r.id, r.clientId])),
    routineSetup: Object.fromEntries(s.routines.map((r) => [r.id, r.setupDone])),
    clientAccess: Object.fromEntries(s.clients.map((c) => [c.id, { connected: c.connected, write: c.write }])) as Data['clientAccess'],
    emergencyStop: s.settings.emergencyStop,
    simStep: s.settings.simStep,
    validationReviewed: s.settings.validationReviewed,
    version: s.settings.version,
  }
}

const pathFor = (page: string, bizId?: string) => (page === 'business' && bizId ? `/businesses/${bizId}` : `/${page}`)

const api = createStore<State>()((set, get) => {
  /** Call a server action, surface its toasts, refresh the snapshot. */
  async function act<T>(p: Promise<A.ActionResult<T>>): Promise<A.ActionResult<T> | undefined> {
    try {
      const r = await p
      r.toasts.forEach((t) => get().toast(t.text, t.tone))
      get().refresh()
      return r
    } catch (e) {
      console.warn('Action failed', e)
      get().toast('That change could not be saved. Is the database running?', 'danger')
      return undefined
    }
  }
  // Overrides are pruned against the latest server list on every change, so they never pile up.
  const setOverrides = (o: Overrides) => set((s) => ({ approvalOverrides: { ...pruneOverrides(s.approvals, s.approvalOverrides), ...o } }))
  const dropOverrides = (ids: string[]) => set((s) => {
    const next = { ...s.approvalOverrides }
    for (const id of ids) delete next[id]
    return { approvalOverrides: next }
  })
  const patch = <K extends 'businesses' | 'experiments' | 'agents' | 'routines' | 'policies' | 'playbooks'>(key: K, id: string, p: object) =>
    set((s) => ({ [key]: (s[key] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...p } : x)) }) as Partial<State>)

  return {
    // Data (replaced by StoreProvider before first render)
    businesses: [], entities: [], portfolioProjects: [], recordTags: {}, opportunities: [], weeklyArchive: [], approvals: [], policies: [], experiments: [], agents: [], routines: [], clients: [], clientAccounts: [], domains: [],
    playbooks: [], knowledge: [], integrations: [], mcpServers: [], activity: [], audit: [], auditLog: [], notes: [], remediations: [], runs: [], routineRuns: [],
    sharedCosts: [], templates: {}, history: {}, stageConfig: {}, relationships: [],
    pending: { businesses: [], entities: [], relationships: [], knowledge: [], sharedCosts: [] },
    library: { agents: [], routines: [], playbooks: [], policies: [] },
    settings: { emergencyStop: false, simStep: 0, validationReviewed: false, version: 0, timeZone: 'UTC', mode: 'live', companyName: null, founderName: null, brief: null, onboardingStep: 0, onboardedAt: null, portfolioBudget: null, defaultAutonomy: 2, reviewMilestoneDays: null },
    ref: { monthsPast: [], monthsFuture: [], reviewMilestones: [], channels: [], knowledgeTypes: [], contentCalendar: [], crossPromos: [], assetReuse: [], trace: [] },
    routineClient: {}, routineSetup: {}, clientAccess: Object.fromEntries(CLIENT_IDS.map((id) => [id, { connected: true, write: true }])) as Data['clientAccess'],
    emergencyStop: false, simStep: 0, validationReviewed: false, version: 0,

    // UI
    route: { page: 'command-center' }, scope: 'all', scenario: 'actual', theme: 'dark', collapsed: false, paletteOpen: false, assistantOpen: false, mobileNav: false,
    selectedOppId: null, focusApprovalId: null, approvalOverrides: {}, focusNodeId: null, toasts: [], simOpen: true, speed: 1, hydrated: false, mcpUrl: '/api/mcp', publicMcpUrl: null, auth: false, role: 'admin',

    _router: { push: () => {}, refresh: () => {} },
    nav: (page, bizId) => {
      set({ mobileNav: false, route: { page, bizId } })
      get()._router.push(pathFor(page, bizId))
      document.getElementById('main-scroll')?.scrollTo({ top: 0 })
    },
    set: (p) => {
      set(p)
      if (p.theme) void A.setPrefAction('bsf-theme', p.theme)
      if (p.scenario) void A.setPrefAction('bsf-scenario', p.scenario)
      if (p.simOpen !== undefined) void A.setPrefAction('bsf-sim-open', p.simOpen ? '1' : '0')
    },
    toast: (text, tone = 'success') => {
      const id = uid('t')
      set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }))
      setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200)
    },
    refresh: () => get()._router.refresh(),

    moveStage: async (id, stage) => {
      const r = await act(A.moveStageAction(id, stage))
      return !!r?.ok
    },
    setOppStatus: (id, status) => {
      set((s) => ({ opportunities: s.opportunities.map((o) => (o.id === id ? { ...o, status } : o)) }))
      void act(A.setOppStatusAction(id, status))
    },
    decideApproval: async (id, status, note, amount) => {
      const a = get().approvals.find((x) => x.id === id)
      if (a) setOverrides({ [id]: { from: a.status, to: status, note, cost: status === 'modified' ? amount : undefined } })
      const r = await act(A.decideApprovalAction(id, status, note, amount))
      if (!r?.ok) dropOverrides([id])
      return !!r?.ok
    },
    decideApprovals: async (ids, status, note) => {
      const byId = new Map(get().approvals.map((a) => [a.id, a]))
      setOverrides(Object.fromEntries(ids.filter((id) => byId.has(id)).map((id) => [id, { from: byId.get(id)!.status, to: status, note }])))
      const r = await act(A.decideApprovalsAction(ids, status, note))
      const decided = r?.data?.decided ?? []
      dropOverrides(ids.filter((id) => !decided.includes(id)))
      return decided
    },
    toggleRun: (id) => void act(A.toggleRunAction(id)),
    approveTask: (runId, taskId) => {
      set((s) => ({ runs: s.runs.map((r) => (r.id === runId ? { ...r, state: { ...r.state, [taskId]: { ...r.state[taskId], approved: true } } } : r)) }))
      void act(A.approveTaskAction(runId, taskId))
    },
    fastForward: (runId) => void act(A.fastForwardAction(runId)),
    executePlaybook: (pbId, bizId) => void act(A.executePlaybookAction(pbId, bizId)),
    launchBusiness: (bizId) => void act(A.launchBusinessAction(bizId)),
    createBusiness: async (name, description, budget) => (await act(A.createBusinessAction(name, description, budget)))?.data,
    addExperiment: async (e) => !!(await act(A.addExperimentAction(e)))?.ok,
    updateExperiment: (id, p) => void act(A.updateExperimentAction(id, p)),
    updateBiz: (id, p) => { patch('businesses', id, p); void act(A.updateBizAction(id, p)) },
    updateAgent: (id, p) => { patch('agents', id, p); void act(A.updateAgentAction(id, p)) },
    updateRoutine: (id, p) => { patch('routines', id, p); void act(A.updateRoutineAction(id, p)) },
    addRoutine: async () => (await act(A.addRoutineAction()))?.data,
    setRoutineClient: (id, c, accountId) => {
      void act(A.setRoutineClientAction(id, c, accountId))
    },
    setRoutineSetup: (id, v) => {
      set((s) => ({ routineSetup: { ...s.routineSetup, [id]: v } }))
      void act(A.setRoutineSetupAction(id, v))
    },
    setClientAccess: (id, p) => {
      set((s) => ({ clientAccess: { ...s.clientAccess, [id]: { ...s.clientAccess[id], ...p } } }))
      void act(A.setClientAccessAction(id, p))
    },
    updatePolicy: (id, p) => { patch('policies', id, p); void act(A.updatePolicyAction(id, p)) },
    addPolicy: (p) => void act(A.addPolicyAction(p)),
    requestSunset: (bizId) => void act(A.requestSunsetAction(bizId)),
    updatePlaybook: (id, p) => { patch('playbooks', id, p); void act(A.updatePlaybookAction(id, p)) },
    duplicatePlaybook: (id) => void act(A.duplicatePlaybookAction(id)),
    addPlaybook: async () => (await act(A.addPlaybookAction()))?.data,
    addKnowledge: (k) => void act(A.addKnowledgeAction(k)),
    setStageConfig: (stage, p) => {
      set((s) => ({ stageConfig: { ...s.stageConfig, [stage]: { ...s.stageConfig[stage], ...p } } }))
      void act(A.setStageConfigAction(stage, p))
    },
    markNotesRead: () => {
      set((s) => ({ notes: s.notes.map((n) => ({ ...n, read: true })) }))
      void act(A.markNotesReadAction())
    },
    dispatchRemediation: (id) => {
      set((s) => ({ remediations: s.remediations.map((r) => (r.id === id && !s.emergencyStop ? { ...r, status: 'dispatched' } : r)) }))
      void act(A.dispatchRemediationAction(id))
    },
    reviewValidation: () => { set({ validationReviewed: true }); void act(A.setValidationReviewedAction()) },
    toggleEmergency: () => void act(A.toggleEmergencyAction()),
    call: (p) => act(p),
    simGo: async (step) => {
      const r = await act(A.simGoAction(step))
      const d = r?.data
      if (!d) return
      set({ simStep: step, focusApprovalId: d.focusApprovalId, selectedOppId: d.selectedOppId, focusNodeId: d.focusNodeId, ...(d.scope ? { scope: d.scope } : {}) })
      get().nav(d.page, d.bizId)
    },
    resetSim: async () => {
      await act(A.resetSimAction())
      set({ scope: 'all', focusApprovalId: null, selectedOppId: null, focusNodeId: null })
      get().nav('command-center')
    },
  }
})

/**
 * React binding. Unlike zustand's default hook, the server snapshot is the live state, so the
 * snapshot that StoreProvider puts in during render is what SSR and hydration both see.
 */
type UseStore = {
  (): State
  <T>(selector: (s: State) => T): T
  getState: typeof api.getState
  setState: typeof api.setState
  subscribe: typeof api.subscribe
}
const identity = (s: State) => s
export const useStore = (<T,>(selector?: (s: State) => T) => {
  const sel = (selector ?? identity) as (s: State) => T
  const get = () => sel(api.getState())
  return useSyncExternalStore(api.subscribe, get, get)
}) as UseStore
useStore.getState = api.getState
useStore.setState = api.setState
useStore.subscribe = api.subscribe

export const useBiz = (id?: string) => useStore((s) => s.businesses.find((b) => b.id === id))
export const agentName = (id: string) => (id === 'founder' ? 'Founder' : useStore.getState().agents.find((a) => a.id === id)?.role ?? id)

/** True for admins (see src/lib/roles.ts). */
export const useIsAdmin = () => useStore((s) => s.role === 'admin')
