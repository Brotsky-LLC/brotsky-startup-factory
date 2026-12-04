'use client'
import { ASSET_REUSE, CHANNELS, CONTENT_CALENDAR, CROSS_PROMOS, HISTORY, MONTHS_PAST, SHARED_COSTS } from '@/lib/live'
import Link from 'next/link'
import * as React from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, Check, ExternalLink, Flag, FlaskConical, Loader2, Plus, Send, Sparkles, Wrench } from 'lucide-react'
import { AgentChip, AIBrief, AXIS, BasisBadge, BizMark, BizName, ChartTip, Empty, GRID, HealthDot, Legend, PageHeader, Segmented, Stat, StatGrid } from '@/components/common'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/kit/dialog'
import { Field, Input, Textarea } from '@/components/kit/input'
import { Select } from '@/components/kit/select'
import { DataTable, type DataColumn } from '@/components/kit/data-table'
import { Tooltip } from '@/components/kit/tooltip'
import { type Business } from '@/data/core'
import { EXPERIMENT_STAGES, type Experiment } from '@/data/misc'
import { bizCost, hasHistory, isCommercial, isOperating, knownSum, sharedTotal, simCustomers, simMrr, totals } from '@/lib/metrics'
import { cn, num, pct, sum, usd } from '@/lib/utils'
import { useStore } from '@/store'
import { RevenueCell, ScenarioNote, useDemo } from './command'

const useList = (bizId?: string) => {
  const { businesses, scope } = useStore()
  const id = bizId ?? (scope === 'all' ? undefined : scope)
  return { list: businesses.filter((b) => (id ? b.id === id : isOperating(b))), single: id ? businesses.find((b) => b.id === id) : undefined }
}
const hueColor = (b: { hue: number }) => `oklch(0.66 0.14 ${b.hue})`
const hasGrowth = <T extends Business>(b: T): b is T & { growth: NonNullable<Business['growth']> } => !!b.growth
const hasEng = <T extends Business>(b: T): b is T & { eng: NonNullable<Business['eng']> } => !!b.eng

/* ----------------------------------- Growth ----------------------------------- */
function ExperimentDialog({ open, onOpenChange, defaultBiz }: { open: boolean; onOpenChange: (o: boolean) => void; defaultBiz?: string }) {
  const { businesses, addExperiment } = useStore()
  const owned = businesses.filter(isCommercial)
  const [f, setF] = React.useState({ biz: defaultBiz ?? owned[0]?.id ?? '', name: '', channel: CHANNELS[0], hypothesis: '', budget: 30, success: '' })
  const [saving, setSaving] = React.useState(false)
  React.useEffect(() => { if (open) setF((x) => ({ ...x, biz: defaultBiz ?? x.biz })) }, [open, defaultBiz])
  const ok = f.name.trim() && f.hypothesis.trim() && f.success.trim()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Propose a growth experiment</DialogTitle><DialogDescription>An agent runs it after you approve. Success is defined before it starts and is measured in sign-ups and paying customers.</DialogDescription></DialogHeader>
        <form onSubmit={async (e) => {
          e.preventDefault()
          if (!ok || saving) return
          setSaving(true)
          const saved = await addExperiment({ ...f, spent: 0, status: 'Proposed', leads: 0, signups: 0, paid: null, agentId: 'marketing' })
          setSaving(false)
          if (saved) { onOpenChange(false); setF((x) => ({ ...x, name: '', hypothesis: '', success: '' })) }
        }} className="contents">
          <DialogBody className="grid gap-3 sm:grid-cols-2">
            <Field label="Business" htmlFor="ex-biz"><Select id="ex-biz" value={f.biz} onChange={(v) => setF({ ...f, biz: v })} options={owned.map((b) => ({ value: b.id, label: b.name }))} /></Field>
            <Field label="Channel" htmlFor="ex-ch"><Select id="ex-ch" value={f.channel} onChange={(v) => setF({ ...f, channel: v })} options={CHANNELS.map((c) => ({ value: c, label: c }))} /></Field>
            <Field label="Acquisition opportunity" htmlFor="ex-name" className="sm:col-span-2"><Input id="ex-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="For example: partner newsletter swap" /></Field>
            <Field label="Hypothesis" htmlFor="ex-hyp" className="sm:col-span-2"><Textarea id="ex-hyp" value={f.hypothesis} onChange={(e) => setF({ ...f, hypothesis: e.target.value })} placeholder="If we do X for audience Y, Z will happen because…" /></Field>
            <Field label="Budget ($)" htmlFor="ex-budget"><Input id="ex-budget" type="number" min={0} value={f.budget} onChange={(e) => setF({ ...f, budget: Number(e.target.value) })} /></Field>
            <Field label="Success criteria" htmlFor="ex-success"><Input id="ex-success" value={f.success} onChange={(e) => setF({ ...f, success: e.target.value })} placeholder="For example: 2 paying customers in 21 days" /></Field>
          </DialogBody>
          <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={!ok || saving}>Propose experiment</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ExperimentCard({ e }: { e: Experiment }) {
  const { updateExperiment, toast, emergencyStop, approvals, set, nav, settings } = useStore()
  const approval = approvals.find((a) => a.id === `ap-exp-${e.id}`)
  const needsApproval = e.status === 'Proposed' && e.budget > 0 && (settings.mode === 'live' || !!approval)
  const next = () => {
    if (needsApproval && approval) {
      set({ focusApprovalId: approval.id })
      nav('approvals')
      return
    }
    if (emergencyStop) return toast('Emergency stop is on.', 'danger')
    const i = EXPERIMENT_STAGES.indexOf(e.status)
    if (e.status === 'Measuring') updateExperiment(e.id, { status: 'Completed', recommendation: e.signups >= 4 ? 'Modify' : 'Discontinue', result: `${e.signups} sign-ups for ${usd(e.spent)}. Paid conversions: ${e.paid === null ? 'unverified' : e.paid}.` })
    else updateExperiment(e.id, { status: EXPERIMENT_STAGES[i + 1] })
  }
  const label = needsApproval ? (approval ? 'Review approval' : 'Request approval') : { Proposed: 'Approve', Approved: 'Start', Running: 'Stop and measure', Measuring: 'Record result', Completed: '' }[e.status]
  return (
    <div className={cn('rounded-md border bg-card p-2.5 text-[12.5px]', e.status === 'Proposed' ? 'border-dashed border-border-strong' : 'border-border')}>
      <div className="flex items-start justify-between gap-2"><span className="font-medium leading-snug">{e.name}</span>{e.simulated && <Badge variant="sim">Sim</Badge>}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted-foreground"><BizName id={e.biz} /><Badge variant="outline">{e.channel}</Badge></div>
      <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{e.hypothesis}</p>
      <div className="mt-2 grid grid-cols-4 gap-1 rounded bg-subtle px-2 py-1.5 text-center">
        {[['Spent', `${usd(e.spent)}/${usd(e.budget)}`], ['Leads', e.leads], ['Sign-ups', e.signups], ['Paid', e.paid === null ? '?' : e.paid]].map(([k, v]) => <div key={k as string}><div className="num font-mono text-xs font-medium">{v}</div><div className="text-[10px] text-muted-foreground">{k}</div></div>)}
      </div>
      <div className="mt-1.5 flex items-start gap-1.5 text-[11.5px]"><Flag className="mt-0.5 size-3 shrink-0 text-muted-foreground" /><span>{e.success}</span></div>
      {e.result && <p className="mt-1.5 border-t border-border pt-1.5 text-[11.5px] leading-snug">{e.result}</p>}
      <div className="mt-2 flex items-center justify-between gap-2">
        {e.status === 'Completed' ? (
          <div className="flex items-center gap-1.5"><span className="text-[11px] text-muted-foreground">Recommendation</span><Select ariaLabel="Recommendation" className="h-6 text-[11px]" value={e.recommendation ?? 'Modify'} onChange={(v) => updateExperiment(e.id, { recommendation: v })} options={[{ value: 'Scale', label: 'Scale' }, { value: 'Modify', label: 'Modify' }, { value: 'Discontinue', label: 'Discontinue' }]} /></div>
        ) : <Button size="xs" variant={e.status === 'Proposed' ? 'default' : 'outline'} onClick={next}>{label}<ArrowRight /></Button>}
        <AgentChip id={e.agentId} className="text-[11px] text-muted-foreground" />
      </div>
    </div>
  )
}

export function GrowthPanel({ bizId }: { bizId?: string }) {
  const { scenario, experiments, businesses, nav, executePlaybook } = useStore()
  const { list, single } = useList(bizId)
  const commercial = list.filter((b) => b.kind !== 'internal')
  const [open, setOpen] = React.useState(false)
  const demo = useDemo()
  const sim = scenario === 'sim' && demo
  const tracked = commercial.filter(hasGrowth)
  const gb = tracked.length ? (demo ? 'sample' : 'actual') : undefined
  const g = { visits: sum(tracked.map((b) => b.growth.visits)), leads: sum(tracked.map((b) => b.growth.leads)), signups: sum(tracked.map((b) => b.growth.signups)), activated: sum(tracked.map((b) => b.growth.activated)) }
  const gv = (v: number) => (tracked.length ? num(v) : '—')
  const t = totals(list, sim ? 'sim' : 'actual')
  const allConn = commercial.length > 0 && commercial.every((b) => b.revenueConnected)
  const paid = sim ? t.customers : allConn ? sum(commercial.map((b) => b.customers ?? 0)) : null
  const pb = sim ? 'sim' : paid === null ? 'unknown' : 'actual'
  const spend = knownSum(commercial.map((b) => b.costs?.marketing))
  const funnel = [['Visits', g.visits], ['Qualified leads', g.leads], ['Sign-ups', g.signups], ['Activated', g.activated], ['Paying customers', paid]] as const
  const sources: Record<string, number> = {}
  tracked.forEach((b) => Object.entries(b.growth.sources).forEach(([k, v]) => { sources[k] = (sources[k] ?? 0) + v }))
  const srcData = Object.entries(sources).sort((a, b) => b[1] - a[1]).map(([name, visits]) => ({ name, visits, signups: Math.round((visits / Math.max(1, g.visits)) * g.signups) }))
  const exps = experiments.filter((e) => list.some((b) => b.id === e.biz))
  const avg = (k: 'aiVisibility' | 'organic') => (tracked.length ? Math.round(sum(tracked.map((b) => b.growth[k])) / tracked.length) : null)
  return (
    <>
      <ScenarioNote />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-[12.5px]">
        <span><b>Building is not the constraint. Paying customers are.</b> <span className="text-muted-foreground">Traffic, impressions and engagement are tracked here as inputs. None of them is reported as success.</span></span>
        <Button size="sm" onClick={() => setOpen(true)}><Plus />New experiment</Button>
      </div>
      <StatGrid>
        <Stat label="Paying customers" value={num(paid)} basis={commercial.length || sim ? pb : undefined} sub={!commercial.length ? 'No commercial businesses yet' : paid === null ? 'No billing source connected' : sim ? 'Base case, six months out' : 'Verified charges'} />
        <Stat label="Free-to-paid conversion" value={paid === null || !g.signups ? '—' : pct((paid / g.signups) * 100, 1)} basis={pb} sub="Paying customers ÷ sign-ups" />
        <Stat label="Customer acquisition cost" value={paid && spend !== null ? usd(Math.round((spend * (sim ? 6 : 1)) / paid)) : '—'} basis={pb} sub={spend === null ? 'No marketing spend recorded' : `${usd(spend)} a month marketing spend (est.)`} />
        <Stat label="Customer lifetime value" value="—" basis={sim ? 'sim' : 'unknown'} sub="Needs retention history" />
        <Stat label="Retention" value="—" basis={sim ? 'sim' : 'unknown'} sub="Needs two billing cycles" />
        <Stat label="Churn" value="—" basis={sim ? 'sim' : 'unknown'} sub="Needs two billing cycles" />
        <Stat label="Website traffic" value={gv(g.visits)} basis={gb} sub={tracked.length ? 'Visits, last 30 days' : 'Needs an analytics source'} />
        <Stat label="Qualified leads" value={gv(g.leads)} basis={gb} sub={tracked.length ? 'Matched the customer profile' : 'Not tracked yet'} />
        <Stat label="Sign-ups" value={gv(g.signups)} basis={gb} sub={tracked.length ? 'Accounts created' : 'Not tracked yet'} />
        <Stat label="Activation rate" value={g.signups ? pct((g.activated / g.signups) * 100) : '—'} basis={gb} sub={tracked.length ? `${g.activated} reached first value` : 'Not tracked yet'} />
        <Stat label="Organic search visibility" value={avg('organic') ?? '—'} basis={gb} sub={tracked.length ? 'Index 0 to 100' : 'Needs a search console source'} />
        <Stat label="AI search visibility" value={avg('aiVisibility') ?? '—'} basis={gb} sub={tracked.length ? 'Mention rate %' : 'Needs a visibility source'} />
      </StatGrid>

      <Card className="mt-4">
        <CardHeader><CardTitle><Flag />First Paying Customer milestone</CardTitle><span className="text-[11.5px] text-muted-foreground">One real charge from a non-affiliated customer. Target: day 30 after launch.</span></CardHeader>
        <div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-5">
          {(single ? [single] : businesses.filter((b) => b.kind === 'owned' || b.kind === 'proposed')).length === 0 && <div className="bg-card p-3.5 sm:col-span-2 xl:col-span-5"><Empty title="No owned or proposed businesses yet">The milestone is tracked for each business you own once it is accepted into the portfolio.</Empty></div>}
          {(single ? [single] : businesses.filter((b) => b.kind === 'owned' || b.kind === 'proposed')).map((b) => {
            const status = b.kind === 'proposed' ? 'Not launched' : !b.revenueConnected ? 'Unverified' : (b.customers ?? 0) > 0 ? 'Reached' : 'Not yet'
            const hasExp = experiments.some((e) => e.biz === b.id && (e.status === 'Running' || e.status === 'Measuring' || e.status === 'Approved'))
            return (
              <div key={b.id} className="flex flex-col gap-1.5 bg-card p-3">
                <div className="flex items-center justify-between gap-2"><BizName id={b.id} className="text-[12.5px] font-medium" />{b.simulated && <Badge variant="sim">Sim</Badge>}</div>
                <Badge variant={status === 'Reached' ? 'success' : status === 'Unverified' ? 'dashed' : status === 'Not yet' ? 'warning' : 'default'} className="self-start">{status}</Badge>
                <p className="text-[11.5px] leading-snug text-muted-foreground">{status === 'Unverified' ? 'Connect a billing source to verify. Not assumed either way.' : status === 'Not yet' ? `Day ${b.ageDays ?? 0} of 30. ${sim ? 'Scenario shows ' + simCustomers(b) + ' in six months.' : 'Zero charges on record.'}` : status === 'Not launched' ? 'Proposed venture. Milestone opens at launch.' : 'Verified in Stripe.'}</p>
                {b.kind === 'owned' && !hasExp && demo && <Button variant="outline" size="xs" className="self-start" onClick={() => { executePlaybook('pb-first-customer', b.id); nav('playbooks') }}>Run first-customer playbook</Button>}
                {hasExp && <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><span className="live-dot size-1.5 rounded-full bg-primary" />Experiment in progress</span>}
              </div>
            )
          })}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Acquisition funnel</CardTitle><span className="text-[11.5px] text-muted-foreground">{single ? single.name : 'Whole portfolio'} · last 30 days</span></CardHeader>
          <CardContent className="space-y-2">
            {!tracked.length && <p className="rounded-md border border-dashed border-border-strong p-2.5 text-xs text-muted-foreground">No funnel data yet. Visits, leads and sign-ups appear when an analytics source reports them. AI clients cannot write them, and paying customers come only from billing.</p>}
            {tracked.length > 0 && funnel.map(([label, v], i) => { const prev = i > 0 ? funnel[i - 1][1] : null; const w = v === null ? 100 : Math.max(2, (v / Math.max(1, g.visits)) * 100); const isPaid = i === 4; return (
              <div key={label} className="grid grid-cols-[120px_1fr_64px] items-center gap-3 text-[12.5px]">
                <span className={cn(isPaid && 'font-semibold')}>{label}</span>
                <div className="h-6 overflow-hidden rounded-[3px] bg-subtle">{v === null ? <div className="flex h-full items-center border border-dashed border-border-strong px-2 text-[11px] text-muted-foreground">Unverified. No billing source connected.</div> : <div className={cn('flex h-full items-center rounded-[3px] px-2', isPaid ? (sim ? 'sim-hatch bg-sim/30' : 'bg-success') : 'bg-primary/70')} style={{ width: `${w}%`, opacity: isPaid ? 1 : 1 - i * 0.14 }}><span className="num font-mono text-[11px] font-medium">{num(v)}</span></div>}</div>
                <span className="num text-right font-mono text-[11px] text-muted-foreground">{prev && v !== null ? pct((v / prev) * 100, 1) : i === 0 ? '100%' : '—'}</span>
              </div>) })}
            <p className="pt-1 text-[11.5px] text-muted-foreground">Step conversion is shown at right. The funnel ends at paying customers because that is the only stage that counts.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Traffic sources and attribution</CardTitle><Legend items={[{ label: 'Visits', color: 'var(--chart-6)' }, { label: 'Sign-ups (attributed)', color: 'var(--chart-1)' }]} /></CardHeader>
          <CardContent>
            {srcData.length === 0 ? <div className="flex h-44 items-center justify-center rounded-md border border-dashed border-border-strong px-6 text-center text-xs text-muted-foreground">No traffic data yet. Sources appear when an analytics integration reports visits.</div> : <div className="h-44"><ResponsiveContainer width="100%" height="100%"><BarChart data={srcData} layout="vertical" margin={{ top: 0, right: 8, left: 28, bottom: 0 }}><CartesianGrid {...GRID} horizontal={false} vertical /><XAxis type="number" {...AXIS} /><YAxis type="category" dataKey="name" {...AXIS} width={86} /><RTooltip content={<ChartTip />} cursor={{ fill: 'var(--muted)' }} /><Bar dataKey="visits" name="Visits" fill="var(--chart-6)" barSize={7} radius={2} isAnimationActive={false} /><Bar dataKey="signups" name="Sign-ups" fill="var(--chart-1)" barSize={7} radius={2} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>}
            <p className="mt-2 text-[11.5px] text-muted-foreground">Sign-up attribution is last-touch{demo ? ' (demo data)' : ''}. Paid attribution by source needs a billing connection and is not shown.</p>
          </CardContent>
        </Card>
      </div>

      {!single && (
        <Card className="mt-4"><CardHeader><CardTitle>Funnel by business</CardTitle></CardHeader>
          <DataTable label="Funnel by business" data={commercial} emptyState={<Empty title="No commercial businesses yet" />} columns={[
            { key: 'name', header: 'Business', render: (_, b) => <BizName id={b.id} className="font-medium" /> },
            { key: 'growth.visits', header: 'Visits', className: 'num text-right font-mono', render: (_, b) => num(b.growth?.visits) },
            { key: 'growth.leads', header: 'Leads', className: 'num text-right font-mono', render: (_, b) => num(b.growth?.leads) },
            { key: 'growth.signups', header: 'Sign-ups', className: 'num text-right font-mono', render: (_, b) => num(b.growth?.signups) },
            { key: 'activation', header: 'Activation', className: 'num text-right font-mono', render: (_, b) => b.growth?.signups ? pct((b.growth.activated / b.growth.signups) * 100) : '—' },
            { key: 'customers', header: 'Paying customers', className: 'text-right', render: (_, b) => <RevenueCell b={b} kind="customers" /> },
            { key: 'growth.aiVisibility', header: 'AI visibility', className: 'num text-right font-mono', render: (_, b) => b.growth ? `${b.growth.aiVisibility}%` : '—' },
            { key: 'growth.organic', header: 'Organic', className: 'num text-right font-mono', render: (_, b) => num(b.growth?.organic) },
            { key: 'experiments', header: 'Experiments', className: 'num font-mono text-xs', render: (_, b) => `${experiments.filter((e) => e.biz === b.id && e.status !== 'Completed').length} open` },
          ]} /></Card>
      )}

      <div className="mt-5 mb-2 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Growth experiments</h2><span className="text-[11.5px] text-muted-foreground">Identify → hypothesize → budget → define success → execute → measure → scale, modify or stop</span></div>
      <div className="scroll-thin -mx-4 overflow-x-auto px-4 pb-2 lg:-mx-6 lg:px-6">
        <div className="grid min-w-[1100px] grid-cols-5 gap-2.5">
          {EXPERIMENT_STAGES.map((s) => { const col = exps.filter((e) => e.status === s); return (
            <div key={s} className="rounded-lg border border-border bg-subtle"><div className="flex items-center gap-1.5 border-b border-border px-2.5 py-2 text-xs font-semibold">{s}<span className="num rounded-full bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">{col.length}</span></div>
              <div className="flex min-h-24 flex-col gap-2 p-2">{col.map((e) => <ExperimentCard key={e.id} e={e} />)}{col.length === 0 && <div className="py-6 text-center text-[11px] text-muted-foreground">None</div>}</div></div>) })}
        </div>
      </div>
      <ExperimentDialog open={open} onOpenChange={setOpen} defaultBiz={single && isCommercial(single) ? single.id : undefined} />
    </>
  )
}
export function Growth() {
  return <><PageHeader title="Growth &" accent="Acquisition" desc="The strategic problem for the portfolio. Every experiment, funnel and milestone here points at one outcome: a customer who pays." /><GrowthPanel /></>
}

/* --------------------------------- Engineering -------------------------------- */
export function EngineeringWorkspaceLink({ businessId }: { businessId: string }) {
  return <Button asChild variant="outline" size="sm">
    <Link href={`/engineering?business=${encodeURIComponent(businessId)}`}>Open engineering workspace<ArrowRight /></Link>
  </Button>
}

export function EngineeringPanel({ bizId }: { bizId?: string }) {
  const { remediations, dispatchRemediation, businesses } = useStore()
  const { list, single } = useList(bizId)
  const demo = useDemo()
  if (!demo && bizId) return <Card><CardContent className="space-y-2 p-3.5">
    <p className="text-sm text-muted-foreground">See open pull requests, CI blockers, and merge metrics for this business.</p>
    <EngineeringWorkspaceLink businessId={bizId} />
  </CardContent></Card>
  const soft = list.filter(hasEng)
  const s = (k: 'openPRs' | 'brokenCI' | 'conflicts' | 'mergedMo' | 'ciSpend' | 'prodErrors' | 'maintenanceRuns') => sum(soft.map((b) => b.eng[k]))
  const avg = (k: 'coverage' | 'debt') => (soft.length ? Math.round(sum(soft.map((b) => b.eng[k])) / soft.length) : 0)
  const weeks = ['Oct 26', 'Nov 2', 'Nov 9', 'Nov 16', 'Nov 23', 'Nov 30']
  const velocity = weeks.map((w, i) => ({ week: w, ...Object.fromEntries(soft.map((b) => [b.id, Math.max(0, Math.round((b.eng.mergedMo / 4.3) * (0.75 + ((i * 7 + b.hue) % 10) / 20)))])) }))
  const queue = remediations.filter((r) => list.some((b) => b.id === r.biz))
  const worst = [...soft].sort((a, b) => b.eng.brokenCI * 3 + b.eng.conflicts * 2 + b.eng.prodErrors - (a.eng.brokenCI * 3 + a.eng.conflicts * 2 + a.eng.prodErrors))[0]
  if (!soft.length) return <Empty title="No engineering data yet">{single ? `${single.name} has no repository data.` : 'No business reports repository data.'} Pull requests, CI, deploys and errors appear when a code host or CI integration reports them. AI clients cannot invent them.</Empty>
  const mergeboat = businesses.find((b) => b.id === 'mergeboat')
  return (
    <>
      {demo && mergeboat && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-[12.5px]">
        <span className="flex items-center gap-2"><BizMark biz={mergeboat} size={18} /><span>Portfolio summary powered by <b>Mergeboat</b>. <span className="text-muted-foreground">Detailed pull request operations stay in Mergeboat.</span></span></span>
        <Button asChild variant="outline" size="sm"><a href="https://mergeboat.example" target="_blank" rel="noreferrer">Open Mergeboat<ExternalLink /></a></Button>
      </div>}
      <StatGrid className="xl:grid-cols-5">
        <Stat label="Open pull requests" value={s('openPRs')} basis={demo ? 'sample' : 'actual'} />
        <Stat label="Broken CI checks" value={s('brokenCI')} tone={s('brokenCI') ? 'danger' : undefined} sub={s('brokenCI') ? 'Blocking merges' : 'All green'} />
        <Stat label="Merge conflicts" value={s('conflicts')} tone={s('conflicts') ? 'warning' : undefined} />
        <Stat label="Merged PRs this month" value={s('mergedMo')} sub="Engineering velocity" />
        <Stat label="CI expenditure" value={usd(s('ciSpend'))} basis="estimate" sub="This month" />
        <Stat label="Deployment health" value={`${soft.filter((b) => b.eng.deploy === 'healthy').length} of ${soft.filter((b) => b.eng.deploy !== 'none').length}`} sub="Production deploys healthy" tone={soft.some((b) => b.eng.deploy === 'degraded') ? 'warning' : 'success'} />
        <Stat label="Production errors" value={s('prodErrors')} sub="Last 7 days" tone={s('prodErrors') > 5 ? 'warning' : undefined} />
        <Stat label="Automated maintenance" value={s('maintenanceRuns')} sub="Agent runs this month" />
        <Stat label="Test coverage" value={`${avg('coverage')}%`} sub="Average across repositories" />
        <Stat label="Technical debt" value={avg('debt')} sub="Index 0 to 100, lower is better" />
      </StatGrid>
      {demo && !single && worst && (worst.eng.brokenCI > 0 || worst.eng.prodErrors > 3) && (
        <AIBrief className="mt-4" title="Bottleneck"><p><b>{worst.name}</b> is the engineering bottleneck: {worst.eng.brokenCI} broken checks, {worst.eng.conflicts} conflicts and {worst.eng.prodErrors} production errors. Most of its errors trace to one slow query with a tested fix waiting for approval. Clearing the two broken checks unblocks {worst.eng.openPRs} open pull requests.</p></AIBrief>
      )}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader><CardTitle>By business</CardTitle></CardHeader>
          <DataTable label="Engineering by business" data={soft} columns={[
            { key: 'name', header: 'Business', render: (_, b) => <BizName id={b.id} className="font-medium" /> },
            { key: 'eng.openPRs', header: 'Open PRs', className: 'num text-right font-mono' },
            { key: 'eng.brokenCI', header: 'Broken CI', className: 'num text-right font-mono', render: (v: number) => <span className={cn(v > 0 && 'font-semibold text-danger')}>{v}</span> },
            { key: 'eng.conflicts', header: 'Conflicts', className: 'num text-right font-mono', render: (v: number) => <span className={cn(v > 0 && 'text-warning')}>{v}</span> },
            { key: 'eng.mergedMo', header: 'Merged', className: 'num text-right font-mono' },
            { key: 'eng.ciSpend', header: 'CI spend', className: 'num text-right font-mono', render: (v) => usd(v) },
            { key: 'eng.deploy', header: 'Deploy', render: (_, b) => <>{b.eng.deploy === 'none' ? <span className="text-muted-foreground">Library</span> : <HealthDot health={b.eng.deploy === 'healthy' ? 'healthy' : 'watch'} label={false} />}<span className="ml-1.5 capitalize">{b.eng.deploy === 'none' ? '' : b.eng.deploy}</span></> },
            { key: 'eng.prodErrors', header: 'Errors', className: 'num text-right font-mono' },
            { key: 'eng.coverage', header: 'Coverage', className: 'num text-right font-mono', render: (v) => `${v}%` },
            { key: 'eng.debt', header: 'Debt', className: 'num text-right font-mono' },
            { key: 'link', header: 'Link', headerClassName: '[&>div]:sr-only', render: (_, b) => <Tooltip content="Open in Mergeboat"><a href="https://mergeboat.example" target="_blank" rel="noreferrer" aria-label={`Open ${b.name} in Mergeboat`} className="text-muted-foreground hover:text-foreground"><ExternalLink className="size-3.5" /></a></Tooltip> },
          ]} />
        </Card>
        <Card>
          <CardHeader><CardTitle>Merged pull requests per week</CardTitle><BasisBadge basis={demo ? 'sample' : 'estimate'} /></CardHeader>
          <CardContent><div className="h-48"><ResponsiveContainer width="100%" height="100%"><BarChart data={velocity} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}><CartesianGrid {...GRID} /><XAxis dataKey="week" {...AXIS} /><YAxis {...AXIS} /><RTooltip content={<ChartTip />} cursor={{ fill: 'var(--muted)' }} />{soft.map((b) => <Bar key={b.id} dataKey={b.id} name={b.name} stackId="a" fill={hueColor(b)} barSize={22} isAnimationActive={false} />)}</BarChart></ResponsiveContainer></div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">{soft.map((b) => <span key={b.id} className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: hueColor(b) }} />{b.name}</span>)}</div></CardContent>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader><CardTitle><Wrench />AI-assisted remediation</CardTitle><span className="text-[11.5px] text-muted-foreground">Dispatch to a coding agent. QA verifies on a preview before anything is marked fixed.</span></CardHeader>
        {queue.length === 0 ? <div className="p-3.5"><Empty title="Nothing to remediate" /></div> : (
          <DataTable label="Remediation queue" data={queue} columns={[
            { key: 'issue', header: 'Issue', className: 'font-medium' },
            { key: 'type', header: 'Type', render: (_, r) => <Badge variant={r.type === 'Broken CI' ? 'danger' : r.type === 'Merge conflict' ? 'warning' : 'default'}>{r.type}</Badge> },
            { key: 'biz', header: 'Business', render: (_, r) => <BizName id={r.biz} /> },
            { key: 'ref', header: 'Reference', className: 'num font-mono text-xs text-muted-foreground' },
            { key: 'status', header: 'Status', render: (_, r) => r.status === 'open' ? <Badge>Open</Badge> : r.status === 'dispatched' ? <Badge variant="primary"><Loader2 className="animate-spin" />Agent working</Badge> : r.status === 'verifying' ? <Badge variant="info"><Loader2 className="animate-spin" />QA verifying</Badge> : <Badge variant="success"><Check />Verified</Badge> },
            { key: 'action', header: 'Action', className: 'text-right', render: (_, r) => r.status === 'open' ? <Button variant="outline" size="xs" onClick={() => dispatchRemediation(r.id)}><Send />Dispatch agent</Button> : <span className="text-[11px] text-muted-foreground">{r.status === 'verified' ? 'Ready to merge' : 'Simulated'}</span> },
          ]} />)}
      </Card>
    </>
  )
}
export function Engineering() {
  return <><PageHeader title="Engineering" accent="Operations" desc="Where engineering is stuck across the portfolio, and what agents are doing about it." /><EngineeringPanel /></>
}

/* ---------------------------------- Marketing --------------------------------- */
const IDEAS = [
  { biz: 'echofinch', title: '“Which tools do AI assistants recommend for social scheduling?”', why: 'Postpuffin is absent from this answer today. An answer-ready comparison page could change that.' },
  { biz: 'mergeboat', title: 'CI cost calculator page', why: 'The teardown posts get read. A calculator turns readers into leads.' },
  { biz: 'tackpin', title: '“Visual feedback to pull request” demo clip', why: 'No content yet explains the core loop in under 30 seconds.' },
  { biz: 'postpuffin', title: 'Founder-led content template pack', why: 'Reuses Founder blog posts as proof.' },
]
export function MarketingPanel({ bizId }: { bizId?: string }) {
  const { businesses, toast, experiments } = useStore()
  const { list, single } = useList(bizId)
  const ids = list.map((b) => b.id)
  const demo = useDemo()
  const brands = list.filter((b) => b.kind === 'owned').filter(hasGrowth)
  const [day, setDay] = React.useState(3)
  const cal = CONTENT_CALENDAR.map((d) => ({ ...d, items: d.items.filter((i) => ids.includes(i.biz)) }))
  const all = cal.flatMap((d) => d.items)
  const count = (s: string) => all.filter((i) => i.status === s).length
  const sel = cal.find((d) => d.day === day) ?? { day, items: [] }
  const biz = (id: string) => businesses.find((b) => b.id === id)
  const perf = brands.flatMap((b, i) => [{ biz: b.id, title: ['What a failing check really costs', 'How AI assistants pick the tools they recommend', 'A 30-day content plan in one sitting', 'Feedback that ships itself', 'Why access and billing drift apart'][i % 5], visits: Math.round(b.growth.visits * 0.22), signups: Math.round(b.growth.signups * 0.3) }])
  const camps = experiments.filter((e) => ids.includes(e.biz) && ['Content marketing', 'AI discoverability', 'Organic search', 'Software directories'].includes(e.channel))
  if (!brands.length || !CONTENT_CALENDAR.length) return (
    <>
      <Empty title="No marketing data yet">{single && single.kind !== 'owned' ? `${single.name} is not a customer-facing brand. Marketing data appears for owned businesses.` : 'The content calendar, AI search visibility and content performance appear when a content or visibility tool is connected for an owned business. Nothing is estimated in the meantime.'}</Empty>
      {camps.length > 0 && <Card className="mt-4"><CardHeader><CardTitle>Campaign results</CardTitle></CardHeader>{camps.map((e) => <div key={e.id} className="border-b border-border px-3.5 py-2.5 text-[12.5px] last:border-0"><div className="flex items-center justify-between gap-2"><span className="font-medium">{e.name}</span><Badge variant={e.status === 'Running' ? 'primary' : e.status === 'Completed' ? 'success' : 'default'}>{e.status}</Badge></div><div className="mt-0.5 flex flex-wrap gap-x-3 text-[11.5px] text-muted-foreground"><BizName id={e.biz} /><span className="num font-mono">{usd(e.spent)} spent · {e.signups} sign-ups · paid {e.paid === null ? 'unverified' : e.paid}</span></div></div>)}</Card>}
    </>
  )
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-[12.5px]">
        <span>Summary powered by <b>Postpuffin</b> (content and scheduling) and <b>Echofinch</b> (AI visibility). <span className="text-muted-foreground">Editing and deep analysis stay in those products.</span></span>
        <span className="flex gap-2"><Button asChild variant="outline" size="sm"><a href="https://postpuffin.example" target="_blank" rel="noreferrer">Open Postpuffin<ExternalLink /></a></Button><Button asChild variant="outline" size="sm"><a href="https://echofinch.example" target="_blank" rel="noreferrer">Open Echofinch<ExternalLink /></a></Button></span>
      </div>
      <StatGrid>
        <Stat label="Scheduled posts" value={count('Scheduled')} sub="Next 7 days" /><Stat label="Published this month" value={count('Published')} /><Stat label="Drafts awaiting review" value={count('Draft')} sub="Batched into one daily approval" />
        <Stat label="Blog articles" value={all.filter((i) => i.type === 'Blog').length} sub="On the December calendar" /><Stat label="AI search visibility" value={`${Math.round(sum(brands.map((b) => b.growth.aiVisibility)) / brands.length)}%`} basis={demo ? 'sample' : 'actual'} sub="Average mention rate" /><Stat label="Brand mentions" value={sum(brands.map((b) => Math.round(b.growth.aiVisibility * 1.4)))} basis={demo ? 'sample' : 'actual'} sub="In sampled AI answers, 7 days" />
      </StatGrid>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Content calendar · December 2026</CardTitle><div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">{brands.map((b) => <span key={b.id} className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: hueColor(b) }} />{b.name}</span>)}</div></CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-center">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="label-caps pb-1">{d}</div>)}
              {[0, 1].map((i) => <div key={`pad${i}`} />)}
              {cal.map((d) => (
                <button key={d.day} onClick={() => setDay(d.day)} aria-label={`December ${d.day}, ${d.items.length} items`} className={cn('flex h-[52px] flex-col items-stretch gap-1 rounded-md border p-1 text-left transition-colors', day === d.day ? 'border-primary bg-primary-soft' : 'border-border hover:bg-muted', d.day === 3 && 'ring-1 ring-foreground/40')}>
                  <span className={cn('num font-mono text-[10.5px]', d.day === 3 ? 'font-bold text-foreground' : 'text-muted-foreground')}>{d.day}</span>
                  <span className="flex flex-wrap gap-0.5">{d.items.map((it, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', it.status === 'Draft' && 'opacity-40')} style={{ background: hueColor(biz(it.biz)!) }} />)}</span>
                </button>))}
            </div>
            <div className="mt-3 rounded-md border border-border"><div className="label-caps border-b border-border px-2.5 py-1.5">December {day}{day === 3 && ' · today'}</div>
              {sel.items.length === 0 ? <div className="px-2.5 py-3 text-xs text-muted-foreground">Nothing scheduled.</div> : sel.items.map((it, i) => <div key={i} className="flex items-center gap-2.5 border-b border-border px-2.5 py-1.5 text-[12.5px] last:border-0"><BizName id={it.biz} className="w-36 shrink-0" /><Badge variant="outline">{it.type}</Badge><span className="min-w-0 flex-1 truncate">{it.title}</span><Badge variant={it.status === 'Published' ? 'success' : it.status === 'Scheduled' ? 'primary' : 'dashed'}>{it.status}</Badge></div>)}</div>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>AI search and competitor visibility</CardTitle><BasisBadge basis="sample" /></CardHeader>
            <CardContent className="space-y-3">{brands.map((b) => (
              <div key={b.id}><div className="mb-1 flex items-center justify-between text-[12.5px]"><BizName id={b.id} className="font-medium" /><span className="text-[11px] text-muted-foreground">mention rate in 40 sampled prompts</span></div>
                {[[b.name, b.growth.aiVisibility, hueColor(b)], ['Category leader', Math.min(92, b.growth.aiVisibility + 38), 'var(--chart-6)'], ['Closest alternative', Math.min(80, b.growth.aiVisibility + 14), 'var(--border-strong)']].map(([n, v, c]) => <div key={n as string} className="grid grid-cols-[120px_1fr_34px] items-center gap-2 py-px text-[11.5px]"><span className="truncate text-muted-foreground">{n}</span><div className="h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full" style={{ width: `${v}%`, background: c as string }} /></div><span className="num text-right font-mono">{v}%</span></div>)}</div>))}
              <p className="text-[11px] text-muted-foreground">Competitors are shown by role, not by name, in this prototype.</p>
            </CardContent>
          </Card>
          <Card><CardHeader><CardTitle>Content performance</CardTitle></CardHeader>
            <DataTable label="Content performance" data={perf} columns={[
              { key: 'title', header: 'Content', render: (_, p) => <><div className="max-w-52 truncate font-medium">{p.title}</div><BizName id={p.biz} className="text-[11px] text-muted-foreground" /></> },
              { key: 'visits', header: 'Visits', className: 'num text-right font-mono' },
              { key: 'signups', header: 'Sign-ups', className: 'num text-right font-mono' },
              { key: 'paid', header: 'Paid', className: 'text-right', render: () => <BasisBadge basis="unknown" /> },
            ]} /></Card>
        </div>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card><CardHeader><CardTitle>Campaign results</CardTitle></CardHeader>
          {camps.length === 0 ? <div className="p-3.5"><Empty title="No campaigns yet" /></div> : camps.map((e) => <div key={e.id} className="border-b border-border px-3.5 py-2.5 text-[12.5px] last:border-0"><div className="flex items-center justify-between gap-2"><span className="font-medium">{e.name}</span><Badge variant={e.status === 'Running' ? 'primary' : e.status === 'Completed' ? 'success' : 'default'}>{e.status}</Badge></div><div className="mt-0.5 flex flex-wrap gap-x-3 text-[11.5px] text-muted-foreground"><BizName id={e.biz} /><span className="num font-mono">{usd(e.spent)} spent · {e.signups} sign-ups · paid {e.paid === null ? 'unverified' : e.paid}</span></div></div>)}</Card>
        <Card><CardHeader><CardTitle><Sparkles />Recommended content opportunities</CardTitle></CardHeader>
          {(demo ? IDEAS : []).filter((i) => ids.includes(i.biz)).map((i) => <div key={i.title} className="border-b border-border px-3.5 py-2.5 last:border-0"><div className="text-[12.5px] font-medium">{i.title}</div><p className="text-xs text-muted-foreground">{i.why}</p><div className="mt-1.5 flex items-center justify-between"><BizName id={i.biz} className="text-[11.5px]" /><Button variant="outline" size="xs" onClick={() => toast('Draft requested from the Content Creator agent. It will arrive in the batched approval.')}>Draft in Postpuffin</Button></div></div>)}</Card>
        <Card><CardHeader><CardTitle>Reuse and cross-promotion</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {ASSET_REUSE.map((a) => <div key={a.asset}><div className="text-[12.5px] font-medium">{a.asset}</div><ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">{a.adapted.map((x) => <li key={x} className="flex gap-1.5"><ArrowRight className="mt-0.5 size-3 shrink-0" />{x}</li>)}</ul></div>)}
            <div className="border-t border-border pt-3"><div className="label-caps mb-1.5">Cross-promotion inside the portfolio</div>{CROSS_PROMOS.filter((c) => !single || c.from === single.id || c.to === single.id).map((c) => <div key={c.idea} className="mb-2 text-xs last:mb-0"><div className="mb-0.5 flex items-center gap-1.5 font-medium"><BizName id={c.from} /><ArrowRight className="size-3 text-muted-foreground" /><BizName id={c.to} /></div><p className="text-muted-foreground">{c.idea}</p></div>)}</div>
          </CardContent></Card>
      </div>
    </>
  )
}
export function Marketing() {
  return <><PageHeader title="Marketing" accent="Operations" desc="One calendar, one visibility view and one results table across every brand you own." /><MarketingPanel /></>
}

/* ----------------------------------- Finance ---------------------------------- */
const SCORES: Record<string, [number | null, number, number, number, number]> = { mergeboat: [null, 4, 3, 3, 5], echofinch: [null, 4, 2, 3, 4], postpuffin: [null, 3, 3, 2, 5], tackpin: [null, 2, 4, 4, 3], 'gridline': [null, 1, 5, 5, 4], leakwatch: [null, 3, 3, 3, 4] }
function Dots({ v }: { v: number | null }) {
  if (v === null) return <BasisBadge basis="unknown" />
  return <span className="inline-flex gap-0.5" aria-label={`${v} of 5`}>{[1, 2, 3, 4, 5].map((i) => <span key={i} className={cn('size-1.5 rounded-full', i <= v ? 'bg-primary' : 'bg-border')} />)}</span>
}
export function FinancePanel({ bizId }: { bizId?: string }) {
  const { scenario, updateBiz, businesses } = useStore()
  const { list, single } = useList(bizId)
  const [alloc, setAlloc] = React.useState<'even' | 'cost' | 'usage'>('cost')
  const [view, setView] = React.useState<'all' | 'direct' | 'shared'>('all')
  const demo = useDemo()
  const sim = scenario === 'sim' && demo
  const ops = businesses.filter(isOperating)
  const shared = sharedTotal()
  const sharedN = shared ?? 0
  const share = (b: Business) => (alloc === 'even' ? 1 / Math.max(1, ops.length) : alloc === 'cost' ? (bizCost(b) ?? 0) / Math.max(1, sum(ops.map((x) => bizCost(x) ?? 0))) : (b.eng?.mergedMo ?? 0) / Math.max(1, sum(ops.map((x) => x.eng?.mergedMo ?? 0))))
  const t = totals(list, sim ? 'sim' : 'actual', !single)
  const direct = knownSum(list.map(bizCost))
  const allocShared = shared === null ? null : single ? Math.round(sharedN * share(single)) : shared
  const opexKnown = (view === 'shared' ? null : direct) !== null || (view === 'direct' ? null : allocShared) !== null
  const opex = opexKnown ? (view === 'shared' ? 0 : direct ?? 0) + (view === 'direct' ? 0 : allocShared ?? 0) : null
  const rb = sim ? 'sim' : t.mrr === null ? 'unknown' : 'actual'
  const cb = demo ? 'estimate' : undefined
  const cat = (k: 'infra' | 'ai' | 'marketing' | 'tools') => knownSum(list.map((b) => b.costs?.[k]))
  /** The demo company's flat shared costs (hosting, AI plans, tools) shown in its category totals. */
  const flat = demo && !single
  const H = HISTORY as Required<typeof HISTORY>
  const expData = hasHistory() ? MONTHS_PAST.map((m, i) => { const f = H.expenses[i] / H.expenses[5]; return { month: m, Infrastructure: Math.round(((cat('infra') ?? 0) + (flat ? 140 : 0)) * f), 'Product AI APIs': Math.round((cat('ai') ?? 0) * (H.aiCost[i] / H.aiCost[5])), 'AI subscriptions': flat ? 140 : 0, Marketing: Math.round((cat('marketing') ?? 0) * f), Tools: Math.round(((cat('tools') ?? 0) + (flat ? 69 : 0)) * f) } }) : []
  const budget = knownSum(list.map((b) => b.budget))
  const rg = businesses.find((b) => b.id === 'leakwatch')
  const extra = demo && rg?.kind === 'proposed' ? [rg] : []
  const tableRows = single ? [single] : [...ops, ...extra]
  const add = (a: number | null, b: number) => (a === null ? null : a + b)
  return (
    <>
      <ScenarioNote />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs">
        <span className="label-caps">How figures are labeled</span>
        {(['actual', 'estimate', 'projection', 'savings', 'unknown'] as const).map((b) => <BasisBadge key={b} basis={b} />)}
        <span className="text-muted-foreground">Internal ecosystem benefits are never added to external revenue.</span>
        <span className="ml-auto flex items-center gap-2"><Segmented ariaLabel="Expense view" value={view} onChange={setView} options={[{ value: 'all', label: 'All costs' }, { value: 'direct', label: 'Direct' }, { value: 'shared', label: 'Shared' }]} /></span>
      </div>
      <StatGrid>
        <Stat label="Monthly recurring revenue" value={usd(t.mrr)} basis={rb} sub={t.mrr === null ? (t.sources ? `${t.connected} of ${t.sources} billing sources connected` : 'No commercial businesses yet') : sim ? 'Base case, six months out' : 'Connected billing source'} />
        <Stat label="Annual recurring revenue" value={t.mrr === null ? '—' : usd(t.mrr * 12, { compact: true })} basis={rb} sub="MRR × 12" />
        <Stat label="Product revenue" value={usd(t.mrr)} basis={rb} sub="Owned businesses only" />
        {!single && <Stat label="Consulting revenue" value="—" basis="unknown" sub="Accounting source not connected. Reported separately from product revenue." />}
        <Stat label="Operating expenses" value={usd(opex === null ? null : Math.round(opex * (sim ? 1.25 : 1)))} basis={opex === null ? undefined : sim ? 'sim' : cb} sub={opex === null ? 'No costs recorded yet' : view === 'all' ? `${usd(direct)} direct + ${usd(allocShared)} shared` : view === 'direct' ? 'Direct business expenses' : 'Shared portfolio infrastructure'} />
        <Stat label="Infrastructure costs" value={usd(add(cat('infra'), flat ? 140 : 0))} basis={cat('infra') === null ? undefined : cb} sub={cat('infra') === null ? 'Not recorded yet' : 'Hosting, database, monitoring'} />
        <Stat label="Metered AI spend" value={usd(cat('ai'))} basis={cat('ai') === null ? undefined : cb} sub={cat('ai') === null ? 'Not recorded yet' : flat ? 'Product APIs only. Plus $140 flat for AI subscriptions' : 'Product APIs only. Agent work runs on subscriptions'} />
        <Stat label="Marketing expenditure" value={usd(cat('marketing'))} basis={cat('marketing') === null ? undefined : cb} sub={cat('marketing') === null ? 'Not recorded yet' : 'Experiments and listings'} />
        <Stat label="Gross margin" value={t.mrr ? `${Math.round(((t.mrr - ((cat('infra') ?? 0) + (cat('ai') ?? 0)) * (sim ? 1.25 : 1)) / t.mrr) * 100)}%` : '—'} basis={rb} sub="Revenue less infrastructure and AI" />
        <Stat label="Operating profit" value={usd(t.profit)} basis={rb} tone={t.profit !== null ? (t.profit >= 0 ? 'success' : 'danger') : undefined} sub={t.profit === null ? 'Needs verified revenue' : undefined} />
        <Stat label="Cash expenditure" value={usd(opex)} basis={opex === null ? undefined : cb} sub={opex === null ? 'Not recorded yet' : 'Last 30 days'} />
        <Stat label="Budget utilization" value={budget && direct !== null ? pct((direct / budget) * 100) : '—'} sub={budget === null ? 'No budgets set yet' : `${usd(direct)} of ${usd(budget)} budgeted`} tone={budget && direct !== null && direct / budget > 0.9 ? 'warning' : undefined} />
        <Stat label="Revenue per founder hour" value={t.revPerHour === null ? '—' : usd(t.revPerHour)} basis={rb} sub={t.founderHours === null ? 'Founder hours not recorded' : `${t.founderHours} founder hours a week`} />
        <Stat label="Internal productivity savings" value={t.hoursSaved === null ? '—' : `${t.hoursSaved} h / mo`} basis={t.hoursSaved === null ? undefined : 'savings'} sub={t.hoursSaved === null ? 'Not measured yet' : 'Hours other businesses did not spend'} />
        <Stat label="Break-even" value={t.mrr === null ? '—' : t.profit !== null && t.profit >= 0 ? 'Reached' : 'Not reached'} basis={sim ? 'sim' : 'projection'} sub={t.mrr === null ? 'Needs verified revenue' : 'In the base case'} />
      </StatGrid>

      <Card className="mt-4">
        <CardHeader><CardTitle>Profit and loss by business</CardTitle>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">Allocate shared costs<Select ariaLabel="Shared cost allocation" className="h-7 text-xs" value={alloc} onChange={setAlloc} options={[{ value: 'cost', label: 'By direct cost' }, { value: 'even', label: 'Evenly' }, { value: 'usage', label: 'By engineering usage' }]} /></div>
        </CardHeader>
        <DataTable label="Costs and budgets by business" data={tableRows}
          emptyState={<Empty title="No businesses yet">Costs and budgets appear per business once businesses are accepted into the portfolio.</Empty>}
          columns={(() => {
            const sh = (b: typeof tableRows[number]) => isOperating(b) && shared !== null ? Math.round(sharedN * share(b)) : 0
            const total = (b: typeof tableRows[number]) => { const c = bizCost(b); return c === null ? null : c + (view === 'direct' ? 0 : sh(b)) }
            const cols: DataColumn<typeof tableRows[number]>[] = [
              { key: 'name', header: 'Business', render: (_, b) => <><BizName id={b.id} className="font-medium" />{b.kind === 'proposed' && <Badge variant="dashed" className="ml-1.5">Proposed</Badge>}</> },
              { key: 'mrr', header: 'MRR', className: 'text-right', render: (_, b) => <RevenueCell b={b} /> },
              ...([['infra', 'Infra'], ['ai', 'AI'], ['marketing', 'Marketing'], ['tools', 'Tools']] as const).map(([k, h]) => ({ key: `costs.${k}`, header: h, className: 'num text-right font-mono text-muted-foreground', render: (v: number | null | undefined) => usd(v) })),
              { key: 'shared', header: 'Shared (allocated)', className: 'num text-right font-mono text-muted-foreground', render: (_, b) => usd(sh(b)) },
              { key: 'total', header: 'Total cost', className: 'num text-right font-mono font-medium', render: (_, b) => usd(total(b)) },
              { key: 'profit', header: 'Profit', className: 'text-right', render: (_, b) => { const t = total(b); const rev = sim && isCommercial(b) ? simMrr(b) : b.revenueConnected ? b.mrr ?? 0 : null; return b.kind === 'internal' ? <span className="text-xs text-muted-foreground">{b.internalSavingsHrs != null ? `${b.internalSavingsHrs} h saved` : '—'}</span> : rev === null || t === null ? <span className="text-muted-foreground">—</span> : <span className={cn('num font-mono', rev - t >= 0 ? 'text-success' : 'text-danger', sim && 'text-sim')}>{usd(rev - t)}</span> } },
              { key: 'budget', header: 'Monthly budget', render: (_, b) => <div className="flex items-center gap-1 text-muted-foreground">$<Input id={`budget-${b.id}`} aria-label={`Monthly budget for ${b.name}`} type="number" min={0} step={10} className="h-7 w-20" value={b.budget ?? ''} placeholder="—" onChange={(e) => updateBiz(b.id, { budget: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} /></div> },
              { key: 'utilization', header: 'Utilization', render: (_, b) => { const c = bizCost(b); const u = b.budget && c !== null ? (c / b.budget) * 100 : null; return u === null ? <span className="text-[11px] text-muted-foreground">—</span> : <div className="flex items-center gap-2"><div className="h-1 w-16 overflow-hidden rounded-full bg-border"><div className={cn('h-full', u > 95 ? 'bg-danger' : u > 80 ? 'bg-warning' : 'bg-success')} style={{ width: `${Math.min(100, u)}%` }} /></div><span className="num font-mono text-[11px]">{pct(u)}</span></div> } },
            ]
            return cols
          })()} />
        {!single && demo && <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-border bg-subtle px-3 py-2 text-[12.5px]"><span className="font-medium">Demo Holdings, LLC · Consulting <Badge variant="warning" className="ml-1.5">Separate from product</Badge></span><BasisBadge basis="unknown" /><span className="text-xs text-muted-foreground">Consulting revenue from clients is tracked on its own line and never blended into product MRR. Harborline and Shiftwatch are external relationships, not portfolio businesses.</span></div>}
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Expenses by category</CardTitle>{expData.length > 0 && <BasisBadge basis="estimate" />}</CardHeader>
          <CardContent>{expData.length === 0 ? <div className="flex h-52 items-center justify-center rounded-md border border-dashed border-border-strong px-6 text-center text-xs text-muted-foreground">No monthly cost history yet. Months appear as costs are recorded with record_cost or entered here.</div> : <><div className="h-52"><ResponsiveContainer width="100%" height="100%"><BarChart data={expData} margin={{ top: 4, right: 4, left: -10, bottom: 0 }}><CartesianGrid {...GRID} /><XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} tickFormatter={(v) => `$${v}`} /><RTooltip content={<ChartTip fmt={(v) => usd(v)} />} cursor={{ fill: 'var(--muted)' }} />{(['Infrastructure', 'AI subscriptions', 'Product AI APIs', 'Marketing', 'Tools'] as const).map((k, i) => <Bar key={k} dataKey={k} stackId="a" fill={`var(--chart-${[6, 4, 1, 2, 3][i]})`} barSize={26} isAnimationActive={false} />)}</BarChart></ResponsiveContainer></div>
            <div className="mt-2"><Legend items={[{ label: 'Infrastructure', color: 'var(--chart-6)' }, { label: 'AI subscriptions', color: 'var(--chart-4)' }, { label: 'Product AI APIs', color: 'var(--chart-1)' }, { label: 'Marketing', color: 'var(--chart-2)' }, { label: 'Tools', color: 'var(--chart-3)' }]} /></div></>}</CardContent>
        </Card>
        {single ? (
          <Card><CardHeader><CardTitle>Break-even</CardTitle><BasisBadge basis="projection" /></CardHeader><CardContent className="space-y-2 text-[12.5px]">
            {single.sim?.price && bizCost(single) !== null ? <><p>At an assumed price of <b className="num">{usd(single.sim.price)}</b> a month and total cost of <b className="num">{usd((bizCost(single) ?? 0) + (allocShared ?? 0))}</b>, {single.name} breaks even at <b className="num">{Math.ceil(((bizCost(single) ?? 0) + (allocShared ?? 0)) / single.sim.price)} paying customers</b>.</p><p className="text-xs text-muted-foreground">The price is an assumption used for this calculation. Verified customers today: {single.revenueConnected ? single.customers : 'unknown'}.</p></> : <p className="text-muted-foreground">{single.kind === 'internal' ? `Not a commercial product. It is evaluated on productivity savings${single.internalSavingsHrs != null ? `: about ${single.internalSavingsHrs} hours a month across the portfolio` : ''}.` : 'Needs an assumed price and recorded costs. Neither is set yet.'}</p>}
          </CardContent></Card>
        ) : (
          <Card><CardHeader><CardTitle>Shared portfolio infrastructure</CardTitle><span className="num font-mono text-xs text-muted-foreground">{usd(shared)} a month</span></CardHeader>
            {SHARED_COSTS.length === 0 ? <div className="p-3.5"><Empty title="No shared costs recorded">Hosting, AI plans and tools shared across businesses appear here when recorded with record_cost (shared) or by you.</Empty></div> : <DataTable label="Shared portfolio infrastructure" data={SHARED_COSTS} columns={[
              { key: 'name', header: 'Item' },
              { key: 'category', header: 'Category', className: 'text-muted-foreground' },
              { key: 'amount', header: 'Monthly', className: 'num text-right font-mono', render: (v) => usd(v) },
            ]} />}</Card>
        )}
      </div>

      {!single && demo && rg && (
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader><CardTitle>Compare businesses</CardTitle><span className="flex items-center gap-2 text-[11.5px] text-muted-foreground">Assessment by the Financial Analyst agent <BasisBadge basis="sample" /></span></CardHeader>
            <DataTable label="Compare businesses" data={[...ops, ...extra]} columns={[
              { key: 'name', header: 'Business', render: (_, b) => <BizName id={b.id} className="font-medium" /> },
              ...['Profitability', 'Growth potential', 'Capital efficiency', 'Low maintenance burden', 'Ecosystem value'].map((h, i): DataColumn<typeof ops[number]> => ({ key: `score-${i}`, header: h, render: (_, b) => { const v = (SCORES[b.id] ?? [null, 3, 3, 3, 3])[i]; return i === 0 && b.kind === 'internal' ? <span className="text-xs text-muted-foreground">n/a</span> : <Dots v={v} /> } })),
              { key: 'breakEven', header: 'Break-even customers', className: 'text-right', render: (_, b) => b.sim?.price ? <span className="num font-mono">{Math.ceil((Math.max(bizCost(b) ?? 0, 232 * Number(b.kind === 'proposed')) + Math.round(sharedN * (isOperating(b) ? share(b) : 0))) / b.sim.price)} <span className="text-[11px] text-muted-foreground">at {usd(b.sim.price)}</span></span> : <span className="text-xs text-muted-foreground">n/a</span> },
            ]} />
            <div className="border-t border-border px-3.5 py-2 text-[11.5px] text-muted-foreground">Break-even counts are projections at assumed prices. Profitability stays unverified until revenue is connected.</div>
          </Card>
          <AIBrief title="Monthly capital allocation recommendation" footer={<><BasisBadge basis="projection" /><span className="text-[11px] text-muted-foreground">Demo edition · Financial Analyst and Business Strategist agents</span></>}>
            <p><b>Hold total spend flat at about {usd(totals(ops, 'actual').opex)} a month.</b> No business has verified revenue, so there is no evidence yet that more capital produces more customers.</p>
            <p><b>Shift, do not add.</b> Move $40 of Postpuffin’s marketing budget to Mergeboat’s outreach experiment, which has the clearest customer profile.</p>
            <p><b>Echofinch:</b> approve the temporary AI budget increase only until the caching change merges, then return to $200.</p>
            <p><b>Gridline:</b> keep at $27. Judge it on the 18 hours a month it saves other products.</p>
            <p><b>First priority is not capital.</b> It is connecting Stripe so that next month’s recommendation can rank businesses by real revenue.</p>
          </AIBrief>
        </div>
      )}
    </>
  )
}
export function Finance() {
  return <><PageHeader title="Financial" accent="Management" desc="Consolidated reporting for the company and its owned businesses. Actuals, estimates, projections and internal savings are kept apart on every line." /><FinancePanel /></>
}
export { FlaskConical }
