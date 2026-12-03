export interface Approval {
  id: string
  title: string
  type: string
  agentId: string
  biz: string
  rationale: string
  evidence: string[]
  cost: number
  benefit: string
  risks: string[]
  alternatives: string[]
  noAction: string
  priority: 'high' | 'medium' | 'low'
  status: 'pending' | 'approved' | 'rejected' | 'deferred' | 'info-requested' | 'modified'
  age: string
  rollback?: string
  simulated?: boolean
  note?: string
}

export function requestedMonthlyBudget(approval: Pick<Approval, 'id' | 'title'>): number | null {
  if (!approval.id.startsWith('ap-budget-')) return null
  const match = approval.title.match(/ monthly budget to \$(\d+(?:\.\d+)?)$/)
  return match ? Number(match[1]) : null
}

export const APPROVALS: Approval[] = [
  { id: 'ap-lw-validation', title: 'Approve a $50 validation budget for Leakwatch', type: 'Approving a new business', agentId: 'research', biz: 'leakwatch', rationale: 'Leakwatch ranked first in this week’s research with a score of 80. The experiment tests willingness to pay before any product is built.', evidence: ['Internal: manual billing reconciliation is already a step in the integration audit playbook', 'Community complaint pattern about access after cancellation (placeholder citation)', 'Weighted score 80 of 100, highest of ten'], cost: 50, benefit: 'A go or no-go in 7 days based on pre-set criteria.', risks: ['$50 and about one founder hour spent on an idea that may fail', 'Public post under the company name'], alternatives: ['Research for another week at $0', 'Validate AgentLedger instead (score 69)'], noAction: 'The idea stays in Discovered. The research engine will not re-recommend it without new evidence.', priority: 'high', status: 'pending', age: '3 days', rollback: 'Budget is capped. Unspent funds return to the validation pool.', simulated: true },
  { id: 'ap-mergeboat-outreach', title: 'Send 40 outreach emails for Mergeboat', type: 'Publishing external content', agentId: 'sales', biz: 'mergeboat', rationale: 'No acquisition channel is proven for Mergeboat. Direct outreach to engineering leads with visible CI cost pain is the fastest test.', evidence: ['40 leads matched the ideal customer profile', 'Drafts reviewed by the Marketing Manager agent'], cost: 0, benefit: 'Target: 6 replies and 2 demos within 10 days.', risks: ['Outreach under your name', 'Low reply rate teaches little if the list is weak'], alternatives: ['Send 10 as a pilot', 'Wait for the content experiment to finish'], noAction: 'Mergeboat continues with one content experiment and no direct channel.', priority: 'high', status: 'pending', age: '1 day' },
  { id: 'ap-pp-directories', title: 'Start a directory listing sprint for Postpuffin', type: 'Launching paid marketing campaigns', agentId: 'marketing', biz: 'postpuffin', rationale: 'Directories sent 160 visits last month without any managed listings. Twelve relevant directories are unlisted.', evidence: ['160 directory visits in 30 days (sample analytics)', '12 unlisted directories identified'], cost: 45, benefit: 'Target: 15 qualified sign-ups in 21 days.', risks: ['Two directories charge a listing fee', 'Sign-ups may not convert to paid'], alternatives: ['Free directories only at $0'], noAction: 'No change. Directory traffic stays unmanaged.', priority: 'medium', status: 'pending', age: '2 days' },
  { id: 'ap-ef-budget', title: 'Raise the Echofinch AI query budget from $200 to $260 a month', type: 'Increasing operating budgets', agentId: 'finance', biz: 'echofinch', rationale: 'AI query spend reached 94% of budget with a week left in the month. Caching work (PR #88) should cut cost about 30% once merged.', evidence: ['$188 of $200 used', 'PR #88 is open and passing checks'], cost: 60, benefit: 'Keeps the weekly visibility analysis running for all brands.', risks: ['Sets a higher baseline if caching slips'], alternatives: ['Merge PR #88 first and hold the budget', 'Reduce prompt sample from 40 to 25'], noAction: 'The visibility routine pauses when the budget is exhausted, likely in 3 days.', priority: 'medium', status: 'pending', age: '6 hours', rollback: 'Budget can be lowered again at any time.' },
  { id: 'ap-pp-migration', title: 'Run a database migration on Postpuffin production', type: 'Approving sensitive production changes', agentId: 'swe', biz: 'postpuffin', rationale: 'Adds an index that removes the slow query behind 6 of the 8 production errors this week.', evidence: ['Migration tested on a Neon branch', 'Query time 2.4s to 90ms on the branch'], cost: 0, benefit: 'Fewer timeouts on the scheduling page.', risks: ['Brief lock on a large table'], alternatives: ['Run during the lowest-traffic hour', 'Create the index concurrently (slower, no lock)'], noAction: 'Errors continue at the current rate.', priority: 'medium', status: 'pending', age: '4 hours', rollback: 'Drop the index. Neon branch restore point is saved.' },
  { id: 'ap-content-batch', title: 'Publish 9 scheduled posts across 3 brands', type: 'Publishing external content', agentId: 'content', biz: 'portfolio', rationale: 'Daily drafts are batched into one review under the “Batch content approvals” policy.', evidence: ['9 drafts, all passed the brand voice check'], cost: 0, benefit: 'Keeps the content calendar on schedule.', risks: ['Low. Posts can be deleted after publishing.'], alternatives: ['Review individually'], noAction: 'Posts stay as drafts and the calendar slips a day.', priority: 'low', status: 'pending', age: '2 hours', rollback: 'Unschedule or delete posts in Postpuffin.' },
  { id: 'ap-tp-annual', title: 'Add an annual plan option to Tackpin', type: 'Changing product pricing', agentId: 'strategist', biz: 'tackpin', rationale: 'An annual option is a cheap test of commitment before any acquisition spend.', evidence: ['No pricing experiment has been run on this product'], cost: 0, benefit: 'One more signal on willingness to pay.', risks: ['Pricing changes always need a founder decision'], alternatives: ['Wait until the first acquisition experiment runs'], noAction: 'Pricing stays as it is.', priority: 'low', status: 'pending', age: '1 day' },
]

export interface Policy { id: string; name: string; rule: string; limit?: number; unit?: string; enabled: boolean; handled: number; locked?: boolean; state?: 'template' | 'suggested' | 'adopted' }
export const POLICIES: Policy[] = [
  { id: 'pol-patch', name: 'Auto-merge patch dependency updates', rule: 'Merge when all checks are green and the change is a patch release.', enabled: true, handled: 41 },
  { id: 'pol-small', name: 'Auto-approve small spend inside an approved budget', rule: 'Approve any single spend at or under the limit when the business budget has room.', limit: 10, unit: '$', enabled: true, handled: 63 },
  { id: 'pol-batch', name: 'Batch content approvals', rule: 'Collect all drafts into one daily review instead of one request per post.', enabled: true, handled: 118 },
  { id: 'pol-preview', name: 'Auto-approve preview deployments', rule: 'Preview deployments never need approval. Production always does.', enabled: true, handled: 204 },
  { id: 'pol-trust', name: 'Auto-publish for trusted brands', rule: 'Publish without review once a brand has this many consecutive approved drafts.', limit: 20, unit: 'drafts', enabled: false, handled: 0 },
  { id: 'pol-never', name: 'Always ask: refunds, pricing, domains, shutting down a business', rule: 'These actions can never be delegated by policy.', enabled: true, handled: 0, locked: true },
]

export type ExpStatus = 'Proposed' | 'Approved' | 'Running' | 'Measuring' | 'Completed'
export const EXPERIMENT_STAGES: readonly ExpStatus[] = ['Proposed', 'Approved', 'Running', 'Measuring', 'Completed']
export interface Experiment {
  id: string; biz: string; name: string; channel: string; hypothesis: string; budget: number; spent: number
  success: string; status: ExpStatus; leads: number; signups: number; paid: number | null
  recommendation?: 'Scale' | 'Modify' | 'Discontinue'; result?: string; agentId: string; simulated?: boolean
}
export const CHANNELS = ['Content marketing', 'Direct outreach', 'Software directories', 'Community engagement', 'Partnerships', 'Referrals', 'Organic search', 'AI discoverability']
export const EXPERIMENTS: Experiment[] = [
  { id: 'ex1', biz: 'mergeboat', name: 'CI cost teardown posts', channel: 'Content marketing', hypothesis: 'Engineering leads who read a concrete CI cost teardown will start a trial.', budget: 60, spent: 22, success: '10 qualified sign-ups in 21 days', status: 'Running', leads: 9, signups: 4, paid: null, agentId: 'content' },
  { id: 'ex2', biz: 'echofinch', name: 'AI visibility benchmark report', channel: 'AI discoverability', hypothesis: 'A public benchmark earns citations from AI assistants and brings in marketers.', budget: 45, spent: 31, success: '20 report downloads with work email', status: 'Measuring', leads: 14, signups: 6, paid: null, agentId: 'seo' },
  { id: 'ex3', biz: 'postpuffin', name: 'Directory listing sprint', channel: 'Software directories', hypothesis: 'Managed listings in 12 directories produce qualified sign-ups at under $3 each.', budget: 45, spent: 0, success: '15 qualified sign-ups in 21 days', status: 'Proposed', leads: 0, signups: 0, paid: null, agentId: 'marketing' },
  { id: 'ex4', biz: 'mergeboat', name: 'Outreach to 40 engineering leads', channel: 'Direct outreach', hypothesis: 'Leads with public CI cost complaints reply at 15% or better.', budget: 0, spent: 0, success: '6 replies and 2 demos in 10 days', status: 'Proposed', leads: 0, signups: 0, paid: null, agentId: 'sales' },
  { id: 'ex5', biz: 'echofinch', name: 'Answers in AEO community threads', channel: 'Community engagement', hypothesis: 'Helpful answers in community threads bring sign-ups.', budget: 20, spent: 20, success: '8 sign-ups in 14 days', status: 'Completed', leads: 3, signups: 1, paid: null, recommendation: 'Discontinue', result: 'One sign-up for $20 and about two founder hours. Engagement was high and sign-ups were not.', agentId: 'marketing' },
  { id: 'ex6', biz: 'postpuffin', name: 'Portfolio cross-promotion footer', channel: 'Referrals', hypothesis: 'A “from the makers of” footer across portfolio products sends qualified visitors at no cost.', budget: 0, spent: 0, success: '5 sign-ups in 30 days', status: 'Completed', leads: 11, signups: 6, paid: null, recommendation: 'Scale', result: 'Six sign-ups at $0. Paid conversion is unverified until Stripe is connected.', agentId: 'marketing' },
]

export interface KnowledgeDoc { id: string; title: string; type: string; biz: string; date: string; summary: string; body: string; tags: string[]; usedBy: number }
export const KNOWLEDGE_TYPES = ['Acquisition strategy', 'Failed experiment', 'Architecture decision', 'Implementation pattern', 'Validation result', 'Customer feedback', 'Procedure', 'Pricing experiment', 'Competitive research', 'Founder preference', 'Strategic decision', 'Sunset lesson']
/** Sample entries that show the shape of the knowledge base. */
export const KNOWLEDGE: KnowledgeDoc[] = [
  { id: 'k1', title: 'Traffic and engagement are not revenue', type: 'Founder preference', biz: 'Portfolio', date: 'Nov 2026', summary: 'Every growth report leads with paying customers. Impressions and followers are supporting detail only.', body: 'Rule for all agents: when reporting on acquisition, state verified paying customers first. If revenue is unverified, say so. Never present traffic, impressions or social engagement as a success metric on their own.', tags: ['reporting', 'growth'], usedBy: 38 },
  { id: 'k2', title: 'Validation budget stays under $100', type: 'Founder preference', biz: 'Portfolio', date: 'Nov 2026', summary: 'Default validation budget is under $100, excluding founder labor. Larger budgets need a written reason.', body: 'Validation experiments test willingness to pay as cheaply as possible. The default cap is $100. Founder labor is tracked separately in hours.', tags: ['validation', 'budget'], usedBy: 12 },
  { id: 'k3', title: 'Community answers: high engagement, one sign-up', type: 'Failed experiment', biz: 'Echofinch', date: 'Nov 2026', summary: 'Answering questions in community threads cost $20 and two founder hours for one sign-up.', body: 'Hypothesis: helpful answers bring sign-ups. Result: 3 leads, 1 sign-up, 0 verified paid. Lesson: community engagement builds visibility slowly and should not be counted as an acquisition channel without a direct offer.', tags: ['community', 'acquisition'], usedBy: 6 },
  { id: 'k4', title: 'Cross-promotion footer works at zero cost', type: 'Acquisition strategy', biz: 'Postpuffin', date: 'Nov 2026', summary: 'A “from the makers of” footer across portfolio products produced six sign-ups for $0.', body: 'Add the footer component from the shared starter to every new product on day one. Paid conversion from this channel is still unverified.', tags: ['referrals', 'ecosystem'], usedBy: 9 },
  { id: 'k5', title: 'Shared SaaS starter: Next.js, Clerk, Neon, Stripe', type: 'Architecture decision', biz: 'Portfolio', date: 'Sep 2026', summary: 'One starter template for every new business so agents work in a known codebase.', body: 'Decision: all new products start from the shared starter. Deviations need a written reason. Benefit: agents reuse tests, billing and auth code. Cost: the starter itself needs maintenance.', tags: ['starter', 'stack'], usedBy: 27 },
  { id: 'k6', title: 'Idempotent Stripe webhook handler', type: 'Implementation pattern', biz: 'Portfolio', date: 'Oct 2026', summary: 'Store the event ID before processing. Reject duplicates. Replay safely.', body: 'Pattern used in the billing playbook. Duplicate webhook deliveries created double entitlements twice before this became a required step.', tags: ['stripe', 'billing'], usedBy: 14 },
  { id: 'k7', title: 'Features before companies', type: 'Strategic decision', biz: 'Portfolio', date: 'Nov 2026', summary: 'When ecosystem fit is high and standalone willingness to pay is low, ship the idea as a feature of an existing product.', body: 'Applied to ChangelogPilot (now a Mergeboat feature test) and EnvDrift. A new brand needs evidence that someone will pay for it on its own.', tags: ['portfolio', 'opportunity'], usedBy: 5 },
  { id: 'k8', title: 'StatusScribe rejected: weak pain evidence', type: 'Validation result', biz: 'Portfolio', date: 'Nov 2026', summary: 'Rejected before any spend. Do not resurface without materially new evidence.', body: 'Score 51. No recurring complaints found beyond general incident fatigue. The research engine excludes this idea unless complaint volume changes.', tags: ['rejected', 'idea-of-the-week'], usedBy: 3 },
  { id: 'k9', title: 'Launch delays come from environment variables', type: 'Procedure', biz: 'Portfolio', date: 'Oct 2026', summary: 'Run an environment parity check before the first production deploy.', body: 'Three of five sample launches lost time to a missing or stale variable. The launch playbook now checks parity between preview and production.', tags: ['launch', 'devops'], usedBy: 8 },
  { id: 'k10', title: 'Monthly review: Mergeboat stays in Experiment', type: 'Strategic decision', biz: 'Mergeboat', date: 'Dec 2026', summary: 'No category change until revenue is verified through a connected Stripe account.', body: 'Mergeboat provides clear internal value (engineering operations for the whole portfolio). Its commercial status is unverified. It is evaluated on both: internal hours saved and external revenue, never mixed.', tags: ['review'], usedBy: 4 },
  { id: 'k11', title: 'Feedback themes from Tackpin pins', type: 'Customer feedback', biz: 'Tackpin', date: 'Nov 2026', summary: 'Internal use across portfolio products: most pins are copy and layout fixes that agents can resolve without a spec.', body: 'Sample summary. Five pins grouped into one roadmap item. Pattern: visual feedback converts to pull requests fastest when the pin includes the page URL and viewport.', tags: ['feedback', 'product'], usedBy: 7 },
  { id: 'k12', title: 'Internal savings are not revenue', type: 'Founder preference', biz: 'Portfolio', date: 'Nov 2026', summary: 'Hours saved by Mergeboat, Postpuffin or Gridline inside the portfolio are reported as internal savings and never added to revenue.', body: 'Finance reports keep four labels apart: actual, estimate, projection and internal savings.', tags: ['finance', 'reporting'], usedBy: 15 },
]

export interface Integration { id: string; name: string; category: string; status: 'Connected (simulated)' | 'Not connected' | 'Limited'; capabilities: string[]; businesses: string; lastSync: string; permissions: string; recent: string; internal?: boolean; url?: string }
export const INTEGRATIONS: Integration[] = [
  { id: 'mergeboat', name: 'Mergeboat', category: 'Portfolio products', status: 'Connected (simulated)', capabilities: ['Pull request fleet', 'CI status', 'Merge conflicts', 'CI cost'], businesses: 'All software businesses', lastSync: '2 minutes ago', permissions: 'Fleet read, operations with approval', recent: 'Synced 25 open pull requests', internal: true, url: 'https://mergeboat.example' },
  { id: 'echofinch', name: 'Echofinch', category: 'Portfolio products', status: 'Connected (simulated)', capabilities: ['AI visibility score', 'Competitor mentions', 'Prompt sampling'], businesses: 'All brands', lastSync: 'Wed Dec 2', permissions: 'Read', recent: 'Weekly visibility analysis completed', internal: true, url: 'https://echofinch.example' },
  { id: 'postpuffin', name: 'Postpuffin', category: 'Portfolio products', status: 'Connected (simulated)', capabilities: ['Content calendar', 'Scheduling', 'Blog publishing'], businesses: 'All brands', lastSync: '12 minutes ago', permissions: 'Draft and schedule. Publish with approval.', recent: '9 drafts waiting in batched approval', internal: true, url: 'https://postpuffin.example' },
  { id: 'tackpin', name: 'Tackpin', category: 'Portfolio products', status: 'Connected (simulated)', capabilities: ['Feedback pins', 'Development requests'], businesses: 'Mergeboat, Echofinch, Postpuffin', lastSync: '1 hour ago', permissions: 'Read feedback, create issues', recent: '5 pins grouped into one roadmap item', internal: true, url: 'https://tackpin.example' },
  { id: 'github', name: 'GitHub', category: 'Engineering', status: 'Connected (simulated)', capabilities: ['Repositories', 'Pull requests', 'Actions'], businesses: 'All software businesses', lastSync: '1 minute ago', permissions: 'Branches and pull requests. No direct pushes to main.', recent: 'PR #88 opened on Echofinch' },
  { id: 'vercel', name: 'Vercel', category: 'Engineering', status: 'Connected (simulated)', capabilities: ['Deployments', 'Environment variables', 'Domains'], businesses: 'All software businesses', lastSync: '4 minutes ago', permissions: 'Preview: autonomous. Production: approval.', recent: '3 preview deployments today' },
  { id: 'neon', name: 'Neon', category: 'Engineering', status: 'Connected (simulated)', capabilities: ['Databases', 'Branches', 'Restore points'], businesses: 'All software businesses', lastSync: '20 minutes ago', permissions: 'Branches: autonomous. Production migrations: approval.', recent: 'Branch created for Postpuffin migration test' },
  { id: 'stripe', name: 'Stripe', category: 'Finance', status: 'Not connected', capabilities: ['Revenue', 'Subscriptions', 'Customers', 'Refunds'], businesses: 'None yet', lastSync: 'Never', permissions: 'Would be read-only', recent: 'Revenue and paying customers show as unknown until this is connected' },
  { id: 'clerk', name: 'Clerk', category: 'Engineering', status: 'Connected (simulated)', capabilities: ['Authentication', 'User counts'], businesses: 'All software businesses', lastSync: '30 minutes ago', permissions: 'Read', recent: 'Sign-up counts synced' },
  { id: 'sentry', name: 'Sentry', category: 'Engineering', status: 'Connected (simulated)', capabilities: ['Production errors', 'Releases'], businesses: 'All software businesses', lastSync: '3 minutes ago', permissions: 'Read', recent: '8 errors on Postpuffin this week' },
  { id: 'openai', name: 'OpenAI', category: 'AI providers', status: 'Connected (simulated)', capabilities: ['Model usage', 'Cost export'], businesses: 'Echofinch, Postpuffin', lastSync: '1 hour ago', permissions: 'Usage read', recent: 'Usage export reconciled' },
  { id: 'anthropic', name: 'Anthropic', category: 'AI providers', status: 'Connected (simulated)', capabilities: ['Model usage', 'Cost export', 'Agent execution'], businesses: 'Portfolio agents', lastSync: '1 hour ago', permissions: 'Usage read', recent: 'Usage export reconciled' },
  { id: 'ga', name: 'Google Analytics', category: 'Growth', status: 'Connected (simulated)', capabilities: ['Traffic', 'Sources', 'Conversions'], businesses: 'All brands', lastSync: '15 minutes ago', permissions: 'Read', recent: 'Daily traffic synced' },
  { id: 'gsc', name: 'Google Search Console', category: 'Growth', status: 'Connected (simulated)', capabilities: ['Queries', 'Indexing'], businesses: 'All brands', lastSync: '6 hours ago', permissions: 'Read, request indexing', recent: 'Query export completed' },
  { id: 'gmail', name: 'Gmail', category: 'Communication', status: 'Limited', capabilities: ['Drafts'], businesses: 'Portfolio', lastSync: '10 minutes ago', permissions: 'Create drafts only. Sending needs approval.', recent: '40 outreach drafts created' },
  { id: 'linear', name: 'Linear', category: 'Engineering', status: 'Connected (simulated)', capabilities: ['Issues', 'Projects'], businesses: 'All software businesses', lastSync: '5 minutes ago', permissions: 'Read and create', recent: '3 issues created from feedback' },
  { id: 'quickbooks', name: 'QuickBooks', category: 'Finance', status: 'Not connected', capabilities: ['Expenses', 'Consulting invoices', 'Profit and loss'], businesses: 'Demo Holdings, LLC', lastSync: 'Never', permissions: 'Would be read-only', recent: 'Consulting revenue shows as unknown until this is connected' },
  { id: 'mcp', name: 'Custom MCP servers', category: 'Agents', status: 'Connected (simulated)', capabilities: ['Tool discovery', 'Schema inspection'], businesses: 'Portfolio agents', lastSync: 'On demand', permissions: 'Per server', recent: '9 servers registered' },
]

export interface McpServer { id: string; name: string; transport: string; status: 'Healthy' | 'Not configured' | 'Degraded'; credential: string; tools: { name: string; desc: string; schema: string }[] }
export const MCP_SERVERS: McpServer[] = [
  { id: 'factory-core', name: 'factory-core', transport: 'HTTP', status: 'Healthy', credential: 'Internal token ••••••••', tools: [{ name: 'get_portfolio_summary', desc: 'Portfolio metrics with data-source labels', schema: '{ "scope": "string", "include_estimates": "boolean" }' }, { name: 'create_approval_request', desc: 'File a request in the Approval Center', schema: '{ "action": "string", "business_id": "string", "cost_usd": "number", "rationale": "string" }' }, { name: 'search_knowledge', desc: 'Retrieve institutional knowledge before acting', schema: '{ "query": "string", "types": "string[]" }' }] },
  { id: 'mergeboat', name: 'mergeboat', transport: 'HTTP', status: 'Healthy', credential: 'OAuth ••••••••', tools: [{ name: 'list_repository_conflicts', desc: 'Cached merge conflicts by repository', schema: '{ "repository": "string" }' }, { name: 'get_fleet_dashboard', desc: 'Open pull requests and check status', schema: '{ "workspace_id": "string" }' }] },
  { id: 'github', name: 'github', transport: 'HTTP', status: 'Healthy', credential: 'App installation ••••••••', tools: [{ name: 'create_pull_request', desc: 'Open a pull request from a branch', schema: '{ "repo": "string", "head": "string", "base": "string", "title": "string" }' }, { name: 'get_check_runs', desc: 'Check runs for a commit', schema: '{ "repo": "string", "ref": "string" }' }] },
  { id: 'vercel', name: 'vercel', transport: 'HTTP', status: 'Healthy', credential: 'OAuth ••••••••', tools: [{ name: 'create_deployment', desc: 'Create a preview deployment', schema: '{ "project": "string", "ref": "string" }' }, { name: 'get_runtime_errors', desc: 'Recent production errors', schema: '{ "project": "string", "since": "string" }' }] },
  { id: 'postpuffin', name: 'postpuffin', transport: 'HTTP', status: 'Healthy', credential: 'API key ••••••••', tools: [{ name: 'create_draft', desc: 'Create a post draft for a brand', schema: '{ "brand": "string", "channel": "string", "text": "string" }' }, { name: 'schedule_post', desc: 'Schedule an approved draft', schema: '{ "draft_id": "string", "due_at": "string" }' }] },
  { id: 'echofinch', name: 'echofinch', transport: 'HTTP', status: 'Healthy', credential: 'API key ••••••••', tools: [{ name: 'sample_prompts', desc: 'Sample AI assistant answers for a brand', schema: '{ "brand": "string", "prompts": "number" }' }] },
  { id: 'linear', name: 'linear', transport: 'HTTP', status: 'Healthy', credential: 'OAuth ••••••••', tools: [{ name: 'save_issue', desc: 'Create or update an issue', schema: '{ "team": "string", "title": "string", "description": "string" }' }] },
  { id: 'web-research', name: 'web-research', transport: 'stdio', status: 'Degraded', credential: 'None required', tools: [{ name: 'search', desc: 'Search public web sources', schema: '{ "query": "string", "recency_days": "number" }' }, { name: 'fetch_page', desc: 'Read a public page', schema: '{ "url": "string" }' }] },
  { id: 'stripe-readonly', name: 'stripe-readonly', transport: 'HTTP', status: 'Not configured', credential: 'No credential stored', tools: [{ name: 'list_subscriptions', desc: 'Active subscriptions (read-only)', schema: '{ "account": "string", "status": "string" }' }] },
]

export interface ActivityItem { id: string; time: string; agentId: string; biz: string; text: string; kind: 'done' | 'active' | 'blocked' | 'info' | 'founder'; simulated?: boolean }
export const ACTIVITY: ActivityItem[] = [
  { id: 'a1', time: '08:52', agentId: 'swe', biz: 'echofinch', text: 'Opened PR #88: cache AI query results for 6 hours', kind: 'active' },
  { id: 'a2', time: '08:40', agentId: 'finance', biz: 'echofinch', text: 'Flagged AI query budget at 94% and filed an approval request', kind: 'blocked' },
  { id: 'a3', time: '08:15', agentId: 'qa', biz: 'mergeboat', text: 'Verified flaky-test fix on preview. Checks green.', kind: 'done' },
  { id: 'a4', time: '07:30', agentId: 'swe', biz: 'postpuffin', text: 'Tested index migration on a Neon branch. Waiting for approval to run on production.', kind: 'blocked' },
  { id: 'a5', time: '07:00', agentId: 'coo', biz: 'portfolio', text: 'Published the daily executive briefing', kind: 'done' },
  { id: 'a6', time: '06:30', agentId: 'marketing', biz: 'portfolio', text: 'Checked 4 running experiments. No verified paid conversions.', kind: 'info' },
  { id: 'a7', time: '05:30', agentId: 'content', biz: 'portfolio', text: 'Drafted 9 posts across 3 brands and batched them for review', kind: 'done' },
  { id: 'a8', time: 'Yesterday', agentId: 'seo', biz: 'portfolio', text: 'Completed the weekly AI visibility analysis for 4 brands', kind: 'done' },
  { id: 'a9', time: 'Yesterday', agentId: 'sales', biz: 'mergeboat', text: 'Built a list of 40 engineering leads and drafted outreach', kind: 'done' },
  { id: 'a10', time: 'Tue', agentId: 'ops', biz: 'mergeboat', text: 'Ran the monthly business review. Recommendation: stay in Experiment.', kind: 'done' },
  { id: 'a11', time: 'Mon', agentId: 'research', biz: 'portfolio', text: 'Completed Idea of the Week research. Recommended Leakwatch (score 80).', kind: 'done' },
]

export const REMEDIATIONS = [
  { id: 'rm1', biz: 'postpuffin', type: 'Broken CI', issue: 'e2e: scheduler.spec.ts fails on main', ref: 'PR #212', status: 'open' },
  { id: 'rm2', biz: 'postpuffin', type: 'Broken CI', issue: 'Type check fails after dependency update', ref: 'PR #214', status: 'open' },
  { id: 'rm3', biz: 'mergeboat', type: 'Merge conflict', issue: 'Conflict in billing/webhooks.ts', ref: 'PR #341', status: 'open' },
  { id: 'rm4', biz: 'mergeboat', type: 'Merge conflict', issue: 'Conflict in package lockfile', ref: 'PR #339', status: 'open' },
  { id: 'rm5', biz: 'postpuffin', type: 'Production error', issue: 'Timeout on scheduling page query', ref: 'Sentry issue', status: 'open' },
  { id: 'rm6', biz: 'mergeboat', type: 'Broken CI', issue: 'Flaky test: fleet-sync.spec.ts', ref: 'PR #336', status: 'verified' },
  { id: 'rm7', biz: 'postpuffin', type: 'Merge conflict', issue: 'Conflict in calendar view', ref: 'PR #209', status: 'open' },
]

const titles: [string, string, string][] = [
  ['mergeboat', 'Blog', 'What a failing check really costs'], ['postpuffin', 'Social', 'Scheduling tip thread'], ['echofinch', 'Blog', 'How AI assistants pick the tools they recommend'],
  ['tackpin', 'Social', 'Before and after: one pin, one pull request'], ['postpuffin', 'Blog', 'A 30-day content plan in one sitting'], ['mergeboat', 'Social', 'Merge conflict heatmap'],
  ['echofinch', 'Social', 'Benchmark report teaser'], ['mergeboat', 'Newsletter', 'December engineering digest'], ['postpuffin', 'Social', 'Customer question of the week'],
  ['echofinch', 'Blog', 'AEO versus SEO: what changes'], ['tackpin', 'Blog', 'Feedback that ships itself'], ['mergeboat', 'Social', 'CI cost teardown, part 2'],
]
export const CONTENT_CALENDAR = Array.from({ length: 31 }, (_, i) => {
  const day = i + 1
  const dow = (day + 1) % 7 // Dec 1, 2026 is a Tuesday (0 = Sunday)
  const items: { biz: string; type: string; title: string; status: 'Published' | 'Scheduled' | 'Draft' }[] = []
  if (dow !== 0 && dow !== 6) {
    const a = titles[(day * 5) % titles.length]
    items.push({ biz: a[0], type: a[1], title: a[2], status: day < 3 ? 'Published' : day < 11 ? 'Scheduled' : 'Draft' })
    if (day % 2 === 0) { const b = titles[(day * 7 + 3) % titles.length]; items.push({ biz: b[0], type: b[1], title: b[2], status: day < 3 ? 'Published' : day < 8 ? 'Scheduled' : 'Draft' }) }
    if (day % 5 === 0) { const c = titles[(day + 4) % titles.length]; items.push({ biz: c[0], type: c[1], title: c[2], status: day < 3 ? 'Published' : 'Draft' }) }
  }
  return { day, dow, items }
})

export const CROSS_PROMOS = [
  { from: 'mergeboat', to: 'tackpin', idea: 'Mergeboat users file visual feedback that becomes pull requests. Bundle a Tackpin install step into Mergeboat onboarding.' },
  { from: 'postpuffin', to: 'echofinch', idea: 'Postpuffin users publishing content want to know if AI assistants cite it. Show a Echofinch visibility score beside each published article.' },
  { from: 'echofinch', to: 'postpuffin', idea: 'Echofinch finds content gaps. Offer one click to draft the missing page in Postpuffin.' },
  { from: 'founder-blog', to: 'mergeboat', idea: 'Founder build-in-public posts link to the product they describe. One post a week per product.' },
]
export const ASSET_REUSE = [
  { asset: 'CI cost teardown (Mergeboat blog)', adapted: ['Postpuffin: thread template', 'Founder blog: founder note', 'Echofinch: answer-ready FAQ'] },
  { asset: 'AI visibility benchmark (Echofinch report)', adapted: ['Postpuffin: 5 social cuts', 'Mergeboat: developer-tool edition', 'Tackpin: comparison snippet'] },
]
