import { NextResponse } from 'next/server'
import * as E from '@/server/engine'

export const dynamic = 'force-dynamic'

/**
 * Called by open browsers about once a second. Steps the simulated workflow runs (server-side, so
 * progress persists), then returns the runs and the change counter so the page can refresh when
 * anything else changed (including changes made by AI clients through the Factory MCP).
 */
export async function POST() {
  await E.tx((t) => E.tick(t))
  const [{ version, emergencyStop }, runs] = await Promise.all([E.readVersion(), E.readRuns()])
  return NextResponse.json({ version, emergencyStop, runs: runs.map(({ createdAt: _c, tickedAt: _t, ...r }) => ({ ...r, playbookId: r.playbookId ?? undefined })) })
}
