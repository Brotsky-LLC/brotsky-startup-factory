'use client'

import { useState, useTransition } from 'react'
import { saveBusinessChecksAction } from '@/app/actions'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/kit/dialog'
import { Field, Textarea } from '@/components/kit/input'
import type { ProjectSubject } from '@/data/core'
import { checkCadence, type BusinessCheckState } from '@/lib/business-routine'
import { useStore } from '@/store'

function checkInput({ id, name, schedules, onceAt, instructions, enabled, source, signals }: BusinessCheckState) {
  return { id, name, schedules, onceAt, instructions, enabled, source, signals }
}

export function BusinessChecklist({ subject }: { subject: ProjectSubject }) {
  const { routines, settings, call } = useStore()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [saving, startSaving] = useTransition()
  const review = routines.find((routine) => routine.spec?.subject?.id === subject.id
    && routine.spec.subject.kind === subject.kind && routine.businessChecks)
    ?? routines.find((routine) => routine.spec?.subject?.id === subject.id
      && routine.spec.subject.kind === subject.kind && routine.condition === 'Weekly review')

  if (!review) return null
  const checks = review.businessChecks
  const active = review.businessChecksActive
  const timeZone = settings.timeZone || 'UTC'
  const time = new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeStyle: 'short', timeZone })

  function edit() {
    setError('')
    setInput(JSON.stringify(checks?.map(checkInput) ?? [{
      id: 'weekly-review',
      name: 'Weekly business review',
      schedules: [review!.schedule],
      instructions: [
        'Review all non-archived projects, including Planned work. Group them by area and report coverage counts.',
        'Use prior reviews and addenda to identify missing coverage. Skip only when this week’s review already covers every current project.',
        'Report verified changes, unknowns, and one measurable next action.',
      ].join(' '),
      source: 'Existing business review',
    }], null, 2))
    setOpen(true)
  }

  function save(value: unknown) {
    startSaving(async () => {
      const result = await call(saveBusinessChecksAction(subject, value))
      if (result?.ok) setOpen(false)
      else setError(result?.toasts?.map(({ text }) => text).join(' ') || 'Could not save these checks.')
    })
  }

  return <Card>
    <CardHeader>
      <CardTitle>Business routine</CardTitle>
      <div className="flex items-center gap-2">
        <Badge variant={active ? 'info' : 'default'}>{active ? 'Shared runner' : 'Standalone review'}</Badge>
        <Button size="xs" variant="outline" onClick={edit}>{checks ? 'Edit checks' : 'Set up checks'}</Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-2.5">
      {checks ? <ul className="divide-y text-sm">{checks.map((check) => {
        const next = check.retryAt ?? check.dueAt
        return <li key={check.id} className="py-2">
          <details>
            <summary className="cursor-pointer font-medium">
              {check.name} <span className="font-normal text-muted-foreground">· {checkCadence(check, timeZone)}{check.enabled === false && ' · Paused'}</span>
            </summary>
            <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{check.instructions}</p>
            {check.source && <p className="mt-1 text-xs text-muted-foreground">Source {check.source}</p>}
            {active && next && check.enabled !== false && <p className="mt-1 text-xs">Next {time.format(new Date(next))}</p>}
            {check.lastOutcome && <p className="mt-1 text-xs">Last result {check.lastOutcome}{check.lastRunAt && ` · ${time.format(new Date(check.lastRunAt))}`}</p>}
          </details>
        </li>
      })}</ul> : <p className="text-sm text-muted-foreground">{review.schedule}</p>}
      <a href="/ai-control" className="text-xs text-primary underline">Manage runner in AI Control</a>
    </CardContent>
    <Dialog open={open} onOpenChange={(value) => { if (!saving) setOpen(value) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Business routine checks</DialogTitle>
          <DialogDescription>Save or import a JSON array of checks. Each check uses its own schedule. The hourly runner claims checks when they are due.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <Field label="Checks JSON" htmlFor="business-checks">
            <Textarea id="business-checks" className="min-h-64 font-mono text-xs" value={input} onChange={(event) => setInput(event.target.value)} />
          </Field>
          <p className="text-xs text-muted-foreground">Use an array of recurring schedules or an ISO timestamp with an offset in onceAt. Set enabled to false to preserve a paused check. Keep imported prompts and task details private.</p>
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        </DialogBody>
        <DialogFooter>
          {active && <Button variant="outline" disabled={saving} onClick={() => save(null)}>Restore standalone review</Button>}
          <Button disabled={saving} onClick={() => {
            setError('')
            try {
              const checks = JSON.parse(input)
              if (!Array.isArray(checks)) setError('Enter a valid JSON array.')
              else save(checks)
            } catch {
              setError('Enter a valid JSON array.')
            }
          }}>Save checks</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </Card>
}
