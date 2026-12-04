import { NextResponse } from 'next/server'
import { signedInUserId } from '@/server/session'
import { sealVersionQuery } from '@/server/realtime'

export const dynamic = 'force-dynamic'

/**
 * A fresh sealed live query for the change counter. Sealed queries last about a minute, so open
 * pages call this shortly before theirs expires. Client logins may renew too: the query carries only
 * the change counter, never data, and their portal re-reads only what they were granted.
 * The response is a bearer credential: never cached.
 */
export async function POST() {
  const noStore = { 'Cache-Control': 'private, no-store' }
  try { await signedInUserId() } catch { return NextResponse.json({ error: 'Sign in required' }, { status: 401, headers: noStore }) }
  const query = await sealVersionQuery().catch((e) => { console.error('Could not seal the live query:', e); return undefined })
  if (query === undefined) return NextResponse.json({ error: 'Realtime is misconfigured' }, { status: 503, headers: noStore })
  if (!query) return NextResponse.json({ error: 'Realtime is not configured' }, { status: 404, headers: noStore })
  return NextResponse.json(query, { headers: noStore })
}
