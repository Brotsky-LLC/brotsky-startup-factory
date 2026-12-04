/**
 * Admin and member roles. Pure, so it is safe to import anywhere and easy to test.
 *
 * - Admins can do everything.
 * - Members can work in the app but cannot change settings and guardrails, connect AI clients,
 *   decide approvals or review AI-created records, and do not see "Prompt this spot".
 *
 * Who is an admin:
 * - A Clerk user whose public metadata has `"role": "admin"` (set it in the Clerk dashboard).
 * - A user whose Clerk user ID or verified email is listed in FACTORY_ADMINS (comma-separated).
 * - When FACTORY_ADMINS is unset, every signed-in user is an admin unless their public metadata has
 *   `"role": "member"`. That keeps a one-person factory working; set FACTORY_ADMINS before inviting anyone.
 */
export type Role = 'admin' | 'member'

export type RoleUser = { id: string; publicMetadata?: Record<string, unknown> | null; verifiedEmails: string[] }

export function parseAdmins(raw: string | undefined): string[] | null {
  const list = (raw ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  return list.length ? list : null
}

export function roleOf(user: RoleUser, admins: string[] | null): Role {
  const meta = user.publicMetadata?.role
  if (meta === 'admin') return 'admin'
  if (meta === 'member') return 'member'
  if (!admins) return 'admin'
  if (admins.includes(user.id.toLowerCase())) return 'admin'
  return user.verifiedEmails.some((e) => admins.includes(e.toLowerCase())) ? 'admin' : 'member'
}
