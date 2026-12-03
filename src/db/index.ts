import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

function connect() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and start Postgres (docker compose up -d db).')
  // One pool per process, reused across hot reloads in development and across requests on Vercel
  // (Fluid compute keeps instances warm). On Vercel the pool stays small, idle connections close
  // quickly, and prepared statements are off so Neon's pooled (PgBouncer) connection string works.
  const serverless = Boolean(process.env.VERCEL)
  const g = globalThis as unknown as { __bsfSql?: ReturnType<typeof postgres> }
  const sql = g.__bsfSql ?? postgres(url, serverless ? { max: 3, idle_timeout: 20, prepare: false, onnotice: () => {} } : { max: 10, onnotice: () => {} })
  g.__bsfSql = sql
  return drizzle(sql, { schema, casing: 'snake_case' })
}

type Drizzle = ReturnType<typeof connect>
let instance: Drizzle | undefined

/** Connects on first use, so `next build` can load server modules without a database. */
export const db = new Proxy({} as Drizzle, {
  get(_t, prop) {
    instance ??= connect()
    const v = Reflect.get(instance, prop, instance)
    return typeof v === 'function' ? v.bind(instance) : v
  },
})
export type DB = Drizzle
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0]
export { schema }
