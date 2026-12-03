// Opportunity research in this prototype is sample content. Source lines describe the kind of
// signal the research engine would cite. They are placeholders, not retrieved citations.

export const CRITERIA = [
  { key: 'pain', label: 'Demonstrated customer pain', weight: 25 },
  { key: 'wtp', label: 'Willingness to pay', weight: 20 },
  { key: 'acq', label: 'Customer acquisition potential', weight: 20 },
  { key: 'speed', label: 'Speed to launch', weight: 15 },
  { key: 'eco', label: 'Ecosystem compatibility', weight: 10 },
  { key: 'maint', label: 'Low ongoing maintenance', weight: 10 },
] as const
export type CriterionKey = (typeof CRITERIA)[number]['key']

export type Claim = { text: string; basis: 'evidence' | 'assumption'; source?: string }
export type OppStatus = 'new' | 'saved' | 'researching' | 'rejected' | 'approved'

export interface Opportunity {
  id: string
  name: string
  concept: string
  problem: string
  icp: string
  signal: string
  scores: Record<CriterionKey, number>
  demand: Claim[]
  competitors: { name: string; note: string }[]
  wtp: Claim[]
  pricing: string
  market: Claim
  acquisition: string[]
  devEffort: string
  opCost: string
  maintenance: string
  reuse: string[]
  ecosystem: string[]
  risks: Claim[]
  experiment: { name: string; budget: number; days: number; steps: string[]; success: string[]; failure: string[] }
  status: OppStatus
  depth: 'deep' | 'scan'
  week: number
  bizId?: string
}

export const weighted = (s: Record<CriterionKey, number>) => Math.round(CRITERIA.reduce((t, c) => t + (s[c.key] * c.weight) / 100, 0))

const scan = (o: Partial<Opportunity> & Pick<Opportunity, 'id' | 'name' | 'concept' | 'problem' | 'icp' | 'signal' | 'scores' | 'pricing'>): Opportunity => ({
  demand: [
    { text: `Recurring complaints match the problem: ${o.problem.toLowerCase()}`, basis: 'evidence', source: 'Community thread pattern (placeholder citation)' },
    { text: 'Volume of complaints suggests more than a niche annoyance.', basis: 'assumption' },
  ],
  competitors: [{ name: 'Incumbent tools', note: 'Cover part of the workflow. Not yet researched in depth.' }],
  wtp: [{ text: 'Adjacent tools charge monthly subscriptions in this range.', basis: 'assumption' }],
  market: { text: 'Not sized yet. Surface scan only.', basis: 'assumption' },
  acquisition: ['Developer communities', 'Software directories', 'Cross-promotion inside the portfolio'],
  devEffort: '1 to 2 weeks on the shared SaaS starter (estimate)',
  opCost: '$40 to $90 a month (estimate)',
  maintenance: 'Low to medium. Depends on third-party API stability.',
  reuse: ['Shared SaaS starter', 'Gridline', 'Stripe billing playbook'],
  ecosystem: ['Mergeboat for engineering operations', 'Postpuffin for launch content', 'Echofinch for AI visibility'],
  risks: [{ text: 'Demand evidence is thin. Needs deeper research before any spend.', basis: 'assumption' }],
  experiment: { name: 'Landing page smoke test', budget: 40, days: 7, steps: ['Publish a one-page offer', 'Post in two relevant communities', 'Measure waitlist sign-ups with a pricing question'], success: ['15 or more qualified sign-ups'], failure: ['Fewer than 5 sign-ups'] },
  status: 'new', depth: 'scan', week: 49,
  ...o,
})

export const OPPORTUNITIES: Opportunity[] = [
  {
    id: 'opp-leakwatch', name: 'Leakwatch', bizId: 'leakwatch', week: 49, depth: 'deep', status: 'new',
    concept: 'Continuous reconciliation between Stripe subscriptions and in-app entitlements. Alerts when someone has access without paying, pays without access, or when a payment flow silently breaks.',
    problem: 'Subscription state and application entitlements drift apart after failed webhooks, plan changes, refunds and manual overrides. Founders find out from an angry customer or never.',
    icp: 'Solo founders and small SaaS teams (1 to 15 people) billing through Stripe with home-built entitlement logic.',
    signal: 'Found in the portfolio’s own products while auditing webhook handling, then matched to recurring community complaints.',
    scores: { pain: 84, wtp: 78, acq: 70, speed: 82, eco: 95, maint: 72 },
    demand: [
      { text: 'the portfolio’s own products need a manual check to confirm that plan state matches Stripe after webhook failures.', basis: 'evidence', source: 'Internal: portfolio integration audit playbook' },
      { text: 'Founders repeatedly describe users keeping paid access after cancellation or failed renewal.', basis: 'evidence', source: 'Community thread pattern, indie SaaS forums (placeholder citation)' },
      { text: 'Open issues in billing starter kits ask for webhook replay and entitlement reconciliation.', basis: 'evidence', source: 'GitHub issue pattern (placeholder citation)' },
      { text: 'Most small teams lose 1 to 5 percent of revenue to drift.', basis: 'assumption' },
    ],
    competitors: [
      { name: 'Stripe Sigma and Revenue Recovery', note: 'Strong on failed payments. Does not see application entitlements.' },
      { name: 'Billing analytics dashboards', note: 'Report on MRR and churn. Do not reconcile access against billing.' },
      { name: 'In-house scripts', note: 'The real incumbent. Usually a cron job nobody maintains.' },
    ],
    wtp: [
      { text: 'Recovery tools price as a share of recovered revenue or $50 to $250 a month, so a budget line exists.', basis: 'evidence', source: 'Public pricing pages of adjacent tools (placeholder citation)' },
      { text: 'Founders will pay $49 a month before they have seen a leak in their own data.', basis: 'assumption' },
    ],
    pricing: '$49 a month up to $20k MRR monitored, $149 a month above. Free one-time audit as the entry offer.',
    market: { text: 'Hundreds of thousands of businesses bill subscriptions through Stripe. The reachable segment for a solo operator is far smaller and is not sized yet.', basis: 'assumption' },
    acquisition: ['Free “leak audit” that shows a dollar figure before asking for payment', 'Technical posts on webhook failure modes, distributed through Postpuffin', 'Listings in SaaS and Stripe app directories', 'Cross-promotion to Mergeboat, Echofinch and Postpuffin users'],
    devEffort: '6 to 9 agent-days on the shared SaaS starter. Stripe read-only connection, entitlement adapter, reconciliation job, alerting. (estimate)',
    opCost: '$55 to $85 a month at launch: hosting, database, email, AI summaries. (estimate)',
    maintenance: 'Medium. Stripe API versions and customer entitlement schemas change. Read-only scope limits blast radius.',
    reuse: ['Shared SaaS starter template', 'Stripe subscription billing playbook', 'Gridline for the findings grid', 'Clerk authentication setup', 'Portfolio integration audit playbook'],
    ecosystem: ['Audits billing for Mergeboat, Echofinch, Postpuffin and Tackpin from day one', 'Gives Startup Factory a verified revenue feed for every business', 'Adds a “revenue integrity” capability to the launch checklist'],
    risks: [
      { text: 'No customer has paid or committed to pay. Demand is unvalidated.', basis: 'evidence', source: 'Internal: no experiment run yet' },
      { text: 'Stripe could extend first-party entitlement features and close the gap.', basis: 'assumption' },
      { text: 'Customers must trust a new vendor with billing data. Security review is a launch gate.', basis: 'assumption' },
      { text: 'Every customer models entitlements differently, which may make onboarding slow.', basis: 'assumption' },
    ],
    experiment: {
      name: 'Free leak-audit offer with pricing commitment', budget: 50, days: 7,
      steps: ['Publish a landing page with the $49 a month offer and a free audit waitlist', 'Run the audit script against the portfolio’s own four products as proof', 'Post the write-up in three founder communities', 'Send 25 direct messages to founders who posted about billing bugs', 'Ask every sign-up one question: what would you pay to catch this automatically?'],
      success: ['20 or more waitlist sign-ups from non-affiliated founders', '5 or more state a price at or above $29 a month', '3 or more agree to a 20-minute call'],
      failure: ['Fewer than 8 sign-ups in 7 days', 'No one states a price at or above $29 a month'],
    },
  },
  {
    id: 'opp-agentledger', name: 'AgentLedger', week: 49, depth: 'deep', status: 'new',
    concept: 'Spend tracking and budgets for AI agents. Attributes model and tool costs to an agent, a task and a business.',
    problem: 'Teams running coding and operations agents cannot say what each agent costs per outcome.',
    icp: 'Small teams running multiple AI agents in production across more than one product.',
    signal: 'Missing capability inside Startup Factory itself: per-agent cost attribution is manual today.',
    scores: { pain: 74, wtp: 66, acq: 62, speed: 70, eco: 90, maint: 60 },
    demand: [
      { text: 'Startup Factory needs this for its own agents. Costs are reconciled by hand each week.', basis: 'evidence', source: 'Internal: weekly infrastructure cost review' },
      { text: 'Developers report surprise invoices after agent loops.', basis: 'evidence', source: 'Community thread pattern (placeholder citation)' },
      { text: 'Buyers want a standalone tool rather than a gateway feature.', basis: 'assumption' },
    ],
    competitors: [{ name: 'LLM gateways and observability tools', note: 'Track tokens well. Weak on business-level attribution and budgets.' }, { name: 'Provider usage dashboards', note: 'One provider at a time, no agent concept.' }],
    wtp: [{ text: 'Observability tools in this space charge from $20 to $200 a month for small teams.', basis: 'evidence', source: 'Public pricing pages (placeholder citation)' }, { text: 'Cost control alone justifies a separate subscription.', basis: 'assumption' }],
    pricing: '$29 a month for one workspace, $99 a month for teams.',
    market: { text: 'Growing with agent adoption. Not sized.', basis: 'assumption' },
    acquisition: ['Open-source SDK wrapper', 'Posts on agent cost blowups', 'MCP server directory listings'],
    devEffort: '8 to 12 agent-days (estimate)', opCost: '$60 to $110 a month (estimate)',
    maintenance: 'Medium to high. Provider pricing tables change often.',
    reuse: ['Shared SaaS starter', 'Gridline', 'Startup Factory agent run schema'],
    ecosystem: ['Feeds AI execution cost into Startup Factory finance', 'Gives every business a per-agent budget'],
    risks: [{ text: 'Gateways may bundle this for free.', basis: 'assumption' }, { text: 'Crowded category with funded players.', basis: 'evidence', source: 'Competitor scan (placeholder citation)' }],
    experiment: { name: 'Open-source cost wrapper with hosted waitlist', budget: 30, days: 10, steps: ['Publish the wrapper', 'Add a hosted dashboard waitlist', 'Measure stars to waitlist conversion'], success: ['25 waitlist sign-ups', '3 teams share a real invoice'], failure: ['Under 8 sign-ups'] },
  },
  {
    id: 'opp-envdrift', name: 'EnvDrift', week: 49, depth: 'deep', status: 'new',
    concept: 'Detects environment variable and secret drift between preview, staging and production across Vercel projects.',
    problem: 'Deploys break or silently misbehave because one environment is missing a variable or holds a stale value.',
    icp: 'Teams with five or more Vercel projects and no platform engineer.',
    signal: 'Hit repeatedly while launching portfolio products from the shared starter.',
    scores: { pain: 70, wtp: 52, acq: 58, speed: 88, eco: 85, maint: 78 },
    demand: [
      { text: 'Three of the last five portfolio launches had a missing-variable incident.', basis: 'evidence', source: 'Internal: launch retrospectives (sample)' },
      { text: 'Frequent support questions about preview versus production mismatches.', basis: 'evidence', source: 'Community thread pattern (placeholder citation)' },
      { text: 'Teams will adopt an external tool for this instead of a script.', basis: 'assumption' },
    ],
    competitors: [{ name: 'Secrets managers', note: 'Solve storage and sync. Heavy for small teams.' }, { name: 'Platform-native checks', note: 'Improving. Could close the gap.' }],
    wtp: [{ text: 'Low. Most teams see this as a script, not a product.', basis: 'assumption' }],
    pricing: '$15 a month per team, or free as a Mergeboat feature.',
    market: { text: 'Small as a standalone product. Stronger as a feature.', basis: 'assumption' },
    acquisition: ['Ship as a Mergeboat check first', 'Vercel integration marketplace'],
    devEffort: '3 to 4 agent-days (estimate)', opCost: 'Under $30 a month (estimate)', maintenance: 'Low.',
    reuse: ['Mergeboat check framework', 'Vercel integration credentials'],
    ecosystem: ['Becomes a launch-checklist gate for every new business', 'Strengthens Mergeboat instead of adding a new brand'],
    risks: [{ text: 'Weak willingness to pay as a standalone product.', basis: 'assumption' }],
    experiment: { name: 'Ship as a Mergeboat check and measure activation', budget: 0, days: 14, steps: ['Build the check', 'Enable for Mergeboat users', 'Measure opt-in'], success: ['30% of active Mergeboat workspaces enable it'], failure: ['Under 10% enable it'] },
  },
  scan({ id: 'opp-changelogpilot', name: 'ChangelogPilot', concept: 'Turns merged pull requests into customer-facing release notes and changelog pages.', problem: 'Release notes are skipped because writing them is tedious.', icp: 'Product teams shipping weekly without a technical writer.', signal: 'Expensive manual workflow seen in Mergeboat users.', scores: { pain: 58, wtp: 55, acq: 60, speed: 85, eco: 88, maint: 80 }, pricing: '$19 a month per product' }),
  scan({ id: 'opp-directorydash', name: 'DirectoryDash', concept: 'Submits a SaaS product to software directories and tracks listing status and referral traffic.', problem: 'Directory submission is repetitive and nobody tracks which listings produce sign-ups.', icp: 'Indie founders in their launch month.', signal: 'Demo Holdings repeats this by hand for every launch.', scores: { pain: 62, wtp: 60, acq: 72, speed: 78, eco: 80, maint: 55 }, pricing: '$79 one-time per launch' }),
  scan({ id: 'opp-reviewradar', name: 'ReviewRadar', concept: 'Monitors negative reviews of competitors and surfaces switch-intent leads.', problem: 'Unhappy customers of competitors are visible in public but hard to find at the right moment.', icp: 'B2B SaaS founders doing their own sales.', signal: 'Negative software review patterns.', scores: { pain: 60, wtp: 68, acq: 55, speed: 60, eco: 62, maint: 45 }, pricing: '$59 a month' }),
  scan({ id: 'opp-cronsentinel', name: 'CronSentinel', concept: 'Heartbeat monitoring for scheduled jobs and recurring AI routines, with cost and output checks.', problem: 'Scheduled jobs fail silently, and AI routines can succeed while producing nothing useful.', icp: 'Teams running scheduled agents.', signal: 'Missing capability inside Startup Factory routines.', scores: { pain: 64, wtp: 50, acq: 48, speed: 86, eco: 82, maint: 76 }, pricing: '$12 a month' }),
  scan({ id: 'opp-webhookwitness', name: 'WebhookWitness', concept: 'Records, replays and audits inbound webhooks from Stripe, Clerk and GitHub.', problem: 'Dropped webhooks cause data drift that is hard to debug after the fact.', icp: 'Backend developers at small SaaS companies.', signal: 'GitHub issues and developer pain points. Overlaps with Leakwatch.', scores: { pain: 66, wtp: 54, acq: 52, speed: 80, eco: 78, maint: 70 }, pricing: '$25 a month' }),
  scan({ id: 'opp-a11ypatrol', name: 'A11yPatrol', concept: 'Continuous accessibility regression checks on every preview deployment.', problem: 'Accessibility regressions ship unnoticed between audits.', icp: 'Agencies and SaaS teams with compliance exposure.', signal: 'Regulatory change: accessibility enforcement dates.', scores: { pain: 55, wtp: 62, acq: 44, speed: 72, eco: 70, maint: 68 }, pricing: '$39 a month per site' }),
  scan({ id: 'opp-onboardlens', name: 'OnboardLens', concept: 'Diagnoses where new users drop out of onboarding and proposes fixes.', problem: 'Sign-ups do not activate and founders do not know which step loses them.', icp: 'Early SaaS with sign-ups but weak activation.', signal: 'Problem seen in the portfolio’s own funnels.', scores: { pain: 68, wtp: 58, acq: 50, speed: 55, eco: 74, maint: 58 }, pricing: '$49 a month' }),
  scan({ id: 'opp-statusscribe', name: 'StatusScribe', week: 46, status: 'rejected', concept: 'AI-written incident updates for status pages.', problem: 'Incident communication is slow and inconsistent.', icp: 'Small SaaS teams.', signal: 'Emerging trend.', scores: { pain: 40, wtp: 42, acq: 38, speed: 80, eco: 50, maint: 75 }, pricing: '$15 a month' }),
]

export interface WeeklyRecord {
  week: number
  date: string
  idea: string
  oppId?: string
  score: number
  recommendation: 'Go' | 'No-go' | 'Go, as a feature'
  decision: 'Pending' | 'Approved' | 'Rejected' | 'Deferred'
  experiment: string
  budget: number
  spent: number | null
  outcome: string
  lesson: string
}

/** Sample archive that shows how the weekly routine learns. Not real history. */
export const WEEKLY_ARCHIVE: WeeklyRecord[] = [
  { week: 49, date: 'Mon Nov 30, 2026', idea: 'Leakwatch', oppId: 'opp-leakwatch', score: 80, recommendation: 'Go', decision: 'Pending', experiment: 'Free leak-audit offer with pricing commitment', budget: 50, spent: null, outcome: 'Awaiting your decision', lesson: '' },
  { week: 48, date: 'Mon Nov 23, 2026', idea: 'DirectoryDash', oppId: 'opp-directorydash', score: 68, recommendation: 'Go', decision: 'Deferred', experiment: 'Concierge directory submission for 3 founders', budget: 60, spent: null, outcome: 'Deferred. Run it as an internal playbook first.', lesson: 'Things Demo Holdings does by hand for every launch should become a playbook before they become a product.' },
  { week: 47, date: 'Mon Nov 16, 2026', idea: 'ChangelogPilot', oppId: 'opp-changelogpilot', score: 69, recommendation: 'Go, as a feature', decision: 'Approved', experiment: 'Ship as a Mergeboat feature flag', budget: 0, spent: 0, outcome: 'Experiment running inside Mergeboat', lesson: 'High ecosystem fit with low standalone willingness to pay points to a feature, not a company.' },
  { week: 46, date: 'Mon Nov 9, 2026', idea: 'StatusScribe', oppId: 'opp-statusscribe', score: 51, recommendation: 'No-go', decision: 'Rejected', experiment: 'None', budget: 0, spent: 0, outcome: 'Rejected before spend', lesson: 'Rejected: weak pain evidence. Do not resurface unless incident tooling complaints rise materially.' },
]
