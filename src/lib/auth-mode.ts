/**
 * How the app is protected. Shared by the proxy and the server, and safe to import anywhere.
 *
 * - "clerk": Clerk protects every page, server action and API route except the MCP endpoint, which
 *   checks its own per-client tokens. Needs NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY.
 * - "off": FACTORY_AUTH=off, for a local machine only. Ignored on Vercel.
 * - "unconfigured": no Clerk keys. Everything but the MCP endpoint answers 503, so a missing key
 *   never leaves the app open.
 */
export type AuthMode = 'clerk' | 'off' | 'unconfigured'

export function authMode(): AuthMode {
  if (process.env.FACTORY_AUTH === 'off' && !process.env.VERCEL) return 'off'
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY) return 'clerk'
  return 'unconfigured'
}
