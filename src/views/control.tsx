'use client'
import { AGENTS, AGENT_CLIENT, AI_CLIENTS, ALL_TOOLS, DOMAINS, ROUTINE_SPEC, TRACE, mcpUrl, routinePrompt } from '@/lib/live'
import * as React from 'react'
import { ArrowDown, ArrowRight, Ban, Check, Copy, Database, Eye, Hand, Lock, Pause, PencilLine, Play, RotateCcw, ShieldCheck, UserRound } from 'lucide-react'
import { AgentChip, AutonomyBadge, BasisBadge, ClientBadge, ClientMark, DL, Empty, PageHeader, Segmented, Stat } from '@/components/common'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogDescription, DialogHeader, DialogTitle, SheetContent } from '@/components/kit/dialog'
import { Select } from '@/components/kit/select'
import { Input } from '@/components/kit/input'
import { Switch } from '@/components/kit/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/kit/tabs'
import { DataTable, type DataColumn } from '@/components/kit/data-table'
import { type ClientId, type ToolMode } from '@/data/control'
import { cn, usd } from '@/lib/utils'
import { knownSum } from '@/lib/metrics'
import { canSchedule } from '@/data/clients'
import { Code, ConnectInstructions, OtherName, SupportFacts } from '@/components/connect'
import * as Act from '@/app/actions'
import { useStore } from '@/store'
import { InlineMarkdown, Markdown } from '@/components/markdown'
import { describeCadence, parseSchedule } from '@/lib/cadence'
import { buildRunnerPrompt } from '@/lib/routine-prompt'
import { AccountsOverview } from './accounts'

/** How an open run reads in the factory, from the status the AI last reported. */
const RUN_STATE: Record<string, { label: string; variant: 'info' | 'warning' | 'danger' | 'default' }> = {
  claimed: { label: 'Claimed', variant: 'info' },
  working: { label: 'Working', variant: 'info' },
  blocked: { label: 'Blocked', variant: 'danger' },
  waiting_approval: { label: 'Waiting on approval', variant: 'warning' },
}
const OUTCOME: Record<string, { label: string; variant: 'success' | 'default' | 'danger' | 'warning' }> = {
  done: { label: 'Done', variant: 'success' }, skipped: { label: 'Skipped', variant: 'default' }, failed: { label: 'Failed', variant: 'danger' }, partial: { label: 'Partial', variant: 'warning' },
}

const MODE: Record<ToolMode | 'check', { label: string; variant: 'default' | 'info' | 'primary' | 'warning' | 'outline'; icon: React.ComponentType<{ className?: string }> }> = {
  read: { label: 'Read', variant: 'info', icon: Eye },
  write: { label: 'Write', variant: 'primary', icon: PencilLine },
  propose: { label: 'Ask first', variant: 'warning', icon: Hand },
  check: { label: 'Check', variant: 'outline', icon: ShieldCheck },
}
function ModeBadge({ mode }: { mode: ToolMode | 'check' }) {
  const m = MODE[mode]
  return <Badge variant={m.variant}><m.icon />{m.label}</Badge>
}
const copy = (text: string, done: () => void) => { try { navigator.clipboard?.writeText(text).then(done, done) } catch { done() } }

/* ───────── How it works ───────── */

function Lane({ active, title, sub, icon: Icon, children, className }: { active?: boolean; title: string; sub: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-lg border bg-card p-3 transition-colors', active ? 'border-primary shadow-[0_0_0_1px_var(--primary)]' : 'border-border', className)}>
      <div className="mb-2.5 flex items-center gap-2"><Icon className="size-4 text-muted-foreground" /><div><div className="text-[12.5px] font-semibold leading-tight">{title}</div><div className="text-[11px] text-muted-foreground">{sub}</div></div></div>
      {children}
    </div>
  )
}
function Arrow({ label, back }: { label: string; back: string }) {
  return (
    <div className="flex shrink-0 items-center justify-center gap-2 py-1 lg:w-24 lg:flex-col lg:gap-1 lg:py-0">
      <span className="label-caps text-center text-[9.5px] leading-tight">{label}</span>
      <ArrowRight className="hidden size-4 text-primary lg:block" /><ArrowDown className="size-4 text-primary lg:hidden" />
      <span className="label-caps text-center text-[9.5px] leading-tight text-muted-foreground">{back}</span>
    </div>
  )
}

function HowItWorks() {
  const { clientAccess, routineClient, emergencyStop, nav } = useStore()
  const [step, setStep] = React.useState(-1)
  const [playing, setPlaying] = React.useState(false)
  React.useEffect(() => {
    if (!playing) return
    if (step >= TRACE.length - 1) { setPlaying(false); return }
    const t = setTimeout(() => setStep((s) => s + 1), 2200)
    return () => clearTimeout(t)
  }, [playing, step])
  const cur = step >= 0 ? TRACE[step] : null
  const lane = cur?.lane
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-stretch gap-1 lg:flex-row lg:items-stretch lg:gap-0">
        <Lane active={lane === 'client'} title="Your AI subscriptions" sub="They do all the thinking" icon={UserRound} className="lg:w-[27%]">
          <div className="space-y-1.5">
            {AI_CLIENTS.map((c) => { const n = Object.values(routineClient).filter((v) => v === c.id).length; return (
              <div key={c.id} className={cn('flex items-center gap-2 rounded-md border border-border bg-subtle px-2 py-1.5', !clientAccess[c.id].connected && 'opacity-50')}>
                <ClientMark id={c.id} size={22} />
                <div className="min-w-0 flex-1"><div className="text-[12.5px] font-medium leading-tight">{c.name}</div><div className="truncate text-[11px] text-muted-foreground">{c.scheduler}</div></div>
                <span className="num font-mono text-[11px] text-muted-foreground">{n} routines</span>
              </div>
            ) })}
          </div>
          <p className="mt-2.5 text-[11.5px] leading-snug text-muted-foreground">Each one runs its routines on its own schedule and calls the factory when it needs to read or change something.</p>
        </Lane>
        <Arrow label="Tool call over MCP" back="Data or a refusal" />
        <Lane active={lane === 'server'} title="Factory MCP server" sub="One door. Every call is checked" icon={ShieldCheck} className="lg:flex-1">
          <ol className="space-y-1.5 text-[12px]">
            {[
              ['Who is calling', 'Signed-in client, tied to a routine and an agent role'],
              ['Is it allowed', 'Tool is on that routine’s list and within its autonomy level'],
              ['Does it need you', 'Money, public posts and production become an approval request'],
              ['Is it true', 'Refuses unverified revenue, unlabeled costs and skipped stage gates'],
              ['Write it down', 'Every call lands in the audit log, allowed or refused'],
            ].map(([k, v], i) => <li key={k} className="flex gap-2 rounded-md border border-border bg-subtle px-2 py-1.5"><span className="num font-mono text-[11px] text-muted-foreground">{i + 1}</span><span><b className="font-medium">{k}.</b> <span className="text-muted-foreground">{v}</span></span></li>)}
          </ol>
          {emergencyStop && <div className="mt-2 rounded-md bg-danger-soft px-2 py-1.5 text-[11.5px] text-danger">Emergency stop is on. start_run answers stop to every client.</div>}
        </Lane>
        <Arrow label="Allowed changes" back="Labeled data" />
        <Lane active={lane === 'data' || lane === 'founder'} title="Factory data" sub="The single source of truth" icon={Database} className="lg:w-[27%]">
          <div className="flex flex-wrap gap-1">{DOMAINS.map((d) => <button key={d.id} onClick={() => nav(d.page)} className="rounded border border-border bg-subtle px-1.5 py-0.5 text-[11px] hover:border-border-strong">{d.name}</button>)}</div>
          <div className={cn('mt-2.5 flex items-start gap-2 rounded-md border px-2 py-1.5 text-[11.5px] leading-snug', lane === 'founder' ? 'border-warning bg-warning-soft text-warning' : 'border-dashed border-border-strong text-muted-foreground')}><Hand className="mt-0.5 size-3.5 shrink-0" />Approvals are decided by you in this app. No AI client has a tool for it.</div>
        </Lane>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader><CardTitle>Follow one run: the daily briefing in Claude</CardTitle>
            <div className="flex items-center gap-1.5">
              {step >= 0 && <Button variant="ghost" size="xs" onClick={() => { setStep(-1); setPlaying(false) }}><RotateCcw />Reset</Button>}
              <Button size="xs" variant={playing ? 'outline' : 'default'} onClick={() => { if (playing) setPlaying(false); else { if (step >= TRACE.length - 1) setStep(0); else if (step < 0) setStep(0); setPlaying(true) } }}>{playing ? <><Pause />Pause</> : <><Play />{step < 0 ? 'Play' : step >= TRACE.length - 1 ? 'Replay' : 'Resume'}</>}</Button>
            </div>
          </CardHeader>
          <ol>
            {TRACE.map((t, i) => {
              const on = i === step, done = i < step
              return (
                <li key={i}>
                  <button onClick={() => { setStep(i); setPlaying(false) }} aria-current={on ? 'step' : undefined} className={cn('flex w-full items-start gap-3 border-b border-border px-3.5 py-2.5 text-left last:border-0', on ? 'bg-primary-soft/40' : 'hover:bg-subtle')}>
                    <span className={cn('num mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px]', on ? 'border-primary bg-primary text-primary-foreground' : done ? 'border-success text-success' : 'border-border-strong text-muted-foreground')}>{done ? <Check className="size-3" /> : i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[12.5px] font-medium">{t.title}</span>{t.tool && <code className="rounded bg-muted px-1 py-px font-mono text-[11px]">{t.tool}</code>}{t.mode && <ModeBadge mode={t.mode} />}</span>
                      {(on || step < 0) && <span className="mt-1 block text-[12px] leading-snug text-muted-foreground">{t.detail}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </Card>
        <div className="space-y-4">
          <Card><CardHeader><CardTitle>What the factory is, and is not</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-[12.5px] leading-snug">
              <p><b className="font-semibold">It holds the data and the rules.</b> Businesses, approvals, budgets, routines and the audit log live here.</p>
              <p><b className="font-semibold">It never calls a model.</b> It stores no model key and has no token bill. An AI client you already pay for does the reasoning and reaches in through tools.</p>
              <p><b className="font-semibold">It can say no.</b> A tool call outside a routine’s list, above its autonomy level, or against a data rule is refused and logged.</p>
            </CardContent>
          </Card>
          <Card><CardHeader><CardTitle>Three kinds of tool</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-[12px]">
              {(['read', 'write', 'propose'] as const).map((m) => <div key={m} className="flex items-start gap-2"><span className="w-[74px] shrink-0"><ModeBadge mode={m} /></span><span className="text-muted-foreground">{m === 'read' ? 'Returns data with its label. Changes nothing.' : m === 'write' ? 'Changes data directly, if the routine’s autonomy level allows it.' : 'Cannot change anything. Creates a request that waits for you.'} <span className="num font-mono text-foreground">{ALL_TOOLS.filter((t) => t.mode === m).length}</span></span></div>)}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

/* ───────── Data access ───────── */

function DataAccess() {
  const nav = useStore((s) => s.nav)
  const [mode, setMode] = React.useState<'all' | ToolMode>('all')
  const [open, setOpen] = React.useState<string>('approvals')
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[72ch] text-[12.5px] text-muted-foreground">Everything an AI client can do to factory data is on this page. If a tool is not listed, the action is not possible from Claude, ChatGPT or Cursor.</p>
        <Segmented ariaLabel="Filter tools" value={mode} onChange={setMode} options={[{ value: 'all', label: `All ${ALL_TOOLS.length}` }, { value: 'read', label: 'Read' }, { value: 'write', label: 'Write' }, { value: 'propose', label: 'Ask first' }]} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {DOMAINS.map((d) => {
          const tools = d.tools.filter((t) => mode === 'all' || t.mode === mode)
          if (!tools.length) return null
          const isOpen = open === d.id || mode !== 'all'
          return (
            <Card key={d.id} className={cn(isOpen && 'lg:col-span-2')}>
              <button className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-left" onClick={() => setOpen(open === d.id ? '' : d.id)} aria-expanded={isOpen}>
                <span className="text-[13px] font-semibold">{d.name}</span>
                <span className="min-w-0 flex-1 basis-48 truncate text-xs text-muted-foreground">{d.holds}</span>
                <span className="flex items-center gap-1">{(['read', 'write', 'propose'] as const).map((m) => { const n = d.tools.filter((t) => t.mode === m).length; return n ? <Badge key={m} variant={MODE[m].variant}>{n} {MODE[m].label.toLowerCase()}</Badge> : null })}</span>
              </button>
              {isOpen && (
                <div className="border-t border-border">
                  <DataTable label={`${d.name} tools`} data={tools} columns={[
                    { key: 'name', header: 'Tool', render: (_, t) => <code className="font-mono text-[11.5px]">{t.name}</code> },
                    { key: 'mode', header: 'Access', render: (_, t) => <ModeBadge mode={t.mode} /> },
                    { key: 'does', header: 'What it does', className: 'text-xs' },
                    { key: 'min', header: 'Needs level', render: (_, t) => <AutonomyBadge level={t.min} /> },
                    { key: 'rule', header: 'Rule the server enforces', className: 'max-w-xs text-xs text-muted-foreground', render: (_, t) => t.rule ?? 'None beyond the routine’s tool list' },
                  ]} />
                  <div className="flex flex-wrap items-start gap-2 border-t border-border bg-subtle px-3.5 py-2 text-[12px]"><Ban className="mt-0.5 size-3.5 shrink-0 text-danger" /><span className="min-w-0 flex-1"><b className="font-medium">An AI can never:</b> <span className="text-muted-foreground">{d.never}</span></span><Button variant="ghost" size="xs" onClick={() => nav(d.page)}>Open this data<ArrowRight /></Button></div>
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}

/* ───────── Routine setup ───────── */


function RoutineSetup() {
  const { businesses, entities, routines, routineRuns, routineClient, routineSetup, updateRoutine, toast, clientAccess, clients, clientAccounts, settings, _router, call } = useStore()
  const fmtWhen = (v: string | null) => (!v ? 'Never' : v.includes('T') ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: settings.timeZone || 'UTC' }) : v)
  const [selId, setSelId] = React.useState<string | null>(null)
  const [addingReviews, startAddingReviews] = React.useTransition()
  const sel = routines.find((r) => r.id === selId)
  const setClient = (id: string, value: string) => {
    const account = clientAccounts.find((a) => a.id === value)
    useStore.getState().setRoutineClient(id, account?.clientId ?? ((value || null) as ClientId | null), account?.id)
  }
  const mark = (id: string, v: boolean) => useStore.getState().setRoutineSetup(id, v)
  // Read once per mount: "due" is coarse (runners check in hourly), and the page refreshes on every change.
  const [now] = React.useState(() => Date.now())
  const openRun = (id: string) => routineRuns.find((x) => x.routineId === id && x.status === 'running')
  const dueNow = routines.filter((r) => r.id !== 'r-pr' && r.enabled && r.nextDueAt && new Date(r.nextDueAt).getTime() <= now && !openRun(r.id)).length
  const runnerPrompt = buildRunnerPrompt(settings.companyName)
  const selClient = sel ? routineClient[sel.id] : null
  const client = selClient ? AI_CLIENTS.find((c) => c.id === selClient) ?? null : null
  const selAccount = clientAccounts.find((a) => a.id === sel?.accountId)
  const scheduled = client ? canSchedule(client.id) : false
  const spec = sel ? sel.spec ?? ROUTINE_SPEC[sel.id] : null
  const role = sel ? AGENTS.find((a) => a.id === sel.agentId)?.role ?? 'agent' : ''
  const prompt = sel ? routinePrompt(sel, role) : ''
  const options = [{ value: '', label: 'Unassigned' }, ...clients.flatMap((c) => [
    ...(canSchedule(c.id) ? [{ value: c.id as string, label: `${c.name} · Default` }] : []),
    ...clientAccounts.filter((a) => a.clientId === c.id).map((a) => ({ value: a.id, label: `${c.name} · ${a.name}${canSchedule(c.id) ? '' : ' (on demand)'}` })),
  ])]
  const hasPortfolio = businesses.some((b) => b.kind === 'owned' || b.kind === 'internal' || b.kind === 'managed') || entities.some((e) => e.kind === 'external')
  return (
    <div className="space-y-3">
      <Card>
        <CardHeader><CardTitle>One hourly task per AI</CardTitle><span className="text-[11.5px] text-muted-foreground">Set up each AI once. The factory decides which routines are due.</span></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            {[
              ['1', 'Connect once', 'Create a token for the AI under Clients and tokens, then add the Factory MCP to that AI with it.'],
              ['2', 'Create one scheduled task', 'In that AI, create a single scheduled task that runs every hour.'],
              ['3', 'Paste the runner prompt', 'It is the same for every AI. The token tells the factory who is calling; new routines need no change there.'],
            ].map(([n, t, d]) => <div key={n} className="rounded-lg border border-border bg-card p-3"><div className="flex items-center gap-2"><span className="num inline-flex size-5 items-center justify-center rounded-full bg-foreground font-mono text-[10px] text-background">{n}</span><span className="text-[12.5px] font-semibold">{t}</span></div><p className="mt-1.5 text-[12px] leading-snug text-muted-foreground">{d}</p></div>)}
          </div>
          <Code text={runnerPrompt} label="Copy runner prompt" />
          <p className="text-[11.5px] text-muted-foreground">Each hour the AI calls check_in, claims due routines with start_run, reports working or blocked with set_run_status and closes each run with finish_run. Two AIs never run the same routine at once. Routines already set up as their own scheduled tasks keep working.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Routines and where they run</CardTitle>
          <span className="text-[11.5px] text-muted-foreground"><span className="num font-mono text-foreground">{dueNow}</span> due now</span>
          <div className="flex flex-wrap gap-2">
            {hasPortfolio && <Button size="xs" variant="outline" disabled={addingReviews} onClick={() => startAddingReviews(async () => { await call(Act.addPortfolioReviewsAction()) })}>Add weekly business reviews</Button>}
            <Button size="xs" variant="outline" onClick={() => _router.push('/onboarding?step=5')}>Add from templates</Button>
          </div>
        </CardHeader>
        {routines.length === 0 ? <div className="p-3.5"><Empty title="No routines adopted">Adopt routine templates, then assign each one to a client that can run scheduled work.</Empty></div> : (
        <DataTable label="Routines" data={routines} columns={(() => {
          const info = (r: typeof routines[number]) => {
            const c = routineClient[r.id], isSet = routineSetup[r.id]
            const account = clientAccounts.find((a) => a.id === r.accountId)
            const off = (c && !clientAccess[c]?.connected) || account?.connected === false
            const manual = c && !canSchedule(c)
            const cadence = parseSchedule(r.schedule)
            const live = openRun(r.id)
            const liveState = live ? RUN_STATE[live.state ?? 'working'] : null
            const outcome = r.lastOutcome ? OUTCOME[r.lastOutcome] : null
            const overdue = r.id !== 'r-pr' && r.enabled && r.nextDueAt && new Date(r.nextDueAt).getTime() <= now
            return { c, isSet, off, manual, cadence, live, liveState, outcome, overdue }
          }
          const cols: DataColumn<typeof routines[number]>[] = [
            { key: 'enabled', header: 'On', render: (_, r) => <Switch checked={r.enabled} onCheckedChange={(v) => { updateRoutine(r.id, { enabled: v }); toast(`${r.name} ${v ? 'resumed' : 'paused'}. start_run now answers ${v ? 'go' : 'stop'}.`, 'info') }} aria-label={`Enable ${r.name}`} /> },
            { key: 'name', header: 'Routine', className: 'font-medium', render: (_, r) => <>{r.name}<div className="text-[11px] font-normal text-muted-foreground">{r.spec?.tools.length ?? ROUTINE_SPEC[r.id]?.tools.length ?? 2} tools · {r.scope}</div></> },
            { key: 'agentId', header: 'Role', render: (_, r) => <AgentChip id={r.agentId} className="text-xs" /> },
            { key: 'accountId', header: 'Runs in', render: (_, r) => <Select ariaLabel={`AI client for ${r.name}`} className="h-7 w-44 text-xs" value={r.accountId ?? routineClient[r.id] ?? ''} onChange={(v) => setClient(r.id, v)} options={options} /> },
            { key: 'schedule', header: 'Schedule', className: 'text-xs', render: (_, r) => { const { manual, cadence, overdue } = info(r); return <>{r.id === 'r-pr' ? 'GitHub events' : manual ? 'On demand' : r.businessChecksActive ? 'Per-check schedules' : describeCadence(cadence)}{r.id !== 'r-pr' && !manual && r.enabled && <div className={cn('text-[11px]', overdue ? 'text-warning' : 'text-muted-foreground')}>{r.nextDueAt ? `${overdue ? 'Due since' : 'Next'} ${fmtWhen(r.nextDueAt)}` : cadence.kind === 'manual' ? '' : 'Next due set at the next check-in'}</div>}</> } },
            { key: 'status', header: 'Status', render: (_, r) => { const { c, off, manual, live, liveState, overdue } = info(r); return !c ? <Badge variant="warning">Unassigned: will not run</Badge> : off ? <Badge variant="danger">Disconnected</Badge> : !r.enabled ? <Badge variant="default">Paused</Badge> : liveState ? <div><Badge variant={liveState.variant}>{liveState.label}</Badge>{(live?.blockedOn || live?.currentStep) && <div className="mt-0.5 max-w-52 truncate text-[11px] text-muted-foreground" title={live.blockedOn ?? live.currentStep}>{live.blockedOn ?? live.currentStep}</div>}</div> : manual ? <Badge variant="info">On demand</Badge> : overdue ? <Badge variant="warning">Due</Badge> : r.id === 'r-pr' ? <Badge variant="info">Event driven</Badge> : !r.nextDueAt && r.businessChecksActive ? <Badge variant="default">No upcoming checks</Badge> : <Badge variant="success">Scheduled</Badge> } },
            { key: 'lastRun', header: 'Last run', className: 'text-xs text-muted-foreground', render: (_, r) => { const { outcome } = info(r); return <>{fmtWhen(r.lastRun)}{outcome && <div className="mt-0.5"><Badge variant={outcome.variant}>{outcome.label}</Badge></div>}</> } },
            { key: 'lastVerifiedRun', header: 'Verified trigger', className: 'text-xs', render: (_, r) => {
              const run = r.lastVerifiedRun
              if (!run) return <span className="text-muted-foreground">No verified run</span>
              return <>{fmtWhen(run.at)}<div className="text-muted-foreground">{run.source === 'runner' ? 'Hourly runner' : 'GitHub'} · {OUTCOME[run.outcome]?.label ?? run.outcome}</div></>
            } },
            { key: 'actions', header: '', className: 'text-right', render: (_, r) => { const { c, isSet } = info(r); return <Button variant="ghost" size="xs" disabled={!c} onClick={() => setSelId(r.id)}>{r.businessChecksActive ? 'Runner details' : isSet ? 'View setup' : 'Details'}<ArrowRight /></Button> } },
          ]
          return cols
        })()} />)}
      </Card>
      <p className="text-[11.5px] text-muted-foreground">A routine runs in its assigned account: that AI sees it in check_in when it is due. Use accounts marked On demand from a chat or session in that client.</p>

      <Dialog open={!!sel} onOpenChange={(o) => !o && setSelId(null)}>
        {sel && client && spec && (
          <SheetContent className="w-full max-w-xl">
            <DialogHeader><DialogTitle className="text-base">Set up “{sel.name}”</DialogTitle><DialogDescription>Use {client.name}{selAccount && ` · ${selAccount.name}`}. {sel.businessChecksActive ? 'This business uses the shared hourly runner.' : scheduled ? `Create the schedule in ${client.name}.` : 'Paste the instructions into a chat to run on demand.'}</DialogDescription></DialogHeader>
            <DialogBody className="space-y-4">
              <DL rows={[['Role', <AgentChip id={sel.agentId} />], ['Runs in', selAccount ? `${client.name} · ${selAccount.name}` : <ClientBadge id={client.id} />], ['Trigger', sel.businessChecksActive ? 'Per-check schedules' : scheduled ? spec.when : 'On demand'], ['Autonomy', <AutonomyBadge level={sel.autonomy} />], ['Changes', spec.writes], ['Reports to', sel.notify]]} />
              <section>
                <div className="label-caps mb-1.5">Step 1 · Connect {client.name} to the factory</div>
                <p className="mb-1.5 text-[12.5px]">{client.connect}</p>
                <ConnectInstructions id={client.id} />
                <p className="mt-1 flex items-start gap-1.5 text-[11.5px] text-muted-foreground"><Lock className="mt-0.5 size-3 shrink-0" />Tokens are created under Clients and tokens, shown once and stored here only as a hash.</p>
              </section>
              {scheduled && !sel.businessChecksActive && <section>
                <div className="label-caps mb-1.5">Step 2 · Create the scheduled work</div>
                <p className="text-[12.5px]">{client.schedule}</p>
                <div className="mt-1.5 rounded-md border border-border bg-subtle px-2.5 py-1.5 text-[12.5px]"><span className="text-muted-foreground">{client.trigger}:</span> <b className="font-medium">{spec.when}</b></div>
              </section>}
              <section>
                <div className="label-caps mb-1.5">Step {scheduled ? 3 : 2} · Paste these instructions</div>
                <Code text={sel.businessChecksActive ? runnerPrompt : prompt} label={sel.businessChecksActive ? 'Copy runner prompt' : 'Copy prompt'} />
              </section>
              <section>
                <div className="label-caps mb-1.5">Tools this routine may call</div>
                <div className="flex flex-wrap gap-1">{(sel.businessChecksActive ? ['check_in', 'start_run', 'get_business', 'search_knowledge', 'set_run_status', 'log_run_step', 'finish_run'] : spec.tools).map((t) => { const def = ALL_TOOLS.find((x) => x.name === t); return <span key={t} className="inline-flex items-center gap-1 rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[11px]">{def && <span className={cn('size-1.5 rounded-full', def.mode === 'read' ? 'bg-info' : def.mode === 'write' ? 'bg-primary' : 'bg-warning')} />}{t}</span> })}</div>
                <p className="mt-1.5 text-[11.5px] text-muted-foreground">start_run hands {client.name} this list. Any other tool is refused for this run, even if {client.name} tries it.</p>
              </section>
              {selAccount && !selAccount.write && <p className="rounded-md border border-border p-2.5 text-xs text-muted-foreground">This account is read-only. It can track a run, but tools that save results or request approval will be refused.</p>}
              <div className="rounded-md border border-dashed border-border-strong px-2.5 py-2 text-[12px] text-muted-foreground"><b className="font-medium text-foreground">Check before relying on it.</b> {client.caveat}</div>
              {scheduled && !sel.businessChecksActive && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-[12px] text-muted-foreground">{routineSetup[sel.id] ? 'Marked as set up by an operator. See Verified trigger for execution evidence.' : 'Not set up yet. The factory will not expect runs.'}</span>
                <Button size="sm" variant={routineSetup[sel.id] ? 'outline' : 'default'} onClick={() => { mark(sel.id, !routineSetup[sel.id]); toast(routineSetup[sel.id] ? 'Marked as not set up' : `${sel.name} marked as set up in ${client.name}`, routineSetup[sel.id] ? 'info' : 'success') }}>{routineSetup[sel.id] ? 'Mark as not set up' : <><Check />I have set this up</>}</Button>
              </div>}
            </DialogBody>
          </SheetContent>
        )}
      </Dialog>
    </div>
  )
}

/* ───────── Clients and cost ───────── */

function TokenControls({ id, accountId }: { id: ClientId; accountId?: string }) {
  const { clients, call } = useStore()
  const c = clients.find((x) => x.id === id)!
  const tokens = c.tokens.filter((t) => t.accountId === accountId)
  const [fresh, setFresh] = React.useState<string | null>(null)
  const create = async () => { const r = await call(Act.createTokenAction(id, undefined, accountId)); if (r?.ok && r.data) setFresh(r.data.token) }
  return (
    <div className="space-y-2 border-t border-border pt-2.5 text-[12.5px]">
      <div className="flex items-center justify-between gap-2"><span className="font-medium">MCP tokens</span><Button size="xs" variant="outline" onClick={create}>New token</Button></div>
      {tokens.length === 0 && !fresh && <p className="text-[11.5px] text-muted-foreground">Create a token to connect this account.</p>}
      <ul className="space-y-1">{tokens.map((t) => (
        <li key={t.id} className="flex items-center gap-2 text-[11.5px]"><span className="font-mono">…{t.hint}</span><span className="text-muted-foreground">{t.lastUsedAt ? `used ${new Date(t.lastUsedAt).toLocaleString()}` : 'never used'}</span><Button size="xs" variant="ghost" className="ml-auto" onClick={() => { if (confirm(`Revoke token …${t.hint}? ${c.name} calls with it will be refused.`)) void call(Act.revokeTokenAction(t.id)) }}>Revoke</Button></li>
      ))}</ul>
      {fresh && (
        <div className="space-y-2 rounded-md border border-warning/40 bg-warning-soft/40 p-2">
          <div className="flex items-center justify-between gap-2"><p className="text-[11.5px] font-medium">Shown once. Copy what you need now.</p><Button size="xs" variant="ghost" onClick={() => setFresh(null)}>Done</Button></div>
          <Code text={fresh} label="Copy token" />
          <ConnectInstructions id={id} token={fresh} />
        </div>
      )}
      {!fresh && <details className="text-[11.5px]"><summary className="cursor-pointer text-muted-foreground">How to connect {c.name}</summary><div className="mt-2"><ConnectInstructions id={id} /></div></details>}
    </div>
  )
}

function ClientAccounts({ id, providerName }: { id: ClientId; providerName: string }) {
  const { clientAccounts, clients, call } = useStore()
  const [label, setLabel] = React.useState('')
  const [adding, startAdding] = React.useTransition()
  const accounts = clientAccounts.filter((a) => a.clientId === id)
  const parent = clients.find((client) => client.id === id)
  return <div className="space-y-2 border-t border-border pt-2.5">
    <h4 className="text-[12.5px] font-medium">Additional accounts</h4>
    <form className="flex gap-2" onSubmit={(event) => {
      event.preventDefault()
      startAdding(async () => { if ((await call(Act.addClientAccountAction(id, label)))?.ok) setLabel('') })
    }}>
      <Input aria-label={`${providerName} account label`} placeholder="Account label" required minLength={2} maxLength={60} value={label} onChange={(event) => setLabel(event.target.value)} />
      <Button type="submit" variant="outline" size="sm" disabled={adding}>Add account</Button>
    </form>
    {accounts.map((a) => <details key={a.id} className="rounded-md border border-border p-2">
      <summary className="cursor-pointer text-xs font-medium">{a.name}</summary>
      <div className="mt-2 space-y-2 text-xs">
        <label className="flex items-center justify-between gap-2">Account enabled<Switch checked={a.connected} aria-label={`${a.name} enabled`} onCheckedChange={(connected) => { void call(Act.setAccountAccessAction(a.id, { connected })) }} /></label>
        <label className="flex items-center justify-between gap-2">Allow writes<Switch checked={a.write && !!parent?.write} disabled={!a.connected || !parent?.connected || !parent.write} aria-label={`${a.name} may write`} onCheckedChange={(write) => { void call(Act.setAccountAccessAction(a.id, { write })) }} /></label>
        <TokenControls id={id} accountId={a.id} />
      </div>
    </details>)}
  </div>
}

function ClientsAndCost() {
  const { clientAccess, routineClient, routines, businesses, toast, clients, settings } = useStore()
  const demo = settings.mode === 'demo'
  const flat = knownSum(clients.map((c) => c.fee))
  const withCosts = businesses.filter((b) => b.costs)
  const apis = knownSum(withCosts.map((b) => b.costs!.ai))
  const total = flat === null && apis === null ? null : (flat ?? 0) + (apis ?? 0)
  const setAccess = (id: ClientId, p: Partial<{ connected: boolean; write: boolean }>) => useStore.getState().setClientAccess(id, p)
  const none = !clients.some((c) => c.lastSeenAt || c.tokens.length)
  return (
    <div className="space-y-4">
      {none && <p className="rounded-md border border-border bg-subtle px-3 py-2 text-[12.5px] text-muted-foreground">No AI client is connected. That is fine: the factory works without one, and you can enter everything yourself. To let a client help, create a token for it below and follow its instructions.</p>}
      <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {AI_CLIENTS.map((c) => {
          const a = clientAccess[c.id] ?? { connected: true, write: true }
          const live = clients.find((x) => x.id === c.id)!
          const mine = routines.filter((r) => routineClient[r.id] === c.id)
          const roles = AGENTS.filter((x) => AGENT_CLIENT[x.id] === c.id)
          return (
            <Card key={c.id} className={cn(!a.connected && 'opacity-70')}>
              <CardHeader><span className="flex items-center gap-2"><ClientMark id={c.id} size={22} /><CardTitle>{c.name}</CardTitle></span><Badge variant={!a.connected ? 'default' : live.lastSeenAt ? 'success' : live.tokens.length ? 'warning' : 'outline'}>{!a.connected ? 'Cut off' : live.lastSeenAt ? 'Connected' : live.tokens.length ? 'Waiting for first call' : 'No token'}</Badge></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-[12.5px] leading-snug">{c.job}</p>
                {c.id === 'other' && <OtherName key={c.name} />}
                <details className="rounded-md border border-border px-2.5 py-1.5"><summary className="cursor-pointer text-[12px] font-medium">What {c.name} supports</summary><div className="mt-2"><SupportFacts id={c.id} /></div></details>
                <DL rows={[['Scheduled as', canSchedule(c.id) ? c.scheduler : 'On demand only'], ['Data scope', c.defaultScope], ['Routines', mine.length ? mine.map((r) => r.name).join(', ') : 'None assigned'], ['Agent roles', roles.length ? roles.map((r) => r.role).join(', ') : 'None'], ['Last call', live.lastSeenAt ? new Date(live.lastSeenAt).toLocaleString() : 'Never'], ['Plan cost', c.fee === null || c.fee === undefined ? <span className="text-muted-foreground">Not entered</span> : <span className="flex items-center gap-1.5"><span className="num font-mono">{usd(c.fee)} / mo</span>{demo && <BasisBadge basis="sample" />}</span>]]} />
                <div className="space-y-2 border-t border-border pt-2.5">
                  <label className="flex items-center justify-between gap-3 text-[12.5px]">Connected to the factory<Switch checked={a.connected} onCheckedChange={(v) => { setAccess(c.id, { connected: v }); toast(v ? `${c.name} can call the factory again` : `${c.name} is cut off. Its ${mine.length} routines will be refused.`, v ? 'success' : 'warning') }} aria-label={`${c.name} connected`} /></label>
                  <label className="flex items-center justify-between gap-3 text-[12.5px]">Allowed to write<Switch checked={a.write && a.connected} disabled={!a.connected} onCheckedChange={(v) => { setAccess(c.id, { write: v }); toast(v ? `${c.name} can write within each routine’s limits` : `${c.name} is read-only. Write tools are refused.`, 'info') }} aria-label={`${c.name} may write`} /></label>
                </div>
                <div><div className="text-[12.5px] font-medium">Default account</div><TokenControls id={c.id} /></div>
                <ClientAccounts id={c.id} providerName={c.name} />
              </CardContent>
            </Card>
          )
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>What AI costs in this setup</CardTitle>{demo && <BasisBadge basis="sample" />}</CardHeader>
          <DataTable label="AI costs" data={[
            { id: 'agents', line: 'Agent and routine work', billed: 'Inside your AI plans. No per-token bill', monthly: '$0' },
            ...AI_CLIENTS.filter((c) => demo || c.fee !== null || clients.find((x) => x.id === c.id)?.lastSeenAt).map((c) => ({ id: c.id, line: `${c.name} plan`, billed: c.fee === null || c.fee === undefined ? 'Flat fee. Not entered' : 'Flat fee', monthly: usd(c.fee) })),
            { id: 'apis', line: 'Product AI APIs', billed: withCosts.length ? `Still metered. Recorded for ${withCosts.length} of ${businesses.length} businesses` : 'Still metered. Not recorded yet', monthly: usd(apis) },
            { id: 'total', line: 'Known total', billed: '', monthly: usd(total), total: true },
          ]} rowClassName={(r) => r.total ? 'font-semibold' : ''} columns={[
            { key: 'line', header: 'Line', render: (_, r) => <span className={r.total ? 'font-semibold' : 'font-medium'}>{r.line}</span> },
            { key: 'billed', header: 'How it is billed', className: 'text-xs text-muted-foreground' },
            { key: 'monthly', header: 'Monthly', className: 'num text-right font-mono' },
          ]} />
        </Card>
        <Card><CardHeader><CardTitle>What a subscription cannot cover</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-[12.5px] leading-snug">
            <p><b className="font-semibold">AI your products run for their own customers.</b> When a product calls a model for one of its users, that happens on a server with no one signed in. It needs an API key and is billed per use. {apis === null ? 'No such cost is recorded yet.' : `The ${usd(apis)} above is ${demo ? 'a sample figure' : 'what is recorded'} for that.`}</p>
            <p><b className="font-semibold">Usage limits.</b> Plans cap how much you can run. When a client hits its cap, its routines stop until the limit resets. The factory shows those as missed, it cannot run them for you.</p>
            <p><b className="font-semibold">Truly continuous work.</b> A subscription client runs when its schedule or trigger fires. “Continuous” pull request maintenance becomes an event-triggered automation.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}


/* ───────── Runs and tool calls (live from the Factory MCP) ───────── */

function RunsAndCalls() {
  const { routineRuns, auditLog, routines, clientAccounts } = useStore()
  const calls = auditLog.filter((a) => a.kind === 'tool_call')
  const routineName = (id?: string) => routines.find((r) => r.id === id)?.name ?? id ?? '—'
  const isClient = (id: string): id is ClientId => AI_CLIENTS.some((c) => c.id === id)
  const accountName = (id?: string) => id ? clientAccounts.find((a) => a.id === id)?.name : undefined
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.3fr]">
      <Card><CardHeader><CardTitle>Routine runs</CardTitle><span className="text-[11.5px] text-muted-foreground">Claimed with start_run, newest first, with the status each AI reports</span></CardHeader>
        {routineRuns.length === 0 ? <div className="p-3.5"><Empty title="No runs yet">When an AI client calls start_run at {mcpUrl()}, its run appears here with every step it logged.</Empty></div> : (
          <div className="max-h-[560px] overflow-y-auto">{routineRuns.map((r) => (
            <div key={r.id} className="border-b border-border px-3.5 py-2.5 last:border-0">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">{isClient(r.clientId) ? <ClientBadge id={r.clientId} /> : <span className="text-xs">{r.clientId}</span>}{r.accountId && <span>{accountName(r.accountId)}</span>}<span className="font-medium">{routineName(r.routineId)}</span>{r.prEvent && <a className="text-xs text-primary underline" href={`https://github.com/${r.prEvent.repository}/pull/${r.prEvent.number}`}>{r.prEvent.repository} #{r.prEvent.number} · {r.prEvent.head_sha.slice(0, 7)}</a>}{r.status === 'running' ? <Badge variant={RUN_STATE[r.state ?? 'working'].variant}>{RUN_STATE[r.state ?? 'working'].label}</Badge> : r.outcome && OUTCOME[r.outcome] ? <Badge variant={OUTCOME[r.outcome].variant}>{OUTCOME[r.outcome].label}</Badge> : <Badge variant={r.status === 'finished' ? 'success' : 'danger'}>{r.status}</Badge>}{r.status === 'abandoned' && <Badge variant="danger">Abandoned</Badge>}<span className="font-mono text-[11px] text-muted-foreground">{r.id} · L{r.autonomy}</span><span className="ml-auto font-mono text-[11px] text-muted-foreground">{new Date(r.startedAt).toLocaleString()}</span></div>
              {r.status === 'running' && (r.blockedOn || r.currentStep) && <p className={cn('mt-1 text-[12px] leading-snug', r.state === 'blocked' && 'text-danger')}>{r.state === 'blocked' ? `Blocked: ${r.blockedOn}${r.needs ? ` · needs ${r.needs.replace('_', ' ')}` : ''}` : r.currentStep}{r.progress != null && ` · ${r.progress}%`}{r.statusAt && <span className="text-muted-foreground"> · updated {new Date(r.statusAt).toLocaleTimeString()}</span>}</p>}
              {r.summary && <Markdown className="mt-1 text-[12px] leading-snug">{r.summary}</Markdown>}
              {r.nextNote && <p className="mt-1 text-[11.5px] leading-snug text-muted-foreground">Note for next run: <InlineMarkdown>{r.nextNote}</InlineMarkdown></p>}
              <ul className="mt-1.5 space-y-0.5">{r.steps.map((st, i) => <li key={i} className={cn('flex gap-2 font-mono text-[11px]', st.kind === 'refused' ? 'text-danger' : 'text-muted-foreground')}>{st.kind === 'refused' ? <Ban className="mt-0.5 size-3 shrink-0" /> : <Check className="mt-0.5 size-3 shrink-0" />}<span>{st.text}</span></li>)}</ul>
            </div>))}</div>)}
      </Card>
      <Card><CardHeader><CardTitle>Tool calls</CardTitle><span className="text-[11.5px] text-muted-foreground">Every call, allowed or refused. Append-only.</span></CardHeader>
        {calls.length === 0 ? <div className="p-3.5"><Empty title="No tool calls yet">The audit log records every Factory MCP call here, including refusals.</Empty></div> : (
          <div className="max-h-[560px] overflow-y-auto"><DataTable label="Tool calls" data={calls} columns={[
            { key: 'time', header: 'Time', className: 'num whitespace-nowrap font-mono text-[11px]' },
            { key: 'actor', header: 'Client', render: (_, a) => <>{isClient(a.actor) ? <ClientBadge id={a.actor} /> : <span className="text-xs">{a.actor}</span>}{a.accountId && <div className="mt-1 text-xs">{accountName(a.accountId)}</div>}</> },
            { key: 'tool', header: 'Tool', className: 'font-mono text-[11.5px]' },
            { key: 'routineId', header: 'Routine', className: 'text-xs text-muted-foreground', render: (_, a) => routineName(a.routineId) },
            { key: 'outcome', header: 'Outcome', render: (_, a) => <div className="flex flex-col gap-0.5"><Badge className="w-fit" variant={a.outcome === 'refused' ? 'danger' : 'success'}>{a.outcome}</Badge>{a.reason && <span className="max-w-xs text-[11px] leading-snug text-muted-foreground">{a.reason}</span>}</div> },
          ]} /></div>)}
      </Card>
    </div>
  )
}

export function AIControl() {
  const { routines, routineSetup, clients, settings } = useStore()
  const demo = settings.mode === 'demo'
  const [tab, setTab] = React.useState(() => (clients.some((c) => c.tokens.length) ? 'accounts' : 'clients'))
  return (
    <>
      <PageHeader title="AI" accent="Control" desc="The factory has no model of its own. Your AI clients (Claude, Claude Code, ChatGPT, Cursor, Grok or another MCP client) do the work on plans you already pay for, and reach factory data through one MCP server that checks every call. Connecting one is optional." />
      <div className="mb-4 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Metered agent spend" value="$0" sub="Agent work runs inside your AI plans" />
        <Stat label="AI clients connected" value={`${clients.filter((c) => c.lastSeenAt && c.connected).length} of ${clients.length}`} basis={demo ? 'sim' : undefined} sub="Connected means it has called the factory" />
        <Stat label="Factory tools" value={ALL_TOOLS.length} sub={`${ALL_TOOLS.filter((t) => t.mode === 'read').length} read, ${ALL_TOOLS.filter((t) => t.mode === 'write').length} write, ${ALL_TOOLS.filter((t) => t.mode === 'propose').length} ask first`} />
        <Stat label="Routines set up" value={`${routines.filter((r) => routineSetup[r.id]).length} of ${routines.length}`} basis={demo ? 'sim' : undefined} tone={routines.some((r) => !routineSetup[r.id]) ? 'warning' : undefined} sub={`${routines.filter((r) => r.lastVerifiedRun).length} with a verified runner or GitHub run`} />
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList><TabsTrigger value="accounts">Accounts</TabsTrigger><TabsTrigger value="how">How it works</TabsTrigger><TabsTrigger value="data">Data access</TabsTrigger><TabsTrigger value="routines">Routine setup</TabsTrigger><TabsTrigger value="clients">Clients and tokens</TabsTrigger><TabsTrigger value="runs">Runs and tool calls</TabsTrigger></TabsList>
        <TabsContent value="accounts"><AccountsOverview onOpenRoutines={() => setTab('routines')} /></TabsContent>
        <TabsContent value="how"><HowItWorks /></TabsContent>
        <TabsContent value="data"><DataAccess /></TabsContent>
        <TabsContent value="routines"><RoutineSetup /></TabsContent>
        <TabsContent value="clients"><ClientsAndCost /></TabsContent>
        <TabsContent value="runs"><RunsAndCalls /></TabsContent>
      </Tabs>
    </>
  )
}
