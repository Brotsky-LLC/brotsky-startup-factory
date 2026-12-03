import { postOnly, serveWithToken } from '@/server/mcp-http'

// Stateless MCP requests are short. Cap them well below the platform default.
export const maxDuration = 60

export const dynamic = 'force-dynamic'

/**
 * The Factory MCP endpoint for clients that cannot send an Authorization header (ChatGPT apps, some
 * connectors): the token is the last part of the address. It is the same per-client token, revoked
 * the same way, and every call is audited as that client. The token itself is never logged.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return serveWithToken(req, token || null)
}
export const GET = postOnly
export const DELETE = postOnly
