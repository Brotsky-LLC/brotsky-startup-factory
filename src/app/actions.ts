'use server'
/**
 * Server actions: the only way the browser changes Factory state. Each one runs the shared engine
 * inside a transaction, so the same rules (stage gates, audit entries, emergency stop) apply here
 * and in the Factory MCP server.
 */
import { cookies } from 'next/headers'
import { adminId, founderId, NotAdminError, withUser } from '@/server/session'
import * as E from '@/server/engine'
import { saveBusinessGoal, setBusinessGoalStatus } from '@/server/business-goals'
import * as Setup from '@/server/setup'
import * as Manual from '@/server/manual'
import type { ProjectSubject, Stage, TagRecordKind } from '@/data/core'
import type { OppStatus } from '@/data/opportunities'
import type { Approval, Experiment, Policy } from '@/data/misc'
import type { Routine } from '@/data/agents'
import type { Playbook } from '@/data/workflows'
import type { ClientId } from '@/data/control'
import { parseBulkRequest, type BulkStatus } from '@/lib/approval-inbox'

export type ActionResult<T = undefined> = E.Result<T>

const run = async <T,>(fn: (t: E.Tx) => Promise<E.Result<T>>) => { const userId = await founderId(); return withUser(userId, () => E.tx(fn)) }

/**
 * For admin-only actions: settings and guardrails, AI client access, approvals and review of
 * AI-created records. A member gets a toast instead of a change (see src/lib/roles.ts).
 */
const runAdmin = (what: string) => async <T,>(fn: (t: E.Tx) => Promise<E.Result<T>>): Promise<E.Result<T>> => {
  let userId: string | null
  try { userId = await adminId(what) } catch (e) {
    if (e instanceof NotAdminError) return { ok: false, toasts: [{ text: e.message, tone: 'danger' }] }
    throw e
  }
  return withUser(userId, () => E.tx(fn))
}
const settings = runAdmin('change settings')
const clients = runAdmin('connect or change AI clients')
const approvals = runAdmin('decide approvals')
const review = runAdmin('review AI-created records')
const businessGoals = runAdmin('manage business goals')

export async function moveStageAction(id: string, stage: Stage) { return run((t) => E.moveStage(t, id, stage)) }
export async function setOppStatusAction(id: string, status: OppStatus) { return run((t) => E.setOppStatus(t, id, status)) }
export async function decideApprovalAction(id: string, status: Approval['status'], note?: string, amount?: number) { return approvals((t) => E.decideApproval(t, id, status, note, amount)) }
/** Bulk approve, reject or defer from the Approval Center. Admin only, like a single decision. */
export async function decideApprovalsAction(ids: string[], status: BulkStatus, note?: string): Promise<ActionResult<{ decided: string[] }>> {
  const req = parseBulkRequest(ids, status)
  if ('error' in req) return { ok: false, toasts: [{ text: req.error, tone: 'warning' }], data: { decided: [] } }
  return approvals((t) => E.decideApprovals(t, req.ids, req.status, typeof note === 'string' ? note.slice(0, 500) : undefined))
}
export async function launchBusinessAction(bizId: string) { return run((t) => E.launchBusinessAction(t, bizId)) }
export async function createBusinessAction(name: string, description: string, budget: number) { return run((t) => E.createBusiness(t, name, description, budget)) }
export async function updateBizAction(id: string, p: E.BizPatch) { return run((t) => E.updateBiz(t, id, p)) }
export async function manageEntityAction(id: string) { return run((t) => E.manageEntity(t, id)) }
export async function saveReviewMilestoneDaysAction(businessId: string | null, days: number[] | null) { return run((t) => E.saveReviewMilestoneDays(t, businessId, days)) }
export async function addExperimentAction(e: Omit<Experiment, 'id'>) { return run((t) => E.addExperiment(t, e)) }
export async function updateExperimentAction(id: string, p: E.ExpPatch) { return run((t) => E.updateExperiment(t, id, p)) }
export async function updateAgentAction(id: string, p: E.AgentPatch) { return run((t) => E.updateAgent(t, id, p)) }
export async function updateRoutineAction(id: string, p: Partial<Omit<Routine, 'id'>>) { return run((t) => E.updateRoutine(t, id, p)) }
export async function addRoutineAction() { return run((t) => E.addRoutine(t)) }
export async function saveBusinessChecksAction(subject: ProjectSubject, checks: unknown) { return settings((t) => E.saveBusinessChecks(t, subject, checks)) }
export async function saveBusinessGoalAction(businessId: string, input: unknown, revision: number | null) { return businessGoals((t) => saveBusinessGoal(t, businessId, input, revision)) }
export async function setBusinessGoalStatusAction(businessId: string, status: 'active' | 'paused', revision: number) { return businessGoals((t) => setBusinessGoalStatus(t, businessId, status, revision)) }
export async function addPortfolioReviewsAction() { return run((t) => E.addPortfolioReviews(t)) }
export async function savePortfolioProjectAction(subject: ProjectSubject, id: string | null, input: E.ProjectInput) { return run((t) => E.savePortfolioProject(t, subject, id, input)) }
export async function setRecordTagsAction(kind: TagRecordKind, id: string, tags: string[]) { return run((t) => E.setRecordTags(t, kind, id, tags)) }
export async function setRoutineClientAction(id: string, clientId: ClientId | null, accountId?: string | null) { return run((t) => E.setRoutineClient(t, id, clientId, accountId)) }
export async function addClientAccountAction(clientId: ClientId, name: string) { return clients((t) => E.addClientAccount(t, clientId, name)) }
export async function setAccountProfileAction(clientId: ClientId, accountId: string | null, p: E.AccountProfile) { return clients((t) => E.setAccountProfile(t, clientId, accountId, p)) }
export async function setAccountAccessAction(id: string, input: Partial<{ connected: boolean; write: boolean }>) { return clients((t) => E.setAccountAccess(t, id, input)) }
export async function setRoutineSetupAction(id: string, done: boolean) { return run((t) => E.setRoutineSetup(t, id, done)) }
export async function setClientAccessAction(id: ClientId, p: Partial<{ connected: boolean; write: boolean }>) { return clients((t) => E.setClientAccess(t, id, p)) }
export async function updatePolicyAction(id: string, p: Partial<Pick<Policy, 'enabled' | 'limit'>>) { return settings((t) => E.updatePolicy(t, id, p)) }
export async function addPolicyAction(p: Omit<Policy, 'id' | 'handled'>) { return settings((t) => E.addPolicy(t, p)) }
export async function requestSunsetAction(bizId: string) { return run((t) => E.requestSunset(t, bizId)) }
export async function updatePlaybookAction(id: string, p: Partial<Omit<Playbook, 'id'>>) { return run((t) => E.updatePlaybook(t, id, p)) }
export async function duplicatePlaybookAction(id: string) { return run((t) => E.duplicatePlaybook(t, id)) }
export async function addPlaybookAction() { return run((t) => E.addPlaybook(t)) }
export async function executePlaybookAction(pbId: string, bizId: string) { return run((t) => E.executePlaybook(t, pbId, bizId)) }
export async function addKnowledgeAction(k: { title: string; type: string; summary: string }) { return run((t) => E.addKnowledge(t, k)) }
export async function setStageConfigAction(stage: Stage, p: Partial<{ entry: string[]; exit: string[]; approvals: string[] }>) { return settings((t) => E.setStageConfig(t, stage, p)) }
export async function markNotesReadAction() { return run((t) => E.markNotesRead(t)) }
export async function toggleRunAction(id: string) { return run((t) => E.toggleRun(t, id)) }
export async function approveTaskAction(runId: string, taskId: string) { return approvals((t) => E.approveTask(t, runId, taskId)) }
export async function fastForwardAction(runId: string) { return approvals((t) => E.fastForward(t, runId)) }
export async function dispatchRemediationAction(id: string) { return run((t) => E.dispatchRemediation(t, id)) }
export async function toggleEmergencyAction() { return settings((t) => E.toggleEmergency(t)) }
export async function simGoAction(step: number) { return run((t) => E.simGo(t, step)) }
export async function resetSimAction() { return run((t) => E.resetSim(t)) }
export async function setValidationReviewedAction() { return run((t) => E.setValidationReviewed(t)) }
export async function setTimeZoneAction(tz: string) { await E.tx((t) => E.setTimeZone(t, tz)) }

/** UI preferences that the server needs for the first render (no flash on reload). */
export async function setPrefAction(name: 'bsf-theme' | 'bsf-scenario' | 'bsf-sim-open', value: string) {
  const allowed: Record<string, string[]> = { 'bsf-theme': ['light', 'dark'], 'bsf-scenario': ['actual', 'sim'], 'bsf-sim-open': ['1', '0'] }
  if (!allowed[name]?.includes(value)) return
  ;(await cookies()).set(name, value, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
}

// Onboarding, MCP tokens, review of AI-created records, template library
export async function saveCompanyAction(p: { companyName: string; founderName: string }) { return settings((t) => Setup.saveCompany(t, p)) }
export async function saveBriefAction(brief: string) { return settings((t) => Setup.saveBrief(t, brief)) }
export async function setOnboardingStepAction(step: number) { return settings((t) => Setup.setOnboardingStep(t, step)) }
export async function saveGuardrailsAction(p: { defaultAutonomy: 1 | 2 | 3 | 4; portfolioBudget: number | null; policies: Record<string, boolean> }) { return settings((t) => Setup.saveGuardrails(t, p)) }
export async function finishOnboardingAction() { return settings((t) => Setup.finishOnboarding(t)) }
export async function createTokenAction(clientId: ClientId, label?: string, accountId?: string) { return clients((t) => Setup.createToken(t, clientId, label, accountId)) }
export async function revokeTokenAction(id: string) { return clients((t) => Setup.revokeToken(t, id)) }
export async function acceptRecordAction(kind: Setup.ReviewKind, id: string) { return review((t) => Setup.acceptRecord(t, kind, id)) }
export async function deleteRecordAction(kind: Setup.ReviewKind, id: string) { return review((t) => Setup.deleteRecord(t, kind, id)) }
export async function editRecordAction(kind: Setup.ReviewKind, id: string, patch: Record<string, unknown>) { return run((t) => Setup.editRecord(t, kind, id, patch)) }
export async function acceptAllAction() { return review((t) => Setup.acceptAll(t)) }
export async function setTemplateAction(kind: Setup.TemplateKind, id: string, adopt: boolean, clientId?: ClientId | null) { return run((t) => Setup.setTemplate(t, kind, id, adopt, clientId)) }

// Manual setup (no AI client needed) and naming the "Other" client
export async function addRecordAction(kind: Manual.ManualKind, input: unknown) { return run((t) => Manual.addRecord(t, kind, input)) }
export async function renameClientAction(id: ClientId, name: string) { return clients((t) => Setup.renameClient(t, id, name)) }
