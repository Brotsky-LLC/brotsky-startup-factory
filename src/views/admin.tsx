'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Cable, ExternalLink, Inbox, Keyboard, Settings, ShieldCheck, Users } from 'lucide-react'
import { PageHeader, Empty } from '@/components/common'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Badge } from '@/components/kit/badge'
import { Select } from '@/components/kit/select'
import { setPersonRoleAction } from '@/app/admin-actions'
import { useStore } from '@/store'
import type { AdminOverview, Person } from '@/server/admin'
import type { Role } from '@/lib/roles'

const SOURCE: Record<Person['source'], string> = {
  metadata: 'Set here',
  list: 'From FACTORY_ADMINS',
  default: 'Everyone is an admin until FACTORY_ADMINS is set',
}

const ago = (t: number | null) => {
  if (!t) return 'Never signed in'
  const d = Math.round((Date.now() - t) / 86_400_000)
  return d <= 0 ? 'Signed in today' : d === 1 ? 'Signed in yesterday' : `Signed in ${d} days ago`
}

/** Admin home: who can sign in and their roles, plus shortcuts to the admin-only parts of the app. */
export function AdminPage({ overview, me }: { overview: AdminOverview; me: string | null }) {
  const { nav, toast } = useStore()
  const router = useRouter()
  const [busy, setBusy] = React.useState<string | null>(null)
  const change = async (p: Person, role: Role) => {
    setBusy(p.id)
    try {
      const r = await setPersonRoleAction(p.id, role)
      toast(r.ok ? `${p.name}: ${r.message}` : r.message, r.ok ? 'success' : 'danger')
      if (r.ok) router.refresh()
    } finally { setBusy(null) }
  }
  const tools = [
    { id: 'settings-automation', label: 'Settings', desc: 'Company, guardrails and stage gates', icon: Settings },
    { id: 'ai-control', label: 'AI Control', desc: 'Connect AI clients and manage tokens', icon: Cable },
    { id: 'approvals', label: 'Approvals', desc: 'Decide requests and set approval policies', icon: Inbox },
  ]
  return (
    <>
      <PageHeader title="Admin" desc="Who can sign in and what they can do. Admins can do everything. Members can't change settings, connect AI clients, decide approvals, use the emergency stop or Prompt this spot." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle><Users />People</CardTitle>{overview.mode === 'clerk' && <span className="text-[11.5px] text-muted-foreground">{overview.total} {overview.total === 1 ? 'person' : 'people'}</span>}</CardHeader>
          {overview.mode !== 'clerk' ? (
            <CardContent><p className="text-[12.5px] text-muted-foreground">Sign-in is off on this machine, so there is one local user, and they are an admin.</p></CardContent>
          ) : overview.people.length === 0 ? <Empty title="Nobody has signed in yet" /> : overview.people.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 border-b border-border px-3.5 py-3 last:border-0">
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex items-center gap-2 text-[12.5px] font-medium"><span className="truncate">{p.name}</span>{p.id === me && <Badge variant="outline">You</Badge>}</div>
                <div className="truncate text-xs text-muted-foreground">{[p.email, ago(p.lastSignInAt)].filter(Boolean).join(' · ')}</div>
              </div>
              <span className="text-[11px] text-muted-foreground">{SOURCE[p.source]}</span>
              {p.id === me
                ? <Badge variant={p.role === 'admin' ? 'primary' : 'default'}>{p.role === 'admin' ? 'Admin' : 'Member'}</Badge>
                : <Select ariaLabel={`Role for ${p.name}`} value={p.role} onChange={(v) => void change(p, v)} options={[{ value: 'admin' as Role, label: busy === p.id ? 'Saving…' : 'Admin' }, { value: 'member' as Role, label: busy === p.id ? 'Saving…' : 'Member' }]} />}
            </div>
          ))}
          {overview.mode === 'clerk' && overview.total > overview.people.length && <p className="px-3.5 py-2 text-[11.5px] text-muted-foreground">Showing the newest {overview.people.length}. See everyone in the Clerk dashboard.</p>}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle><ShieldCheck />Admin tools</CardTitle></CardHeader>
            {tools.map((t) => (
              <button key={t.id} onClick={() => nav(t.id)} className="flex w-full items-center gap-3 border-b border-border px-3.5 py-2.5 text-left last:border-0 hover:bg-muted/60">
                <t.icon className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0"><div className="text-[12.5px] font-medium">{t.label}</div><div className="truncate text-xs text-muted-foreground">{t.desc}</div></div>
              </button>
            ))}
            <div className="flex items-center gap-3 px-3.5 py-2.5">
              <Keyboard className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0"><div className="text-[12.5px] font-medium">Prompt this spot</div><div className="text-xs text-muted-foreground">Press ⌘/Ctrl+Shift+P on any page, or use its launcher.</div></div>
            </div>
          </Card>
          <Card>
            <CardHeader><CardTitle>Adding people</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-[12.5px] text-muted-foreground">
              <p>Invite people in the Clerk dashboard (Users, then Invite). They sign in as members unless you make them admins here.</p>
              <p>{overview.admins
                ? <>FACTORY_ADMINS lists {overview.admins.length} {overview.admins.length === 1 ? 'admin' : 'admins'}. Roles set on this page win over it.</>
                : <>FACTORY_ADMINS isn’t set, so everyone who signs in is an admin. Set it on Vercel before inviting anyone.</>}</p>
              <a href="https://dashboard.clerk.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground hover:underline"><ExternalLink className="size-3.5" />Open Clerk dashboard</a>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}
