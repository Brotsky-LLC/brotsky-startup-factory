'use client'
import * as React from 'react'
import { Menu, MenuCheckboxItem, MenuGroupLabel, MenuItem, MenuPopup, MenuSeparator, MenuTrigger, MenuGroup } from '@/components/ui/menu'
import { cn } from '@/lib/utils'

const DropdownMenu = Menu
function DropdownMenuTrigger({ asChild, children, ...props }: React.ComponentProps<typeof MenuTrigger> & { asChild?: boolean }) {
  if (asChild) return <MenuTrigger render={children as React.ReactElement<Record<string, unknown>>} {...props} />
  return <MenuTrigger {...props}>{children}</MenuTrigger>
}
function DropdownMenuContent({ className, align = 'start', ...props }: React.ComponentProps<typeof MenuPopup>) {
  return <MenuPopup align={align} className={cn('scroll-thin z-[60] max-h-[70vh] min-w-44 rounded-md border-border bg-popover shadow-pop before:hidden', className)} {...props} />
}
function DropdownMenuItem({ className, onSelect, onClick, ...props }: React.ComponentProps<typeof MenuItem> & { onSelect?: () => void }) {
  return <MenuItem className={cn('min-h-0 cursor-pointer gap-2 rounded-sm px-2 py-1.5 text-[12.5px] sm:min-h-0 sm:text-[12.5px] [&_svg]:size-3.5 [&_svg]:text-muted-foreground', className)} onClick={(e) => { onClick?.(e); onSelect?.() }} {...props} />
}
function DropdownMenuCheckboxItem({ className, onCheckedChange, ...props }: Omit<React.ComponentProps<typeof MenuCheckboxItem>, 'onCheckedChange'> & { onCheckedChange?: (c: boolean) => void }) {
  return <MenuCheckboxItem className={cn('min-h-0 cursor-pointer py-1.5 text-[12.5px] sm:min-h-0 sm:text-[12.5px]', className)} onCheckedChange={onCheckedChange ? (c) => onCheckedChange(c) : undefined} {...props} />
}
function DropdownMenuLabel({ className, ...props }: React.ComponentProps<'div'>) {
  return <MenuGroup><MenuGroupLabel className={cn('label-caps px-2 py-1.5', className)} {...props} /></MenuGroup>
}
function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof MenuSeparator>) {
  return <MenuSeparator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
}
export { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator }
