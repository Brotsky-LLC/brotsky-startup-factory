'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { createRealtimeClient, type RealtimeClient, type SealedLiveQuery } from '@neon/realtime/client'
import { RealtimeProvider, useLiveQuery } from '@neon/realtime-react'
import { ArrowRight, CircleDashed, ExternalLink, LogOut, Target } from 'lucide-react'
import { Empty, HealthDot, LogoMark, Stat, StatGrid, StatusDot } from '@/components/common'
import { Badge, type BadgeVariant } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/kit/tabs'
import { InlineMarkdown, Markdown } from '@/components/markdown'
import { CLIENT_SECTIONS } from '@/lib/roles'
import type { PortalBusiness } from '@/lib/portal'
import type { RealtimeConfig, VersionRow } from '@/server/realtime'
import type { Health } from '@/data/core'
import { cn, num, usd } from '@/lib/utils'

const STATUS: Record<string, BadgeVariant> = { Active: 'primary', Running: 'primary', Done: 'success', Completed: 'success', Blocked: 'warning', Planned: 'dashed', Proposed: 'dashed', Archived: 'default' }
const KIND = (k: string) => (['done', 'active', 'blocked', 'info', 'founder'].includes(k) ? k : 'info') as 'done' | 'active' | 'blocked' | 'info' | 'founder'

/** Read-only view of the businesses an admin shared with this client. */
export function ClientPortal({ companyName, businesses, realtime, auth = true }: { companyName: string | null; businesses: PortalBusiness[]; realtime: RealtimeConfig | null; auth?: boolean }) {
  const [current, setCurrent] = React.useState(businesses[0]?.id)
  const b = businesses.find((x) => x.id === current) ?? businesses[0]
  return (
    <div className="min-h-dvh bg-background">
      <PortalLive config={realtime} />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <span className="flex size-7 items-center justify-center rounded-md bg-foreground text-background"><LogoMark className="h-4 w-auto" /></span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px] font-bold tracking-tight">{companyName ?? 'Startup Factory'}</div>
            <div className="text-[11px] text-muted-foreground">Client portal</div>
          </div>
          {auth && <Me />}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {!b ? (
          <Empty title="Nothing is shared with you yet">When access to a business is granted, it appears here. Ask the person who invited you.</Empty>
        ) : (
          <>
            {businesses.length > 1 && (
              <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Businesses">
                {businesses.map((x) => <Button key={x.id} role="tab" aria-selected={x.id === b.id} variant={x.id === b.id ? 'default' : 'outline'} size="sm" onClick={() => setCurrent(x.id)}>{x.name}</Button>)}
              </div>
            )}
            <BusinessView key={b.id} b={b} />
          </>
        )}
      </main>
    </div>
  )
}

function Me() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const name = user?.fullName || user?.primaryEmailAddress?.emailAddress
  return (
    <div className="flex items-center gap-2">
      {name && <span className="hidden truncate text-xs text-muted-foreground sm:inline">{name}</span>}
      <Button variant="ghost" size="sm" onClick={() => void signOut({ redirectUrl: '/sign-in' })}><LogOut />Sign out</Button>
    </div>
  )
}

function BusinessView({ b }: { b: PortalBusiness }) {
  const tabs = CLIENT_SECTIONS.filter((s) => b.sections.includes(s.id))
  return (
    <>
      <div className="mb-4 min-w-0">
        <div className="flex flex-wrap items-center gap-2"><h1 className="text-[26px] leading-none">{b.name}</h1><Badge variant="outline">{b.stage}</Badge></div>
        {b.tagline && <p className="mt-1 text-[13px]">{b.tagline}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {b.url && <a href={b.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-foreground">{b.url.replace(/^https?:\/\//, '')}<ExternalLink className="size-3" /></a>}
          <HealthDot health={b.health as Health} /><span>{b.daysInStage} day{b.daysInStage === 1 ? '' : 's'} in stage</span>
        </div>
      </div>
      <Tabs defaultValue="overview">
        {tabs.length > 1 && <TabsList>{tabs.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}</TabsList>}
        <TabsContent value="overview">
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <div className="space-y-4">
              <Card><CardHeader><CardTitle>About</CardTitle></CardHeader><CardContent><Markdown className="text-[12.5px]">{b.description || 'No description yet.'}</Markdown></CardContent></Card>
              <Card><CardHeader><CardTitle>Next action</CardTitle></CardHeader><CardContent className="text-[12.5px]">{b.overview.nextAction ? <div className="flex gap-2"><ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" /><InlineMarkdown>{b.overview.nextAction}</InlineMarkdown></div> : <p className="text-xs text-muted-foreground">None recorded yet.</p>}</CardContent></Card>
            </div>
            <div className="space-y-4">
              <Card><CardHeader><CardTitle><Target />Objectives</CardTitle></CardHeader><CardContent>{b.overview.objectives.length === 0 ? <p className="text-xs text-muted-foreground">No objectives recorded yet.</p> : <ul className="space-y-1.5 text-[12.5px]">{b.overview.objectives.map((o) => <li key={o} className="flex gap-2"><CircleDashed className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />{o}</li>)}</ul>}</CardContent></Card>
              <Card><CardHeader><CardTitle>Risks</CardTitle></CardHeader><CardContent>{b.overview.risks.length === 0 ? <p className="text-xs text-muted-foreground">No risks recorded yet.</p> : <ul className="space-y-1.5 text-[12.5px]">{b.overview.risks.map((o) => <li key={o} className="flex gap-2"><StatusDot kind="blocked" />{o}</li>)}</ul>}</CardContent></Card>
            </div>
          </div>
        </TabsContent>
        {b.metrics && (
          <TabsContent value="metrics">
            <StatGrid className="xl:grid-cols-4">
              <Stat label="Monthly revenue" value={usd(b.metrics.mrr)} sub={b.metrics.mrr === null ? 'Not verified by a billing source' : undefined} />
              <Stat label="Paying customers" value={num(b.metrics.customers)} sub={b.metrics.customers === null ? 'Not verified by a billing source' : undefined} />
              <Stat label="Operating cost / mo" value={usd(b.metrics.cost)} sub={b.metrics.cost === null ? 'Not recorded yet' : b.metrics.costBasis === 'actual' ? 'Actual' : 'Estimate'} />
              <Stat label="Monthly budget" value={usd(b.metrics.budget)} sub={b.metrics.budget === null ? 'Not set' : undefined} />
            </StatGrid>
          </TabsContent>
        )}
        {b.projects && (
          <TabsContent value="projects">
            {b.projects.length === 0 ? <Empty title="No projects yet" /> : <Card>{b.projects.map((p) => (
              <div key={p.id} className="flex flex-wrap items-start gap-3 border-b border-border px-3.5 py-3 last:border-0">
                <div className="min-w-0 flex-1 basis-64">
                  <div className="flex items-center gap-2 text-[12.5px] font-medium">{p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="hover:underline">{p.name}</a> : p.name}</div>
                  {p.description && <div className="text-xs text-muted-foreground"><InlineMarkdown>{p.description}</InlineMarkdown></div>}
                  {p.nextAction && <div className="mt-1 flex gap-1.5 text-xs"><ArrowRight className="mt-0.5 size-3 shrink-0 text-primary" /><InlineMarkdown>{p.nextAction}</InlineMarkdown></div>}
                </div>
                <Badge variant={STATUS[p.status] ?? 'default'}>{p.status}</Badge>
              </div>
            ))}</Card>}
          </TabsContent>
        )}
        {b.experiments && (
          <TabsContent value="experiments">
            {b.experiments.length === 0 ? <Empty title="No experiments yet" /> : <Card>{b.experiments.map((e) => (
              <div key={e.id} className="flex flex-wrap items-start gap-3 border-b border-border px-3.5 py-3 last:border-0">
                <div className="min-w-0 flex-1 basis-64">
                  <div className="text-[12.5px] font-medium">{e.name} <span className="font-normal text-muted-foreground">· {e.channel}</span></div>
                  <div className="text-xs text-muted-foreground"><InlineMarkdown>{e.hypothesis}</InlineMarkdown></div>
                  <div className="mt-1 text-xs">Success means: {e.success}</div>
                  {e.result && <div className="mt-1 text-xs"><InlineMarkdown>{e.result}</InlineMarkdown></div>}
                </div>
                <div className="num text-right font-mono text-xs text-muted-foreground">{e.leads} leads · {e.signups} sign-ups</div>
                <Badge variant={STATUS[e.status] ?? 'default'}>{e.status}</Badge>
              </div>
            ))}</Card>}
          </TabsContent>
        )}
        {b.knowledge && (
          <TabsContent value="knowledge">
            {b.knowledge.length === 0 ? <Empty title="No documents yet" /> : <div className="space-y-3">{b.knowledge.map((k) => (
              <Card key={k.id}>
                <CardHeader><CardTitle>{k.title}</CardTitle><span className="flex items-center gap-2 text-[11.5px] text-muted-foreground"><Badge variant="outline">{k.type}</Badge>{k.date}</span></CardHeader>
                <CardContent><Markdown className="text-[12.5px]">{k.body || k.summary}</Markdown></CardContent>
              </Card>
            ))}</div>}
          </TabsContent>
        )}
        {b.activity && (
          <TabsContent value="activity">
            {b.activity.length === 0 ? <Empty title="No activity yet" /> : <Card>{b.activity.map((a) => (
              <div key={a.id} className={cn('flex gap-2.5 border-b border-border px-3.5 py-2 text-[12.5px] last:border-0')}>
                <StatusDot kind={KIND(a.kind)} /><span className="min-w-0 flex-1"><InlineMarkdown>{a.text}</InlineMarkdown></span><span className="shrink-0 font-mono text-[11px] text-muted-foreground">{a.time}</span>
              </div>
            ))}</Card>}
          </TabsContent>
        )}
      </Tabs>
    </>
  )
}

/**
 * Refreshes the portal when the factory's change counter moves, like the app's LiveUpdates. The
 * counter is the only thing the browser reads from Neon; the refresh goes back through the server,
 * which re-checks the grants. Without Realtime, the portal re-reads every minute instead.
 */
function PortalLive({ config }: { config: RealtimeConfig | null }) {
  const router = useRouter()
  const [client, setClient] = React.useState<RealtimeClient | null>(null)
  const url = config?.url
  React.useEffect(() => {
    if (!url) {
      const t = setInterval(() => router.refresh(), 60_000)
      return () => clearInterval(t)
    }
    const c = createRealtimeClient({ url })
    setClient(c) // eslint-disable-line react-hooks/set-state-in-effect -- browser-only resource
    return () => { c.close(); setClient(null) }
  }, [url, router])
  const [query] = React.useState(config?.query)
  if (!client || !query) return null
  return <RealtimeProvider client={client}><Watch query={query} onChange={() => router.refresh()} /></RealtimeProvider>
}

async function freshQuery(): Promise<SealedLiveQuery<VersionRow>> {
  const res = await fetch('/api/realtime', { method: 'POST', cache: 'no-store' })
  if (!res.ok) throw new Error(`Could not renew the live query (${res.status})`)
  return (await res.json()) as SealedLiveQuery<VersionRow>
}

function Watch({ query, onChange }: { query: SealedLiveQuery<VersionRow>; onChange: () => void }) {
  const { data } = useLiveQuery(query, { refreshQuery: freshQuery })
  const version = data?.[0]?.version
  const seen = React.useRef<number | undefined>(undefined)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  React.useEffect(() => {
    if (typeof version !== 'number') return
    if (seen.current === undefined) { seen.current = version; return }
    if (version === seen.current) return
    seen.current = version
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; onChange() }, 500)
  }, [version, onChange])
  return null
}
