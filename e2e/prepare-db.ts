/**
 * Run by playwright.config.ts before it starts the app: creates the e2e database when missing, then
 * loads the demo company into it (dropping everything first). It runs before `next dev`, so the
 * server never holds connections to tables that are about to be dropped.
 */
import { execFileSync } from 'node:child_process'
import postgres from 'postgres'

async function main() {
  const target = process.env.DATABASE_URL
  if (!target) throw new Error('DATABASE_URL is not set.')
  const url = new URL(target)
  const name = decodeURIComponent(url.pathname.slice(1))
  if (!/^\w*e2e\w*$/i.test(name)) throw new Error(`Refusing to reset "${name}": the e2e database name must contain "e2e".`)
  const admin = new URL(url)
  admin.pathname = '/postgres'
  const sql = postgres(admin.toString(), { max: 1, onnotice: () => {} })
  try {
    const [row] = await sql`select 1 from pg_database where datname = ${name}`
    if (!row) await sql.unsafe(`create database "${name}"`)
  } finally {
    await sql.end()
  }
  execFileSync('npx', ['tsx', 'scripts/seed.ts', '--demo'], { stdio: 'inherit' })
}
main().catch((e) => { console.error(e); process.exit(1) })
