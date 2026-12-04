'use client'
import {
  createScreenshotUploader,
  FloatingLauncherStackProvider,
  InspectPromptPreferencesProvider,
  InspectPromptToolGate,
  PromptThisSpotProvider,
  type PromptThisSpotConfig,
} from '@brotskyllc/prompt-this-spot/inspect-prompt'
import { useMemo } from 'react'
import { useIsAdmin, useStore } from '@/store'

/** The GitHub repo that "Send to Claude Code" opens and that every prompt names. Forks set their own. */
const REPO_SLUG = process.env.NEXT_PUBLIC_REPO_SLUG || 'Brotsky-LLC/brotsky-startup-factory'

/**
 * "Prompt this spot" (@brotskyllc/prompt-this-spot): point at any part of the app, describe the change,
 * and get a ready-made prompt for an AI coding agent. Open it from its launcher or with ⌘/Ctrl+Shift+P.
 *
 * Admins only: members never see the launcher or download the tool. Screenshots go to
 * /api/prompt-this-spot/screenshot, which needs a Vercel Blob store; the drawer's "Capture screenshots"
 * checkbox turns them off where there is none.
 */
export function PromptThisSpot({ children }: { children: React.ReactNode }) {
  const toast = useStore((s) => s.toast)
  const isAdmin = useIsAdmin()
  const config = useMemo<PromptThisSpotConfig>(() => ({
    repoSlug: REPO_SLUG,
    notify: ({ title, description, variant }) => toast(description ? `${title}: ${description}` : title, variant === 'destructive' ? 'danger' : 'info'),
    uploadPromptScreenshot: createScreenshotUploader('/api/prompt-this-spot/screenshot'),
    promptScreenshotsToggle: true,
  }), [toast])

  return (
    <PromptThisSpotProvider config={config}>
      <InspectPromptPreferencesProvider>
        <FloatingLauncherStackProvider>
          {/* The drawer pushes this aside; the gate stays outside it so the drawer stays fixed at the left edge. */}
          <div data-app-push-root className="h-full">{children}</div>
          <InspectPromptToolGate eligible={isAdmin} />
        </FloatingLauncherStackProvider>
      </InspectPromptPreferencesProvider>
    </PromptThisSpotProvider>
  )
}
