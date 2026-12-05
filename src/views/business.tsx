'use client'
import { OTHER_ENTITIES, REVIEW_MILESTONES } from '@/lib/live'
import * as React from 'react'
import { Background, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { ArrowRight, Check, CircleDashed, ExternalLink, ImageUp, Pause, Pencil, Play, Plus, RotateCcw, Search, Target, X } from 'lucide-react'
import { AgentChip, ClientBadge, AIBrief, AutonomyBadge, AutonomyPicker, BasisBadge, BizMark, BizName, DL, Empty, HealthDot, KindBadge, PageHeader, StageBadge, Stat, StatGrid, StatusDot } from '@/components/common'
import { runProgress } from '@/components/Workflow'
import { BusinessChecklist } from '@/components/business-checklist'
import { BusinessGoalCard, type BusinessGoalData } from '@/components/business-goal'
import { RecordTags, TagFilter } from '@/components/record-tags'
import { Badge, type BadgeVariant } from '@/components/kit/badge'
import { Button, buttonVariants } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, SheetContent } from '@/components/kit/dialog'
import { Field, Input, Textarea } from '@/components/kit/input'
import { Progress } from '@/components/kit/progress'
import { Select } from '@/components/kit/select'
import { Switch } from '@/components/kit/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/kit/tabs'
import { DataTable, type DataColumn } from '@/components/kit/data-table'
import { AUTONOMY, PROJECT_STATUSES, REVIEW_DAY_MAX, STAGES, reviewMilestoneDays, type Business, type ProjectStatus, type ProjectSubject, type ReviewClass } from '@/data/core'
import { manageEntityAction, savePortfolioProjectAction, saveReviewMilestoneDaysAction } from '@/app/actions'
import type { EntityRow, Snapshot } from '@/server/snapshot'
import type { Agent } from '@/data/agents'
import { bizCost, isCommercial, knownSum, simCustomers, simMrr } from '@/lib/metrics'
import { cn, usd } from '@/lib/utils'
import { useStore } from '@/store'
import { ActivityFeed, BusinessTable, RevenueCell, SourceBadge, useDemo } from './command'
import { EngineeringPanel, EngineeringWorkspaceLink, FinancePanel, GrowthPanel, MarketingPanel } from './operate'
import { InlineMarkdown, Markdown } from '@/components/markdown'

const CLASS_INFO: Record<ReviewClass, { desc: string; variant: 'success' | 'info' | 'dashed' | 'danger' }> = {
  Growth: { desc: 'Demonstrated demand and potential for additional investment.', variant: 'success' },
  Maintain: { desc: 'Profitable or strategically useful with minimal maintenance.', variant: 'info' },
  Experiment: { desc: 'Commercial potential remains unvalidated.', variant: 'dashed' },
  Sunset: { desc: 'Insufficient commercial or strategic value.', variant: 'danger' },
}
/** Milestone status. Outside the demo nothing is marked met: there is no source that could verify it yet. */
const milestoneStatus = (b: Business, day: number, demo: boolean): 'met' | 'unverified' | 'open' | 'na' => {
  if (b.kind === 'internal') return 'na'
  if (b.kind === 'proposed') return 'open'
  if (!demo) return 'open'
  if (b.simulated) return day === 1 ? 'met' : 'open'
  return day <= 7 ? 'met' : 'unverified'
}

function ReviewScheduleEditor({ days, business }: { days: number[]; business?: Business }) {
  const call = useStore((s) => s.call)
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState<string[]>([])
  const [saving, startSaving] = React.useTransition()
  const title = business ? `Review schedule for ${business.name}` : 'Portfolio review schedule'
  const save = (value: number[] | null) => startSaving(async () => {
    const result = await call(saveReviewMilestoneDaysAction(business?.id ?? null, value))
    if (result?.ok) setOpen(false)
  })
  return <Dialog open={open} onOpenChange={(next) => {
    if (saving) return
    if (next) setDraft(days.map(String))
    setOpen(next)
  }}>
    <DialogTrigger asChild><Button variant="outline" size="xs">Edit schedule</Button></DialogTrigger>
    <DialogContent hideClose={saving}>
      <form onSubmit={(event) => { event.preventDefault(); save(draft.map(Number)) }}>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>Set the target day for each milestone, measured from launch.</DialogDescription></DialogHeader>
        <DialogBody className="space-y-2">
          {REVIEW_MILESTONES.map((milestone, index) => <Field key={milestone.label} label={milestone.label}>
            <Input required type="number" min={1} max={REVIEW_DAY_MAX} step={1} value={draft[index] ?? ''} disabled={saving}
              onChange={(event) => setDraft((current) => current.map((day, i) => i === index ? event.target.value : day))} />
          </Field>)}
        </DialogBody>
        <DialogFooter>
          {business?.reviewMilestoneDays && <Button type="button" variant="ghost" disabled={saving} onClick={() => save(null)}>Use portfolio defaults</Button>}
          {!business && <Button type="button" variant="ghost" disabled={saving} onClick={() => save(null)}>Restore standard days</Button>}
          <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save schedule'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function Businesses() {
  const { businesses, updateBiz, nav, toast, settings, recordTags } = useStore()
  const demo = useDemo()
  const others = demo ? OTHER_ENTITIES.filter((e) => ['consulting', 'harborline', 'shiftwatch', 'founder-blog'].includes(e.id)) : OTHER_ENTITIES
  const days = reviewMilestoneDays(settings.reviewMilestoneDays)
  const [tag, setTag] = React.useState('')
  const visibleOthers = tag ? others.filter((e) => recordTags[`external:${e.id}`]?.includes(tag)) : others
  const businessTags = [...businesses.flatMap((b) => recordTags[`business:${b.id}`] ?? []), ...others.flatMap((e) => recordTags[`external:${e.id}`] ?? [])]
  const groups = [['owned', 'Owned businesses'], ['internal', 'Internal infrastructure'], ['managed', 'Managed for others'], ['proposed', 'Proposed ventures']] as const
  return (
    <>
      <PageHeader title="Businesses" desc={`Everything ${settings.companyName ?? 'the company'} owns or is considering, separated from the companies it only works with.`} />
      <Tabs defaultValue="portfolio">
        <TabsList><TabsTrigger value="portfolio">Portfolio</TabsTrigger><TabsTrigger value="reviews">Portfolio reviews</TabsTrigger></TabsList>
        <TabsContent value="portfolio" className="space-y-4">
          {businesses.length === 0 && <Card><CardContent className="p-3.5"><Empty title="No businesses yet">Add businesses yourself in setup, or connect an AI client to propose them through the Factory MCP for your review.</Empty></CardContent></Card>}
          <TagFilter tags={businessTags} value={tag} onChange={setTag} />
          {groups.map(([kind, label]) => { const rows = businesses.filter((b) => b.kind === kind && (!tag || recordTags[`business:${b.id}`]?.includes(tag))); if (!rows.length) return null; return (
            <Card key={kind}><CardHeader><CardTitle>{label}</CardTitle><span className="text-[11.5px] text-muted-foreground">{kind === 'internal' ? 'Judged by productivity gains and cost savings, not by revenue' : kind === 'managed' ? `Run by you for their owners. Kept out of ${settings.companyName ?? 'company'} totals.` : kind === 'proposed' ? 'Unvalidated. Not launched.' : `${rows.length} businesses`}</span></CardHeader><BusinessTable rows={rows} /></Card>) })}
          <Card>
            <CardHeader><CardTitle>Not owned by {settings.companyName ?? 'the company'}</CardTitle><span className="text-[11.5px] text-muted-foreground">Shown for context. These never appear in portfolio totals.</span></CardHeader>
            {visibleOthers.length === 0 ? <div className="p-3.5">{tag ? <Empty title="No matches for this tag">Choose another tag to see other organizations.</Empty> : <Empty title="No other entities yet">Consulting clients, external relationships and partners appear here once you add them in setup, or an AI client proposes them and you accept them.</Empty>}</div> : (
            <div className="grid gap-px bg-border md:grid-cols-2 xl:grid-cols-4">
              {visibleOthers.map((e) => (
                <div key={e.id} className="bg-card p-3.5"><div className="mb-1.5 flex items-center gap-2"><BizMark biz={e} size={22} /><span className="text-[12.5px] font-semibold">{e.name}</span></div><div className="flex flex-wrap items-center gap-1.5"><KindBadge kind={e.kind} />{!demo && <SourceBadge source={(e as { source?: string }).source} runId={(e as { sourceRunId?: string }).sourceRunId} />}</div><p className="mt-1.5 text-xs leading-snug text-muted-foreground">{e.description}</p>{e.kind === 'external' && <div className="mt-2 flex flex-wrap items-center gap-x-4"><Button variant="link" size="xs" className="px-0" onClick={() => nav('business', e.id)}>Open {e.name} workspace<ArrowRight /></Button>{!demo && <ManageAsBusiness entity={e} size="xs" />}</div>}</div>))}
            </div>)}
          </Card>
        </TabsContent>
        <TabsContent value="reviews" className="space-y-4">
          <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
            {(Object.keys(CLASS_INFO) as ReviewClass[]).map((c) => <div key={c} className="bg-card p-3.5"><div className="flex items-center justify-between"><Badge variant={CLASS_INFO[c].variant}>{c}</Badge><span className="num text-lg font-semibold">{businesses.filter((b) => b.reviewClass === c).length}</span></div><p className="mt-1.5 text-xs leading-snug text-muted-foreground">{CLASS_INFO[c].desc}</p></div>)}
          </div>
          <Card>
            <CardHeader className="flex-wrap"><CardTitle>Review milestones</CardTitle><span className="text-[11.5px] text-muted-foreground">Portfolio defaults. Set a business override in its Settings tab.</span><ReviewScheduleEditor days={days} /></CardHeader>
            <DataTable label="Review milestones" className="min-w-[900px]" data={businesses}
              emptyState={<Empty title="Nothing to review yet">Each accepted business gets a row with its milestones.</Empty>}
              columns={[
                { key: 'name', header: 'Business', render: (_, b) => <BizName id={b.id} className="font-medium" /> },
                ...REVIEW_MILESTONES.map((m, i): DataColumn<typeof businesses[number]> => ({
                  key: `milestone-${m.day}`, header: `Day ${days[i]} · ${m.label}`, headerTooltip: m.detail, className: 'border-l border-border px-2.5',
                  render: (_, b) => {
                    const status = milestoneStatus(b, m.day, demo)
                    const override = b.reviewMilestoneDays?.[i]
                    return <>
                      {status === 'met' ? <span className="flex items-center gap-1.5 text-success"><Check className="size-3.5" />Met</span> : status === 'unverified' ? <BasisBadge basis="unknown" /> : status === 'na' ? <span className="text-xs text-muted-foreground">Measured by savings</span> : <span className="flex items-center gap-1.5 text-muted-foreground"><CircleDashed className="size-3.5" />Open</span>}
                      {override != null && override !== days[i] && <span className="text-xs text-muted-foreground">Day {override} override</span>}
                    </>
                  },
                })),
                { key: 'reviewClass', header: 'Category', className: 'border-l border-border', render: (_, b) => <Select ariaLabel={`Category for ${b.name}`} className="h-7 w-32 text-xs" value={b.reviewClass} onChange={(v) => { updateBiz(b.id, { reviewClass: v }); toast(`${b.name} classified as ${v}`) }} options={(Object.keys(CLASS_INFO) as ReviewClass[]).map((c) => ({ value: c, label: c }))} /> },
              ]} />
          </Card>
          {demo ? <AIBrief title="How internal infrastructure is reviewed">
            <p>Gridline earns no external revenue and is not a failed business. It is reviewed on hours saved for other products (about 18 a month) against its $27 monthly cost, and stays in <b>Maintain</b>.</p>
            <p>Mergeboat, Echofinch and Postpuffin are reviewed twice: as products (unverified revenue, so <b>Experiment</b>) and as internal services (measured savings). The two results are reported side by side and never summed.</p>
            <Button variant="outline" size="xs" onClick={() => nav('playbooks')}>Open the monthly review playbook<ArrowRight /></Button>
          </AIBrief> : <Card><CardContent className="space-y-1 p-3.5 text-xs leading-relaxed text-muted-foreground"><p><b className="text-foreground">How reviews work.</b> Owned businesses are reviewed on verified customers and revenue. Internal infrastructure is reviewed on hours saved for other products, against its cost, and is never judged as a failed business for earning no revenue.</p><p>Revenue and savings are reported side by side and never summed.</p></CardContent></Card>}
        </TabsContent>
      </Tabs>
    </>
  )
}

/* ------------------------------ Business workspace ----------------------------- */
const ROADMAP: Record<string, [string[], string[], string[]]> = {
  mergeboat: [['CI cost breakdown by workflow', 'Changelog from merged PRs (feature test)'], ['Environment parity check', 'Team digest email'], ['Self-serve onboarding checklist']],
  echofinch: [['Cache AI query results (PR #88)', 'Competitor comparison pages'], ['Weekly visibility email', 'Prompt library by industry'], ['Postpuffin draft-from-gap button']],
  postpuffin: [['Fix scheduling page timeout', 'Calendar view conflicts'], ['Cross-brand asset adaptation', 'Approval batching for clients'], ['Echofinch score beside articles']],
  tackpin: [['Install on all portfolio products', 'Pin to pull request flow'], ['Annual plan option (awaiting decision)'], ['Public widget docs']],
  'gridline': [['Patch releases on autopilot'], ['React compatibility check'], ['Virtualized rows example']],
  leakwatch: [['Audit engine and findings grid'], ['Alerts and onboarding'], ['Second entitlement adapter']],
}
/** A summary built only from fields the business actually has. Nothing is filled in when it is missing. */
function managerBrief(b: Business, exps: number, demo: boolean) {
  const cost = bizCost(b)
  const costLine = cost === null ? 'No operating costs are recorded yet.' : `Operating cost is ${usd(cost)} a month${b.budget !== null ? ` of a ${usd(b.budget)} budget` : ', with no budget set'} (${b.costsBasis ?? 'estimate'}).`
  const hours = b.founderHours === null ? 'Founder time is not recorded.' : `Founder time is about ${b.founderHours} hours a week.`
  const next = b.nextAction ? `Next: ${b.nextAction}.` : 'No next action recorded yet.'
  if (b.kind === 'proposed') return [`${b.name} is a proposed venture in ${b.stage}. Nothing has been built and no customer has paid or committed to pay.`, 'The open question is willingness to pay, which only an experiment can answer.', next]
  if (b.kind === 'internal') return [
    `${b.name} is internal infrastructure.${b.eng ? ` ${b.eng.maintenanceRuns} maintenance runs this month.` : ''}`,
    `It is judged on savings${b.internalSavingsHrs != null ? `: about ${b.internalSavingsHrs} hours a month across the portfolio` : ', which are not measured yet'}. ${costLine} It earns no external revenue and is not expected to.`,
    demo ? 'No decision needed. One risk to watch: major React releases need a human review.' : next,
  ]
  return [
    `${b.name} is in ${b.stage}${b.simulated ? ' (simulated launch)' : ''}. ${b.revenueConnected ? `Paying customers: ${b.customers ?? 0}.` : 'Revenue and paying customers are unverified because no billing source is connected.'}`,
    `${costLine} ${hours}${b.eng ? ` Engineering: ${b.eng.openPRs} open pull requests, ${b.eng.brokenCI} broken checks, deploys ${b.eng.deploy}.` : ''}`,
    `${b.growth ? `Growth: ${b.growth.signups} sign-ups last month. ` : ''}${exps} acquisition experiment${exps === 1 ? '' : 's'} in progress. ${b.blockers[0] ? 'Blocker: ' + b.blockers[0] + '.' : ''}`,
    next,
  ]
}
type PortfolioProject = Snapshot['portfolioProjects'][number]
const newProject = { name: '', description: '', status: 'Planned' as ProjectStatus, nextAction: '', url: '' }
/** Most urgent first, so blocked work and its next action lead the list. */
const STATUS_ORDER: ProjectStatus[] = ['Blocked', 'Active', 'Planned', 'Done', 'Archived']
const OPEN_STATUSES: ProjectStatus[] = ['Blocked', 'Active', 'Planned']
const STATUS_TONE: Record<ProjectStatus, BadgeVariant> = { Blocked: 'warning', Active: 'info', Planned: 'default', Done: 'success', Archived: 'outline' }
type StatusFilter = 'open' | 'all' | ProjectStatus
const UNTAGGED = '\u0000untagged'

function ProjectsPanel({ subject }: { subject: ProjectSubject }) {
  const { portfolioProjects, recordTags, call } = useStore()
  const projects = portfolioProjects.filter((p) => subject.kind === 'business' ? p.businessId === subject.id : p.entityId === subject.id)
  const [query, setQuery] = React.useState('')
  const search = React.useDeferredValue(query)
  const [status, setStatus] = React.useState<StatusFilter>('open')
  const [tag, setTag] = React.useState('')
  const [editor, setEditor] = React.useState<{ id: string | null; values: typeof newProject } | null>(null)
  const [saving, startSaving] = React.useTransition()
  const statusId = React.useId()
  const formId = React.useId()

  const tagsOf = (p: PortfolioProject) => recordTags[`project:${p.id}`] ?? []
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matchesText = (p: PortfolioProject) => !terms.length || terms.every((term) => `${p.name}\n${p.description}\n${p.nextAction}\n${tagsOf(p).join('\n')}`.toLowerCase().includes(term))
  const matchesTag = (p: PortfolioProject) => !tag || (tag === UNTAGGED ? !tagsOf(p).length : tagsOf(p).includes(tag))
  const inStatus = (filter: StatusFilter, p: PortfolioProject) => filter === 'all' || (filter === 'open' ? OPEN_STATUSES.includes(p.status) : p.status === filter)
  // Each facet counts what the other filters leave, so every number shows what a click would give.
  const forStatus = projects.filter((p) => matchesText(p) && matchesTag(p))
  const forTags = projects.filter((p) => matchesText(p) && inStatus(status, p))
  const visible = forStatus.filter((p) => inStatus(status, p))
  const groups = STATUS_ORDER.map((s) => ({ status: s, items: visible.filter((p) => p.status === s) })).filter((g) => g.items.length)
  const tagCounts = new Map<string, number>()
  for (const p of forTags) for (const t of tagsOf(p)) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
  const allTags = [...new Set(projects.flatMap(tagsOf))].sort((a, b) => a.localeCompare(b))
  const untagged = forTags.filter((p) => !tagsOf(p).length).length
  const filtered = !!query.trim() || !!tag || status !== 'open'
  const openCount = projects.filter((p) => OPEN_STATUSES.includes(p.status)).length

  function clearFilters() { setQuery(''); setTag(''); setStatus('open') }

  function edit(project?: PortfolioProject) {
    const values = project ? { name: project.name, description: project.description, status: project.status, nextAction: project.nextAction, url: project.url ?? '' } : newProject
    setEditor({ id: project?.id ?? null, values })
  }

  function update<K extends keyof typeof newProject>(key: K, value: (typeof newProject)[K]) {
    setEditor((current) => current && { ...current, values: { ...current.values, [key]: value } })
  }

  const statusChips: { value: StatusFilter; label: string }[] = [{ value: 'open', label: 'Open' }, ...STATUS_ORDER.map((s) => ({ value: s, label: s })), { value: 'all', label: 'All' }]

  return <Card>
    <CardHeader>
      <CardTitle>Projects<span className="font-normal text-muted-foreground">{projects.length ? `${openCount} open · ${projects.length} total` : ''}</span></CardTitle>
      <Button size="xs" onClick={() => edit()}><Plus />New project</Button>
    </CardHeader>
    {projects.length > 0 && <div className="sticky top-0 z-10 space-y-2 border-b border-border bg-card/95 px-3.5 py-2 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search projects" placeholder="Search projects" className="h-8 pl-8" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} />
        </div>
        {(allTags.length > 0 || tag) && <Select ariaLabel="Filter by tag" value={tag} onChange={setTag} className="max-w-[14rem]" options={[
          { value: '', label: 'All tags' },
          ...[...new Set([...allTags, ...(tag && tag !== UNTAGGED ? [tag] : [])])].map((t) => ({ value: t, label: `${t} · ${tagCounts.get(t) ?? 0}` })),
          { value: UNTAGGED, label: `Untagged · ${untagged}` },
        ]} />}
      </div>
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Filter by status" className="scroll-thin -mx-1 flex min-w-0 flex-1 gap-1 overflow-x-auto px-1 pb-0.5">
          {statusChips.map((chip) => {
            const count = forStatus.filter((p) => inStatus(chip.value, p)).length
            const active = status === chip.value
            return <button key={chip.value} type="button" aria-pressed={active} onClick={() => setStatus(chip.value)} className={cn('inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', active ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground', !count && !active && 'opacity-55')}>
              {chip.label}<span className={cn('tabular-nums', active ? 'opacity-80' : 'text-muted-foreground')}>{count}</span>
            </button>
          })}
        </div>
      </div>
      <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground" aria-live="polite">
        <span>Showing <span className="font-medium text-foreground tabular-nums">{visible.length}</span> of {projects.length} projects{terms.length ? <> matching <span className="font-medium text-foreground">“{search.trim()}”</span></> : null}</span>
        {filtered && <button type="button" className="font-medium text-primary hover:underline" onClick={clearFilters}>Clear filters</button>}
      </div>
    </div>}
    {groups.length ? <ul aria-label="Projects">{groups.map((group) => <li key={group.status}>
      <div className="flex items-center gap-2 border-b border-border bg-subtle px-3.5 py-1.5">
        <Badge variant={STATUS_TONE[group.status]}>{group.status}</Badge><span className="text-[11px] text-muted-foreground tabular-nums">{group.items.length}</span>
      </div>
      <ul className="divide-y divide-border border-b border-border">{group.items.map((p) => <ProjectRow key={p.id} project={p} tags={tagsOf(p)} activeTag={tag} onTag={setTag} onEdit={() => edit(p)} />)}</ul>
    </li>)}</ul>
      : <CardContent>{!projects.length ? <Empty title="No projects yet">Track an integration, initiative or other focus here.</Empty>
        : <Empty title={status === 'open' && !query.trim() && !tag ? 'No open projects' : 'No projects match these filters'}><Button size="xs" variant="outline" className="mt-1" onClick={() => { setQuery(''); setTag(''); setStatus('all') }}>Show all {projects.length} projects</Button></Empty>}</CardContent>}
    <Dialog open={!!editor} onOpenChange={(open) => { if (!open && !saving) setEditor(null) }}>
      {editor && <SheetContent className="flex w-full max-w-lg flex-col">
        <DialogHeader><DialogTitle>{editor.id ? 'Edit project' : 'New project'}</DialogTitle><DialogDescription>Track the scope, status and next action.</DialogDescription></DialogHeader>
        <DialogBody className="space-y-3">
          <form id={formId} className="space-y-3" onSubmit={(event) => {
            event.preventDefault()
            startSaving(async () => {
              const result = await call(savePortfolioProjectAction(subject, editor.id, editor.values))
              if (result?.ok) setEditor(null)
            })
          }}>
            <Field label="Project name"><Input required maxLength={100} value={editor.values.name} onChange={(e) => update('name', e.target.value)} /></Field>
            <Field label="Description"><Textarea maxLength={1000} value={editor.values.description} onChange={(e) => update('description', e.target.value)} /></Field>
            <Field label="Status" htmlFor={statusId}><Select id={statusId} value={editor.values.status} onChange={(v) => update('status', v as ProjectStatus)} options={PROJECT_STATUSES.map((status) => ({ value: status, label: status }))} /></Field>
            <Field label="Next action"><Textarea maxLength={400} value={editor.values.nextAction} onChange={(e) => update('nextAction', e.target.value)} /></Field>
            <Field label="Source link"><Input type="url" value={editor.values.url} onChange={(e) => update('url', e.target.value)} /></Field>
          </form>
          {/* Tags save on their own, so this sits outside the project form. */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium">Tags</p>
            {editor.id ? <RecordTags kind="project" id={editor.id} name={editor.values.name || 'this project'} /> : <p className="text-xs text-muted-foreground">Save the project first, then add tags.</p>}
          </div>
        </DialogBody>
        <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={() => setEditor(null)}>Cancel</Button><Button type="submit" form={formId} disabled={saving}>Save project</Button></DialogFooter>
      </SheetContent>}
    </Dialog>
  </Card>
}

function ProjectRow({ project: p, tags, activeTag, onTag, onEdit }: { project: PortfolioProject; tags: string[]; activeTag: string; onTag: (tag: string) => void; onEdit: () => void }) {
  const closed = p.status === 'Done' || p.status === 'Archived'
  const tone = !p.nextAction ? 'none' : closed ? 'closed' : p.status === 'Blocked' ? 'blocked' : 'open'
  // Phones: title, next action, tags. Wider screens: title and tags beside the next action.
  return <li className="grid grid-cols-[minmax(0,1fr)_3.5rem] gap-x-3 gap-y-1.5 px-3.5 py-2.5 [grid-template-areas:'title_actions'_'next_next'_'tags_tags'] hover:bg-subtle/60 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3.5rem] md:[grid-template-areas:'title_next_actions'_'tags_next_actions']">
    <div className="min-w-0 [grid-area:title]">
      <button type="button" onClick={onEdit} className={cn('text-left text-[13px] leading-snug font-semibold hover:underline focus-visible:underline focus-visible:outline-none', closed && 'text-muted-foreground')}>{p.name}</button>
      {p.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground md:line-clamp-1" title={p.description}>{p.description}</p>}
    </div>
    <div className={cn('flex min-w-0 items-start gap-1.5 self-start rounded-md border-l-2 px-2 py-1.5 text-xs [grid-area:next]', {
      none: 'border-border text-muted-foreground italic', closed: 'border-border bg-muted/50 text-muted-foreground',
      blocked: 'border-warning bg-warning-soft text-foreground', open: 'border-primary bg-primary-soft/60 text-foreground',
    }[tone])}>
      <ArrowRight className={cn('mt-px size-3.5 shrink-0', { none: 'text-muted-foreground', closed: 'text-muted-foreground', blocked: 'text-warning', open: 'text-primary' }[tone])} />
      <span className="min-w-0"><span className="sr-only">Next action: </span><span className="line-clamp-3">{p.nextAction || 'No next action set'}</span></span>
    </div>
    {tags.length > 0 && <div className="flex flex-wrap gap-1 [grid-area:tags]">{tags.map((t) => <button key={t} type="button" aria-pressed={t === activeTag} aria-label={`Filter by tag ${t}`} onClick={() => onTag(t === activeTag ? '' : t)} className="rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <Badge variant={t === activeTag ? 'primary' : 'outline'} className="hover:border-border-strong hover:text-foreground">{t}</Badge>
    </button>)}</div>}
    <div className="flex items-start justify-end gap-0.5 [grid-area:actions]">
      {p.url && <a href={p.url} target="_blank" rel="noreferrer" aria-label={`Open source link for ${p.name}`} title="Open source link" className={cn(buttonVariants({ size: 'icon-xs', variant: 'ghost' }), 'text-muted-foreground hover:text-foreground')}><ExternalLink /></a>}
      <Button size="icon-xs" variant="ghost" aria-label={`Edit ${p.name}`} title="Edit project" className="text-muted-foreground hover:text-foreground" onClick={onEdit}><Pencil /></Button>
    </div>
  </li>
}

/** Converts an external organization into a managed business, after a confirmation. */
function ManageAsBusiness({ entity, size = 'sm' }: { entity: Pick<EntityRow, 'id' | 'name'>; size?: 'sm' | 'xs' }) {
  const { call, nav } = useStore()
  const [open, setOpen] = React.useState(false)
  const [busy, startBusy] = React.useTransition()
  return <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next) }}>
    <DialogTrigger asChild><Button variant={size === 'xs' ? 'link' : 'outline'} size={size} className={size === 'xs' ? 'px-0' : undefined}>Manage as a business</Button></DialogTrigger>
    <DialogContent hideClose={busy}>
      <DialogHeader><DialogTitle>Manage {entity.name} as a business?</DialogTitle><DialogDescription>For organizations you run day to day but don’t own.</DialogDescription></DialogHeader>
      <DialogBody className="space-y-2 text-[12.5px]">
        <p>{entity.name} gets the full business workspace: stage, health, autonomy, agents, routines and its app icon. It appears under <b>Managed for others</b> on Businesses, the Command Center and the business switcher.</p>
        <p className="text-muted-foreground">Its projects, tags and weekly review move with it. Its revenue and costs stay out of your company totals.</p>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        <Button type="button" disabled={busy} onClick={() => startBusy(async () => { const res = await call(manageEntityAction(entity.id)); if (res?.ok) { setOpen(false); nav('business', entity.id) } })}>{busy ? 'Converting…' : 'Manage as a business'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

function ExternalWorkspace({ entity }: { entity: EntityRow }) {
  const { knowledge } = useStore()
  const reviews = knowledge.filter((doc) => doc.biz === entity.name && doc.type === 'Business review')
  return <>
    <PageHeader title={entity.name} desc={entity.description}><KindBadge kind={entity.kind} /><ManageAsBusiness entity={entity} /><EngineeringWorkspaceLink businessId={entity.id} /></PageHeader>
    <div className="space-y-4">
      <RecordTags kind="external" id={entity.id} name={entity.name} />
      <BusinessChecklist subject={{ id: entity.id, kind: 'external' }} />
      <ProjectsPanel subject={{ id: entity.id, kind: 'external' }} />
      {reviews.length > 0 && <Card><CardHeader><CardTitle>Weekly reviews</CardTitle></CardHeader><CardContent className="space-y-3">{reviews.map((doc) => <details key={doc.id} className="rounded-md border border-border p-3 text-xs"><summary className="cursor-pointer font-medium">{doc.title}</summary><Markdown className="mt-2">{doc.body}</Markdown></details>)}</CardContent></Card>}
    </div>
  </>
}

const WS_TABS = ['Overview', 'Projects', 'Strategy', 'Product', 'Engineering', 'Marketing', 'Sales', 'Customers', 'Growth', 'Finances', 'AI Agents', 'Playbooks', 'Integrations', 'Knowledge', 'Activity', 'Settings']

/** The business's icon, with a dialog to upload an override or go back to the app icon. */
function BizIconEditor({ biz }: { biz: Business }) {
  const toast = useStore((st) => st.toast)
  const refresh = useStore((st) => st.refresh)
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  const send = async (init: RequestInit, done: string) => {
    setBusy(true)
    try {
      const res = await fetch(`/api/business-icon/${encodeURIComponent(biz.id)}`, init)
      const body = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) { toast(body.error ?? 'That icon could not be saved.', 'danger'); return }
      toast(done); refresh(); setOpen(false)
    } catch { toast('That icon could not be saved.', 'danger') } finally { setBusy(false) }
  }
  const upload = (file: File | undefined) => {
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) { toast('Use a PNG, JPEG, WebP or GIF image.', 'warning'); return }
    if (file.size > 2 * 1024 * 1024) { toast('That image is over 2 MB.', 'warning'); return }
    const form = new FormData(); form.append('file', file)
    void send({ method: 'POST', body: form }, `${biz.name} icon updated`)
  }
  return <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next) }}>
    <DialogTrigger asChild>
      <button type="button" aria-label={`Change ${biz.name} icon`} className="group relative shrink-0 rounded-[6px] focus-visible:outline-2 focus-visible:outline-ring">
        <BizMark biz={biz} size={44} />
        <span className="absolute inset-0 flex items-center justify-center rounded-[5px] bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"><Pencil className="size-4" /></span>
      </button>
    </DialogTrigger>
    <DialogContent hideClose={busy}>
      <DialogHeader><DialogTitle>{biz.name} icon</DialogTitle><DialogDescription>{biz.iconUrl ? 'Showing an uploaded image.' : biz.url ? `Showing the app icon from ${biz.url.replace(/^https?:\/\//, '')}. Upload an image to override it.` : 'This business has no website, so it shows its letter mark. Upload an image to use instead.'}</DialogDescription></DialogHeader>
      <DialogBody>
        <div
          className="flex items-center gap-4 rounded-md border border-dashed border-border-strong p-4"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); if (!busy) upload(e.dataTransfer.files[0]) }}
        >
          <BizMark biz={biz} size={64} />
          <div className="text-xs text-muted-foreground">Drop an image here or choose one. Square works best, at least 180×180. PNG, JPEG, WebP or GIF, up to 2 MB.</div>
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
      </DialogBody>
      <DialogFooter>
        {biz.iconUrl && <Button type="button" variant="ghost" disabled={busy} onClick={() => void send({ method: 'DELETE' }, `${biz.name} is back to its app icon`)}><RotateCcw />{biz.url ? 'Use app icon' : 'Remove image'}</Button>}
        <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        <Button type="button" disabled={busy} onClick={() => input.current?.click()}><ImageUp />{busy ? 'Saving…' : 'Upload image'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

export function BusinessWorkspace({ goalData, renderedAt }: { goalData: BusinessGoalData | null; renderedAt: string }) {
  const { route, businesses, entities, nav, moveStage, updateBiz, experiments, agents, updateAgent, playbooks, executePlaybook, runs, knowledge, scenario, toast, set, requestSunset, settings } = useStore()
  const demo = useDemo()
  const b = businesses.find((x) => x.id === route.bizId)
  const [tab, setTab] = React.useState('Overview')
  const [target, setTarget] = React.useState(1000)
  if (!b) {
    const entity = entities.find((e) => e.id === route.bizId && e.kind === 'external')
    if (entity) return <ExternalWorkspace entity={entity} />
    return <Empty title="Business not found"><Button variant="outline" size="sm" onClick={() => nav('businesses')}>Back to Businesses</Button></Empty>
  }
  const milestoneDays = reviewMilestoneDays(settings.reviewMilestoneDays, b.reviewMilestoneDays)
  const exps = experiments.filter((e) => e.biz === b.id)
  const openExps = exps.filter((e) => e.status !== 'Completed' && e.status !== 'Proposed').length
  const assigned = agents.filter((a) => a.businesses === 'all' || a.businesses.includes(b.id) || b.agentIds.includes(a.id))
  const isAssigned = (a: Agent) => b.agentIds.includes(a.id)
  const toggleAgent = (a: Agent) => { const on = isAssigned(a); updateBiz(b.id, { agentIds: on ? b.agentIds.filter((x) => x !== a.id) : [...b.agentIds, a.id] }); if (Array.isArray(a.businesses) && !on && !a.businesses.includes(b.id)) updateAgent(a.id, { businesses: [...a.businesses, b.id] }); toast(`${a.role} ${on ? 'unassigned from' : 'assigned to'} ${b.name}`) }
  const bizRuns = runs.filter((r) => r.bizId === b.id)
  const docs = knowledge.filter((k) => k.biz === b.name)
  const rm = demo ? ROADMAP[b.id] ?? [['Core workflow'], ['Onboarding'], ['To be defined']] : null
  const services = [['mergeboat', 'Engineering operations'], ['postpuffin', 'Marketing operations'], ['echofinch', 'AI discoverability'], ['tackpin', 'Product feedback']].filter(([id]) => id !== b.id)
  const live = demo && (b.kind === 'owned' || b.kind === 'internal')
  const sim = scenario === 'sim' && demo
  const cost = bizCost(b)
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <BizIconEditor biz={b} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h1 className="text-[26px] leading-none">{b.name}</h1><KindBadge kind={b.kind} simulated={b.simulated} /><StageBadge stage={b.stage} /></div>
            <Markdown className="mt-1.5 max-w-[80ch] text-[12.5px] text-muted-foreground">{b.description}</Markdown>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">{b.url && <a href={b.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-foreground">{b.url.replace('https://', '')}<ExternalLink className="size-3" /></a>}<HealthDot health={b.health} /><span>{b.daysInStage} day{b.daysInStage === 1 ? '' : 's'} in stage</span><span>Category: {b.reviewClass}</span>{!demo && <SourceBadge source={b.source} runId={b.sourceRunId} />}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Autonomy</span><AutonomyPicker value={b.autonomy} onChange={(v) => { updateBiz(b.id, { autonomy: v }); toast(`${b.name} autonomy set to ${AUTONOMY[v].label.toLowerCase()}`) }} max={b.kind === 'proposed' ? 2 : 4} />
          <Select ariaLabel="Lifecycle stage" className="w-48" value={b.stage} onChange={(v) => moveStage(b.id, v)} options={STAGES.map((s) => ({ value: s, label: s }))} />
        </div>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>{WS_TABS.map((t) => <TabsTrigger key={t} value={t}>{t}</TabsTrigger>)}</TabsList>

        <TabsContent value="Projects"><ProjectsPanel subject={{ id: b.id, kind: 'business' }} /></TabsContent>

        <TabsContent value="Overview">
          <div className="mb-3 space-y-3">
            {b.kind !== 'proposed' && <BusinessChecklist subject={{ id: b.id, kind: 'business' }} />}
            {goalData && <BusinessGoalCard businessId={b.id} businessName={b.name} businessUrl={b.url} data={goalData} renderedAt={renderedAt} />}
          </div>
          <div className="mb-3"><RecordTags kind="business" id={b.id} name={b.name} /></div>
          <StatGrid>
            <Stat label="MRR" value={sim && isCommercial(b) ? usd(simMrr(b)) : b.kind === 'internal' ? 'n/a' : b.revenueConnected ? usd(b.mrr) : '—'} basis={b.kind === 'internal' ? undefined : sim && isCommercial(b) ? 'sim' : b.revenueConnected ? 'actual' : 'unknown'} sub={b.kind === 'internal' ? 'Not a commercial product' : undefined} />
            <Stat label="Paying customers" value={sim && isCommercial(b) ? simCustomers(b) : b.kind === 'internal' ? 'n/a' : b.revenueConnected ? b.customers ?? 0 : '—'} basis={b.kind === 'internal' ? undefined : sim && isCommercial(b) ? 'sim' : b.revenueConnected ? 'actual' : 'unknown'} />
            <Stat label="Operating cost" value={usd(cost)} basis={cost === null ? undefined : b.costsBasis === 'actual' ? 'actual' : 'estimate'} sub={cost === null ? 'Not recorded yet' : b.budget !== null ? `of ${usd(b.budget)} budget` : 'No budget set'} />
            <Stat label="Founder hours per week" value={b.founderHours ?? '—'} basis={b.founderHours === null ? undefined : demo ? 'sample' : 'estimate'} sub={b.founderHours === null ? 'Not recorded yet' : undefined} />
            <Stat label="Open experiments" value={openExps} sub="Customer acquisition" onClick={() => setTab('Growth')} />
            <Stat label="Internal savings" value={b.internalSavingsHrs ? `${b.internalSavingsHrs} h / mo` : '—'} basis={b.internalSavingsHrs ? 'savings' : undefined} sub="For other portfolio products" />
          </StatGrid>
          <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr]">
            <div className="space-y-4">
              <AIBrief title={demo ? `Business manager briefing · ${b.name}` : `Summary from recorded data · ${b.name}`}>{managerBrief(b, openExps, demo).map((p, i) => <p key={i}>{p}</p>)}</AIBrief>
              <Card><CardHeader><CardTitle>Review milestones</CardTitle><span className="text-[11.5px] text-muted-foreground">{b.kind === 'internal' ? 'Internal infrastructure is reviewed on savings' : 'Days since launch'}</span></CardHeader>
                <CardContent><div className="grid grid-cols-3 gap-2 lg:grid-cols-6">{REVIEW_MILESTONES.map((m, i) => { const s = milestoneStatus(b, m.day, demo); return <div key={m.day} className={cn('rounded-md border p-2', s === 'met' ? 'border-success/40' : s === 'unverified' ? 'border-dashed border-border-strong' : 'border-border')}><div className="label-caps">Day {milestoneDays[i]}</div><div className="mt-0.5 text-xs font-medium leading-snug">{m.label}</div><div className="mt-1 text-[11px]">{s === 'met' ? <span className="text-success">Met</span> : s === 'unverified' ? <span className="text-muted-foreground">Unverified</span> : s === 'na' ? <span className="text-muted-foreground">n/a</span> : <span className="text-muted-foreground">Open</span>}</div></div> })}</div></CardContent></Card>
              <Card><CardHeader><CardTitle>Recent activity</CardTitle><Button variant="ghost" size="xs" onClick={() => setTab('Activity')}>All activity<ArrowRight /></Button></CardHeader><ActivityFeed bizId={b.id} limit={5} /></Card>
            </div>
            <div className="space-y-4">
              <Card><CardHeader><CardTitle><Target />Objectives</CardTitle></CardHeader><CardContent>{b.objectives.length === 0 ? <p className="text-xs text-muted-foreground">No objectives recorded yet.</p> : <ul className="space-y-1.5 text-[12.5px]">{b.objectives.map((o) => <li key={o} className="flex gap-2"><CircleDashed className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />{o}</li>)}</ul>}</CardContent></Card>
              <Card><CardHeader><CardTitle>Recommended next actions</CardTitle></CardHeader><CardContent className="space-y-2 text-[12.5px]">{b.nextAction ? <div className="flex gap-2"><ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" />{b.nextAction}</div> : <p className="text-xs text-muted-foreground">No next action recorded yet.</p>}{b.blockers.map((x) => <div key={x} className="flex gap-2 text-warning"><StatusDot kind="blocked" />{x}</div>)}{isCommercial(b) && !b.revenueConnected && <Button variant="outline" size="xs" onClick={() => nav('integrations')}>Connect a billing source</Button>}</CardContent></Card>
              <Card><CardHeader><CardTitle>Operational risks</CardTitle></CardHeader><CardContent>{b.risks.length === 0 ? <p className="text-xs text-muted-foreground">No risks recorded yet.</p> : <ul className="space-y-1.5 text-[12.5px]">{b.risks.map((o) => <li key={o} className="flex gap-2"><StatusDot kind="blocked" />{o}</li>)}</ul>}</CardContent></Card>
              <Card><CardHeader><CardTitle>Role in the ecosystem</CardTitle><Button variant="ghost" size="xs" onClick={() => { set({ focusNodeId: b.id }); nav('ecosystem') }}>Show on map<ArrowRight /></Button></CardHeader><CardContent className="text-[12.5px]">{b.ecosystemRole || <span className="text-xs text-muted-foreground">Not described yet.</span>}</CardContent></Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="Strategy">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>Positioning and stage</CardTitle></CardHeader><CardContent><DL rows={[['Tagline', b.tagline], ['Ecosystem role', b.ecosystemRole], ['Lifecycle stage', <StageBadge stage={b.stage} />], ['Strategic category', <Select ariaLabel="Strategic category" className="h-7 w-36 text-xs" value={b.reviewClass} onChange={(v) => updateBiz(b.id, { reviewClass: v })} options={(Object.keys(CLASS_INFO) as ReviewClass[]).map((c) => ({ value: c, label: c }))} />], ['What the category means', CLASS_INFO[b.reviewClass].desc]]} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Revenue target</CardTitle><Badge variant="info">Target, not a forecast</Badge></CardHeader><CardContent className="space-y-3 text-[12.5px]">
              {b.kind === 'internal' ? <p className="text-muted-foreground">No revenue target. This is internal infrastructure, measured by productivity gains and cost savings.</p> : <>
                <div className="flex items-center gap-2"><label htmlFor="rev-target" className="text-muted-foreground">MRR target by day 180</label><span className="text-muted-foreground">$</span><Input id="rev-target" type="number" min={0} step={100} className="w-28" value={target} onChange={(e) => setTarget(Number(e.target.value))} /></div>
                <div><div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Verified MRR</span><span className="num font-mono">{b.revenueConnected ? usd(b.mrr) : 'Unverified'} of {usd(target)}</span></div><Progress value={b.revenueConnected && target ? ((b.mrr ?? 0) / target) * 100 : 0} /></div>
                {(b.sim?.price ?? 0) > 0 && b.sim && <p className="text-xs text-muted-foreground">At an assumed {usd(b.sim.price)} a month, the target needs {Math.ceil(target / b.sim.price)} paying customers.</p>}</>}
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Objectives</CardTitle></CardHeader><CardContent><ol className="list-decimal space-y-1.5 pl-4 text-[12.5px]">{b.objectives.map((o) => <li key={o}>{o}</li>)}</ol></CardContent></Card>
            <Card><CardHeader><CardTitle>Risks and assumptions</CardTitle></CardHeader><CardContent><ul className="space-y-1.5 text-[12.5px]">{b.risks.map((o) => <li key={o} className="flex gap-2"><StatusDot kind="blocked" />{o}</li>)}</ul></CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="Product">
          {!rm ? <Empty title="No roadmap yet">Roadmap items appear here when they are recorded for this business. The factory does not guess them.</Empty> : <div className="grid gap-4 lg:grid-cols-3">{(['Now', 'Next', 'Later'] as const).map((h, i) => <Card key={h}><CardHeader><CardTitle>{h}</CardTitle><span className="text-[11.5px] text-muted-foreground">{['In progress', 'Planned', 'Proposed'][i]}</span></CardHeader><CardContent className="space-y-2">{rm[i].map((x) => <div key={x} className={cn('flex items-start gap-2 rounded-md border p-2 text-[12.5px]', i === 2 ? 'border-dashed border-border-strong' : 'border-border')}><StatusDot kind={i === 0 ? 'active' : i === 1 ? 'info' : 'proposed'} />{x}</div>)}</CardContent></Card>)}</div>}
          {demo && <Card className="mt-4"><CardHeader><CardTitle>Feedback from Tackpin</CardTitle><BasisBadge basis="sample" /></CardHeader>
            {live && b.id !== 'gridline' ? [['Pricing page: plan comparison is hard to scan on mobile', 'Layout', 'Agent opened a pull request'], ['Empty state on first login gives no next step', 'Onboarding', 'Grouped into roadmap item'], ['Settings save button gives no confirmation', 'Copy', 'Fixed and verified']].map(([t, tag, st]) => <div key={t} className="flex flex-wrap items-center gap-2.5 border-b border-border px-3.5 py-2 text-[12.5px] last:border-0"><span className="min-w-0 flex-1 basis-64">{t}</span><Badge variant="outline">{tag}</Badge><span className="w-48 text-xs text-muted-foreground">{st}</span></div>) : <div className="p-3.5"><Empty title="No feedback yet">Tackpin is installed when the product has a user interface in production.</Empty></div>}
          </Card>}
        </TabsContent>

        <TabsContent value="Engineering"><EngineeringPanel bizId={b.id} /></TabsContent>
        <TabsContent value="Marketing"><MarketingPanel bizId={b.id} /></TabsContent>

        <TabsContent value="Sales">
          {exps.filter((e) => e.channel === 'Direct outreach').length === 0 ? <Empty title="No sales motion yet">{b.name} has no direct outreach experiment. Propose one from the Growth tab, or run the first-customer playbook.</Empty> : (
            <Card><CardHeader><CardTitle>Direct outreach</CardTitle><span className="text-[11.5px] text-muted-foreground">Agents draft. Sending always needs your approval.</span></CardHeader>
              <DataTable label="Direct outreach experiments" data={exps.filter((e) => e.channel === 'Direct outreach')} columns={[
                { key: 'name', header: 'Experiment', className: 'font-medium', render: (_, e) => <>{e.name}{e.simulated && <Badge variant="sim" className="ml-1.5">Sim</Badge>}</> },
                { key: 'status', header: 'Status', render: (_, e) => <Badge variant={e.status === 'Running' ? 'primary' : 'default'}>{e.status}</Badge> },
                { key: 'leads', header: 'Leads', className: 'num text-right font-mono', render: (_, e) => e.id === 'ex4' ? 40 : e.leads },
                { key: 'replies', header: 'Replies', className: 'num text-right font-mono', render: () => 0 },
                { key: 'calls', header: 'Calls', className: 'num text-right font-mono', render: (_, e) => e.id === 'ex-rg1' ? 4 : 0 },
                { key: 'paid', header: 'Paid', className: 'num text-right font-mono', render: (_, e) => e.paid === null ? '?' : e.paid },
                { key: 'agentId', header: 'Owner', render: (_, e) => <AgentChip id={e.agentId} /> },
              ]} /></Card>)}
        </TabsContent>

        <TabsContent value="Customers">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>Paying customers</CardTitle>{b.kind !== 'internal' && <RevenueCell b={b} kind="customers" />}</CardHeader><CardContent>
              {b.kind === 'internal' ? <p className="text-[12.5px] text-muted-foreground">Open-source infrastructure. Its users are the portfolio’s own products and the public repository.</p> : !b.revenueConnected ? <Empty title="Customer list unavailable">No billing source is connected, so no customer is listed and none is invented. Sign-ups{b.growth ? ` (${b.growth.signups} last month)` : ''} are shown under Growth and are not customers.</Empty> : (b.customers ?? 0) === 0 ? <Empty title="No paying customers yet">The First Paying Customer milestone is open. {b.simulated && 'Four calls are booked from the validation waitlist (simulated).'}</Empty> : null}
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Customer feedback themes</CardTitle>{live && <BasisBadge basis="sample" />}</CardHeader><CardContent>{live ? <ul className="space-y-1.5 text-[12.5px]">{['Setup takes longer than expected on the first project', 'Wants weekly summary by email', 'Pricing page raises questions about limits'].map((x) => <li key={x} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground" />{x}</li>)}</ul> : <p className="text-[12.5px] text-muted-foreground">No customers and no feedback yet.</p>}</CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="Growth">{b.kind === 'internal' ? <Empty title="Not a commercial product">Growth and acquisition do not apply. See Finances for its savings.</Empty> : b.kind === 'proposed' ? <Empty title="Not launched">Acquisition experiments start after launch. The validation experiment is tracked under Idea of the Week.</Empty> : <GrowthPanel bizId={b.id} />}</TabsContent>
        <TabsContent value="Finances"><FinancePanel bizId={b.id} /></TabsContent>

        <TabsContent value="AI Agents">
          <Card><CardHeader><CardTitle>Agent responsibilities for {b.name}</CardTitle><span className="text-[11.5px] text-muted-foreground">Toggle to assign or unassign. Shared agents also serve other businesses.</span></CardHeader>
            <DataTable label={`Agents for ${b.name}`} data={agents} rowClassName={(a) => cn(!isAssigned(a) && 'opacity-60')}
              emptyState={<Empty title="No agent roles adopted yet">Adopt roles during setup or under AI Workforce, then assign them here.</Empty>}
              columns={[
                { key: 'assigned', header: 'Assigned', render: (_, a) => <Switch checked={isAssigned(a)} onCheckedChange={() => toggleAgent(a)} aria-label={`Assign ${a.role}`} /> },
                { key: 'id', header: 'Agent', render: (_, a) => <AgentChip id={a.id} className="font-medium" /> },
                { key: 'responsibilities', header: 'Responsibility here', className: 'max-w-md text-xs text-muted-foreground', render: (_, a) => a.responsibilities[0] },
                { key: 'autonomy', header: 'Autonomy', render: (_, a) => <AutonomyBadge level={a.autonomy} /> },
                { key: 'businesses', header: 'Scope', render: (_, a) => <Badge variant="outline">{a.businesses === 'all' ? 'All businesses' : `${a.businesses.length} businesses`}</Badge> },
                { key: 'spentMo', header: 'Spend / limit', className: 'num text-right font-mono text-xs', render: (_, a) => <>{usd(a.spentMo)} / {usd(a.spendLimit)}</> },
              ]} />
            <div className="border-t border-border px-3.5 py-2 text-[11.5px] text-muted-foreground">{assigned.length} agents can act on this business. Limits and permissions are managed in AI Workforce.</div></Card>
        </TabsContent>

        <TabsContent value="Playbooks">
          {bizRuns.length > 0 && <Card className="mb-4"><CardHeader><CardTitle>Runs for this business</CardTitle></CardHeader>{bizRuns.map((r) => <button key={r.id} onClick={() => nav(r.kind === 'launch' ? 'launch-factory' : r.kind === 'validation' ? 'idea-of-the-week' : 'playbooks')} className="flex w-full items-center gap-3 border-b border-border px-3.5 py-2 text-left text-[12.5px] last:border-0 hover:bg-subtle"><Badge variant={r.status === 'done' ? 'success' : 'primary'}>{r.status === 'done' ? 'Completed' : r.status}</Badge><span className="min-w-0 flex-1 truncate font-medium">{r.title}</span><Progress value={runProgress(r)} className="w-24" /><span className="num font-mono text-xs">${r.cost.toFixed(2)}</span><Badge variant="sim">Sim</Badge></button>)}</Card>}
          <Card><CardHeader><CardTitle>Run a playbook against {b.name}</CardTitle>{!demo && <span className="text-[11.5px] text-muted-foreground">Playbook runs are simulated in this version and only run in the demo.</span>}</CardHeader>{playbooks.length === 0 && <div className="p-3.5"><Empty title="No playbooks adopted yet">Adopt playbooks from the templates under Playbooks.</Empty></div>}
            {playbooks.map((p) => <div key={p.id} className="flex flex-wrap items-center gap-3 border-b border-border px-3.5 py-2 text-[12.5px] last:border-0"><div className="min-w-0 flex-1 basis-64"><span className="font-medium">{p.name}</span><span className="ml-2 font-mono text-[11px] text-muted-foreground">{p.version}</span><div className="truncate text-xs text-muted-foreground">{p.description}</div></div><Badge variant="outline">{p.category}</Badge><span className="num w-16 text-right font-mono text-xs text-muted-foreground">${p.steps.reduce((s, t) => s + t.cost, 0).toFixed(2)}</span><Button variant="outline" size="xs" disabled={!demo} onClick={() => { executePlaybook(p.id, b.id); set({ focusNodeId: p.id }); nav('playbooks') }}><Play />Execute</Button></div>)}</Card>
        </TabsContent>

        <TabsContent value="Integrations">
          <div className="grid gap-4 lg:grid-cols-2">
            {demo && <Card><CardHeader><CardTitle>Ecosystem services consumed</CardTitle></CardHeader>{services.map(([id, role]) => { const on = live && !(id === 'tackpin' && b.id === 'gridline'); return <div key={id} className="flex items-center gap-3 border-b border-border px-3.5 py-2.5 text-[12.5px] last:border-0"><BizName id={id} className="w-40 font-medium" /><span className="flex-1 text-muted-foreground">{role}</span><Badge variant={on ? 'success' : 'dashed'}>{on ? (b.simulated ? 'Connected (simulated)' : 'Connected') : 'Not connected'}</Badge></div> })}</Card>}
            <Card><CardHeader><CardTitle>Tools</CardTitle><Button variant="ghost" size="xs" onClick={() => nav('integrations')}>Manage<ArrowRight /></Button></CardHeader>{[['GitHub', live], ['Vercel', live && b.eng?.deploy !== 'none'], ['Neon', live && b.eng?.deploy !== 'none'], ['Sentry', live && b.eng?.deploy !== 'none'], ['Stripe', false], ['Google Analytics', live]].map(([n, on]) => <div key={n as string} className="flex items-center justify-between border-b border-border px-3.5 py-2 text-[12.5px] last:border-0"><span>{n}</span><Badge variant={on ? 'success' : n === 'Stripe' ? 'warning' : 'dashed'}>{on ? 'Connected (simulated)' : n === 'Stripe' ? 'Not connected. Revenue unverified.' : 'Not connected'}</Badge></div>)}</Card>
          </div>
        </TabsContent>

        <TabsContent value="Knowledge">{docs.length === 0 ? <Empty title="No knowledge recorded for this business yet">Experiment results, decisions and lessons appear here as agents and playbooks record them.<br /><button className="mt-2 text-primary hover:underline" onClick={() => nav('knowledge-base')}>Open the shared knowledge base</button></Empty> : <Card>{docs.map((d) => <button key={d.id} onClick={() => { set({ focusNodeId: d.id }); nav('knowledge-base') }} className="block w-full border-b border-border px-3.5 py-2.5 text-left last:border-0 hover:bg-subtle"><div className="flex items-center gap-2 text-[12.5px] font-medium">{d.title}<Badge variant="outline">{d.type}</Badge></div><p className="text-xs text-muted-foreground"><InlineMarkdown>{d.summary}</InlineMarkdown></p></button>)}</Card>}</TabsContent>
        <TabsContent value="Activity"><Card><ActivityFeed bizId={b.id} /></Card></TabsContent>

        <TabsContent value="Settings">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>Budget and autonomy</CardTitle></CardHeader><CardContent className="space-y-3 text-[12.5px]">
              <div className="flex items-center gap-2"><label htmlFor="ws-budget" className="w-44 text-muted-foreground">Monthly operating budget</label>$<Input id="ws-budget" type="number" min={0} step={10} className="w-28" value={b.budget ?? ''} placeholder="Not set" onChange={(e) => updateBiz(b.id, { budget: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} /></div>
              <div className="flex items-center gap-2"><span className="w-44 text-muted-foreground">Autonomy level</span><AutonomyPicker value={b.autonomy} onChange={(v) => updateBiz(b.id, { autonomy: v })} max={b.kind === 'proposed' ? 2 : 4} /></div>
              <p className="text-xs text-muted-foreground">{AUTONOMY[b.autonomy].label}. {AUTONOMY[b.autonomy].desc}</p>
            </CardContent></Card>
            <Card>
              <CardHeader><CardTitle>Review milestones for {b.name}</CardTitle><ReviewScheduleEditor days={milestoneDays} business={b} /></CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-muted-foreground">{b.reviewMilestoneDays ? 'Using a business-specific review schedule.' : 'Using the portfolio review schedule.'}</p>
                <dl className="space-y-1">{REVIEW_MILESTONES.map((m, i) => <div key={m.label} className="flex items-center justify-between gap-3 text-[12.5px]"><dt>{m.label}</dt><dd className="num whitespace-nowrap text-muted-foreground">Day {milestoneDays[i]}</dd></div>)}</dl>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2"><CardHeader><CardTitle>Lifecycle controls</CardTitle></CardHeader><CardContent className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => moveStage(b.id, b.stage === 'Paused' ? 'Launched' : 'Paused')}>{b.stage === 'Paused' ? <><Play />Resume business</> : <><Pause />Pause business</>}</Button>
              <Button variant="destructive-outline" size="sm" onClick={() => { requestSunset(b.id); set({ focusApprovalId: `ap-sunset-${b.id}` }); nav('approvals') }}><X />Request sunset</Button>
              <span className="text-xs text-muted-foreground">Shutting down a business always goes through the Approval Center. It cannot be delegated by policy.</span>
            </CardContent></Card>
          </div>
        </TabsContent>
      </Tabs>
    </>
  )
}

/* --------------------------------- AI Workforce -------------------------------- */
type OrgData = { title: string; sub: string; tone: 'founder' | 'portfolio' | 'manager' | 'specialist'; status?: string; onClick?: () => void }
function OrgNode({ data }: NodeProps<Node<OrgData>>) {
  const c = { founder: 'border-foreground bg-foreground text-background', portfolio: 'border-primary bg-card', manager: 'border-border-strong bg-card', specialist: 'border-border bg-card' }[data.tone]
  return (
    <button onClick={data.onClick} className={cn('w-[168px] rounded-md border px-2.5 py-1.5 text-left shadow-sm', c)}>
      <Handle type="target" position={Position.Top} className="!size-1 !border-0 !bg-transparent" />
      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold leading-tight">{data.status === 'active' && <span className="live-dot size-1.5 shrink-0 rounded-full bg-success" />}{data.status === 'paused' && <span className="size-1.5 shrink-0 rounded-full bg-warning" />}{data.title}</div>
      <div className={cn('mt-0.5 text-[10.5px]', data.tone === 'founder' ? 'opacity-70' : 'text-muted-foreground')}>{data.sub}</div>
      <Handle type="source" position={Position.Bottom} className="!size-1 !border-0 !bg-transparent" />
    </button>
  )
}
const orgTypes = { org: OrgNode }

export function AIWorkforce() {
  const { agents, updateAgent, routines, updateRoutine, runs, activity, businesses, emergencyStop, toast, nav, routineClient, settings, routineRuns } = useStore()
  const demo = useDemo()
  const [selId, setSelId] = React.useState<string | null>(null)
  const sel = agents.find((a) => a.id === selId)
  const { nodes, edges } = React.useMemo(() => {
    const tiers: Agent[][] = [agents.filter((a) => a.reportsTo === 'founder')]
    let prev = tiers[0]
    while (prev.length) { const next = agents.filter((a) => prev.some((p) => p.id === a.reportsTo)); if (!next.length) break; tiers.push(next); prev = next }
    const W = 184
    const widest = Math.max(...tiers.map((t) => t.length)) * W
    const nodes: Node<OrgData>[] = [{ id: 'founder', type: 'org', position: { x: widest / 2 - 84, y: 0 }, data: { title: settings.founderName ?? 'Founder', sub: 'Founder · strategy and capital', tone: 'founder' }, draggable: false }]
    tiers.forEach((t, ti) => { const sorted = [...t].sort((a, b) => a.reportsTo.localeCompare(b.reportsTo)); sorted.forEach((a, i) => nodes.push({ id: a.id, type: 'org', position: { x: (widest - sorted.length * W) / 2 + i * W, y: 96 + ti * 96 }, data: { title: a.role, sub: `${a.tier === 'portfolio' ? 'Portfolio' : a.tier === 'manager' ? 'Manager' : 'Specialist'} · ${a.businesses === 'all' ? 'all businesses' : a.businesses.length + ' businesses'}`, tone: a.tier, status: a.status, onClick: () => setSelId(a.id) }, draggable: false })) })
    const edges: Edge[] = agents.map((a) => ({ id: `${a.reportsTo}-${a.id}`, source: a.reportsTo, target: a.id, type: 'smoothstep', style: { stroke: 'var(--border-strong)', strokeWidth: 1.1 } }))
    return { nodes, edges }
  }, [agents, settings.founderName])
  const fmtWhen = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: settings.timeZone || 'UTC' })
  const realRuns = routineRuns.map((r) => ({ id: r.id, title: routines.find((x) => x.id === r.routineId)?.name ?? r.routineId, kind: 'routine', status: r.status === 'finished' ? 'done' : r.status, cost: 0, when: fmtWhen(r.startedAt), sim: false }))
  const demoRuns = demo ? [{ id: 'h1', title: 'Daily executive briefing', kind: 'routine', status: 'done', cost: 0, when: 'Today 7:00 AM', sim: false }, { id: 'h2', title: 'Daily customer acquisition monitoring', kind: 'routine', status: 'done', cost: 0, when: 'Today 6:30 AM', sim: false }, { id: 'h3', title: 'Resolve broken CI checks · Mergeboat', kind: 'playbook', status: 'done', cost: 0, when: 'Today 8:15 AM', sim: false }, { id: 'h4', title: 'Weekly AI visibility analysis', kind: 'routine', status: 'done', cost: 0, when: 'Wed Dec 2', sim: false }, { id: 'h5', title: 'Weekly Idea of the Week research', kind: 'routine', status: 'done', cost: 0, when: 'Mon Nov 30', sim: false }] : []
  const history = [...runs.map((r) => ({ id: r.id, title: r.title, kind: r.kind, status: r.status, cost: r.cost, when: 'This session', sim: true })), ...realRuns, ...demoRuns]
  const spent = knownSum(agents.map((a) => a.spentMo))
  const runs30 = knownSum(agents.map((a) => a.runs30))
  return (
    <>
      <PageHeader title="AI" accent="Workforce" desc="Who does the work. Agents hold persistent roles, routines put those roles on a schedule, and each execution is a run with its own log. The work itself happens in Claude, ChatGPT and Cursor." />
      {agents.length === 0 && <Card className="mb-4"><CardContent className="p-3.5"><Empty title="No agent roles adopted yet">Roles are templates until you adopt them. Adopt them during setup, or from the template library on AI Control.<div className="mt-2 flex justify-center gap-2"><Button variant="outline" size="xs" onClick={() => useStore.getState()._router?.push('/onboarding?step=routines')}>Choose roles and routines</Button></div></Empty></CardContent></Card>}
      <div className="mb-4 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Persistent agent roles" value={agents.length} sub={`${agents.filter((a) => a.status === 'active' && !emergencyStop).length} active · ${agents.filter((a) => a.shared).length} shared across businesses`} />
        <Stat label="Scheduled routines" value={routines.length} sub={`${routines.filter((r) => r.enabled).length} enabled`} />
        <Stat label="Execution runs (30 days)" value={runs30 === null ? '—' : runs30.toLocaleString()} basis={runs30 === null ? undefined : demo ? 'sample' : 'actual'} sub={runs30 === null ? 'No runs yet' : 'Individual executions with logs'} />
        <Stat label="Metered agent spend" value={usd(spent)} sub={spent === null ? 'Not recorded. Agents run on your AI plans' : 'Agents run on Claude, ChatGPT and Cursor plans'} />
      </div>
      <Tabs defaultValue="org">
        <TabsList><TabsTrigger value="org">Organization</TabsTrigger><TabsTrigger value="agents">Agents</TabsTrigger><TabsTrigger value="routines">Routines</TabsTrigger><TabsTrigger value="runs">Runs</TabsTrigger><TabsTrigger value="live">Live log</TabsTrigger></TabsList>
        <TabsContent value="org">
          <Card><CardHeader><CardTitle>Organizational chart</CardTitle><span className="text-[11.5px] text-muted-foreground">Founder, portfolio-level agents, managers and specialists. Select an agent for detail. Scroll to zoom.</span></CardHeader>
            <div className="h-[520px] bg-subtle"><ReactFlow nodes={nodes} edges={edges} nodeTypes={orgTypes} fitView fitViewOptions={{ padding: 0.12 }} minZoom={0.3} nodesConnectable={false}><Background gap={18} size={1} color="var(--border)" /><Controls showInteractive={false} position="bottom-right" /></ReactFlow></div></Card>
        </TabsContent>
        <TabsContent value="agents">
          <Card><DataTable label="Agents" data={agents} onRowClick={(a) => setSelId(a.id)} columns={[
            { key: 'id', header: 'Agent', render: (_, a) => <AgentChip id={a.id} className="font-medium" /> },
            { key: 'businesses', header: 'Scope', render: (_, a) => <Badge variant="outline">{a.businesses === 'all' ? 'Portfolio' : `${a.businesses.length} businesses`}</Badge> },
            { key: 'objective', header: 'Current objective', className: 'max-w-xs truncate text-xs text-muted-foreground' },
            { key: 'autonomy', header: 'Autonomy', render: (_, a) => <AutonomyBadge level={a.autonomy} /> },
            { key: 'runs30', header: 'Runs', className: 'num text-right font-mono', render: (_, a) => a.runs30 ?? '—' },
            { key: 'unassisted', header: 'Unassisted', className: 'num text-right font-mono', render: (_, a) => a.unassisted === null ? '—' : `${a.unassisted}%` },
            { key: 'spentMo', header: 'External spend / limit', className: 'num text-right font-mono text-xs', render: (_, a) => <>{usd(a.spentMo)} / {usd(a.spendLimit)}</> },
            { key: 'status', header: 'Status', render: (_, a) => <Badge variant={emergencyStop ? 'danger' : a.status === 'active' ? 'success' : a.status === 'paused' ? 'warning' : 'default'}>{emergencyStop ? 'Halted' : a.status}</Badge> },
          ]} /></Card>
        </TabsContent>
        <TabsContent value="routines">
          <Card><CardHeader><CardTitle>Recurring routines</CardTitle><Button variant="ghost" size="xs" onClick={() => nav('ai-control')}>Set up in an AI client<ArrowRight /></Button></CardHeader>
            <DataTable label="Recurring routines" data={routines} columns={[
              { key: 'enabled', header: 'On', render: (_, r) => <Switch checked={r.enabled} onCheckedChange={(v) => { updateRoutine(r.id, { enabled: v }); toast(`${r.name} ${v ? 'resumed' : 'paused'}`, 'info') }} aria-label={`Enable ${r.name}`} /> },
              { key: 'name', header: 'Routine', className: 'font-medium', render: (_, r) => <>{r.name}<div className="text-[11px] font-normal text-muted-foreground">{r.scope}</div></> },
              { key: 'trigger', header: 'Schedule or trigger', className: 'text-xs', render: (_, r) => r.trigger === 'Schedule' ? r.schedule : r.trigger },
              { key: 'agentId', header: 'Agent', render: (_, r) => <AgentChip id={r.agentId} /> },
              { key: 'autonomy', header: 'Autonomy', render: (_, r) => <AutonomyBadge level={r.autonomy} /> },
              { key: 'client', header: 'Runs in', render: (_, r) => routineClient[r.id] ? <ClientBadge id={routineClient[r.id]!} /> : <span className="text-xs text-warning">Unassigned</span> },
              { key: 'lastRun', header: 'Last run', className: 'text-xs text-muted-foreground', render: (_, r) => r.lastRun ? (r.lastRun.includes('T') ? fmtWhen(r.lastRun) : r.lastRun) : 'Never' },
              { key: 'nextRun', header: 'Next run', className: 'text-xs', render: (_, r) => r.enabled ? r.nextRun : 'Paused' },
            ]} /></Card>
        </TabsContent>
        <TabsContent value="runs">
          <Card><CardHeader><CardTitle>Execution history</CardTitle><span className="text-[11.5px] text-muted-foreground">Each row is one run: a single execution of a routine, playbook or workflow.</span></CardHeader>
            <DataTable label="Execution history" data={history}
              emptyState={<Empty title="No runs yet">Each time an AI client calls start_run for a routine, the run appears here with its steps and tool calls.</Empty>}
              columns={[
                { key: 'title', header: 'Run', className: 'font-medium', render: (_, h) => <>{h.title}{h.sim && <Badge variant="sim" className="ml-1.5">Sim</Badge>}</> },
                { key: 'kind', header: 'Type', render: (_, h) => <Badge variant="outline" className="capitalize">{h.kind}</Badge> },
                { key: 'status', header: 'Status', render: (_, h) => <Badge variant={h.status === 'done' ? 'success' : h.status === 'paused' ? 'warning' : 'primary'}>{h.status === 'done' ? 'Completed' : h.status}</Badge> },
                { key: 'cost', header: 'External spend', className: 'num text-right font-mono', render: (_, h) => `$${h.cost.toFixed(2)}` },
                { key: 'when', header: 'When', className: 'text-xs text-muted-foreground' },
              ]} /></Card>
        </TabsContent>
        <TabsContent value="live">
          <Card><CardHeader><CardTitle>Agent activity</CardTitle><span className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">{emergencyStop ? <><span className="size-1.5 rounded-full bg-danger" />Halted</> : <><span className="live-dot size-1.5 rounded-full bg-success" />{demo ? 'Live · simulated execution log' : 'Live · founder and AI client actions'}</>}</span></CardHeader>
            <div className="scroll-thin max-h-[480px] overflow-y-auto bg-subtle p-3 font-mono text-[11.5px] leading-relaxed">{activity.length === 0 && <span className="text-muted-foreground">Nothing yet. Actions appear here as AI clients and you make them.</span>}{activity.slice(0, 60).map((a) => <div key={a.id} className="flex gap-2.5 animate-in fade-in-0"><span className="num w-[62px] shrink-0 text-muted-foreground">{a.time}</span><StatusDot kind={a.kind} /><span className="w-40 shrink-0 truncate text-muted-foreground">{agents.find((x) => x.id === a.agentId)?.role ?? 'Founder'}</span><span className="w-28 shrink-0 truncate text-muted-foreground">{businesses.find((x) => x.id === a.biz)?.name ?? 'Portfolio'}</span><span className="min-w-0">{a.text}</span></div>)}</div></Card>
        </TabsContent>
      </Tabs>
      <Dialog open={!!sel} onOpenChange={(o) => !o && setSelId(null)}>
        {sel && <SheetContent>
          <DialogHeader><DialogTitle className="text-base">{sel.role}</DialogTitle><DialogDescription>{sel.tier === 'portfolio' ? 'Portfolio-level agent' : sel.tier === 'manager' ? 'Manager agent' : 'Specialist agent'} · reports to {sel.reportsTo === 'founder' ? 'the founder' : agents.find((a) => a.id === sel.reportsTo)?.role}{sel.shared ? ' · shared across businesses' : ''}</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-md border border-border bg-border"><Stat label="Runs (30 d)" value={sel.runs30 ?? '—'} /><Stat label="Unassisted" value={sel.unassisted === null ? '—' : `${sel.unassisted}%`} sub="Finished without you" /><Stat label="External spend" value={usd(sel.spentMo)} sub={`of ${usd(sel.spendLimit)} limit`} /></div>
            <DL rows={[['Current objective', sel.objective], ['Autonomy level', <AutonomyPicker value={sel.autonomy} onChange={(v) => updateAgent(sel.id, { autonomy: v })} />], ['Monthly spending limit', <span className="flex items-center gap-1">$<Input id="agent-limit" aria-label="Monthly spending limit" type="number" min={1} className="h-7 w-24" value={sel.spendLimit} onChange={(e) => updateAgent(sel.id, { spendLimit: Math.max(1, Number(e.target.value)) })} /></span>], ['Status', <span className="flex items-center gap-2"><Switch checked={sel.status !== 'paused'} onCheckedChange={(v) => updateAgent(sel.id, { status: v ? 'active' : 'paused' })} aria-label="Agent enabled" />{sel.status === 'paused' ? 'Paused' : 'Enabled'}</span>]]} />
            <section><h3 className="label-caps mb-1.5">Responsibilities</h3><ul className="space-y-1 text-[12.5px]">{sel.responsibilities.map((r) => <li key={r} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground" />{r}</li>)}</ul></section>
            <section><h3 className="label-caps mb-1.5">Assigned businesses</h3><div className="flex flex-wrap gap-1.5">{businesses.filter((b) => b.kind !== 'proposed' || (sel.businesses !== 'all' && sel.businesses.includes(b.id))).map((b) => { const on = sel.businesses === 'all' || sel.businesses.includes(b.id); return <button key={b.id} disabled={sel.businesses === 'all'} onClick={() => updateAgent(sel.id, { businesses: on ? (sel.businesses as string[]).filter((x) => x !== b.id) : [...(sel.businesses as string[]), b.id] })} className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs', on ? 'border-primary bg-primary-soft' : 'border-dashed border-border-strong text-muted-foreground')}><BizMark biz={b} size={14} />{b.name}{on ? <Check className="size-3" /> : <Plus className="size-3" />}</button> })}</div>{sel.businesses === 'all' && <p className="mt-1.5 text-[11px] text-muted-foreground">Portfolio scope. Serves every business, including new ones.</p>}</section>
            <section><h3 className="label-caps mb-1.5">Active tasks</h3><div className="space-y-1 text-[12.5px]">{activity.filter((a) => a.agentId === sel.id).slice(0, 3).map((a) => <div key={a.id} className="flex gap-2"><StatusDot kind={a.kind} />{a.text}</div>)}{!activity.some((a) => a.agentId === sel.id) && <span className="text-muted-foreground">Idle</span>}</div></section>
            <div className="grid gap-4 sm:grid-cols-2">
              <section><h3 className="label-caps mb-1.5">Connected tools</h3><div className="flex flex-wrap gap-1">{sel.tools.map((t) => <Badge key={t} variant="outline">{t}</Badge>)}</div></section>
              <section><h3 className="label-caps mb-1.5">Available MCP servers</h3><div className="flex flex-wrap gap-1">{sel.mcp.map((t) => <Badge key={t} className="font-mono">{t}</Badge>)}</div></section>
              <section><h3 className="label-caps mb-1.5">Permissions</h3><ul className="space-y-0.5 text-xs">{sel.permissions.map((r) => <li key={r} className="flex gap-1.5"><Check className="mt-0.5 size-3 shrink-0 text-success" />{r}</li>)}</ul></section>
              <section><h3 className="label-caps mb-1.5">Approval requirements</h3><ul className="space-y-0.5 text-xs">{sel.approvalRules.map((r) => <li key={r} className="flex gap-1.5"><StatusDot kind="blocked" />{r}</li>)}</ul></section>
            </div>
            <section><h3 className="label-caps mb-1.5">Escalation rules</h3><ul className="space-y-0.5 text-xs text-muted-foreground">{sel.escalation.map((r) => <li key={r}>Escalates when: {r.toLowerCase()}</li>)}</ul></section>
          </DialogBody>
          <DialogFooter><Button variant="outline" onClick={() => setSelId(null)}>Close</Button></DialogFooter>
        </SheetContent>}
      </Dialog>
    </>
  )
}
