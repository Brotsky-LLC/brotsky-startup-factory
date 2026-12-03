'use client'
import * as React from 'react'
import { Popover, PopoverPopup, PopoverTrigger as CossTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

function PopoverTrigger({ asChild, children, ...props }: React.ComponentProps<typeof CossTrigger> & { asChild?: boolean }) {
  if (asChild) return <CossTrigger render={children as React.ReactElement<Record<string, unknown>>} {...props} />
  return <CossTrigger {...props}>{children}</CossTrigger>
}
function PopoverContent({ className, align = 'end', sideOffset = 6, children, ...props }: React.ComponentProps<typeof PopoverPopup>) {
  return (
    <PopoverPopup align={align} sideOffset={sideOffset} className={cn('z-[60] w-80 rounded-lg border-border bg-popover text-foreground shadow-pop before:hidden [&_[data-slot=popover-viewport]]:p-0', className)} {...props}>
      {children}
    </PopoverPopup>
  )
}
export { Popover, PopoverTrigger, PopoverContent }
