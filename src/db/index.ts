import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

function connect() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and start Postgres (docker compose up -d db).')
  // Reuse one pool across hot reloads in development.
  const g = globalThis as unknown as { __bsfSql?: ReturnType<typeof postgres> }
  const sql = g.__bsfSql ?? postgres(url, { max: 10, onnotice: () => {} })
  if (process.env.NODE_ENV !== 'production') g.__bsfSql = sql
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
