import { HISTORY, MONTHS_FUTURE, MONTHS_PAST, SHARED_COSTS } from '@/lib/live'
import { type Business } from '@/data/core'
import { sum } from '@/lib/utils'

/** Sum of the values that are known. Null when none is known: never a zero dressed up as a fact. */
export const knownSum = (vals: (number | null | undefined)[]) => {
  const k = vals.filter((v): v is number => v !== null && v !== undefined)
  return k.length ? sum(k) : null
}
export const bizCost = (b: Business) => (b.costs ? b.costs.infra + b.costs.ai + b.costs.marketing + b.costs.tools : null)
export const sharedTotal = () => knownSum(SHARED_COSTS.map((c) => c.amount))
/** Businesses the company owns and runs. Managed businesses are run for someone else and stay out of these totals. */
export const isOperating = (b: Business) => b.kind === 'owned' || b.kind === 'internal'
/** Run by the founder for another owner (e.g. a client's product). Full workspace, excluded from company rollups. */
export const isManaged = (b: Pick<Business, 'kind'>) => b.kind === 'managed'
/** Businesses that would sell to external customers. */
export const isCommercial = (b: Business) => b.kind === 'owned'
/** Budget utilization in percent, when both the budget and the costs are known. */
export const utilization = (b: Business) => { const c = bizCost(b); return c !== null && b.budget ? Math.round((c / b.budget) * 100) : null }

/** Simulated six-month figures (demo mode only). Only used when the scenario toggle is on. */
export const simMrr = (b: Business, month = 6) => (isCommercial(b) && b.sim ? Math.round(b.sim.mrr6 * Math.pow(month / 6, 1.6)) : 0)
export const simCustomers = (b: Business, month = 6) => (b.sim?.price ? Math.round(simMrr(b, month) / b.sim.price) : 0)

export interface Totals {
  mrr: number | null; customers: number | null; connected: number; sources: number
  /** Null when no costs are known yet. costsKnown says how many businesses have costs recorded. */
  opex: number | null; ai: number | null; costsKnown: number; profit: number | null
  founderHours: number | null; revPerHour: number | null; hoursSaved: number | null
}

export function totals(list: Business[], scenario: 'actual' | 'sim', includeShared = true): Totals {
  const commercial = list.filter(isCommercial)
  const connected = commercial.filter((b) => b.revenueConnected).length
  const allConnected = commercial.length > 0 && connected === commercial.length
  const growth = scenario === 'sim' ? 1.25 : 1
  const known = knownSum([...list.map(bizCost), includeShared ? sharedTotal() : null])
  const opex = known === null ? null : Math.round(known * growth)
  const aiKnown = knownSum(list.map((b) => b.costs?.ai))
  const ai = aiKnown === null ? null : Math.round(aiKnown * growth)
  const hours = knownSum(list.map((b) => b.founderHours))
  const founderHours = hours === null ? null : scenario === 'sim' ? Math.round(hours * 0.6) : hours
  let mrr: number | null, customers: number | null
  if (scenario === 'sim') { mrr = sum(commercial.map((b) => simMrr(b))); customers = sum(commercial.map((b) => simCustomers(b))) }
  else if (allConnected) { mrr = sum(commercial.map((b) => b.mrr ?? 0)); customers = sum(commercial.map((b) => b.customers ?? 0)) }
  else { mrr = null; customers = null }
  const profit = mrr === null || opex === null ? null : mrr - opex
  const revPerHour = mrr === null || !founderHours ? null : Math.round(mrr / (founderHours * 4.33))
  return { mrr, customers, connected, sources: commercial.length, opex, ai, costsKnown: list.filter((b) => b.costs).length, profit, founderHours, revPerHour, hoursSaved: knownSum(list.map((b) => b.internalSavingsHrs)) }
}

export type SeriesRow = {
  month: string; expenses: number | null; ai: number | null; founderHours: number | null; hoursSaved: number | null
  revenue: number | null; profit: number | null; customers: number | null; simRevenue: number | null; simExpenses: number | null; simProfit: number | null; simCustomers: number | null; simHours: number | null
}
/** True when monthly history exists (demo mode, or once real months are recorded). */
export const hasHistory = () => Array.isArray(HISTORY.expenses) && HISTORY.expenses.length > 0

/** Monthly series: six months of history, plus six simulated months when the scenario is on. */
export function series(list: Business[], scenario: 'actual' | 'sim'): SeriesRow[] {
  const empty = { revenue: null, profit: null, customers: null, simRevenue: null, simExpenses: null, simProfit: null, simCustomers: null, simHours: null }
  if (!hasHistory()) return MONTHS_PAST.map((m) => ({ month: m, expenses: null, ai: null, founderHours: null, hoursSaved: null, ...empty }))
  const H = HISTORY as Required<typeof HISTORY>
  const share = (knownSum(list.map(bizCost)) ?? 0) / Math.max(1, H.expenses[5] - (sharedTotal() ?? 0))
  const scale = Math.min(1.2, Math.max(0.02, share))
  const past: SeriesRow[] = MONTHS_PAST.map((m, i) => ({
    month: m, expenses: Math.round(H.expenses[i] * scale), ai: Math.round(H.aiCost[i] * scale), founderHours: Math.round(H.founderHours[i] * scale), hoursSaved: Math.round(H.hoursSaved[i] * scale), ...empty,
  }))
  if (scenario !== 'sim') return past
  const last = past[5]
  const lastExp = last.expenses ?? 0
  past[5] = { ...last, simRevenue: 0, simExpenses: lastExp, simProfit: -lastExp, simCustomers: 0, simHours: last.founderHours }
  const future: SeriesRow[] = MONTHS_FUTURE.map((m, i) => {
    const mo = i + 1
    const rev = sum(list.filter(isCommercial).map((b) => simMrr(b, mo)))
    const exp = Math.round(lastExp * (1 + 0.25 * (mo / 6)))
    return { month: m, expenses: null, ai: null, founderHours: null, hoursSaved: null, revenue: null, profit: null, customers: null, simRevenue: rev, simExpenses: exp, simProfit: rev - exp, simCustomers: sum(list.filter(isCommercial).map((b) => simCustomers(b, mo))), simHours: Math.round((last.founderHours ?? 0) * (1 - 0.4 * (mo / 6))) }
  })
  return [...past, ...future]
}

/** Autonomy score from tasks actually completed without human intervention. Null until measured. */
export const autonomyScore = () => {
  if (!HISTORY.autonomousTasks?.length || !HISTORY.humanTasks?.length) return null
  const a = HISTORY.autonomousTasks[5], h = HISTORY.humanTasks[5]
  return { score: Math.round((a / (a + h)) * 100), autonomous: a, human: h }
}
