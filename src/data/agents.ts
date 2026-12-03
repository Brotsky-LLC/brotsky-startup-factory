import type { Autonomy } from './core'

export interface Agent {
  id: string
  role: string
  tier: 'portfolio' | 'manager' | 'specialist'
  reportsTo: string
  shared: boolean
  businesses: string[] | 'all'
  responsibilities: string[]
  objective: string
  tools: string[]
  mcp: string[]
  autonomy: Autonomy
  spendLimit: number
  /** Null in live mode until real runs exist. */
  spentMo: number | null
  runs30: number | null
  unassisted: number | null
  permissions: string[]
  approvalRules: string[]
  escalation: string[]
  status: 'active' | 'idle' | 'paused'
  state?: 'template' | 'suggested' | 'adopted'
  suggestedBy?: string | null
}

const all = 'all' as const
export const AGENTS: Agent[] = [
  { id: 'coo', role: 'Chief Operating Agent', tier: 'portfolio', reportsTo: 'founder', shared: true, businesses: all, responsibilities: ['Compile the daily executive briefing', 'Route work to agents and resolve conflicts', 'Decide what reaches the founder'], objective: 'Keep founder decisions under 10 a week without hiding risk', tools: ['Startup Factory', 'Linear', 'Gmail'], mcp: ['factory-core', 'linear'], autonomy: 3, spendLimit: 120, spentMo: 71, runs30: 212, unassisted: 91, permissions: ['Read all business data', 'Create tasks', 'Pause routines'], approvalRules: ['Any spend above an agent limit', 'Any external publication'], escalation: ['Unresolved blocker for 24 hours', 'Agent exceeds 80% of its limit'], status: 'active' },
  { id: 'research', role: 'Market Research Analyst', tier: 'portfolio', reportsTo: 'coo', shared: true, businesses: all, responsibilities: ['Run the weekly Idea of the Week research', 'Separate evidence from assumptions', 'Track competitor changes'], objective: 'Deliver ten scored opportunities every Monday', tools: ['Web research', 'GitHub', 'AI visibility tool'], mcp: ['web-research', 'github'], autonomy: 4, spendLimit: 60, spentMo: 34, runs30: 58, unassisted: 97, permissions: ['Read public web', 'Write to knowledge base'], approvalRules: ['None inside its research budget'], escalation: ['Conflicting evidence on a top-3 opportunity'], status: 'active' },
  { id: 'strategist', role: 'Business Strategist', tier: 'portfolio', reportsTo: 'coo', shared: true, businesses: all, responsibilities: ['Write launch plans', 'Model pricing and positioning', 'Prepare portfolio reviews'], objective: 'One go or no-go recommendation a week with stated criteria', tools: ['Startup Factory', 'QuickBooks'], mcp: ['factory-core'], autonomy: 2, spendLimit: 40, spentMo: 18, runs30: 24, unassisted: 79, permissions: ['Read finance', 'Draft plans'], approvalRules: ['All recommendations need founder decision'], escalation: ['Business misses a review milestone'], status: 'active' },
  { id: 'finance', role: 'Financial Analyst', tier: 'portfolio', reportsTo: 'coo', shared: true, businesses: all, responsibilities: ['Reconcile costs by business', 'Allocate shared expenses', 'Write the monthly capital allocation recommendation'], objective: 'Close monthly numbers by the 3rd with zero unlabeled estimates', tools: ['QuickBooks', 'Stripe', 'Vercel', 'Neon'], mcp: ['factory-core', 'stripe-readonly'], autonomy: 2, spendLimit: 25, spentMo: 12, runs30: 31, unassisted: 84, permissions: ['Read-only finance and billing'], approvalRules: ['Cannot move money', 'Cannot issue refunds'], escalation: ['Budget utilization above 90%', 'Unexplained cost change above 20%'], status: 'active' },
  { id: 'ops', role: 'Operations Manager', tier: 'manager', reportsTo: 'coo', shared: true, businesses: all, responsibilities: ['Run monthly business reviews', 'Maintain playbooks', 'Capture lessons after each execution'], objective: 'Every playbook run ends with a recorded lesson', tools: ['Startup Factory', 'Linear'], mcp: ['factory-core', 'linear'], autonomy: 3, spendLimit: 40, spentMo: 22, runs30: 47, unassisted: 88, permissions: ['Edit playbooks (draft versions)', 'Schedule routines'], approvalRules: ['Publishing a new playbook version'], escalation: ['Playbook fails twice in a row'], status: 'active' },
  { id: 'pm', role: 'Product Manager', tier: 'manager', reportsTo: 'coo', shared: true, businesses: ['tackpin', 'mergeboat', 'echofinch', 'postpuffin'], responsibilities: ['Turn feedback into prioritized roadmap items', 'Write specs for coding agents', 'Triage product feedback'], objective: 'Keep each roadmap to three active bets', tools: ['Feedback tool', 'Linear', 'GitHub'], mcp: ['linear', 'github'], autonomy: 3, spendLimit: 50, spentMo: 27, runs30: 66, unassisted: 82, permissions: ['Create issues', 'Edit roadmaps'], approvalRules: ['Pricing or packaging changes'], escalation: ['Feedback item mentions churn or refund'], status: 'active' },
  { id: 'swe', role: 'Software Engineer', tier: 'specialist', reportsTo: 'pm', shared: true, businesses: all, responsibilities: ['Implement roadmap items', 'Fix broken CI and merge conflicts', 'Run dependency maintenance'], objective: 'Merge-ready pull requests with passing checks', tools: ['GitHub', 'Vercel', 'Neon'], mcp: ['github', 'vercel'], autonomy: 3, spendLimit: 260, spentMo: 204, runs30: 318, unassisted: 86, permissions: ['Push branches', 'Open pull requests', 'Preview deployments'], approvalRules: ['Merging to production branches', 'Database migrations', 'Auth or billing code'], escalation: ['Same check fails three times', 'Change touches secrets'], status: 'active' },
  { id: 'qa', role: 'QA Engineer', tier: 'specialist', reportsTo: 'pm', shared: true, businesses: all, responsibilities: ['Write and run unit and Playwright tests', 'Verify accessibility and responsive layouts', 'Verify agent fixes before merge'], objective: 'No unverified agent change reaches production', tools: ['GitHub', 'Playwright'], mcp: ['github'], autonomy: 4, spendLimit: 80, spentMo: 49, runs30: 174, unassisted: 95, permissions: ['Run test suites', 'Comment on pull requests'], approvalRules: ['None. Can block, cannot merge.'], escalation: ['Flaky test rate above 5%'], status: 'active' },
  { id: 'devops', role: 'DevOps Engineer', tier: 'specialist', reportsTo: 'pm', shared: true, businesses: all, responsibilities: ['Provision infrastructure for launches', 'Watch deployment health and production errors', 'Review infrastructure cost weekly'], objective: 'Healthy deploys and flat infrastructure cost per business', tools: ['Vercel', 'Neon', 'Sentry', 'GitHub'], mcp: ['vercel', 'neon', 'sentry'], autonomy: 3, spendLimit: 90, spentMo: 41, runs30: 96, unassisted: 90, permissions: ['Create preview and production projects', 'Read logs'], approvalRules: ['Domain purchases', 'Plan upgrades', 'Production environment variables'], escalation: ['Error rate doubles', 'Any rollback'], status: 'active' },
  { id: 'marketing', role: 'Marketing Manager', tier: 'manager', reportsTo: 'coo', shared: true, businesses: all, responsibilities: ['Own the cross-business content calendar', 'Plan campaigns and cross-promotion', 'Report results in revenue terms'], objective: 'One acquisition experiment live per business', tools: ['Content tool', 'AI visibility tool', 'Google Analytics'], mcp: ['ga4'], autonomy: 3, spendLimit: 150, spentMo: 96, runs30: 88, unassisted: 81, permissions: ['Schedule drafts', 'Read analytics'], approvalRules: ['Paid campaigns', 'Publishing external content'], escalation: ['Experiment spends 80% of budget with no qualified lead'], status: 'active' },
  { id: 'content', role: 'Content Creator', tier: 'specialist', reportsTo: 'marketing', shared: true, businesses: ['postpuffin', 'echofinch', 'mergeboat', 'tackpin'], responsibilities: ['Draft posts, blog articles and launch copy', 'Adapt assets across brands'], objective: 'Daily drafts ready for review by 8 AM', tools: ['Content tool'], mcp: [], autonomy: 3, spendLimit: 70, spentMo: 52, runs30: 143, unassisted: 77, permissions: ['Create drafts'], approvalRules: ['Publishing under any brand'], escalation: ['Draft rejected twice'], status: 'active' },
  { id: 'seo', role: 'SEO and AEO Specialist', tier: 'specialist', reportsTo: 'marketing', shared: true, businesses: all, responsibilities: ['Track organic and AI search visibility', 'Generate SEO pages, sitemaps and structured data', 'Recommend content opportunities'], objective: 'Raise AI visibility score for each business quarter over quarter', tools: ['AI visibility tool', 'Google Search Console'], mcp: ['gsc'], autonomy: 4, spendLimit: 60, spentMo: 38, runs30: 72, unassisted: 93, permissions: ['Read search data', 'Open content pull requests'], approvalRules: ['None inside policy'], escalation: ['Visibility drops 20% week over week'], status: 'active' },
  { id: 'sales', role: 'Sales Research Agent', tier: 'specialist', reportsTo: 'marketing', shared: true, businesses: ['mergeboat', 'echofinch'], responsibilities: ['Build qualified lead lists', 'Draft outreach for review', 'Log replies and objections'], objective: 'Forty qualified leads per approved experiment', tools: ['Gmail', 'Web research'], mcp: ['web-research', 'gmail-drafts'], autonomy: 2, spendLimit: 40, spentMo: 19, runs30: 28, unassisted: 68, permissions: ['Create email drafts only'], approvalRules: ['Sending any outreach'], escalation: ['Reply asks for pricing or a contract'], status: 'idle' },
  { id: 'success', role: 'Customer Success Agent', tier: 'specialist', reportsTo: 'ops', shared: true, businesses: ['postpuffin'], responsibilities: ['Answer support questions from documentation', 'Summarize customer feedback weekly', 'Flag churn risk'], objective: 'First response under one hour during business hours', tools: ['Gmail', 'Feedback tool'], mcp: ['gmail-drafts'], autonomy: 2, spendLimit: 30, spentMo: 9, runs30: 17, unassisted: 62, permissions: ['Draft replies'], approvalRules: ['Refunds', 'Any reply about billing disputes'], escalation: ['Refund request', 'Legal or security question'], status: 'idle' },
]

export interface Routine {
  id: string
  name: string
  schedule: string
  trigger: string
  condition: string
  agentId: string
  budget: number
  autonomy: Autonomy
  enabled: boolean
  lastRun: string | null
  nextRun: string
  notify: string
  scope: string
  state?: 'template' | 'suggested' | 'adopted'
  suggestedBy?: string | null
}

export const ROUTINES: Routine[] = [
  { id: 'r-brief', name: 'Daily executive briefing', schedule: 'Every day, 7:00 AM', trigger: 'Schedule', condition: 'Always', agentId: 'coo', budget: 1.5, autonomy: 4, enabled: true, lastRun: 'Today 7:00 AM', nextRun: 'Tomorrow 7:00 AM', notify: 'Command Center', scope: 'Portfolio' },
  { id: 'r-idea', name: 'Weekly Idea of the Week research', schedule: 'Mondays, 6:00 AM', trigger: 'Schedule', condition: 'Skip rejected ideas without new evidence', agentId: 'research', budget: 12, autonomy: 4, enabled: true, lastRun: 'Mon Nov 30', nextRun: 'Mon Dec 7', notify: 'Approvals', scope: 'Portfolio' },
  { id: 'r-pr', name: 'Continuous pull request maintenance', schedule: 'Continuous', trigger: 'CI check failed or merge conflict detected', condition: 'Not auth, billing or migration code', agentId: 'swe', budget: 6, autonomy: 3, enabled: true, lastRun: '14 minutes ago', nextRun: 'On next event', notify: 'Only on failure', scope: 'All software businesses' },
  { id: 'r-content', name: 'Daily marketing content generation', schedule: 'Every day, 5:30 AM', trigger: 'Schedule', condition: 'Calendar slot is empty', agentId: 'content', budget: 3, autonomy: 3, enabled: true, lastRun: 'Today 5:30 AM', nextRun: 'Tomorrow 5:30 AM', notify: 'Approvals (batched)', scope: 'All brands' },
  { id: 'r-aeo', name: 'Weekly AI visibility analysis', schedule: 'Wednesdays, 6:00 AM', trigger: 'Schedule', condition: 'Always', agentId: 'seo', budget: 8, autonomy: 4, enabled: true, lastRun: 'Wed Dec 2', nextRun: 'Wed Dec 9', notify: 'Weekly digest', scope: 'All brands' },
  { id: 'r-acq', name: 'Daily customer acquisition monitoring', schedule: 'Every day, 6:30 AM', trigger: 'Schedule', condition: 'Business has a running experiment', agentId: 'marketing', budget: 2, autonomy: 4, enabled: true, lastRun: 'Today 6:30 AM', nextRun: 'Tomorrow 6:30 AM', notify: 'Only on change', scope: 'Businesses acquiring customers' },
  { id: 'r-cost', name: 'Weekly infrastructure cost review', schedule: 'Fridays, 4:00 PM', trigger: 'Schedule', condition: 'Always', agentId: 'devops', budget: 2, autonomy: 2, enabled: true, lastRun: 'Fri Nov 27', nextRun: 'Fri Dec 4', notify: 'Briefing', scope: 'Portfolio' },
  { id: 'r-review', name: 'Monthly business performance reviews', schedule: '1st of each month', trigger: 'Schedule', condition: 'Business is past Launched', agentId: 'ops', budget: 15, autonomy: 2, enabled: true, lastRun: 'Tue Dec 1', nextRun: 'Fri Jan 1', notify: 'Approvals', scope: 'Per business' },
]

export const LOG_TEMPLATES: { agentId: string; biz: string; text: string; kind: 'done' | 'active' | 'info' }[] = [
  { agentId: 'swe', biz: 'postpuffin', text: 'Rebased PR #212 onto main and re-ran checks', kind: 'done' },
  { agentId: 'qa', biz: 'mergeboat', text: 'Playwright suite passed on preview deployment (48 of 48)', kind: 'done' },
  { agentId: 'seo', biz: 'echofinch', text: 'Sampled 40 AI assistant prompts for brand mentions', kind: 'info' },
  { agentId: 'content', biz: 'postpuffin', text: 'Drafted 3 posts for tomorrow. Waiting in the batched approval.', kind: 'active' },
  { agentId: 'devops', biz: 'mergeboat', text: 'Checked production error rate: within baseline', kind: 'info' },
  { agentId: 'swe', biz: 'gridline', text: 'Merged dependency update after green checks (policy: auto-merge patch releases)', kind: 'done' },
  { agentId: 'marketing', biz: 'tackpin', text: 'Compared directory candidates for a listing sprint', kind: 'active' },
  { agentId: 'finance', biz: 'portfolio', text: 'Reconciled AI spend against provider usage export', kind: 'done' },
  { agentId: 'coo', biz: 'portfolio', text: 'Suppressed 6 routine notifications under existing policies', kind: 'info' },
  { agentId: 'pm', biz: 'tackpin', text: 'Grouped 5 feedback pins into one roadmap item', kind: 'done' },
  { agentId: 'swe', biz: 'echofinch', text: 'Opened PR #88: cache AI query results for 6 hours', kind: 'active' },
  { agentId: 'research', biz: 'portfolio', text: 'Logged a competitor pricing change to the knowledge base', kind: 'info' },
]

// Agent and routine work runs inside AI subscriptions through MCP, so there is no metered model spend to report.
AGENTS.forEach((a) => { a.spentMo = 0 })
ROUTINES.forEach((r) => { r.budget = 0 })
