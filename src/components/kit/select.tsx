'use client'
import * as React from 'react'
import { Select as CossSelect, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { FieldId } from '@/components/kit/input'

/** Compact select: pass options, get a coss (Base UI) select. */
function Select<T extends string>({ value, onChange, options, className, placeholder, ariaLabel, id }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; className?: string; placeholder?: string; ariaLabel?: string; id?: string }) {
  const fid = React.useContext(FieldId)
  const items = React.useMemo(() => options.map((o) => ({ value: o.value, label: o.label })), [options])
  return (
    <CossSelect items={items} value={value} onValueChange={(v) => v != null && onChange(v as T)}>
      <SelectTrigger id={id ?? fid} aria-label={ariaLabel} className={cn('min-h-8 h-8 w-auto min-w-0 gap-1.5 rounded-md border-border bg-card px-2.5 text-[12.5px] shadow-none before:hidden sm:min-h-8 sm:text-[12.5px] dark:bg-card [&_svg]:size-3.5 sm:[&_svg]:size-3.5', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectPopup alignItemWithTrigger={false} className="z-[70] max-h-72">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="min-h-0 py-1.5 text-[12.5px] sm:min-h-0 sm:text-[12.5px]">{o.label}</SelectItem>
        ))}
      </SelectPopup>
    </CossSelect>
  )
}
export { Select }
