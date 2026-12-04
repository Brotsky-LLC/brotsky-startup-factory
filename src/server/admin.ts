import 'server-only'
import { clerkClient } from '@clerk/nextjs/server'
import { authMode } from '@/lib/auth-mode'
import { clientAccessOf, parseAdmins, roleOf, type ClientAccess, type Role, type StaffRole } from '@/lib/roles'

export type Person = {
  id: string
  name: string
  email: string | null
  role: Role
  /** Where the role comes from, so the admin page can explain it. */
  source: 'metadata' | 'list' | 'default'
  lastSignInAt: number | null
  /** For clients: the businesses and sections they can see. */
  access: ClientAccess | null
}

export type PendingInvite = { id: string; email: string; role: Role; access: ClientAccess | null; createdAt: number }

export type AdminOverview = {
  mode: ReturnType<typeof authMode>
  /** FACTORY_ADMINS entries, or null when it is unset (everyone is an admin then). */
  admins: string[] | null
  people: Person[]
  total: number
  invites: PendingInvite[]
}

const verified = (u: { emailAddresses: { emailAddress: string; verification: { status: string } | null }[] }) =>
  u.emailAddresses.filter((e) => e.verification?.status === 'verified').map((e) => e.emailAddress)

/** Everyone who can sign in, with their role. Admin page only; callers check the role first. */
export async function loadAdminOverview(): Promise<AdminOverview> {
  const mode = authMode()
  const admins = parseAdmins(process.env.FACTORY_ADMINS)
  if (mode !== 'clerk') return { mode, admins, people: [], total: 0, invites: [] }
  const client = await clerkClient()
  const [{ data, totalCount }, pending] = await Promise.all([
    client.users.getUserList({ limit: 100, orderBy: '-created_at' }),
    client.invitations.getInvitationList({ status: 'pending', limit: 100 }),
  ])
  const people = data.map((u): Person => {
    const emails = verified(u)
    const meta = u.publicMetadata?.role
    const role = roleOf({ id: u.id, publicMetadata: u.publicMetadata, verifiedEmails: emails }, admins)
    return {
      id: u.id,
      name: u.fullName || u.username || u.primaryEmailAddress?.emailAddress || u.id,
      email: u.primaryEmailAddress?.emailAddress ?? null,
      role,
      source: meta === 'admin' || meta === 'member' || meta === 'client' ? 'metadata' : admins ? 'list' : 'default',
      lastSignInAt: u.lastSignInAt ?? null,
      access: role === 'client' ? clientAccessOf(u.publicMetadata) : null,
    }
  })
  const invites = pending.data.map((i): PendingInvite => {
    const role: Role = i.publicMetadata?.role === 'client' ? 'client' : i.publicMetadata?.role === 'admin' ? 'admin' : 'member'
    return { id: i.id, email: i.emailAddress, role, access: role === 'client' ? clientAccessOf(i.publicMetadata) : null, createdAt: i.createdAt }
  })
  return { mode, admins, people, total: totalCount, invites }
}

/** Sets a staff role in Clerk public metadata, which wins over FACTORY_ADMINS. Drops any client grants. */
export async function setPersonRole(userId: string, role: StaffRole) {
  const client = await clerkClient()
  await client.users.updateUserMetadata(userId, { publicMetadata: { role, clientAccess: null } })
}

/** Makes someone a client with exactly these grants (replacing any earlier ones). */
export async function setClientAccess(userId: string, access: ClientAccess) {
  const client = await clerkClient()
  await client.users.updateUserMetadata(userId, { publicMetadata: { role: 'client', clientAccess: access } })
}

/**
 * Emails an invitation. It links to this app's /sign-up page, the only way in while sign-up is
 * Restricted, and the role and grants become the new user's public metadata when they accept.
 */
export async function invitePerson(email: string, role: StaffRole | 'client', access: ClientAccess | null, origin: string) {
  const client = await clerkClient()
  return client.invitations.createInvitation({
    emailAddress: email,
    publicMetadata: role === 'client' ? { role, clientAccess: access } : { role },
    redirectUrl: `${origin}/sign-up`,
    notify: true,
    expiresInDays: 14,
  })
}

export async function revokeInvite(id: string) {
  const client = await clerkClient()
  await client.invitations.revokeInvitation(id)
}
