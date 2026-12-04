'use client'
import * as React from 'react'
import { createRealtimeClient, type RealtimeClient, type SealedLiveQuery } from '@neon/realtime/client'
import { RealtimeProvider, useLiveQuery } from '@neon/realtime-react'
import { useStore } from '@/store'
import type { RealtimeConfig, VersionRow } from '@/server/realtime'

/**
 * Keeps the page in step with the database through a Neon Realtime live query on settings.version,
 * which every committed change moves (see src/server/realtime.ts). When the counter moves, the page
 * data is refreshed from the server. While the subscription is live, StoreProvider's polling slows
 * down; if it fails, polling takes over again and the subscription is retried with backoff.
 */

let live = false
/** Whether the live query is currently connected. Read by StoreProvider's tick loop. */
export const realtimeLive = () => live

async function freshQuery(): Promise<SealedLiveQuery<VersionRow>> {
  const res = await fetch('/api/realtime', { method: 'POST', cache: 'no-store' })
  if (!res.ok) throw new Error(`Could not renew the live query (${res.status})`)
  return (await res.json()) as SealedLiveQuery<VersionRow>
}

export function LiveUpdates({ config }: { config: RealtimeConfig | null }) {
  // One client per page. It opens its WebSocket on the first subscription, so create it in the browser.
  const url = config?.url
  const [client, setClient] = React.useState<RealtimeClient | null>(null)
  React.useEffect(() => {
    if (!url) return
    const c = createRealtimeClient({ url })
    setClient(c) // eslint-disable-line react-hooks/set-state-in-effect -- browser-only resource
    return () => { c.close(); live = false; setClient(null) }
  }, [url])

  // Keep the first sealed query: the layout seals a new one on every refresh, and swapping it in would
  // restart the subscription each time. Renewals go through /api/realtime instead.
  const [sub, setSub] = React.useState<{ query: SealedLiveQuery<VersionRow>; n: number; failed: boolean } | null>(config ? { query: config.query, n: 0, failed: false } : null)
  const onFailed = React.useCallback(() => { live = false; setSub((s) => s && { ...s, failed: true }) }, [])

  // After a failure, try again with a fresh sealed query: 15s, 30s, 1m, 2m, then every 5m.
  React.useEffect(() => {
    if (!sub?.failed) return
    const n = sub.n + 1
    const t = setTimeout(() => {
      freshQuery().then((query) => setSub({ query, n, failed: false })).catch(() => setSub({ ...sub, n, failed: true }))
    }, Math.min(15_000 * 2 ** (n - 1), 300_000))
    return () => clearTimeout(t)
  }, [sub])

  if (!client || !sub || sub.failed) return null
  return (
    <RealtimeProvider client={client}>
      <VersionWatch key={sub.n} query={sub.query} onFailed={onFailed} />
    </RealtimeProvider>
  )
}

function VersionWatch({ query, onFailed }: { query: SealedLiveQuery<VersionRow>; onFailed: () => void }) {
  const initialData = React.useMemo(() => [{ version: useStore.getState().version }], [])
  const { data, status, error } = useLiveQuery(query, { initialData, refreshQuery: freshQuery })

  React.useEffect(() => {
    live = status === 'live'
    if (status === 'error') {
      console.warn('Live updates stopped; polling instead.', error?.code ?? error)
      onFailed()
    }
  }, [status, error, onFailed])

  // A burst of changes (an AI client writing several records) causes one refresh, not one per change.
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const version = data?.[0]?.version
  React.useEffect(() => {
    if (typeof version !== 'number') return
    const s = useStore.getState()
    if (version === s.version) return
    useStore.setState({ version })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; useStore.getState()._router?.refresh() }, 250)
  }, [version])

  return null
}
