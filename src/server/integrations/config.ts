import 'server-only'
import { z } from 'zod'
import type { ProviderId } from './types'

/**
 * Server-side configuration for the read-only portfolio integrations.
 *
 * - The project mapping comes from SF_PORTFOLIO_INTEGRATIONS (JSON). Nothing is discovered: a
 *   business only sees the repositories, projects, accounts and brands listed for it here.
 * - Credentials come from environment variables. Each provider has a default variable; a mapping may
 *   name another one with `credential`, so a business (or an external organization) can use its own
 *   narrowly scoped key. Only variables named SF_* can be referenced, so a mapping can never read
 *   DATABASE_URL, CLERK_SECRET_KEY or any other secret of this app.
 * - Values never leave the server, are never logged, and are never part of a result.
 */

export const CONFIG_ENV = 'SF_PORTFOLIO_INTEGRATIONS'

export const DEFAULT_CREDENTIAL: Record<ProviderId, string> = {
  github: 'SF_GITHUB_TOKEN',
  vercel: 'SF_VERCEL_TOKEN',
  neon: 'SF_NEON_API_KEY',
  stripe: 'SF_STRIPE_KEY',
  mentionmoth: 'SF_MENTIONMOTH_TOKEN',
  blabadoo: 'SF_BLABADOO_API_KEY',
  prlane: 'SF_PRLANE_TOKEN',
}

const credentialName = z.string().regex(/^SF_[A-Z0-9_]{2,60}$/, 'credential must name an SF_* environment variable')
const httpsUrl = z.string().url().refine((u) => u.startsWith('https://'), 'must be an https URL')
const slug = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/, 'use the TaskVoice alias or slug')
const validTimeZone = (tz: string) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true } catch { return false } }
const repo = z.string().regex(/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/, 'use owner/name')

const schema = z.object({
  /** The operating company. Every other organization is external and kept out of its totals. */
  operatingCompany: z.string().trim().min(1).max(120).optional(),
  businesses: z.array(z.object({
    key: z.string().regex(/^[a-z0-9][a-z0-9-]{0,40}$/, 'use lower-case letters, digits and dashes'),
    name: z.string().trim().min(1).max(80),
    /** Startup Factory business id, to show its mark and link. */
    businessId: z.string().max(80).optional(),
    /** Legal owner. Defaults to the operating company. */
    organization: z.string().trim().min(1).max(120).optional(),
    github: z.object({ repos: z.array(repo).min(1).max(10), credential: credentialName.optional() }).strict().optional(),
    vercel: z.object({
      projects: z.array(z.object({ project: z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/), teamId: z.string().regex(/^team_[A-Za-z0-9]{1,60}$/).optional() }).strict()).min(1).max(5),
      credential: credentialName.optional(),
    }).strict().optional(),
    neon: z.object({ projects: z.array(z.string().regex(/^[a-z0-9-]{1,60}$/)).min(1).max(5), credential: credentialName.optional() }).strict().optional(),
    stripe: z.object({
      /** Connected account to read with Stripe-Account. Omit to read the key's own account. */
      account: z.string().regex(/^acct_[A-Za-z0-9]{1,60}$/).optional(),
      credential: credentialName.optional(),
    }).strict().optional(),
    mentionmoth: z.object({ projects: z.array(z.string().regex(/^prj_[A-Za-z0-9]{8}$/)).min(1).max(5), endpoint: httpsUrl.optional(), credential: credentialName.optional() }).strict().optional(),
    blabadoo: z.object({ brands: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,180}$/)).min(1).max(3), baseUrl: httpsUrl.optional(), credential: credentialName.optional() }).strict().optional(),
    /** One TaskVoice (PRLane) workspace per business: https://www.taskvoice.com/api/orgs/{org}/workspaces/{workspace}/mcp */
    prlane: z.object({
      org: slug,
      workspace: slug,
      /** IANA zone for the provider's day boundaries. Defaults to UTC. */
      timeZone: z.string().max(100).refine(validTimeZone, 'must be an IANA time zone').optional(),
      /** Optional verified TaskVoice repository ids to narrow the read (at most 25). */
      repositoryIds: z.array(z.string().min(1).max(200)).max(25).optional(),
      credential: credentialName.optional(),
    }).strict().optional(),
  }).strict()).max(25),
}).strict()

export type IntegrationsConfig = z.infer<typeof schema>
export type BusinessConfig = IntegrationsConfig['businesses'][number]

export function readConfig(env: Record<string, string | undefined> = process.env): { config: IntegrationsConfig | null; errors: string[] } {
  const raw = env[CONFIG_ENV]
  if (!raw || !raw.trim()) return { config: null, errors: [] }
  let json: unknown
  try { json = JSON.parse(raw) } catch { return { config: null, errors: [`${CONFIG_ENV} is not valid JSON.`] } }
  const parsed = schema.safeParse(json)
  if (!parsed.success) {
    // Report paths and messages only, never the offending values.
    return { config: null, errors: parsed.error.issues.slice(0, 5).map((i) => `${CONFIG_ENV} ${i.path.join('.') || '(root)'}: ${i.message}`) }
  }
  const keys = new Set<string>()
  const workspaces = new Set<string>()
  const stripeAccounts = new Set<string>()
  for (const b of parsed.data.businesses) {
    if (keys.has(b.key)) return { config: null, errors: [`${CONFIG_ENV}: business key "${b.key}" is used twice.`] }
    keys.add(b.key)
    if (b.stripe) {
      const acct = `${b.stripe.credential ?? DEFAULT_CREDENTIAL.stripe}/${b.stripe.account ?? 'own'}`
      if (stripeAccounts.has(acct)) return { config: null, errors: [`${CONFIG_ENV}: the same Stripe account is mapped to more than one business, which would count its balance twice.`] }
      stripeAccounts.add(acct)
    }
    if (b.prlane) {
      const ws = `${b.prlane.org.toLowerCase()}/${b.prlane.workspace.toLowerCase()}`
      if (workspaces.has(ws)) return { config: null, errors: [`${CONFIG_ENV}: PRLane workspace ${ws} is mapped to more than one business. Map one workspace to one business.`] }
      workspaces.add(ws)
    }
  }
  return { config: parsed.data, errors: [] }
}

/** Reads a credential by its SF_* name. Returns null when it is not set. */
export function credential(provider: ProviderId, override: string | undefined, env: Record<string, string | undefined> = process.env): { name: string; value: string | null } {
  const name = override ?? DEFAULT_CREDENTIAL[provider]
  if (!/^SF_[A-Z0-9_]{2,60}$/.test(name)) return { name, value: null }
  const value = env[name]?.trim()
  return { name, value: value ? value : null }
}
