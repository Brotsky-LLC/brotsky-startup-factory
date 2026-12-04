import 'server-only'
import { cookies, headers } from 'next/headers'
import { loadSnapshot } from '@/server/snapshot'
import { tunnelUrl } from '@/server/tunnel'
import { authMode } from '@/lib/auth-mode'
import { currentRole } from '@/server/session'
import { realtimeConfig } from '@/server/realtime'

/** Snapshot, UI preferences, the MCP URL and the live-update subscription, shared by the app shell and onboarding layouts. */
export async function loadShellProps() {
  const [snapshot, jar, h, tunnel, realtime, role] = await Promise.all([loadSnapshot(), cookies(), headers(), tunnelUrl(), realtimeConfig(), currentRole()])
  const theme = jar.get('bsf-theme')?.value
  const demo = snapshot.settings.mode === 'demo'
  const prefs = {
    theme: theme === 'light' || theme === 'dark' ? (theme as 'light' | 'dark') : undefined,
    // Simulated scenarios exist only with demo data. Live data is always shown as it is.
    scenario: demo && jar.get('bsf-scenario')?.value === 'sim' ? ('sim' as const) : ('actual' as const),
    simOpen: jar.get('bsf-sim-open')?.value !== '0',
  }
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? 'http'
  const mcpUrl = `${proto}://${host}/api/mcp`
  // The public address: this page's own when it was opened over HTTPS from outside, else a running tunnel's.
  const publicMcpUrl = proto === 'https' && !/^(localhost|127\.|\[::1\])/.test(host) ? mcpUrl : tunnel ? `${tunnel}/api/mcp` : null
  return { snapshot, prefs, mcpUrl, publicMcpUrl, auth: authMode() === 'clerk', role, realtime }
}
