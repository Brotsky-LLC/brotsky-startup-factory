'use client'
import * as React from 'react'
import { Tooltip as CossTooltip, TooltipPopup, TooltipProvider as CossProvider, TooltipTrigger } from '@/components/ui/tooltip'

function TooltipProvider({ children, delayDuration = 300 }: { children: React.ReactNode; delayDuration?: number }) {
  return <CossProvider delay={delayDuration}>{children}</CossProvider>
}
/** Tooltip with the prototype's `content` prop: the single child becomes the trigger. */
function Tooltip({ content, children, side = 'top' }: { content: React.ReactNode; children: React.ReactElement; side?: 'top' | 'right' | 'bottom' | 'left' }) {
  return (
    <CossTooltip>
      <TooltipTrigger render={children as React.ReactElement<Record<string, unknown>>} />
      <TooltipPopup side={side} sideOffset={5} className="z-[70] max-w-64 rounded-md border-border bg-popover text-[11.5px] leading-snug text-foreground shadow-pop">
        {content}
      </TooltipPopup>
    </CossTooltip>
  )
}
export { Tooltip, TooltipProvider }
