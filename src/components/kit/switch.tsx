'use client'
import type * as React from 'react'
import { Switch as CossSwitch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

type Props = Omit<React.ComponentProps<typeof CossSwitch>, 'onCheckedChange'> & { onCheckedChange?: (checked: boolean) => void }

function Switch({ className, onCheckedChange, ...props }: Props) {
  return <CossSwitch className={cn('[--thumb-size:--spacing(3.5)] sm:[--thumb-size:--spacing(3.5)] data-unchecked:bg-border-strong', className)} onCheckedChange={onCheckedChange ? (c) => onCheckedChange(c) : undefined} {...props} />
}
export { Switch }
