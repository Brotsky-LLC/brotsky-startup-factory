'use client'

import { useState, useTransition, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, Plus, Target, X } from 'lucide-react'
import { saveBusinessGoalAction, setBusinessGoalStatusAction } from '@/app/actions'
import { Badge, type BadgeVariant } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/kit/dialog'
import { Field, Input, Textarea } from '@/components/kit/input'
import { Progress } from '@/components/kit/progress'
import { Select } from '@/components/kit/select'
import { Switch } from '@/components/kit/switch'
import { businessGoalState, businessGoalToday, type BusinessGoal, type BusinessGoalCycle, type BusinessGoalInput } from '@/lib/business-goals'
import { checkCadence, type BusinessCheckState } from '@/lib/business-routine'
import { useIsAdmin, useStore } from '@/store'

export type BusinessGoalData = { goal: BusinessGoal | null; cycles: BusinessGoalCycle[] }
type Observation = NonNullable<BusinessGoalInput['baseline']>

const statusLabels: Record<ReturnType<typeof businessGoalState>, [string, BadgeVariant]> = {
  draft: ['Draft', 'default'],
  active: ['Active', 'success'],
  paused: ['Paused', 'warning'],
  expired: ['Past deadline', 'warning'],
  target_met: ['Target reached', 'success'],
}
const metricNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 })
const calendarDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const formatDay = (day: string) => calendarDate.format(new Date(`${day}T00:00:00Z`))

const pilots = {
  brotsky: {
    name: 'Brotsky, LLC',
    title: 'Sign two paying software-building clients',
    offer: 'Monthly software-building service. Review refunds, acquisition and delivery costs, and founder hours alongside paid invoices.',
    metricLabel: 'Clients with an agreed scope and a paid first invoice',
    targetValue: 2,
    sourceHint: 'Use paid invoices, acquisition and delivery costs, and founder hours.',
  },
  mentionmoth: {
    name: 'MentionMoth',
    title: 'Convert three MentionMoth workspaces to paid',
    offer: 'MentionMoth AI visibility monitoring for brands and agencies. Review sign-ups and first completed audits to see where new workspaces stall.',
    metricLabel: 'New workspaces with a first paid invoice in live Stripe, excluding tests and trials',
    targetValue: 3,
    sourceHint: 'Use live Stripe paid invoices and the MentionMoth sign-up and audit funnel.',
  },
}

type Pilot = keyof typeof pilots
type EditorMode = 'goal' | Pilot

function pilotFor(name: string, url?: string): Pilot | null {
  const normalized = name.toLowerCase().replace(/[^a-z]/g, '')
  let domain = ''
  if (url) {
    try { domain = new URL(url).hostname.replace(/^www\./, '') } catch {}
  }
  if (/^brotsky(?:designs)?(?:llc)?$/.test(normalized) || domain === 'brotskydesigns.com') return 'brotsky'
  if (/^mentionmoth(?:com)?$/.test(normalized) || domain === 'mentionmoth.com' || domain === 'app.mentionmoth.com') return 'mentionmoth'
  return null
}

function pilotDefaults(pilot: Pilot, today: string): BusinessGoalInput {
  const deadline = new Date(`${today}T00:00:00Z`)
  deadline.setUTCDate(deadline.getUTCDate() + 30)
  const { title, offer, metricLabel, targetValue } = pilots[pilot]
  return {
    title, offer, metricLabel, targetValue,
    deadline: deadline.toISOString().slice(0, 10),
    checkId: null,
    sources: [],
    allowInternalDraft: true,
    baseline: null,
    latest: null,
  }
}

function readObservation(form: FormData, key: string): Observation | null {
  const value = String(form.get(`${key}-value`) ?? '')
  const sourceUrl = String(form.get(`${key}-source`) ?? '').trim()
  const observedOn = String(form.get(`${key}-date`) ?? '')
  if (value === '' && !sourceUrl && !observedOn) return null
  return { value: value === '' ? Number.NaN : Number(value), sourceUrl, observedOn }
}

function ObservationFields({ name, label, observation, today }: { name: string; label: string; observation?: Observation | null; today: string }) {
  return <fieldset className="space-y-2 rounded-md border border-border p-2.5">
    <legend className="px-1 text-xs font-medium">{label}</legend>
    <div className="grid grid-cols-2 gap-2">
      <Field label={`${label} value`}><Input name={`${name}-value`} type="number" step="any" defaultValue={observation?.value} /></Field>
      <Field label="Date observed"><Input name={`${name}-date`} type="date" max={today} defaultValue={observation?.observedOn} /></Field>
    </div>
    <Field label="Evidence URL"><Input name={`${name}-source`} type="url" placeholder="https://" defaultValue={observation?.sourceUrl} /></Field>
  </fieldset>
}

function GoalEditor({ goal, pilot, checks, timeZone, today, saving, error, onSave, onCancel }: {
  goal: BusinessGoal | null
  pilot: Pilot | null
  checks: BusinessCheckState[]
  timeZone: string
  today: string
  saving: boolean
  error: string
  onSave: (input: BusinessGoalInput, revision: number | null) => void
  onCancel: () => void
}) {
  const defaults = goal ?? (pilot ? pilotDefaults(pilot, today) : undefined)
  const [revision] = useState(goal?.revision ?? null)
  const [checkId, setCheckId] = useState(defaults?.checkId ?? '')
  const [allowInternalDraft, setAllowInternalDraft] = useState(defaults?.allowInternalDraft ?? false)
  const [sourceRows, setSourceRows] = useState(() => {
    const sources = defaults?.sources ?? []
    return (sources.length ? sources : [{ label: '', url: '' }]).map((source, id) => ({ ...source, id }))
  })
  const [nextSourceId, setNextSourceId] = useState(sourceRows.length)
  const selectedCheckMissing = checkId !== '' && !checks.some(({ id }) => id === checkId)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    const sources = sourceRows.map(({ id }) => ({
      label: field(`source-${id}-label`),
      url: field(`source-${id}-url`),
    })).filter(({ label, url }) => label || url)
    onSave({
      title: field('title'), offer: field('offer'), metricLabel: field('metric'),
      targetValue: Number(field('target')), deadline: field('deadline'),
      checkId: checkId || null, sources, allowInternalDraft,
      baseline: readObservation(form, 'baseline'), latest: readObservation(form, 'latest'),
    }, revision)
  }

  return <form onSubmit={submit} className="flex min-h-0 flex-col">
    <DialogHeader>
      <DialogTitle>{goal ? 'Edit business goal' : 'Create business goal'}</DialogTitle>
      <DialogDescription>{goal?.status === 'active' ? 'Saved changes apply to future runs.' : 'Save a draft, then activate it when the routine check is ready.'}</DialogDescription>
    </DialogHeader>
    <DialogBody className="space-y-4">
      <fieldset disabled={saving} className="min-w-0 space-y-3">
        <Field label="Goal"><Input name="title" required maxLength={120} defaultValue={defaults?.title} /></Field>
        <Field label="Offer or scope"><Textarea name="offer" required maxLength={500} defaultValue={defaults?.offer} /></Field>
        <Field label="Success metric" hint="Choose a number that should increase as the goal progresses.">
          <Input name="metric" required maxLength={120} defaultValue={defaults?.metricLabel} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Target value"><Input name="target" type="number" required step="any" defaultValue={defaults?.targetValue} /></Field>
          <Field label="Deadline"><Input name="deadline" type="date" required defaultValue={defaults?.deadline} /></Field>
        </div>
        <Field label="Recurring routine check" hint={checks.length ? 'This check determines when the runner works on the goal.' : 'Set up a recurring check under Business routine to activate this goal.'}>
          <Select className="w-full" value={checkId} onChange={setCheckId} options={[
            { value: '', label: 'Choose later' },
            ...(selectedCheckMissing ? [{ value: checkId, label: 'Saved check is unavailable' }] : []),
            ...checks.map((check) => ({ value: check.id, label: `${check.name} · ${checkCadence(check, timeZone)}` })),
          ]} />
        </Field>
        <div className="rounded-md border border-border p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <label className="text-xs font-medium" htmlFor="goal-allow-draft">Allow private drafts</label>
              <p className="mt-0.5 text-xs text-muted-foreground">The runner can save working drafts to this goal’s run history.</p>
            </div>
            <Switch id="goal-allow-draft" checked={allowInternalDraft} onCheckedChange={setAllowInternalDraft} />
          </div>
        </div>
      </fieldset>

      <fieldset disabled={saving} className="min-w-0 space-y-2 rounded-md border border-border p-2.5">
        <legend className="px-1 text-xs font-medium">Data sources</legend>
        <p className="text-xs text-muted-foreground">Link reports the assigned runner is authorized to read. {pilot && pilots[pilot].sourceHint}</p>
        {sourceRows.map(({ id, label, url }, index) => <div key={id} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
          <Field label={`Source ${index + 1} name`} className="col-span-2 sm:col-span-1"><Input name={`source-${id}-label`} defaultValue={label} maxLength={120} placeholder="Paid invoices" /></Field>
          <Field label={`Source ${index + 1} URL`}><Input name={`source-${id}-url`} type="url" defaultValue={url} maxLength={2000} placeholder="https://" /></Field>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove source ${index + 1}`} onClick={() => setSourceRows((rows) => rows.filter((row) => row.id !== id))}><X /></Button>
        </div>)}
        <Button type="button" variant="outline" size="xs" disabled={sourceRows.length >= 10} onClick={() => {
          setSourceRows((rows) => [...rows, { id: nextSourceId, label: '', url: '' }])
          setNextSourceId(nextSourceId + 1)
        }}><Plus /> Add source</Button>
      </fieldset>

      <fieldset disabled={saving} className="min-w-0 space-y-2">
        <legend className="mb-1 text-xs font-medium">Verified measurements</legend>
        <p className="text-xs text-muted-foreground">Enter a value, date, and source together after verifying the number. Empty measurements stay unverified.</p>
        <ObservationFields name="baseline" label="Baseline" observation={defaults?.baseline} today={today} />
        <ObservationFields name="latest" label="Latest" observation={defaults?.latest} today={today} />
      </fieldset>

      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </DialogBody>
    <DialogFooter>
      <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>Cancel</Button>
      <Button type="submit" disabled={saving}>{saving ? 'Saving…' : goal ? 'Save goal' : 'Save draft'}</Button>
    </DialogFooter>
  </form>
}

function EvidenceLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="text-primary underline underline-offset-2" href={href} target="_blank" rel="noreferrer">{children}</a>
}

function RunHistory({ cycles, timeZone }: { cycles: BusinessGoalCycle[]; timeZone: string }) {
  if (!cycles.length) return <p className="text-xs text-muted-foreground">No goal runs yet.</p>
  const timestamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone })
  const byId = new Map(cycles.map((cycle) => [cycle.runId, cycle]))
  return <div className="border-t border-border pt-3">
    <h4 className="mb-1 text-xs font-semibold">Run history</h4>
    <ul className="divide-y divide-border">
      {cycles.map((cycle) => {
        const prior = cycle.priorRunId ? byId.get(cycle.priorRunId) : undefined
        return <li key={cycle.runId} className="py-2 text-xs">
          <details>
            <summary className="cursor-pointer font-medium">
              <time dateTime={cycle.createdAt}>{timestamp.format(new Date(cycle.createdAt))}</time>
              {cycle.draft && <Badge variant="info" className="ml-2">Private draft</Badge>}
            </summary>
            <div className="mt-2 space-y-2 pl-3">
              {cycle.priorRunId && <p className="text-muted-foreground">Continued from {prior ? timestamp.format(new Date(prior.createdAt)) : cycle.priorRunId}</p>}
              <p className="whitespace-pre-wrap break-words">{cycle.summary}</p>
              <p className="whitespace-pre-wrap break-words"><span className="font-semibold">Next action</span> · {cycle.nextAction}</p>
              {cycle.draft && <div className="rounded-md border border-border p-2.5">
                <p className="mb-1 font-semibold">Private draft</p>
                <p className="whitespace-pre-wrap break-words">{cycle.draft}</p>
              </div>}
            </div>
          </details>
        </li>
      })}
    </ul>
  </div>
}

export function BusinessGoalCard({ businessId, businessName, businessUrl, data, renderedAt }: {
  businessId: string
  businessName: string
  businessUrl?: string
  data: BusinessGoalData
  renderedAt: string
}) {
  const { goal, cycles } = data
  const isAdmin = useIsAdmin()
  const { call, routines, settings } = useStore()
  const [editor, setEditor] = useState<EditorMode | null>(null)
  const [error, setError] = useState('')
  const [saving, startSaving] = useTransition()
  const timeZone = settings.timeZone || 'UTC'
  const now = new Date(renderedAt)
  const today = businessGoalToday(now, timeZone)
  const routine = routines.find((r) => r.state === 'adopted' && r.businessChecksActive && r.spec?.subject?.kind === 'business' && r.spec.subject.id === businessId)
  const checks = routine?.businessChecks?.filter((check) => check.enabled !== false && check.schedules.length > 0) ?? []
  const linkedCheck = checks.find((check) => check.id === goal?.checkId)
  const pilot = goal ? null : pilotFor(businessName, businessUrl)
  const status = goal ? businessGoalState(goal, now, timeZone) : null
  const observation = goal?.latest ?? goal?.baseline
  const activationState = goal ? businessGoalState({ ...goal, status: 'active' }, now, timeZone) : null
  const canActivate = linkedCheck && routine?.enabled && activationState === 'active'
  const progressBase = goal?.baseline?.value ?? 0
  const progress = goal && observation && goal.targetValue > progressBase
    ? 100 * ((observation.value - progressBase) / (goal.targetValue - progressBase))
    : null

  function save(input: BusinessGoalInput, revision: number | null) {
    setError('')
    startSaving(async () => {
      const result = await call(saveBusinessGoalAction(businessId, input, revision))
      if (result?.ok) setEditor(null)
      else setError(result?.toasts[0]?.text ?? 'Could not save this goal.')
    })
  }

  function setStatus(nextStatus: 'active' | 'paused') {
    if (!goal) return
    startSaving(async () => { await call(setBusinessGoalStatusAction(businessId, nextStatus, goal.revision)) })
  }

  function openEditor(mode: EditorMode) {
    setError('')
    setEditor(mode)
  }

  return <Dialog open={editor !== null} onOpenChange={(open) => {
    if (saving) return
    if (!open) setEditor(null)
    else if (!editor) openEditor('goal')
  }}>
    <Card>
      <CardHeader>
        <CardTitle><Target /> Business goal</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          {status && <Badge variant={statusLabels[status][1]}>{statusLabels[status][0]}</Badge>}
          {isAdmin && <>
            {goal?.status === 'active' && <Button size="xs" variant="outline" disabled={saving} onClick={() => setStatus('paused')}>Pause goal</Button>}
            {goal && goal.status !== 'active' && <Button size="xs" disabled={saving || !canActivate} onClick={() => setStatus('active')}>{goal.status === 'paused' ? 'Resume goal' : 'Activate goal'}</Button>}
            <DialogTrigger asChild><Button size="xs" variant="outline" disabled={saving}>{goal ? 'Edit goal' : 'New goal'}</Button></DialogTrigger>
          </>}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!goal ? <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Set a measurable target for this business’s recurring routine.</p>
          {isAdmin && pilot && <Button size="xs" variant="outline" onClick={() => openEditor(pilot)}>Use {pilots[pilot].name} pilot</Button>}
        </div> : <>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-1">
              <h4 className="break-words text-sm font-semibold">{goal.title}</h4>
              <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{goal.offer}</p>
              <p className="text-xs"><span className="text-muted-foreground">Deadline</span> · <time dateTime={goal.deadline}>{formatDay(goal.deadline)}</time></p>
              {linkedCheck && routine?.enabled
                ? <p className="text-xs"><span className="text-muted-foreground">Routine</span> · {linkedCheck.name} · {checkCadence(linkedCheck, timeZone)}</p>
                : <p className="text-xs text-muted-foreground">Choose an enabled recurring check to run this goal.</p>}
              {goal.status !== 'active' && activationState === 'expired' && <p className="text-xs text-warning">Set a new deadline to activate this goal.</p>}
              {goal.status !== 'active' && activationState === 'target_met' && <p className="text-xs text-success">The verified metric already meets this target.</p>}
            </div>
            <div className="min-w-0 space-y-1.5 rounded-md border border-border p-2.5">
              <p className="break-words text-xs font-medium">{goal.metricLabel}</p>
              <p className="text-sm font-semibold tabular-nums">{observation ? metricNumber.format(observation.value) : 'Unverified'} <span className="text-xs font-normal text-muted-foreground">of {metricNumber.format(goal.targetValue)}</span></p>
              {progress !== null && Number.isFinite(progress) && <div aria-hidden="true"><Progress value={progress} tone={status === 'target_met' ? 'success' : 'primary'} /></div>}
              {goal.baseline && <p className="text-xs text-muted-foreground">Baseline {metricNumber.format(goal.baseline.value)} · <EvidenceLink href={goal.baseline.sourceUrl}>{formatDay(goal.baseline.observedOn)}</EvidenceLink></p>}
              {goal.latest && <p className="text-xs text-muted-foreground">Latest evidence · <EvidenceLink href={goal.latest.sourceUrl}>{formatDay(goal.latest.observedOn)}</EvidenceLink></p>}
            </div>
          </div>
          {goal.sources.length > 0 && <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 break-all text-xs">
            <span className="text-muted-foreground">Sources</span>
            {goal.sources.map(({ label, url }, index) => <EvidenceLink key={`${index}-${url}`} href={url}>{label}</EvidenceLink>)}
          </div>}
          {cycles[0] && <p className="flex gap-1.5 rounded-md bg-muted p-2.5 text-xs">
            <ArrowRight className="mt-px size-3.5 shrink-0 text-primary" />
            <span className="min-w-0 whitespace-pre-wrap break-words"><b>{cycles[0].revision === goal.revision ? 'Next action' : 'Last suggested action'}</b> · {cycles[0].nextAction}</span>
          </p>}
          <RunHistory cycles={cycles} timeZone={timeZone} />
        </>}
      </CardContent>
    </Card>
    {editor && <DialogContent className="max-w-2xl" hideClose={saving}>
      <GoalEditor goal={goal} pilot={editor === 'goal' ? null : editor} checks={checks} timeZone={timeZone} today={today}
        saving={saving} error={error} onSave={save} onCancel={() => setEditor(null)} />
    </DialogContent>}
  </Dialog>
}
