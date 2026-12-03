'use client'
import type * as React from 'react'
import { Tabs as CossTabs, TabsList as CossTabsList, TabsPanel, TabsTab } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type RootProps = Omit<React.ComponentProps<typeof CossTabs>, 'onValueChange'> & { onValueChange?: (v: string) => void }

function Tabs({ className, onValueChange, ...props }: RootProps) {
  return <CossTabs className={cn('gap-0', className)} onValueChange={onValueChange ? (v) => onValueChange(String(v)) : undefined} {...props} />
}
function TabsList({ className, ...props }: React.ComponentProps<typeof CossTabsList>) {
  return <CossTabsList variant="underline" className={cn('scroll-thin w-full justify-start gap-0.5 overflow-x-auto border-b border-border py-0 text-muted-foreground data-[orientation=horizontal]:py-0 *:data-[slot=tabs-tab]:hover:bg-transparent', className)} {...props} />
}
function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsTab>) {
  return <TabsTab className={cn('-mb-px h-8 grow-0 gap-1.5 rounded-none px-2.5 text-[12.5px] font-medium text-muted-foreground hover:text-foreground data-active:text-foreground sm:h-8 sm:text-[12.5px] [&_svg]:size-3.5', className)} {...props} />
}
function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPanel>) {
  return <TabsPanel className={cn('mt-3 outline-none', className)} {...props} />
}
export { Tabs, TabsList, TabsTrigger, TabsContent }
