import { and, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { db } from '@/db'
import { businesses, entities } from '@/db/schema'
import { BusinessWorkspace } from '@/views/business'
import { readBusinessGoal } from '@/server/business-goals'
import { requireFounderPage } from '@/server/session'

async function workspaceEntry(id: string) {
  const [business] = await db.select({ name: businesses.name, kind: businesses.kind }).from(businesses).where(and(eq(businesses.id, id), eq(businesses.review, 'accepted')))
  if (business) return business
  const [entity] = await db.select({ name: entities.name, kind: entities.kind }).from(entities).where(and(eq(entities.id, id), eq(entities.kind, 'external'), eq(entities.review, 'accepted')))
  return entity
}

export async function generateMetadata({ params }: PageProps<'/businesses/[id]'>) {
  await requireFounderPage()
  const entry = await workspaceEntry((await params).id)
  return { title: `${entry?.name ?? 'Business'} · Startup Factory` }
}

export default async function Page({ params }: PageProps<'/businesses/[id]'>) {
  await requireFounderPage()
  const { id } = await params
  const entry = await workspaceEntry(id)
  if (!entry) notFound()
  const goalData = ['owned', 'internal', 'managed'].includes(entry.kind) ? await readBusinessGoal(id) : null
  return <BusinessWorkspace key={id} goalData={goalData} renderedAt={new Date().toISOString()} />
}
