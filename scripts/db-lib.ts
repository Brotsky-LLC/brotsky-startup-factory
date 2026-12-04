/** Shared by the database scripts: schema reset, migrations and the reference data. */
import { sql as dsql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import * as schema from '../src/db/schema'
import { referenceRows } from '../src/db/reference'

export function connect() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.')
  const client = postgres(url, { max: 1, onnotice: () => {} })
  return { client, db: drizzle(client, { schema, casing: 'snake_case' }) }
}
export type Db = ReturnType<typeof connect>['db']

/** Drops every table (the audit log included). */
export async function dropAll(client: postgres.Sql) {
  await client.unsafe('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;')
}

export async function runMigrations(db: Db) {
  await migrate(db, { migrationsFolder: './drizzle' })
  // Live updates: put the change-feed trigger on any table a migration added (drizzle/0013).
  await db.execute(dsql`select bsf_watch_tables()`)
}

/**
 * Brings the reference data up to date. Catalogues the code owns (MCP tools, data domains,
 * reference lists) are replaced; templates are only added when missing, so the founder's
 * adoptions and edits survive.
 */
export async function ensureReference(db: Db) {
  const r = referenceRows()
  await db.transaction(async (tx) => {
    await tx.insert(schema.settings).values({ id: 1 }).onConflictDoNothing()
    await tx.delete(schema.factoryTools)
    await tx.insert(schema.factoryTools).values(r.factoryTools)
    await tx.delete(schema.dataDomains)
    await tx.insert(schema.dataDomains).values(r.dataDomains)
    for (const row of r.referenceData) await tx.insert(schema.referenceData).values(row).onConflictDoUpdate({ target: schema.referenceData.key, set: { value: row.value, note: row.note } })
    await tx.insert(schema.stageConfigs).values(r.stageConfigs).onConflictDoNothing()
    await tx.insert(schema.workflowTemplates).values(r.workflowTemplates).onConflictDoNothing()
    // Client descriptions are code-owned and refreshed; the founder's switches, fee, last call and the
    // name they gave "Other" are kept.
    for (const c of r.aiClients) await tx.insert(schema.aiClients).values(c).onConflictDoUpdate({
      target: schema.aiClients.id,
      set: { sortOrder: c.sortOrder, mark: c.mark, job: c.job, scheduler: c.scheduler, trigger: c.trigger, connect: c.connect, schedule: c.schedule, defaultScope: c.defaultScope, caveat: c.caveat, ...(c.id === 'other' ? {} : { name: c.name }) },
    })
    await tx.insert(schema.agents).values(r.agents).onConflictDoNothing()
    await tx.insert(schema.routines).values(r.routines).onConflictDoNothing()
    await tx.insert(schema.playbooks).values(r.playbooks).onConflictDoNothing()
    await tx.insert(schema.policies).values(r.policies).onConflictDoNothing()
    await tx.insert(schema.integrations).values(r.integrations).onConflictDoNothing()
    await tx.insert(schema.mcpServers).values(r.mcpServers).onConflictDoNothing()
  })
}

export async function countBusinesses(db: Db) {
  const [{ count }] = await db.select({ count: dsql<number>`count(*)::int` }).from(schema.businesses)
  return count
}
