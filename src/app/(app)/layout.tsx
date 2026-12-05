import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { getVercelDeploymentIdentity } from '@brotskyllc/vercel-deployment-refresh/server'
import { AppShell } from '@/components/AppShell'
import { PromptThisSpot } from '@/components/PromptThisSpot'
import { StoreProvider } from '@/components/StoreProvider'
import { loadShellProps } from '@/server/shell-props'
import { requireFounderPage } from '@/server/session'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection()
  await requireFounderPage()
  const { snapshot, prefs, mcpUrl, publicMcpUrl, auth, role, realtime } = await loadShellProps()
  // A fresh factory opens on onboarding until the founder finishes it.
  if (snapshot.settings.mode === 'live' && !snapshot.settings.onboardedAt) redirect('/onboarding')
  return (
    <StoreProvider snapshot={snapshot} prefs={prefs} mcpUrl={mcpUrl} publicMcpUrl={publicMcpUrl} auth={auth} role={role} realtime={realtime}>
      <PromptThisSpot>
        <AppShell deployment={getVercelDeploymentIdentity(process.env)}>{children}</AppShell>
      </PromptThisSpot>
    </StoreProvider>
  )
}
