import type { ClientAccess, ClientSection } from '@/lib/roles'

/**
 * What the client portal shows. Pure: the server loader passes rows in, and only the fields listed
 * here, for the sections granted, come out. Nothing else about the factory reaches a client's browser.
 */
export type PortalBusinessRow = {
  id: string; name: string; tagline: string; description: string; url: string | null; stage: string; health: string; stageSince: Date
  objectives: string[]; nextAction: string; risks: string[]
  revenueConnected: boolean; mrr: number | null; customers: number | null; budget: number | null; costs: Record<string, number> | null; costsBasis: string | null
}
export type PortalProjectRow = { id: string; businessId: string | null; name: string; description: string; status: string; nextAction: string; url: string | null }
export type PortalExperimentRow = { id: string; biz: string; name: string; channel: string; hypothesis: string; status: string; leads: number; signups: number; result: string | null; success: string }
export type PortalKnowledgeRow = { id: string; biz: string; title: string; type: string; date: string; summary: string; body: string }
export type PortalActivityRow = { id: string; biz: string; time: string; text: string; kind: string }

export type PortalBusiness = {
  id: string; name: string; tagline: string; description: string; url: string | null; stage: string; health: string; daysInStage: number
  sections: ClientSection[]
  overview: { objectives: string[]; nextAction: string; risks: string[] }
  metrics?: { mrr: number | null; customers: number | null; cost: number | null; costBasis: string | null; budget: number | null }
  projects?: Omit<PortalProjectRow, 'businessId'>[]
  experiments?: Omit<PortalExperimentRow, 'biz'>[]
  knowledge?: Omit<PortalKnowledgeRow, 'biz'>[]
  activity?: Omit<PortalActivityRow, 'biz'>[]
}

export type PortalRows = {
  businesses: PortalBusinessRow[]; projects: PortalProjectRow[]; experiments: PortalExperimentRow[]; knowledge: PortalKnowledgeRow[]; activity: PortalActivityRow[]
}

const DAY = 86_400_000

export function buildPortal(access: ClientAccess, rows: PortalRows, now = Date.now()): PortalBusiness[] {
  const granted = new Set(access.businesses)
  const has = (s: ClientSection) => access.sections.includes(s)
  return rows.businesses.filter((b) => granted.has(b.id)).map((b) => {
    // Knowledge records name their business by id or, in older rows, by name.
    const mine = (biz: string) => biz === b.id || biz === b.name
    const cost = b.costs ? Object.values(b.costs).reduce((a, n) => a + (Number.isFinite(n) ? n : 0), 0) : null
    return {
      id: b.id, name: b.name, tagline: b.tagline, description: b.description, url: b.url, stage: b.stage, health: b.health,
      daysInStage: Math.max(0, Math.floor((now - b.stageSince.getTime()) / DAY)),
      sections: access.sections,
      overview: { objectives: b.objectives, nextAction: b.nextAction, risks: b.risks },
      ...(has('metrics') && { metrics: { mrr: b.revenueConnected ? b.mrr : null, customers: b.revenueConnected ? b.customers : null, cost, costBasis: cost === null ? null : b.costsBasis, budget: b.budget } }),
      ...(has('projects') && { projects: rows.projects.filter((p) => p.businessId === b.id).map(({ id, name, description, status, nextAction, url }) => ({ id, name, description, status, nextAction, url })) }),
      ...(has('experiments') && { experiments: rows.experiments.filter((e) => e.biz === b.id).map(({ id, name, channel, hypothesis, status, leads, signups, result, success }) => ({ id, name, channel, hypothesis, status, leads, signups, result, success })) }),
      ...(has('knowledge') && { knowledge: rows.knowledge.filter((k) => mine(k.biz)).map(({ id, title, type, date, summary, body }) => ({ id, title, type, date, summary, body })) }),
      ...(has('activity') && { activity: rows.activity.filter((a) => a.biz === b.id).slice(0, 40).map(({ id, time, text, kind }) => ({ id, time, text, kind })) }),
    }
  })
}
