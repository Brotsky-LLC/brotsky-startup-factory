'use client'
import * as React from 'react'
import { XIcon } from 'lucide-react'
import { Dialog, DialogClose, DialogDescription as CossDescription, DialogPopup, DialogTitle as CossTitle, DialogTrigger as CossTrigger } from '@/components/ui/dialog'
import { Sheet, SheetPopup } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

function DialogTrigger({ asChild, children, ...props }: React.ComponentProps<typeof CossTrigger> & { asChild?: boolean }) {
  if (asChild) return <CossTrigger render={children as React.ReactElement<Record<string, unknown>>} {...props} />
  return <CossTrigger {...props}>{children}</CossTrigger>
}

const closeBtn = 'absolute right-3 top-3 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4'

function DialogContent({ className, children, hideClose, ...props }: React.ComponentProps<typeof DialogPopup> & { hideClose?: boolean }) {
  return (
    <DialogPopup
      showCloseButton={false}
      bottomStickOnMobile={false}
      className={cn('max-h-[88vh] w-[calc(100%-2rem)] max-w-lg rounded-lg border-border bg-popover text-foreground shadow-pop before:hidden', className)}
      {...props}
    >
      {children}
      {!hideClose && <DialogClose aria-label="Close" className={closeBtn}><XIcon /></DialogClose>}
    </DialogPopup>
  )
}
/** Right-hand sheet (coss Sheet). Used inside a <Dialog>; the Dialog root also drives the sheet. */
function SheetContent({ className, children, ...props }: React.ComponentProps<typeof SheetPopup>) {
  return (
    <SheetPopup side="right" showCloseButton={false} className={cn('w-full max-w-xl border-l border-border bg-popover text-foreground shadow-pop before:hidden', className)} {...props}>
      {children}
      <DialogClose aria-label="Close" className={closeBtn}><XIcon /></DialogClose>
    </SheetPopup>
  )
}
function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1 border-b border-border px-4 py-3 pr-10', className)} {...props} />
}
function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-3', className)} {...props} />
}
function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3', className)} {...props} />
}
function DialogTitle({ className, ...props }: React.ComponentProps<typeof CossTitle>) {
  return <CossTitle className={cn('font-sans text-sm font-semibold leading-snug', className)} {...props} />
}
function DialogDescription({ className, ...props }: React.ComponentProps<typeof CossDescription>) {
  return <CossDescription className={cn('text-xs text-muted-foreground', className)} {...props} />
}
export { Dialog, Sheet, DialogTrigger, DialogClose, DialogContent, SheetContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription }
