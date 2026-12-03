import type { ClientId } from './control'

/**
 * What each AI client can do with a remote MCP server, from the vendors' own docs (checked
 * 2026-12-02). "unverified" means the docs did not confirm it; the UI says so instead of guessing.
 */
export type Level = 'yes' | 'no' | 'unverified' | 'depends'

export interface ClientSupport {
  /** Where the client runs. */
  surface: string
  remote: Level
  plans: string
  transport: string
  /** Can the founder set a static Authorization: Bearer header? */
  bearer: Level
  /** How this client should send the token. 'url' = the token goes in the address (/api/mcp/t/<token>). */
  auth: 'header' | 'url' | 'header-or-url'
  authNote: string
  /** Does the vendor's cloud make the connection (so localhost is out of reach)? */
  needsPublicUrl: boolean
  reachNote: string
  /** Can it run scheduled work that calls MCP tools? Only 'yes' and 'depends' are offered for routines. */
  schedule: Level
  scheduleNote: string
  sources: { label: string; url: string }[]
}

export const CLIENT_SUPPORT: Record<ClientId, ClientSupport> = {
  claude: {
    surface: 'claude.ai on the web, the Claude desktop app and the mobile apps',
    remote: 'yes',
    plans: 'Free (one custom connector), Pro, Max, Team and Enterprise. On Team and Enterprise only owners add connectors.',
    transport: 'Streamable HTTP (SSE is being retired)',
    bearer: 'unverified',
    auth: 'header-or-url',
    authNote: 'Connectors support OAuth, no auth, or fixed request headers. Anthropic’s docs do not say whether Authorization is accepted as a header name. If the header option is not offered, use the address with the token in it and leave auth off.',
    needsPublicUrl: true,
    reachNote: 'Anthropic’s cloud makes the connection, even from the desktop and mobile apps. It needs public HTTPS on the standard port; localhost does not work.',
    schedule: 'yes',
    scheduleNote: 'Scheduled tasks on paid plans run in the cloud with your connected tools.',
    sources: [
      { label: 'Custom connectors (remote MCP)', url: 'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp' },
      { label: 'Building connectors', url: 'https://claude.com/docs/connectors/building' },
      { label: 'Scheduled tasks', url: 'https://support.claude.com/en/articles/13854387-schedule-recurring-tasks-in-claude-cowork' },
    ],
  },
  'claude-code': {
    surface: 'Claude Code in your terminal or IDE',
    remote: 'yes',
    plans: 'Any plan that includes Claude Code. Cloud routines need Pro, Max, Team or Enterprise.',
    transport: 'HTTP (Streamable HTTP), SSE (deprecated) or stdio',
    bearer: 'yes',
    auth: 'header',
    authNote: 'claude mcp add --header sets a static Authorization header.',
    needsPublicUrl: false,
    reachNote: 'A session on this computer reaches localhost. Cloud routines need the public address.',
    schedule: 'yes',
    scheduleNote: 'Routines (/schedule) run in the cloud. They do not see servers added with claude mcp add: add the factory as a claude.ai connector or in the repo’s .mcp.json, with the public address.',
    sources: [
      { label: 'Claude Code MCP', url: 'https://code.claude.com/docs/en/mcp' },
      { label: 'Claude Code routines', url: 'https://code.claude.com/docs/en/routines' },
    ],
  },
  chatgpt: {
    surface: 'chatgpt.com on the web (developer mode)',
    remote: 'yes',
    plans: 'Business, Enterprise and Edu get full read and write once an admin enables it. Pro is read and fetch only. Free and Plus are not documented.',
    transport: 'Streamable HTTP or SSE',
    bearer: 'no',
    auth: 'url',
    authNote: 'Apps support OAuth or no authentication only, with no custom header. Use the address with the token in it and choose “No authentication”. OpenAI does not document this pattern, so treat that address like a password.',
    needsPublicUrl: true,
    reachNote: 'OpenAI’s servers make the connection, so it needs the public HTTPS address.',
    schedule: 'unverified',
    scheduleNote: 'Scheduled tasks exist, but OpenAI does not confirm they can call custom MCP apps. Use it on demand.',
    sources: [
      { label: 'Developer mode and MCP apps', url: 'https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-connectors-in-chatgpt' },
      { label: 'Developer mode guide', url: 'https://developers.openai.com/api/docs/guides/developer-mode' },
      { label: 'Scheduled tasks', url: 'https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt' },
    ],
  },
  cursor: {
    surface: 'The Cursor desktop app, cloud agents and automations',
    remote: 'yes',
    plans: 'Not tied to a plan in the docs.',
    transport: 'Streamable HTTP, SSE or stdio',
    bearer: 'yes',
    auth: 'header',
    authNote: 'mcp.json takes a headers object, with ${env:NAME} for secrets.',
    needsPublicUrl: false,
    reachNote: 'The desktop app reaches localhost. Cloud agents and automations do not read your local mcp.json; they use servers set up on the Cursor dashboard and need the public address.',
    schedule: 'yes',
    scheduleNote: 'Automations have their own MCP settings and can use team MCP servers.',
    sources: [{ label: 'MCP in Cursor (now served from docs.grok.com)', url: 'https://docs.grok.com/build/agents-window/mcp' }],
  },
  grok: {
    surface: 'grok.com connectors, or the xAI API’s remote MCP tool',
    remote: 'yes',
    plans: 'Connectors are available to all Grok users; on Business and Enterprise an admin provisions them. The API tool is available to API users.',
    transport: 'Streamable HTTP or SSE',
    bearer: 'unverified',
    auth: 'header-or-url',
    authNote: 'The xAI API takes an authorization value that is sent as the Authorization header. For grok.com connectors the docs mention OAuth or API keys but not a custom bearer header, so the address with the token in it is the fallback.',
    needsPublicUrl: true,
    reachNote: 'xAI connects from its cloud. Its docs suggest a tunnel such as ngrok for local servers.',
    schedule: 'unverified',
    scheduleNote: 'No xAI doc confirms scheduled tasks that use connectors. Use it on demand.',
    sources: [
      { label: 'Grok connectors', url: 'https://docs.grok.com/grok/connectors' },
      { label: 'Custom MCP and tunneling', url: 'https://docs.grok.com/grok/connectors/custom-mcp-tunneling' },
      { label: 'xAI API remote MCP', url: 'https://docs.grok.com/developers/tools/remote-mcp' },
    ],
  },
  other: {
    surface: 'Any MCP client you name',
    remote: 'depends',
    plans: 'See the client’s own docs.',
    transport: 'This server speaks Streamable HTTP: stateless, POST only, JSON responses (no SSE stream).',
    bearer: 'depends',
    auth: 'header-or-url',
    authNote: 'Send Authorization: Bearer <token>. If the client cannot set headers, use the address with the token in it.',
    needsPublicUrl: false,
    reachNote: 'Clients running on this computer reach localhost. Anything hosted needs the public address.',
    schedule: 'depends',
    scheduleNote: 'Assign routines only if the client can run scheduled work.',
    sources: [{ label: 'MCP Streamable HTTP transport', url: 'https://modelcontextprotocol.io/specification/2025-06-18/basic/transports' }],
  },
}

/** Clients that may be assigned routines: they can run scheduled work, or the founder vouches for them. */
export const canSchedule = (id: ClientId) => CLIENT_SUPPORT[id].schedule === 'yes' || CLIENT_SUPPORT[id].schedule === 'depends'
