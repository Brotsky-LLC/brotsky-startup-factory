import 'server-only'
import { clientForToken, handleMcpRequest } from '@/server/mcp'

export const mcpError = (status: number, message: string, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message }, id: null }), { status, headers: { 'content-type': 'application/json', ...extra } })

/** Takes "Bearer <token>", and tolerates a doubled "Bearer Bearer" or a bare factory token. */
export function tokenFromHeader(h: string | null) {
  const raw = h?.trim() ?? ''
  const v = raw.replace(/^(Bearer\s+)+/i, '')
  return v && /^\S+$/.test(v) && (raw.toLowerCase().startsWith('bearer ') || v.startsWith('bsf_')) ? v : null
}

/** Resolves the token to its client (401 if missing, unknown or revoked) and serves the MCP request. */
export async function serveWithToken(req: Request, token: string | null) {
  if (!token) return mcpError(401, 'Missing bearer token. Create one in the factory under AI Control (or during setup) and send it as "Authorization: Bearer <token>".', { 'www-authenticate': 'Bearer realm="startup-factory"' })
  const client = await clientForToken(token)
  if (!client) return mcpError(401, 'Unknown or revoked token. Create a new one in AI Control.', { 'www-authenticate': 'Bearer realm="startup-factory", error="invalid_token"' })
  return handleMcpRequest(req, client)
}

/** Stateless server: no SSE stream to resume and no session to delete. */
export const postOnly = () => mcpError(405, 'Method not allowed. This server answers POST only.', { allow: 'POST' })
