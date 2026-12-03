'use client'
import * as React from 'react'
import { TooltipProvider } from '@/components/kit/tooltip'
import { Assistant, CommandPalette, Sidebar, SimBar, Toasts, Topbar } from '@/components/shell/Shell'
import { useStore } from '@/store'

/** The prototype's App frame: sidebar, top bar, scrolling workspace, simulation bar, overlays. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const mobileNav = useStore((s) => s.mobileNav)
  const set = useStore((s) => s.set)
  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex h-full w-full overflow-hidden">
        <div className="hidden md:block"><Sidebar /></div>
        {mobileNav && <div className="fixed inset-0 z-50 flex md:hidden"><Sidebar mobile /><button className="flex-1 bg-black/50" aria-label="Close menu" onClick={() => set({ mobileNav: false })} /></div>}
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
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
