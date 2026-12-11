/**
 * Approval Center inbox logic: filtering, text search, sorting, URL state, bulk summaries and
 * optimistic decisions. Pure functions only, so the page and the unit tests share them.
 */
import type { Approval } from '@/data/misc'

export type InboxView = 'pending' | 'decided' | 'all'
export type InboxSort = 'newest' | 'oldest' | 'priority' | 'cost-high' | 'cost-low' | 'business'
export type PriorityFilter = 'all' | Approval['priority']

export interface InboxQuery {
  view: InboxView
  /** A business id, or 'all'. */
  biz: string
  priority: PriorityFilter
  /** An approval type such as "Publishing external content", or 'all'. */
  type: string
  /** Free text. Every word must match somewhere in the request. */
  q: string
  sort: InboxSort
  /** Only requests that cost money. */
  costly: boolean
}

export const DEFAULT_QUERY: InboxQuery = { view: 'pending', biz: 'all', priority: 'all', type: 'all', q: '', sort: 'newest', costly: false }

export const SORT_LABELS: Record<InboxSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  priority: 'Priority',
  'cost-high': 'Cost, highest first',
  'cost-low': 'Cost, lowest first',
  business: 'Business',
}

/** Display names used for search and the business sort. Missing names fall back to the id. */
export interface InboxNames {
  biz?: (id: string) => string
  agent?: (id: string) => string
}

const PRIORITY_RANK: Record<Approval['priority'], number> = { high: 0, medium: 1, low: 2 }

export const isPending = (a: Pick<Approval, 'status'>) => a.status === 'pending'

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)

/** Everything a founder might type to find a request, lower-cased into one string. */
export function searchText(a: Approval, names: InboxNames = {}): string {
  return [
    a.title, a.type, a.biz, names.biz?.(a.biz), a.agentId, names.agent?.(a.agentId), a.rationale, a.benefit, a.noAction,
    a.rollback, a.note, a.priority, a.status, ...a.evidence, ...a.risks, ...a.alternatives,
  ].filter(Boolean).join(' \n ').toLowerCase()
}

export function matchesText(a: Approval, q: string, names: InboxNames = {}): boolean {
  const ws = words(q)
  if (!ws.length) return true
  const text = searchText(a, names)
  return ws.every((w) => text.includes(w))
}

const inView = (a: Approval, view: InboxView) => view === 'all' || (view === 'pending' ? isPending(a) : !isPending(a))

/** Filters in the order the founder reads the toolbar. Keeps the input order (newest first from the server). */
export function filterApprovals<T extends Approval>(list: T[], query: InboxQuery, names: InboxNames = {}): T[] {
  return list.filter((a) =>
    inView(a, query.view)
    && (query.biz === 'all' || a.biz === query.biz)
    && (query.priority === 'all' || a.priority === query.priority)
    && (query.type === 'all' || a.type === query.type)
    && (!query.costly || a.cost > 0)
    && matchesText(a, query.q, names))
}

/**
 * Sorts a filtered list. The server sends approvals newest first, so "newest" keeps the input order
 * and "oldest" reverses it; every other sort falls back to that order for ties.
 */
export function sortApprovals<T extends Approval>(list: T[], sort: InboxSort, names: InboxNames = {}): T[] {
  const indexed = list.map((a, i) => ({ a, i }))
  const bizName = (a: Approval) => (names.biz?.(a.biz) ?? a.biz).toLowerCase()
  const by: Record<InboxSort, (x: { a: T; i: number }, y: { a: T; i: number }) => number> = {
    newest: (x, y) => x.i - y.i,
    oldest: (x, y) => y.i - x.i,
    priority: (x, y) => PRIORITY_RANK[x.a.priority] - PRIORITY_RANK[y.a.priority] || x.i - y.i,
    'cost-high': (x, y) => y.a.cost - x.a.cost || x.i - y.i,
    'cost-low': (x, y) => x.a.cost - y.a.cost || x.i - y.i,
    business: (x, y) => bizName(x.a).localeCompare(bizName(y.a)) || x.i - y.i,
  }
  return indexed.sort(by[sort]).map((x) => x.a)
}

export const inboxList = <T extends Approval>(list: T[], query: InboxQuery, names: InboxNames = {}) => sortApprovals(filterApprovals(list, query, names), query.sort, names)

/** Counts for the toolbar menus, within the current view so the numbers match what a click shows. */
export function inboxFacets(list: Approval[], view: InboxView) {
  const biz = new Map<string, number>()
  const type = new Map<string, number>()
  const priority: Record<Approval['priority'], number> = { high: 0, medium: 0, low: 0 }
  for (const a of list) {
    if (!inView(a, view)) continue
    biz.set(a.biz, (biz.get(a.biz) ?? 0) + 1)
    type.set(a.type, (type.get(a.type) ?? 0) + 1)
    priority[a.priority]++
  }
  return { biz, type, priority }
}

/** How many filters (beyond the view and sort) narrow the list. */
export const activeFilterCount = (q: InboxQuery) =>
  Number(q.biz !== 'all') + Number(q.priority !== 'all') + Number(q.type !== 'all') + Number(q.costly) + Number(q.q.trim() !== '')

const VIEWS: InboxView[] = ['pending', 'decided', 'all']
const SORTS = Object.keys(SORT_LABELS) as InboxSort[]
const PRIORITIES: PriorityFilter[] = ['all', 'high', 'medium', 'low']

/** Reads the inbox state from a URL query, so a filtered view can be bookmarked or shared. Bad values fall back to defaults. */
export function queryFromParams(params: URLSearchParams): InboxQuery {
  const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
    const v = params.get(key) as T | null
    return v && allowed.includes(v) ? v : fallback
  }
  return {
    view: pick('view', VIEWS, DEFAULT_QUERY.view),
    biz: params.get('biz') || 'all',
    priority: pick('priority', PRIORITIES, 'all'),
    type: params.get('type') || 'all',
    q: (params.get('q') ?? '').slice(0, 200),
    sort: pick('sort', SORTS, DEFAULT_QUERY.sort),
    costly: params.get('costly') === '1',
  }
}

/** The URL query for an inbox state. Default values are left out, keeping other params (such as ?focus) as they are. */
export function queryToParams(q: InboxQuery, base: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const p = new URLSearchParams(base)
  const put = (key: string, value: string, fallback: string) => { if (value && value !== fallback) p.set(key, value); else p.delete(key) }
  put('view', q.view, DEFAULT_QUERY.view)
  put('biz', q.biz, 'all')
  put('priority', q.priority, 'all')
  put('type', q.type, 'all')
  put('q', q.q.trim(), '')
  put('sort', q.sort, DEFAULT_QUERY.sort)
  put('costly', q.costly ? '1' : '', '')
  return p
}

/** Totals for the bulk action bar. */
export function selectionSummary(list: Approval[], ids: Iterable<string>) {
  const set = new Set(ids)
  const picked = list.filter((a) => set.has(a.id))
  return {
    count: picked.length,
    pending: picked.filter(isPending).length,
    cost: picked.filter(isPending).reduce((s, a) => s + a.cost, 0),
    high: picked.filter((a) => isPending(a) && a.priority === 'high').length,
  }
}

/** Drops selected ids that are no longer visible or no longer pending, so a bulk action only touches what is on screen. */
export const pruneSelection = (selected: Iterable<string>, visible: Approval[]) => {
  const ok = new Set(visible.filter(isPending).map((a) => a.id))
  return [...selected].filter((id) => ok.has(id))
}

/**
 * The request to show after deciding `decided`: the next one below the current item in the visible
 * list that is still pending, else the nearest one above, else null. This is what makes the inbox
 * move straight on to the next item instead of waiting for the server.
 */
export function nextAfterDecision(visible: Pick<Approval, 'id' | 'status'>[], currentId: string | null, decided: Iterable<string>): string | null {
  const gone = new Set(decided)
  const open = (a: Pick<Approval, 'id' | 'status'>) => isPending(a) && !gone.has(a.id)
  const at = currentId ? visible.findIndex((a) => a.id === currentId) : -1
  if (at === -1) return visible.find(open)?.id ?? null
  for (let i = at + 1; i < visible.length; i++) if (open(visible[i])) return visible[i].id
  for (let i = at - 1; i >= 0; i--) if (open(visible[i])) return visible[i].id
  return null
}

/** A decision shown before the server confirms it. `from` is the status it was made against. */
export interface OptimisticDecision { from: Approval['status']; to: Approval['status']; note?: string; cost?: number }
export type Overrides = Record<string, OptimisticDecision>

/**
 * Applies optimistic decisions on top of the server's list. An override only applies while the
 * server row still has the status it was made against; once the server reports anything else,
 * its answer wins, so a stale override can never hide the real state.
 */
export function withOverrides<T extends Approval>(list: T[], overrides: Overrides): T[] {
  if (!Object.keys(overrides).length) return list
  return list.map((a) => {
    const o = overrides[a.id]
    if (!o || a.status !== o.from) return a
    return { ...a, status: o.to, ...(o.note !== undefined ? { note: o.note } : {}), ...(o.cost !== undefined ? { cost: o.cost } : {}) }
  })
}

/** Overrides whose server row has caught up (or vanished) can be forgotten. */
export function pruneOverrides(list: Pick<Approval, 'id' | 'status'>[], overrides: Overrides): Overrides {
  const byId = new Map(list.map((a) => [a.id, a.status]))
  const out: Overrides = {}
  for (const [id, o] of Object.entries(overrides)) if (byId.get(id) === o.from) out[id] = o
  return out
}

export type BulkStatus = 'approved' | 'rejected' | 'deferred'
export const BULK_STATUSES: readonly BulkStatus[] = ['approved', 'rejected', 'deferred']
export const BULK_LIMIT = 100

type Tone = 'success' | 'info' | 'warning' | 'danger'
export interface BulkItemResult { id: string; title: string; ok: boolean; toasts: { text: string; tone: Tone }[] }

const VERB: Record<BulkStatus, string> = { approved: 'Approved', rejected: 'Rejected', deferred: 'Deferred' }
const plural = (n: number) => `${n} request${n === 1 ? '' : 's'}`

/** One or two toasts for a bulk decision instead of one per request. */
export function bulkToasts(status: BulkStatus, results: BulkItemResult[]): { text: string; tone: Tone }[] {
  const done = results.filter((r) => r.ok)
  const failed = results.filter((r) => !r.ok)
  const out: { text: string; tone: Tone }[] = []
  if (done.length) out.push({ text: `${VERB[status]} ${plural(done.length)}.`, tone: status === 'approved' ? 'success' : 'info' })
  if (failed.length) {
    const reason = failed.find((r) => r.toasts[0])?.toasts[0]?.text
    const first = failed[0].title
    out.push({ text: `${plural(failed.length)} not changed${failed.length === 1 ? ` (“${first}”)` : ''}${reason ? `: ${reason}` : '.'}`, tone: 'warning' })
  }
  if (!out.length) out.push({ text: 'Nothing to change.', tone: 'info' })
  return out
}

/** Checks a bulk request from the browser: known status, unique string ids, at most BULK_LIMIT. */
export function parseBulkRequest(ids: unknown, status: unknown): { ids: string[]; status: BulkStatus } | { error: string } {
  if (!BULK_STATUSES.includes(status as BulkStatus)) return { error: 'Bulk actions can approve, reject or defer.' }
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !id)) return { error: 'Choose requests to decide.' }
  const unique = [...new Set(ids as string[])]
  if (!unique.length) return { error: 'Choose requests to decide.' }
  if (unique.length > BULK_LIMIT) return { error: `Decide at most ${BULK_LIMIT} requests at once.` }
  return { ids: unique, status: status as BulkStatus }
}
