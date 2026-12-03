import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { authMode } from '@/lib/auth-mode'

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
