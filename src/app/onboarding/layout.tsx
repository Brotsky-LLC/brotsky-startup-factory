import { connection } from 'next/server'
import { StoreProvider } from '@/components/StoreProvider'
import { Toasts } from '@/components/shell/Shell'
import { loadShellProps } from '@/server/shell-props'
import { requireFounderPage } from '@/server/session'

export const metadata = { title: 'Setup · Startup Factory' }

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  await connection()
  await requireFounderPage()
  const { snapshot, prefs, mcpUrl, publicMcpUrl, auth, role, realtime } = await loadShellProps()
  return <StoreProvider snapshot={snapshot} prefs={prefs} mcpUrl={mcpUrl} publicMcpUrl={publicMcpUrl} auth={auth} role={role} realtime={realtime}>{children}<Toasts /></StoreProvider>
}
