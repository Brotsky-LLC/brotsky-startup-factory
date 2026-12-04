import 'server-only'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { buildPortal, type PortalBusiness } from '@/lib/portal'
import type { ClientAccess } from '@/lib/roles'

/**
 * The client portal's data: only the granted businesses, and every query is filtered to them in SQL,
 * so rows for other businesses are never read. buildPortal then keeps only the granted sections'
 * fields. Callers must pass grants from requireClientPage(), never from the browser.
 */
export async function loadPortal(access: ClientAccess): Promise<{ companyName: string | null; businesses: PortalBusiness[] }> {
  const ids = access.businesses
  const [settings] = await db.select({ companyName: s.settings.companyName }).from(s.settings).where(eq(s.settings.id, 1))
  if (!ids.length) return { companyName: settings?.companyName ?? null, businesses: [] }
  const has = (x: string) => access.sections.includes(x as never)
  const businesses = await db.select({
    id: s.businesses.id, name: s.businesses.name, tagline: s.businesses.tagline, description: s.businesses.description, url: s.businesses.url,
    stage: s.businesses.stage, health: s.businesses.health, stageSince: s.businesses.stageSince, objectives: s.businesses.objectives,
    nextAction: s.businesses.nextAction, risks: s.businesses.risks, revenueConnected: s.businesses.revenueConnected, mrr: s.businesses.mrr,
    customers: s.businesses.customers, budget: s.businesses.budget, costs: s.businesses.costs, costsBasis: s.businesses.costsBasis,
  }).from(s.businesses).where(and(inArray(s.businesses.id, ids), eq(s.businesses.review, 'accepted'))).orderBy(asc(s.businesses.sortOrder))
  const found = businesses.map((b) => b.id)
  const names = businesses.map((b) => b.name)
  const none = Promise.resolve([])
  const [projects, experiments, knowledge, activity] = await Promise.all([
    has('projects') && found.length ? db.select({
      id: s.portfolioProjects.id, businessId: s.portfolioProjects.businessId, name: s.portfolioProjects.name, description: s.portfolioProjects.description,
      status: s.portfolioProjects.status, nextAction: s.portfolioProjects.nextAction, url: s.portfolioProjects.url,
    }).from(s.portfolioProjects).where(inArray(s.portfolioProjects.businessId, found)).orderBy(asc(s.portfolioProjects.createdAt), asc(s.portfolioProjects.id)) : none,
    has('experiments') && found.length ? db.select({
      id: s.experiments.id, biz: s.experiments.biz, name: s.experiments.name, channel: s.experiments.channel, hypothesis: s.experiments.hypothesis,
      status: s.experiments.status, leads: s.experiments.leads, signups: s.experiments.signups, result: s.experiments.result, success: s.experiments.success,
    }).from(s.experiments).where(inArray(s.experiments.biz, found)).orderBy(desc(s.experiments.createdAt)) : none,
    has('knowledge') && found.length ? db.select({
      id: s.knowledge.id, biz: s.knowledge.biz, title: s.knowledge.title, type: s.knowledge.type, date: s.knowledge.date, summary: s.knowledge.summary, body: s.knowledge.body,
    }).from(s.knowledge).where(and(inArray(s.knowledge.biz, [...found, ...names]), eq(s.knowledge.review, 'accepted'))).orderBy(desc(s.knowledge.createdAt)) : none,
    has('activity') && found.length ? db.select({ id: s.activity.id, biz: s.activity.biz, time: s.activity.time, text: s.activity.text, kind: s.activity.kind })
      .from(s.activity).where(inArray(s.activity.biz, found)).orderBy(desc(s.activity.seq)).limit(40 * found.length) : none,
  ])
  return {
    companyName: settings?.companyName ?? null,
    businesses: buildPortal(access, { businesses: businesses as never, projects, experiments, knowledge, activity }),
  }
}
