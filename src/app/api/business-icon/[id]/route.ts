import { del, put } from '@vercel/blob'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/db'
import * as s from '@/db/schema'
import * as E from '@/server/engine'
import { founderId, withUser } from '@/server/session'
import { iconCandidates, isPublicHttpUrl } from '@/lib/app-icon'

export const dynamic = 'force-dynamic'

/**
 * A business's icon.
 * GET    — the uploaded icon if there is one, otherwise the app icon found at the business's url
 *          (apple-touch-icon, then the largest declared icon, then /favicon.ico). 404 when there is
 *          none, and the UI shows the letter mark. Also answers for ecosystem entities (no upload).
 * POST   — multipart `file`: upload an override (PNG, JPEG, WebP or GIF, up to 2 MB) to Vercel Blob.
 * DELETE — remove the override and go back to the app icon.
 */

const UPLOAD_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }
const MAX_UPLOAD = 2 * 1024 * 1024
const MAX_REMOTE = 1024 * 1024
const TIMEOUT_MS = 5000
const TTL_MS = 6 * 60 * 60 * 1000
const UA = 'Mozilla/5.0 (compatible; StartupFactoryIconBot/1.0)'

type Found = { body: ArrayBuffer; type: string; at: number } | { body: null; at: number }
const g = globalThis as unknown as { __bsfIcons?: Map<string, Found> }
const cache = (g.__bsfIcons ??= new Map())

/** Fetches with redirects followed by hand, so every hop is checked against private addresses. */
async function safeFetch(url: string, accept: string): Promise<Response | null> {
  let current = url
  for (let hop = 0; hop < 4; hop++) {
    if (!isPublicHttpUrl(current)) return null
    const res = await fetch(current, { redirect: 'manual', headers: { 'user-agent': UA, accept }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' }).catch(() => null)
    if (!res) return null
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!loc) return res
    current = new URL(loc, current).href
  }
  return null
}

async function readCapped(res: Response, cap: number): Promise<ArrayBuffer | null> {
  const len = Number(res.headers.get('content-length') ?? 0)
  if (len > cap) return null
  const buf = await res.arrayBuffer().catch(() => null)
  return buf && buf.byteLength > 0 && buf.byteLength <= cap ? buf : null
}

async function findAppIcon(siteUrl: string): Promise<Found> {
  const at = Date.now()
  const page = await safeFetch(siteUrl, 'text/html')
  const html = page?.ok && (page.headers.get('content-type') ?? '').includes('html') ? new TextDecoder().decode(await readCapped(page, 2 * MAX_REMOTE) ?? new ArrayBuffer(0)) : ''
  const finalUrl = page?.url || siteUrl
  for (const href of iconCandidates(html, finalUrl).slice(0, 6)) {
    const res = await safeFetch(href, 'image/*')
    if (!res?.ok) continue
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    const ico = /\.ico(\?|$)/i.test(href) && (type === 'application/octet-stream' || type === '')
    if (!type.startsWith('image/') && !ico) continue
    const body = await readCapped(res, MAX_REMOTE)
    if (body) return { body, type: ico ? 'image/x-icon' : type, at }
  }
  return { body: null, at }
}

async function lookup(id: string) {
  const [b] = await db.select({ url: s.businesses.url, iconUrl: s.businesses.iconUrl }).from(s.businesses).where(eq(s.businesses.id, id))
  if (b) return b
  const [e] = await db.select({ url: s.entities.url }).from(s.entities).where(eq(s.entities.id, id))
  return e ? { url: e.url, iconUrl: null } : null
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try { await founderId() } catch { return NextResponse.json({ error: 'Sign in required.' }, { status: 401 }) }
  const { id } = await params
  const row = await lookup(id)
  if (!row) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  if (row.iconUrl) return NextResponse.redirect(row.iconUrl, { status: 302, headers: { 'cache-control': 'private, no-cache' } })
  if (!row.url) return new NextResponse(null, { status: 404, headers: { 'cache-control': 'private, max-age=300' } })

  const key = `${id}|${row.url}`
  let found = cache.get(key)
  if (!found || Date.now() - found.at > TTL_MS) {
    found = await findAppIcon(row.url)
    cache.set(key, found)
    if (cache.size > 200) cache.delete(cache.keys().next().value!)
  }
  if (!found.body) return new NextResponse(null, { status: 404, headers: { 'cache-control': 'private, max-age=600' } })
  return new NextResponse(found.body, {
    headers: {
      'content-type': found.type,
      'cache-control': 'private, max-age=86400, stale-while-revalidate=604800',
      // The bytes come from another site. If one is an SVG, never let it run script on this origin.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'x-content-type-options': 'nosniff',
    },
  })
}

async function act(fn: () => Promise<E.Result<{ previous: string | null }>>) {
  const result = await fn()
  const previous = result.data?.previous
  if (result.ok && previous && process.env.BLOB_READ_WRITE_TOKEN && new URL(previous).hostname.endsWith('.blob.vercel-storage.com')) await del(previous).catch(() => {})
  return result
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string | null
  try { userId = await founderId() } catch { return NextResponse.json({ error: 'Sign in required.' }, { status: 401 }) }
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: 'Image storage isn’t set up. Connect a Vercel Blob store to upload icons.' }, { status: 503 })
  const { id } = await params
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image to upload.' }, { status: 400 })
  const ext = UPLOAD_TYPES[file.type]
  if (!ext) return NextResponse.json({ error: 'Use a PNG, JPEG, WebP or GIF image.' }, { status: 415 })
  if (file.size > MAX_UPLOAD) return NextResponse.json({ error: 'That image is over 2 MB.' }, { status: 413 })

  const [exists] = await db.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.id, id))
  if (!exists) return NextResponse.json({ error: 'Business not found.' }, { status: 404 })
  const blob = await put(`business-icons/${id}/${crypto.randomUUID()}.${ext}`, file, { access: 'public', contentType: file.type })
  const result = await act(() => withUser(userId, () => E.tx((t) => E.setBizIcon(t, id, blob.url))))
  if (!result.ok) { await del(blob.url).catch(() => {}); return NextResponse.json({ error: result.toasts[0]?.text ?? 'Could not save the icon.' }, { status: 400 }) }
  return NextResponse.json({ iconUrl: blob.url })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string | null
  try { userId = await founderId() } catch { return NextResponse.json({ error: 'Sign in required.' }, { status: 401 }) }
  const { id } = await params
  const result = await act(() => withUser(userId, () => E.tx((t) => E.setBizIcon(t, id, null))))
  if (!result.ok) return NextResponse.json({ error: result.toasts[0]?.text ?? 'Could not reset the icon.' }, { status: 400 })
  return NextResponse.json({ iconUrl: null })
}
