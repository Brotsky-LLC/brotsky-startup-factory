/**
 * Shapes shared by the read-only portfolio integration adapters and the Integrations page.
 *
 * Type-only: the browser imports these types, never the adapters. Nothing here carries a credential.
 */

export const PROVIDERS = ['prlane', 'mentionmoth', 'blabadoo', 'stripe', 'neon', 'vercel', 'github'] as const
export type ProviderId = (typeof PROVIDERS)[number]

/**
 * - ok: the upstream answered and nothing needs attention.
 * - attention: the upstream answered and something needs a look (failing checks, failed deploy, failed posts...).
 * - offline: the upstream did not answer in time, refused the connection or returned a server error.
 * - credential: no credential is configured, or the provider rejected it or lacks a needed scope.
 * - unavailable: the provider answered but declined to produce the figures (scope denied, tool missing,
 *   scope too large). Not a zero.
 * - unsupported: the upstream endpoint is not enabled or no verified read contract exists.
 * - unmapped: no business is mapped to this provider yet.
 * - invalid: the mapping itself is wrong (bad id, out of the credential's scope, not found).
 */
export type IntegrationStatus = 'ok' | 'attention' | 'offline' | 'unavailable' | 'credential' | 'unsupported' | 'unmapped' | 'invalid'

export interface MoneyAmount {
  /** ISO 4217, lower case as the provider returns it. */
  currency: string
  /** Integer amount in the currency's minor unit, exactly as reported. */
  minor: number
}

export interface StripeBalance {
  mode: 'live' | 'test'
  /**
   * The account id Stripe returned from GET /v1/account for this key (and Stripe-Account), or null when
   * it could not be verified. Only verified ids that appear once across the portfolio are totalled.
   */
  accountId: string | null
  available: MoneyAmount[]
  pending: MoneyAmount[]
  /** Active subscriptions; `more` when the bounded page did not reach the end. */
  activeSubscriptions: { count: number; more: boolean } | null
}

export interface IntegrationResult {
  provider: ProviderId
  /** Key of the business in the integrations configuration, or null for a provider-level row. */
  businessKey: string | null
  status: IntegrationStatus
  /** One short line: the summary metric. */
  headline: string
  /** Further facts, shown in the detail sheet. */
  details: string[]
  /** When the upstream says the data last changed (deploy time, last push, last observed answer...). */
  sourceAt: string | null
  /** When Startup Factory asked. */
  checkedAt: string
  /** Link to the provider (dashboard, repository, project...). Never carries a credential. */
  link: string | null
  /** What to do next when the status is not ok. */
  nextStep: string | null
  /** Stripe only: verified balance, currency and mode. */
  stripe?: StripeBalance
}

export interface IntegrationBusiness {
  key: string
  name: string
  /** Startup Factory business id, when the mapping links one. */
  businessId: string | null
  /** Legal owner, e.g. "Brotsky, LLC" or an external organization. */
  organization: string
  /** True for organizations other than the operating company. Their money is never totalled with it. */
  external: boolean
}

export interface CurrencyTotal { currency: string; available: number; pending: number; accounts: number }

export interface IntegrationsOverview {
  /** False when no project mapping is configured at all. */
  configured: boolean
  /** Problems reading the configuration itself (never includes values). */
  configErrors: string[]
  operatingCompany: string
  businesses: IntegrationBusiness[]
  results: IntegrationResult[]
  /** Which providers have a default credential configured (names only, never values). */
  credentials: Record<ProviderId, boolean>
  /**
   * Verified live-mode Stripe balances. `operating` totals only the operating company's accounts; each
   * external organization is reported on its own. Test mode is never totalled.
   */
  billing: {
    operating: CurrencyTotal[]
    external: { organization: string; totals: CurrencyTotal[] }[]
    testAccounts: number
    /** Live balances shown on their own rows but left out of every total, and why. */
    untotalled: { businessKey: string; reason: 'unverified_identity' | 'duplicate_account' }[]
  }
  generatedAt: string
  /** Seconds the overview is served from cache before providers are asked again. */
  cacheSeconds: number
}
