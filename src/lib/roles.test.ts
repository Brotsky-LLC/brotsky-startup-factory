import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAdmins, roleOf } from './roles'

const u = (o: Partial<Parameters<typeof roleOf>[0]> = {}) => ({ id: 'user_abc', verifiedEmails: ['me@example.com'], ...o })

test('without FACTORY_ADMINS everyone is an admin unless marked member', () => {
  assert.equal(roleOf(u(), null), 'admin')
  assert.equal(roleOf(u({ publicMetadata: { role: 'member' } }), null), 'member')
})

test('FACTORY_ADMINS matches verified email or user ID, case-insensitively', () => {
  const admins = parseAdmins(' Me@Example.com , user_XYZ ')
  assert.deepEqual(admins, ['me@example.com', 'user_xyz'])
  assert.equal(roleOf(u(), admins), 'admin')
  assert.equal(roleOf(u({ id: 'user_xyz', verifiedEmails: [] }), admins), 'admin')
  assert.equal(roleOf(u({ verifiedEmails: ['other@example.com'] }), admins), 'member')
})

test('public metadata role wins over the list', () => {
  const admins = parseAdmins('someone@example.com')
  assert.equal(roleOf(u({ verifiedEmails: ['x@example.com'], publicMetadata: { role: 'admin' } }), admins), 'admin')
  assert.equal(roleOf(u({ publicMetadata: { role: 'member' } }), parseAdmins('me@example.com')), 'member')
})

test('an empty FACTORY_ADMINS counts as unset', () => {
  assert.equal(parseAdmins(''), null)
  assert.equal(parseAdmins(' , '), null)
})
