import { connection } from 'next/server'
import { Integrations } from '@/views/infra'
import { requireFounderPage } from '@/server/session'
import { loadIntegrationsOverview } from '@/server/integrations/overview'
import { operatingCompanyName } from '@/server/integrations/settings'

export const metadata = { title: 'Integrations · Startup Factory' }

export default async function Page() {
  await connection()
  await requireFounderPage()
  // Not awaited: the page renders at once and the provider overview streams in when it is ready.
  const overview = operatingCompanyName().then((name) => loadIntegrationsOverview(name))
  return <Integrations overview={overview} />
}
