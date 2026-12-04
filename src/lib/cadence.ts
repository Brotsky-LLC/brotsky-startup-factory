/**
 * Routine schedules. The founder writes a schedule as text ("Every day, 7:00 AM", "Mondays, 6:00 AM",
 * "1st of each month", "Every 4 hours"); this module turns it into a cadence and computes when the
 * routine is next due, in the company's time zone. Pure functions, no database.
 *
 * Runners check in hourly, so the finest cadence is one hour. Missed slots never pile up: the next due
 * time is always the first slot after the run that satisfied the last one.
 */

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Weekday = (typeof WEEKDAYS)[number]
export type Clock = { h: number; m: number }

export type Cadence =
  /** Every n hours, counted from the end of the last run. */
  | { kind: 'hourly'; every: number }
  | { kind: 'daily'; at: Clock }
  | { kind: 'weekly'; days: Weekday[]; at: Clock }
  | { kind: 'monthly'; day: number; at: Clock }
  /** Runs until one run finishes with outcome done (company setup). */
  | { kind: 'once' }
  /** Never due by itself: started by the founder, an event or a direct start_run. */
  | { kind: 'manual'; reason: string }

const DAY_WORDS: Record<string, Weekday> = {
  sun: 'sun', sunday: 'sun', sundays: 'sun', mon: 'mon', monday: 'mon', mondays: 'mon', tue: 'tue', tues: 'tue', tuesday: 'tue', tuesdays: 'tue',
  wed: 'wed', wednesday: 'wed', wednesdays: 'wed', thu: 'thu', thur: 'thu', thurs: 'thu', thursday: 'thu', thursdays: 'thu',
  fri: 'fri', friday: 'fri', fridays: 'fri', sat: 'sat', saturday: 'sat', saturdays: 'sat',
}

function parseClock(text: string): Clock | null {
  for (const m of text.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?![\d:a-z])/gi)) {
    let h = Number(m[1])
    const min = m[2] ? Number(m[2]) : 0
    const ampm = m[3]?.toLowerCase().replace(/\./g, '')
    if (!m[2] && !ampm) continue // a bare number is not a time ("1st", "4 hours")
    if (ampm === 'pm' && h < 12) h += 12
    if (ampm === 'am' && h === 12) h = 0
    if (h > 23 || min > 59) continue
    return { h, m: min }
  }
  return null
}

/** The time zone written in the schedule, as in "Monday at 8:00 AM (America/Los_Angeles)". */
export function scheduleTimeZone(text: string): string | null {
  const m = text.match(/\(([A-Za-z_]+(?:\/[A-Za-z_+-]+)+|UTC)\)/)
  return m && validTimeZone(m[1]) ? m[1] : null
}

export function validTimeZone(tz: string) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true } catch { return false }
}

/** Reads a schedule written in words. Anything it cannot read is manual, with the reason. */
export function parseSchedule(raw: string | null | undefined): Cadence {
  const text = (raw ?? '').trim()
  const t = text.toLowerCase().replace(/\([^)]*\)/g, ' ')
  if (!t) return { kind: 'manual', reason: 'No schedule set' }
  if (/\b(once|one[- ]time)\b/.test(t)) return { kind: 'once' }
  if (/\b(manual|on demand|on-demand|when (the founder|asked)|on next event)\b/.test(t)) return { kind: 'manual', reason: 'Runs on demand' }
  if (/\b(continuous(ly)?|hourly|every hour)\b/.test(t)) return { kind: 'hourly', every: 1 }
  const hours = t.match(/\bevery\s+(\d{1,2})\s*(hours?|hrs?|h)\b/)
  if (hours) return { kind: 'hourly', every: Math.min(24, Math.max(1, Number(hours[1]))) }
  const at = parseClock(t) ?? { h: 9, m: 0 }
  const monthly = t.match(/\b(\d{1,2})(st|nd|rd|th)\b.*\b(month|monthly)\b/) ?? t.match(/\b(monthly)\b/)
  if (monthly) {
    const day = monthly[1] && /^\d+$/.test(monthly[1]) ? Math.min(28, Math.max(1, Number(monthly[1]))) : 1
    return { kind: 'monthly', day, at }
  }
  if (/\b(every day|daily|each day|every morning|every evening|every night|nightly)\b/.test(t)) return { kind: 'daily', at }
  if (/\bweekdays\b/.test(t)) return { kind: 'weekly', days: ['mon', 'tue', 'wed', 'thu', 'fri'], at }
  if (/\bweekends\b/.test(t)) return { kind: 'weekly', days: ['sat', 'sun'], at }
  const days = Array.from(new Set(t.split(/[^a-z]+/).map((w) => DAY_WORDS[w]).filter((d): d is Weekday => Boolean(d))))
  if (days.length) return { kind: 'weekly', days: WEEKDAYS.filter((d) => days.includes(d)), at }
  if (/\b(weekly|every week)\b/.test(t)) return { kind: 'weekly', days: ['mon'], at }
  return { kind: 'manual', reason: `Schedule not understood: “${text}”` }
}

const pad = (n: number) => String(n).padStart(2, '0')
const clockWords = (c: Clock) => `${((c.h + 11) % 12) + 1}:${pad(c.m)} ${c.h < 12 ? 'AM' : 'PM'}`
const DAY_NAMES: Record<Weekday, string> = { sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' }

export function describeCadence(c: Cadence): string {
  switch (c.kind) {
    case 'hourly': return c.every === 1 ? 'Every hour' : `Every ${c.every} hours`
    case 'daily': return `Every day at ${clockWords(c.at)}`
    case 'weekly': return `${c.days.map((d) => DAY_NAMES[d]).join(', ')} at ${clockWords(c.at)}`
    case 'monthly': return `Day ${c.day} of each month at ${clockWords(c.at)}`
    case 'once': return 'Once'
    case 'manual': return c.reason
  }
}

/** Wall-clock parts of an instant in a time zone. */
function parts(at: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' })
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]))
  return { y: Number(p.year), mo: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24, mi: Number(p.minute), s: Number(p.second), wd: WEEKDAYS.indexOf(p.weekday.toLowerCase().slice(0, 3) as Weekday) }
}

/** The instant when the wall clock in tz reads y-mo-d h:mi. Handles DST by correcting the offset twice. */
export function zonedTime(y: number, mo: number, d: number, h: number, mi: number, tz: string): Date {
  const want = Date.UTC(y, mo - 1, d, h, mi)
  let guess = want
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(guess), tz)
    const seen = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi)
    guess += want - seen
  }
  return new Date(guess)
}

/** Calendar date n days after y-mo-d (no time zone involved). */
function addDays(y: number, mo: number, d: number, n: number) {
  const x = new Date(Date.UTC(y, mo - 1, d + n))
  return { y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, d: x.getUTCDate(), wd: x.getUTCDay() }
}

/**
 * The first slot strictly after `after`. Null for cadences that are never due by themselves.
 * For hourly cadences the slot is `after` plus the interval.
 */
export function nextSlot(c: Cadence, after: Date, tz: string): Date | null {
  if (c.kind === 'manual' || c.kind === 'once') return null
  if (c.kind === 'hourly') return new Date(after.getTime() + c.every * 3_600_000)
  const zone = validTimeZone(tz) ? tz : 'UTC'
  const now = parts(after, zone)
  for (let i = 0; i <= 62; i++) {
    const day = addDays(now.y, now.mo, now.d, i)
    const ok = c.kind === 'daily' || (c.kind === 'weekly' && c.days.includes(WEEKDAYS[day.wd])) || (c.kind === 'monthly' && day.d === c.day)
    if (!ok) continue
    const slot = zonedTime(day.y, day.mo, day.d, c.at.h, c.at.m, zone)
    if (slot.getTime() > after.getTime()) return slot
  }
  return null
}

/** When a routine with no due time yet first becomes due: hourly ones at once, others at their next slot. */
export function firstDue(c: Cadence, now: Date, tz: string): Date | null {
  if (c.kind === 'hourly' || c.kind === 'once') return now
  return nextSlot(c, now, tz)
}
