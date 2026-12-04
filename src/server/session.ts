import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { authMode } from '@/lib/auth-mode'
import { clientAccessOf, parseAdmins, roleOf, type ClientAccess, type Role } from '@/lib/roles'

type Who = { userId: string; role: Role; access: ClientAccess }

// Role lookups hit Clerk's Backend API, and /api/tick asks on every poll, so answers are kept briefly.
// A role or access change made on the Admin page clears its entry at once (forgetRole); elsewhere it
// takes effect within ROLE_TTL_MS.
const ROLE_TTL_MS = 15_000
const roles = new Map<string, { at: number; who: Who }>()
export const forgetRole = (userId: string) => { roles.delete(userId) }

async function lookup(userId: string): Promise<Who> {
  const hit = roles.get(userId)
  if (hit && Date.now() - hit.at < ROLE_TTL_MS) return hit.who
  const user = await currentUser()
  if (!user || user.id !== userId) throw new Error('Sign in required.')
  const verifiedEmails = user.emailAddresses.filter((e) => e.verification?.status === 'verified').map((e) => e.emailAddress)
  const role = roleOf({ id: user.id, publicMetadata: user.publicMetadata, verifiedEmails }, parseAdmins(process.env.FACTORY_ADMINS))
  const who: Who = { userId, role, access: role === 'client' ? clientAccessOf(user.publicMetadata) : { businesses: [], sections: [] } }
  roles.set(userId, { at: Date.now(), who })
  if (roles.size > 500) roles.delete(roles.keys().next().value!)
  return who
}

/** The signed-in user (any role). Throws when signed out. Null with FACTORY_AUTH=off. */
async function who(): Promise<Who | null> {
  const mode = authMode()
  if (mode === 'off') return null
  if (mode !== 'clerk') throw new Error('Sign-in is not configured.')
  const { userId } = await auth()
  if (!userId) throw new Error('Sign in required.')
  return lookup(userId)
}

export class ClientNotAllowedError extends Error {
  constructor() { super('Client logins can only open the client portal.') }
}

/**
 * Who is acting, for everything outside the client portal. The proxy blocks signed-out requests
 * first; layouts, server actions and API routes check again here, as Clerk recommends, so no route
 * depends on path matching alone. Client logins are refused here, which closes every server action,
 * the tick and realtime routes, and every page that loads the full snapshot.
 */
export async function founderId(): Promise<string | null> {
  const w = await who()
  if (!w) return null
  if (w.role === 'client') throw new ClientNotAllowedError()
  return w.userId
}

/** The signed-in user's role (see src/lib/roles.ts). With FACTORY_AUTH=off the local user is an admin. */
export async function currentRole(): Promise<Role> {
  return (await who())?.role ?? 'admin'
}

export class NotAdminError extends Error {
  constructor(what = 'do that') { super(`Only an admin can ${what}.`) }
}

/** Like founderId(), but only for admins. Throws NotAdminError for members and clients. */
export async function adminId(what?: string): Promise<string | null> {
  const w = await who()
  if (!w) return null
  if (w.role !== 'admin') throw new NotAdminError(what)
  return w.userId
}

/** For layouts: send a signed-out visitor to the sign-in page, and a client to their portal. */
export async function requireFounderPage() {
  const mode = authMode()
  if (mode === 'off') return
  if (mode !== 'clerk') throw new Error('Sign-in is not configured.')
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  if ((await lookup(userId)).role === 'client') redirect('/portal')
}

/**
 * For the client portal: the signed-in client's grants. Staff are sent to the app instead, and
 * signed-out visitors to sign-in. Grants are re-read from Clerk here (no cache) so a page load always
 * reflects the latest access.
 */
export async function requireClientPage(): Promise<{ userId: string; access: ClientAccess }> {
  if (authMode() !== 'clerk') redirect('/command-center')
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  forgetRole(userId)
  const w = await lookup(userId)
  if (w.role !== 'client') redirect('/command-center')
  return { userId, access: w.access }
}

/** For the realtime route: any signed-in user, clients included (the live query only carries a change counter). */
export async function signedInUserId(): Promise<string | null> {
  return (await who())?.userId ?? null
}

/**
 * The signed-in founder for the current server action, read by audit() and by provenance stamps,
 * so the Clerk user ID is recorded without threading it through every engine function. MCP calls
 * run outside it: their actor is the AI client.
 */
const store = new AsyncLocalStorage<{ userId: string | null }>()
export const withUser = <T,>(userId: string | null, fn: () => Promise<T>) => store.run({ userId }, fn)
export const currentUserId = () => store.getStore()?.userId ?? null
