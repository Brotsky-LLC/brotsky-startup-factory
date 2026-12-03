import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { AppShell } from '@/components/AppShell'
import { StoreProvider } from '@/components/StoreProvider'
import { loadShellProps } from '@/server/shell-props'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection()
  const { snapshot, prefs, mcpUrl, publicMcpUrl } = await loadShellProps()
  // A fresh factory opens on onboarding until the founder finishes it.
  if (snapshot.settings.mode === 'live' && !snapshot.settings.onboardedAt) redirect('/onboarding')
  return (
    <StoreProvider snapshot={snapshot} prefs={prefs} mcpUrl={mcpUrl} publicMcpUrl={publicMcpUrl}>
      <AppShell>{children}</AppShell>
    </StoreProvider>
  )
}
