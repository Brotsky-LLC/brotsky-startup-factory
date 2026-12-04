'use server'
import { adminId, NotAdminError } from '@/server/session'
import { setPersonRole } from '@/server/admin'
import type { Role } from '@/lib/roles'

/** Change someone's role from the admin page. Admins only, and never your own (so you can't lock yourself out). */
export async function setPersonRoleAction(userId: string, role: Role): Promise<{ ok: boolean; message: string }> {
  let me: string | null
  try { me = await adminId('change roles') } catch (e) {
    if (e instanceof NotAdminError) return { ok: false, message: e.message }
    throw e
  }
  if (role !== 'admin' && role !== 'member') return { ok: false, message: 'Unknown role.' }
  if (userId === me) return { ok: false, message: 'You can’t change your own role. Ask another admin.' }
  await setPersonRole(userId, role)
  return { ok: true, message: role === 'admin' ? 'Now an admin.' : 'Now a member.' }
}
