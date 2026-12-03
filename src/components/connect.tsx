'use client'
/**
 * Shared pieces for connecting AI clients: the client picker, what each client supports (with
 * sources), and the connect instructions with the token filled in. Used by onboarding and AI Control.
 */
import * as React from 'react'
import { Check, Copy, ExternalLink, Eye, EyeOff } from 'lucide-react'
import * as A from '@/app/actions'
import { ClientMark } from '@/components/common'
import { Badge, type BadgeVariant } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Input } from '@/components/kit/input'
import { CLIENT_SUPPORT, type Level } from '@/data/clients'
import type { ClientId } from '@/data/control'
import { connectGuide, TOKEN_PLACEHOLDER } from '@/lib/connect'
import { cn } from '@/lib/utils'
import { useStore } from '@/store'

const copyText = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)

export function CopyButton({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = React.useState(false)
  return (
    <Button size="xs" variant="outline" className={className} onClick={() => { void copyText(text); setDone(true); setTimeout(() => setDone(false), 1500) }}>
      {done ? <Check /> : <Copy />}{done ? 'Copied' : label}
    </Button>
  )
}

export function Code({ text, label, className }: { text: string; label?: string; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-md border border-border bg-subtle', className)}>
      <div className="flex justify-end border-b border-border px-2 py-1.5"><CopyButton text={text} label={label} /></div>
      <pre className="scroll-thin max-h-72 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] p-3 font-mono text-[11.5px] leading-relaxed">{text}</pre>
    </div>
  )
}

/** Label/value rows to type into a client's own settings form, each with its own copy button. */
export function FieldList({ fields }: { fields: { label: string; value: string; secret?: boolean }[] }) {
  const [show, setShow] = React.useState(false)
  const hasSecret = fields.some((f) => f.secret && !f.value.includes(TOKEN_PLACEHOLDER))
  return (
    <div className="overflow-hidden rounded-md border border-border bg-subtle">
      {fields.map((f) => {
        const masked = f.secret && !show && !f.value.includes(TOKEN_PLACEHOLDER)
        return (
          <div key={f.label} className="flex flex-col gap-1 border-b border-border px-3 py-2 last:border-0 sm:flex-row sm:items-center sm:gap-3">
            <span className="w-44 shrink-0 text-[11.5px] text-muted-foreground">{f.label}</span>
            <code className="min-w-0 flex-1 font-mono text-[11.5px] [overflow-wrap:anywhere]">{masked ? f.value.replace(/bsf_[A-Za-z0-9_-]+/, (m) => `${m.slice(0, 8)}••••••••${m.slice(-4)}`) : f.value}</code>
            <CopyButton text={f.value} className="self-start sm:self-auto" />
          </div>
        )
      })}
      {hasSecret && <button type="button" onClick={() => setShow((v) => !v)} className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground">{show ? <EyeOff className="size-3" /> : <Eye className="size-3" />}{show ? 'Hide token' : 'Show token'}</button>}
    </div>
  )
}

const LEVEL: Record<Level, [string, BadgeVariant]> = { yes: ['Yes', 'success'], no: ['No', 'danger'], unverified: ['Unverified', 'warning'], depends: ['Depends on the client', 'outline'] }
export function LevelBadge({ level, yes, no }: { level: Level; yes?: string; no?: string }) {
  const [text, variant] = LEVEL[level]
  return <Badge variant={variant}>{level === 'yes' && yes ? yes : level === 'no' && no ? no : text}</Badge>
}

/** What a client can do, as its vendor's docs say, with links. */
export function SupportFacts({ id, compact }: { id: ClientId; compact?: boolean }) {
  const s = CLIENT_SUPPORT[id]
  const rows: [string, React.ReactNode][] = [
    ['Remote MCP', <span key="r" className="flex flex-wrap items-center gap-1.5"><LevelBadge level={s.remote} /><span>{s.plans}</span></span>],
    ['Bearer header', <span key="b" className="flex flex-wrap items-center gap-1.5"><LevelBadge level={s.bearer} /><span>{s.authNote}</span></span>],
    ['Reaches localhost', <span key="p" className="flex flex-wrap items-center gap-1.5"><LevelBadge level={s.needsPublicUrl ? 'no' : id === 'other' ? 'depends' : 'yes'} no="No, needs public HTTPS" /><span>{s.reachNote}</span></span>],
    ['Scheduled work', <span key="s" className="flex flex-wrap items-center gap-1.5"><LevelBadge level={s.schedule} no="On demand only" />{s.schedule === 'unverified' && <Badge variant="outline">On demand only</Badge>}<span>{s.scheduleNote}</span></span>],
  ]
  if (!compact) rows.splice(1, 0, ['Transport', s.transport])
  return (
    <div className="space-y-2">
      <dl className="grid gap-x-3 gap-y-1.5 text-[12px] sm:grid-cols-[120px_1fr]">
        {rows.map(([k, v]) => <React.Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd className="leading-snug">{v}</dd></React.Fragment>)}
      </dl>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">
        <span className="text-muted-foreground">Sources, checked Dec 2, 2026:</span>
        {s.sources.map((src) => <a key={src.url} href={src.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground">{src.label}<ExternalLink className="size-3" /></a>)}
      </div>
    </div>
  )
}

/** A wrapping grid of clients, so six fit at phone width. */
export function ClientPicker({ value, onChange, ids, status = true }: { value: ClientId | null; onChange: (id: ClientId) => void; ids?: ClientId[]; status?: boolean }) {
  const clients = useStore((st) => st.clients)
  const list = ids ? clients.filter((c) => ids.includes(c.id)) : clients
  return (
    <div role="radiogroup" aria-label="AI client" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
      {list.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} onClick={() => onChange(c.id)}
          className={cn('flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-2 text-left text-[12.5px] transition-colors', value === c.id ? 'border-primary bg-primary-soft' : 'border-border bg-card hover:bg-muted')}>
          <ClientMark id={c.id} size={20} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{c.name}</span>
            {status && <span className="block truncate text-[11px] text-muted-foreground">{c.lastSeenAt ? 'Connected' : c.tokens.length ? 'Waiting for first call' : CLIENT_SUPPORT[c.id].needsPublicUrl ? 'Needs public URL' : 'Not connected'}</span>}
          </span>
          {c.lastSeenAt && <span className="size-2 shrink-0 rounded-full bg-success" />}
        </button>
      ))}
    </div>
  )
}

/** "Other" takes a name the founder chooses, such as Windsurf or Zed. */
export function OtherName() {
  const { clients, call } = useStore()
  const cur = clients.find((c) => c.id === 'other')?.name ?? ''
  const [v, setV] = React.useState(cur === 'Other MCP client' ? '' : cur)
  const save = () => { if (v.trim() && v.trim() !== cur) void call(A.renameClientAction('other', v)) }
  return (
    <label className="flex flex-col gap-1 text-[12px]">
      <span className="text-muted-foreground">What is this client called?</span>
      <span className="flex gap-1.5"><Input value={v} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="For example Windsurf, Zed or a script" maxLength={40} className="max-w-xs" /><Button size="sm" variant="outline" type="button" onClick={save} disabled={!v.trim() || v.trim() === cur}>Save name</Button></span>
    </label>
  )
}

/** The instructions for one client, with the token filled in when we still hold it in memory. */
export function ConnectInstructions({ id, token }: { id: ClientId; token?: string | null }) {
  const { clients, mcpUrl, publicMcpUrl } = useStore()
  const c = clients.find((x) => x.id === id)
  const g = connectGuide(id, { local: mcpUrl, pub: publicMcpUrl }, token, c?.name)
  return (
    <div className="flex flex-col gap-3">
      {g.kind === 'none' ? (
        <div className="rounded-md border border-warning/40 bg-warning-soft/40 px-3 py-2 text-[12.5px]">{g.caveat}</div>
      ) : (
        <>
          {!token && <p className="text-[12px] text-muted-foreground">Replace {TOKEN_PLACEHOLDER} with this client’s token. Tokens are shown once; if you lost it, revoke it and create a new one.</p>}
          {g.kind === 'fields' && g.fields ? <FieldList fields={g.fields} /> : g.snippet ? <Code text={g.snippet} label={g.kind === 'shell' ? 'Copy command' : 'Copy config'} /> : null}
          {g.alt && (
            <div className="flex flex-col gap-1.5">
              <div className="text-[12px] font-medium">{g.alt.title}</div>
              {g.alt.kind === 'fields' && g.alt.fields ? <FieldList fields={g.alt.fields} /> : g.alt.snippet ? <Code text={g.alt.snippet} label="Copy" /> : null}
            </div>
          )}
          {id === 'other' && g.snippet && <details className="text-[12px]"><summary className="cursor-pointer text-muted-foreground">Generic mcp.json entry</summary><Code className="mt-1.5" text={g.snippet} label="Copy config" /></details>}
        </>
      )}
      <ol className="ml-4 list-decimal space-y-1 text-[12.5px]">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      {g.kind !== 'none' && g.caveat && <p className="rounded-md border border-border bg-subtle px-3 py-2 text-[12px] text-muted-foreground">{g.caveat}</p>}
    </div>
  )
}
