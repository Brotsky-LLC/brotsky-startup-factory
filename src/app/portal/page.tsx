import { connection } from 'next/server'
import { ClientPortal } from '@/views/portal'
import { loadPortal } from '@/server/portal'
import { realtimeConfig } from '@/server/realtime'
import { requireClientPage } from '@/server/session'
import { authMode } from '@/lib/auth-mode'

export const metadata = { title: 'Client portal · Startup Factory' }

/**
 * The only page a client login can open. Grants come from the signed-in user's Clerk metadata on the
 * server; nothing the browser sends widens them. Staff are redirected to the app.
 */
export default async function Page() {
  await connection()
  const { access } = await requireClientPage()
  const [data, realtime] = await Promise.all([loadPortal(access), realtimeConfig()])
  return <ClientPortal companyName={data.companyName} businesses={data.businesses} realtime={realtime} auth={authMode() === 'clerk'} />
}
