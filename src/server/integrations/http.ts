import 'server-only'
import type { IntegrationResult, IntegrationStatus, ProviderId } from './types'

/** Per-request limit. A provider that has not answered by then is reported offline. */
export const REQUEST_TIMEOUT_MS = 6000
/** Responses larger than this are refused rather than parsed. */
export const MAX_RESPONSE_BYTES = 2_000_000

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>

export interface Ctx {
  fetch: FetchLike
  env: Record<string, string | undefined>
  now: () => Date
  timeoutMs: number
}

export type Failure = 'timeout' | 'network' | 'unauthorized' | 'forbidden' | 'not_found' | 'rate_limited' | 'server' | 'bad_response' | 'redirect'

export type HttpResult<T> =
  | { ok: true; status: number; data: T; headers: Headers }
  | { ok: false; failure: Failure; status: number | null; message: string | null }

/**
 * GET (or POST) a JSON document with a hard timeout and size limit. Redirects are not followed, so a
 * credential is never replayed to another host. Errors carry only the provider's own short error
 * message, never request headers.
 */
export async function getJson<T>(ctx: Ctx, url: string, init: { headers: Record<string, string>; method?: 'GET' | 'POST'; body?: string }): Promise<HttpResult<T>> {
  let res: Response
  try {
    res = await ctx.fetch(url, { method: init.method ?? 'GET', headers: init.headers, body: init.body, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(ctx.timeoutMs) })
  } catch (e) {
    const name = (e as { name?: string })?.name
    return { ok: false, failure: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network', status: null, message: null }
  }
  if (res.status >= 300 && res.status < 400) return { ok: false, failure: 'redirect', status: res.status, message: null }
  const len = Number(res.headers.get('content-length') ?? 0)
  if (len > MAX_RESPONSE_BYTES) return { ok: false, failure: 'bad_response', status: res.status, message: 'Response too large.' }
  let text: string
  try { text = await res.text() } catch { return { ok: false, failure: 'network', status: res.status, message: null } }
  if (text.length > MAX_RESPONSE_BYTES) return { ok: false, failure: 'bad_response', status: res.status, message: 'Response too large.' }
  let data: unknown = null
  try { data = text ? JSON.parse(text) : null } catch { data = null }
  if (!res.ok) {
    // GitHub signals an exhausted primary rate limit with 403 and x-ratelimit-remaining: 0.
    const exhausted = res.headers.get('x-ratelimit-remaining') === '0' && (res.status === 403 || res.status === 429)
    const failure: Failure = exhausted ? 'rate_limited' : res.status === 401 ? 'unauthorized' : res.status === 403 ? 'forbidden' : res.status === 404 ? 'not_found' : res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'server' : 'bad_response'
    return { ok: false, failure, status: res.status, message: providerMessage(data) }
  }
  if (data === null) return { ok: false, failure: 'bad_response', status: res.status, message: 'Response was not JSON.' }
  return { ok: true, status: res.status, data: data as T, headers: res.headers }
}

/** The provider's own error text (Stripe, Vercel, Neon, GitHub and Blabadoo all use one of these), trimmed. */
function providerMessage(data: unknown): string | null {
  const d = data as { message?: unknown; error?: { message?: unknown } | string } | null
  const m = typeof d?.message === 'string' ? d.message : typeof d?.error === 'object' && typeof d.error?.message === 'string' ? d.error.message : typeof d?.error === 'string' ? d.error : null
  return m ? m.replace(/\s+/g, ' ').slice(0, 200) : null
}

/** Status and next step for a failed request, worded for the founder. */
export function failureState(provider: string, f: { failure: Failure; status: number | null; message: string | null }, credentialName: string): { status: IntegrationStatus; headline: string; nextStep: string } {
  const said = f.message ? ` ${provider} said: “${f.message}”` : ''
  switch (f.failure) {
    case 'timeout': return { status: 'offline', headline: `${provider} did not answer in time`, nextStep: `Try again shortly. If it keeps timing out, check ${provider}'s status page.` }
    case 'network': return { status: 'offline', headline: `${provider} could not be reached`, nextStep: `Check that this server can reach ${provider} (network or firewall), then refresh.` }
    case 'server': return { status: 'offline', headline: `${provider} returned an error (${f.status})`, nextStep: `This is on ${provider}'s side. Refresh later or check its status page.${said}` }
    case 'rate_limited': return { status: 'offline', headline: `${provider} rate limit reached`, nextStep: `Wait for the limit to reset and refresh. Startup Factory caches results to stay under it.${said}` }
    case 'unauthorized': return { status: 'credential', headline: `${provider} rejected the credential`, nextStep: `Replace ${credentialName} with a valid read-only credential.${said}` }
    case 'forbidden': return { status: 'credential', headline: `Credential lacks access`, nextStep: `Grant ${credentialName} read access to this resource in ${provider}, or map a resource it can read.${said}` }
    case 'not_found': return { status: 'invalid', headline: 'Not found or not visible to this credential', nextStep: `Check the id in the mapping, and that ${credentialName} can see it.${said}` }
    case 'redirect': return { status: 'invalid', headline: 'Resource moved', nextStep: `The mapped resource was renamed or moved. Update the mapping to its new name.` }
    case 'bad_response': return { status: 'offline', headline: `Unexpected response from ${provider}`, nextStep: `Refresh. If it persists, the upstream contract may have changed.${said}` }
  }
}

export function result(provider: ProviderId, businessKey: string | null, ctx: Ctx, r: Omit<IntegrationResult, 'provider' | 'businessKey' | 'checkedAt'>): IntegrationResult {
  return { provider, businessKey, checkedAt: ctx.now().toISOString(), ...r }
}

/** A credential that is not configured: say which variable to set, never call the provider. */
export function missingCredential(provider: ProviderId, label: string, businessKey: string, ctx: Ctx, name: string, what: string, link: string | null): IntegrationResult {
  return result(provider, businessKey, ctx, {
    status: 'credential', headline: 'Awaiting credential', details: [`Needs ${what}.`], sourceAt: null, link,
    nextStep: `Set ${name} on the Startup Factory server to a ${what} for ${label}. It is read on the server only.`,
  })
}

/** Run promises with a concurrency limit, keeping order. */
export async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]) }
  })
  await Promise.all(workers)
  return out
}

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

const RANK: Record<IntegrationStatus, number> = { ok: 0, attention: 1, offline: 2, unavailable: 3, invalid: 4, credential: 5, unsupported: 6, unmapped: 7 }
/** Tracks the worst status seen across several upstream reads, with the next step that goes with it. */
export function worst() {
  const s = { status: 'ok' as IntegrationStatus, nextStep: null as string | null }
  return Object.assign(s, {
    add(status: IntegrationStatus, step: string | null) {
      if (RANK[status] > RANK[s.status]) { s.status = status; s.nextStep = step ?? s.nextStep } else if (!s.nextStep && status !== 'ok') s.nextStep = step
    },
  })
}
