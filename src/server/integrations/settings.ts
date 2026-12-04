import 'server-only'
import { db, schema } from '@/db'

/** The company name set during onboarding, used as the default operating company. */
export async function operatingCompanyName(): Promise<string | null> {
  try {
    const [row] = await db.select({ name: schema.settings.companyName }).from(schema.settings).limit(1)
    return row?.name ?? null
  } catch {
    return null
  }
}
