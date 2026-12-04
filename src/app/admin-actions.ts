'use server'
import { and, eq, inArray } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/db'
import * as s from '@/db/schema'
import { adminId, forgetRole, NotAdminError } from '@/server/session'
import { invitePerson, revokeInvite, setClientAccess, setPersonRole } from '@/server/admin'
import { normalizeClientAccess, type ClientAccess, type Role } from '@/lib/roles'

type Res = { ok: boolean; message: string }

async function admin(what: string): Promise<{ me: string | null } | Res> {
  try { return { me: await adminId(what) } } catch (e) {
    if (e instanceof NotAdminError) return { ok: false, message: e.message }
    throw e
  }
}

/** Clean submitted grants and keep only businesses that exist and were accepted. */
async function checkAccess(input: unknown): Promise<ClientAccess | Res> {
  const access = normalizeClientAccess(input)
  if (!access.businesses.length) return { ok: false, message: 'Pick at least one business.' }
  const found = await db.select({ id: s.businesses.id }).from(s.businesses).where(and(inArray(s.businesses.id, access.businesses), eq(s.businesses.review, 'accepted')))
  const ok = new Set(found.map((b) => b.id))
  const businesses = access.businesses.filter((id) => ok.has(id))
  if (businesses.length !== access.businesses.length) return { ok: false, message: 'One of those businesses no longer exists. Reload and try again.' }
  return { businesses, sections: access.sections }
}

const isRes = (x: unknown): x is Res => !!x && typeof x === 'object' && 'ok' in x

/** Change someone's role between admin and member. Admins only, and never your own (so you can't lock yourself out). */
export async function setPersonRoleAction(userId: string, role: Role): Promise<Res> {
  const a = await admin('change roles')
  if (isRes(a)) return a
  if (role !== 'admin' && role !== 'member') return { ok: false, message: 'Unknown role.' }
  if (userId === a.me) return { ok: false, message: 'You can’t change your own role. Ask another admin.' }
  await setPersonRole(userId, role)
  forgetRole(userId)
  return { ok: true, message: role === 'admin' ? 'Now an admin.' : 'Now a member.' }
}

/** Make someone a client, or change what a client can see. Replaces their grants. */
export async function setClientAccessAction(userId: string, input: unknown): Promise<Res> {
  const a = await admin('change client access')
  if (isRes(a)) return a
  if (userId === a.me) return { ok: false, message: 'You can’t make yourself a client. Ask another admin.' }
  const access = await checkAccess(input)
  if (isRes(access)) return access
  await setClientAccess(userId, access)
  forgetRole(userId)
  return { ok: true, message: `Can see ${access.businesses.length === 1 ? '1 business' : `${access.businesses.length} businesses`}.` }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Email an invitation. Members get the app; clients get only the businesses and sections picked here. */
export async function invitePersonAction(email: string, role: Role, input?: unknown): Promise<Res> {
  const a = await admin('invite people')
  if (isRes(a)) return a
  const address = String(email ?? '').trim().toLowerCase()
  if (!EMAIL.test(address) || address.length > 254) return { ok: false, message: 'Enter a valid email address.' }
  if (role !== 'admin' && role !== 'member' && role !== 'client') return { ok: false, message: 'Unknown role.' }
  let access: ClientAccess | null = null
  if (role === 'client') {
    const checked = await checkAccess(input)
    if (isRes(checked)) return checked
    access = checked
  }
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? 'http'
  try {
    await invitePerson(address, role, access, `${proto}://${host}`)
  } catch (e) {
    const err = e as { errors?: { code?: string; longMessage?: string; message?: string }[] }
    const first = err.errors?.[0]
    if (first?.code === 'duplicate_record' || /already/i.test(first?.message ?? '')) return { ok: false, message: 'That email already has an account or a pending invitation. Change their access under People instead.' }
    console.error('Could not create the invitation:', e)
    return { ok: false, message: first?.longMessage ?? first?.message ?? 'Clerk refused the invitation.' }
  }
  return { ok: true, message: `Invitation sent to ${address}.` }
}

export async function revokeInviteAction(id: string): Promise<Res> {
  const a = await admin('revoke invitations')
  if (isRes(a)) return a
  if (typeof id !== 'string' || !id.startsWith('inv_')) return { ok: false, message: 'Unknown invitation.' }
  await revokeInvite(id)
  return { ok: true, message: 'Invitation revoked.' }
}
