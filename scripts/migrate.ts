/**
 * Applies migrations and brings the system reference data up to date.
 * It never adds company data: a fresh database opens on onboarding.
 */
import { connect, ensureReference, runMigrations } from './db-lib'

async function main() {
  const { client, db } = connect()
  try {
    // The dedicated single-connection client holds this lock until it closes.
    await client`select pg_advisory_lock(hashtext('startup-factory:migrations'))`
    await runMigrations(db)
    await ensureReference(db)
    console.log('Migrations applied. Reference data (tool catalogue, stages, templates) is up to date.')
  } finally {
    await client.end()
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
