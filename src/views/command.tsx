'use client'
import { AGENTS, HISTORY } from '@/lib/live'
import * as React from 'react'
import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowRight, Check, CheckCheck, Clock, DollarSign, Search, FlaskConical, Inbox, MessageCircleQuestion, OctagonX, Pencil, Plug, RotateCcw, ShieldCheck, Sparkles, X, Zap } from 'lucide-react'
import { AIBrief, AgentChip, AutonomyBadge, AXIS, BasisBadge, type Basis, BizMark, BizName, ChartTip, DL, Empty, GRID, HealthDot, Legend, PageHeader, Segmented, StageBadge, Stat, StatusDot, KindBadge } from '@/components/common'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Input, Field } from '@/components/kit/input'
import { Switch } from '@/components/kit/switch'
import { Select } from '@/components/kit/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/kit/tabs'
import { DataTable } from '@/components/kit/data-table'
import { STAGE_PHASE, type Business } from '@/data/core'
import { requestedMonthlyBudget, type Approval } from '@/data/misc'
import { activeFilterCount, DEFAULT_QUERY, inboxFacets, inboxList, isPending, nextAfterDecision, pruneSelection, queryFromParams, queryToParams, selectionSummary, SORT_LABELS, withOverrides, type BulkStatus, type InboxNames, type InboxQuery, type InboxSort } from '@/lib/approval-inbox'
import { autonomyScore, bizCost, hasHistory, isCommercial, isOperating, series, simCustomers, simMrr, totals } from '@/lib/metrics'
import { cn, num, usd } from '@/lib/utils'
import { relativeTime } from '@/lib/relative-time'
import { useIsAdmin, useStore } from '@/store'
import { InlineMarkdown, Markdown } from '@/components/markdown'

export const useScoped = () => {
  const { businesses, scope } = useStore()
  return scope === 'all' ? businesses : businesses.filter((b) => b.id === scope)
}

/** True when the opt-in demo company is loaded. Sample text and the walkthrough only appear then. */
export const useDemo = () => useStore((s) => s.settings.mode === 'demo')

/** Today's date in the founder's time zone, e.g. "Wednesday, December 2, 2026". */
export function useToday() {
  const tz = useStore((s) => s.settings.timeZone)
  return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: tz || 'UTC' })
}

/** Where a record came from: the founder, the demo data, or an AI client run. */
export function SourceBadge({ source, runId, className }: { source?: string | null; runId?: string | null; className?: string }) {
  const clients = useStore((s) => s.clients)
  if (!source || source === 'founder') return <Badge variant="outline" className={className}>Founder</Badge>
  if (source === 'demo') return <Badge variant="outline" className={className}>Demo data</Badge>
  const c = clients.find((x) => x.id === source)
  return <Badge variant="info" className={className} title={runId ? `Run ${runId}` : undefined}>AI · {c?.name ?? source}{runId ? ` · ${runId.slice(0, 10)}` : ''}</Badge>
}

export function ScenarioNote() {
  const { scenario, set } = useStore()
  const demo = useDemo()
  return scenario === 'sim' && demo ? (
    <div className="sim-hatch mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sim/40 bg-card px-3.5 py-2 text-[12.5px]">
      <span className="flex items-center gap-2"><FlaskConical className="size-3.5 text-sim" /><span><b>Simulated scenario.</b> Revenue, customers and profit below are a base case six months out, not results. Assumptions: each product reaches its target price and a modest conversion ramp.</span></span>
      <Button variant="outline" size="xs" onClick={() => set({ scenario: 'actual' })}>Back to actuals</Button>
    </div>
  ) : null
}

type AttentionItem = { id: string; type: 'Decision' | 'Blocker' | 'Risk' | 'Opportunity' | 'Review' | 'Setup'; title: string; why: string; cta: string; go: () => void; biz?: string }

export function useAttention() {
  const { approvals, businesses, pending, settings, clients, routines, nav, set } = useStore()
  const demo = settings.mode === 'demo'
  const items: AttentionItem[] = []
  const go = (href: string) => () => useStore.getState()._router?.push(href)
  if (!demo && !settings.onboardedAt) items.push({ id: 'onboarding', type: 'Setup', title: 'Finish setting up the factory', why: 'Onboarding is not finished. Add your businesses yourself, or connect an AI client to propose them for review.', cta: 'Continue setup', go: go('/onboarding') })
  const toReview = pending.businesses.length + pending.entities.length + pending.relationships.length + pending.knowledge.length
  if (toReview) items.push({ id: 'review', type: 'Review', title: `${toReview} AI-created record${toReview === 1 ? '' : 's'} waiting for your review`, why: 'Nothing an AI client creates counts until you accept it. Accept, edit or delete each record.', cta: 'Review', go: go('/onboarding?step=review') })
  approvals.filter((a) => a.status === 'pending' && a.priority === 'high').forEach((a) => items.push({ id: a.id, type: 'Decision', title: a.title, why: a.noAction, cta: 'Review', go: () => { set({ focusApprovalId: a.id }); nav('approvals') }, biz: a.biz }))
  const unconnected = businesses.filter((b) => isCommercial(b) && !b.revenueConnected)
  if (unconnected.length) items.push({ id: 'stripe', type: 'Blocker', title: `Revenue is unverified for ${unconnected.length} business${unconnected.length === 1 ? '' : 'es'}`, why: 'No billing source is connected. Revenue, profit and paying customers stay unverified until one is.', cta: 'Open Integrations', go: () => nav('integrations') })
  const adoptedRoutines = routines.filter((r) => r.id !== 'r-setup')
  const waitingOnClient = adoptedRoutines.filter((r) => r.clientId && !clients.find((c) => c.id === r.clientId)?.lastSeenAt)
  const unassigned = adoptedRoutines.filter((r) => !r.clientId)
  // Connecting a client is optional: only raise it when adopted routines are waiting on one.
  if (!demo && settings.onboardedAt && waitingOnClient.length) items.push({ id: 'no-client', type: 'Setup', title: `${waitingOnClient.length} routine${waitingOnClient.length === 1 ? ' is' : 's are'} waiting for an AI client`, why: 'They are assigned to a client that has not called the factory yet, so they do not run.', cta: 'Open AI Control', go: () => nav('ai-control') })
  if (!demo && unassigned.length) items.push({ id: 'unassigned', type: 'Setup', title: `${unassigned.length} adopted routine${unassigned.length === 1 ? ' has' : 's have'} no AI client`, why: 'Unassigned routines do not run until you pick a client that can run scheduled work.', cta: 'Assign', go: () => nav('ai-control') })
  if (demo) {
    const mm = approvals.find((a) => a.id === 'ap-ef-budget' && a.status === 'pending')
    if (mm) items.push({ id: mm.id, type: 'Risk', title: 'Echofinch AI budget runs out in about 3 days', why: 'The weekly visibility analysis for all brands pauses when it does.', cta: 'Decide', go: () => { set({ focusApprovalId: mm.id }); nav('approvals') }, biz: 'echofinch' })
    const bl = businesses.find((b) => b.id === 'postpuffin')
    if (bl?.eng && bl.eng.deploy === 'degraded') items.push({ id: 'pp-deploy', type: 'Risk', title: 'Postpuffin production is degraded', why: `${bl.eng.prodErrors} errors this week from one slow query. A tested fix is waiting for approval.`, cta: 'Open Engineering', go: () => nav('engineering'), biz: 'postpuffin' })
    const pts = businesses.find((b) => b.id === 'tackpin')
    if (pts) items.push({ id: 'pts', type: 'Opportunity', title: 'Tackpin has no acquisition experiment', why: 'It is launched but nothing is testing demand. The first-customer playbook is ready to run.', cta: 'Open Growth', go: () => { set({ scope: 'tackpin' }); nav('growth') }, biz: 'tackpin' })
  }
  return items
}

const TYPE_VARIANT = { Decision: 'primary', Blocker: 'danger', Risk: 'warning', Opportunity: 'success', Review: 'info', Setup: 'outline' } as const

export type Briefing = {
  kind: 'demo' | 'ai' | 'none'
  happened: string[]; agents: string[]; financial: string[]; attention: string[]; priorities: string[]
  decisions: ReturnType<typeof useStore.getState>['approvals']; running: number
  /** For an AI-written briefing: the knowledge entry it came from. */
  doc?: { title: string; summary: string; body: string; date: string; source: string; sourceRunId?: string }
}

/** The latest briefing an AI client saved through the MCP (save_knowledge, type "briefing"). */
function latestBriefingDoc() {
  const k = useStore.getState().knowledge as unknown as { title: string; type: string; summary: string; body: string; date: string; source: string; sourceRunId?: string }[]
  return k.find((d) => d.type.toLowerCase() === 'briefing')
}

export function useBriefing(): Briefing {
  const { approvals, businesses, runs, experiments, settings } = useStore()
  useStore((s) => s.knowledge)
  const pending = approvals.filter((a) => a.status === 'pending')
  const running = experiments.filter((e) => e.status === 'Running').length
  const empty = { happened: [], agents: [], financial: [], attention: [], priorities: [], decisions: pending, running }
  if (settings.mode !== 'demo') {
    const doc = latestBriefingDoc()
    return doc ? { ...empty, kind: 'ai', doc } : { ...empty, kind: 'none' }
  }
  const rg = businesses.find((b) => b.id === 'leakwatch')
  const rgLive = rg?.kind === 'owned'
  const t = totals(businesses.filter(isOperating), 'actual')
  return {
    kind: 'demo',
    happened: [
      rgLive ? 'Leakwatch went from research to a live product in the simulation. It is registered in the portfolio with its own budget and review milestones.' : 'Monday’s research run scored ten opportunities. Leakwatch ranked first at 80 and is waiting for a validation decision.',
      'Mergeboat’s monthly review kept it in Experiment until revenue can be verified.',
      'Postpuffin production is degraded by one slow query. A fix is tested and waiting for approval.',
    ],
    agents: [
      '452 of 583 operating tasks last month finished without you (78%, demo data).',
      'Software Engineer and QA agents fixed and verified a flaky Mergeboat test. Content Creator drafted 9 posts for one batched review.',
      rgLive ? `Launch Factory completed 34 tasks for Leakwatch for $${(runs.find((r) => r.kind === 'launch' && r.bizId === 'leakwatch')?.cost ?? 0).toFixed(2)} in simulated external spend and no metered AI cost.` : 'SEO and AEO Specialist completed the weekly AI visibility analysis for four brands.',
    ],
    financial: [
      `Operating expenses are running at ${usd(t.opex)} a month (estimate). Agents run on your Claude, ChatGPT and Cursor plans, so metered AI spend is ${usd(t.ai)}, all of it product APIs.`,
      'Revenue and profit cannot be stated. No billing source is connected, so they are reported as unverified, not as zero.',
      rgLive ? 'Leakwatch adds an estimated $232 a month in operating cost. Its revenue is $0.' : 'Echofinch is at 94% of its AI query budget with a week left in the month.',
    ],
    attention: [
      'Echofinch: budget decision needed within 3 days.',
      'Postpuffin: production fix needs approval.',
      'Tackpin: launched with no acquisition experiment running.',
      ...(rgLive ? ['Leakwatch: zero paying customers. Day-30 target is the first real charge.'] : []),
    ],
    priorities: rgLive
      ? ['Take the 4 booked Leakwatch calls yourself. Agents cannot close the first customer.', 'Connect Stripe so every business reports verified revenue.', 'Clear the two medium-priority approvals.']
      : ['Decide on the $50 Leakwatch validation budget.', 'Connect Stripe. It unblocks revenue, profit and customer milestones for four businesses.', 'Approve or adjust the Mergeboat outreach. No direct channel is being tested.'],
    decisions: pending,
    running,
  }
}

function BriefList({ items }: { items: string[] }) {
  return <ul className="space-y-1">{items.map((x, i) => <li key={i} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground" /><span className="min-w-0"><InlineMarkdown>{x}</InlineMarkdown></span></li>)}</ul>
}

/** Placeholder for a chart that has no data yet: says what is missing and how it gets filled. */
function NoData({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex h-52 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border-strong px-6 text-center">
      <p className="text-[12.5px] font-medium">{title}</p>
      <p className="max-w-xs text-xs text-muted-foreground">{children}</p>
      {action}
    </div>
  )
}

/** One-line placeholder for an empty chart, so charts without data do not push the page down. */
function ChartPlaceholder({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{children}</p>
      </div>
      {action}
    </div>
  )
}

/** First-run state of the Command Center: nothing exists yet, so say how it gets filled. */
function EmptyFactory() {
  const { settings, pending, clients } = useStore()
  const go = (href: string) => useStore.getState()._router?.push(href)
  const toReview = pending.businesses.length + pending.entities.length + pending.relationships.length + pending.knowledge.length
  return (
    <Card className="mb-4">
      <CardContent className="flex flex-col gap-3 p-5 md:flex-row md:items-center">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-primary" />No businesses yet</h2>
          <p className="max-w-[70ch] text-[12.5px] leading-relaxed text-muted-foreground">
            The factory starts empty on purpose. Add your businesses, costs and relationships yourself in setup, or connect an AI client to interview you and propose them. Nothing an AI creates counts until you accept it.{clients.some((c) => c.lastSeenAt) ? "" : " No AI client is connected yet."}
            {toReview ? ` ${toReview} record${toReview === 1 ? ' is' : 's are'} waiting for your review.` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {toReview > 0 && <Button size="sm" onClick={() => go('/onboarding?step=review')}><Inbox />Review {toReview}</Button>}
          <Button size="sm" variant={toReview ? 'outline' : 'default'} onClick={() => go('/onboarding')}><Plug />{settings.onboardedAt ? "Add them in setup" : "Start setup"}</Button>
          {!clients.some((c) => c.lastSeenAt) && <Button size="sm" variant="ghost" onClick={() => go("/ai-control")}>Connect an AI client</Button>}
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * The single place the Command Center explains missing billing sources. Every revenue-derived figure
 * (revenue, profit, growth, paying customers, revenue per founder hour) depends on the same fix, so it
 * is stated once here instead of on every metric, chart and attention row.
 */
function FinancialConnectionsNotice({ missing, sources }: { missing: Business[]; sources: number }) {
  const nav = useStore((s) => s.nav)
  if (!missing.length) return null
  const names = missing.slice(0, 3).map((b) => b.name).join(', ') + (missing.length > 3 ? ` and ${missing.length - 3} more` : '')
  return (
    <div role="status" className="mb-4 flex items-center gap-3 rounded-lg border border-dashed border-border-strong bg-card px-3.5 py-2.5">
      <Plug className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-[12.5px] leading-snug">
        <span className="font-medium">Revenue is unverified for {missing.length} of {sources} commercial business{sources === 1 ? '' : 'es'}.</span>{' '}
        <span className="text-muted-foreground"><span className="hidden sm:inline">No billing source is connected for {names}, so revenue, profit, growth and paying customers show as Unverified, never as zero.</span><span className="sm:hidden">Shown as Unverified, never as zero.</span></span>
      </p>
      <Button variant="outline" size="xs" className="shrink-0" onClick={() => nav('integrations')}>Connect billing<ArrowRight /></Button>
    </div>
  )
}

/** A compact figure for the operations strip. Same basis badges as Stat, half the height. */
function Metric({ label, value, sub, basis, tone, onClick }: { label: string; value: React.ReactNode; sub?: React.ReactNode; basis?: Basis; tone?: 'success' | 'danger' | 'warning'; onClick?: () => void }) {
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp onClick={onClick} className={cn('flex min-w-0 flex-col gap-1 bg-card px-3 py-2.5 text-left', basis === 'sim' && 'sim-hatch', onClick && 'hover:bg-subtle focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring')}>
      <span className="label-caps truncate">{label}</span>
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn('num text-[17px] font-semibold leading-none tracking-tight', value === '—' && 'text-muted-foreground', tone === 'success' && 'text-success', tone === 'danger' && 'text-danger', tone === 'warning' && 'text-warning')}>{value}</span>
        {basis && <BasisBadge basis={basis} />}
      </span>
      {sub && <span className="truncate text-[11px] text-muted-foreground">{sub}</span>}
    </Comp>
  )
}

/** Profit for one business: simulated, verified, internal value or unknown. Shared by both business tables. */
function ProfitCell({ b, sim }: { b: Business; sim: boolean }) {
  const cost = bizCost(b)
  if (b.kind === 'internal') return <span className="text-muted-foreground">{b.internalSavingsHrs != null ? `${b.internalSavingsHrs} h saved / mo` : 'Internal value'}</span>
  if (sim && isCommercial(b) && cost !== null) {
    // The simulated scenario grows costs 1.25x; colour the same signed amount that is shown.
    const profit = simMrr(b) - Math.round(cost * 1.25)
    return <span className={cn('num font-mono', profit >= 0 ? 'text-success' : 'text-danger')}>{usd(profit)}</span>
  }
  // A connected source without a recorded MRR is unknown revenue, not zero.
  if (b.revenueConnected && b.mrr != null && cost !== null) return <span className="num font-mono">{usd(b.mrr - cost)}</span>
  return <span className="text-muted-foreground">—</span>
}

/** Scannable portfolio list: a compact table from md up, stacked rows on a phone. */
function PortfolioSummary({ rows, sim }: { rows: Business[]; sim: boolean }) {
  const nav = useStore((s) => s.nav)
  return (
    <>
      <div className="hidden md:block">
        <DataTable label="Portfolio businesses" data={rows} onRowClick={(b) => nav('business', b.id)} columns={[
            { key: 'name', header: 'Business', className: 'py-1.5', render: (_, b) => <button className="flex max-w-[260px] items-center gap-2 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-ring" onClick={(e) => { e.stopPropagation(); nav('business', b.id) }}><BizMark biz={b} size={20} /><span className="min-w-0"><span className="flex items-center gap-1.5 font-medium">{b.name}{b.kind === 'managed' && <Badge variant="warning">Managed</Badge>}{b.simulated && <Badge variant="sim">Sim</Badge>}</span><span className="block truncate text-[11px] text-muted-foreground">{b.tagline}</span></span></button> },
            { key: 'stage', header: 'Stage', className: 'py-1.5', render: (_, b) => <StageBadge stage={b.stage} /> },
            { key: 'health', header: 'Health', className: 'py-1.5', render: (_, b) => <HealthDot health={b.health} /> },
            { key: 'mrr', header: 'MRR', className: 'py-1.5 text-right', render: (_, b) => <RevenueCell b={b} /> },
            { key: 'cost', header: 'Op. cost', className: 'num py-1.5 text-right font-mono', render: (_, b) => { const cost = bizCost(b); return cost === null ? <span className="text-muted-foreground">—</span> : usd(cost) } },
            { key: 'profit', header: 'Profit', className: 'py-1.5 text-right', render: (_, b) => <ProfitCell b={b} sim={sim} /> },
            { key: 'customers', header: 'Customers', className: 'py-1.5 text-right', render: (_, b) => <RevenueCell b={b} kind="customers" /> },
            { key: 'founderHours', header: 'Founder h/wk', className: 'num py-1.5 text-right font-mono', render: (_, b) => b.founderHours ?? <span className="text-muted-foreground">—</span> },
            { key: 'autonomy', header: 'Autonomy', className: 'py-1.5', render: (_, b) => <AutonomyBadge level={b.autonomy} /> },
          ]} />
      </div>
      <ul className="md:hidden">
        {rows.map((b) => {
          const cost = bizCost(b)
          return (
            <li key={b.id} className="border-b border-border last:border-0">
              <button onClick={() => nav('business', b.id)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                <BizMark biz={b} size={24} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-medium">{b.name}{b.simulated && <Badge variant="sim">Sim</Badge>}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted-foreground"><StageBadge stage={b.stage} /><HealthDot health={b.health} /></span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1 text-[11.5px]">
                  <RevenueCell b={b} />
                  <span className="num font-mono text-muted-foreground">{cost === null ? 'Costs unrecorded' : `${usd(cost)} / mo`}</span>
                </span>
                <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

const ATTENTION_PREVIEW = 5

export function CommandCenter() {
  const { scenario, set, nav, businesses, scope, settings, clients } = useStore()
  const demo = settings.mode === 'demo'
  const today = useToday()
  const scoped = useScoped()
  const ops = scoped.filter(isOperating)
  const sim = scenario === 'sim' && demo
  const t = totals(ops, sim ? 'sim' : 'actual', scope === 'all')
  const data = series(ops, sim ? 'sim' : 'actual')
  const history = hasHistory()
  const missingBilling = ops.filter((b) => isCommercial(b) && !b.revenueConnected)
  // The billing blocker is shown once, in the financial notice above, not again as an attention row.
  const attention = useAttention().filter((a) => (scope === 'all' || !a.biz || a.biz === scope) && !(a.id === 'stripe' && missingBilling.length))
  const [showAllAttention, setShowAllAttention] = React.useState(false)
  const visibleAttention = showAllAttention ? attention : attention.slice(0, ATTENTION_PREVIEW)
  const brief = useBriefing()
  const revBasis = sim ? 'sim' : t.mrr === null ? 'unknown' : 'actual'
  const recordedBases = [...ops.filter((b) => b.costs).map((b) => b.costsBasis ?? 'estimate'), ...(scope === 'all' ? useStore.getState().sharedCosts.map((c) => c.basis) : [])]
  const costBasis = sim ? 'sim' : demo ? 'estimate' : recordedBases.length && recordedBases.every((x) => x === 'actual') ? 'actual' : recordedBases.length ? 'estimate' : undefined
  const auto = autonomyScore()
  const active = scoped.filter((b) => STAGE_PHASE[b.stage] === 'grow').length
  const inDev = scoped.filter((b) => STAGE_PHASE[b.stage] === 'build').length
  const awaiting = scoped.filter((b) => STAGE_PHASE[b.stage] === 'create').length
  const commercial = t.sources > 0
  const revenueKnown = t.mrr !== null
  const [sort, setSort] = React.useState<'name' | 'cost' | 'hours'>('name')
  const rows = [...scoped].sort((a, b) => (sort === 'cost' ? (bizCost(b) ?? -1) - (bizCost(a) ?? -1) : sort === 'hours' ? (b.founderHours ?? -1) - (a.founderHours ?? -1) : 0))
  const company = settings.companyName ? ` for ${settings.companyName}` : ''
  const costsSub = t.opex === null ? 'No costs recorded yet' : `${t.costsKnown} of ${ops.length} businesses have costs recorded`
  const lastSeen = clients.filter((c) => c.lastSeenAt).sort((a, b) => (b.lastSeenAt! > a.lastSeenAt! ? 1 : -1))[0]
  const hoursSaved = history && HISTORY.hoursSaved ? `${HISTORY.hoursSaved[5]} h/wk saved` : t.hoursSaved !== null ? `${t.hoursSaved} h/mo saved` : null
  const founderSub = t.founderHours === null ? 'Not recorded yet' : sim ? 'If autonomy targets hold' : hoursSaved ? `${hoursSaved}, not revenue` : 'As recorded per business'

  // Charts render only when they have data; the rest collapse into one-line placeholders below them.
  const showMoney = history || sim
  const showCustomers = sim
  const showFounder = history
  const charts = [showMoney, showCustomers, showFounder].filter(Boolean).length
  const pipeline: { label: string; value: number; go: () => void }[] = [
    { label: 'active', value: active, go: () => nav('businesses') },
    { label: 'in development', value: inDev, go: () => nav('startup-pipeline') },
    { label: 'awaiting validation', value: awaiting, go: () => nav('startup-pipeline') },
    { label: `experiment${brief.running === 1 ? '' : 's'} running`, value: brief.running, go: () => nav('growth') },
  ]
  return (
    <>
      <PageHeader title="Command" accent="Center" desc={`${today}. What changed, what needs you, and how each business is doing${company}.`}>
        {demo && <div className="lg:hidden"><Segmented ariaLabel="Data scenario" value={scenario} onChange={(v) => set({ scenario: v })} options={[{ value: 'actual', label: 'Actuals' }, { value: 'sim', label: <><FlaskConical />Simulated scenario</> }]} /></div>}
      </PageHeader>
      <ScenarioNote />
      {businesses.length === 0 && <EmptyFactory />}
      <FinancialConnectionsNotice missing={missingBilling} sources={t.sources} />

      <div className="grid items-start gap-4 xl:grid-cols-[1fr_1.15fr]">
        {brief.kind === 'demo' ? (
          <AIBrief title="Daily executive briefing" footer={<><Button variant="outline" size="xs" onClick={() => nav('executive-briefing')}>Read the full briefing<ArrowRight /></Button><span className="text-[11px] text-muted-foreground">Demo edition</span></>}>
            <p><b>Today.</b> {brief.priorities[0]} {brief.priorities[1]}</p>
            <p><b>Portfolio.</b> {brief.happened[0]}</p>
            <p className="hidden sm:block"><b>Agents.</b> {brief.agents[0]}</p>
            <p className="hidden sm:block"><b>Money.</b> {brief.financial[0]}</p>
          </AIBrief>
        ) : brief.kind === 'ai' && brief.doc ? (
          <AIBrief title="Daily executive briefing" footer={<><Button variant="outline" size="xs" onClick={() => nav('executive-briefing')}>Read the full briefing<ArrowRight /></Button><span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">{brief.doc.date}<SourceBadge source={brief.doc.source} runId={brief.doc.sourceRunId} /></span></>}>
            <p className="font-medium">{brief.doc.title}</p>
            <p><InlineMarkdown>{brief.doc.summary}</InlineMarkdown></p>
          </AIBrief>
        ) : (
          // With no briefing yet, phones lead with the attention list instead of an empty card.
          <Card className="order-last xl:order-none">
            <CardHeader><CardTitle><Sparkles />Daily executive briefing</CardTitle></CardHeader>
            <ChartPlaceholder title="No briefing yet" action={<Button variant="outline" size="xs" className="self-start sm:self-center" onClick={() => nav('settings-automation')}>Set up the briefing routine</Button>}>
              Your AI client writes it when it runs the “Daily executive briefing” routine and saves it through the MCP.{lastSeen ? '' : ' No AI client has connected yet.'}
            </ChartPlaceholder>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle><Zap />What Needs My Attention</CardTitle><span className="text-[11.5px] text-muted-foreground">{attention.length} item{attention.length === 1 ? '' : 's'}. Routine work is handled by policy.</span></CardHeader>
          <div>
            {attention.length === 0 && <div className="p-3.5"><Empty title="Nothing needs you right now">Approvals, review requests, blockers and risks appear here as AI clients and routines create them.</Empty></div>}
            {visibleAttention.map((a, i) => (
              <div key={a.id} className="flex items-start gap-3 border-b border-border px-3.5 py-2 last:border-0">
                <span className="num mt-0.5 w-4 shrink-0 font-mono text-[11px] text-muted-foreground">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><Badge variant={TYPE_VARIANT[a.type]}>{a.type}</Badge><span className="text-[12.5px] font-medium">{a.title}</span></div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{a.why}</p>
                  <Button variant="outline" size="xs" className="mt-1.5 sm:hidden" onClick={a.go}>{a.cta}<ArrowRight /></Button>
                </div>
                <Button variant="outline" size="xs" className="hidden sm:inline-flex" onClick={a.go}>{a.cta}<ArrowRight /></Button>
              </div>
            ))}
            {attention.length > ATTENTION_PREVIEW && (
              <button aria-expanded={showAllAttention} onClick={() => setShowAllAttention((v) => !v)} className="w-full border-t border-border px-3.5 py-2 text-left text-xs text-primary hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                {showAllAttention ? 'Show fewer' : `Show ${attention.length - ATTENTION_PREVIEW} more`}
              </button>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader className="flex-wrap gap-y-2">
          <CardTitle>Portfolio</CardTitle>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
            {pipeline.map((p) => <button key={p.label} onClick={p.go} className="rounded-sm hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"><span className="num font-mono font-medium text-foreground">{p.value}</span> {p.label}</button>)}
            {rows.length > 1 && <Select ariaLabel="Sort businesses" value={sort} onChange={setSort} className="h-7 text-xs" options={[{ value: 'name', label: 'Sort: portfolio order' }, { value: 'cost', label: 'Sort: operating cost' }, { value: 'hours', label: 'Sort: founder hours' }]} />}
          </span>
        </CardHeader>
        <div className={cn('grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-3', revenueKnown || sim ? 'lg:grid-cols-8' : 'lg:grid-cols-6')}>
          <Metric label="Revenue (MRR)" value={usd(t.mrr)} basis={commercial || sim ? revBasis : undefined} sub={sim ? 'Base case, six months out' : !commercial ? 'No commercial businesses' : revenueKnown ? (t.revPerHour === null ? 'Verified' : `${usd(t.revPerHour)} per founder hour`) : `${t.connected} of ${t.sources} sources connected`} />
          {(revenueKnown || sim) && <Metric label="Operating profit" value={usd(t.profit)} basis={revBasis} tone={t.profit !== null ? (t.profit >= 0 ? 'success' : 'danger') : undefined} sub={t.profit === null ? 'Needs recorded costs' : 'Revenue less expenses'} />}
          {(revenueKnown || sim) && <Metric label="Paying customers" value={num(t.customers)} basis={revBasis} sub={sim ? 'Base case, six months out' : 'From billing'} />}
          <Metric label="Operating expenses" value={usd(t.opex)} basis={t.opex === null ? undefined : costBasis} sub={t.opex === null ? 'No costs recorded yet' : 'Per month, incl. shared'} />
          <Metric label="Metered AI spend" value={usd(t.ai)} basis={t.ai === null ? undefined : costBasis} sub={t.ai === null ? 'No AI costs recorded' : 'Product APIs only'} />
          <Metric label="Founder hours / wk" value={t.founderHours ?? '—'} basis={t.founderHours === null ? undefined : sim ? 'sim' : demo ? 'sample' : 'estimate'} sub={founderSub} />
          <Metric label="Portfolio autonomy" value={auto ? `${auto.score}%` : '—'} basis={auto ? (demo ? 'sample' : 'actual') : undefined} sub={auto ? `${auto.autonomous} of ${auto.autonomous + auto.human} tasks unassisted` : 'Measured once routines run'} onClick={() => nav('settings-automation')} />
          <Metric label="Decisions waiting" value={brief.decisions.length} tone={brief.decisions.length ? 'warning' : undefined} sub="In the Approval Center" onClick={() => nav('approvals')} />
        </div>
        {rows.length ? <PortfolioSummary rows={rows} sim={sim} /> : <div className="p-3.5"><Empty title="No businesses yet">Businesses appear here after you accept them. An AI client proposes them during setup, or you add one under Startup Pipeline.</Empty></div>}
      </Card>
      {scope !== 'all' && <p className="mt-2 text-xs text-muted-foreground">Filtered to one business. <button className="text-primary hover:underline" onClick={() => set({ scope: 'all' })}>Show all {businesses.length}</button></p>}
      <p className="mt-2 text-[11.5px] text-muted-foreground">{costsSub}.</p>

      <h2 className="label-caps mb-2 mt-6">Trends</h2>
      {charts > 0 && (
        <div className={cn('grid gap-4', charts > 1 && 'lg:grid-cols-2', charts > 2 && '2xl:grid-cols-3')}>
          {showMoney && (
            <Card>
              <CardHeader><CardTitle>Revenue, expenses and profit</CardTitle><Legend items={[{ label: 'Expenses (est.)', color: 'var(--chart-6)' }, ...(sim ? [{ label: 'Sim. revenue', color: 'var(--sim)', dashed: true }, { label: 'Sim. profit', color: 'var(--chart-2)', dashed: true }] : [])]} /></CardHeader>
              <CardContent>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                      <CartesianGrid {...GRID} /><XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} tickFormatter={(v) => (Math.abs(v) >= 1000 ? `$${v / 1000}k` : `$${v}`)} />
                      <RTooltip content={<ChartTip fmt={(v) => usd(v)} />} cursor={{ stroke: 'var(--border-strong)' }} />
                      <Bar dataKey="expenses" name="Expenses (est.)" fill="var(--chart-6)" radius={[2, 2, 0, 0]} barSize={14} isAnimationActive={false} />
                      {sim && <ReferenceLine x={data[5]?.month} stroke="var(--border-strong)" strokeDasharray="3 3" label={{ value: 'Today', position: 'insideTopRight', fontSize: 10, fill: 'var(--muted-foreground)' }} />}
                      {sim && <Line dataKey="simExpenses" name="Sim. expenses" stroke="var(--chart-6)" strokeDasharray="4 3" dot={false} strokeWidth={1.5} isAnimationActive={false} />}
                      {sim && <Line dataKey="simRevenue" name="Sim. revenue" stroke="var(--sim)" strokeDasharray="4 3" dot={{ r: 2 }} strokeWidth={2} isAnimationActive={false} />}
                      {sim && <Line dataKey="simProfit" name="Sim. profit" stroke="var(--chart-2)" strokeDasharray="4 3" dot={false} strokeWidth={1.5} isAnimationActive={false} />}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                {!sim && <p className="mt-2 text-[11.5px] text-muted-foreground">No revenue line is drawn. Revenue is unverified until a billing source is connected.</p>}
              </CardContent>
            </Card>
          )}
          {showCustomers && (
            <Card>
              <CardHeader><CardTitle>Paying customers</CardTitle><BasisBadge basis={revBasis} /></CardHeader>
              <CardContent>
                <div className="h-52"><ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
                    <CartesianGrid {...GRID} /><XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} allowDecimals={false} />
                    <RTooltip content={<ChartTip />} cursor={{ stroke: 'var(--border-strong)' }} />
                    <ReferenceLine x={data[5]?.month} stroke="var(--border-strong)" strokeDasharray="3 3" />
                    <Area dataKey="simCustomers" name="Sim. customers" stroke="var(--sim)" strokeDasharray="4 3" fill="var(--sim)" fillOpacity={0.1} strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                  </ComposedChart></ResponsiveContainer></div>
              </CardContent>
            </Card>
          )}
          {showFounder && (
            <Card className={cn(charts === 3 && 'lg:col-span-2 2xl:col-span-1')}>
              <CardHeader><CardTitle>Founder involvement</CardTitle><Legend items={[{ label: 'Founder hours / wk', color: 'var(--chart-1)' }, { label: 'Hours saved / wk', color: 'var(--chart-5)' }]} /></CardHeader>
              <CardContent>
                <div className="h-52"><ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
                    <CartesianGrid {...GRID} /><XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} />
                    <RTooltip content={<ChartTip fmt={(v) => `${v} h`} />} cursor={{ stroke: 'var(--border-strong)' }} />
                    <Area dataKey="founderHours" name="Founder hours / wk" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.12} strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                    <Line dataKey="hoursSaved" name="Hours saved / wk" stroke="var(--chart-5)" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                    {sim && <Line dataKey="simHours" name="Sim. founder hours" stroke="var(--chart-1)" strokeDasharray="4 3" dot={false} strokeWidth={1.5} isAnimationActive={false} />}
                  </ComposedChart></ResponsiveContainer></div>
                <p className="mt-2 text-[11.5px] text-muted-foreground">{demo ? 'Demo time log.' : 'Recorded time log.'} Hours saved are internal savings and never added to revenue.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
      {charts < 3 && (
        <Card className={cn(charts > 0 && 'mt-4')}>
          <div className="divide-y divide-border">
            {!showMoney && <ChartPlaceholder title="Revenue, expenses and profit: no monthly history yet">Expenses appear once costs are recorded, by you or by an AI client’s cost routine. Revenue appears only from a connected billing source.</ChartPlaceholder>}
            {!showCustomers && <ChartPlaceholder title="Paying customers: no verified history">{commercial ? 'Appears once a billing source is connected. Sign-ups and traffic are tracked under Growth and are not counted as customers.' : 'Appears once a commercial business has a connected billing source.'}</ChartPlaceholder>}
            {!showFounder && <ChartPlaceholder title="Founder involvement: no time log yet">Founder hours appear once they are recorded per business. Hours saved by automation are internal savings and never added to revenue.</ChartPlaceholder>}
          </div>
        </Card>
      )}
    </>
  )
}

export function RevenueCell({ b, kind = 'mrr' }: { b: Business; kind?: 'mrr' | 'customers' }) {
  const scenario = useStore((s) => s.scenario)
  const demo = useDemo()
  if (b.kind === 'internal') return <span className="text-muted-foreground">Not commercial</span>
  if (b.kind === 'managed') return <span className="text-muted-foreground" title="Managed for its owner. Not counted in company totals.">Owner’s books</span>
  if (b.kind !== 'owned') return <span className="text-muted-foreground">—</span>
  if (scenario === 'sim' && demo && isCommercial(b)) return <span className="inline-flex items-center gap-1.5"><span className="num font-mono text-sim">{kind === 'mrr' ? usd(simMrr(b)) : simCustomers(b)}</span><Badge variant="sim">Sim</Badge></span>
  if (!b.revenueConnected) return <BasisBadge basis="unknown" />
  return <span className="num font-mono">{kind === 'mrr' ? usd(b.mrr) : num(b.customers)}</span>
}

export function BusinessTable({ rows }: { rows: Business[] }) {
  const { nav, scenario } = useStore()
  const demo = useDemo()
  const sim = scenario === 'sim' && demo
  return (
    <DataTable label="Businesses" data={rows} onRowClick={(b) => nav('business', b.id)} columns={[
      { key: 'name', header: 'Business', render: (_, b) => <div className="flex items-center gap-2.5"><BizMark biz={b} size={24} /><div className="min-w-0"><div className="flex items-center gap-1.5 font-medium">{b.name}{b.simulated && <Badge variant="sim">Sim</Badge>}</div><div className="truncate text-[11.5px] text-muted-foreground">{b.tagline}</div></div></div> },
      { key: 'stage', header: 'Lifecycle stage', render: (_, b) => <StageBadge stage={b.stage} /> },
      { key: 'mrr', header: 'MRR', className: 'text-right', render: (_, b) => <RevenueCell b={b} /> },
      { key: 'cost', header: 'Operating cost', className: 'num text-right font-mono', render: (_, b) => { const cost = bizCost(b); return cost === null ? <span className="text-muted-foreground">Not recorded</span> : usd(cost) } },
      { key: 'profit', header: 'Profit', className: 'text-right', render: (_, b) => <ProfitCell b={b} sim={sim} /> },
      { key: 'growth', header: 'Growth', className: 'text-muted-foreground', render: (_, b) => b.kind === 'internal' ? 'Internal value' : 'No verified base' },
      { key: 'customers', header: 'Customers', className: 'text-right', render: (_, b) => <RevenueCell b={b} kind="customers" /> },
      { key: 'health', header: 'Health', render: (_, b) => <HealthDot health={b.health} /> },
      { key: 'autonomy', header: 'Autonomy', render: (_, b) => <AutonomyBadge level={b.autonomy} /> },
    ]} />
  )
}

export function ExecutiveBriefing() {
  const b = useBriefing()
  const { nav, set, businesses } = useStore()
  const today = useToday()
  const rg = businesses.find((x) => x.id === 'leakwatch')
  const sections: [string, string[]][] = [['What happened across the portfolio', b.happened], ['What AI agents accomplished', b.agents], ['What changed financially', b.financial], ['Which businesses need attention', b.attention], ['What to prioritize today', b.priorities]]
  return (
    <>
      <PageHeader title="Executive" accent="Briefing" desc={b.kind === 'ai' && b.doc ? `Saved ${b.doc.date} by your AI client through the Factory MCP.` : b.kind === 'demo' ? `${today} · demo edition. Written from the demo company’s data.` : `${today}. Written by your AI client when it runs the daily briefing routine.`}>
        {b.kind !== 'none' && <Badge variant="outline">AI-generated</Badge>}
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardContent className="space-y-5 p-5">
            {b.kind === 'none' && <NoData title="No briefing yet" action={<Button variant="outline" size="xs" onClick={() => nav('settings-automation')}>Set up the briefing routine</Button>}>Adopt the “Daily executive briefing” routine, assign it to an AI client and paste its prompt into a scheduled task there. The client reads factory data through the MCP and saves the briefing here.</NoData>}
            {b.kind === 'ai' && b.doc && (
              <section className="space-y-2">
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold">{b.doc.title}</h2><SourceBadge source={b.doc.source} runId={b.doc.sourceRunId} /></div>
                <p className="text-[13px] font-medium leading-relaxed"><InlineMarkdown>{b.doc.summary}</InlineMarkdown></p>
                <Markdown className="max-w-[72ch] text-[13px] leading-relaxed">{b.doc.body}</Markdown>
              </section>
            )}
            {b.kind === 'demo' && rg?.kind === 'owned' && (
              <div className="sim-hatch rounded-md border border-sim/40 p-3 text-[12.5px] leading-relaxed">
                <div className="mb-1 flex items-center gap-2 font-semibold"><Badge variant="sim">Simulated</Badge>Leakwatch: from idea to operating business</div>
                Research found it Monday. A $50 experiment met its criteria. Launch Factory shipped it and connected Mergeboat, Postpuffin, Echofinch and Tackpin. Two acquisition experiments are running and shared agents are monitoring. <b>Paying customers: 0.</b> It is launched, not validated commercially. Recommended next actions: take the four booked calls yourself, hold the budget at $250, and review on day 30 against one question: did anyone pay?
              </div>
            )}
            {b.kind === 'demo' && sections.map(([title, items], i) => (
              <section key={title}>
                <h2 className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold"><span className="num font-mono text-[11px] font-normal text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>{title}</h2>
                <div className="max-w-[72ch] pl-6 text-[13px] leading-relaxed"><BriefList items={items} /></div>
              </section>
            ))}
            <section>
              <h2 className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold"><span className="num font-mono text-[11px] font-normal text-muted-foreground">{b.kind === 'demo' ? '06' : '—'}</span>Decisions awaiting approval</h2>
              <div className="pl-6">
                {b.decisions.length === 0 ? <p className="text-[13px] text-muted-foreground">None right now.</p> : (
                  <div className="overflow-hidden rounded-md border border-border">
                    {b.decisions.map((a) => (
                      <button key={a.id} onClick={() => { set({ focusApprovalId: a.id }); nav('approvals') }} className="flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left text-[12.5px] last:border-0 hover:bg-subtle">
                        <Badge variant={a.priority === 'high' ? 'primary' : 'default'}>{a.priority}</Badge><span className="min-w-0 flex-1 truncate font-medium">{a.title}</span><span className="num font-mono text-muted-foreground">{usd(a.cost)}</span><ArrowRight className="size-3.5 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card><CardHeader><CardTitle>How this briefing is made</CardTitle></CardHeader><CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
            <p>The “Daily executive briefing” routine runs as a scheduled task in your AI client, on your plan. The factory never calls a model.</p>
            <p>The client reads finance, growth, engineering and approval data through the MCP and checks founder preferences in the knowledge base first, then saves the briefing with <code className="font-mono">save_knowledge</code>.</p>
            <Button variant="outline" size="xs" onClick={() => nav('settings-automation')}>Open routines</Button>
          </CardContent></Card>
          {b.kind === 'demo' && <Card><CardHeader><CardTitle>Yesterday’s edition</CardTitle></CardHeader><CardContent className="text-xs leading-relaxed text-muted-foreground">Weekly AI visibility analysis completed. Mergeboat outreach list built. No financial change. One decision carried over (Leakwatch validation).</CardContent></Card>}
        </div>
      </div>
    </>
  )
}

export function Approvals() {
  const { approvals: serverApprovals, approvalOverrides, decideApproval, decideApprovals, focusApprovalId, set, policies, updatePolicy, agents, updateAgent, audit, emergencyStop, toggleEmergency, scope, businesses } = useStore()
  const isAdmin = useIsAdmin()
  // Decisions show at once; the server's answer replaces them (see src/lib/approval-inbox.ts).
  const approvals = React.useMemo(() => withOverrides(serverApprovals, approvalOverrides), [serverApprovals, approvalOverrides])
  const names = React.useMemo<InboxNames>(() => {
    const biz = new Map(businesses.map((b) => [b.id, b.name]))
    const agent = new Map(agents.map((a) => [a.id, a.role]))
    return { biz: (id) => biz.get(id) ?? (id === 'portfolio' ? 'Portfolio' : id), agent: (id) => agent.get(id) ?? id }
  }, [businesses, agents])
  const [query, setQueryState] = React.useState<InboxQuery>(DEFAULT_QUERY)
  const setQuery = (p: Partial<InboxQuery>) => setQueryState((q) => ({ ...q, ...p }))
  // Filters live in the URL, so a filtered inbox can be bookmarked, shared or restored with Back.
  const [urlLoaded, setUrlLoaded] = React.useState(false)
  React.useEffect(() => {
    if (!urlLoaded) return
    const params = queryToParams(query, new URLSearchParams(window.location.search)).toString()
    const url = `${window.location.pathname}${params ? `?${params}` : ''}${window.location.hash}`
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, '', url)
  }, [query, urlLoaded])
  React.useEffect(() => { setQueryState(queryFromParams(new URLSearchParams(window.location.search))); setUrlLoaded(true) }, []) // eslint-disable-line react-hooks/set-state-in-effect -- the URL is only readable after hydration
  const scoped = React.useMemo(() => approvals.filter((a) => scope === 'all' || a.biz === scope || a.biz === 'portfolio'), [approvals, scope])
  const list = React.useMemo(() => inboxList(scoped, query, names), [scoped, query, names])
  const facets = React.useMemo(() => inboxFacets(scoped, query.view), [scoped, query.view])
  const inView = query.view === 'all' ? scoped.length : query.view === 'pending' ? scoped.filter(isPending).length : scoped.filter((a) => !isPending(a)).length
  const [selId, setSelId] = React.useState<string | null>(focusApprovalId)
  // Ticks so each request's age stays current while the page is open.
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  React.useEffect(() => { if (focusApprovalId) { setSelId(focusApprovalId); setQuery({ view: approvals.find((a) => a.id === focusApprovalId)?.status === 'pending' ? 'pending' : 'decided' }) } }, [focusApprovalId]) // eslint-disable-line
  const sel = list.find((a) => a.id === selId) ?? (selId && selId === focusApprovalId ? approvals.find((a) => a.id === selId) : undefined) ?? list[0]
  const [checked, setChecked] = React.useState<string[]>([])
  const picked = pruneSelection(checked, list)
  const summary = selectionSummary(list, picked)
  const selectable = list.filter(isPending)
  const allPicked = selectable.length > 0 && picked.length === selectable.length
  const toggle = (id: string) => setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...pruneSelection(c, list), id]))
  const [confirmState, setConfirm] = React.useState<BulkStatus | null>(null)
  const confirm = picked.length ? confirmState : null
  const [modCost, setModCost] = React.useState('')
  const [mode, setMode] = React.useState<null | 'modify' | 'info'>(null)
  const [noteText, setNoteText] = React.useState('')
  const requestedBudget = sel ? requestedMonthlyBudget(sel) : null
  React.useEffect(() => { setMode(null); setModCost(sel ? String(requestedBudget ?? sel.cost) : ''); setNoteText('') }, [sel?.id]) // eslint-disable-line
  const handled = policies.reduce((s, p) => s + p.handled, 0)
  const demo = useDemo()
  const pendingCount = approvals.filter((a) => a.status === 'pending').length
  // The next request is already loaded with the inbox, so the page moves to it before the server answers.
  const upNext = sel && isPending(sel) ? list.find((a) => a.id === nextAfterDecision(list, sel.id, [sel.id])) : undefined
  const decide = (status: Approval['status'], note?: string, amount?: number) => {
    if (!sel) return
    const id = sel.id
    const leaves = query.view === 'pending' || (query.view === 'decided' && status === 'pending')
    if (leaves) setSelId(nextAfterDecision(list, id, [id]))
    set({ focusApprovalId: null })
    setChecked((c) => c.filter((x) => x !== id))
    void decideApproval(id, status, note, amount)
  }
  const decideBulk = (status: BulkStatus) => {
    const ids = picked
    if (!ids.length) return
    if (sel && ids.includes(sel.id) && query.view === 'pending') setSelId(nextAfterDecision(list, sel.id, ids))
    setChecked([])
    setConfirm(null)
    void decideApprovals(ids, status)
  }
  const searchRef = React.useRef<HTMLInputElement>(null)
  const [tab, setTab] = React.useState('inbox')
  // Keyboard: / search, j and k (or the arrow keys) move, x selects, Escape clears the selection.
  React.useEffect(() => {
    if (tab !== 'inbox') return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.metaKey || e.ctrlKey || e.altKey || el?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="listbox"]')) return
      const at = sel ? list.findIndex((a) => a.id === sel.id) : -1
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus() }
      else if ((e.key === 'j' || e.key === 'ArrowDown') && list.length) { e.preventDefault(); setSelId(list[Math.min(list.length - 1, at + 1)].id) }
      else if ((e.key === 'k' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); setSelId(list[Math.max(0, at - 1)].id) }
      else if (e.key === 'x' && sel && isPending(sel) && isAdmin) { e.preventDefault(); toggle(sel.id) }
      else if (e.key === 'Escape' && checked.length) setChecked([])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  React.useEffect(() => { document.getElementById(sel ? `approval-row-${sel.id}` : '')?.scrollIntoView({ block: 'nearest' }) }, [sel?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const filters = activeFilterCount(query)
  const bizOptions = [{ value: 'all', label: 'All businesses' }, ...[...facets.biz.entries()].sort((a, b) => names.biz!(a[0]).localeCompare(names.biz!(b[0]))).map(([id, n]) => ({ value: id, label: `${names.biz!(id)} (${n})` }))]
  if (query.biz !== 'all' && !facets.biz.has(query.biz)) bizOptions.push({ value: query.biz, label: `${names.biz!(query.biz)} (0)` })
  const typeOptions = [{ value: 'all', label: 'All types' }, ...[...facets.type.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([t, n]) => ({ value: t, label: `${t} (${n})` }))]
  if (query.type !== 'all' && !facets.type.has(query.type)) typeOptions.push({ value: query.type, label: `${query.type} (0)` })
  const makeRoutine = () => {
    if (!sel) return
    useStore.getState().addPolicy({ name: `Auto-approve: ${sel.type.toLowerCase()} up to ${usd(Math.max(sel.cost, 10))}`, rule: `Created from “${sel.title}”. Applies to ${sel.biz === 'portfolio' ? 'all businesses' : sel.biz} when cost is at or under the limit.`, limit: Math.max(sel.cost, 10), unit: '$', enabled: true })
  }
  const BULK_LABEL: Record<BulkStatus, string> = { approved: 'Approve', rejected: 'Reject', deferred: 'Defer' }
  return (
    <>
      <PageHeader title="Approval" accent="Center" desc="Strategic decisions and actions that need your authorization. Routine work is delegated by policy so this inbox stays short.">
        {isAdmin && <Button variant={emergencyStop ? 'destructive' : 'destructive-outline'} size="sm" onClick={toggleEmergency}><OctagonX />{emergencyStop ? 'Release emergency stop' : 'Emergency stop'}</Button>}
      </PageHeader>
      <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
        <Stat label="Waiting for you" value={pendingCount} tone={pendingCount ? 'warning' : undefined} sub="Meaningful decisions only" />
        <Stat label="Handled by policy" value={handled} basis={demo ? 'sample' : undefined} sub="This month, without interrupting you" />
        <Stat label="Approval load" value={handled + pendingCount ? `${Math.round((pendingCount / (handled + pendingCount)) * 100)}%` : '—'} sub={handled + pendingCount ? 'Share of decisions that reach you' : 'No decisions yet'} />
        <Stat label="Cost if all approved" value={usd(approvals.filter((a) => a.status === 'pending').reduce((s, a) => s + a.cost, 0))} sub="Across pending requests" />
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList><TabsTrigger value="inbox">Inbox</TabsTrigger><TabsTrigger value="policies">Approval policies</TabsTrigger><TabsTrigger value="limits">Spending limits and permissions</TabsTrigger><TabsTrigger value="audit">Audit trail</TabsTrigger></TabsList>
        <TabsContent value="inbox">
          <div className="grid gap-4 lg:grid-cols-[minmax(300px,420px)_1fr]">
            <Card className="self-start" data-testid="approval-inbox">
              <div className="space-y-2 border-b border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented ariaLabel="Show" value={query.view} onChange={(view) => setQuery({ view })} options={[{ value: 'pending', label: `Pending (${pendingCount})` }, { value: 'decided', label: 'Decided' }, { value: 'all', label: 'All' }]} />
                  <Select ariaLabel="Sort" className="ml-auto" value={query.sort} onChange={(sort) => setQuery({ sort })} options={(Object.keys(SORT_LABELS) as InboxSort[]).map((v) => ({ value: v, label: SORT_LABELS[v] }))} />
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input ref={searchRef} type="search" aria-label="Search approvals" placeholder="Search title, rationale, agent, business…  ( / )" className="h-8 pl-8 text-[12.5px]" value={query.q}
                    onChange={(e) => setQuery({ q: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') { setQuery({ q: '' }); e.currentTarget.blur() } }} />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Select ariaLabel="Business" value={query.biz} onChange={(biz) => setQuery({ biz })} options={bizOptions} />
                  <Select ariaLabel="Priority" value={query.priority} onChange={(priority) => setQuery({ priority })} options={[{ value: 'all', label: 'Any priority' }, ...(['high', 'medium', 'low'] as const).map((p) => ({ value: p, label: `${p[0].toUpperCase()}${p.slice(1)} (${facets.priority[p]})` }))]} />
                  <Select ariaLabel="Type" className="max-w-56" value={query.type} onChange={(type) => setQuery({ type })} options={typeOptions} />
                  <button type="button" role="switch" aria-checked={query.costly} onClick={() => setQuery({ costly: !query.costly })} className={cn('inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[12.5px]', query.costly ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-muted-foreground hover:text-foreground')}><DollarSign className="size-3.5" />Costs money</button>
                </div>
                <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
                  {isAdmin && selectable.length > 0 && <input type="checkbox" aria-label="Select all shown pending requests" className="size-3.5 accent-foreground" checked={allPicked} ref={(el) => { if (el) el.indeterminate = picked.length > 0 && !allPicked }} onChange={() => setChecked(allPicked ? [] : selectable.map((a) => a.id))} />}
                  <span data-testid="approval-count">{filters ? `${list.length} of ${inView} shown` : `${list.length} ${list.length === 1 ? 'request' : 'requests'}`}</span>
                  {filters > 0 && <button type="button" className="ml-auto inline-flex items-center gap-1 text-foreground hover:underline" onClick={() => setQuery({ biz: 'all', priority: 'all', type: 'all', q: '', costly: false })}><X className="size-3" />Clear filters</button>}
                </div>
              </div>
              {picked.length > 0 && isAdmin && (
                <div role="region" aria-label="Bulk actions" className="space-y-2 border-b border-border bg-subtle p-3 text-[12.5px]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="font-semibold">{summary.count} selected</b><span className="num font-mono text-muted-foreground">{usd(summary.cost)}</span>{summary.high > 0 && <Badge variant="primary">{summary.high} high</Badge>}<button type="button" className="ml-auto text-muted-foreground hover:text-foreground hover:underline" onClick={() => setChecked([])}>Clear selection</button></div>
                  {confirm ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-auto">{BULK_LABEL[confirm]} {summary.count} {summary.count === 1 ? 'request' : 'requests'}{confirm === 'approved' && summary.cost > 0 ? ` committing ${usd(summary.cost)}` : ''}?</span>
                      <Button size="sm" variant={confirm === 'approved' ? 'success' : confirm === 'rejected' ? 'destructive' : 'default'} onClick={() => decideBulk(confirm)}>Confirm</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="success" onClick={() => setConfirm('approved')}><CheckCheck />Approve {summary.count}</Button>
                      <Button size="sm" variant="destructive-outline" onClick={() => setConfirm('rejected')}><X />Reject {summary.count}</Button>
                      <Button size="sm" variant="outline" onClick={() => decideBulk('deferred')}><Clock />Defer {summary.count}</Button>
                    </div>
                  )}
                </div>
              )}
              {list.length === 0 && <div className="p-3.5">{filters ? <Empty title="No requests match">Try another search or <button type="button" className="underline" onClick={() => setQuery({ biz: 'all', priority: 'all', type: 'all', q: '', costly: false })}>clear the filters</button>.</Empty> : <Empty title={query.view === 'pending' ? 'Inbox zero' : 'No decisions yet'}>{query.view === 'pending' ? 'Agents are working inside existing policies.' : 'Decisions you make appear here and in the audit trail.'}</Empty>}</div>}
              <div role="list" aria-label="Approval requests" className="scroll-thin max-h-[70vh] overflow-y-auto">
                {list.map((a) => (
                  <div role="listitem" key={a.id} id={`approval-row-${a.id}`} data-testid="approval-row" className={cn('flex items-start gap-2.5 border-b border-border px-3 py-2.5 last:border-0 hover:bg-subtle', sel?.id === a.id && 'bg-muted hover:bg-muted', picked.includes(a.id) && 'bg-subtle')}>
                    {isAdmin && <input type="checkbox" aria-label={`Select ${a.title}`} disabled={!isPending(a)} className={cn('mt-1 size-3.5 shrink-0 accent-foreground', !isPending(a) && 'invisible')} checked={picked.includes(a.id)} onChange={() => toggle(a.id)} />}
                    <button type="button" aria-current={sel?.id === a.id ? 'true' : undefined} onClick={() => { setSelId(a.id); set({ focusApprovalId: null }) }} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
                      <div className="flex items-center gap-2"><Badge variant={a.priority === 'high' ? 'primary' : a.priority === 'medium' ? 'warning' : 'default'}>{a.priority}</Badge>{a.simulated && <Badge variant="sim">Sim</Badge>}<span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground" title={a.createdAt ? new Date(a.createdAt).toLocaleString() : undefined} suppressHydrationWarning><Clock className="size-3" />{relativeTime(a.createdAt, now) ?? a.age}</span></div>
                      <span data-testid="approval-title" className="text-[12.5px] font-medium leading-snug"><Highlight text={a.title} q={query.q} /></span>
                      <span className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground"><BizName id={a.biz} link={false} /><span className="num font-mono">{usd(a.cost)}</span></span>
                      {a.status !== 'pending' && <Badge variant={a.status === 'approved' || a.status === 'modified' ? 'success' : a.status === 'rejected' ? 'danger' : 'default'} className="self-start">{a.status.replace('-', ' ')}</Badge>}
                    </button>
                  </div>
                ))}
              </div>
              {list.length > 1 && <p className="hidden border-t border-border px-3 py-2 text-[11px] text-muted-foreground lg:block"><Kbd>/</Kbd> search · <Kbd>j</Kbd> <Kbd>k</Kbd> move{isAdmin ? <> · <Kbd>x</Kbd> select · <Kbd>Esc</Kbd> clear</> : null}</p>}
            </Card>
            {sel ? (
              <Card>
                <CardHeader className="items-start"><div className="min-w-0"><div className="label-caps mb-1">{sel.type}</div><h2 className="text-base font-semibold leading-snug">{sel.title}</h2></div>{sel.simulated && <Badge variant="sim">Simulated scenario</Badge>}</CardHeader>
                <CardContent className="space-y-4">
                  <DL rows={[['Requesting agent', <AgentChip id={sel.agentId} />], ['Affected business', <BizName id={sel.biz} />], ['Estimated cost', <span className="num font-mono font-medium">{usd(sel.cost, { cents: true })}</span>], ['Expected benefit', <InlineMarkdown key="benefit">{sel.benefit}</InlineMarkdown>]]} />
                  <div className="grid gap-4 md:grid-cols-2">
                    <section><h3 className="label-caps mb-1.5">Rationale</h3><Markdown className="text-[12.5px] leading-relaxed">{sel.rationale}</Markdown></section>
                    <section><h3 className="label-caps mb-1.5">Supporting evidence</h3><BriefList items={sel.evidence} /></section>
                    <section><h3 className="label-caps mb-1.5">Risks</h3><BriefList items={sel.risks} /></section>
                    <section><h3 className="label-caps mb-1.5">Alternatives</h3><BriefList items={sel.alternatives} /></section>
                  </div>
                  <div className="rounded-md border border-border bg-subtle p-3 text-[12.5px]"><span className="label-caps mr-2">If you do nothing</span><InlineMarkdown>{sel.noAction}</InlineMarkdown></div>
                  {sel.rollback && <div className="flex items-start gap-2 text-xs text-muted-foreground"><RotateCcw className="mt-0.5 size-3.5 shrink-0" /><span><b className="font-medium text-foreground">Rollback.</b> {sel.rollback}</span></div>}
                  {sel.note && <div className="text-xs text-muted-foreground">Your note: {sel.note}</div>}
                </CardContent>
                {sel.status === 'pending' ? (
                  <div className="border-t border-border p-3.5">
                    {mode === 'modify' && (
                      <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
                        e.preventDefault()
                        const amount = Number(modCost)
                        const decision = `${requestedBudget === null ? 'Approved cost' : 'Approved monthly budget'} ${usd(amount, { cents: true })}`
                        decide('modified', [decision, noteText.trim()].filter(Boolean).join('. '), amount)
                      }}>
                        <Field label={requestedBudget === null ? 'Approved cost ($)' : 'Monthly budget ($)'} htmlFor="mod-cost" className="w-36"><Input id="mod-cost" type="number" required min={0} step="any" value={modCost} onChange={(e) => setModCost(e.target.value)} /></Field>
                        <Field label="Condition or change" htmlFor="mod-note" className="min-w-48 flex-1"><Input id="mod-note" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="For example: pilot with 10 first" /></Field>
                        <Button type="submit" variant="success">Approve with changes</Button><Button type="button" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
                      </form>
                    )}
                    {mode === 'info' && (
                      <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); decide('info-requested', noteText || 'more detail requested') }}>
                        <Field label="What do you need to know?" htmlFor="info-note" className="min-w-48 flex-1"><Input id="info-note" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="For example: show me the 40 leads" /></Field>
                        <Button type="submit">Send to agent</Button><Button type="button" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
                      </form>
                    )}
                    {!isAdmin ? <p className="text-[12.5px] text-muted-foreground">Only an admin can decide approvals.</p> : <div className="flex flex-wrap items-center gap-2">
                      <Button variant="success" onClick={() => decide('approved')}><Check />Approve</Button>
                      <Button variant="destructive-outline" onClick={() => decide('rejected')}><X />Reject</Button>
                      <Button variant="outline" onClick={() => setMode('modify')}><Pencil />Modify</Button>
                      <Button variant="outline" onClick={() => decide('deferred')}><Clock />Defer</Button>
                      <Button variant="outline" onClick={() => setMode('info')}><MessageCircleQuestion />Request information</Button>
                      <Button variant="ghost" className="ml-auto" onClick={makeRoutine}><ShieldCheck />Make this routine</Button>
                    </div>}
                    {isAdmin && upNext && <p className="mt-2.5 truncate text-[11.5px] text-muted-foreground" data-testid="approval-up-next">Up next: <span className="text-foreground">{upNext.title}</span></p>}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 border-t border-border p-3.5 text-[12.5px]"><Badge variant={sel.status === 'approved' || sel.status === 'modified' ? 'success' : sel.status === 'rejected' ? 'danger' : 'default'}>{sel.status.replace('-', ' ')}</Badge><span className="text-muted-foreground">Recorded in the audit trail.</span>{isAdmin && (sel.status === 'deferred' || sel.status === 'info-requested') && <Button variant="outline" size="xs" className="ml-auto" onClick={() => decide('pending')}>Reopen</Button>}</div>
                )}
              </Card>
            ) : <Empty title="Select a request" />}
          </div>
        </TabsContent>
        <TabsContent value="policies">
          <Card>
            <CardHeader><CardTitle><ShieldCheck />Reusable approval policies</CardTitle><span className="text-[11.5px] text-muted-foreground">Routine decisions become autonomous here. “Make this routine” on any request adds one.</span></CardHeader>
            {policies.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 border-b border-border px-3.5 py-3 last:border-0">
                <Switch checked={p.enabled} disabled={p.locked || !isAdmin} onCheckedChange={(v) => updatePolicy(p.id, { enabled: v })} aria-label={`Enable ${p.name}`} />
                <div className="min-w-0 flex-1 basis-64"><div className="flex items-center gap-2 text-[12.5px] font-medium">{p.name}{p.locked && <Badge variant="danger">Cannot be delegated</Badge>}</div><p className="text-xs text-muted-foreground">{p.rule}</p></div>
                {p.limit !== undefined && <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span>Limit</span><Input id={`limit-${p.id}`} aria-label="Policy limit" type="number" className="h-7 w-20" disabled={!isAdmin} value={p.limit} onChange={(e) => updatePolicy(p.id, { limit: Number(e.target.value) })} /><span>{p.unit}</span></div>}
                <span className="num w-28 text-right font-mono text-[11.5px] text-muted-foreground">{p.handled} handled</span>
              </div>
            ))}
          </Card>
        </TabsContent>
        <TabsContent value="limits">
          <Card>
            <CardHeader><CardTitle>Agent spending limits and permission boundaries</CardTitle><span className="text-[11.5px] text-muted-foreground">Monthly AI and tool spend per agent. Edit a limit to change it.</span></CardHeader>
            <DataTable label="Agent spending limits" data={agents}
              emptyState={<Empty title="No agent roles adopted yet">Adopt agent roles during setup or under AI Workforce. Each gets a monthly limit here.</Empty>}
              columns={[
                { key: 'id', header: 'Agent', render: (_, a) => <AgentChip id={a.id} className="font-medium" /> },
                { key: 'autonomy', header: 'Autonomy', render: (_, a) => <AutonomyBadge level={a.autonomy} /> },
                { key: 'spentMo', header: 'Spent', className: 'num text-right font-mono', render: (_, a) => usd(a.spentMo) },
                { key: 'spendLimit', header: 'Monthly limit', render: (_, a) => <Input aria-label={`Limit for ${a.role}`} id={`al-${a.id}`} type="number" className="h-7 w-20" value={a.spendLimit} onChange={(e) => updateAgent(a.id, { spendLimit: Math.max(1, Number(e.target.value)) })} /> },
                { key: 'utilization', header: 'Utilization', render: (_, a) => { const u = a.spentMo === null ? null : Math.round((a.spentMo / a.spendLimit) * 100); return u === null ? <span className="text-[11px] text-muted-foreground">No spend recorded</span> : <div className="flex items-center gap-2"><div className="h-1 w-20 overflow-hidden rounded-full bg-border"><div className={cn('h-full', u > 85 ? 'bg-danger' : u > 65 ? 'bg-warning' : 'bg-success')} style={{ width: `${Math.min(100, u)}%` }} /></div><span className="num font-mono text-[11px]">{u}%</span></div> } },
                { key: 'approvalRules', header: 'Always needs approval', className: 'max-w-xs text-xs text-muted-foreground', render: (_, a) => a.approvalRules.join(' · ') },
              ]} />
          </Card>
        </TabsContent>
        <TabsContent value="audit">
          <Card><CardHeader><CardTitle>Audit trail</CardTitle><span className="text-[11.5px] text-muted-foreground">Every decision and policy action, newest first.</span></CardHeader>
            {audit.length === 0 && <div className="p-3.5"><Empty title="No decisions recorded yet">Every approval decision and policy change is listed here, newest first.</Empty></div>}{audit.map((a) => <div key={a.id} className="flex gap-3 border-b border-border px-3.5 py-2 text-[12.5px] last:border-0"><span className="num w-20 shrink-0 font-mono text-[11px] text-muted-foreground">{a.time}</span><span>{a.text}</span></div>)}
          </Card>
        </TabsContent>
      </Tabs>
    </>
  )
}

export function ActivityFeed({ bizId, limit }: { bizId?: string; limit?: number }) {
  const activity = useStore((s) => s.activity)
  const list = activity.filter((a) => !bizId || a.biz === bizId).slice(0, limit)
  if (!list.length) return <div className="p-3.5"><Empty title="No activity yet">Agent actions for this business will appear here.</Empty></div>
  return (
    <div>{list.map((a) => (
      <div key={a.id} className="flex items-start gap-2.5 border-b border-border px-3.5 py-2 text-[12.5px] last:border-0">
        <span className="num w-[58px] shrink-0 font-mono text-[11px] text-muted-foreground">{a.time}</span><StatusDot kind={a.kind} />
        <div className="min-w-0 flex-1"><span><InlineMarkdown>{a.text}</InlineMarkdown></span>{a.simulated && <Badge variant="sim" className="ml-1.5">Sim</Badge>}<div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11.5px] text-muted-foreground"><AgentChip id={a.agentId} />{!bizId && <BizName id={a.biz} />}</div></div>
      </div>))}</div>
  )
}

export function Activity() {
  const { activity, scope, emergencyStop, toggleEmergency, routines, updateRoutine } = useStore()
  const isAdmin = useIsAdmin()
  const [kind, setKind] = React.useState('all')
  const [agent, setAgent] = React.useState('all')
  const list = activity.filter((a) => (scope === 'all' || a.biz === scope) && (kind === 'all' || a.kind === kind) && (agent === 'all' || a.agentId === agent))
  return (
    <>
      <PageHeader title="Activity" desc="Everything agents and the founder did, in order. New entries arrive while you watch.">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">{emergencyStop ? <><span className="size-1.5 rounded-full bg-danger" />Halted</> : <><span className="live-dot size-1.5 rounded-full bg-success" />Live</>}</span>
        <Select ariaLabel="Filter by type" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All types' }, { value: 'done', label: 'Completed' }, { value: 'active', label: 'In progress' }, { value: 'blocked', label: 'Blocked' }, { value: 'founder', label: 'Founder decisions' }, { value: 'info', label: 'Observations' }]} />
        <Select ariaLabel="Filter by agent" value={agent} onChange={setAgent} options={[{ value: 'all', label: 'All agents' }, { value: 'founder', label: 'Founder' }, ...AGENTS.map((a) => ({ value: a.id, label: a.role }))]} />
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader><CardTitle>Timeline</CardTitle><Legend items={[{ label: 'Completed', color: 'var(--success)' }, { label: 'In progress', color: 'var(--primary)' }, { label: 'Blocked', color: 'var(--warning)' }, { label: 'Founder', color: 'var(--foreground)' }]} /></CardHeader>
          {list.length === 0 ? <div className="p-3.5"><Empty title={activity.length ? 'Nothing matches these filters' : 'No activity yet'}>{activity.length ? undefined : 'Founder decisions and AI client actions appear here as they happen.'}</Empty></div> : list.map((a) => (
            <div key={a.id} className="flex items-start gap-2.5 border-b border-border px-3.5 py-2 text-[12.5px] last:border-0 animate-in fade-in-0">
              <span className="num w-[58px] shrink-0 font-mono text-[11px] text-muted-foreground">{a.time}</span><StatusDot kind={a.kind} />
              <span className="min-w-0 flex-1">{a.text}{a.simulated && <Badge variant="sim" className="ml-1.5">Sim</Badge>}</span>
              <span className="hidden w-44 shrink-0 text-[11.5px] text-muted-foreground sm:block"><AgentChip id={a.agentId} /></span>
              <span className="hidden w-32 shrink-0 text-[11.5px] md:block"><BizName id={a.biz} /></span>
            </div>
          ))}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Pause automated workflows</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">Emergency stop halts every agent, routine and running workflow at once. Individual routines can be paused below.</p>
              {isAdmin && <Button variant={emergencyStop ? 'destructive' : 'destructive-outline'} size="sm" onClick={toggleEmergency}><OctagonX />{emergencyStop ? 'Release emergency stop' : 'Emergency stop'}</Button>}
            </CardContent>
            {routines.map((r) => (
              <div key={r.id} className="flex items-center gap-2.5 border-t border-border px-3.5 py-2"><Switch checked={r.enabled && !emergencyStop} disabled={emergencyStop} onCheckedChange={(v) => updateRoutine(r.id, { enabled: v })} aria-label={`Enable ${r.name}`} /><div className="min-w-0"><div className="truncate text-[12.5px]">{r.name}</div><div className="truncate text-[11px] text-muted-foreground">{r.schedule}</div></div></div>
            ))}
          </Card>
        </div>
      </div>
    </>
  )
}
export { AlertTriangle, KindBadge }

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-border bg-card px-1 font-mono text-[10.5px] text-foreground">{children}</kbd>
}

/** Marks the searched words in a title. */
function Highlight({ text, q }: { text: string; q: string }) {
  const ws = q.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!ws.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${ws.join('|')})`, 'gi'))
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-warning-soft px-0.5 text-foreground">{p}</mark> : <React.Fragment key={i}>{p}</React.Fragment>))}</>
}
