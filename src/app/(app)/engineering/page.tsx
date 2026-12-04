import { Suspense } from 'react'
import { connection } from 'next/server'
import { EngineeringFleet } from '@/components/engineering/EngineeringFleet'
import { PageHeader } from '@/components/common'
import { db, schema } from '@/db'
import { loadEngineeringOverview } from '@/server/integrations/engineering'
import { requireFounderPage } from '@/server/session'
import { Engineering } from '@/views/operate'

export const metadata = { title: 'Engineering · Startup Factory' }

async function Fleet({ subject }: { subject?: string }) {
  return <EngineeringFleet overview={await loadEngineeringOverview(subject)} subject={subject} />
}

export default async function Page({ searchParams }: PageProps<'/engineering'>) {
  await connection()
  await requireFounderPage()
  const [params, [settings]] = await Promise.all([searchParams, db.select({ mode: schema.settings.mode }).from(schema.settings).limit(1)])
  if (settings?.mode === 'demo') return <Engineering />

  const subject = typeof params.business === 'string' && params.business.length <= 80 ? params.business : undefined
  return <>
    <PageHeader title="Engineering" accent="Operations" desc="Review pull requests, CI blockers, and merge throughput across your PRLane workspaces." />
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Reading engineering workspaces…</p>}>
      <Fleet subject={subject} />
    </Suspense>
  </>
}
