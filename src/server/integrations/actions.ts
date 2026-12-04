'use server'
import { founderId } from '@/server/session'
import { cacheAge, loadIntegrationsOverview } from './overview'
import { operatingCompanyName } from './settings'

/** Re-read every provider now (founder only). Rate-limited so a refresh loop cannot hammer providers. */
export async function refreshIntegrationsAction(): Promise<{ ok: boolean; message?: string }> {
  await founderId()
  const age = cacheAge()
  if (age !== null && age < 15) return { ok: false, message: `Checked ${age}s ago. Try again in a few seconds.` }
  await loadIntegrationsOverview(await operatingCompanyName(), true)
  return { ok: true }
}
