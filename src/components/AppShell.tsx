'use client'
import * as React from 'react'
import { useDeploymentRefresh, type DeploymentIdentity } from '@brotskyllc/vercel-deployment-refresh'
import { Button } from '@/components/kit/button'
import { TooltipProvider } from '@/components/kit/tooltip'
import { Assistant, CommandPalette, Sidebar, SimBar, Toasts, Topbar } from '@/components/shell/Shell'
import { useStore } from '@/store'

/** The prototype's App frame: sidebar, top bar, scrolling workspace, simulation bar, overlays. */
export function AppShell({ children, deployment }: { children: React.ReactNode; deployment: DeploymentIdentity | null }) {
  const mobileNav = useStore((s) => s.mobileNav)
  const set = useStore((s) => s.set)
  const { availableDeployment, dismiss, reload } = useDeploymentRefresh({ current: deployment })
  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex h-full w-full overflow-hidden">
        <div className="hidden md:block"><Sidebar /></div>
        {mobileNav && <div className="fixed inset-0 z-50 flex md:hidden"><Sidebar mobile /><button className="flex-1 bg-black/50" aria-label="Close menu" onClick={() => set({ mobileNav: false })} /></div>}
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          {availableDeployment && (
            <section aria-label="Application update" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-card px-4 py-2 lg:px-6">
              <p role="status" className="text-sm font-medium">A new version of Startup Factory is available.</p>
              <div className="flex shrink-0 gap-2">
                <Button type="button" size="sm" onClick={reload}>Refresh</Button>
                <Button type="button" size="sm" variant="ghost" onClick={dismiss}>Later</Button>
              </div>
            </section>
          )}
          <main id="main-scroll" className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1500px] px-4 py-5 lg:px-6">{children}</div>
          </main>
          <SimBar />
        </div>
        <Assistant />
      </div>
      <CommandPalette />
      <Toasts />
    </TooltipProvider>
  )
}
