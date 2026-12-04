import 'server-only'
import { createRealtime, rawSql, type RealtimeServer, type SealedLiveQuery } from '@neon/realtime/server'

/**
 * Live updates through Neon Realtime (https://neon.com/docs/realtime/overview).
 *
 * Every committed change to a factory table moves settings.version (drizzle/0013). The browser holds
 * one live query on that counter and refreshes the page data when it moves, so changes from the app,
 * from AI clients over MCP, and from outside the app (the Neon console, scripts) show up within a
 * moment. Without Realtime configured the app falls back to polling /api/tick.
 *
 * The browser connects to Neon directly; it gets only the Realtime URL and a sealed query, which is a
 * short-lived bearer credential for this one read-only query. NEON_REALTIME_SECRET stays here.
 */

export type VersionRow = { version: number }
export type RealtimeConfig = { url: string; query: SealedLiveQuery<VersionRow> }

let issuer: RealtimeServer<unknown> | null | undefined

/** The database name Realtime should bind to: NEON_REALTIME_DB, else the one in DATABASE_URL. */
function databaseName() {
  if (process.env.NEON_REALTIME_DB) return process.env.NEON_REALTIME_DB
  try {
    const name = decodeURIComponent(new URL(process.env.DATABASE_URL ?? '').pathname.slice(1))
    return name || null
  } catch {
    return null
  }
}

function realtime() {
  if (issuer !== undefined) return issuer
  const secret = process.env.NEON_REALTIME_SECRET
  const db = databaseName()
  issuer = secret && process.env.NEON_REALTIME_URL && db ? createRealtime({ secret, db }) : null
  return issuer
}

export const realtimeEnabled = () => realtime() !== null

/** Seals the live query on the change counter. Callers must have checked the founder first. */
export async function sealVersionQuery(): Promise<SealedLiveQuery<VersionRow> | null> {
  const rt = realtime()
  if (!rt) return null
  return rt.seal({ query: rawSql<VersionRow>('SELECT version FROM settings WHERE id = 1') })
}

/** For layouts: what the browser needs to subscribe, or null when Realtime is not set up. */
export async function realtimeConfig(): Promise<RealtimeConfig | null> {
  try {
    const query = await sealVersionQuery()
    return query && process.env.NEON_REALTIME_URL ? { url: process.env.NEON_REALTIME_URL, query } : null
  } catch (e) {
    // A bad secret must not take the app down; pages keep polling instead.
    console.error('Neon Realtime is configured but a live query could not be sealed:', e)
    return null
  }
}
