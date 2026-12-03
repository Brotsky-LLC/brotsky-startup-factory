import { postOnly, serveWithToken, tokenFromHeader } from '@/server/mcp-http'

// Stateless MCP requests are short. Cap them well below the platform default.
export const maxDuration = 60

export const dynamic = 'force-dynamic'

/**
 * Factory MCP endpoint (Streamable HTTP, stateless, JSON responses).
 *
 *   Authorization: Bearer <token>
 *
 * The founder creates one token per AI client in onboarding or AI Control. The token is shown once
 * and only its SHA-256 hash is stored; the token alone says which client is calling. Clients that
 * cannot send a header use /api/mcp/t/<token> instead.
 */
export async function POST(req: Request) {
  return serveWithToken(req, tokenFromHeader(req.headers.get('authorization')))
}
export const GET = postOnly
export const DELETE = postOnly
