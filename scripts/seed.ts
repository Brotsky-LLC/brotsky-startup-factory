/**
 * Destructive database commands. Both drop every table, the audit log included.
 *   npm run db:reset        empty live factory: schema + reference data, opens on onboarding
 *   npm run db:seed:demo    the prototype's sample company, labeled DEMO, with the Leakwatch walkthrough
 */
import * as schema from '../src/db/schema'
import { seedRows } from '../src/db/seed-data'
import { connect, dropAll, ensureReference, runMigrations } from './db-lib'

async function main() {
  const demo = process.argv.includes('--demo')
  const { client, db } = connect()
  console.log(`Resetting: dropping all tables (the audit log included) and re-running migrations${demo ? ', then loading DEMO data' : ''}.`)
  await dropAll(client)
  await runMigrations(db)
  await ensureReference(db)

  if (demo) {
    const r = seedRows()
    await db.transaction(async (tx) => {
      // Demo versions of the templates replace the empty ones.
      for (const t of [schema.agents, schema.routines, schema.playbooks, schema.policies, schema.integrations, schema.mcpServers, schema.aiClients]) await tx.delete(t)
      await tx.insert(schema.aiClients).values(r.aiClients)
      await tx.insert(schema.agents).values(r.agents)
      await tx.insert(schema.routines).values(r.routines)
      await tx.insert(schema.playbooks).values(r.playbooks)
      await tx.insert(schema.policies).values(r.policies)
      await tx.insert(schema.integrations).values(r.integrations)
      await tx.insert(schema.mcpServers).values(r.mcpServers)
      await tx.insert(schema.businesses).values(r.businesses)
      await tx.insert(schema.entities).values(r.entities)
      await tx.insert(schema.relationships).values(r.relationships)
      await tx.insert(schema.opportunities).values(r.opportunities)
      await tx.insert(schema.weeklyArchive).values(r.weeklyArchive)
      await tx.insert(schema.approvals).values(r.approvals)
      await tx.insert(schema.experiments).values(r.experiments)
      await tx.insert(schema.knowledge).values(r.knowledge)
      for (const a of r.activity) await tx.insert(schema.activity).values(a)
      for (const a of r.auditLog) await tx.insert(schema.auditLog).values(a)
      for (const n of r.notes) await tx.insert(schema.notes).values(n)
      await tx.insert(schema.remediations).values(r.remediations)
      await tx.insert(schema.sharedCosts).values(r.sharedCosts)
      await tx.insert(schema.history).values(r.history)
      for (const row of r.referenceData) await tx.insert(schema.referenceData).values(row).onConflictDoUpdate({ target: schema.referenceData.key, set: { value: row.value, note: row.note } })
      await tx.update(schema.settings).set({ mode: 'demo', companyName: 'Demo Holdings, LLC', founderName: 'Demo Founder', onboardingStep: 99, onboardedAt: new Date(), portfolioBudget: null })
    })
    console.log(`DEMO data loaded: ${r.businesses.length} sample businesses. Everything is labeled as demo. Run npm run db:reset to go back to an empty live factory.`)
  } else {
    console.log('Empty live factory ready. Open the app to start onboarding.')
  }
  await client.end()
}
main().catch((e) => { console.error(e); process.exit(1) })
