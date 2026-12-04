import 'server-only'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport, StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { Ctx } from './http'

/**
 * A short-lived MCP client for one read. Every HTTP request it makes is bounded by ctx.timeoutMs,
 * never follows redirects (the bearer is never replayed to another host), and sends no Origin header.
 * The client is always closed, even on error.
 */
export async function withMcp<T>(ctx: Ctx, endpoint: string, bearer: string, work: (call: (name: string, args: Record<string, unknown>) => Promise<{ isError: boolean; structured: unknown; text: string | null }>) => Promise<T>): Promise<T> {
  const boundedFetch = (url: string | URL, init?: RequestInit) => ctx.fetch(String(url), { ...init, redirect: 'manual', signal: AbortSignal.timeout(ctx.timeoutMs) })
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), { requestInit: { headers: { Authorization: `Bearer ${bearer}` } }, fetch: boundedFetch })
  const client = new Client({ name: 'startup-factory-integrations', version: '1.0.0' })
  const opts = { timeout: ctx.timeoutMs }
  try {
    await client.connect(transport, opts)
    return await work(async (name, args) => {
      const r = await client.callTool({ name, arguments: args }, undefined, opts)
      const content = Array.isArray(r.content) ? r.content : []
      const text = content.find((c): c is { type: 'text'; text: string } => (c as { type?: string }).type === 'text')?.text ?? null
      return { isError: !!r.isError, structured: r.structuredContent ?? null, text }
    })
  } finally {
    await client.close().catch(() => {})
  }
}

/** How an MCP call failed, from the transport's HTTP status or the error's shape. */
export function mcpFailure(e: unknown): { kind: 'unauthorized' | 'forbidden' | 'not_found' | 'timeout' | 'server' | 'tool_missing' | 'network'; code?: number } {
  const code = e instanceof StreamableHTTPError ? e.code : undefined
  if (code === 401) return { kind: 'unauthorized', code }
  if (code === 403) return { kind: 'forbidden', code }
  if (code === 404) return { kind: 'not_found', code }
  if (code && code >= 500) return { kind: 'server', code }
  const name = (e as { name?: string })?.name
  const msg = String((e as Error)?.message ?? '')
  if (name === 'TimeoutError' || name === 'AbortError' || /timed? ?out/i.test(msg)) return { kind: 'timeout' }
  // McpError -32602 "Tool … not found" from the server when the tool is not registered for this scope.
  if (/tool .*not found|unknown tool/i.test(msg)) return { kind: 'tool_missing' }
  return { kind: 'network', code }
}
