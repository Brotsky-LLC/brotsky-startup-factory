import postgres from 'postgres'

const url = process.env.E2E_DATABASE_URL ?? 'postgres://factory:factory@localhost:5432/factory_e2e'

/** Puts every demo approval back to pending, so each test starts from the same inbox. */
export async function resetApprovals() {
  const sql = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await sql`update approvals set status = 'pending', note = null where source = 'demo'`
  } finally {
    await sql.end()
  }
}
