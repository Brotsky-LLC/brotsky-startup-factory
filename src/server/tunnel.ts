import 'server-only'

/**
 * Finds the public HTTPS address of a running ngrok tunnel (npm run tunnel), so connect
 * instructions can offer it to clients that cannot reach localhost. Asks ngrok's local agent API,
 * which listens on the Mac; inside Docker that is host.docker.internal. Cached briefly.
 */
const CANDIDATES = (process.env.NGROK_API_URL ? [process.env.NGROK_API_URL] : ['http://127.0.0.1:4040', 'http://host.docker.internal:4040'])
let cache: { at: number; url: string | null } | null = null

export async function tunnelUrl(): Promise<string | null> {
  // A hosted deployment has its own public address and no ngrok agent next to it.
  if (process.env.VERCEL) return null
  if (cache && Date.now() - cache.at < 10_000) return cache.url
  let url: string | null = null
  for (const base of CANDIDATES) {
    try {
      const r = await fetch(`${base}/api/tunnels`, { signal: AbortSignal.timeout(400), cache: 'no-store' })
      if (!r.ok) continue
      const j = (await r.json()) as { tunnels?: { public_url?: string }[] }
      url = j.tunnels?.map((t) => t.public_url).find((u): u is string => Boolean(u?.startsWith('https://'))) ?? null
      if (url) break
    } catch { /* not running here */ }
  }
  cache = { at: Date.now(), url }
  return url
}
