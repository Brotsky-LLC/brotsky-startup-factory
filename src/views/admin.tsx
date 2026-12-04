'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Cable, ExternalLink, Inbox, Keyboard, Mail, Settings, ShieldCheck, Users, X } from 'lucide-react'
import { PageHeader, Empty } from '@/components/common'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Badge } from '@/components/kit/badge'
import { Select } from '@/components/kit/select'
import { Button } from '@/components/kit/button'
import { Field, Input } from '@/components/kit/input'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/kit/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { invitePersonAction, revokeInviteAction, setClientAccessAction, setPersonRoleAction } from '@/app/admin-actions'
import { useStore } from '@/store'
import type { AdminOverview, Person } from '@/server/admin'
import { CLIENT_SECTIONS, DEFAULT_CLIENT_SECTIONS, type ClientAccess, type ClientSection, type Role } from '@/lib/roles'

const SOURCE: Record<Person['source'], string> = {
  metadata: 'Set here',
  list: 'From FACTORY_ADMINS',
  default: 'Everyone is an admin until FACTORY_ADMINS is set',
}

const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', member: 'Member', client: 'Client' }
const ROLE_OPTIONS = (busy: boolean) => (['admin', 'member', 'client'] as Role[]).map((value) => ({ value, label: busy ? 'Saving…' : ROLE_LABEL[value] }))

/** "Acme · Overview, Projects" for a client's grants. */
function useAccessSummary() {
  const businesses = useStore((st) => st.businesses)
  return (a: ClientAccess | null) => {
    if (!a || !a.businesses.length) return 'No access'
    const names = a.businesses.map((id) => businesses.find((b) => b.id === id)?.name ?? 'Removed business').join(', ')
    const sections = CLIENT_SECTIONS.filter((x) => a.sections.includes(x.id)).map((x) => x.label).join(', ')
    return `${names} · ${sections}`
  }
}

/** Pick which businesses and which sections a client can see. */
function AccessPicker({ value, onChange }: { value: ClientAccess; onChange: (a: ClientAccess) => void }) {
  const businesses = useStore((st) => st.businesses)
  const toggle = <T extends string>(list: T[], x: T, on: boolean) => (on ? [...list.filter((y) => y !== x), x] : list.filter((y) => y !== x))
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium">Businesses they can see</legend>
        {businesses.length === 0 ? <p className="text-xs text-muted-foreground">No businesses yet.</p> : (
          <div className="max-h-44 space-y-1 overflow-y-auto">
            {businesses.map((b) => (
              <label key={b.id} className="flex cursor-pointer items-center gap-2 text-[12.5px]">
                <Checkbox checked={value.businesses.includes(b.id)} onCheckedChange={(on) => onChange({ ...value, businesses: toggle(value.businesses, b.id, on) })} />{b.name}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium">What they can see</legend>
        <div className="space-y-1.5">
          {CLIENT_SECTIONS.map((x) => (
            <label key={x.id} className="flex cursor-pointer items-start gap-2 text-[12.5px]">
              <Checkbox className="mt-0.5" disabled={x.id === 'overview'} checked={value.sections.includes(x.id)} onCheckedChange={(on) => onChange({ ...value, sections: toggle<ClientSection>(value.sections, x.id, on) })} />
              <span><span className="font-medium">{x.label}</span><span className="block text-xs text-muted-foreground">{x.desc}{x.id === 'overview' && '. Always shown.'}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-[11.5px] text-muted-foreground">Clients can only read. They never see other businesses, settings, approvals, AI clients or the rest of the factory.</p>
    </div>
  )
}

/** Dialog that makes someone a client or changes what they can see. */
function AccessDialog({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const { toast } = useStore()
  const router = useRouter()
  const [access, setAccess] = React.useState<ClientAccess>({ businesses: [], sections: DEFAULT_CLIENT_SECTIONS })
  const [saving, setSaving] = React.useState(false)
  React.useEffect(() => { if (person) setAccess(person.access ?? { businesses: [], sections: DEFAULT_CLIENT_SECTIONS }) }, [person]) // eslint-disable-line react-hooks/set-state-in-effect -- reset the form when a different person opens it
  const save = async () => {
    if (!person) return
    setSaving(true)
    try {
      const r = await setClientAccessAction(person.id, access)
      toast(r.ok ? `${person.name}: ${r.message}` : r.message, r.ok ? 'success' : 'danger')
      if (r.ok) { onClose(); router.refresh() }
    } finally { setSaving(false) }
  }
  return (
    <Dialog open={!!person} onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent hideClose={saving}>
        <DialogHeader>
          <DialogTitle>{person?.role === 'client' ? 'Client access' : 'Make a client'}</DialogTitle>
          <DialogDescription>{person?.name} will only see what you pick here{person?.role !== 'client' && ', and loses access to the rest of the app'}.</DialogDescription>
        </DialogHeader>
        <DialogBody><AccessPicker value={access} onChange={setAccess} /></DialogBody>
        <DialogFooter>
          <Button variant="outline" size="sm" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={saving || !access.businesses.length} onClick={() => void save()}>{saving ? 'Saving…' : 'Save access'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Invite a member or a client by email. */
function InviteCard({ overview }: { overview: AdminOverview }) {
  const { toast } = useStore()
  const router = useRouter()
  const summary = useAccessSummary()
  const [email, setEmail] = React.useState('')
  const [role, setRole] = React.useState<Role>('client')
  const [access, setAccess] = React.useState<ClientAccess>({ businesses: [], sections: DEFAULT_CLIENT_SECTIONS })
  const [busy, setBusy] = React.useState(false)
  const [revoking, setRevoking] = React.useState<string | null>(null)
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await invitePersonAction(email, role, role === 'client' ? access : undefined)
      toast(r.message, r.ok ? 'success' : 'danger')
      if (r.ok) { setEmail(''); setAccess({ businesses: [], sections: DEFAULT_CLIENT_SECTIONS }); router.refresh() }
    } finally { setBusy(false) }
  }
  const revoke = async (id: string) => {
    setRevoking(id)
    try {
      const r = await revokeInviteAction(id)
      toast(r.message, r.ok ? 'success' : 'danger')
      if (r.ok) router.refresh()
    } finally { setRevoking(null) }
  }
  if (overview.mode !== 'clerk') return null
  return (
    <Card>
      <CardHeader><CardTitle><Mail />Invite someone</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={(e) => void send(e)} className="space-y-3">
          <Field label="Email" htmlFor="invite-email"><Input id="invite-email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" /></Field>
          <Field label="Role" htmlFor="invite-role">
            <Select id="invite-role" ariaLabel="Role" value={role} onChange={setRole} options={[{ value: 'client' as Role, label: 'Client: sees only the businesses you pick' }, { value: 'member' as Role, label: 'Member: works in the app' }, { value: 'admin' as Role, label: 'Admin: can do everything' }]} />
          </Field>
          {role === 'client' && <AccessPicker value={access} onChange={setAccess} />}
          <Button type="submit" size="sm" disabled={busy || !email || (role === 'client' && !access.businesses.length)}>{busy ? 'Sending…' : 'Send invitation'}</Button>
        </form>
      </CardContent>
      {overview.invites.length > 0 && (
        <div className="border-t border-border">
          <div className="px-3.5 pt-2.5 text-xs font-medium">Pending invitations</div>
          {overview.invites.map((i) => (
            <div key={i.id} className="flex items-center gap-2 border-b border-border px-3.5 py-2 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px]">{i.email}</div>
                <div className="truncate text-xs text-muted-foreground">{ROLE_LABEL[i.role]}{i.role === 'client' && ` · ${summary(i.access)}`}</div>
              </div>
              <Button variant="ghost" size="xs" disabled={revoking === i.id} onClick={() => void revoke(i.id)}><X />{revoking === i.id ? 'Revoking…' : 'Revoke'}</Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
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
  const [editing, setEditing] = React.useState<Person | null>(null)
  const summary = useAccessSummary()
  const change = async (p: Person, role: Role) => {
    if (role === 'client') { setEditing(p); return }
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
      <PageHeader title="Admin" desc="Who can sign in and what they can do. Admins can do everything. Members can't change settings, connect AI clients, decide approvals, use the emergency stop or Prompt this spot. Clients only see the businesses and sections you give them." />
      <AccessDialog person={editing} onClose={() => setEditing(null)} />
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
                {p.role === 'client' && <div className="mt-0.5 flex items-center gap-2 text-xs"><span className="truncate">{summary(p.access)}</span><Button variant="ghost" size="xs" onClick={() => setEditing(p)}>Edit access</Button></div>}
              </div>
              <span className="text-[11px] text-muted-foreground">{SOURCE[p.source]}</span>
              {p.id === me
                ? <Badge variant={p.role === 'admin' ? 'primary' : 'default'}>{ROLE_LABEL[p.role]}</Badge>
                : <Select ariaLabel={`Role for ${p.name}`} value={p.role} onChange={(v) => void change(p, v)} options={ROLE_OPTIONS(busy === p.id)} />}
            </div>
          ))}
          {overview.mode === 'clerk' && overview.total > overview.people.length && <p className="px-3.5 py-2 text-[11.5px] text-muted-foreground">Showing the newest {overview.people.length}. See everyone in the Clerk dashboard.</p>}
        </Card>
        <div className="space-y-4">
          <InviteCard overview={overview} />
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
              <p>Invitations sent here carry the role you pick. People invited from the Clerk dashboard sign in as members unless FACTORY_ADMINS lists them.</p>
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
