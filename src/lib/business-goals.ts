import { z } from 'zod'

const webUrl = z.url({ protocol: /^https?$/ }).max(2000)
const day = z.iso.date()
const observation = z.object({
  value: z.number(),
  sourceUrl: webUrl,
  observedOn: day,
}).strict()

export const businessGoalInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  offer: z.string().trim().min(1).max(500),
  metricLabel: z.string().trim().min(1).max(120),
  targetValue: z.number(),
  deadline: day,
  checkId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/).nullable(),
  sources: z.array(z.object({ label: z.string().trim().min(1).max(120), url: webUrl }).strict()).max(10),
  allowInternalDraft: z.boolean(),
  baseline: observation.nullable(),
  latest: observation.nullable(),
}).strict().refine(({ baseline, latest }) => !baseline || !latest || baseline.observedOn <= latest.observedOn, {
  path: ['latest', 'observedOn'],
  message: 'The latest observation must be on or after the baseline date.',
})

export type BusinessGoalInput = z.infer<typeof businessGoalInputSchema>
export type BusinessGoalStatus = 'draft' | 'active' | 'paused'
export type BusinessGoal = BusinessGoalInput & {
  businessId: string
  status: BusinessGoalStatus
  revision: number
  updatedAt: string
}

export type BusinessGoalCycle = {
  runId: string
  revision: number
  priorRunId: string | null
  summary: string
  nextAction: string
  draft: string | null
  createdAt: string
}

export const businessGoalCycleInputSchema = z.object({
  summary: z.string().trim().min(1).max(1500),
  nextAction: z.string().trim().min(1).max(600),
  draft: z.string().trim().min(1).max(4000).nullable(),
}).strict()
export type BusinessGoalCycleInput = z.infer<typeof businessGoalCycleInputSchema>

export function businessGoalToday(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('-')
}

export function businessGoalState(goal: BusinessGoal, now: Date, timeZone: string): BusinessGoalStatus | 'expired' | 'target_met' {
  if (goal.status !== 'active') return goal.status
  const observation = goal.latest ?? goal.baseline
  const today = businessGoalToday(now, timeZone)
  if (observation && observation.observedOn <= today && observation.observedOn <= goal.deadline && observation.value >= goal.targetValue) return 'target_met'
  return goal.deadline < today ? 'expired' : 'active'
}
