'use client'
/**
 * First-run onboarding. Resumable (the furthest step is saved in Postgres) and re-enterable from
 * Settings. Connecting an AI client is optional: the founder can let their own AI client create the
 * company's records over the Factory MCP (each waits here for review), or type them in directly.
 * The app makes no model calls.
 */
import * as React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, CircleDashed, KeyRound, Loader2, Pencil, Plug, Plus, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react'
import * as A from '@/app/actions'
import { ClientMark, Empty, LogoMark, Segmented } from '@/components/common'
import { ClientPicker, Code, ConnectInstructions, OtherName, SupportFacts } from '@/components/connect'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Field, Input, Textarea } from '@/components/kit/input'
import { Select } from '@/components/kit/select'
import { Switch } from '@/components/kit/switch'
import { canSchedule, CLIENT_SUPPORT } from '@/data/clients'
import { STAGES, type Autonomy, type Stage } from '@/data/core'
import type { ClientId } from '@/data/control'
import { setupPrompt } from '@/lib/connect'
import { cn, usd } from '@/lib/utils'
import { useStore } from '@/store'
import { SourceBadge } from '@/views/command'

type Kind = 'business' | 'entity' | 'relationship' | 'knowledge' | 'sharedCost'
const STEPS = [
  { n: 1, title: 'Company', icon: Sparkles },
  { n: 2, title: 'AI client', icon: KeyRound },
  { n: 3, title: 'Connect', icon: Plug },
  { n: 4, title: 'Company setup', icon: Sparkles },
  { n: 5, title: 'Routines', icon: CircleDashed },
  { n: 6, title: 'Guardrails', icon: ShieldCheck },
  { n: 7, title: 'Finish', icon: Check },
] as const

const timeAgo = (iso?: string) => {
  if (!iso) return null
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}
const SkipNote = ({ children }: { children: React.ReactNode }) => <span className="self-center text-[12px] text-muted-foreground">{children}</span>

/** Step 1 */
function CompanyStep({ next }: { next: () => void }) {
  const { settings, call } = useStore()
  const [company, setCompany] = React.useState(settings.companyName ?? '')
  const [founder, setFounder] = React.useState(settings.founderName ?? '')
  const [busy, setBusy] = React.useState(false)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const r = await call(A.saveCompanyAction({ companyName: company, founderName: founder }))
    setBusy(false)
    if (r?.ok) next()
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <p className="text-[13px] text-muted-foreground">The factory starts empty. Name the company that owns the portfolio. You can add the rest yourself, or let an AI client interview you and fill it in. Nothing an AI creates counts until you accept it.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Company name" htmlFor="company"><Input id="company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Your company, LLC" autoFocus required maxLength={120} /></Field>
        <Field label="Your name" htmlFor="founder"><Input id="founder" value={founder} onChange={(e) => setFounder(e.target.value)} placeholder="Founder" required maxLength={120} /></Field>
      </div>
      <div><Button type="submit" disabled={busy || !company.trim() || !founder.trim()}>{busy ? <Loader2 className="animate-spin" /> : null}Save and continue<ArrowRight /></Button></div>
    </form>
  )
}

type Fresh = { client: ClientId; value: string } | null

/** Step 2: pick a client and create its token. Optional. */
function ClientStep({ next, skip, token, setToken }: { next: () => void; skip: () => void; token: Fresh; setToken: (t: Fresh) => void }) {
  const { clients, call } = useStore()
  const [client, setClient] = React.useState<ClientId>(token?.client ?? 'claude-code')
  const [busy, setBusy] = React.useState(false)
  const c = clients.find((x) => x.id === client)
  const create = async () => {
    setBusy(true)
    const r = await call(A.createTokenAction(client))
    setBusy(false)
    if (r?.ok && r.data) setToken({ client, value: r.data.token })
  }
  const existing = clients.flatMap((x) => x.tokens.map((t) => ({ ...t, client: x })))
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-muted-foreground">Optional. An AI client can interview you and create your businesses, costs and relationships for you to review. You can also skip this and enter them yourself, then connect a client later from AI Control or Settings → Open setup.</p>
      <ClientPicker value={client} onChange={(id) => { setClient(id); if (token?.client !== id) setToken(null) }} />
      {client === 'other' && <OtherName key={c?.name} />}
      <div className="rounded-lg border border-border p-3">
        <div className="mb-2 flex items-center gap-2 text-[12.5px] font-semibold"><ClientMark id={client} size={16} />What {c?.name} supports</div>
        <SupportFacts id={client} compact />
      </div>
      <p className="text-[12px] text-muted-foreground">Each client gets its own token. It is shown once, here; the factory keeps only a SHA-256 hash, and you can revoke it any time in AI Control. The token says which client is calling, so routines and the audit log know who did what.</p>
      {token?.client === client ? (
        <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning-soft/40 p-3">
          <div className="text-[12.5px] font-semibold">Token for {c?.name}. Copy it now: it will not be shown again.</div>
          <Code text={token.value} label="Copy token" />
          <p className="text-[11.5px] text-muted-foreground">The next step puts it into the exact command or settings for {c?.name}. Do not commit it or share it.</p>
        </div>
      ) : (
        <div><Button onClick={create} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <KeyRound />}Create a token for {c?.name}</Button></div>
      )}
      {existing.length > 0 && (
        <div className="text-[12px] text-muted-foreground">
          Active tokens: {existing.map((t) => <span key={t.id} className="mr-2 inline-flex items-center gap-1"><ClientMark id={t.client.id} size={13} />{t.client.name} …{t.hint}</span>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={next} disabled={!existing.length}>Continue<ArrowRight /></Button>
        <Button variant="ghost" onClick={skip}>Skip for now: set up without AI</Button>
      </div>
    </div>
  )
}

/** Step 3: connect it. Optional. */
function ConnectStep({ next, skip, token }: { next: () => void; skip: () => void; token: Fresh }) {
  const { clients } = useStore()
  const withToken = clients.filter((c) => c.tokens.length)
  const [client, setClient] = React.useState<ClientId>(token?.client ?? withToken[0]?.id ?? 'claude-code')
  const c = clients.find((x) => x.id === client)
  const anySeen = clients.some((x) => x.lastSeenAt)
  return (
    <div className="flex flex-col gap-4">
      {withToken.length > 1 && <ClientPicker value={client} onChange={setClient} ids={withToken.map((x) => x.id)} />}
      {withToken.length === 0 && <p className="rounded-md border border-border bg-subtle px-3 py-2 text-[12.5px] text-muted-foreground">No client has a token yet. Go back one step to create one, or skip and enter your company yourself.</p>}
      {c && c.tokens.length > 0 && (
        <>
          <div className="flex items-center gap-2 text-[13px] font-semibold"><ClientMark id={client} size={18} />Connect {c.name}</div>
          <ConnectInstructions id={client} token={token?.client === client ? token.value : null} />
        </>
      )}
      <div className="flex flex-col gap-1.5 rounded-lg border border-border p-3">
        {clients.filter((x) => x.tokens.length || x.lastSeenAt).map((x) => (
          <div key={x.id} className="flex items-center gap-2 text-[12.5px]">
            <span className={cn('size-2 rounded-full', x.lastSeenAt ? 'bg-success' : 'animate-pulse bg-warning')} />
            <ClientMark id={x.id} size={14} />
            <span className="font-medium">{x.name}</span>
            <span className="text-muted-foreground">{x.lastSeenAt ? `Connected · last call ${timeAgo(x.lastSeenAt)}` : 'Waiting for the first call…'}</span>
          </div>
        ))}
        {!withToken.length && !anySeen && <span className="text-[12.5px] text-muted-foreground">No AI client connected.</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={next} variant={anySeen ? 'default' : 'outline'}>{anySeen ? 'Continue' : 'Continue without waiting'}<ArrowRight /></Button>
        {!anySeen && <Button variant="ghost" onClick={skip}>Skip for now</Button>}
        {!anySeen && withToken.length > 0 && <SkipNote>The indicator turns green on the first call. You can also connect later.</SkipNote>}
      </div>
    </div>
  )
}

const KIND_LABEL: Record<string, string> = { owned: 'Owned business', internal: 'Internal infrastructure', proposed: 'Proposed venture', client: 'Consulting client', external: 'External relationship', channel: 'Channel' }
type ManualTab = 'business' | 'entity' | 'relationship' | 'sharedCost' | 'preference'

/** Records typed in by the founder. Same rules as the AI tools; accepted directly. */
function ManualEntry() {
  const { businesses, entities, relationships, sharedCosts, settings, call } = useStore()
  const [tab, setTab] = React.useState<ManualTab>('business')
  const [busy, setBusy] = React.useState(false)
  const blankBiz = { name: '', kind: 'owned', stage: STAGES[0] as string, description: '', url: '', infra: '', ai: '', marketing: '', tools: '', costsBasis: '', budget: '' }
  const [biz, setBiz] = React.useState(blankBiz)
  const [ent, setEnt] = React.useState({ name: '', kind: 'client', description: '' })
  const [rel, setRel] = React.useState({ from: 'company', to: '', type: 'ownership', label: '' })
  const [cost, setCost] = React.useState({ name: '', category: 'infra', amount: '', basis: 'estimate' })
  const [pref, setPref] = React.useState({ title: '', summary: '' })
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v))
  const submit = async (kind: ManualTab, input: unknown, reset: () => void) => {
    setBusy(true)
    const r = await call(A.addRecordAction(kind, input))
    setBusy(false)
    if (r?.ok) reset()
  }
  const records = [{ id: 'company', name: settings.companyName ?? 'Your company' }, ...businesses.map((b) => ({ id: b.id, name: b.name })), ...entities.map((e) => ({ id: e.id, name: e.name }))]
  const added = businesses.filter((b) => b.source === 'founder').length + entities.filter((e) => e.source === 'founder').length + relationships.filter((r) => r.source === 'founder').length + sharedCosts.filter((c) => c.source === 'founder').length
  const costsGiven = [biz.infra, biz.ai, biz.marketing, biz.tools].some((v) => v.trim() !== '')
  return (
    <div className="flex flex-col gap-3">
      <Segmented ariaLabel="What to add" value={tab} onChange={setTab} className="h-auto flex-wrap" options={[{ value: 'business', label: 'Business' }, { value: 'entity', label: 'Organization' }, { value: 'relationship', label: 'Relationship' }, { value: 'sharedCost', label: 'Shared cost' }, { value: 'preference', label: 'Preference' }]} />
      {tab === 'business' && (
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit('business', { name: biz.name, kind: biz.kind, stage: biz.stage, description: biz.description, url: biz.url, costs: costsGiven ? { infra: num(biz.infra), ai: num(biz.ai), marketing: num(biz.marketing), tools: num(biz.tools) } : undefined, costsBasis: costsGiven ? biz.costsBasis || undefined : undefined, budget: biz.budget.trim() === '' ? null : Number(biz.budget) }, () => setBiz(blankBiz)) }}>
          <Field label="Name"><Input value={biz.name} onChange={(e) => setBiz({ ...biz, name: e.target.value })} required maxLength={80} /></Field>
          <Field label="Ownership"><Select ariaLabel="Ownership" value={biz.kind} onChange={(v) => setBiz({ ...biz, kind: v })} options={[{ value: 'owned', label: 'Owned business' }, { value: 'internal', label: 'Internal infrastructure' }, { value: 'proposed', label: 'Proposed venture' }]} /></Field>
          <Field label="Stage" hint="Past “Acquiring Customers” needs a verified paying customer, which only a billing source can provide."><Select ariaLabel="Stage" value={biz.stage} onChange={(v) => setBiz({ ...biz, stage: v })} options={STAGES.map((s) => ({ value: s, label: s }))} /></Field>
          <Field label="Website (optional)"><Input value={biz.url} onChange={(e) => setBiz({ ...biz, url: e.target.value })} placeholder="https://" maxLength={300} /></Field>
          <Field label="What it is" className="sm:col-span-2"><Textarea value={biz.description} onChange={(e) => setBiz({ ...biz, description: e.target.value })} rows={2} required maxLength={1200} /></Field>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-4">
            {(['infra', 'ai', 'marketing', 'tools'] as const).map((k) => <Field key={k} label={`${k === 'ai' ? 'AI' : k[0].toUpperCase() + k.slice(1)} $/mo`}><Input type="number" min={0} value={biz[k]} onChange={(e) => setBiz({ ...biz, [k]: e.target.value })} placeholder="Not set" /></Field>)}
          </div>
          <Field label="Costs are" hint={costsGiven ? 'Required with costs.' : 'Only when you enter costs.'}><Select ariaLabel="Costs are" value={biz.costsBasis} onChange={(v) => setBiz({ ...biz, costsBasis: v })} options={[{ value: '', label: 'Choose…' }, { value: 'actual', label: 'Actual' }, { value: 'estimate', label: 'Estimate' }]} /></Field>
          <Field label="Monthly budget $ (optional)"><Input type="number" min={0} value={biz.budget} onChange={(e) => setBiz({ ...biz, budget: e.target.value })} placeholder="Not set" /></Field>
          <p className="text-[11.5px] text-muted-foreground sm:col-span-2">Revenue and customers are not entered here. They stay Unverified until a billing source is connected.</p>
          <div className="sm:col-span-2"><Button type="submit" size="sm" disabled={busy || (costsGiven && !biz.costsBasis)}><Plus />Add business</Button></div>
        </form>
      )}
      {tab === 'entity' && (
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit('entity', ent, () => setEnt({ name: '', kind: 'client', description: '' })) }}>
          <Field label="Name"><Input value={ent.name} onChange={(e) => setEnt({ ...ent, name: e.target.value })} required maxLength={80} /></Field>
          <Field label="Kind"><Select ariaLabel="Kind" value={ent.kind} onChange={(v) => setEnt({ ...ent, kind: v })} options={[{ value: 'client', label: 'Consulting client' }, { value: 'external', label: 'External relationship' }, { value: 'channel', label: 'Channel' }]} /></Field>
          <Field label="What it is" className="sm:col-span-2"><Textarea value={ent.description} onChange={(e) => setEnt({ ...ent, description: e.target.value })} rows={2} required maxLength={1200} /></Field>
          <p className="text-[11.5px] text-muted-foreground sm:col-span-2">Other organizations appear on the ecosystem map. They never count in portfolio totals.</p>
          <div className="sm:col-span-2"><Button type="submit" size="sm" disabled={busy}><Plus />Add organization</Button></div>
        </form>
      )}
      {tab === 'relationship' && (
        records.length < 2 ? <p className="text-[12.5px] text-muted-foreground">Add a business or organization first. Then connect them here.</p> : (
          <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit('relationship', rel, () => setRel({ ...rel, label: '' })) }}>
            <Field label="From"><Select ariaLabel="From" value={rel.from} onChange={(v) => setRel({ ...rel, from: v })} options={records.map((r) => ({ value: r.id, label: r.name }))} /></Field>
            <Field label="To"><Select ariaLabel="To" value={rel.to} onChange={(v) => setRel({ ...rel, to: v })} placeholder="Choose…" options={records.filter((r) => r.id !== rel.from).map((r) => ({ value: r.id, label: r.name }))} /></Field>
            <Field label="Type"><Select ariaLabel="Type" value={rel.type} onChange={(v) => setRel({ ...rel, type: v })} options={['ownership', 'infrastructure', 'data', 'marketing', 'external'].map((t) => ({ value: t, label: t }))} /></Field>
            <Field label="Label"><Input value={rel.label} onChange={(e) => setRel({ ...rel, label: e.target.value })} placeholder="Owns, Shares hosting…" required maxLength={80} /></Field>
            <div className="sm:col-span-2"><Button type="submit" size="sm" disabled={busy || !rel.to}><Plus />Add relationship</Button></div>
          </form>
        )
      )}
      {tab === 'sharedCost' && (
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit('sharedCost', { ...cost, amount: Number(cost.amount) }, () => setCost({ name: '', category: 'infra', amount: '', basis: 'estimate' })) }}>
          <Field label="What it is"><Input value={cost.name} onChange={(e) => setCost({ ...cost, name: e.target.value })} placeholder="Hosting, design tools…" required maxLength={80} /></Field>
          <Field label="Category"><Select ariaLabel="Category" value={cost.category} onChange={(v) => setCost({ ...cost, category: v })} options={['infra', 'ai', 'marketing', 'tools'].map((t) => ({ value: t, label: t }))} /></Field>
          <Field label="$ per month"><Input type="number" min={0} value={cost.amount} onChange={(e) => setCost({ ...cost, amount: e.target.value })} required /></Field>
          <Field label="Basis"><Select ariaLabel="Basis" value={cost.basis} onChange={(v) => setCost({ ...cost, basis: v })} options={[{ value: 'actual', label: 'Actual' }, { value: 'estimate', label: 'Estimate' }]} /></Field>
          <div className="sm:col-span-2"><Button type="submit" size="sm" disabled={busy || cost.amount === ''}><Plus />Add shared cost</Button></div>
        </form>
      )}
      {tab === 'preference' && (
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void submit('preference', pref, () => setPref({ title: '', summary: '' })) }}>
          <Field label="Title"><Input value={pref.title} onChange={(e) => setPref({ ...pref, title: e.target.value })} placeholder="How I like to work" required maxLength={160} /></Field>
          <Field label="Preference"><Textarea value={pref.summary} onChange={(e) => setPref({ ...pref, summary: e.target.value })} rows={2} required maxLength={600} /></Field>
          <div><Button type="submit" size="sm" disabled={busy}><Plus />Save preference</Button></div>
        </form>
      )}
      {added > 0 && (
        <div className="rounded-md border border-border p-2.5 text-[12px]">
          <div className="mb-1 font-medium">Added by you ({added})</div>
          <ul className="space-y-0.5 text-muted-foreground">
            {businesses.filter((b) => b.source === 'founder').map((b) => <li key={b.id}><Badge variant="success">Accepted</Badge> {b.name} · {KIND_LABEL[b.kind]} · {b.stage}</li>)}
            {entities.filter((e) => e.source === 'founder').map((e) => <li key={e.id}><Badge variant="success">Accepted</Badge> {e.name} · {KIND_LABEL[e.kind]}</li>)}
            {relationships.filter((r) => r.source === 'founder').map((r) => <li key={r.id}><Badge variant="success">Accepted</Badge> {records.find((x) => x.id === r.from)?.name} → {records.find((x) => x.id === r.to)?.name}: {r.label}</li>)}
            {sharedCosts.filter((c) => c.source === 'founder').map((c) => <li key={c.id}><Badge variant="success">Accepted</Badge> {c.name} · {usd(c.amount)}/mo ({c.basis})</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Step 4: the AI interview (when a client is connected) and manual entry (always). */
function SetupStep({ next, review, connect }: { next: () => void; review: () => void; connect: () => void }) {
  const { settings, pending, routineRuns, clients, call, library } = useStore()
  const [brief, setBrief] = React.useState(settings.brief ?? '')
  const [saved, setSaved] = React.useState(settings.brief ?? '')
  const connected = clients.filter((c) => c.lastSeenAt)
  const setupRuns = routineRuns.filter((r) => r.routineId === 'r-setup')
  const run = setupRuns[0]
  const count = pending.businesses.length + pending.entities.length + pending.relationships.length + pending.knowledge.length + pending.sharedCosts.length
  const nameOf = (id: string) => (id === 'company' ? settings.companyName ?? 'Your company' : pending.businesses.find((b) => b.id === id)?.name ?? pending.entities.find((e) => e.id === id)?.name ?? id)
  const suggested = [...library.routines, ...library.agents, ...library.playbooks, ...library.policies].filter((x) => x.state === 'suggested').length
  const feed = [
    ...pending.businesses.map((b) => ({ id: b.id, label: 'Business', name: b.name, source: b.source, run: b.sourceRunId })),
    ...pending.entities.map((e) => ({ id: e.id, label: 'Organization', name: e.name, source: e.source, run: e.sourceRunId })),
    ...pending.relationships.map((r) => ({ id: r.id, label: 'Relationship', name: `${nameOf(r.from)} → ${nameOf(r.to)}: ${r.label}`, source: r.source, run: r.sourceRunId })),
    ...pending.sharedCosts.map((c) => ({ id: c.id, label: 'Shared cost', name: `${c.name} · ${usd(c.amount)}/mo (${c.basis})`, source: c.source, run: c.sourceRunId })),
    ...pending.knowledge.map((k) => ({ id: k.id, label: 'Preference', name: k.title, source: k.source, run: k.sourceRunId })),
  ]
  const prompt = setupPrompt(settings.companyName)
  const ai = connected.length > 0 || count > 0 || !!run
  return (
    <div className="flex flex-col gap-4">
      {ai ? (
        <>
          <Field label="Your brief (optional)" hint="What you run, who owns what, and how you like to work. The AI reads it with get_setup_status and asks about the rest. Nothing here is turned into data until the AI creates a record and you accept it.">
            <Textarea value={brief} onChange={(e) => setBrief(e.target.value)} onBlur={() => { if (brief !== saved) { setSaved(brief); void call(A.saveBriefAction(brief)) } }} rows={4} placeholder="In your own words…" />
          </Field>
          <div className="flex flex-col gap-2">
            <div className="text-[12.5px] font-semibold">Paste this into {connected.map((c) => c.name).join(' or ') || 'your AI client'}</div>
            <Code text={prompt} label="Copy prompt" />
          </div>
          <Card>
            <CardHeader>
              <CardTitle><span className={cn('size-2 rounded-full', run?.status === 'running' ? 'animate-pulse bg-info' : run ? 'bg-success' : 'bg-border-strong')} />Setup run</CardTitle>
              <span className="text-[12px] text-muted-foreground">{run ? `${clients.find((c) => c.id === run.clientId)?.name ?? run.clientId} · ${run.status === 'running' ? 'running' : 'finished'} · started ${timeAgo(run.startedAt)}` : 'Not started yet. Updates here as soon as the AI calls start_run.'}</span>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {feed.length === 0 ? (
                <p className="text-[12.5px] text-muted-foreground">No records yet. Each record the AI creates appears here within a few seconds, marked as waiting for your review.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {feed.map((f) => (
                    <li key={`${f.label}-${f.id}`} className="flex flex-wrap items-center gap-2 py-1.5 text-[12.5px]">
                      <Badge variant="warning">Pending</Badge><span className="text-muted-foreground">{f.label}</span><span className="font-medium">{f.name}</span>
                      <SourceBadge source={f.source} runId={f.run} className="ml-auto" />
                    </li>
                  ))}
                </ul>
              )}
              {suggested > 0 && <p className="text-[12px] text-muted-foreground">{suggested} template{suggested === 1 ? '' : 's'} suggested. You choose in the Routines step.</p>}
              {run && run.steps.length > 0 && (
                <details className="text-[12px]">
                  <summary className="cursor-pointer text-muted-foreground">Run log ({run.steps.length})</summary>
                  <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-muted-foreground">{run.steps.slice(-30).map((s, i) => <li key={i} className={s.kind === 'refused' ? 'text-danger' : undefined}>{s.text}</li>)}</ul>
                </details>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-subtle px-3 py-2 text-[12.5px]">
          <span className="min-w-0 flex-1 text-muted-foreground">No AI client is connected, so you are entering things yourself. You can connect one any time and run the AI setup then.</span>
          <Button size="xs" variant="outline" onClick={connect}><Plug />Connect an AI client</Button>
        </div>
      )}
      <details open={!ai} className="rounded-lg border border-border">
        <summary className="cursor-pointer px-3.5 py-2.5 text-[12.5px] font-semibold">{ai ? 'Or add things yourself' : 'Add your company yourself'}</summary>
        <div className="border-t border-border p-3.5"><ManualEntry /></div>
      </details>
      <div className="flex flex-wrap gap-2">
        {count > 0 && <Button onClick={review}>Review {count} record{count === 1 ? '' : 's'}<ArrowRight /></Button>}
        <Button variant={count ? 'ghost' : 'default'} onClick={next}>{count ? 'Review later' : 'Continue'}<ArrowRight /></Button>
      </div>
    </div>
  )
}

/** Review screen (step 4, ?step=review) */
function ReviewRow({ kind, id, title, sub, source, runId, children }: { kind: Kind; id: string; title: React.ReactNode; sub?: React.ReactNode; source?: string; runId?: string | null; children?: (close: () => void) => React.ReactNode }) {
  const call = useStore((s) => s.call)
  const [editing, setEditing] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const go = async (p: Promise<A.ActionResult>) => { setBusy(true); await call(p); setBusy(false) }
  return (
    <li className="flex flex-col gap-2 py-2.5">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium">{title}</div>
          {sub && <div className="text-[12px] text-muted-foreground">{sub}</div>}
        </div>
        <SourceBadge source={source} runId={runId} />
        <div className="flex gap-1">
          <Button size="xs" variant="success" disabled={busy} onClick={() => go(A.acceptRecordAction(kind, id))}><Check />Accept</Button>
          {children && <Button size="xs" variant="outline" disabled={busy} onClick={() => setEditing((v) => !v)}>{editing ? <X /> : <Pencil />}{editing ? 'Close' : 'Edit'}</Button>}
          <Button size="xs" variant="ghost" disabled={busy} aria-label="Delete" onClick={() => go(A.deleteRecordAction(kind, id))}><Trash2 />Delete</Button>
        </div>
      </div>
      {editing && children && <div className="rounded-md border border-border bg-subtle p-3">{children(() => setEditing(false))}</div>}
    </li>
  )
}

function EditForm({ kind, id, fields, initial, close }: { kind: Kind; id: string; fields: { key: string; label: string; type?: 'text' | 'area' | 'number' | 'select'; options?: string[] }[]; initial: Record<string, unknown>; close: () => void }) {
  const call = useStore((s) => s.call)
  const [v, setV] = React.useState<Record<string, unknown>>(initial)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const patch: Record<string, unknown> = {}
    for (const f of fields) {
      if (f.key.startsWith('costs.')) continue
      const val = v[f.key]
      if (val === initial[f.key]) continue
      patch[f.key] = f.type === 'number' ? (val === '' || val === null ? null : Number(val)) : val
    }
    const costKeys = fields.filter((f) => f.key.startsWith('costs.'))
    if (costKeys.length && costKeys.some((f) => v[f.key] !== initial[f.key])) {
      const vals = Object.fromEntries(costKeys.map((f) => [f.key.slice(6), v[f.key] === '' ? 0 : Number(v[f.key] ?? 0)]))
      patch.costs = costKeys.every((f) => v[f.key] === '' || v[f.key] === undefined) ? null : vals
      if (!v.costsBasis) patch.costsBasis = 'estimate'
    }
    const r = await call(A.editRecordAction(kind, id, patch))
    if (r?.ok) close()
  }
  return (
    <form onSubmit={save} className="grid gap-2 sm:grid-cols-2">
      {fields.map((f) => (
        <Field key={f.key} label={f.label} className={f.type === 'area' ? 'sm:col-span-2' : undefined}>
          {f.type === 'area' ? <Textarea value={String(v[f.key] ?? '')} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} rows={3} />
            : f.type === 'select' ? <Select value={String(v[f.key] ?? '')} onChange={(x) => setV({ ...v, [f.key]: x })} options={f.options!.map((o) => ({ value: o, label: o }))} />
            : <Input type={f.type === 'number' ? 'number' : 'text'} min={0} value={v[f.key] === null || v[f.key] === undefined ? '' : String(v[f.key])} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} placeholder={f.type === 'number' ? 'Not set' : undefined} />}
        </Field>
      ))}
      <div className="flex gap-2 sm:col-span-2"><Button size="sm" type="submit">Save changes</Button><Button size="sm" variant="ghost" type="button" onClick={close}>Cancel</Button></div>
    </form>
  )
}

function ReviewStep({ back, next }: { back: () => void; next: () => void }) {
  const { pending, call, settings } = useStore()
  const total = pending.businesses.length + pending.entities.length + pending.relationships.length + pending.knowledge.length + pending.sharedCosts.length
  const [busy, setBusy] = React.useState(false)
  const name = (id: string) => (id === 'company' ? settings.companyName ?? 'Your company' : pending.businesses.find((b) => b.id === id)?.name ?? pending.entities.find((e) => e.id === id)?.name ?? id)
  const KIND: Record<string, string> = { owned: 'Owned business', internal: 'Internal infrastructure', proposed: 'Proposed venture', client: 'Consulting client', external: 'External relationship', channel: 'Channel' }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-[13px] text-muted-foreground">Nothing below counts until you accept it. Edit anything that is wrong and delete anything you did not mean. Revenue and customers stay Unverified until a billing source is connected.</p>
        <Button variant="success" disabled={!total || busy} onClick={async () => { setBusy(true); await call(A.acceptAllAction()); setBusy(false) }}><Check />Accept all {total || ''}</Button>
      </div>
      {total === 0 && <Empty title="Nothing waiting for review">Records your AI client creates during setup appear here.</Empty>}
      {pending.businesses.length > 0 && (
        <Card><CardHeader><CardTitle>Businesses</CardTitle></CardHeader><CardContent className="py-0"><ul className="divide-y divide-border">
          {pending.businesses.map((b) => (
            <ReviewRow key={b.id} kind="business" id={b.id} source={b.source} runId={b.sourceRunId}
              title={<>{b.name} <Badge variant="outline">{KIND[b.kind] ?? b.kind}</Badge> <Badge variant="outline">{b.stage}</Badge></>}
              sub={<>{b.description}<br />Costs: {b.costs ? `${usd(b.costs.infra + b.costs.ai + b.costs.marketing + b.costs.tools)}/mo (${b.costsBasis ?? 'estimate'})` : 'not recorded'} · Budget: {b.budget === null ? 'not set' : `${usd(b.budget)}/mo`} · Revenue: Unverified</>}>
              {(close) => <EditForm kind="business" id={b.id} close={close}
                initial={{ name: b.name, kind: b.kind, stage: b.stage, description: b.description, budget: b.budget, costsBasis: b.costsBasis ?? '', 'costs.infra': b.costs?.infra ?? '', 'costs.ai': b.costs?.ai ?? '', 'costs.marketing': b.costs?.marketing ?? '', 'costs.tools': b.costs?.tools ?? '' }}
                fields={[{ key: 'name', label: 'Name' }, { key: 'kind', label: 'Ownership', type: 'select', options: ['owned', 'internal', 'proposed'] }, { key: 'stage', label: 'Stage', type: 'select', options: [...STAGES] }, { key: 'budget', label: 'Monthly budget ($)', type: 'number' }, { key: 'description', label: 'Description', type: 'area' }, { key: 'costs.infra', label: 'Infra $/mo', type: 'number' }, { key: 'costs.ai', label: 'AI $/mo', type: 'number' }, { key: 'costs.marketing', label: 'Marketing $/mo', type: 'number' }, { key: 'costs.tools', label: 'Tools $/mo', type: 'number' }, { key: 'costsBasis', label: 'Costs are', type: 'select', options: ['estimate', 'actual'] }]} />}
            </ReviewRow>
          ))}
        </ul></CardContent></Card>
      )}
      {pending.entities.length > 0 && (
        <Card><CardHeader><CardTitle>Other organizations</CardTitle></CardHeader><CardContent className="py-0"><ul className="divide-y divide-border">
          {pending.entities.map((e) => (
            <ReviewRow key={e.id} kind="entity" id={e.id} source={e.source} runId={e.sourceRunId} title={<>{e.name} <Badge variant="outline">{KIND[e.kind] ?? e.kind}</Badge></>} sub={e.description}>
              {(close) => <EditForm kind="entity" id={e.id} close={close} initial={{ name: e.name, kind: e.kind, description: e.description }} fields={[{ key: 'name', label: 'Name' }, { key: 'kind', label: 'Kind', type: 'select', options: ['client', 'external', 'channel'] }, { key: 'description', label: 'Description', type: 'area' }]} />}
            </ReviewRow>
          ))}
        </ul></CardContent></Card>
      )}
      {pending.relationships.length > 0 && (
        <Card><CardHeader><CardTitle>Relationships</CardTitle></CardHeader><CardContent className="py-0"><ul className="divide-y divide-border">
          {pending.relationships.map((r) => (
            <ReviewRow key={r.id} kind="relationship" id={r.id} source={r.source} runId={r.sourceRunId} title={<>{name(r.from)} → {name(r.to)}</>} sub={`${r.type} · ${r.label}`}>
              {(close) => <EditForm kind="relationship" id={r.id} close={close} initial={{ type: r.type, label: r.label }} fields={[{ key: 'type', label: 'Type', type: 'select', options: ['ownership', 'infrastructure', 'data', 'marketing', 'external'] }, { key: 'label', label: 'Label' }]} />}
            </ReviewRow>
          ))}
        </ul></CardContent></Card>
      )}
      {pending.sharedCosts.length > 0 && (
        <Card><CardHeader><CardTitle>Shared costs</CardTitle></CardHeader><CardContent className="py-0"><ul className="divide-y divide-border">
          {pending.sharedCosts.map((c) => (
            <ReviewRow key={c.id} kind="sharedCost" id={c.id} source={c.source} runId={c.sourceRunId} title={`${c.name} · ${usd(c.amount)}/mo`} sub={`${c.category} · ${c.basis}`}>
              {(close) => <EditForm kind="sharedCost" id={c.id} close={close} initial={{ name: c.name, amount: c.amount, basis: c.basis }} fields={[{ key: 'name', label: 'Name' }, { key: 'amount', label: '$ per month', type: 'number' }, { key: 'basis', label: 'Basis', type: 'select', options: ['estimate', 'actual'] }]} />}
            </ReviewRow>
          ))}
        </ul></CardContent></Card>
      )}
      {pending.knowledge.length > 0 && (
        <Card><CardHeader><CardTitle>Preferences and notes</CardTitle></CardHeader><CardContent className="py-0"><ul className="divide-y divide-border">
          {pending.knowledge.map((k) => (
            <ReviewRow key={k.id} kind="knowledge" id={k.id} source={k.source} runId={k.sourceRunId} title={k.title} sub={`${k.type} · ${k.summary}`}>
              {(close) => <EditForm kind="knowledge" id={k.id} close={close} initial={{ title: k.title, summary: k.summary }} fields={[{ key: 'title', label: 'Title' }, { key: 'summary', label: 'Text', type: 'area' }]} />}
            </ReviewRow>
          ))}
        </ul></CardContent></Card>
      )}
      <div className="flex gap-2"><Button variant="outline" onClick={back}><ArrowLeft />Back to AI setup</Button><Button onClick={next}>Continue<ArrowRight /></Button></div>
    </div>
  )
}

/** Step 5: routines can be adopted unassigned, or skipped. */
function RoutinesStep({ next }: { next: () => void }) {
  const { library, clients, call } = useStore()
  const routines = library.routines.filter((r) => r.id !== 'r-setup').sort((a, b) => Number(b.state === 'suggested') - Number(a.state === 'suggested'))
  const playbooks = [...library.playbooks].sort((a, b) => Number(b.state === 'suggested') - Number(a.state === 'suggested'))
  const role = (id: string) => library.agents.find((a) => a.id === id)?.role ?? id
  const clientName = (id?: string | null) => clients.find((c) => c.id === id)?.name ?? id
  const adopted = routines.filter((r) => r.state === 'adopted').length
  const options = [{ value: '', label: 'Unassigned' }, ...clients.filter((c) => canSchedule(c.id)).map((c) => ({ value: c.id as string, label: c.name }))]
  const onDemand = clients.filter((c) => !canSchedule(c.id)).map((c) => c.name)
  // Adopting uses the template's suggested client if it has a token, else the first connected client that can
  // run scheduled work, else nothing: the routine starts unassigned rather than pointing at a client that is not set up.
  const ready = clients.filter((c) => c.tokens.length && canSchedule(c.id)).map((c) => c.id)
  const adoptClient = (id?: ClientId | null) => (id && ready.includes(id) ? id : ready[0] ?? null)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-muted-foreground">Optional. Templates are starting points. Nothing runs until you adopt it, assign it to an AI client and schedule it in that client. You can adopt a routine now and assign a client later; it will not run until you do.</p>
      <Card>
        <CardHeader><CardTitle>Routines</CardTitle><span className="text-[12px] text-muted-foreground">{adopted} adopted</span></CardHeader>
        <CardContent className="py-0"><ul className="divide-y divide-border">
          {routines.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[12.5px]">
              <Switch checked={r.state === 'adopted'} aria-label={`Adopt ${r.name}`} onCheckedChange={(on) => void call(A.setTemplateAction('routine', r.id, on, on ? adoptClient(r.clientId) : undefined))} />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{r.name} {r.state === 'suggested' && <Badge variant="info">Suggested by {clientName(r.suggestedBy)}</Badge>}</div>
                <div className="text-[12px] text-muted-foreground">{r.spec?.when ?? r.schedule} · runs as {role(r.agentId)} · writes: {r.spec?.writes ?? '—'}</div>
                {r.state === 'adopted' && !r.clientId && <div className="text-[12px] text-warning">Unassigned: it will not run until you pick a client.</div>}
              </div>
              <Select ariaLabel={`Client for ${r.name}`} value={r.clientId ?? ''} onChange={(c) => void call(A.setRoutineClientAction(r.id, (c || null) as ClientId | null))} options={options} />
              {r.state === 'suggested' && <Button size="xs" variant="ghost" onClick={() => void call(A.setTemplateAction('routine', r.id, false))}>Dismiss</Button>}
            </li>
          ))}
        </ul></CardContent>
      </Card>
      {onDemand.length > 0 && <p className="text-[12px] text-muted-foreground">Not offered for routines: {onDemand.join(', ')}. Their docs do not confirm scheduled work with MCP tools, so use them on demand.</p>}
      <details className="rounded-lg border border-border">
        <summary className="cursor-pointer px-3.5 py-2.5 text-[12.5px] font-semibold">Playbooks ({playbooks.filter((p) => p.state === 'adopted').length} of {playbooks.length} adopted)</summary>
        <ul className="divide-y divide-border border-t border-border px-3.5">
          {playbooks.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2 text-[12.5px]">
              <Switch checked={p.state === 'adopted'} aria-label={`Adopt ${p.name}`} onCheckedChange={(on) => void call(A.setTemplateAction('playbook', p.id, on))} />
              <div className="min-w-0 flex-1"><span className="font-medium">{p.name}</span> <span className="text-muted-foreground">· {p.category}</span> {p.state === 'suggested' && <Badge variant="info">Suggested by {clientName(p.suggestedBy)}</Badge>}</div>
            </li>
          ))}
        </ul>
      </details>
      <div className="flex flex-wrap gap-2"><Button onClick={next}>Continue<ArrowRight /></Button>{adopted === 0 && <SkipNote>Nothing adopted. That is fine: you can add routines later in AI Control.</SkipNote>}</div>
    </div>
  )
}

/** Step 6 */
function GuardrailsStep({ next }: { next: () => void }) {
  const { settings, library, call } = useStore()
  const [autonomy, setAutonomy] = React.useState<Autonomy>(settings.defaultAutonomy as Autonomy)
  const [budget, setBudget] = React.useState(settings.portfolioBudget === null ? '' : String(settings.portfolioBudget))
  const [pol, setPol] = React.useState<Record<string, boolean>>(Object.fromEntries(library.policies.filter((p) => !p.locked).map((p) => [p.id, p.state === 'adopted'])))
  const [busy, setBusy] = React.useState(false)
  const LEVELS: Record<Autonomy, string> = { 1: 'L1 · Suggest only. Every action waits for you.', 2: 'L2 · Prepare drafts and requests. You approve each one.', 3: 'L3 · Act inside policies and budgets. Ask for anything else.', 4: 'L4 · Run routine work on its own. Still asks for money, publishing and production.' }
  const save = async () => {
    setBusy(true)
    const r = await call(A.saveGuardrailsAction({ defaultAutonomy: autonomy, portfolioBudget: budget.trim() === '' ? null : Number(budget), policies: pol }))
    setBusy(false)
    if (r?.ok) next()
  }
  return (
    <div className="flex flex-col gap-4">
      <Field label="Default autonomy for new businesses and routines" hint={LEVELS[autonomy]}>
        <Segmented ariaLabel="Default autonomy" value={String(autonomy) as '1'} onChange={(v) => setAutonomy(Number(v) as Autonomy)} options={(['1', '2', '3', '4'] as const).map((v) => ({ value: v as '1', label: `L${v}` }))} />
      </Field>
      <Field label="Portfolio monthly budget ($)" hint="Leave blank if you have not set one. Shown as “Not set”, never as $0." className="max-w-xs">
        <Input type="number" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Not set" />
      </Field>
      <Card>
        <CardHeader><CardTitle>Approval policies</CardTitle></CardHeader>
        <CardContent className="py-0"><ul className="divide-y divide-border">
          {library.policies.map((p) => (
            <li key={p.id} className="flex items-start gap-2 py-2.5 text-[12.5px]">
              <Switch checked={p.locked ? true : !!pol[p.id]} disabled={p.locked} aria-label={p.name} onCheckedChange={(on) => setPol({ ...pol, [p.id]: on })} />
              <div className="min-w-0"><div className="font-medium">{p.name} {p.locked && <Badge variant="outline">Always on</Badge>}</div><div className="text-[12px] text-muted-foreground">{p.rule}{p.limit !== undefined ? ` Limit: ${p.unit === '$' ? usd(p.limit) : `${p.limit} ${p.unit ?? ''}`}.` : ''}</div></div>
            </li>
          ))}
        </ul></CardContent>
      </Card>
      <p className="text-[12px] text-muted-foreground">Fixed in every factory: no AI client can approve anything, write revenue, customers or paid conversions, skip a stage gate or edit the audit log. Emergency stop halts every tool call.</p>
      <div><Button onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}Save and continue<ArrowRight /></Button></div>
    </div>
  )
}

/** Step 7 */
function FinishStep({ go }: { go: (s: string) => void }) {
  const { settings, businesses, entities, relationships, routines, clients, pending, call } = useStore()
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const waiting = pending.businesses.length + pending.entities.length + pending.relationships.length + pending.knowledge.length + pending.sharedCosts.length
  const finish = async () => {
    setBusy(true)
    const r = await call(A.finishOnboardingAction())
    setBusy(false)
    if (r?.ok) router.push('/command-center')
  }
  const rows: [string, React.ReactNode][] = [
    ['Company', `${settings.companyName ?? '—'} · ${settings.founderName ?? '—'}`],
    ['AI clients connected', clients.filter((c) => c.lastSeenAt).map((c) => c.name).join(', ') || 'None yet. You can connect one any time from AI Control.'],
    ['Businesses', businesses.length ? businesses.map((b) => b.name).join(', ') : 'None yet'],
    ['Other organizations', entities.length ? String(entities.length) : 'None yet'],
    ['Relationships', relationships.length ? String(relationships.length) : 'None yet'],
    ['Routines adopted', routines.filter((r) => r.id !== 'r-setup').length ? routines.filter((r) => r.id !== 'r-setup').map((r) => `${r.name}${r.clientId ? '' : ' (unassigned)'}`).join(', ') : 'None yet'],
    ['Default autonomy', `L${settings.defaultAutonomy}`],
    ['Portfolio budget', settings.portfolioBudget === null ? 'Not set' : `${usd(settings.portfolioBudget)}/mo`],
  ]
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-[minmax(140px,auto)_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">{rows.map(([k, v]) => <React.Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
      {waiting > 0 && <p className="rounded-md border border-warning/40 bg-warning-soft/40 px-3 py-2 text-[12.5px]">{waiting} record{waiting === 1 ? '' : 's'} still wait for review. They stay out of every total until you accept them. <button className="underline" onClick={() => go('review')}>Review now</button></p>}
      <p className="text-[12.5px] text-muted-foreground">The Command Center shows only what exists. You can come back to setup any time from Settings.</p>
      <div><Button onClick={finish} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}Open the Command Center<ArrowRight /></Button></div>
    </div>
  )
}

export function Onboarding() {
  const { settings, pending, call } = useStore()
  const router = useRouter()
  const params = useSearchParams()
  const raw = params.get('step')
  const isReview = raw === 'review'
  const furthest = settings.onboardingStep
  const fallback = Math.min(furthest + 1, 7)
  const step = isReview ? 4 : Math.max(1, Math.min(7, Number(raw) || fallback))
  // The plaintext token lives only in this component's memory. It is never stored or sent back.
  const [token, setToken] = React.useState<Fresh>(null)
  const go = (s: number | 'review') => router.push(`/onboarding?step=${s}`)
  const advance = (from: number, to = from + 1) => { void call(A.setOnboardingStepAction(to - 1)); go(to) }
  // Every step after the first is optional, so once the company is named any step can be opened.
  const reachable = (n: number) => n === 1 || !!settings.companyName || n <= furthest + 1
  const waiting = pending.businesses.length + pending.entities.length + pending.relationships.length + pending.knowledge.length + pending.sharedCosts.length
  const titles: Record<number, [string, string]> = {
    1: ['Name your company', 'Who owns the portfolio.'],
    2: ['Choose an AI client (optional)', 'Claude, Claude Code, ChatGPT, Cursor, Grok or another MCP client.'],
    3: ['Connect it (optional)', 'The exact command or settings for that client.'],
    4: isReview ? ['Review what the AI created', 'Accept, edit or delete each record.'] : ['Set up your company', 'With your AI client, or by hand.'],
    5: ['Choose routines (optional)', 'Adopt the recurring work that fits. Assign a client now or later.'],
    6: ['Set guardrails', 'Autonomy and approval defaults.'],
    7: ['Finish', 'Here is what exists so far.'],
  }
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-5 px-4 py-8">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex size-8 items-center justify-center rounded-md bg-foreground text-background"><LogoMark className="h-[18px] w-auto" /></div>
        <div className="min-w-0 flex-1"><div className="text-[13px] font-semibold">Startup Factory setup</div><div className="text-[11.5px] text-muted-foreground">Saved as you go. You can leave and come back.</div></div>
        {settings.onboardedAt && <Button size="sm" variant="outline" onClick={() => router.push('/command-center')}>Back to the app</Button>}
      </header>
      {settings.mode === 'demo' && <p className="rounded-md border border-sim/40 bg-sim-soft px-3 py-2 text-[12.5px]">Demo data is loaded. Run <code className="font-mono">npm run db:reset</code> to empty the database and set up your real company.</p>}
      <nav aria-label="Setup steps" className="flex flex-wrap gap-1">
        {STEPS.map((s) => {
          const done = s.n <= furthest
          const active = s.n === step
          return (
            <button key={s.n} disabled={!reachable(s.n)} onClick={() => go(s.n)} aria-current={active ? 'step' : undefined}
              className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] disabled:opacity-40', active ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted-foreground hover:bg-muted')}>
              <span className={cn('flex size-4 items-center justify-center rounded-full text-[10px]', done ? 'bg-success text-primary-foreground' : 'bg-muted')}>{done ? <Check className="size-3" /> : s.n}</span>
              {s.title}{s.n === 4 && waiting > 0 && <Badge variant="warning" className="ml-0.5 h-4 px-1 text-[10px]">{waiting}</Badge>}
            </button>
          )
        })}
      </nav>
      <Card>
        <CardHeader className="flex-col items-start gap-0.5 py-3"><CardTitle className="text-[15px]">{titles[step][0]}</CardTitle><p className="text-[12px] text-muted-foreground">{titles[step][1]}</p></CardHeader>
        <CardContent className="p-4">
          {step === 1 && <CompanyStep next={() => go(2)} />}
          {step === 2 && <ClientStep next={() => advance(2)} skip={() => advance(2, 4)} token={token} setToken={setToken} />}
          {step === 3 && <ConnectStep next={() => advance(3)} skip={() => advance(3)} token={token} />}
          {step === 4 && !isReview && <SetupStep next={() => advance(4)} review={() => go('review')} connect={() => go(2)} />}
          {step === 4 && isReview && <ReviewStep back={() => go(4)} next={() => advance(4)} />}
          {step === 5 && <RoutinesStep next={() => advance(5)} />}
          {step === 6 && <GuardrailsStep next={() => go(7)} />}
          {step === 7 && <FinishStep go={(s) => go(s as 'review')} />}
        </CardContent>
      </Card>
    </div>
  )
}

export type { Stage }
