import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * The signed-in founder for the current server action, read by audit() and by provenance stamps,
 * so the Clerk user ID is recorded without threading it through every engine function. MCP calls
 * run outside it: their actor is the AI client.
 */
const store = new AsyncLocalStorage<{ userId: string | null }>()
export const withUser = <T,>(userId: string | null, fn: () => Promise<T>) => store.run({ userId }, fn)
export const currentUserId = () => store.getStore()?.userId ?? null
