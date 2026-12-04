import { put } from '@vercel/blob'
import { NextResponse } from 'next/server'
import { adminId, NotAdminError } from '@/server/session'

export const dynamic = 'force-dynamic'

const PNG_PREFIX = 'data:image/png;base64,'
// Element and full-page captures; a 4K full page is a few MB of base64.
const MAX_DATA_URL_LENGTH = 12 * 1024 * 1024

/**
 * Admins only. Stores a "Prompt this spot" screenshot and returns its public URL, which the prompt links so an AI
 * agent can open it. Names are random UUIDs, so links can't be guessed. Needs BLOB_READ_WRITE_TOKEN
 * (a Vercel Blob store connected to the project); without it the drawer shows the 503 message.
 */
export async function POST(request: Request) {
  try {
    await adminId('capture Prompt this spot screenshots')
  } catch (e) {
    if (e instanceof NotAdminError) return NextResponse.json({ error: e.message }, { status: 403 })
    return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: 'Screenshot storage isn’t set up. Connect a Vercel Blob store, or untick "Capture screenshots".' }, { status: 503 })
  }

  const body: unknown = await request.json().catch(() => null)
  const dataUrl = body && typeof body === 'object' && 'dataUrl' in body ? body.dataUrl : null
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(PNG_PREFIX)) {
    return NextResponse.json({ error: 'Expected a PNG.' }, { status: 400 })
  }
  if (dataUrl.length > MAX_DATA_URL_LENGTH) {
    return NextResponse.json({ error: 'That screenshot is too large.' }, { status: 413 })
  }

  const png = Buffer.from(dataUrl.slice(PNG_PREFIX.length), 'base64')
  const blob = await put(`prompt-this-spot/${crypto.randomUUID()}.png`, png, { access: 'public', contentType: 'image/png' })
  return NextResponse.json({ url: blob.url, expiresAt: null })
}
