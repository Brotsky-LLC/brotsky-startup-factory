// All data in this file is prototype sample data. Revenue and paying-customer figures for
// existing businesses are intentionally null ("not connected") rather than invented.

export const STAGES = [
  'Discovered', 'Researching', 'Validating', 'Awaiting Approval', 'Planning', 'Building', 'Quality Assurance',
  'Ready to Launch', 'Launched', 'Acquiring Customers', 'Revenue Generating', 'Scaling', 'Autonomous Operations', 'Paused', 'Sunset',
] as const
export type Stage = (typeof STAGES)[number]

export const STAGE_PHASE: Record<Stage, 'create' | 'build' | 'grow' | 'end'> = {
  Discovered: 'create', Researching: 'create', Validating: 'create', 'Awaiting Approval': 'create',
  Planning: 'build', Building: 'build', 'Quality Assurance': 'build', 'Ready to Launch': 'build',
  Launched: 'grow', 'Acquiring Customers': 'grow', 'Revenue Generating': 'grow', Scaling: 'grow', 'Autonomous Operations': 'grow',
  Paused: 'end', Sunset: 'end',
}

export type EntityKind = 'parent' | 'orchestrator' | 'owned' | 'internal' | 'managed' | 'channel' | 'proposed' | 'client' | 'external'
export const PROJECT_STATUSES = ['Planned', 'Active', 'Blocked', 'Done', 'Archived'] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]
export type ProjectSubject = { id: string; kind: 'business' | 'external' }
export const TAG_RECORD_KINDS = ['business', 'external', 'project', 'knowledge'] as const
export type TagRecordKind = (typeof TAG_RECORD_KINDS)[number]
export const KIND_LABEL: Record<EntityKind, string> = {
  parent: 'Parent company', orchestrator: 'Orchestration layer', owned: 'Owned business', internal: 'Internal infrastructure', managed: 'Managed business',
  channel: 'Distribution channel', proposed: 'Proposed venture', client: 'Consulting client', external: 'External relationship',
}

export type Autonomy = 1 | 2 | 3 | 4
export const AUTONOMY: Record<Autonomy, { short: string; label: string; desc: string }> = {
  1: { short: 'L1', label: 'Observe and report', desc: 'Agents watch and summarize. Nothing changes without you.' },
  2: { short: 'L2', label: 'Recommend actions', desc: 'Agents propose specific actions. You decide and execute.' },
  3: { short: 'L3', label: 'Execute after approval', desc: 'Agents prepare the work and run it once you approve.' },
  4: { short: 'L4', label: 'Autonomous within policy', desc: 'Agents act on their own inside spending and permission policies.' },
}

export type Health = 'healthy' | 'watch' | 'at-risk' | 'unknown'
export type ReviewClass = 'Growth' | 'Maintain' | 'Experiment' | 'Sunset'

export interface Business {
  id: string
  name: string
  kind: EntityKind
  url?: string
  /** Uploaded icon that overrides the app icon found at url. */
  iconUrl?: string
  mark: string
  hue: number
  tagline: string
  description: string
  ecosystemRole: string
  stage: Stage
  /** Computed from when the business entered its stage. */
  daysInStage: number
  /** Null = not measured. */
  progress: number | null
  autonomy: Autonomy
  health: Health
  reviewClass: ReviewClass
  /** Explicit review schedule. Missing or null means this business inherits the portfolio schedule. */
  reviewMilestoneDays?: number[] | null
  /** Null = no budget set. */
  budget: number | null
  /** Null = costs not known yet. */
  costs: { infra: number; ai: number; marketing: number; tools: number } | null
  costsBasis?: 'actual' | 'estimate' | null
  /** Revenue source connected? When false, revenue and customers display as unknown. */
  revenueConnected: boolean
  mrr: number | null
  customers: number | null
  /** Null = not recorded. */
  founderHours: number | null
  agentIds: string[]
  blockers: string[]
  nextAction: string
  ageDays: number | null
  objectives: string[]
  risks: string[]
  /** Null until an integration or AI client reports growth metrics. */
  growth: { visits: number; leads: number; signups: number; activated: number; aiVisibility: number; organic: number; sources: Record<string, number> } | null
  /** Null until an integration or AI client reports engineering metrics. */
  eng: { openPRs: number; brokenCI: number; conflicts: number; mergedMo: number; ciSpend: number; deploy: 'healthy' | 'degraded' | 'none'; prodErrors: number; coverage: number; debt: number; maintenanceRuns: number } | null
  /** Simulated base-case scenario, six months out (demo mode only). Never shown as actuals. */
  sim: { mrr6: number; price: number } | null
  simulated?: boolean
  internalSavingsHrs?: number | null
  /** 'founder', 'demo' or the AI client that created it. */
  source?: string
  sourceRunId?: string | null
  review?: 'pending' | 'accepted'
}

const emptyGrowth = { visits: 0, leads: 0, signups: 0, activated: 0, aiVisibility: 0, organic: 0, sources: {} }
const emptyEng = { openPRs: 0, brokenCI: 0, conflicts: 0, mergedMo: 0, ciSpend: 0, deploy: 'none' as const, prodErrors: 0, coverage: 0, debt: 0, maintenanceRuns: 0 }

export const BUSINESSES: Business[] = [
  {
    id: 'mergeboat', name: 'Mergeboat', kind: 'owned', url: 'https://mergeboat.example', mark: 'MB', hue: 266,
    tagline: 'Engineering operations infrastructure',
    description: 'Pull request management, CI monitoring, merge conflict visibility, engineering velocity, CI cost optimization and AI-assisted software maintenance.',
    ecosystemRole: 'Runs engineering operations for every software business in the portfolio.',
    stage: 'Acquiring Customers', daysInStage: 41, progress: 35, autonomy: 3, health: 'watch', reviewClass: 'Experiment',
    budget: 400, costs: { infra: 96, ai: 24, marketing: 60, tools: 38 }, revenueConnected: false, mrr: null, customers: null,
    founderHours: 9, agentIds: ['swe', 'devops', 'qa', 'marketing', 'seo', 'sales'],
    blockers: ['Stripe is not connected to Startup Factory, so revenue is unverified'], nextAction: 'Run a direct outreach experiment to 40 engineering leads with CI cost pain',
    ageDays: null,
    objectives: ['Verify the first paying customer', 'Prove one repeatable acquisition channel', 'Keep founder time under 8 hours a week'],
    risks: ['Crowded developer tooling market', 'Acquisition depends on founder-led outreach'],
    growth: { visits: 1840, leads: 46, signups: 31, activated: 14, aiVisibility: 22, organic: 31, sources: { 'Organic search': 610, Direct: 420, 'AI assistants': 180, Social: 290, Referral: 210, Directories: 130 } },
    eng: { openPRs: 7, brokenCI: 1, conflicts: 2, mergedMo: 64, ciSpend: 38, deploy: 'healthy', prodErrors: 3, coverage: 71, debt: 34, maintenanceRuns: 22 },
    sim: { mrr6: 1421, price: 49 }, internalSavingsHrs: 14,
  },
  {
    id: 'echofinch', name: 'Echofinch', kind: 'owned', url: 'https://echofinch.example', mark: 'EF', hue: 190,
    tagline: 'AI visibility analytics',
    description: 'Answer engine optimization and AI visibility analytics. Monitors how AI platforms mention, recommend and position a business against competitors.',
    ecosystemRole: 'Measures and improves AI discoverability for every portfolio business.',
    stage: 'Acquiring Customers', daysInStage: 27, progress: 28, autonomy: 3, health: 'watch', reviewClass: 'Experiment',
    budget: 350, costs: { infra: 64, ai: 72, marketing: 45, tools: 22 }, revenueConnected: false, mrr: null, customers: null,
    founderHours: 6, agentIds: ['swe', 'marketing', 'seo', 'content', 'sales'],
    blockers: ['Stripe is not connected to Startup Factory, so revenue is unverified'], nextAction: 'Publish the AI visibility benchmark report as a lead magnet',
    ageDays: null,
    objectives: ['Verify the first paying customer', 'Hold AI query cost under $200 a month', 'Ship competitor comparison pages'],
    risks: ['Model API pricing changes move unit costs', 'AEO category is young and definitions shift'],
    growth: { visits: 1260, leads: 38, signups: 44, activated: 17, aiVisibility: 41, organic: 24, sources: { 'Organic search': 340, Direct: 260, 'AI assistants': 310, Social: 190, Referral: 90, Directories: 70 } },
    eng: { openPRs: 4, brokenCI: 0, conflicts: 0, mergedMo: 41, ciSpend: 21, deploy: 'healthy', prodErrors: 1, coverage: 64, debt: 28, maintenanceRuns: 15 },
    sim: { mrr6: 936, price: 39 }, internalSavingsHrs: 5,
  },
  {
    id: 'postpuffin', name: 'Postpuffin', kind: 'owned', url: 'https://postpuffin.example', mark: 'PP', hue: 330,
    tagline: 'AI social and content automation',
    description: 'AI-powered social media management, content generation, blog publishing and marketing automation.',
    ecosystemRole: 'Runs marketing operations for every portfolio business.',
    stage: 'Acquiring Customers', daysInStage: 58, progress: 31, autonomy: 3, health: 'watch', reviewClass: 'Experiment',
    budget: 380, costs: { infra: 72, ai: 48, marketing: 70, tools: 26 }, revenueConnected: false, mrr: null, customers: null,
    founderHours: 7, agentIds: ['swe', 'marketing', 'content', 'seo', 'success'],
    blockers: ['Stripe is not connected to Startup Factory, so revenue is unverified'], nextAction: 'Test a software directory listing sprint across 12 directories',
    ageDays: null,
    objectives: ['Verify the first paying customer', 'Reach 25% activation on sign-ups', 'Reuse content across all portfolio brands'],
    risks: ['Social platform API policy changes', 'High competition in social scheduling'],
    growth: { visits: 2310, leads: 52, signups: 67, activated: 19, aiVisibility: 18, organic: 37, sources: { 'Organic search': 820, Direct: 390, 'AI assistants': 120, Social: 640, Referral: 180, Directories: 160 } },
    eng: { openPRs: 9, brokenCI: 2, conflicts: 1, mergedMo: 52, ciSpend: 33, deploy: 'degraded', prodErrors: 8, coverage: 58, debt: 47, maintenanceRuns: 19 },
    sim: { mrr6: 1102, price: 29 }, internalSavingsHrs: 11,
  },
  {
    id: 'tackpin', name: 'Tackpin', kind: 'owned', url: 'https://tackpin.example', mark: 'TP', hue: 70,
    tagline: 'Visual product feedback',
    description: 'Visual product feedback and AI-assisted software improvement. Point at a spot in a product and turn the feedback into a development request.',
    ecosystemRole: 'Installed across applicable portfolio products to streamline feedback and development requests.',
    stage: 'Launched', daysInStage: 19, progress: 18, autonomy: 2, health: 'unknown', reviewClass: 'Experiment',
    budget: 220, costs: { infra: 41, ai: 0, marketing: 30, tools: 14 }, revenueConnected: false, mrr: null, customers: null,
    founderHours: 5, agentIds: ['swe', 'pm', 'marketing', 'seo'],
    blockers: ['No acquisition experiment is running yet'], nextAction: 'Start the “Acquire the first paying customer” playbook',
    ageDays: null,
    objectives: ['Start the first acquisition experiment', 'Install on all four portfolio products', 'Collect ten external feedback sessions'],
    risks: ['Value is clearest inside the portfolio; external demand is unproven'],
    growth: { visits: 640, leads: 11, signups: 18, activated: 6, aiVisibility: 9, organic: 12, sources: { 'Organic search': 150, Direct: 210, 'AI assistants': 40, Social: 130, Referral: 80, Directories: 30 } },
    eng: { openPRs: 3, brokenCI: 0, conflicts: 0, mergedMo: 29, ciSpend: 12, deploy: 'healthy', prodErrors: 0, coverage: 62, debt: 19, maintenanceRuns: 9 },
    sim: { mrr6: 399, price: 19 }, internalSavingsHrs: 6,
  },
  {
    id: 'gridline', name: 'Gridline', kind: 'internal', mark: 'GL', hue: 150,
    tagline: 'Open-source table infrastructure',
    description: 'Reusable open-source application infrastructure that accelerates frontend development across the portfolio.',
    ecosystemRole: 'Shared frontend infrastructure used by portfolio products.',
    stage: 'Autonomous Operations', daysInStage: 120, progress: 80, autonomy: 4, health: 'healthy', reviewClass: 'Maintain',
    budget: 40, costs: { infra: 0, ai: 0, marketing: 0, tools: 6 }, revenueConnected: true, mrr: 0, customers: 0,
    founderHours: 1, agentIds: ['swe', 'qa'],
    blockers: [], nextAction: 'Keep on autonomous maintenance. Measured by hours saved, not revenue.',
    ageDays: null,
    objectives: ['Zero-touch dependency maintenance', 'Adopt in every new portfolio frontend'],
    risks: ['Breaking React releases need a human review'],
    growth: { ...emptyGrowth, visits: 920, sources: { 'Organic search': 410, Direct: 120, Referral: 390 } },
    eng: { openPRs: 2, brokenCI: 0, conflicts: 0, mergedMo: 11, ciSpend: 4, deploy: 'none', prodErrors: 0, coverage: 88, debt: 8, maintenanceRuns: 12 },
    sim: { mrr6: 0, price: 0 }, internalSavingsHrs: 18,
  },
  {
    id: 'leakwatch', name: 'Leakwatch', kind: 'proposed', mark: 'LW', hue: 20,
    tagline: 'Revenue leakage monitoring',
    description: 'Proposed: monitors subscription billing, application entitlements, payment flows and revenue leakage. Flags customers who have access without paying, or pay without access.',
    ecosystemRole: 'Would audit billing and entitlements for every portfolio product that charges through Stripe.',
    stage: 'Discovered', daysInStage: 3, progress: 0, autonomy: 2, health: 'unknown', reviewClass: 'Experiment',
    budget: 0, costs: { infra: 0, ai: 0, marketing: 0, tools: 0 }, revenueConnected: true, mrr: 0, customers: 0,
    founderHours: 0, agentIds: ['research'],
    blockers: [], nextAction: 'Review the opportunity report and decide on a $50 validation budget',
    ageDays: null,
    objectives: ['Find out whether SaaS founders will pay to detect billing and entitlement drift'],
    risks: ['Unvalidated. No customer has paid or committed to pay.', 'Stripe may ship overlapping features', 'Needs read access to customer billing data, which raises the trust bar'],
    growth: { ...emptyGrowth }, eng: { ...emptyEng },
    sim: { mrr6: 588, price: 49 },
  },
]

/** Non-operating entities that appear in the ecosystem map and finance only. */
export const OTHER_ENTITIES = [
  { id: 'holdco', name: 'Demo Holdings, LLC', kind: 'parent' as EntityKind, url: 'https://holdings.example', mark: 'DH', hue: 262, tagline: 'Parent company', description: 'Ownership, strategy, capital allocation, consulting revenue, shared infrastructure and business creation.' },
  { id: 'factory', name: 'Startup Factory', kind: 'orchestrator' as EntityKind, mark: 'SF', hue: 266, tagline: 'Internal operating system', description: 'Central orchestration layer. Discovers, validates, launches and operates businesses.' },
  { id: 'founder-blog', name: 'Founder blog', kind: 'channel' as EntityKind, mark: 'FB', hue: 230, tagline: 'Founder personal brand', description: 'Personal brand and a potential distribution channel for the portfolio.' },
  { id: 'consulting', name: 'Consulting clients', kind: 'client' as EntityKind, mark: 'CC', hue: 80, tagline: 'Software consulting', description: 'Software consulting engagements billed by Demo Holdings, LLC. Tracked separately from product revenue.' },
  { id: 'harborline', name: 'Harborline', kind: 'external' as EntityKind, mark: 'HL', hue: 250, tagline: 'External relationship', description: 'Professional relationship. Not owned by Demo Holdings. Harborline owns Shiftwatch.' },
  { id: 'shiftwatch', name: 'Shiftwatch', kind: 'external' as EntityKind, mark: 'SW', hue: 250, tagline: 'External relationship', description: 'Professional relationship. Owned by Harborline, not by Demo Holdings.' },
]

export const MONTHS_PAST = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTHS_FUTURE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']

/** Sample operating history (estimates entered for the prototype). */
export const HISTORY = {
  expenses: [1004, 1021, 1038, 1052, 1066, 1077],
  aiCost: [118, 126, 131, 137, 141, 144],
  founderHours: [46, 44, 41, 38, 35, 32],
  hoursSaved: [6, 9, 13, 18, 22, 27],
  autonomousTasks: [118, 164, 221, 305, 388, 452],
  humanTasks: [212, 198, 187, 171, 149, 131],
}

export const SHARED_COSTS = [
  { id: 'vercel', name: 'Vercel team plan', category: 'Infrastructure', amount: 60 },
  { id: 'neon', name: 'Neon PostgreSQL', category: 'Infrastructure', amount: 38 },
  { id: 'github', name: 'GitHub organization', category: 'Infrastructure', amount: 16 },
  { id: 'sentry', name: 'Sentry', category: 'Infrastructure', amount: 26 },
  { id: 'sub-claude', name: 'Claude plan (sample price)', category: 'AI subscriptions', amount: 100 },
  { id: 'sub-chatgpt', name: 'ChatGPT plan (sample price)', category: 'AI subscriptions', amount: 20 },
  { id: 'sub-cursor', name: 'Cursor plan (sample price)', category: 'AI subscriptions', amount: 20 },
  { id: 'domains', name: 'Domains and email', category: 'Tools', amount: 31 },
  { id: 'quickbooks', name: 'QuickBooks and accounting', category: 'Tools', amount: 38 },
]

export const REVIEW_MILESTONES = [
  { day: 1, label: 'Functional MVP', detail: 'Target for simple products only' },
  { day: 7, label: 'Initial demand signals', detail: 'Qualified interest, not traffic' },
  { day: 30, label: 'First paying customer', detail: 'A real charge from a non-affiliated customer' },
  { day: 60, label: 'Repeatable acquisition', detail: 'One channel that works twice' },
  { day: 90, label: 'Path to profitability', detail: 'Contribution margin trend is positive' },
  { day: 180, label: 'Scale, maintain, pivot or sunset', detail: 'Portfolio decision' },
]

export const REVIEW_DAY_MAX = 2_147_483_647

export function validReviewMilestoneDays(days: unknown): days is number[] {
  return Array.isArray(days) && days.length === REVIEW_MILESTONES.length &&
    REVIEW_MILESTONES.every((_, i) => typeof days[i] === 'number' && Number.isInteger(days[i]) && days[i] >= 1 && days[i] <= REVIEW_DAY_MAX)
}

export function reviewMilestoneDays(defaults?: number[] | null, override?: number[] | null): number[] {
  return override ?? defaults ?? REVIEW_MILESTONES.map((milestone) => milestone.day)
}

export const STAGE_CONFIG: Record<Stage, { entry: string[]; exit: string[]; approvals: string[]; playbooks: string[] }> = {
  Discovered: { entry: ['Opportunity scored with the weighted model'], exit: ['Founder saves it or asks for research'], approvals: [], playbooks: ['pb-discover'] },
  Researching: { entry: ['Saved or flagged for deeper research'], exit: ['Evidence and assumptions separated', 'Validation experiment proposed'], approvals: [], playbooks: ['pb-discover'] },
  Validating: { entry: ['Validation budget approved'], exit: ['Success or failure criteria met', 'Results written to the knowledge base'], approvals: ['Validation budget'], playbooks: ['pb-validate'] },
  'Awaiting Approval': { entry: ['Validation results reviewed'], exit: ['Founder go or no-go decision recorded'], approvals: ['Launch approval'], playbooks: [] },
  Planning: { entry: ['Launch approved'], exit: ['Launch plan and operating budget approved'], approvals: ['Operating budget'], playbooks: ['pb-launch'] },
  Building: { entry: ['Launch plan approved'], exit: ['Core product, billing and onboarding implemented'], approvals: ['Domain purchase'], playbooks: ['pb-launch', 'pb-billing'] },
  'Quality Assurance': { entry: ['Feature complete'], exit: ['Unit and Playwright suites pass', 'Security and accessibility checks pass'], approvals: [], playbooks: ['pb-audit'] },
  'Ready to Launch': { entry: ['QA passed'], exit: ['Production deploy healthy', 'Launch announcements approved'], approvals: ['External content'], playbooks: ['pb-ph', 'pb-campaign'] },
  Launched: { entry: ['Live in production'], exit: ['At least one acquisition experiment running'], approvals: [], playbooks: ['pb-first-customer'] },
  'Acquiring Customers': { entry: ['Acquisition experiment running'], exit: ['First paying customer verified in Stripe'], approvals: ['Paid marketing'], playbooks: ['pb-first-customer', 'pb-seo', 'pb-aeo'] },
  'Revenue Generating': { entry: ['First paying customer verified. Development being complete is not enough.'], exit: ['Repeatable acquisition channel shown twice'], approvals: [], playbooks: ['pb-first-ten'] },
  Scaling: { entry: ['Repeatable acquisition and positive contribution margin'], exit: ['Growth holds with flat founder hours'], approvals: ['Budget increase'], playbooks: ['pb-campaign', 'pb-costs'] },
  'Autonomous Operations': { entry: ['90% of operating tasks complete without intervention'], exit: [], approvals: [], playbooks: ['pb-review', 'pb-costs'] },
  Paused: { entry: ['Founder decision to pause'], exit: ['Resume or sunset decision'], approvals: ['Pause'], playbooks: [] },
  Sunset: { entry: ['Sunset decision approved'], exit: ['Lessons recorded in the knowledge base'], approvals: ['Discontinue a business'], playbooks: ['pb-sunset'] },
}
