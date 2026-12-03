'use client'
import type * as React from 'react'
import { Card as CossCard } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** Factory card: coss Card surface, flattened to the prototype's hairline style. */
function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <CossCard className={cn('min-w-0 gap-0 rounded-lg border border-border bg-card py-0 text-foreground shadow-none before:hidden', className)} {...props} />
}
function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2', className)} {...props} />
}
function CardTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  return <h3 className={cn('flex items-center gap-1.5 text-[12.5px] font-semibold [&_svg]:size-3.5 [&_svg]:text-muted-foreground', className)} {...props} />
}
function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('p-3.5', className)} {...props} />
}
export { Card, CardHeader, CardTitle, CardContent }
