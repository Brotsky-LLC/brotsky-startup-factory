'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Empty } from '@/components/common'
import { DataTable } from '@/components/kit/data-table'
import { num, usd } from '@/lib/utils'
import type { EngineeringOverview } from '@/server/integrations/engineering'
import { useStore } from '@/store'

type BusinessFleet = EngineeringOverview['businesses'][number]
type BusinessFleetPull = NonNullable<NonNullable<BusinessFleet['prlane']>['fleet']>['pulls'][number]

const dateTime = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short',
})
const time = (value: string) => dateTime.format(new Date(value))

const stages: Record<string, string> = {
  ready: 'Ready in Fleet', queued: 'Queued', merging: 'Merging', draft: 'Draft',
  conflicts: 'Conflicts', blocked: 'Blocked', blocked_ci_passing: 'Blocked · CI passing', needs_review: 'Waiting for review',
}
const checks: Record<string, string> = {
  success: 'Passing', failure: 'Failing', pending: 'Running', none: 'No checks reported', unknown: 'Unknown',
}
const statusLabel = (labels: Record<string, string>, value: string | null) =>
  value && Object.hasOwn(labels, value) ? labels[value] : 'Unknown'

function FleetCard({ business }: { business: BusinessFleet }) {
  const { prlane, github } = business
  const fleet = prlane?.fleet
  const throughput = prlane?.throughput
  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div className="min-w-0">
          <CardTitle>{business.name}</CardTitle>
          {business.organization && <p className="mt-0.5 text-xs text-muted-foreground">{business.organization}</p>}
        </div>
        {prlane && <Button asChild variant="outline" size="sm">
          <a href={prlane.fleetUrl} target="_blank" rel="noreferrer" aria-label={`Open ${business.name} Fleet in PRLane`}>Open in PRLane<ArrowUpRight /></a>
        </Button>}
      </CardHeader>
      <CardContent className="space-y-3">
        {fleet && <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {([
            ['Open PRs', fleet.metrics.open], ['Failing CI', fleet.metrics.failedCI],
            ['Conflicts', fleet.metrics.conflicts], ['Waiting for review', fleet.metrics.waitingReview],
            ['Ready in Fleet', fleet.metrics.ready], ['Queued / merging', fleet.metrics.queued],
            ['Merged · 7 days', throughput?.merged ?? null],
          ] as const).map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="num text-lg font-semibold">{num(value)}</dd></div>)}
        </dl>}
        {fleet && <p className="text-xs text-muted-foreground">
          PRLane cache read {time(fleet.asOf)}. Inventory completeness is unverified.
          {throughput?.averageHours != null && ` Average time to merge ${throughput.averageHours.toLocaleString('en-US', { maximumFractionDigits: 1 })}h over 7 days${throughput.sampled ? ' (sampled)' : ''}.`}
        </p>}
        {fleet && !throughput && <p className="text-xs text-muted-foreground">Seven-day metrics are unavailable.</p>}
        {!fleet && prlane?.problem && <p className="text-sm text-muted-foreground">{prlane.problem}</p>}
        {!fleet && throughput && <p className="text-sm">PRLane cache shows {num(throughput.merged)} merged in 7 days, read {time(throughput.asOf)}.</p>}
        {!prlane && <p className="text-sm text-muted-foreground">No PRLane workspace mapped.</p>}
        {github && <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline">GitHub repository summary</Badge><span>{github.headline}</span>
          {github.link && <a className="text-primary underline-offset-2 hover:underline" href={github.link} target="_blank" rel="noreferrer">Open GitHub</a>}
          <span className="text-xs text-muted-foreground">Read {time(github.checkedAt)}</span>
        </div>}
        {!fleet && !prlane && !github && <p className="text-sm text-muted-foreground">GitHub data is unavailable.</p>}
      </CardContent>
      {fleet && (fleet.pulls.length ? <>
        <p className="px-3.5 pb-2 text-xs text-muted-foreground">
          Showing {fleet.pulls.length} of {fleet.totalCount} cached open PRs by PRLane risk.
        </p>
        <DataTable<BusinessFleetPull> label={`${business.name} open pull requests`} data={fleet.pulls} columns={[
          { key: 'title', header: 'Pull request', className: 'min-w-56', render: (_, pr) => <><a className="font-medium text-primary underline-offset-2 hover:underline" href={pr.url} target="_blank" rel="noreferrer">#{pr.number} {pr.title}</a><div className="mt-0.5 break-all text-xs text-muted-foreground">{pr.repository}</div></> },
          { key: 'readiness', header: 'PRLane stage', render: (_, pr) => <Badge variant="outline">{statusLabel(stages, pr.readiness)}</Badge> },
          { key: 'checkStatus', header: 'CI evidence', render: (_, pr) => <>
            <div>{statusLabel(checks, pr.checkStatus)}</div>
            <div className="text-xs text-muted-foreground">{pr.checksStale ? 'Stale' : pr.checksCurrent ? 'Current head' : 'Head unverified'}{pr.checkedAt && ` · ${time(pr.checkedAt)}`}</div>
          </> },
          { key: 'estimateCents', header: 'Estimated CI cost', className: 'num whitespace-nowrap text-right', render: (_, pr) => pr.estimateCents === null ? 'Unavailable' : usd(pr.estimateCents / 100, { cents: true }) },
        ]} />
      </> : <CardContent><Empty title="No open pull requests in the PRLane cache" /></CardContent>)}
    </Card>
  )
}

export function EngineeringFleet({ overview, subject }: { overview: EngineeringOverview; subject?: string }) {
  const scope = useStore((s) => s.scope)
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  const active = subject ?? (scope === 'all' ? undefined : scope)
  const businesses = active ? overview.businesses.filter((b) => (b.businessId ?? b.key) === active) : overview.businesses
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      {subject && <Button asChild variant="outline" size="sm"><Link href="/engineering">All engineering workspaces</Link></Button>}
      {businesses.length > 0 && <Button variant="outline" size="sm" disabled={refreshing} onClick={() => startRefresh(() => router.refresh())}><RefreshCw />{refreshing ? 'Refreshing…' : 'Refresh'}</Button>}
    </div>
    {overview.errors.length > 0 ? <Empty title="Engineering mappings need attention">
      {overview.errors.map((error) => <div key={error}>{error}</div>)}
    </Empty> : businesses.length === 0 ? <Empty title={active ? 'No engineering mapping for this business' : 'No engineering workspaces mapped'}>
      Configure a PRLane workspace or GitHub repository in <Link className="text-primary underline" href="/integrations">Integrations</Link>.
    </Empty> : businesses.map((business) => <FleetCard key={business.key} business={business} />)}
  </div>
}
