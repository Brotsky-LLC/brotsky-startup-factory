/**
 * Finds a website's app icon from its HTML. Pure, so it is unit tested; the fetching lives in
 * src/app/api/business-icon/[id]/route.ts.
 *
 * Order: apple-touch-icon (a square app icon, usually 180px), then the largest declared icon
 * (SVG counts as largest), then the conventional /apple-touch-icon.png and /favicon.ico paths.
 */

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? (m[1] ?? m[2] ?? m[3] ?? '').trim() : null
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")

/** Largest edge in a sizes attribute ("32x32 192x192" → 192, "any" → Infinity). */
const sizeOf = (sizes: string | null, type: string | null, href: string) => {
  if (sizes?.toLowerCase().includes('any') || type === 'image/svg+xml' || /\.svg(\?|$)/i.test(href)) return Number.POSITIVE_INFINITY
  const edges = (sizes ?? '').match(/\d+(?=x\d+)/gi)?.map(Number) ?? []
  return edges.length ? Math.max(...edges) : 0
}

export function iconCandidates(html: string, pageUrl: string): string[] {
  const head = html.slice(0, 200_000)
  const base = attr(head.match(/<base\s[^>]*>/i)?.[0] ?? '', 'href')
  let baseUrl: URL
  try { baseUrl = new URL(base ? decode(base) : pageUrl, pageUrl) } catch { return [] }

  const found: { href: string; score: number }[] = []
  for (const tag of head.match(/<link\s[^>]*>/gi) ?? []) {
    const rel = attr(tag, 'rel')?.toLowerCase().split(/\s+/) ?? []
    const raw = attr(tag, 'href')
    if (!raw) continue
    let href: string
    try { href = new URL(decode(raw), baseUrl).href } catch { continue }
    if (!/^https?:/.test(href)) continue
    const size = sizeOf(attr(tag, 'sizes'), attr(tag, 'type')?.toLowerCase() ?? null, href)
    if (rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')) found.push({ href, score: 1e6 + Math.min(size, 1e5) })
    else if (rel.includes('icon')) found.push({ href, score: Math.min(size, 1e5) })
  }
  found.sort((a, b) => b.score - a.score)

  const origin = new URL(pageUrl).origin
  const all = [...found.map((f) => f.href), `${origin}/apple-touch-icon.png`, `${origin}/favicon.ico`]
  return [...new Set(all)]
}

/** Only public http(s) hosts: no localhost, private ranges or link-local (cloud metadata) addresses. */
export function isPublicHttpUrl(value: string): boolean {
  let u: URL
  try { u = new URL(value) } catch { return false }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) return false
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false
  }
  if (host.includes(':') && (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80') || host.startsWith('::ffff:'))) return false
  return true
}
