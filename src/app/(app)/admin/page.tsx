import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { AdminPage } from '@/views/admin'
import { currentRole, founderId, requireFounderPage } from '@/server/session'
import { loadAdminOverview } from '@/server/admin'

export const metadata = { title: 'Admin · Startup Factory' }

export default async function Page() {
  await connection()
  await requireFounderPage()
  if ((await currentRole()) !== 'admin') redirect('/command-center')
  const [overview, me] = await Promise.all([loadAdminOverview(), founderId()])
  return <AdminPage overview={overview} me={me} />
}
