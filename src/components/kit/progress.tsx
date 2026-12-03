'use client'
import { Progress as CossProgress, ProgressIndicator, ProgressTrack } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'sim' | 'muted'
const BAR: Record<Tone, string> = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', sim: 'bg-sim', muted: 'bg-muted-foreground' }

function Progress({ value, className, tone = 'primary' }: { value: number; className?: string; tone?: Tone }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <CossProgress value={v} className={cn('w-full gap-0', className)}>
      <ProgressTrack className="h-1 rounded-full bg-border">
        <ProgressIndicator className={cn('rounded-full transition-[width] duration-500', BAR[tone])} />
      </ProgressTrack>
    </CossProgress>
  )
}
export { Progress }
