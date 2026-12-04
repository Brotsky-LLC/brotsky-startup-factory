'use client'
import * as React from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { fromSnapshot, useStore, type Route } from '@/store'
import type { Snapshot } from '@/server/snapshot'
import type { Role } from '@/lib/roles'
import { setPrefAction, setTimeZoneAction } from '@/app/actions'
import type { RealtimeConfig } from '@/server/realtime'
import { LiveUpdates, realtimeLive } from '@/components/LiveUpdates'

function routeFromPath(path: string): Route {
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'businesses' && parts[1]) return { page: 'business', bizId: decodeURIComponent(parts[1]) }
  return { page: parts[0] || 'command-center' }
}

/**
 * Puts the server snapshot into the client store before children render (so SSR and the first
 * client render agree), keeps it in sync on every router.refresh(), and runs the tick loop that
 * advances simulated runs on the server. Changes made elsewhere (other tabs, MCP, the database itself)
 * arrive through Neon Realtime (LiveUpdates) when it is set up, and through the tick loop otherwise.
 */
export function StoreProvider({ snapshot, prefs, mcpUrl, publicMcpUrl = null, auth = false, role = 'admin', realtime = null, children }: { auth?: boolean; role?: Role; realtime?: RealtimeConfig | null; snapshot: Snapshot; prefs: { theme?: "light" | "dark"; scenario: "actual" | "sim"; simOpen: boolean }; mcpUrl: string; publicMcpUrl?: string | null; children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const route = routeFromPath(pathname)
  const seeded = React.useRef(false)

  // eslint-disable-next-line react-hooks/refs -- seed once, synchronously, before children render
  if (!seeded.current) {
    seeded.current = true
    // On a client-side move between layouts (onboarding and the app) the store is already live and
    // other components are subscribed; the layout effect below swaps in the new snapshot instead.
    if (typeof window === 'undefined' || !useStore.getState().hydrated) useStore.setState({
      ...fromSnapshot(snapshot), route, mcpUrl, publicMcpUrl, auth, role, hydrated: true,
      // Always set every seeded UI field: on the server this store is shared between requests.
      scenario: prefs.scenario, simOpen: prefs.simOpen, theme: prefs.theme ?? 'dark',
      _router: { push: (href: string) => router.push(href), refresh: () => router.refresh() },
    })
  }

  // New snapshot after router.refresh(): replace the data, keep UI state.
  React.useLayoutEffect(() => {
    useStore.setState({ ...fromSnapshot(snapshot), mcpUrl, publicMcpUrl, auth, role, _router: { push: (href: string) => router.push(href), refresh: () => router.refresh() } })
  }, [snapshot, mcpUrl, publicMcpUrl, auth, role, router])

  React.useLayoutEffect(() => {
    const cur = useStore.getState().route
    if (cur.page !== route.page || cur.bizId !== route.bizId) useStore.setState({ route, mobileNav: false })
  }, [route.page, route.bizId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Theme: follow the cookie, or the OS preference on a first visit.
  const theme = useStore((s) => s.theme)
  React.useEffect(() => {
    if (!prefs.theme) {
      const t = window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
      useStore.setState({ theme: t })
      void setPrefAction('bsf-theme', t)
    }
  }, [prefs.theme])
  React.useEffect(() => { document.documentElement.setAttribute('data-theme', theme) }, [theme])

  // Clock times on new entries use the founder's time zone.
  React.useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (tz && tz !== snapshot.settings.timeZone) void setTimeZoneAction(tz)
  }, [snapshot.settings.timeZone])

  // Tick loop: ~1s while simulated work is running, ~3s otherwise (~30s while live updates are
  // connected, as a safety net); paused in background tabs.
  React.useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const loop = async () => {
      if (stopped) return
      const s = useStore.getState()
      const busy = s.route.page === 'onboarding' || s.runs.some((r) => r.status === 'running') || s.remediations.some((r) => r.status === 'dispatched' || r.status === 'verifying')
      if (document.visibilityState === 'visible') {
        try {
          const res = await fetch('/api/tick', { method: 'POST' })
          if (res.ok) {
            const data = (await res.json()) as { version: number; emergencyStop: boolean; runs: Snapshot['runs'] }
            useStore.setState({ runs: data.runs as never, emergencyStop: data.emergencyStop })
            if (data.version !== useStore.getState().version) { useStore.setState({ version: data.version }); router.refresh() }
          }
        } catch { /* server restarting; try again next tick */ }
      }
      timer = setTimeout(loop, busy ? 1000 : realtimeLive() ? 30_000 : 3000)
    }
    timer = setTimeout(loop, 800)
    return () => { stopped = true; clearTimeout(timer) }
  }, [router])

  return <><LiveUpdates config={realtime} />{children}</>
}
