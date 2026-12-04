import { clerkMiddleware } from '@clerk/nextjs/server'
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server'
import { authMode } from '@/lib/auth-mode'

// /api/mcp checks its own per-client tokens (401 without one). Clerk never runs on it.
const isMcp = (p: string) => p === '/api/mcp' || p.startsWith('/api/mcp/')
const isPublic = (p: string) => p.startsWith('/sign-in') || p.startsWith('/sign-up') || p.startsWith('/icon') || p.startsWith('/apple-icon')

// First line of defense. Layouts, server actions and API routes check again (see src/server/session.ts).
const protect = clerkMiddleware(async (auth, req) => {
  if (isPublic(req.nextUrl.pathname)) return
  const a = await auth()
  if (a.userId) return
  if (req.nextUrl.pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  // No returnBackUrl: Clerk builds it from the forwarded host, so it is right behind a tunnel or proxy.
  return a.redirectToSignIn()
}, { signInUrl: '/sign-in' })

const UNCONFIGURED = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Startup Factory</title>
<body style="font-family:system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.5rem;line-height:1.5">
<h1 style="font-size:1.25rem">Sign-in is not configured</h1>
<p>Every page needs a signed-in user, and this server has no Clerk keys, so the app is closed.
Set <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and <code>CLERK_SECRET_KEY</code> and restart. See the README.</p></body>`

export default function proxy(req: NextRequest, ev: NextFetchEvent) {
  if (isMcp(req.nextUrl.pathname)) return NextResponse.next()
  const mode = authMode()
  if (mode === 'clerk') return protect(req, ev)
  if (mode === 'off') return NextResponse.next()
  if (req.nextUrl.pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign-in is not configured' }, { status: 503 })
  return new NextResponse(UNCONFIGURED, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } })
}

export const config = {
  matcher: ['/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|txt|webmanifest)).*)', '/(api)(.*)'],
}
