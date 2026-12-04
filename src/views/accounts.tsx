'use client'
import * as React from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { AgentChip, ClientMark, Empty, Stat } from '@/components/common'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardHeader, CardTitle } from '@/components/kit/card'
import { DataTable } from '@/components/kit/data-table'
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from '@/components/kit/dialog'
import { Field, Input } from '@/components/kit/input'
import { Select } from '@/components/kit/select'
import { Switch } from '@/components/kit/switch'
import { canSchedule } from '@/data/clients'
import { CLIENT_IDS, type ClientId } from '@/data/control'
import { describeCadence, parseSchedule } from '@/lib/cadence'
import { knownSum } from '@/lib/metrics'
import { cn, usd } from '@/lib/utils'
import * as Act from '@/app/actions'
import { useStore } from '@/store'

/**
 * Every AI account in one place: each client's default account plus any additional ones, with the
 * sign-in email, plan, access, tokens and the routines that run in it.
 */
type Account = {
  key: string
  clientId: ClientId
  accountId: string | null
  provider: string
  label: string
  email?: string | null
  plan?: string | null
  fee?: number | null
  connected: boolean
  write: boolean
  tokens: { id: string; hint: string; lastUsedAt?: string }[]
  lastCall?: string
  scheduled: boolean
}

const latest = (dates: (string | undefined)[]) => dates.filter(Boolean).sort().at(-1)

function useAccounts(): Account[] {
  const { clients, clientAccounts } = useStore()
  return clients.flatMap((c) => {
    const extra = clientAccounts.filter((a) => a.clientId === c.id)
    const defaultTokens = c.tokens.filter((t) => !t.accountId)
    const out: Account[] = []
    // A client only gets a default row once it is in use: a token, a call, a profile or a routine.
    out.push({
      key: c.id, clientId: c.id, accountId: null, provider: c.name, label: 'Default', email: c.email, plan: c.plan, fee: c.fee,
      connected: c.connected, write: c.write, tokens: defaultTokens, scheduled: canSchedule(c.id),
      lastCall: latest(defaultTokens.map((t) => t.lastUsedAt)) ?? (extra.length ? undefined : c.lastSeenAt),
    })
    for (const a of extra) {
      const tokens = c.tokens.filter((t) => t.accountId === a.id)
      out.push({
        key: a.id, clientId: c.id, accountId: a.id, provider: c.name, label: a.name, email: a.email, plan: a.plan, fee: a.fee,
        connected: a.connected && c.connected, write: a.write && c.write, tokens, scheduled: canSchedule(c.id), lastCall: latest(tokens.map((t) => t.lastUsedAt)),
      })
    }
    return out
  })
}

export function AccountsOverview({ onOpenRoutines }: { onOpenRoutines: () => void }) {
  const { routines, routineClient, settings } = useStore()
  const all = useAccounts()
  const [showIdle, setShowIdle] = React.useState(false)
  const [selKey, setSelKey] = React.useState<string | null>(null)
  const [adding, setAdding] = React.useState(false)
  const routinesOf = (a: Pick<Account, 'clientId' | 'accountId'>) => routines.filter((r) => routineClient[r.id] === a.clientId && (r.accountId ?? null) === a.accountId)
  const inUse = (a: Account) => a.accountId !== null || a.tokens.length > 0 || !!a.lastCall || !!a.email || !!a.plan || a.fee != null || routinesOf(a).length > 0
  const accounts = showIdle ? all : all.filter(inUse)
  const idle = all.length - all.filter(inUse).length
  const unassigned = routines.filter((r) => !routineClient[r.id])
  const plans = knownSum(all.map((a) => a.fee))
  const sel = all.find((a) => a.key === selKey)
  const fmt = (v?: string) => (v ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: settings.timeZone || 'UTC' }) : 'Never')

  return (
    <div className="space-y-4">
      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="AI accounts" value={all.filter(inUse).length} sub={`${new Set(all.filter(inUse).map((a) => a.clientId)).size} providers`} />
        <Stat label="Routines assigned" value={`${routines.length - unassigned.length} of ${routines.length}`} tone={unassigned.length ? 'warning' : undefined} sub={unassigned.length ? `${unassigned.length} unassigned will not run` : 'Every routine has an account'} />
        <Stat label="Missing an email" value={all.filter(inUse).filter((a) => !a.email).length} sub="Add the sign-in email to tell accounts apart" />
        <Stat label="Plans per month" value={plans === null ? '—' : usd(plans)} sub={`${all.filter((a) => a.fee != null).length} of ${all.filter(inUse).length} prices entered`} />
      </div>

      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle>Your AI accounts</CardTitle>
          <span className="text-[11.5px] text-muted-foreground">Click an account to see its routines, tokens and details.</span>
          <div className="flex flex-wrap items-center gap-2">
            {idle > 0 && <label className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground"><Switch checked={showIdle} onCheckedChange={setShowIdle} aria-label="Show unused default accounts" />Show {idle} unused</label>}
            <Button size="xs" variant="outline" onClick={() => setAdding(true)}><Plus />Add account</Button>
          </div>
        </CardHeader>
        <DataTable label="AI accounts" data={accounts} onRowClick={(a) => setSelKey(a.key)}
          emptyState={<div className="p-3.5"><Empty title="No AI accounts in use yet">Add an account, or create a token for a client under Clients and tokens.</Empty></div>}
          columns={[
            { key: 'label', header: 'Account', render: (_, a) => <span className="flex items-center gap-2"><ClientMark id={a.clientId} size={22} /><span className="min-w-0"><span className="block font-medium">{a.provider}</span><span className="block text-[11px] text-muted-foreground">{a.label}</span></span></span> },
            { key: 'email', header: 'Email', render: (_, a) => a.email ? <span className="font-mono text-[11.5px]">{a.email}</span> : <span className="text-xs text-muted-foreground">Not entered</span> },
            { key: 'plan', header: 'Plan', render: (_, a) => <span className="text-xs">{a.plan ?? <span className="text-muted-foreground">—</span>}{a.fee != null && <span className="num ml-1.5 font-mono text-muted-foreground">{usd(a.fee)}/mo</span>}</span> },
            { key: 'routines', header: 'Routines', render: (_, a) => { const mine = routinesOf(a); const pending = mine.filter((r) => !r.setupDone).length; return <span className="text-xs"><span className="num font-mono text-[12.5px]">{mine.length}</span>{pending > 0 && <Badge variant="warning" className="ml-1.5">{pending} not set up</Badge>}{!a.scheduled && mine.length > 0 && <span className="ml-1.5 text-muted-foreground">on demand</span>}</span> } },
            { key: 'status', header: 'Access', render: (_, a) => !a.connected ? <Badge variant="default">Cut off</Badge> : <Badge variant={a.write ? 'success' : 'info'}>{a.write ? 'Read and write' : 'Read only'}</Badge> },
            { key: 'tokens', header: 'Tokens', className: 'text-xs', render: (_, a) => a.tokens.length ? a.tokens.map((t) => `…${t.hint}`).join(', ') : <span className="text-muted-foreground">None</span> },
            { key: 'lastCall', header: 'Last call', className: 'text-xs text-muted-foreground', render: (_, a) => fmt(a.lastCall) },
            { key: 'open', header: '', className: 'text-right', render: () => <ArrowRight className="ml-auto size-3.5 text-muted-foreground" /> },
          ]} />
      </Card>

      {unassigned.length > 0 && <Card>
        <CardHeader><CardTitle>Routines with no account</CardTitle><span className="text-[11.5px] text-muted-foreground">These do not run until you assign them.</span><Button size="xs" variant="outline" onClick={onOpenRoutines}>Assign in Routine setup<ArrowRight /></Button></CardHeader>
        <ul className="divide-y divide-border">{unassigned.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 px-3.5 py-2 text-[12.5px]"><span className="font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.scope}</span></li>)}</ul>
      </Card>}

      <Dialog open={!!sel} onOpenChange={(o) => { if (!o) setSelKey(null) }}>
        {sel && <AccountSheet key={sel.key} account={sel} routines={routinesOf(sel)} fmt={fmt} onOpenRoutines={() => { setSelKey(null); onOpenRoutines() }} />}
      </Dialog>
      <AddAccountDialog open={adding} onOpenChange={setAdding} />
    </div>
  )
}

function AccountSheet({ account: a, routines, fmt, onOpenRoutines }: { account: Account; routines: ReturnType<typeof useStore.getState>['routines']; fmt: (v?: string) => string; onOpenRoutines: () => void }) {
  const { call } = useStore()
  const [draft, setDraft] = React.useState({ name: a.label, email: a.email ?? '', plan: a.plan ?? '', fee: a.fee == null ? '' : String(a.fee) })
  const [saving, startSaving] = React.useTransition()
  const dirty = draft.email !== (a.email ?? '') || draft.plan !== (a.plan ?? '') || draft.fee !== (a.fee == null ? '' : String(a.fee)) || (a.accountId !== null && draft.name !== a.label)
  const save = () => startSaving(async () => {
    await call(Act.setAccountProfileAction(a.clientId, a.accountId, {
      ...(a.accountId !== null && draft.name !== a.label && { name: draft.name }),
      email: draft.email, plan: draft.plan, fee: draft.fee.trim() === '' ? null : Number(draft.fee),
    }))
  })
  return <SheetContent className="flex w-full max-w-xl flex-col">
    <DialogHeader>
      <DialogTitle className="flex items-center gap-2"><ClientMark id={a.clientId} size={22} />{a.provider} · {a.label}</DialogTitle>
      <DialogDescription>{a.email ?? 'No email entered'} · {!a.connected ? 'Cut off' : a.write ? 'Read and write' : 'Read only'} · last call {fmt(a.lastCall)}</DialogDescription>
    </DialogHeader>
    <DialogBody className="space-y-5">
      <section>
        <h3 className="label-caps mb-1.5">Routines in this account ({routines.length})</h3>
        {routines.length === 0 ? <p className="text-xs text-muted-foreground">No routines run here yet. Assign them in Routine setup.</p> : (
          <ul className="divide-y divide-border rounded-md border border-border">{routines.map((r) => (
            <li key={r.id} className="space-y-1 px-3 py-2 text-[12.5px]">
              <div className="flex items-center justify-between gap-2"><span className={cn('font-medium', !r.enabled && 'text-muted-foreground line-through')}>{r.name}</span>{!r.enabled ? <Badge>Paused</Badge> : r.setupDone ? <Badge variant="success">Set up</Badge> : <Badge variant="warning">Not set up</Badge>}</div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
                <AgentChip id={r.agentId} className="text-[11.5px]" />
                <span>{a.scheduled ? describeCadence(parseSchedule(r.schedule)) : 'On demand'}</span>
                <span>{r.scope}</span>
                {r.nextDueAt && a.scheduled && <span>Next {fmt(r.nextDueAt)}</span>}
                {r.lastOutcome && <span>Last: {r.lastOutcome}</span>}
              </div>
            </li>))}
          </ul>)}
        <Button size="xs" variant="link" className="mt-1 px-0" onClick={onOpenRoutines}>Change assignments in Routine setup<ArrowRight /></Button>
      </section>

      <section className="space-y-2.5">
        <h3 className="label-caps">Account details</h3>
        {a.accountId !== null && <Field label="Label"><Input value={draft.name} minLength={2} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>}
        <Field label="Sign-in email"><Input type="email" placeholder="you@example.com" value={draft.email} maxLength={200} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Plan"><Input placeholder="e.g. Max, Pro, Team" value={draft.plan} maxLength={60} onChange={(e) => setDraft({ ...draft, plan: e.target.value })} /></Field>
          <Field label="Price per month ($)"><Input type="number" min={0} step="0.01" value={draft.fee} onChange={(e) => setDraft({ ...draft, fee: e.target.value })} /></Field>
        </div>
        <p className="text-[11px] text-muted-foreground">For your own bookkeeping. The factory never signs in to these accounts.</p>
      </section>

      <section>
        <h3 className="label-caps mb-1.5">Tokens</h3>
        {a.tokens.length === 0 ? <p className="text-xs text-muted-foreground">No token. Create one under Clients and tokens to connect this account.</p> : (
          <ul className="space-y-1 text-[11.5px]">{a.tokens.map((t) => <li key={t.id} className="flex gap-2"><span className="font-mono">…{t.hint}</span><span className="text-muted-foreground">{t.lastUsedAt ? `used ${fmt(t.lastUsedAt)}` : 'never used'}</span></li>)}</ul>)}
      </section>
    </DialogBody>
    <DialogFooter><Button type="button" disabled={!dirty || saving} onClick={save}>{saving ? 'Saving…' : 'Save details'}</Button></DialogFooter>
  </SheetContent>
}

function AddAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { clients, call } = useStore()
  const [v, setV] = React.useState({ clientId: 'claude' as ClientId, name: '', email: '', plan: '' })
  const [saving, startSaving] = React.useTransition()
  const providers = CLIENT_IDS.map((id) => clients.find((c) => c.id === id)).filter((c) => !!c)
  return <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o) }}>
    <SheetContent className="flex w-full max-w-md flex-col">
      <DialogHeader><DialogTitle>Add an AI account</DialogTitle><DialogDescription>For a second sign-in with the same provider, such as another Claude account. Each account gets its own token and routines.</DialogDescription></DialogHeader>
      <DialogBody>
        <form id="add-ai-account" className="space-y-2.5" onSubmit={(e) => {
          e.preventDefault()
          startSaving(async () => {
            const res = await call(Act.addClientAccountAction(v.clientId, v.name))
            if (!res?.ok || !res.data) return
            if (v.email || v.plan) await call(Act.setAccountProfileAction(v.clientId, res.data, { email: v.email, plan: v.plan }))
            setV({ ...v, name: '', email: '', plan: '' })
            onOpenChange(false)
          })
        }}>
          <Field label="Provider"><Select ariaLabel="Provider" value={v.clientId} onChange={(id) => setV({ ...v, clientId: id as ClientId })} options={providers.map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Label"><Input required minLength={2} maxLength={60} placeholder="e.g. Work, Personal, AEGIS" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Sign-in email"><Input type="email" maxLength={200} placeholder="you@example.com" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
          <Field label="Plan"><Input maxLength={60} placeholder="Optional" value={v.plan} onChange={(e) => setV({ ...v, plan: e.target.value })} /></Field>
        </form>
      </DialogBody>
      <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" form="add-ai-account" disabled={saving}>{saving ? 'Adding…' : 'Add account'}</Button></DialogFooter>
    </SheetContent>
  </Dialog>
}
