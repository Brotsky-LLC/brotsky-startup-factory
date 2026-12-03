import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { db } from '@/db'
import { businesses } from '@/db/schema'
import { BusinessWorkspace } from '@/views/business'

export async function generateMetadata({ params }: PageProps<'/businesses/[id]'>) {
  const { id } = await params
  const [b] = await db.select({ name: businesses.name }).from(businesses).where(eq(businesses.id, id))
  return { title: `${b?.name ?? 'Business'} · Startup Factory` }
}

export default async function Page({ params }: PageProps<'/businesses/[id]'>) {
  const { id } = await params
  const [b] = await db.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, id))
  if (!b) notFound()
  return <BusinessWorkspace key={id} />
}
