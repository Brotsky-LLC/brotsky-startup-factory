import 'server-only'
import { clerkClient } from '@clerk/nextjs/server'
import { authMode } from '@/lib/auth-mode'
import { parseAdmins, roleOf, type Role } from '@/lib/roles'

export type Person = {
  id: string
  name: string
  email: string | null
  role: Role
  /** Where the role comes from, so the admin page can explain it. */
  source: 'metadata' | 'list' | 'default'
  lastSignInAt: number | null
}

export type AdminOverview = {
  mode: ReturnType<typeof authMode>
  /** FACTORY_ADMINS entries, or null when it is unset (everyone is an admin then). */
  admins: string[] | null
  people: Person[]
  total: number
}

const verified = (u: { emailAddresses: { emailAddress: string; verification: { status: string } | null }[] }) =>
  u.emailAddresses.filter((e) => e.verification?.status === 'verified').map((e) => e.emailAddress)

/** Everyone who can sign in, with their role. Admin page only; callers check the role first. */
export async function loadAdminOverview(): Promise<AdminOverview> {
  const mode = authMode()
  const admins = parseAdmins(process.env.FACTORY_ADMINS)
  if (mode !== 'clerk') return { mode, admins, people: [], total: 0 }
  const client = await clerkClient()
  const { data, totalCount } = await client.users.getUserList({ limit: 100, orderBy: '-created_at' })
  const people = data.map((u): Person => {
    const emails = verified(u)
    const meta = u.publicMetadata?.role
    return {
      id: u.id,
      name: u.fullName || u.username || u.primaryEmailAddress?.emailAddress || u.id,
      email: u.primaryEmailAddress?.emailAddress ?? null,
      role: roleOf({ id: u.id, publicMetadata: u.publicMetadata, verifiedEmails: emails }, admins),
      source: meta === 'admin' || meta === 'member' ? 'metadata' : admins ? 'list' : 'default',
      lastSignInAt: u.lastSignInAt ?? null,
    }
  })
  return { mode, admins, people, total: totalCount }
}

/** Sets a user's role in Clerk public metadata, which wins over FACTORY_ADMINS. */
export async function setPersonRole(userId: string, role: Role) {
  const client = await clerkClient()
  await client.users.updateUserMetadata(userId, { publicMetadata: { role } })
}
