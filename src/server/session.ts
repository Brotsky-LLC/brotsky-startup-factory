import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { authMode } from '@/lib/auth-mode'
import { parseAdmins, roleOf, type Role } from '@/lib/roles'

/**
 * Who is acting. The proxy blocks signed-out requests first; layouts, server actions and API routes
 * check again here, as Clerk recommends, so no route depends on path matching alone.
 */
export async function founderId(): Promise<string | null> {
  const mode = authMode()
  if (mode === 'off') return null
  if (mode !== 'clerk') throw new Error('Sign-in is not configured.')
  const { userId } = await auth()
  if (!userId) throw new Error('Sign in required.')
  return userId
}

/** The signed-in user's role (see src/lib/roles.ts). With FACTORY_AUTH=off the local user is an admin. */
export async function currentRole(): Promise<Role> {
  const mode = authMode()
  if (mode === 'off') return 'admin'
  if (mode !== 'clerk') throw new Error('Sign-in is not configured.')
  const user = await currentUser()
  if (!user) throw new Error('Sign in required.')
  const verifiedEmails = user.emailAddresses.filter((e) => e.verification?.status === 'verified').map((e) => e.emailAddress)
  return roleOf({ id: user.id, publicMetadata: user.publicMetadata, verifiedEmails }, parseAdmins(process.env.FACTORY_ADMINS))
}

export class NotAdminError extends Error {
  constructor(what = 'do that') { super(`Only an admin can ${what}.`) }
}

/** Like founderId(), but only for admins. Throws NotAdminError for members. */
export async function adminId(what?: string): Promise<string | null> {
  const id = await founderId()
  if ((await currentRole()) !== 'admin') throw new NotAdminError(what)
  return id
}

/** For layouts: send a signed-out visitor to the sign-in page. */
export async function requireFounderPage() {
  const mode = authMode()
  if (mode === 'off') return
  if (mode !== 'clerk') throw new Error('Sign-in is not configured.')
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
}

/**
 * The signed-in founder for the current server action, read by audit() and by provenance stamps,
 * so the Clerk user ID is recorded without threading it through every engine function. MCP calls
 * run outside it: their actor is the AI client.
 */
const store = new AsyncLocalStorage<{ userId: string | null }>()
export const withUser = <T,>(userId: string | null, fn: () => Promise<T>) => store.run({ userId }, fn)
export const currentUserId = () => store.getStore()?.userId ?? null
