import { and, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { db } from '@/db'
import { businesses, entities } from '@/db/schema'
import { BusinessWorkspace } from '@/views/business'
import { requireFounderPage } from '@/server/session'

async function workspaceName(id: string) {
  const [business] = await db.select({ name: businesses.name }).from(businesses).where(and(eq(businesses.id, id), eq(businesses.review, 'accepted')))
  if (business) return business.name
  const [entity] = await db.select({ name: entities.name }).from(entities).where(and(eq(entities.id, id), eq(entities.kind, 'external'), eq(entities.review, 'accepted')))
  return entity?.name
}

export async function generateMetadata({ params }: PageProps<'/businesses/[id]'>) {
  await requireFounderPage()
  const name = await workspaceName((await params).id)
  return { title: `${name ?? 'Business'} · Startup Factory` }
}

export default async function Page({ params }: PageProps<'/businesses/[id]'>) {
  await requireFounderPage()
  const { id } = await params
  if (!(await workspaceName(id))) notFound()
  return <BusinessWorkspace key={id} />
}
