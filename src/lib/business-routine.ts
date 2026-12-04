import { z } from 'zod'
import { describeCadence, firstDue, nextSlot, parseSchedule, scheduleTimeZone } from './cadence'

const schedule = z.string().trim().min(1).max(120).refine((text) => {
  const { kind } = parseSchedule(text)
  return kind !== 'manual' && kind !== 'once'
}, 'Use a recurring Factory schedule, or use onceAt for an exact reminder.')

const check = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  name: z.string().trim().min(1).max(100),
  instructions: z.string().trim().min(1).max(4000),
  schedules: z.array(schedule).max(24).default([]),
  onceAt: z.iso.datetime({ offset: true }).optional(),
  enabled: z.boolean().optional(),
  signals: z.array(z.enum(['engineering', 'mentionmoth', 'blabadoo', 'prlane'])).max(4).optional(),
  source: z.string().trim().max(120).optional(),
}).strict().refine(({ schedules, onceAt }) => Boolean(schedules.length) !== Boolean(onceAt), {
  message: 'Set recurring schedules or one exact onceAt time, with its UTC offset.',
})

export const businessChecksSchema = z.array(check).min(1).max(30).refine(
  (checks) => new Set(checks.map(({ id }) => id)).size === checks.length,
  'Give each check a unique ID.',
)
export type BusinessCheck = z.infer<typeof check>
export type CheckOutcome = 'done' | 'skipped' | 'blocked'
export type BusinessCheckState = BusinessCheck & {
  dueAt?: string
  retryAt?: string
  attempts?: number
  lastOutcome?: CheckOutcome
  lastRunAt?: string
}

function checkSlot(check: BusinessCheck, now: Date, tz: string, initial: boolean): string | undefined {
  if (check.onceAt) return initial ? new Date(check.onceAt).toISOString() : undefined
  const dates = check.schedules.flatMap((schedule) => {
    const cadence = parseSchedule(schedule)
    const zone = scheduleTimeZone(schedule) ?? tz
    const date = initial ? firstDue(cadence, now, zone) : nextSlot(cadence, now, zone)
    return date ? [date.getTime()] : []
  })
  return dates.length ? new Date(Math.min(...dates)).toISOString() : undefined
}

export function initializeChecks(checks: BusinessCheck[], now: Date, timeZone: string, previous: BusinessCheckState[] = []): BusinessCheckState[] {
  const byId = new Map(previous.map((check) => [check.id, check]))
  return checks.map((check) => {
    const prior = byId.get(check.id)
    const sameSchedule = prior && prior.onceAt === check.onceAt && prior.schedules.join('\n') === check.schedules.join('\n')
    if (sameSchedule && (prior.enabled !== false || check.enabled === false || (check.onceAt && prior.lastRunAt && !prior.dueAt))) {
      return { ...prior, ...check, onceAt: check.onceAt, enabled: check.enabled, source: check.source, signals: check.signals }
    }
    return { ...check, dueAt: checkSlot(check, now, timeZone, true), lastOutcome: prior?.lastOutcome, lastRunAt: prior?.lastRunAt }
  })
}

function wakeAt(check: BusinessCheckState) {
  const time = Date.parse(check.retryAt ?? check.dueAt ?? '')
  return check.enabled === false || Number.isNaN(time) ? Infinity : time
}

export function nextBusinessCheck(checks: BusinessCheckState[]): Date | null {
  const next = Math.min(...checks.map(wakeAt))
  return Number.isFinite(next) ? new Date(next) : null
}

export function dueBusinessChecks(checks: BusinessCheckState[], now: Date) {
  return checks.filter((check) => wakeAt(check) <= now.getTime())
}

export function checkCadence(check: BusinessCheck, timeZone: string): string {
  if (check.onceAt) return new Date(check.onceAt).toLocaleString('en-US', { timeZone, dateStyle: 'medium', timeStyle: 'short' })
  return check.schedules.map((schedule) => {
    const zone = scheduleTimeZone(schedule)
    const label = describeCadence(parseSchedule(schedule))
    return zone && zone !== timeZone ? `${label} (${zone})` : label
  }).join(' · ')
}

export function finishBusinessCheck(check: BusinessCheckState, outcome: CheckOutcome, now: Date, timeZone: string): BusinessCheckState {
  const updated = { ...check, lastOutcome: outcome, lastRunAt: now.toISOString() }
  const attempts = (check.attempts ?? 0) + 1
  if (outcome === 'blocked' && attempts <= 2) {
    return { ...updated, attempts, retryAt: new Date(now.getTime() + 50 * 60_000).toISOString() }
  }
  return { ...updated, dueAt: checkSlot(check, now, timeZone, false), retryAt: undefined, attempts: undefined }
}
