/** Short relative time, such as "5m ago", for an ISO timestamp measured against `now` (ms). */
export function relativeTime(iso: string | null | undefined, now: number): string | null {
  if (!iso) return null
  const s = Math.round((now - Date.parse(iso)) / 1000)
  if (!Number.isFinite(s)) return null
  if (s < 0) return 'just now'
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400 * 2) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}
