import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clientAccessOf, normalizeClientAccess, parseAdmins, roleOf } from './roles'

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

test('a client stays a client whatever FACTORY_ADMINS says', () => {
  const meta = { role: 'client', clientAccess: { businesses: ['acme'], sections: ['projects'] } }
  assert.equal(roleOf(u({ publicMetadata: meta }), null), 'client')
  assert.equal(roleOf(u({ publicMetadata: meta }), parseAdmins('me@example.com')), 'client')
  assert.equal(roleOf(u({ publicMetadata: meta }), parseAdmins('user_abc')), 'client')
})

test('client grants are cleaned and fail closed', () => {
  assert.deepEqual(clientAccessOf(undefined), { businesses: [], sections: [] })
  assert.deepEqual(clientAccessOf({ clientAccess: 'everything' }), { businesses: [], sections: [] })
  assert.deepEqual(clientAccessOf({ clientAccess: { businesses: 'acme', sections: ['metrics'] } }), { businesses: [], sections: ['metrics'] })
  // Unknown sections are dropped, duplicates removed, and overview is always included.
  assert.deepEqual(
    clientAccessOf({ clientAccess: { businesses: ['acme', 'acme', 7, ''], sections: ['projects', 'settings', 'approvals', 'projects'] } }),
    { businesses: ['acme'], sections: ['overview', 'projects'] },
  )
  assert.deepEqual(normalizeClientAccess({ businesses: ['a', 'b'], sections: ['overview', 'activity'] }), { businesses: ['a', 'b'], sections: ['overview', 'activity'] })
})
