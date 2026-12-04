'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { CreditCard, Database, ExternalLink, FolderGit2, GitPullRequest, Loader2, Megaphone, Radar, RefreshCw, Triangle, type LucideIcon } from 'lucide-react'
import { BizMark, DL, Segmented, Stat } from '@/components/common'
import { Badge, type BadgeVariant } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from '@/components/kit/dialog'
import { Select } from '@/components/kit/select'
import { Switch } from '@/components/kit/switch'
import { cn } from '@/lib/utils'
import { useStore } from '@/store'
import { refreshIntegrationsAction } from '@/server/integrations/actions'
import { formatMinor } from '@/server/integrations/format'
import type { CurrencyTotal, IntegrationBusiness, IntegrationResult, IntegrationStatus, IntegrationsOverview, ProviderId } from '@/server/integrations/types'

/** Read-only portfolio view of the seven priority providers. Data is fetched on the server; no credential reaches the browser. */

const PROVIDER: Record<ProviderId, { name: string; what: string; icon: LucideIcon }> = {
  prlane: { name: 'PRLane', what: 'Pull request fleet', icon: GitPullRequest },
  mentionmoth: { name: 'MentionMoth', what: 'AI visibility', icon: Radar },
  blabadoo: { name: 'Blabadoo', what: 'Content pipeline', icon: Megaphone },
  stripe: { name: 'Stripe', what: 'Billing', icon: CreditCard },
  neon: { name: 'Neon', what: 'Database', icon: Database },
  vercel: { name: 'Vercel', what: 'Production deploys', icon: Triangle },
  github: { name: 'GitHub', what: 'Repositories and PRs', icon: FolderGit2 },
}
const ORDER: ProviderId[] = ['prlane', 'mentionmoth', 'blabadoo', 'stripe', 'neon', 'vercel', 'github']

const STATUS: Record<IntegrationStatus, { label: string; variant: BadgeVariant }> = {
  ok: { label: 'Healthy', variant: 'success' },
  attention: { label: 'Needs attention', variant: 'warning' },
  offline: { label: 'Offline', variant: 'danger' },
  unavailable: { label: 'Unavailable', variant: 'warning' },
  invalid: { label: 'Mapping error', variant: 'danger' },
  credential: { label: 'Credential needed', variant: 'info' },
  unsupported: { label: 'Not supported', variant: 'outline' },
  unmapped: { label: 'Not mapped', variant: 'dashed' },
}
const NEEDS_LOOK = new Set<IntegrationStatus>(['attention', 'offline', 'unavailable', 'invalid'])
const SETUP = new Set<IntegrationStatus>(['credential', 'unmapped', 'unsupported'])

function relative(iso: string | null, now: number) {
  if (!iso) return null
  const s = Math.round((now - Date.parse(iso)) / 1000)
  if (!Number.isFinite(s)) return null
  if (s < 0) return 'just now'
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400 * 2) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}

export function PortfolioOverview({ overview }: { overview: Promise<IntegrationsOverview> }) {
  return (
    <React.Suspense fallback={<OverviewSkeleton />}>
      <OverviewBody overview={overview} />
    </React.Suspense>
  )
}

function OverviewSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />Asking each provider for its current status. Each request stops after 6 seconds.</div>
      {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg border border-border bg-subtle" />)}
    </div>
  )
}

function OverviewBody({ overview }: { overview: Promise<IntegrationsOverview> }) {
  const data = React.use(overview)
  const { businesses: sfBiz, toast } = useStore()
  const router = useRouter()
  const [group, setGroup] = React.useState<'business' | 'provider'>('business')
  const [biz, setBiz] = React.useState<string>('all')
  const [onlyLook, setOnlyLook] = React.useState(false)
  const [sel, setSel] = React.useState<IntegrationResult | null>(null)
  const [pending, start] = React.useTransition()
  // Render-time clock for relative times; ticks so "checked 20s ago" stays honest.
  const [clock, setClock] = React.useState(0)
  React.useEffect(() => { const t = setInterval(() => setClock(Date.now()), 30_000); return () => clearInterval(t) }, [])
  const now = Math.max(Date.parse(data.generatedAt), clock)

  const bizByKey = React.useMemo(() => new Map(data.businesses.map((b) => [b.key, b])), [data.businesses])
  const visible = data.results.filter((r) => (biz === 'all' || r.businessKey === biz) && (!onlyLook || NEEDS_LOOK.has(r.status)))
  const mapped = data.results.filter((r) => r.businessKey)
  const count = (set: Set<IntegrationStatus>) => data.results.filter((r) => set.has(r.status)).length
  const refresh = () => start(async () => {
    const r = await refreshIntegrationsAction()
    if (!r.ok && r.message) toast(r.message, 'info')
    router.refresh()
  })

  return (
    <div className="space-y-4">
      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border grid-cols-2 xl:grid-cols-4">
        <Stat label="Priority providers" value={ORDER.length} sub={`${new Set(mapped.map((r) => r.provider)).size} mapped · ${data.businesses.length} businesses`} />
        <Stat label="Healthy" value={data.results.filter((r) => r.status === 'ok').length} tone="success" sub="Read live, nothing needs a look" />
        <Stat label="Needs attention" value={count(NEEDS_LOOK)} tone={count(NEEDS_LOOK) ? 'warning' : undefined} sub="Failing, offline, unavailable or mis-mapped" />
        <Stat label="Awaiting setup" value={count(SETUP)} sub="Credential, mapping or contract pending" />
      </div>

      {(!data.configured || data.configErrors.length > 0) && (
        <div className="rounded-md border border-warning/50 bg-warning-soft p-3 text-xs leading-relaxed">
          {data.configErrors.length ? <><b>The integrations mapping could not be read.</b><ul className="mt-1 list-disc pl-4">{data.configErrors.map((e) => <li key={e}>{e}</li>)}</ul></> : <><b>No business is mapped yet.</b> Set SF_PORTFOLIO_INTEGRATIONS on the server to map each business to its repositories, projects, accounts and brands. Nothing is discovered automatically. See docs/integrations.md.</>}
        </div>
      )}

      <Billing data={data} />

      <div className="flex flex-wrap items-center gap-2">
        <Segmented ariaLabel="Group by" value={group} onChange={setGroup} options={[{ value: 'business', label: 'By business' }, { value: 'provider', label: 'By provider' }]} />
        <Select ariaLabel="Business" value={biz} onChange={setBiz} options={[{ value: 'all', label: 'All businesses' }, ...data.businesses.map((b) => ({ value: b.key, label: b.name }))]} />
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Switch checked={onlyLook} onCheckedChange={setOnlyLook} aria-label="Only rows that need attention" />Needs attention only</label>
        <span className="ml-auto flex items-center gap-2 text-[11.5px] text-muted-foreground">
          <span suppressHydrationWarning>Checked {relative(data.generatedAt, now)}</span>
          <Button variant="outline" size="xs" onClick={refresh} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}Refresh</Button>
        </span>
      </div>

      {visible.length === 0 && <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-[12.5px] text-muted-foreground">Nothing matches these filters.</p>}

      {group === 'business'
        ? [...data.businesses.filter((b) => biz === 'all' || b.key === biz).map((b) => ({ key: b.key, b })), ...(biz === 'all' ? [{ key: '__none', b: null }] : [])].map(({ key, b }) => {
          const rows = visible.filter((r) => (b ? r.businessKey === b.key : r.businessKey === null)).sort((x, y) => ORDER.indexOf(x.provider) - ORDER.indexOf(y.provider))
          if (!rows.length) return null
          const mark = b?.businessId ? sfBiz.find((x) => x.id === b.businessId) : undefined
          return (
            <Card key={key}>
              <CardHeader>
                <CardTitle className="flex min-w-0 flex-wrap items-center gap-2">{mark && <BizMark biz={mark} size={18} />}{b ? b.name : 'Providers with no business mapped'}{b && <OrgBadge b={b} />}</CardTitle>
              </CardHeader>
              <div>{rows.map((r) => <Row key={r.provider + r.businessKey} r={r} now={now} label={PROVIDER[r.provider].name} sub={PROVIDER[r.provider].what} icon={PROVIDER[r.provider].icon} onOpen={() => setSel(r)} />)}</div>
            </Card>
          )
        })
        : ORDER.map((p) => {
          const rows = visible.filter((r) => r.provider === p)
          if (!rows.length) return null
          const Icon = PROVIDER[p].icon
          return (
            <Card key={p}>
              <CardHeader><CardTitle className="flex items-center gap-2"><Icon className="size-4 text-muted-foreground" />{PROVIDER[p].name}<span className="text-xs font-normal text-muted-foreground">{PROVIDER[p].what}</span></CardTitle></CardHeader>
              <div>{rows.map((r) => { const b = r.businessKey ? bizByKey.get(r.businessKey) : undefined; return <Row key={p + r.businessKey} r={r} now={now} label={b?.name ?? 'No business mapped'} sub={b ? (b.external ? `External · ${b.organization}` : b.organization) : undefined} onOpen={() => setSel(r)} /> })}</div>
            </Card>
          )
        })}

      <p className="text-[11px] leading-relaxed text-muted-foreground">Read-only. Startup Factory reads these providers on the server with the credentials configured there and never changes anything in them. Results are cached for {data.cacheSeconds} seconds. A missing figure is shown as missing, never estimated.</p>

      <Dialog open={!!sel} onOpenChange={(o) => !o && setSel(null)}>{sel && <Detail r={sel} b={sel.businessKey ? bizByKey.get(sel.businessKey) : undefined} now={now} />}</Dialog>
    </div>
  )
}

function OrgBadge({ b }: { b: IntegrationBusiness }) {
  return b.external ? <Badge variant="warning">External · {b.organization}</Badge> : <Badge variant="outline">{b.organization}</Badge>
}

function Row({ r, now, label, sub, icon: Icon, onOpen }: { r: IntegrationResult; now: number; label: string; sub?: string; icon?: LucideIcon; onOpen: () => void }) {
  const s = STATUS[r.status]
  const source = relative(r.sourceAt, now)
  return (
    <div className="flex items-stretch border-b border-border last:border-0">
      <button type="button" onClick={onOpen} className="grid min-w-0 flex-1 gap-x-3 gap-y-1 px-3.5 py-2.5 text-left hover:bg-subtle sm:grid-cols-[11rem_8.5rem_minmax(0,1fr)_7.5rem] sm:items-center">
        <span className="flex min-w-0 items-center gap-2">
          {Icon && <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
          <span className="min-w-0"><span className="block truncate text-[12.5px] font-medium">{label}</span>{sub && <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>}</span>
        </span>
        <span className="flex items-center gap-1.5"><Badge variant={s.variant}>{s.label}</Badge>{r.stripe && <Badge variant={r.stripe.mode === 'live' ? 'primary' : 'sim'}>{r.stripe.mode === 'live' ? 'Live' : 'Test'}</Badge>}</span>
        <span className="min-w-0 text-[12.5px] sm:truncate">{r.headline}</span>
        <span className="text-[11px] text-muted-foreground sm:text-right" suppressHydrationWarning>{source ? `Updated ${source}` : 'No source time'}</span>
      </button>
      {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="flex w-10 shrink-0 items-center justify-center border-l border-border text-muted-foreground hover:bg-subtle hover:text-foreground" aria-label={`Open ${PROVIDER[r.provider].name}${label ? ` for ${label}` : ''}`}><ExternalLink className="size-3.5" /></a>}
    </div>
  )
}

function Detail({ r, b, now }: { r: IntegrationResult; b?: IntegrationBusiness; now: number }) {
  const p = PROVIDER[r.provider]
  const s = STATUS[r.status]
  return (
    <SheetContent className="max-w-md">
      <DialogHeader><DialogTitle className="text-base">{p.name}{b ? ` · ${b.name}` : ''}</DialogTitle><DialogDescription>{p.what}. Read-only.</DialogDescription></DialogHeader>
      <DialogBody className="space-y-4">
        <DL rows={[
          ['Status', <Badge key="s" variant={s.variant}>{s.label}</Badge>],
          ['Summary', r.headline],
          ...(b ? [['Organization', <span key="o">{b.organization}{b.external ? ' (external, kept out of operating totals)' : ''}</span>]] as [string, React.ReactNode][] : []),
          ...(r.stripe ? [['Mode', r.stripe.mode === 'live' ? 'Live (reported by Stripe)' : 'Test (reported by Stripe, never totalled)']] as [string, React.ReactNode][] : []),
          ['Source updated', <span key="u" suppressHydrationWarning>{r.sourceAt ? `${relative(r.sourceAt, now)} · ${new Date(r.sourceAt).toLocaleString()}` : 'Not reported'}</span>],
          ['Checked', <span key="c" suppressHydrationWarning>{relative(r.checkedAt, now)}</span>],
          ['Credentials', <span key="k" className="text-xs text-muted-foreground">Held on the server. Never sent to the browser.</span>],
        ]} />
        {r.details.length > 0 && <section><h3 className="label-caps mb-1.5">Details</h3><ul className="space-y-1 text-[12.5px] leading-relaxed">{r.details.map((d, i) => <li key={i} className="break-words">{d}</li>)}</ul></section>}
        {r.nextStep && <div className={cn('rounded-md border p-3 text-xs leading-relaxed', NEEDS_LOOK.has(r.status) ? 'border-warning/50 bg-warning-soft' : 'border-border bg-subtle')}><b>Next step.</b> {r.nextStep}</div>}
      </DialogBody>
      <DialogFooter className="justify-start">{r.link && <Button asChild variant="outline"><a href={r.link} target="_blank" rel="noreferrer">Open {p.name}<ExternalLink /></a></Button>}</DialogFooter>
    </SheetContent>
  )
}

function Billing({ data }: { data: IntegrationsOverview }) {
  const stripeRows = data.results.filter((r) => r.provider === 'stripe' && r.businessKey)
  if (!stripeRows.length) return null
  const line = (t: CurrencyTotal) => <li key={t.currency} className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="num text-[15px] font-semibold">{formatMinor(t.available, t.currency)}</span><span className="text-[11px] text-muted-foreground">{t.currency.toUpperCase()} available · {formatMinor(t.pending, t.currency)} pending · {t.accounts} account{t.accounts === 1 ? '' : 's'}</span></li>
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="size-4 text-muted-foreground" />Verified Stripe balances</CardTitle><span className="text-[11px] text-muted-foreground">Live mode · verified, unique accounts only · per currency · never converted</span></CardHeader>
      <div className="grid gap-px bg-border md:grid-cols-2">
        <div className="bg-card px-3.5 py-3">
          <div className="label-caps mb-1.5">{data.operatingCompany}</div>
          {data.billing.operating.length ? <ul className="space-y-1">{data.billing.operating.map(line)}</ul> : <p className="text-[12.5px] text-muted-foreground">No verified live balance. Nothing is estimated in its place.</p>}
        </div>
        <div className="bg-card px-3.5 py-3">
          <div className="label-caps mb-1.5">External organizations (not included above)</div>
          {data.billing.external.length ? data.billing.external.map((e) => <div key={e.organization} className="mb-2 last:mb-0"><div className="text-[12px] font-medium">{e.organization}</div>{e.totals.length ? <ul className="space-y-1">{e.totals.map(line)}</ul> : <p className="text-[12px] text-muted-foreground">No verified live balance.</p>}</div>) : <p className="text-[12.5px] text-muted-foreground">None mapped.</p>}
        </div>
      </div>
      {data.billing.untotalled.length > 0 && <p className="border-t border-border px-3.5 py-2 text-[11px] text-muted-foreground">Not added to any total: {data.billing.untotalled.map((u) => `${data.businesses.find((b) => b.key === u.businessKey)?.name ?? u.businessKey} (${u.reason === 'duplicate_account' ? 'same Stripe account mapped twice' : 'Stripe account identity not verified'})`).join(', ')}. Each is shown on its own row.</p>}
      {data.billing.testAccounts > 0 && <p className="border-t border-border px-3.5 py-2 text-[11px] text-muted-foreground">{data.billing.testAccounts} test-mode account{data.billing.testAccounts === 1 ? ' is' : 's are'} shown on {data.billing.testAccounts === 1 ? 'its' : 'their'} row only and never counted.</p>}
    </Card>
  )
}
