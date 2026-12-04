/**
 * Admin, member and client roles. Pure, so it is safe to import anywhere and easy to test.
 *
 * - Admins can do everything.
 * - Members can work in the app but cannot change settings and guardrails, connect AI clients,
 *   decide approvals or review AI-created records, and do not see "Prompt this spot".
 * - Clients see only the client portal: the businesses an admin granted them, and only the sections
 *   granted. They can't open any other page, call any server action, or use the MCP endpoint.
 *
 * Who is an admin:
 * - A Clerk user whose public metadata has `"role": "admin"` (set it in the Clerk dashboard).
 * - A user whose Clerk user ID or verified email is listed in FACTORY_ADMINS (comma-separated).
 * - When FACTORY_ADMINS is unset, every signed-in user is an admin unless their public metadata has
 *   `"role": "member"` or `"role": "client"`. That keeps a one-person factory working; set
 *   FACTORY_ADMINS before inviting anyone.
 *
 * Who is a client: a user whose public metadata has `"role": "client"`, set by an admin invite or on
 * the Admin page. Their grants live next to it, under `clientAccess` (see clientAccessOf).
 */
export type Role = 'admin' | 'member' | 'client'
export type StaffRole = Exclude<Role, 'client'>

export type RoleUser = { id: string; publicMetadata?: Record<string, unknown> | null; verifiedEmails: string[] }

export function parseAdmins(raw: string | undefined): string[] | null {
  const list = (raw ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  return list.length ? list : null
}

export function roleOf(user: RoleUser, admins: string[] | null): Role {
  const meta = user.publicMetadata?.role
  // Client first: a client is never promoted by FACTORY_ADMINS or by the "unset means admin" default.
  if (meta === 'client') return 'client'
  if (meta === 'admin') return 'admin'
  if (meta === 'member') return 'member'
  if (!admins) return 'admin'
  if (admins.includes(user.id.toLowerCase())) return 'admin'
  return user.verifiedEmails.some((e) => admins.includes(e.toLowerCase())) ? 'admin' : 'member'
}

/** What a client can be shown about each granted business. Overview is always included. */
export const CLIENT_SECTIONS = [
  { id: 'overview', label: 'Overview', desc: 'Stage, description, objectives, next action and risks' },
  { id: 'metrics', label: 'Numbers', desc: 'Revenue, customers, operating cost and budget' },
  { id: 'projects', label: 'Projects', desc: 'Projects and their status' },
  { id: 'experiments', label: 'Experiments', desc: 'Growth experiments and results' },
  { id: 'knowledge', label: 'Knowledge', desc: 'Documents recorded for the business' },
  { id: 'activity', label: 'Activity', desc: 'Recent activity on the business' },
] as const
export type ClientSection = (typeof CLIENT_SECTIONS)[number]['id']
export const DEFAULT_CLIENT_SECTIONS: ClientSection[] = ['overview', 'projects']

export type ClientAccess = { businesses: string[]; sections: ClientSection[] }

const SECTION_IDS = new Set<string>(CLIENT_SECTIONS.map((s) => s.id))
const isId = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120

/**
 * A client's grants, read from Clerk public metadata and cleaned. Anything malformed grants nothing,
 * so a bad edit in the Clerk dashboard fails closed.
 */
export function clientAccessOf(publicMetadata: Record<string, unknown> | null | undefined): ClientAccess {
  const raw = publicMetadata?.clientAccess
  if (!raw || typeof raw !== 'object') return { businesses: [], sections: [] }
  const r = raw as { businesses?: unknown; sections?: unknown }
  const businesses = Array.isArray(r.businesses) ? [...new Set(r.businesses.filter(isId))].slice(0, 50) : []
  const sections = Array.isArray(r.sections) ? [...new Set(r.sections.filter((s): s is ClientSection => typeof s === 'string' && SECTION_IDS.has(s)))] : []
  if (businesses.length && !sections.includes('overview')) sections.unshift('overview')
  return { businesses, sections }
}

/** Cleans grants an admin submitted. Same rules as clientAccessOf. */
export const normalizeClientAccess = (input: unknown): ClientAccess => clientAccessOf({ clientAccess: input })
