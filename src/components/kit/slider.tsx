'use client'
import { Slider as CossSlider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'

/** Single-value slider with the prototype's array-based API. */
function Slider({ value, onValueChange, min = 0, max = 100, step = 1, className, 'aria-label': ariaLabel, disabled }: { value: number[]; onValueChange?: (v: number[]) => void; min?: number; max?: number; step?: number; className?: string; 'aria-label'?: string; disabled?: boolean }) {
  return (
    <CossSlider
      className={cn('[&_[data-slot=slider-control]]:min-w-0 [&_[data-slot=slider-thumb]]:size-3.5 [&_[data-slot=slider-thumb]]:border-2 [&_[data-slot=slider-thumb]]:border-primary [&_[data-slot=slider-thumb]]:bg-card', className)}
      value={value[0]}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      getAriaLabel={() => ariaLabel ?? 'Value'}
      onValueChange={(v) => onValueChange?.([Array.isArray(v) ? v[0] : (v as number)])}
    />
  )
}
export { Slider }
