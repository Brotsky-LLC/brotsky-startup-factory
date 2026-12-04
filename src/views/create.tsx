'use client'
import { LAUNCH_TASKS, REVIEW_MILESTONES, WEEKLY_ARCHIVE } from '@/lib/live'
import * as React from 'react'
import { ArrowRight, Ban, Bookmark, Check, CheckCircle2, ChevronRight, CircleDashed, Clock, FlaskConical, GitCompare, GripVertical, Lightbulb, Rocket, Search, Settings2, Sparkles, XCircle } from 'lucide-react'
import { AgentStack, AIBrief, BasisBadge, BizMark, DL, Empty, PageHeader, Segmented, StageBadge, Stat, StatusDot } from '@/components/common'
import { RunView, WorkflowGraph } from '@/components/Workflow'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from '@/components/kit/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/kit/dropdown-menu'
import { Field, Input, Textarea } from '@/components/kit/input'
import { Progress } from '@/components/kit/progress'
import { Select } from '@/components/kit/select'
import { DataTable, type DataColumn } from '@/components/kit/data-table'
import { Tooltip } from '@/components/kit/tooltip'
import { STAGES, STAGE_PHASE, reviewMilestoneDays, type Business, type Stage } from '@/data/core'
import { CRITERIA, weighted, type Claim, type Opportunity } from '@/data/opportunities'
import { bizCost } from '@/lib/metrics'
import { cn, usd } from '@/lib/utils'
import { useStore, VALIDATION_RESULT } from '@/store'
import { InlineMarkdown } from '@/components/markdown'

function H({ children }: { children: React.ReactNode }) { return <h3 className="label-caps mb-1.5 mt-4 first:mt-0">{children}</h3> }

const UL = ({ items }: { items: string[] }) => <ul className="space-y-1 text-[12.5px]">{items.map((x) => <li key={x} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground" />{x}</li>)}</ul>

function ClaimList({ claims }: { claims: Claim[] }) {
  return (
    <ul className="space-y-1.5">
      {claims.map((c, i) => (
        <li key={i} className="flex items-start gap-2 text-[12.5px] leading-snug">
          <Badge variant={c.basis === 'evidence' ? 'success' : 'dashed'} className="mt-px shrink-0">{c.basis === 'evidence' ? 'Evidence' : 'Assumption'}</Badge>
          <span><InlineMarkdown>{c.text}</InlineMarkdown>{c.source && <span className="block text-[11px] text-muted-foreground">Source: {c.source}</span>}</span>
        </li>
      ))}
    </ul>
  )
}
function ScoreBar({ value, className }: { value: number; className?: string }) {
  return <div className={cn('flex items-center gap-2', className)}><div className="h-1 w-full min-w-10 overflow-hidden rounded-full bg-border"><div className={cn('h-full rounded-full', value >= 75 ? 'bg-success' : value >= 60 ? 'bg-primary' : 'bg-muted-foreground')} style={{ width: `${value}%` }} /></div><span className="num w-6 shrink-0 text-right font-mono text-[11px]">{value}</span></div>
}
const OPP_STATUS: Record<Opportunity['status'], { label: string; variant: 'default' | 'info' | 'primary' | 'danger' | 'success' }> = { new: { label: 'New', variant: 'default' }, saved: { label: 'Saved', variant: 'info' }, researching: { label: 'Researching further', variant: 'primary' }, rejected: { label: 'Rejected', variant: 'danger' }, approved: { label: 'Approved for validation', variant: 'success' } }

function OpportunityReport({ o, onClose }: { o: Opportunity; onClose: () => void }) {
  const { setOppStatus, nav } = useStore()
  const act = (s: Opportunity['status']) => { setOppStatus(o.id, s); if (s === 'approved' || s === 'rejected') onClose() }
  return (
    <SheetContent className="max-w-2xl">
      <DialogHeader>
        <div className="flex flex-wrap items-center gap-2"><DialogTitle className="text-base">{o.name}</DialogTitle><Badge variant="dashed">Unvalidated opportunity</Badge><Badge variant={OPP_STATUS[o.status].variant}>{OPP_STATUS[o.status].label}</Badge>{o.depth === 'scan' && <Badge>Surface scan</Badge>}</div>
        <DialogDescription>{o.concept}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="mb-4 grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[110px_1fr]">
          <div><div className="label-caps">Weighted score</div><div className="num text-3xl font-bold tracking-tight">{weighted(o.scores)}</div><div className="text-[11px] text-muted-foreground">of 100</div></div>
          <div className="space-y-1">{CRITERIA.map((c) => <div key={c.key} className="grid grid-cols-[1fr_110px] items-center gap-3 text-[11.5px]"><span className="truncate text-muted-foreground">{c.label} <span className="num font-mono">· {c.weight}%</span></span><ScoreBar value={o.scores[c.key]} /></div>)}</div>
        </div>
        <div className="mb-3 flex items-start gap-2 rounded-md bg-muted p-2.5 text-[11.5px] leading-snug text-muted-foreground"><Sparkles className="mt-px size-3.5 shrink-0 text-primary" />Each claim is labeled as evidence or as an AI-generated assumption. Source lines are placeholders in this prototype. No live research was run.</div>
        <H>Problem statement</H><p className="text-[12.5px] leading-relaxed">{o.problem}</p>
        <H>Ideal customer profile</H><p className="text-[12.5px] leading-relaxed">{o.icp}</p>
        <H>How it was found</H><p className="text-[12.5px] leading-relaxed">{o.signal}</p>
        <H>Evidence of demand</H><ClaimList claims={o.demand} />
        <H>Competitive analysis</H><div className="overflow-hidden rounded-md border border-border">{o.competitors.map((c) => <div key={c.name} className="grid gap-x-3 border-b border-border px-2.5 py-1.5 text-[12.5px] last:border-0 sm:grid-cols-[170px_1fr]"><span className="font-medium">{c.name}</span><span className="text-muted-foreground">{c.note}</span></div>)}</div>
        <H>Willingness-to-pay evidence</H><ClaimList claims={o.wtp} />
        <H>Proposed pricing</H><p className="text-[12.5px]">{o.pricing}</p>
        <H>Estimated market size</H><ClaimList claims={[o.market]} />
        <H>Customer acquisition strategy</H><UL items={o.acquisition} />
        <H>Effort, cost and maintenance</H><DL rows={[['Development effort', o.devEffort], ['Operating costs', o.opCost], ['Maintenance', o.maintenance]]} />
        <H>Reusable portfolio infrastructure</H><div className="flex flex-wrap gap-1.5">{o.reuse.map((r) => <Badge key={r} variant="outline">{r}</Badge>)}</div>
        <H>Potential ecosystem benefits</H><UL items={o.ecosystem} />
        <H>Risks and assumptions</H><ClaimList claims={o.risks} />
        <H>Recommended validation experiment</H>
        <div className="rounded-md border border-border p-3 text-[12.5px]">
          <div className="mb-2 flex flex-wrap items-center gap-2 font-medium">{o.experiment.name}<Badge variant="outline">{usd(o.experiment.budget)} budget</Badge><Badge variant="outline">{o.experiment.days} days</Badge></div>
          <ol className="mb-2 list-decimal space-y-0.5 pl-4 text-muted-foreground">{o.experiment.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <div className="grid gap-2 sm:grid-cols-2"><div><div className="label-caps mb-1 !text-success">Success if</div><UL items={o.experiment.success} /></div><div><div className="label-caps mb-1 !text-danger">Failure if</div><UL items={o.experiment.failure} /></div></div>
        </div>
      </DialogBody>
      <DialogFooter className="justify-start">
        {o.status === 'approved' ? <><Badge variant="success"><Check />Approved for validation</Badge>{o.bizId && <Button variant="outline" size="sm" onClick={() => { onClose(); nav('idea-of-the-week') }}>Watch the experiment<ArrowRight /></Button>}</> : <>
          <Button variant="success" onClick={() => act('approved')}><Check />Approve for validation ({usd(o.experiment.budget)})</Button>
          <Button variant="outline" onClick={() => act('saved')}><Bookmark />Save</Button>
          <Button variant="outline" onClick={() => act('researching')}><Search />Research further</Button>
          <Button variant="destructive-outline" onClick={() => act('rejected')}><Ban />Reject</Button>
        </>}
      </DialogFooter>
    </SheetContent>
  )
}

const SOURCES = [['Recurring complaints in online communities', 214], ['GitHub issues and developer pain points', 96], ['Negative software reviews', 71], ['Emerging technology trends', 18], ['Expensive manual workflows', 33], ['Competitor weaknesses', 42], ['Regulatory and market changes', 6], ['Problems inside the portfolio’s own businesses', 11], ['Missing capabilities in the Portfolio products', 7]] as const

/** Where to adopt a routine when a page is empty because nothing has run yet. */
function AdoptRoutineHint({ routineId, what }: { routineId: string; what: string }) {
  const { routines, library, _router } = useStore()
  const adopted = routines.some((r) => r.id === routineId)
  const name = library.routines.find((r) => r.id === routineId)?.name ?? routineId
  return (
    <Empty title={`No ${what} yet`}>
      {adopted ? <>“{name}” is adopted. {what[0].toUpperCase() + what.slice(1)} appear here after your AI client runs it and calls the Factory MCP.</> : <>{what[0].toUpperCase() + what.slice(1)} come from the “{name}” routine, run by your AI client. It is not adopted yet. <button className="underline" onClick={() => _router.push('/onboarding?step=5')}>Adopt it in setup</button>.</>}
    </Empty>
  )
}

export function OpportunityDiscovery() {
  const { opportunities, selectedOppId, set, setOppStatus, settings } = useStore()
  const demo = settings.mode === 'demo'
  const [filter, setFilter] = React.useState('active')
  const [compare, setCompare] = React.useState<string[]>([])
  const [showCompare, setShowCompare] = React.useState(false)
  const [q, setQ] = React.useState('')
  const ranked = [...opportunities].sort((a, b) => weighted(b.scores) - weighted(a.scores))
  const list = ranked.filter((o) => (filter === 'all' ? true : filter === 'active' ? o.status !== 'rejected' : o.status === filter)).filter((o) => (o.name + o.concept).toLowerCase().includes(q.toLowerCase()))
  const sel = opportunities.find((o) => o.id === selectedOppId)
  const cmp = ranked.filter((o) => compare.includes(o.id))
  return (
    <>
      <PageHeader title="Opportunity" accent="Discovery" desc="The research engine scans for problems worth solving and scores each one with the same weighted model. Every opportunity here is unvalidated until an experiment says otherwise.">
        <Button variant="outline" size="sm" disabled={compare.length < 2} onClick={() => setShowCompare(true)}><GitCompare />Compare {compare.length > 0 && `(${compare.length})`}</Button>
      </PageHeader>
      <div className="mb-4 grid gap-4 xl:grid-cols-[1fr_360px]">
        {demo ? <Card>
          <CardHeader><CardTitle>What the engine researches</CardTitle><span className="flex items-center gap-2 text-[11.5px] text-muted-foreground">Signals reviewed this week <BasisBadge basis="sample" /></span></CardHeader>
          <CardContent className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">{SOURCES.map(([s, n]) => <div key={s} className="flex items-baseline justify-between gap-2 text-[12.5px]"><span className="min-w-0 truncate">{s}</span><span className="num font-mono text-muted-foreground">{n}</span></div>)}</CardContent>
        </Card> : <Card>
          <CardHeader><CardTitle>Where opportunities come from</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
            <p>The factory does no research itself. Your AI client runs the weekly research routine, saves each opportunity with save_opportunity and tags every claim as evidence or assumption.</p>
            <p>Signal counts, citations and scores below are whatever that client recorded. {opportunities.length ? `${opportunities.length} recorded so far.` : 'Nothing recorded yet.'}</p>
          </CardContent>
        </Card>}
        <Card>
          <CardHeader><CardTitle>Scoring model</CardTitle><span className="text-[11.5px] text-muted-foreground">Weights sum to 100%</span></CardHeader>
          <CardContent className="space-y-1.5">{CRITERIA.map((c) => <div key={c.key} className="grid grid-cols-[1fr_90px_34px] items-center gap-2 text-[12.5px]"><span className="truncate">{c.label}</span><div className="h-1 overflow-hidden rounded-full bg-border"><div className="h-full bg-primary" style={{ width: `${c.weight * 4}%` }} /></div><span className="num text-right font-mono text-[11px]">{c.weight}%</span></div>)}</CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2"><Segmented ariaLabel="Status filter" value={filter} onChange={setFilter} options={[{ value: 'active', label: 'Active' }, { value: 'saved', label: 'Saved' }, { value: 'rejected', label: 'Rejected' }, { value: 'all', label: 'All' }]} /></div>
          <div className="relative"><Search className="absolute left-2 top-2.5 size-3.5 text-muted-foreground" /><Input id="opp-search" aria-label="Search opportunities" className="w-52 pl-7" placeholder="Search opportunities" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </CardHeader>
        <DataTable label="Opportunities" data={list} onRowClick={(o) => set({ selectedOppId: o.id })}
          emptyState={opportunities.length === 0 ? <AdoptRoutineHint routineId="r-idea" what="opportunities" /> : <Empty title="No opportunities match" />}
          columns={[
            { key: 'compare', header: 'Compare', className: 'w-8', headerClassName: '[&>div]:sr-only', render: (_, o) => <input type="checkbox" id={`cmp-${o.id}`} aria-label={`Compare ${o.name}`} className="size-3.5 accent-[var(--primary)]" checked={compare.includes(o.id)} onChange={(e) => setCompare((c) => (e.target.checked ? [...c, o.id].slice(-3) : c.filter((x) => x !== o.id)))} /> },
            { key: 'rank', header: '#', className: 'num w-8 font-mono text-muted-foreground', render: (_, o) => ranked.indexOf(o) + 1 },
            { key: 'name', header: 'Opportunity', render: (_, o) => <><div className="flex items-center gap-2 font-medium">{o.name}{o.depth === 'deep' && <Badge variant="primary">Deep research</Badge>}{o.week < 49 && <Badge>Week {o.week}</Badge>}</div><div className="max-w-xl truncate text-[11.5px] text-muted-foreground">{o.concept}</div></> },
            { key: 'score', header: 'Score', className: 'w-28', render: (_, o) => <ScoreBar value={weighted(o.scores)} /> },
            ...CRITERIA.map((c): DataColumn<typeof list[number]> => ({ key: `scores.${c.key}`, header: c.label.split(' ').slice(-1)[0], headerTooltip: `${c.label} (${c.weight}%)`, className: 'num hidden w-20 font-mono text-[11px] text-muted-foreground 2xl:table-cell' })),
            { key: 'status', header: 'Status', render: (_, o) => <Badge variant={OPP_STATUS[o.status].variant}>{OPP_STATUS[o.status].label}</Badge> },
            { key: 'actions', header: 'Actions', className: 'text-right', render: (_, o) => <div className="flex justify-end gap-1">
              {o.status === 'rejected' ? <Button variant="ghost" size="xs" onClick={() => setOppStatus(o.id, 'new')}>Restore</Button> : o.status !== 'approved' && <><Tooltip content="Save"><Button variant="ghost" size="icon-sm" aria-label={`Save ${o.name}`} onClick={() => setOppStatus(o.id, 'saved')}><Bookmark /></Button></Tooltip><Tooltip content="Reject"><Button variant="ghost" size="icon-sm" aria-label={`Reject ${o.name}`} onClick={() => setOppStatus(o.id, 'rejected')}><Ban /></Button></Tooltip></>}
              <Button variant="outline" size="xs" onClick={() => set({ selectedOppId: o.id })}>Report<ChevronRight /></Button>
            </div> },
          ]} />
      </Card>
      <Dialog open={!!sel} onOpenChange={(o) => !o && set({ selectedOppId: null })}>{sel && <OpportunityReport o={sel} onClose={() => set({ selectedOppId: null })} />}</Dialog>
      <Dialog open={showCompare} onOpenChange={setShowCompare}>
        <DialogContent className="max-w-4xl">
          <DialogHeader><DialogTitle>Compare opportunities</DialogTitle><DialogDescription>Same scoring model, side by side.</DialogDescription></DialogHeader>
          <DialogBody className="p-0">
            <DataTable label="Opportunity comparison" data={[
              { id: 'weighted', label: 'Weighted score', strong: true, cell: (o: typeof cmp[number]) => weighted(o.scores), className: 'num text-lg font-bold' },
              ...CRITERIA.map((c) => { const best = Math.max(...cmp.map((o) => o.scores[c.key])); return { id: c.key, label: `${c.label} · ${c.weight}%`, strong: false, cell: (o: typeof cmp[number]) => <span className={cn('num font-mono', o.scores[c.key] === best && 'font-semibold text-success')}>{o.scores[c.key]}</span>, className: '' } }),
              ...([['Pricing', 'pricing'], ['Development effort', 'devEffort'], ['Operating costs', 'opCost'], ['Maintenance', 'maintenance']] as const).map(([l, k]) => ({ id: k, label: l, strong: false, cell: (o: typeof cmp[number]) => o[k], className: 'max-w-56 text-xs' })),
              { id: 'budget', label: 'Validation budget', strong: false, cell: (o: typeof cmp[number]) => usd(o.experiment.budget), className: 'num font-mono' },
            ]} columns={[
              { key: 'label', header: 'Criterion', render: (_, r) => <span className={r.strong ? 'font-medium' : 'text-muted-foreground'}>{r.label}</span> },
              ...cmp.map((o) => ({ key: o.id, header: o.name, render: (_: unknown, r: { cell: (o: typeof cmp[number]) => React.ReactNode; className: string }) => <div className={r.className}>{r.cell(o)}</div> })),
            ]} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  )
}

const ROUTINE_STEPS = ['Identify ten opportunities', 'Rank with the scoring model', 'Research the top three in depth', 'Recommend one Idea of the Week', 'Propose a low-cost experiment', 'Set success and failure criteria', 'Present a go or no-go']

function LiveIdeaOfTheWeek() {
  const { opportunities, set, nav } = useStore()
  const pick = opportunities.find((o) => o.ideaOfWeek && o.status !== 'rejected')
  const rest = [...opportunities].filter((o) => o.id !== pick?.id && o.status !== 'rejected').sort((a, b) => weighted(b.scores) - weighted(a.scores)).slice(0, 10)
  return (
    <>
      <PageHeader title="Idea of the" accent="Week" desc="Each week your AI client's research routine recommends one opportunity, with a validation experiment under $100. Nothing is approved until you decide." />
      {!pick ? <AdoptRoutineHint routineId="r-idea" what="recommendations" /> : (
        <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
          <Card>
            <CardHeader className="items-start"><div><div className="label-caps">Recommended</div><h2 className="text-xl font-extrabold tracking-tight">{pick.name}</h2></div><div className="text-right"><div className="num text-3xl font-bold leading-none tracking-tight">{weighted(pick.scores)}</div><div className="label-caps mt-1">Weighted score</div></div></CardHeader>
            <CardContent className="space-y-3">
              <p className="max-w-[68ch] text-[13px] leading-relaxed">{pick.concept}</p>
              <div className="flex flex-wrap gap-2"><Badge variant="dashed">Unvalidated. No customer has paid.</Badge></div>
              <Button variant="outline" onClick={() => { set({ selectedOppId: pick.id }); nav('opportunity-discovery') }}>Read the full report<ArrowRight /></Button>
              <p className="text-xs text-muted-foreground">Approve or reject a validation budget in the Approval Center when the routine requests one.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle><Lightbulb />Other opportunities</CardTitle></CardHeader>
            {rest.length === 0 ? <CardContent><p className="text-[12.5px] text-muted-foreground">None recorded.</p></CardContent> : <div>{rest.map((o, i) => (
              <button key={o.id} onClick={() => { set({ selectedOppId: o.id }); nav('opportunity-discovery') }} className="grid w-full grid-cols-[18px_1fr_86px] items-center gap-2.5 border-b border-border px-3.5 py-[7px] text-left text-[12.5px] last:border-0 hover:bg-subtle">
                <span className="num font-mono text-[11px] text-muted-foreground">{i + 1}</span><span className="truncate">{o.name}</span><ScoreBar value={weighted(o.scores)} />
              </button>))}</div>}
          </Card>
        </div>
      )}
    </>
  )
}

export function IdeaOfTheWeek() {
  const demo = useStore((s) => s.settings.mode === 'demo')
  return demo ? <DemoIdeaOfTheWeek /> : <LiveIdeaOfTheWeek />
}

function DemoIdeaOfTheWeek() {
  const { opportunities, set, nav, approvals, decideApproval, setOppStatus, runs, businesses, validationReviewed } = useStore()
  const week = opportunities.filter((o) => o.week === 49).sort((a, b) => weighted(b.scores) - weighted(a.scores))
  const rgOpp = opportunities.find((o) => o.id === 'opp-leakwatch')!
  const rg = businesses.find((b) => b.id === 'leakwatch')!
  const valApproval = approvals.find((a) => a.id === 'ap-lw-validation')!
  const launchApproval = approvals.find((a) => a.id === 'ap-lw-launch')
  const run = runs.find((r) => r.kind === 'validation' && r.bizId === 'leakwatch')
  const decided = valApproval.status !== 'pending'
  const R = VALIDATION_RESULT
  return (
    <>
      <PageHeader title="Idea of the" accent="Week" desc="Every Monday the research engine surfaces ten opportunities, researches the strongest three and recommends one, with a validation experiment under $100.">
        <Badge variant="outline">Week 49 · Mon Nov 30, 2026</Badge><Badge variant="outline">Next run Mon Dec 7, 6:00 AM</Badge>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-2 rounded-lg border border-border bg-card px-3.5 py-2.5">
        {ROUTINE_STEPS.map((s, i) => <React.Fragment key={s}><span className="flex items-center gap-1.5 text-xs"><CheckCircle2 className="size-3.5 text-success" /><span className="num font-mono text-[10.5px] text-muted-foreground">{i + 1}</span>{s}</span>{i < 6 && <ChevronRight className="size-3 text-border-strong" />}</React.Fragment>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader className="items-start">
            <div className="flex items-center gap-3"><BizMark biz={rg} size={36} /><div><div className="label-caps">Recommended this week</div><h2 className="text-xl font-extrabold tracking-tight">Leakwatch</h2></div></div>
            <div className="text-right"><div className="num text-3xl font-bold leading-none tracking-tight">{weighted(rgOpp.scores)}</div><div className="label-caps mt-1">Weighted score</div></div>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <p className="max-w-[68ch] text-[13px] leading-relaxed">{rgOpp.concept}</p>
            <div className="flex flex-wrap items-center gap-2"><Badge variant="success">Recommendation: Go to validation</Badge><Badge variant="dashed">Unvalidated. No customer has paid.</Badge><Badge variant="outline">Found in the portfolio’s own products</Badge></div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-md border border-border p-3"><div className="label-caps mb-1.5">Proposed experiment · {usd(rgOpp.experiment.budget)} · {rgOpp.experiment.days} days</div><p className="mb-1.5 text-[12.5px] font-medium">{rgOpp.experiment.name}</p><ol className="list-decimal space-y-0.5 pl-4 text-xs text-muted-foreground">{rgOpp.experiment.steps.map((s) => <li key={s}>{s}</li>)}</ol></div>
              <div className="space-y-2.5 rounded-md border border-border p-3 text-xs">
                <div><div className="label-caps mb-1 !text-success">Success criteria</div><ul className="space-y-0.5">{rgOpp.experiment.success.map((s) => <li key={s} className="flex gap-1.5"><Check className="mt-0.5 size-3 shrink-0 text-success" />{s}</li>)}</ul></div>
                <div><div className="label-caps mb-1 !text-danger">Failure criteria</div><ul className="space-y-0.5">{rgOpp.experiment.failure.map((s) => <li key={s} className="flex gap-1.5"><XCircle className="mt-0.5 size-3 shrink-0 text-danger" />{s}</li>)}</ul></div>
              </div>
            </div>
          </CardContent>
          <div className="flex flex-wrap items-center gap-2 border-t border-border p-3.5">
            {!decided ? <>
              <Button variant="success" onClick={() => decideApproval('ap-lw-validation', 'approved')}><Check />Approve $50 validation budget</Button>
              <Button variant="outline" onClick={() => { set({ selectedOppId: rgOpp.id }); nav('opportunity-discovery') }}>Read the full report<ArrowRight /></Button>
              <Button variant="ghost" onClick={() => { decideApproval('ap-lw-validation', 'rejected'); setOppStatus(rgOpp.id, 'rejected') }}>No-go</Button>
            </> : <><Badge variant={valApproval.status === 'rejected' ? 'danger' : 'success'}>{valApproval.status === 'rejected' ? 'You chose no-go' : 'Validation approved · $50'}</Badge><span className="text-xs text-muted-foreground">Current stage: </span><StageBadge stage={rg.stage} /></>}
          </div>
        </Card>
        <Card>
          <CardHeader><CardTitle><Lightbulb />This week’s ten</CardTitle><Button variant="ghost" size="xs" onClick={() => nav('opportunity-discovery')}>Open Discovery<ArrowRight /></Button></CardHeader>
          <div>{week.map((o, i) => (
            <button key={o.id} onClick={() => { set({ selectedOppId: o.id }); nav('opportunity-discovery') }} className="grid w-full grid-cols-[18px_1fr_86px] items-center gap-2.5 border-b border-border px-3.5 py-[7px] text-left text-[12.5px] last:border-0 hover:bg-subtle">
              <span className="num font-mono text-[11px] text-muted-foreground">{i + 1}</span>
              <span className="flex min-w-0 items-center gap-1.5"><span className={cn('truncate', i === 0 && 'font-semibold')}>{o.name}</span>{i < 3 && <Badge variant="primary">Deep</Badge>}{o.status === 'rejected' && <Badge variant="danger">Rejected</Badge>}</span>
              <ScoreBar value={weighted(o.scores)} />
            </button>))}</div>
        </Card>
      </div>

      {run && (
        <div className="mt-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><FlaskConical className="size-4 text-sim" />Validation experiment</h2>
          {run.status !== 'done' ? <RunView run={run} height={330} /> : (
            <Card className="sim-hatch border-sim/40">
              <CardHeader><div className="flex flex-wrap items-center gap-2"><CardTitle>Validation results</CardTitle><Badge variant="sim">Simulated results</Badge><Badge variant="success">All criteria met · Recommendation: {R.verdict}</Badge></div><span className="num font-mono text-xs text-muted-foreground">Spent {usd(run.cost, { cents: true })} of $50 · {R.founderHours} founder hours</span></CardHeader>
              <div className="grid grid-cols-2 gap-px border-b border-border bg-border md:grid-cols-5">
                <Stat label="Landing page visits" value={R.visits} /><Stat label="Waitlist sign-ups" value={R.signups} /><Stat label="Stated a price ≥ $29" value={R.priced} sub={`Median $${R.medianPrice}`} /><Stat label="Calls booked" value={R.calls} /><Stat label="Paying customers" value="0" sub="Intent is not revenue" />
              </div>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div><div className="label-caps mb-1.5">Against pre-set criteria</div>{R.criteria.map((c) => <div key={c.label} className="flex items-start gap-2 border-b border-border py-1.5 text-[12.5px] last:border-0"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" /><span className="flex-1">{c.label}</span><span className="num shrink-0 font-mono text-xs font-medium">{c.actual}</span></div>)}</div>
                <div><div className="label-caps mb-1.5">What this does not prove</div><ul className="space-y-1 text-[12.5px]">{R.caveats.map((c) => <li key={c} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground" />{c}</li>)}</ul></div>
              </CardContent>
              <div className="flex flex-wrap items-center gap-2 border-t border-border p-3.5">
                {launchApproval?.status === 'pending' ? <><Button onClick={() => { set({ focusApprovalId: 'ap-lw-launch' }); useStore.getState().reviewValidation(); nav('approvals') }}>Review the launch request<ArrowRight /></Button><span className="text-xs text-muted-foreground">{validationReviewed ? 'Results reviewed.' : 'A launch decision is waiting in the Approval Center.'} The result was also written to the knowledge base.</span></> : <><Badge variant="success">Launch {launchApproval?.status ?? 'pending'}</Badge><Button variant="outline" size="sm" onClick={() => nav('launch-factory')}>Open Launch Factory<ArrowRight /></Button></>}
              </div>
            </Card>
          )}
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader><CardTitle>Archive</CardTitle><span className="flex items-center gap-2 text-[11.5px] text-muted-foreground">Previous recommendations, decisions and outcomes <BasisBadge basis="sample" /></span></CardHeader>
          <DataTable label="Weekly archive" data={WEEKLY_ARCHIVE} columns={[
            { key: 'week', header: 'Week', className: 'num whitespace-nowrap font-mono text-[11px]', render: (_, w) => <>W{w.week}<span className="block text-muted-foreground">{w.date.slice(4, 10)}</span></> },
            { key: 'idea', header: 'Idea', className: 'font-medium' },
            { key: 'score', header: 'Score', className: 'num font-mono' },
            { key: 'recommendation', header: 'Recommendation' },
            { key: 'decision', header: 'Your decision', render: (_, w) => { const d = w.week === 49 ? (valApproval.status === 'pending' ? 'Pending' : valApproval.status === 'rejected' ? 'Rejected' : 'Approved') : w.decision; return <Badge variant={d === 'Approved' ? 'success' : d === 'Rejected' ? 'danger' : d === 'Pending' ? 'warning' : 'default'}>{d}</Badge> } },
            { key: 'experiment', header: 'Experiment', className: 'text-xs text-muted-foreground', render: (_, w) => <>{w.experiment}<span className="num block font-mono">{usd(w.budget)} budget</span></> },
            { key: 'outcome', header: 'Outcome', className: 'max-w-64 text-xs', render: (_, w) => w.week === 49 ? (run?.status === 'done' ? 'Met all criteria (simulated)' : run ? 'Experiment running (simulated)' : w.outcome) : w.outcome },
          ]} />
        </Card>
        <AIBrief title="What the engine has learned">
          {WEEKLY_ARCHIVE.filter((w) => w.lesson).map((w) => <p key={w.week}><span className="num font-mono text-[11px] text-muted-foreground">W{w.week}</span> {w.lesson}</p>)}
          <p className="text-muted-foreground">Rejected ideas are excluded from future runs unless materially new evidence appears. 1 idea is currently excluded.</p>
        </AIBrief>
      </div>
    </>
  )
}

/* ---------------------------------- Pipeline ---------------------------------- */
function PipelineCard({ b, onDragStart }: { b: Business; onDragStart: (id: string) => void }) {
  const { nav, moveStage } = useStore()
  return (
    <div draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', b.id); onDragStart(b.id) }} className={cn('group cursor-grab rounded-md border bg-card p-2.5 text-[12.5px] active:cursor-grabbing', b.kind === 'proposed' ? 'border-dashed border-border-strong' : 'border-border')}>
      <div className="flex items-start gap-2">
        <BizMark biz={b} size={24} />
        <button className="min-w-0 flex-1 text-left" onClick={() => nav('business', b.id)}><div className="flex items-center gap-1.5 font-semibold">{b.name}{b.simulated && <Badge variant="sim">Sim</Badge>}</div><div className="line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{b.tagline}. {b.description}</div></button>
        <DropdownMenu><DropdownMenuTrigger asChild><button aria-label={`Move ${b.name} to another stage`} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"><GripVertical className="size-3.5" /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuLabel>Move to stage</DropdownMenuLabel>{STAGES.map((s) => <DropdownMenuItem key={s} disabled={s === b.stage} onSelect={() => moveStage(b.id, s)}>{s}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
      </div>
      <div className="mt-2 flex items-center gap-2"><Progress value={b.progress ?? 0} className="flex-1" /><span className="num font-mono text-[10.5px] text-muted-foreground">{b.progress === null ? "—" : `${b.progress}%`}</span></div>
      <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><Clock className="size-3" />{b.daysInStage} days in stage</span>
        <span className="num text-right font-mono">{usd(bizCost(b))} of {usd(b.budget)}</span>
        <span>Revenue: {b.kind === 'internal' ? 'n/a' : b.revenueConnected ? usd(b.mrr) : 'unverified'}</span>
        <span className="flex justify-end"><AgentStack ids={b.agentIds} max={3} /></span>
      </div>
      {b.blockers.length > 0 && <div className="mt-2 flex items-start gap-1.5 rounded bg-warning-soft px-1.5 py-1 text-[11px] leading-snug text-warning"><StatusDot kind="blocked" /><span>{b.blockers[0]}</span></div>}
      <div className="mt-2 flex items-start gap-1.5 border-t border-border pt-2 text-[11px] leading-snug"><ArrowRight className="mt-0.5 size-3 shrink-0 text-primary" /><span>{b.nextAction}</span></div>
    </div>
  )
}

export function StartupPipeline() {
  const { businesses, moveStage, nav, playbooks, opportunities, set, stageConfig: config, setStageConfig, settings, _router } = useStore()
  const demo = settings.mode === 'demo'
  const [view, setView] = React.useState<'kanban' | 'table' | 'timeline' | 'roadmap'>('kanban')
  const [over, setOver] = React.useState<Stage | null>(null)
  const [cfgStage, setCfgStage] = React.useState<Stage | null>(null)
  const [hideEmpty, setHideEmpty] = React.useState(false)
  const ideas = opportunities.filter((o) => !o.bizId && (demo ? o.week === 49 : true) && o.status !== 'rejected')
  const cols = STAGES.filter((s) => !hideEmpty || businesses.some((b) => b.stage === s) || (s === 'Discovered' || s === 'Researching'))
  const cfg = cfgStage ? config[cfgStage] : null
  const upd = (k: 'entry' | 'exit' | 'approvals', v: string) => cfgStage && setStageConfig(cfgStage, { [k]: v.split('\n').filter(Boolean) })
  return (
    <>
      <PageHeader title="Startup" accent="Pipeline" desc="Every business and proposed venture by lifecycle stage. Drag a card or use its menu to move it. Stages past Acquiring Customers need a verified paying customer; finishing development is not validation.">
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><input id="hide-empty" type="checkbox" className="accent-[var(--primary)]" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} />Hide empty stages</label>
        <Segmented ariaLabel="View" value={view} onChange={setView} options={[{ value: 'kanban', label: 'Kanban' }, { value: 'table', label: 'Table' }, { value: 'timeline', label: 'Timeline' }, { value: 'roadmap', label: 'Roadmap' }]} />
      </PageHeader>
      {businesses.length === 0 && <div className="mb-3"><Empty title="No businesses yet">Add businesses yourself in setup, or let a connected AI client propose them for your review. <button className="underline" onClick={() => _router.push('/onboarding?step=4')}>Open setup</button></Empty></div>}
      {view === 'kanban' && (
        <div className="scroll-thin -mx-4 overflow-x-auto px-4 pb-3 lg:-mx-6 lg:px-6">
          <div className="flex gap-2.5" style={{ minWidth: cols.length * 262 }}>
            {cols.map((s) => {
              const list = businesses.filter((b) => b.stage === s)
              const extra = s === 'Discovered' ? ideas.filter((o) => o.depth === 'scan' && o.status !== 'researching') : s === 'Researching' ? ideas.filter((o) => o.depth === 'deep' || o.status === 'researching') : []
              return (
                <div key={s} onDragOver={(e) => { e.preventDefault(); setOver(s) }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); moveStage(e.dataTransfer.getData('text/plain'), s) }} className={cn('flex w-[252px] shrink-0 flex-col rounded-lg border bg-subtle transition-colors', over === s ? 'border-primary bg-primary-soft' : 'border-border')}>
                  <div className="flex items-center justify-between gap-2 border-b border-border px-2.5 py-2">
                    <span className="flex min-w-0 items-center gap-1.5"><span className="num font-mono text-[10px] text-muted-foreground">{String(STAGES.indexOf(s) + 1).padStart(2, '0')}</span><span className="truncate text-xs font-semibold">{s}</span><span className="num rounded-full bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">{list.length + extra.length}</span></span>
                    <Tooltip content="Stage requirements"><button aria-label={`Configure ${s}`} onClick={() => setCfgStage(s)} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"><Settings2 className="size-3.5" /></button></Tooltip>
                  </div>
                  <div className="flex min-h-28 flex-col gap-2 p-2">
                    {list.map((b) => <PipelineCard key={b.id} b={b} onDragStart={() => {}} />)}
                    {extra.map((o) => <button key={o.id} onClick={() => { set({ selectedOppId: o.id }); nav('opportunity-discovery') }} className="flex items-center justify-between gap-2 rounded-md border border-dashed border-border-strong bg-card px-2.5 py-1.5 text-left text-xs hover:bg-muted"><span className="min-w-0"><span className="block truncate font-medium">{o.name}</span><span className="text-[11px] text-muted-foreground">Opportunity · not a business</span></span><span className="num font-mono text-[11px]">{weighted(o.scores)}</span></button>)}
                    {list.length + extra.length === 0 && <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-border py-6 text-[11px] text-muted-foreground">Drop here</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
      {view === 'table' && (
        <Card><DataTable label="Businesses by stage" data={businesses} columns={[
          { key: 'name', header: 'Business', render: (_, b) => <button onClick={() => nav('business', b.id)} className="flex items-center gap-2 font-medium hover:underline"><BizMark biz={b} size={20} />{b.name}</button> },
          { key: 'stage', header: 'Stage', render: (_, b) => <Select ariaLabel={`Stage for ${b.name}`} className="h-7 w-44 text-xs" value={b.stage} onChange={(v) => moveStage(b.id, v)} options={STAGES.map((s) => ({ value: s, label: s }))} /> },
          { key: 'progress', header: 'Progress', render: (_, b) => <div className="flex w-24 items-center gap-2"><Progress value={b.progress ?? 0} /><span className="num font-mono text-[11px]">{b.progress === null ? "—" : `${b.progress}%`}</span></div> },
          { key: 'daysInStage', header: 'Time in stage', className: 'num font-mono text-xs', render: (_, b) => `${b.daysInStage} d` },
          { key: 'agentIds', header: 'Agents', render: (_, b) => <AgentStack ids={b.agentIds} /> },
          { key: 'budget', header: 'Spend / budget', className: 'num text-right font-mono text-xs', render: (_, b) => <>{usd(bizCost(b))} / {usd(b.budget)}</> },
          { key: 'mrr', header: 'Revenue', className: 'text-xs', render: (_, b) => b.kind === 'internal' ? 'Not commercial' : b.revenueConnected ? usd(b.mrr) : <BasisBadge basis="unknown" /> },
          { key: 'blockers', header: 'Blockers', className: 'max-w-48 text-xs text-warning', render: (_, b) => b.blockers[0] ?? <span className="text-muted-foreground">None</span> },
          { key: 'nextAction', header: 'Next recommended action', className: 'max-w-64 text-xs', render: (_, b) => b.nextAction || <span className="text-muted-foreground">—</span> },
        ]} /></Card>
      )}
      {view === 'timeline' && (
        <Card>
          <CardHeader><CardTitle>Lifecycle position</CardTitle><span className="text-[11.5px] text-muted-foreground">Where each business sits across the 15 stages. Filled segments are stages already passed.</span></CardHeader>
          <CardContent className="scroll-thin overflow-x-auto">
            <div className="min-w-[860px]">
              <div className="mb-2 grid items-end gap-px" style={{ gridTemplateColumns: `150px repeat(${STAGES.length}, 1fr)` }}><span />{STAGES.map((s, i) => <Tooltip key={s} content={s}><span className="label-caps cursor-help truncate text-center">{String(i + 1).padStart(2, '0')}</span></Tooltip>)}</div>
              {businesses.map((b) => { const idx = STAGES.indexOf(b.stage); return (
                <div key={b.id} className="grid items-center gap-px border-t border-border py-1.5" style={{ gridTemplateColumns: `150px repeat(${STAGES.length}, 1fr)` }}>
                  <button onClick={() => nav('business', b.id)} className="flex items-center gap-2 text-left text-[12.5px] font-medium hover:underline"><BizMark biz={b} size={18} /><span className="truncate">{b.name}</span></button>
                  {STAGES.map((s, i) => <Tooltip key={s} content={`${s}${i === idx ? ` · ${b.daysInStage} days` : ''}`}><button onClick={() => moveStage(b.id, s)} aria-label={`Move ${b.name} to ${s}`} className={cn('h-5 rounded-[3px] transition-colors', i < idx && idx < 13 ? 'bg-primary/25' : i === idx ? (STAGE_PHASE[s] === 'end' ? 'bg-muted-foreground' : 'bg-primary') : 'bg-muted hover:bg-border-strong')} /></Tooltip>)}
                </div>) })}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">{STAGES.map((s, i) => <span key={s}><span className="num font-mono">{String(i + 1).padStart(2, '0')}</span> {s}</span>)}</div>
            </div>
          </CardContent>
        </Card>
      )}
      {view === 'roadmap' && (
        <div className="grid gap-4 lg:grid-cols-3">
          {([['Now', 'This week'], ['Next', 'Within 30 days'], ['Later', 'Within 90 days']] as const).map(([h, sub], col) => (
            <Card key={h}><CardHeader><CardTitle>{h}</CardTitle><span className="text-[11.5px] text-muted-foreground">{sub}</span></CardHeader>
              <div>{businesses.map((b) => { const text = col === 0 ? b.nextAction || 'No next action recorded' : col === 1 ? (b.kind === 'internal' ? 'Monthly review measured by hours saved' : b.kind === 'proposed' ? 'Go or no-go after validation' : `Review milestone: ${REVIEW_MILESTONES[2].label.toLowerCase()} verified?`) : b.kind === 'internal' ? 'Adopt in every new frontend' : b.kind === 'proposed' ? `If launched: day ${reviewMilestoneDays(settings.reviewMilestoneDays, b.reviewMilestoneDays)[2]} paying customer review` : 'Decide category: Growth, Maintain, Experiment or Sunset'; return (
                <div key={b.id} className="flex items-start gap-2.5 border-b border-border px-3.5 py-2.5 last:border-0"><BizMark biz={b} size={20} /><div className="min-w-0 text-[12.5px]"><div className="font-medium">{b.name}</div><div className="text-xs text-muted-foreground">{text}</div></div></div>) })}</div>
            </Card>))}
        </div>
      )}
      <Dialog open={!!cfgStage} onOpenChange={(o) => !o && setCfgStage(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>{cfgStage}: stage requirements</DialogTitle><DialogDescription>One requirement per line. Changes are saved.</DialogDescription></DialogHeader>
          {cfg && <DialogBody className="space-y-3">
            <Field label="Entry requirements" htmlFor="cfg-entry"><Textarea id="cfg-entry" value={cfg.entry.join('\n')} onChange={(e) => upd('entry', e.target.value)} /></Field>
            <Field label="Exit criteria" htmlFor="cfg-exit"><Textarea id="cfg-exit" value={cfg.exit.join('\n')} onChange={(e) => upd('exit', e.target.value)} /></Field>
            <Field label="Required approvals" htmlFor="cfg-appr"><Textarea id="cfg-appr" className="min-h-10" value={cfg.approvals.join('\n')} onChange={(e) => upd('approvals', e.target.value)} placeholder="None" /></Field>
            <div><div className="mb-1 text-xs font-medium text-muted-foreground">Associated playbooks</div><div className="flex flex-wrap gap-1.5">{cfg.playbooks.length === 0 && <span className="text-xs text-muted-foreground">None</span>}{cfg.playbooks.map((id) => <button key={id} onClick={() => { set({ focusNodeId: id }); nav('playbooks') }}><Badge variant="outline" className="hover:bg-muted">{playbooks.find((p) => p.id === id)?.name ?? id}</Badge></button>)}</div></div>
          </DialogBody>}
          <DialogFooter><Button onClick={() => setCfgStage(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/* -------------------------------- Launch Factory ------------------------------- */
function launchPlan(name: string, description: string, isRG: boolean) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '')
  return isRG ? [
    ['Business name', 'Leakwatch'], ['Domain suggestions', 'leakwatch.example · getleakwatch.example · leakwatch-app.example (availability not checked in the prototype)'],
    ['Branding and positioning', '“Know that everyone with access is paying, and everyone paying has access.” Calm, precise, audit-style brand.'], ['Target customer', 'Solo founders and small SaaS teams billing through Stripe with home-built entitlement logic.'],
    ['Business model', 'Subscription SaaS with a free one-time audit as the entry offer.'], ['Pricing strategy', '$49 a month up to $20k MRR monitored, $149 above. Test $39 against $49, since the median stated price was $39.'],
    ['Technical architecture', 'Shared SaaS starter. Stripe read-only connection, entitlement adapter per customer, nightly reconciliation job, alerting by email.'], ['Development roadmap', 'Week 1: audit engine and findings grid. Week 2: alerts and onboarding. Week 3: second entitlement adapter.'],
    ['Validation plan', 'Completed (simulated): 27 sign-ups, 9 priced, 4 calls. Next proof needed: a real charge.'], ['Marketing strategy', 'Technical articles on webhook failure modes, published through Postpuffin and measured by Echofinch.'],
    ['Customer acquisition strategy', 'Free leak audit for the waitlist, then directories and portfolio cross-promotion.'], ['Financial projections', 'Projection: break-even at 5 customers on $232 a month operating cost. Base case 12 customers by month 6. These are assumptions, not forecasts of record.'],
    ['Operating budget', '$250 a month, reviewed on day 30.'], ['Success and failure criteria', 'Success: first paying customer by day 30, three by day 60. Failure: zero paying customers by day 60 triggers a pivot-or-sunset review.'],
  ] : [
    ['Business name', name], ['Domain suggestions', `${slug}.com · get${slug}.com · ${slug}.app (availability not checked in the prototype)`],
    ['Branding and positioning', 'To be drafted by the Business Strategist from your description.'], ['Target customer', 'Not yet defined. The plan assumes the customer implied by your description.'],
    ['Business model', 'Subscription SaaS on the shared starter.'], ['Pricing strategy', 'One paid plan at launch. Price to be tested, not assumed.'],
    ['Technical architecture', 'Shared SaaS starter: Next.js, Clerk, Neon, Stripe, Vercel, Sentry.'], ['Development roadmap', 'One core workflow in week 1. Everything else waits for a paying customer.'],
    ['Validation plan', 'None run. This idea was entered manually, so the plan includes a 7-day smoke test alongside the build.'], ['Marketing strategy', '30-day content calendar through Postpuffin, AI visibility baseline through Echofinch.'],
    ['Customer acquisition strategy', 'Directories, portfolio cross-promotion and one direct outreach experiment.'], ['Financial projections', 'Projection withheld. There is no demand evidence to base one on.'],
    ['Operating budget', 'Set below.'], ['Success and failure criteria', 'Success: first paying customer by day 30. Failure: none by day 60 triggers review.'],
  ].map(([k, v]) => [k, v.replace('your description', description ? 'your description' : 'a one-line brief')])
}

function LiveLaunchFactory() {
  const { businesses, nav } = useStore()
  const proposed = businesses.filter((b) => b.kind === 'proposed')
  const groups = ['Infrastructure', 'Application', 'Marketing', 'Ecosystem'] as const
  return (
    <>
      <PageHeader title="Launch" accent="Factory" desc="The standardized launch checklist for a validated venture. The factory tracks the work; your AI clients do it through their routines, and every purchase, publish or production release waits for your approval." />
      <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
        <Card>
          <CardHeader><CardTitle>Proposed ventures</CardTitle></CardHeader>
          {proposed.length === 0 ? <CardContent><Empty title="Nothing proposed">Proposed ventures come from setup or from the research routine. A venture launches after its validation experiment meets the criteria you approved.</Empty></CardContent> : <div>{proposed.map((b) => (
            <button key={b.id} onClick={() => nav('business', b.id)} className="flex w-full items-center gap-2.5 border-b border-border px-3.5 py-2.5 text-left text-[12.5px] last:border-0 hover:bg-subtle"><BizMark biz={b} size={22} /><span className="min-w-0 flex-1"><span className="block font-medium">{b.name}</span><span className="block truncate text-xs text-muted-foreground">{b.description}</span></span><StageBadge stage={b.stage} /></button>))}</div>}
          <CardContent className="border-t border-border text-xs text-muted-foreground">Simulated launch runs exist only with demo data. Nothing here buys a domain, deploys or publishes.</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Standardized launch checklist</CardTitle><Badge variant="outline">Template</Badge></CardHeader>
          <CardContent className="space-y-3">
            {LAUNCH_TASKS.length > 0 && <WorkflowGraph tasks={LAUNCH_TASKS} height={380} />}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{groups.map((g) => <div key={g}><div className="label-caps mb-1.5">{g}</div><ul className="space-y-1 text-xs text-muted-foreground">{LAUNCH_TASKS.filter((t) => t.group === g).map((t) => <li key={t.id} className="flex gap-1.5"><CircleDashed className="mt-0.5 size-3 shrink-0" />{t.name}</li>)}</ul></div>)}</div>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

export function LaunchFactory() {
  const demo = useStore((s) => s.settings.mode === 'demo')
  return demo ? <DemoLaunchFactory /> : <LiveLaunchFactory />
}

function DemoLaunchFactory() {
  const { runs, businesses, approvals, nav, set, createBusiness, launchBusiness, toast, updateBiz } = useStore()
  const launchRuns = runs.filter((r) => r.kind === 'launch')
  const [tab, setTab] = React.useState<string>(launchRuns[0]?.id ?? 'new')
  React.useEffect(() => { if (launchRuns[0] && tab === 'new' && launchRuns[0].status !== 'done') setTab(launchRuns[0].id) }, [launchRuns[0]?.id]) // eslint-disable-line
  const [source, setSource] = React.useState<'opportunity' | 'manual'>('opportunity')
  const [name, setName] = React.useState('')
  const [desc, setDesc] = React.useState('')
  const [budget, setBudget] = React.useState(250)
  const [planned, setPlanned] = React.useState(false)
  const rg = businesses.find((b) => b.id === 'leakwatch')!
  const launchAp = approvals.find((a) => a.id === 'ap-lw-launch')
  const isRG = source === 'opportunity'
  const rgLaunched = rg.kind === 'owned' || launchRuns.some((r) => r.bizId === 'leakwatch')
  const plan = launchPlan(isRG ? 'Leakwatch' : name || 'New business', desc, isRG)
  const groups = ['Infrastructure', 'Application', 'Marketing', 'Ecosystem'] as const
  const active = launchRuns.find((r) => r.id === tab)
  const go = async () => {
    if (isRG) { if (launchAp?.status === 'pending') { updateBiz('leakwatch', { budget }); useStore.getState().decideApproval('ap-lw-launch', 'approved') } }
    else { const id = await createBusiness(name.trim(), desc.trim(), budget); if (!id) return; launchBusiness(id); toast(`Launch started for ${name.trim()} (simulated)`) }
    setTimeout(() => { const r = useStore.getState().runs.find((x) => x.kind === 'launch'); if (r) setTab(r.id) }, 900)
  }
  return (
    <>
      <PageHeader title="Launch" accent="Factory" desc="Approve an opportunity or enter an idea. The factory writes a launch plan, then runs the standardized checklist as a live workflow with parallel tasks, dependencies, costs and approval gates.">
        <Badge variant="outline">Aspirational target: simple SaaS live within 24 hours of approval</Badge>
      </PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-1 border-b border-border">
        {launchRuns.map((r) => <button key={r.id} onClick={() => setTab(r.id)} className={cn('-mb-px flex h-8 items-center gap-1.5 border-b-2 px-2.5 text-[12.5px] font-medium', tab === r.id ? 'border-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>{r.status === 'running' ? <span className="live-dot size-1.5 rounded-full bg-primary" /> : r.status === 'done' ? <Check className="size-3.5 text-success" /> : <CircleDashed className="size-3.5" />}{r.title}</button>)}
        <button onClick={() => setTab('new')} className={cn('-mb-px flex h-8 items-center gap-1.5 border-b-2 px-2.5 text-[12.5px] font-medium', tab === 'new' ? 'border-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}><Rocket className="size-3.5" />New launch</button>
      </div>
      {active ? (
        <>
          <RunView run={active} height={560} />
          {active.status === 'done' && <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-success/40 bg-success-soft px-3.5 py-2.5 text-[12.5px]"><CheckCircle2 className="size-4 text-success" /><span><b>Launched, not validated commercially.</b> The product is live in the simulation with zero paying customers. The next stage needs acquisition experiments, and Revenue Generating needs a real charge.</span><Button size="sm" variant="outline" className="ml-auto" onClick={() => nav('business', active.bizId)}>Open the workspace<ArrowRight /></Button></div>}
        </>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>1. Choose what to launch</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Segmented ariaLabel="Source" value={source} onChange={(v) => { setSource(v); setPlanned(false) }} options={[{ value: 'opportunity', label: 'Existing opportunity' }, { value: 'manual', label: 'Enter a new idea' }]} />
                {isRG ? (
                  <div className="rounded-md border border-border p-3">
                    <div className="mb-1 flex items-center gap-2"><BizMark biz={rg} size={22} /><span className="font-semibold">Leakwatch</span><StageBadge stage={rg.stage} /></div>
                    <p className="text-xs text-muted-foreground">{rg.description}</p>
                    {!launchAp && !rgLaunched && <div className="mt-2.5 rounded bg-warning-soft p-2 text-xs text-warning">Not validated yet. A launch request appears after the validation experiment finishes. <button className="underline" onClick={() => nav('idea-of-the-week')}>Go to Idea of the Week</button></div>}
                    {rgLaunched && <div className="mt-2.5 rounded bg-success-soft p-2 text-xs text-success">Already launched in this session. See the run tab above.</div>}
                  </div>
                ) : (
                  <>
                    <Field label="Business name" htmlFor="lf-name"><Input id="lf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: ChangelogPilot" /></Field>
                    <Field label="What it does and for whom" htmlFor="lf-desc"><Textarea id="lf-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="One or two sentences" /></Field>
                    <div className="rounded bg-warning-soft p-2 text-xs text-warning">A manually entered idea skips validation. The plan will say so, and the business stays an Experiment until someone pays.</div>
                  </>
                )}
                <Button className="w-full" variant="outline" disabled={!isRG && !name.trim()} onClick={() => setPlanned(true)}><Sparkles />Generate launch plan</Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>3. Approve and execute</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Field label="Monthly operating budget ($)" htmlFor="lf-budget" hint="Agents cannot exceed this without a new approval."><Input id="lf-budget" type="number" min={0} step={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))} /></Field>
                <DL rows={[['Tasks', `${LAUNCH_TASKS.length} across 4 workstreams`], ['External spend', <span className="num font-mono">{usd(LAUNCH_TASKS.reduce((s, t) => s + t.cost, 0), { cents: true })} one-time (domain)</span>], ['Metered AI cost', '$0. Agents run on your AI subscriptions'], ['Approval gates', 'Domain purchase, production release'], ['External actions', 'None. This is a simulation.']]} />
                <Button className="w-full" disabled={!planned || (isRG && (launchAp?.status !== 'pending' || rgLaunched)) || (!isRG && !name.trim())} onClick={go}><Rocket />Approve and launch (simulated)</Button>
                {isRG && launchAp?.status === 'pending' && <button className="w-full text-center text-xs text-primary hover:underline" onClick={() => { set({ focusApprovalId: 'ap-lw-launch' }); nav('approvals') }}>Or review the full request in the Approval Center</button>}
              </CardContent>
            </Card>
          </div>
          <div className="min-w-0 space-y-4">
            <Card>
              <CardHeader><CardTitle>2. Launch plan</CardTitle>{planned && <Badge variant="outline">AI-generated draft</Badge>}</CardHeader>
              {planned ? <div className="grid md:grid-cols-2">{plan.map(([k, v], i) => <div key={k} className={cn('border-b border-border px-3.5 py-2.5 md:[&:nth-child(odd)]:border-r', i >= plan.length - 2 && 'md:border-b-0')}><div className="label-caps mb-0.5 flex items-center gap-2">{k}{k === 'Financial projections' && <BasisBadge basis="projection" />}</div><p className="text-[12.5px] leading-relaxed">{v}</p></div>)}</div> : <CardContent><Empty title="No plan yet">Choose an opportunity or enter an idea, then generate the plan. It covers name, domain, positioning, customer, model, pricing, architecture, roadmap, validation, marketing, acquisition, projections, budget and success criteria.</Empty></CardContent>}
            </Card>
            <Card>
              <CardHeader><CardTitle>Standardized launch checklist</CardTitle><span className="text-[11.5px] text-muted-foreground">Runs as a dependency graph. Independent tasks execute in parallel.</span></CardHeader>
              <CardContent className="space-y-3">
                <WorkflowGraph tasks={LAUNCH_TASKS} height={380} />
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{groups.map((g) => <div key={g}><div className="label-caps mb-1.5">{g}</div><ul className="space-y-1 text-xs text-muted-foreground">{LAUNCH_TASKS.filter((t) => t.group === g).map((t) => <li key={t.id} className="flex gap-1.5"><CircleDashed className="mt-0.5 size-3 shrink-0" />{t.name}</li>)}</ul></div>)}</div>
                <p className="text-xs text-muted-foreground">The 24-hour target applies to simple products built on the shared starter. Products that need new integrations, compliance review or custom data models will take longer, and the plan says so when it applies.</p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
