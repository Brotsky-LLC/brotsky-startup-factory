import type { ClientId } from '@/data/control'
import { CLIENT_SUPPORT } from '@/data/clients'

/** The MCP server name each client registers the factory under. */
export const SERVER_NAME = 'startup-factory'
export const TOKEN_PLACEHOLDER = 'YOUR_TOKEN'

export const isLocalUrl = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|[^/]+\.localhost)(:\d+)?(\/|$)/.test(url)

/** The token-in-address form, for clients that cannot send an Authorization header. */
export const tokenUrl = (mcpUrl: string, token: string) => `${mcpUrl.replace(/\/$/, '')}/t/${token}`

export interface ConnectGuide {
  /** The address this client should use, or null when it needs a public one and none exists. */
  address: string | null
  /** Ready-made command or config, with the token filled in when we still have it. */
  snippet: string | null
  /** Shell command (copy and run), JSON (paste into a file), or form fields typed into the client's settings. */
  kind: 'shell' | 'json' | 'fields' | 'none'
  /** Values to type into the client's own connector form. */
  fields?: { label: string; value: string; secret?: boolean }[]
  /** A second way in, such as the API form for Grok or the token address for a client without headers. */
  alt?: { title: string; kind: 'json' | 'fields'; snippet?: string; fields?: { label: string; value: string; secret?: boolean }[] }
  steps: string[]
  /** Something the founder must know before this works, stated plainly. */
  caveat?: string
}

/**
 * How to connect one client. `local` is the address of the page the founder is on; `pub` is a public
 * HTTPS address (this page's own when opened from outside, or a running tunnel), null when none.
 */
export function connectGuide(client: ClientId, urls: { local: string; pub: string | null }, token?: string | null, clientName?: string): ConnectGuide {
  const tok = token || TOKEN_PLACEHOLDER
  const sup = CLIENT_SUPPORT[client]
  const address = sup.needsPublicUrl ? urls.pub : urls.pub && !isLocalUrl(urls.local) ? urls.pub : urls.local
  const noPublic: ConnectGuide = {
    address: null, snippet: null, kind: 'none',
    steps: ['Start the tunnel on this Mac with npm run tunnel (or deploy the app), then reopen this page. The public address appears here.'],
    caveat: `${clientName ?? client} connects from its vendor’s cloud and cannot reach ${urls.local}. It needs a public HTTPS address.`,
  }
  const header = `Bearer ${tok}`
  const viaUrl = (url: string) => ({ label: 'Server URL (token included)', value: tokenUrl(url, tok), secret: true })

  switch (client) {
    case 'claude-code':
      return {
        address, kind: 'shell',
        snippet: `claude mcp add --transport http ${SERVER_NAME} ${address} --header "Authorization: ${header}"`,
        steps: ['Run this in a terminal on the computer where you use Claude Code.', 'Start Claude Code in any folder and run /mcp to check that startup-factory is connected.', 'Ask Claude to list the startup-factory tools. The first call turns the indicator here green.'],
        caveat: urls.pub
          ? `Cloud routines (/schedule) do not see servers added with claude mcp add. For scheduled routines, add ${urls.pub} as a claude.ai connector or in the repo’s .mcp.json.`
          : 'Cloud routines (/schedule) do not see servers added with claude mcp add and cannot reach localhost. For scheduled routines, start the tunnel or deploy, then add the public address as a connector.',
      }
    case 'cursor':
      return {
        address, kind: 'json',
        snippet: JSON.stringify({ mcpServers: { [SERVER_NAME]: { url: address, headers: { Authorization: header } } } }, null, 2),
        steps: ['Open Cursor Settings → MCP → Add new MCP server, or edit ~/.cursor/mcp.json.', 'Paste this server entry (merge it into mcpServers if the file already has others).', 'In a Cursor chat (Agent mode), ask it to list the startup-factory tools.'],
        caveat: urls.pub ? `Cloud agents and automations do not read your local mcp.json. Add ${urls.pub} with the same header on the Cursor dashboard.` : 'Cloud agents and automations do not read your local mcp.json and cannot reach localhost. They need the public address.',
      }
    case 'claude':
      if (!urls.pub) return noPublic
      return {
        address: urls.pub, kind: 'fields',
        fields: [{ label: 'Name', value: SERVER_NAME }, viaUrl(urls.pub)],
        snippet: tokenUrl(urls.pub, tok),
        alt: { title: 'If your connector settings offer a custom Authorization header', kind: 'fields', fields: [{ label: 'Server URL', value: urls.pub }, { label: 'Header', value: 'Authorization' }, { label: 'Value', value: header, secret: true }] },
        steps: ['In Claude, open Customize → Connectors → Add custom connector.', 'Enter the name and the server URL. Leave OAuth empty.', 'Open a chat, turn the connector on, and ask Claude to list the startup-factory tools.'],
        caveat: 'Anyone with the server URL above can act as Claude. Keep it private and revoke the token if it leaks.',
      }
    case 'chatgpt':
      if (!urls.pub) return noPublic
      return {
        address: urls.pub, kind: 'fields',
        fields: [{ label: 'Name', value: SERVER_NAME }, viaUrl(urls.pub), { label: 'Authentication', value: 'No authentication' }],
        snippet: tokenUrl(urls.pub, tok),
        steps: ['In ChatGPT on the web, turn on developer mode in Settings (on Business and Enterprise an admin enables it first).', 'Create an app with the name and server URL, and choose No authentication.', 'In a chat, pick the app from developer mode and ask it to list the startup-factory tools.'],
        caveat: 'ChatGPT cannot send a bearer header, so the token travels in the address. Anyone with that address can act as ChatGPT. Keep it private and revoke the token if it leaks.',
      }
    case 'grok':
      if (!urls.pub) return noPublic
      return {
        address: urls.pub, kind: 'fields',
        fields: [{ label: 'Name', value: SERVER_NAME }, viaUrl(urls.pub)],
        snippet: tokenUrl(urls.pub, tok),
        alt: { title: 'xAI API (remote MCP tool)', kind: 'json', snippet: JSON.stringify({ type: 'mcp', server_url: urls.pub, server_label: SERVER_NAME, authorization: header }, null, 2) },
        steps: ['On grok.com, open Connectors and add a custom MCP connector with the name and server URL.', 'Or, from code, pass the xAI API tool below.', 'Ask Grok to list the startup-factory tools. The first call turns the indicator here green.'],
        caveat: 'Not confirmed: xAI’s docs do not say whether grok.com connectors accept a bearer header, so the token goes in the address. Anyone with that address can act as Grok.',
      }
    default:
      return {
        address, kind: 'fields',
        fields: [{ label: 'Server URL', value: address! }, { label: 'Transport', value: 'Streamable HTTP (POST, JSON responses, stateless)' }, { label: 'Header', value: `Authorization: ${header}`, secret: true }],
        snippet: JSON.stringify({ mcpServers: { [SERVER_NAME]: { type: 'http', url: address, headers: { Authorization: header } } } }, null, 2),
        alt: { title: 'If it cannot set headers', kind: 'fields', fields: [viaUrl(address!)] },
        steps: [`Add a remote MCP server named ${SERVER_NAME} in ${clientName && clientName !== 'Other MCP client' ? clientName : 'the client'}, with the URL and header.`, 'Ask it to list the startup-factory tools. The first call turns the indicator here green.'],
        caveat: urls.pub && isLocalUrl(address!) ? `If the client runs in someone else’s cloud, use the public address instead: ${urls.pub}` : undefined,
      }
  }
}

export function setupPrompt(company: string | null) {
  return [
    `Set up ${company ? `${company}` : 'my company'} in my Startup Factory using the ${SERVER_NAME} MCP tools.`,
    '',
    '1. Call start_run with routine_id "r-setup". If it answers stop, tell me why and do nothing else.',
    '2. Call get_setup_status (pass the run_id) and read my brief and what already exists.',
    '3. Interview me before you create anything. Ask about each business or project I run: who owns it, what it is, its lifecycle stage, its monthly costs (and whether they are actual or estimates) and any budget. Ask about consulting clients, partners and channels, how everything connects, and the rules and preferences you should follow.',
    '4. Create only what I tell you, with create_business, create_entity, set_relationship, record_cost (business_id "shared" for shared costs), set_budget and save_knowledge (type "Founder preference"). Leave out anything I did not give you. Never invent revenue, customers or numbers.',
    '5. Suggest the routines and agent roles that fit with suggest_template.',
    '6. Call finish_run with a short summary, then tell me everything waits for my review in the app.',
  ].join('\n')
}
