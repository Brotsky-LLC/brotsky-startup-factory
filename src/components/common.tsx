'use client'
import { AGENTS, AI_CLIENTS } from '@/lib/live'
import { type ClientId } from '@/data/control'
import * as React from 'react'
import { Sparkles, HelpCircle, Plug } from 'lucide-react'
import { AUTONOMY, KIND_LABEL, STAGE_PHASE, type Autonomy, type EntityKind, type Health, type Stage } from '@/data/core'
import { LOGO_PATHS } from '@/data/logo'
import { PROVIDER_LOGO_PATHS } from '@/components/provider-logos'
import { Badge, type BadgeVariant } from '@/components/kit/badge'
import { Tooltip } from '@/components/kit/tooltip'
import { cn } from '@/lib/utils'
import { useStore } from '@/store'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 475 440" className={className} fill="currentColor" fillRule="evenodd" aria-hidden="true">
      {LOGO_PATHS.slice(0, 3).map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}
/** The factory mark with the product name. The company name comes from onboarding, never from code. */
export function LogoFull({ className }: { className?: string }) {
  const company = useStore((st) => st.settings.companyName)
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <LogoMark className="h-[20px] w-auto shrink-0" />
      <span className="flex min-w-0 flex-col leading-none">
        <span className="truncate text-[13.5px] font-bold tracking-tight">Startup Factory</span>
        {company && <span className="mt-0.5 truncate text-[10.5px] font-medium text-muted-foreground">{company}</span>}
      </span>
    </span>
  )
}

type MarkSubject = { id?: string; mark: string; hue: number; kind?: EntityKind; name?: string; url?: string | null; iconUrl?: string | null }

/** The image a business shows: its uploaded icon, else its app icon (found at its url by /api/business-icon). */
export function bizIconSrc(biz: MarkSubject): string | null {
  if (biz.kind === 'proposed' || biz.kind === 'orchestrator') return null
  if (biz.iconUrl) return biz.iconUrl
  if (!biz.id || !biz.url) return null
  // The url in the query makes browsers fetch again when the site changes.
  return `/api/business-icon/${encodeURIComponent(biz.id)}?u=${encodeURIComponent(biz.url)}`
}

export function BizMark({ biz, size = 22, className }: { biz: MarkSubject; size?: number; className?: string }) {
  const proposed = biz.kind === 'proposed'
  const src = bizIconSrc(biz)
  const [failed, setFailed] = React.useState<string | null>(null)
  if (src && failed !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- tiny remote icons; the optimizer adds nothing here
      <img
        src={src} alt="" aria-hidden="true" width={size} height={size} loading="lazy" decoding="async" draggable={false}
        onError={() => setFailed(src)}
        className={cn('inline-block shrink-0 rounded-[5px] bg-card object-cover ring-1 ring-border', className)}
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center rounded-[5px] font-mono font-medium', proposed && 'border border-dashed', className)}
      style={{ width: size, height: size, fontSize: size * 0.42, background: proposed ? 'transparent' : `oklch(0.62 0.13 ${biz.hue} / 0.18)`, color: `oklch(from var(--foreground) l c h)`, borderColor: `oklch(0.62 0.13 ${biz.hue})`, boxShadow: proposed ? undefined : `inset 0 0 0 1px oklch(0.62 0.13 ${biz.hue} / 0.45)` }}
    >
      {biz.kind === 'orchestrator' ? <LogoMark className="h-[58%] w-auto" /> : biz.mark}
    </span>
  )
}

export function BizName({ id, className, link = true }: { id: string; className?: string; link?: boolean }) {
  const biz = useStore((s) => s.businesses.find((b) => b.id === id))
  const nav = useStore((s) => s.nav)
  if (!biz) return <span className={cn('text-muted-foreground', className)}>{id === 'portfolio' ? 'Portfolio' : id}</span>
  const inner = <><BizMark biz={biz} size={16} /><span className="truncate">{biz.name}</span></>
  if (!link) return <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>{inner}</span>
  return <button onClick={(e) => { e.stopPropagation(); nav('business', biz.id) }} className={cn('inline-flex min-w-0 items-center gap-1.5 hover:underline', className)}>{inner}</button>
}

export function PageHeader({ title, accent, desc, children }: { title: string; accent?: string; desc?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-tight">{title}{accent && <> <em>{accent}</em></>}</h1>
        {desc && <p className="mt-1 max-w-[70ch] text-[12.5px] text-muted-foreground">{desc}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export type Basis = 'actual' | 'estimate' | 'projection' | 'sim' | 'savings' | 'unknown' | 'sample'
const BASIS: Record<Basis, { label: string; variant: BadgeVariant; tip: string }> = {
  actual: { label: 'Actual', variant: 'success', tip: 'From a connected source of record.' },
  estimate: { label: 'Est.', variant: 'default', tip: 'Estimate entered for the prototype. Not from a connected source.' },
  projection: { label: 'Projection', variant: 'info', tip: 'Forward-looking. Depends on stated assumptions.' },
  sim: { label: 'Simulated', variant: 'sim', tip: 'Simulated scenario. Not a result.' },
  savings: { label: 'Internal savings', variant: 'warning', tip: 'Internal productivity savings. Never counted as revenue.' },
  unknown: { label: 'Unverified', variant: 'dashed', tip: 'No source of record is connected, so this is shown as unknown instead of a guess.' },
  sample: { label: 'Sample', variant: 'default', tip: 'Sample operating data for the prototype.' },
}
export function BasisBadge({ basis, className }: { basis: Basis; className?: string }) {
  const b = BASIS[basis]
  return <Tooltip content={b.tip}><Badge variant={b.variant} className={cn('cursor-help', className)}>{b.label}</Badge></Tooltip>
}

export function Stat({ label, value, sub, basis, tone, className, onClick }: { label: string; value: React.ReactNode; sub?: React.ReactNode; basis?: Basis; tone?: 'success' | 'danger' | 'warning'; className?: string; onClick?: () => void }) {
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp onClick={onClick} className={cn('flex min-w-0 flex-col gap-1.5 bg-card px-3.5 py-3 text-left', basis === 'sim' && 'sim-hatch', onClick && 'hover:bg-subtle', className)}>
      <span className="label-caps truncate">{label}</span>
      <div className="flex items-center justify-between gap-2">
        <span className={cn('num text-[21px] font-semibold leading-none tracking-tight', value === '—' && 'text-muted-foreground', tone === 'success' && 'text-success', tone === 'danger' && 'text-danger', tone === 'warning' && 'text-warning')}>{value}</span>
        {basis && <BasisBadge basis={basis} />}
      </div>
      {sub && <div className="line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{sub}</div>}
    </Comp>
  )
}
/** Grid of stats separated by hairlines instead of individual cards. */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-card [&>*]:shadow-[0_0_0_1px_var(--border)] sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6', className)}>{children}</div>
}

const PHASE_VARIANT: Record<string, BadgeVariant> = { create: 'dashed', build: 'info', grow: 'primary', end: 'default' }
export function StageBadge({ stage }: { stage: Stage }) {
  return <Badge variant={stage === 'Revenue Generating' || stage === 'Scaling' || stage === 'Autonomous Operations' ? 'success' : PHASE_VARIANT[STAGE_PHASE[stage]]}>{stage}</Badge>
}
export function KindBadge({ kind, simulated }: { kind: EntityKind; simulated?: boolean }) {
  const v: Record<EntityKind, BadgeVariant> = { parent: 'primary', orchestrator: 'primary', owned: 'outline', internal: 'info', managed: 'warning', channel: 'outline', proposed: 'dashed', client: 'warning', external: 'default' }
  return <span className="inline-flex items-center gap-1"><Badge variant={v[kind]}>{KIND_LABEL[kind]}</Badge>{simulated && <Badge variant="sim">Simulated</Badge>}</span>
}
export function HealthDot({ health, label = true }: { health: Health; label?: boolean }) {
  const m = { healthy: ['bg-success', 'Healthy'], watch: ['bg-warning', 'Watch'], 'at-risk': ['bg-danger', 'At risk'], unknown: ['bg-border-strong', 'Unknown'] }[health]
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className={cn('size-1.5 rounded-full', m[0])} />{label && <span>{m[1]}</span>}</span>
}
export function AutonomyBadge({ level, verbose }: { level: Autonomy; verbose?: boolean }) {
  return (
    <Tooltip content={<><b>{AUTONOMY[level].label}.</b> {AUTONOMY[level].desc}</>}>
      <span className="inline-flex cursor-help items-center gap-1.5 whitespace-nowrap">
        <span className="flex gap-px" aria-hidden="true">{[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-2.5 w-1 rounded-[1px]', i <= level ? 'bg-primary' : 'bg-border')} />)}</span>
        <span className="num font-mono text-[11px]">{AUTONOMY[level].short}</span>
        {verbose && <span className="text-muted-foreground">{AUTONOMY[level].label}</span>}
      </span>
    </Tooltip>
  )
}
export function AutonomyPicker({ value, onChange, max = 4 }: { value: Autonomy; onChange: (v: Autonomy) => void; max?: number }) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-border" role="radiogroup" aria-label="Autonomy level">
      {([1, 2, 3, 4] as Autonomy[]).map((l) => (
        <Tooltip key={l} content={<><b>{AUTONOMY[l].label}.</b> {AUTONOMY[l].desc}</>}>
          <button role="radio" aria-checked={value === l} disabled={l > max} onClick={() => onChange(l)} className={cn('num h-7 border-r border-border px-2 font-mono text-[11px] last:border-0 disabled:opacity-40', value === l ? 'bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}>{AUTONOMY[l].short}</button>
        </Tooltip>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className, ariaLabel }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; className?: string; ariaLabel?: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn('inline-flex h-8 items-center gap-0.5 rounded-full border border-border bg-card p-0.5', className)}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn('inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium transition-colors [&_svg]:size-3.5', value === o.value ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>{o.label}</button>
      ))}
    </div>
  )
}

export function ClientMark({ id, size = 18 }: { id: ClientId; size?: number }) {
  const paths = id === 'other' ? null : PROVIDER_LOGO_PATHS[id]
  if (!paths) return <span className="inline-flex shrink-0 items-center justify-center rounded bg-muted text-muted-foreground" style={{ width: size, height: size }} aria-hidden="true"><Plug style={{ width: size * 0.62, height: size * 0.62 }} /></span>
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0 text-foreground" fill="currentColor" aria-hidden="true" focusable="false">
      {paths.map((p, i) => <path key={i} d={p.d} fillRule={p.evenOdd ? 'evenodd' : undefined} clipRule={p.evenOdd ? 'evenodd' : undefined} fill={p.fill} />)}
    </svg>
  )
}
export function ClientBadge({ id, className }: { id: ClientId; className?: string }) {
  const c = AI_CLIENTS.find((x) => x.id === id)
  if (!c) return null
  return <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-xs', className)}><ClientMark id={id} size={16} />{c.name}</span>
}

export function AgentChip({ id, className }: { id: string; className?: string }) {
  const a = AGENTS.find((x) => x.id === id)
  const name = id === 'founder' ? 'Founder' : a?.role ?? id
  const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2)
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      <span aria-hidden="true" className={cn('inline-flex size-[18px] shrink-0 items-center justify-center rounded-full font-mono text-[8.5px] font-medium', id === 'founder' ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground ring-1 ring-border-strong')}>{initials}</span>
      <span className="truncate">{name}</span>
    </span>
  )
}
export function AgentStack({ ids, max = 4 }: { ids: string[]; max?: number }) {
  return (
    <Tooltip content={ids.map((i) => AGENTS.find((a) => a.id === i)?.role ?? i).join(', ')}>
      <span className="inline-flex items-center">
        {ids.slice(0, max).map((id) => { const n = AGENTS.find((a) => a.id === id)?.role ?? id; return <span key={id} className="-ml-1 inline-flex size-[18px] items-center justify-center rounded-full bg-muted font-mono text-[8.5px] text-muted-foreground ring-1 ring-card first:ml-0">{n.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span> })}
        {ids.length > max && <span className="ml-1 text-[11px] text-muted-foreground">+{ids.length - max}</span>}
      </span>
    </Tooltip>
  )
}

export function AIBrief({ title = 'AI briefing', children, footer, className }: { title?: string; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-lg border border-border bg-card', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2">
        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold"><Sparkles className="size-3.5 text-primary" />{title}</span>
        <Tooltip content="Written by an agent from the data on this screen. In this prototype the text is scripted."><Badge variant="outline" className="cursor-help">AI-generated</Badge></Tooltip>
      </div>
      <div className="space-y-2 px-3.5 py-3 text-[12.5px] leading-relaxed">{children}</div>
      {footer && <div className="flex flex-wrap items-center gap-2 border-t border-border px-3.5 py-2">{footer}</div>}
    </div>
  )
}

export function StatusDot({ kind }: { kind: 'done' | 'active' | 'blocked' | 'error' | 'info' | 'founder' | 'proposed' }) {
  const c = { done: 'bg-success', active: 'bg-primary live-dot', blocked: 'bg-warning', error: 'bg-danger', info: 'bg-border-strong', founder: 'bg-foreground', proposed: 'border border-dashed border-muted-foreground' }[kind]
  return <span className={cn('mt-[5px] inline-block size-1.5 shrink-0 rounded-full', c)} />
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-border-strong px-6 py-8 text-center"><HelpCircle className="size-4 text-muted-foreground" /><p className="text-[12.5px] font-medium">{title}</p>{children && <div className="max-w-md text-xs text-muted-foreground">{children}</div>}</div>
}

export function ChartTip({ active, payload, label, fmt }: { active?: boolean; payload?: { name?: string; value?: number | null; color?: string; dataKey?: string | number }[]; label?: string | number; fmt?: (v: number, key: string) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md border border-border bg-popover px-2.5 py-1.5 text-[11.5px] shadow-pop">
      <div className="label-caps mb-1">{label}</div>
      {payload.filter((p) => p.value !== null && p.value !== undefined).map((p) => (
        <div key={String(p.dataKey)} className="flex items-center justify-between gap-4"><span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: p.color }} />{p.name}</span><span className="num font-medium">{fmt ? fmt(p.value as number, String(p.dataKey)) : p.value}</span></div>
      ))}
    </div>
  )
}
export const AXIS = { tick: { fontSize: 10.5, fill: 'var(--muted-foreground)', fontFamily: 'var(--font-mono)' }, axisLine: false, tickLine: false } as const
export const GRID = { stroke: 'var(--border)', strokeDasharray: '2 4', vertical: false } as const

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">{items.map((i) => <span key={i.label} className="inline-flex items-center gap-1.5"><span className="h-0 w-3.5 border-t-2" style={{ borderColor: i.color, borderStyle: i.dashed ? 'dashed' : 'solid' }} />{i.label}</span>)}</div>
}

export function DL({ rows, className }: { rows: [React.ReactNode, React.ReactNode][]; className?: string }) {
  return <dl className={cn('grid grid-cols-[minmax(90px,auto)_1fr] gap-x-4 gap-y-1.5 text-[12.5px]', className)}>{rows.map(([k, v], i) => <React.Fragment key={i}><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0">{v}</dd></React.Fragment>)}</dl>
}