'use client'
import * as React from 'react'
import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from '@/lib/utils'

const field = 'w-full min-w-0 rounded-md border border-border bg-card text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring disabled:opacity-50'

/** Text input on Base UI's Input (the primitive under coss ui's Input), in the Factory's dense style. */
/** A Field hands its id to the one Input or Textarea inside it, so the label names the control. */
const FieldId = React.createContext<string | undefined>(undefined)
function Input({ className, id, ...props }: React.ComponentProps<'input'>) {
  const fid = React.useContext(FieldId)
  return <InputPrimitive id={id ?? fid} className={cn(field, 'h-8 px-2.5', className)} {...(props as InputPrimitive.Props)} />
}
function Textarea({ className, id, ...props }: React.ComponentProps<'textarea'>) {
  const fid = React.useContext(FieldId)
  return <textarea id={id ?? fid} data-slot="textarea" className={cn(field, 'min-h-16 px-2.5 py-2', className)} {...props} />
}
function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return <label data-slot="label" className={cn('text-xs font-medium text-muted-foreground', className)} {...props} />
}
function Field({ label, htmlFor, children, hint, className }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string; className?: string }) {
  const auto = React.useId()
  const id = htmlFor ?? auto
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <Label htmlFor={id}>{label}</Label>
      <FieldId.Provider value={id}>{children}</FieldId.Provider>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
export { Input, Textarea, Label, Field, FieldId }
