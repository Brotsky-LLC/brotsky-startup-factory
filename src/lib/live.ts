'use client'
/**
 * Live views of data that the prototype imported as constants from src/data. Each export reads the
 * current Postgres snapshot from the client store on every access, so ported pages can keep using
 * the same names (AGENTS.find(...), HISTORY.expenses, ...) while the values come from the database.
 */
import { useStore, type State } from '@/store'
import type { ClientId, RoutineSpec } from '@/data/control'
import { buildRoutinePrompt } from '@/lib/routine-prompt'

const st = () => useStore.getState()

function liveArray<T>(get: (s: State) => T[]): T[] {
  return new Proxy([] as T[], {
    get(_t, prop) {
      const arr = get(st())
      const v = Reflect.get(arr, prop, arr)
      return typeof v === 'function' ? v.bind(arr) : v
    },
    has: (_t, prop) => Reflect.has(get(st()), prop),
    ownKeys: () => Reflect.ownKeys(get(st())),
    getOwnPropertyDescriptor: (_t, prop) => Reflect.getOwnPropertyDescriptor(get(st()), prop),
  })
}
function liveRecord<T extends object>(get: (s: State) => T): T {
  return new Proxy({} as T, {
    get: (_t, prop) => Reflect.get(get(st()), prop),
    has: (_t, prop) => Reflect.has(get(st()), prop),
    ownKeys: () => Reflect.ownKeys(get(st())),
    getOwnPropertyDescriptor: (_t, prop) => { const d = Reflect.getOwnPropertyDescriptor(get(st()), prop); return d ? { ...d, configurable: true } : d },
  })
}

export const AGENTS = liveArray((s) => s.agents)
export const ROUTINES = liveArray((s) => s.routines)
export const AI_CLIENTS = liveArray((s) => s.clients)
export const AGENT_CLIENT = liveRecord((s) => Object.fromEntries(s.agents.map((a) => [a.id, a.clientId])) as Record<string, ClientId>)
export const ROUTINE_SPEC = liveRecord((s) => Object.fromEntries(s.routines.filter((r) => r.spec).map((r) => [r.id, r.spec!])) as Record<string, RoutineSpec>)
export const DOMAINS = liveArray((s) => s.domains)
export const ALL_TOOLS = liveArray((s) => s.domains.flatMap((d) => d.tools.map((t) => ({ ...t, domain: d.name, domainId: d.id }))))
export const TRACE = liveArray((s) => s.ref.trace)
export const HISTORY = liveRecord((s) => s.history)
export const SHARED_COSTS = liveArray((s) => s.sharedCosts)
export const MONTHS_PAST = liveArray((s) => s.ref.monthsPast)
export const MONTHS_FUTURE = liveArray((s) => s.ref.monthsFuture)
export const REVIEW_MILESTONES = liveArray((s) => s.ref.reviewMilestones)
export const STAGE_CONFIG = liveRecord((s) => s.stageConfig)
export const OTHER_ENTITIES = liveArray((s) => s.entities)
export const WEEKLY_ARCHIVE = liveArray((s) => s.weeklyArchive)
export const CHANNELS = liveArray((s) => s.ref.channels)
export const KNOWLEDGE_TYPES = liveArray((s) => s.ref.knowledgeTypes)
export const CONTENT_CALENDAR = liveArray((s) => s.ref.contentCalendar)
export const CROSS_PROMOS = liveArray((s) => s.ref.crossPromos)
export const ASSET_REUSE = liveArray((s) => s.ref.assetReuse)
export const INTEGRATIONS = liveArray((s) => s.integrations)
export const LAUNCH_TASKS = liveArray((s) => s.templates.launch ?? [])
export const MCP_SERVERS = liveArray((s) => s.mcpServers)

/** The local Factory MCP endpoint (absolute URL from the request that rendered the page). */
export const mcpUrl = () => st().mcpUrl

export function routinePrompt(r: { id: string; name: string }, role: string) {
  const state = st()
  return buildRoutinePrompt(r, role, [...state.routines, ...state.library.routines].find((x) => x.id === r.id)?.spec, state.settings.companyName)
}
