import { connection } from 'next/server'
import { StoreProvider } from '@/components/StoreProvider'
import { Toasts } from '@/components/shell/Shell'
import { loadShellProps } from '@/server/shell-props'

export const metadata = { title: 'Setup · Startup Factory' }

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  await connection()
  const { snapshot, prefs, mcpUrl, publicMcpUrl } = await loadShellProps()
  return <StoreProvider snapshot={snapshot} prefs={prefs} mcpUrl={mcpUrl} publicMcpUrl={publicMcpUrl}>{children}<Toasts /></StoreProvider>
}
