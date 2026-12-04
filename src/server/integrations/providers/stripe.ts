import 'server-only'
import { credential, type BusinessConfig } from '../config'
import { formatMinor } from '../format'
import { failureState, getJson, result, type Ctx } from '../http'
import type { IntegrationResult, MoneyAmount } from '../types'

/**
 * Stripe API, read-only (fields as in the official stripe-node types):
 * - GET /v1/balance                               livemode, available[] and pending[] {amount, currency}
 * - GET /v1/subscriptions?status=active&limit=100 active subscriptions (one page, has_more)
 * - GET /v1/account                               the account's own id, so balances are only ever totalled
 *                                                 once per real Stripe account (credential names can differ)
 * Only restricted keys (rk_live_… / rk_test_…) are accepted, with Balance and Subscriptions read
 * permission. A full secret key is refused without being used. With `account`, the connected account
 * is read through the Stripe-Account header. The mode shown is the one Stripe reports (livemode),
 * checked against the key prefix.
 */
const API = 'https://api.stripe.com/v1'
interface Balance { object: 'balance'; livemode: boolean; available: { amount: number; currency: string }[]; pending: { amount: number; currency: string }[] }
interface List { has_more: boolean; data: unknown[] }
interface Account { id: string; object: 'account' }

const merge = (rows: { amount: number; currency: string }[]): MoneyAmount[] => {
  const m = new Map<string, number>()
  for (const r of rows ?? []) if (Number.isInteger(r.amount) && typeof r.currency === 'string') m.set(r.currency.toLowerCase(), (m.get(r.currency.toLowerCase()) ?? 0) + r.amount)
  return [...m].map(([currency, minor]) => ({ currency, minor })).sort((a, b) => a.currency.localeCompare(b.currency))
}

export async function stripe(biz: BusinessConfig, ctx: Ctx): Promise<IntegrationResult> {
  const cfg = biz.stripe!
  const cred = credential('stripe', cfg.credential, ctx.env)
  const dash = (mode: 'live' | 'test' | null) => `https://dashboard.stripe.com/${mode === 'test' ? 'test/' : ''}${cfg.account ? `connect/accounts/${cfg.account}` : 'balance/overview'}`
  if (!cred.value) return result('stripe', biz.key, ctx, {
    status: 'credential', headline: 'Awaiting credential', details: ['Revenue and balances stay unverified until a billing source is connected.'], sourceAt: null, link: dash(null),
    nextStep: `Create a restricted key in Stripe with read access to Balance, Subscriptions and Account details only, and set it as ${cred.name} on the Startup Factory server.`,
  })
  const prefix = /^rk_(live|test)_/.exec(cred.value)
  if (!prefix) return result('stripe', biz.key, ctx, {
    status: 'credential', headline: 'Key refused: not a restricted key', details: ['Startup Factory only reads billing data, so it only accepts restricted (rk_) keys. The configured key was not used.'], sourceAt: null, link: dash(null),
    nextStep: `Replace ${cred.name} with a restricted key that has read access to Balance and Subscriptions only.`,
  })
  const keyMode = prefix[1] as 'live' | 'test'
  const headers: Record<string, string> = { Authorization: `Bearer ${cred.value}` }
  if (cfg.account) headers['Stripe-Account'] = cfg.account
  const [bal, subs, acct] = await Promise.all([
    getJson<Balance>(ctx, `${API}/balance`, { headers }),
    getJson<List>(ctx, `${API}/subscriptions?status=active&limit=100`, { headers }),
    getJson<Account>(ctx, `${API}/account`, { headers }),
  ])
  if (!bal.ok) {
    const f = failureState('Stripe', bal, cred.name)
    return result('stripe', biz.key, ctx, { status: f.status, headline: f.headline, details: [`Key mode: ${keyMode}. Balance not read; nothing is shown in its place.`], sourceAt: null, link: dash(keyMode), nextStep: f.status === 'credential' ? `Give ${cred.name} read access to Balance (and Subscriptions) in Stripe.` : f.nextStep })
  }
  const b = bal.data
  if (b.object !== 'balance' || typeof b.livemode !== 'boolean') return result('stripe', biz.key, ctx, { status: 'offline', headline: 'Unexpected response from Stripe', details: [], sourceAt: null, link: dash(keyMode), nextStep: 'Refresh. Nothing is shown until Stripe returns a balance.' })
  const mode = b.livemode ? 'live' : 'test'
  if (mode !== keyMode) return result('stripe', biz.key, ctx, { status: 'invalid', headline: 'Mode mismatch', details: [`Key prefix says ${keyMode}, Stripe reported ${mode}. The balance is not shown.`], sourceAt: null, link: dash(mode), nextStep: 'Check the key; this should not happen with a genuine Stripe key.' })
  const accountId = acct.ok && acct.data.object === 'account' && /^acct_[A-Za-z0-9]{1,60}$/.test(acct.data.id) ? acct.data.id : null
  if (accountId && cfg.account && accountId !== cfg.account) return result('stripe', biz.key, ctx, { status: 'invalid', headline: 'Account mismatch', details: [`Mapped ${cfg.account}, Stripe answered for a different account. The balance is not shown.`], sourceAt: null, link: dash(mode), nextStep: 'Check the account id in the mapping.' })
  const available = merge(b.available)
  const pending = merge(b.pending)
  const active = subs.ok && Array.isArray(subs.data.data) ? { count: subs.data.data.length, more: !!subs.data.has_more } : null
  const money = available.length ? available.map((a) => formatMinor(a.minor, a.currency)).join(' + ') : 'no balance'
  return result('stripe', biz.key, ctx, {
    status: subs.ok ? 'ok' : 'attention',
    headline: `${mode === 'live' ? 'Live' : 'Test'} · ${money} available${active ? ` · ${active.count}${active.more ? '+' : ''} active subscription${active.count === 1 && !active.more ? '' : 's'}` : ''}`,
    details: [
      `Mode: ${mode} (reported by Stripe)`,
      ...available.map((a) => `Available ${a.currency.toUpperCase()}: ${formatMinor(a.minor, a.currency)}`),
      ...pending.map((a) => `Pending ${a.currency.toUpperCase()}: ${formatMinor(a.minor, a.currency)}`),
      active ? `Active subscriptions: ${active.count}${active.more ? '+ (first page of 100)' : ''}` : 'Active subscriptions: not readable with this key',
      accountId ? `Stripe account ${accountId} (verified by Stripe)` : 'Stripe account identity not verified: this balance is shown here but never added to a total.',
    ],
    // Balance is a point-in-time read: its source time is when it was read.
    sourceAt: ctx.now().toISOString(),
    link: dash(mode),
    nextStep: !subs.ok ? `Give ${cred.name} read access to Subscriptions to count active subscriptions.`
      : mode === 'test' ? 'Test mode: these figures are not revenue and are never totalled. Map a live restricted key for real balances.'
        : !accountId ? `Give ${cred.name} read access to Account details so Stripe can confirm which account this is; until then it is not totalled.` : null,
    stripe: { mode, accountId, available, pending, activeSubscriptions: active },
  })
}
