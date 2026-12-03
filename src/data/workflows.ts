export type TaskGroup = 'Infrastructure' | 'Application' | 'Marketing' | 'Ecosystem' | 'Validation' | 'Playbook'
export interface TaskDef {
  id: string
  name: string
  group: TaskGroup
  agentId: string
  deps: string[]
  dur: number
  cost: number
  tool?: string
  approval?: string
  failOnce?: string
}

/** Agent work runs inside AI subscriptions, so a task only carries a cost when it spends real money outside them. */
const EXTERNAL_SPEND = new Set(['i1', 'v6'])
const t = (id: string, name: string, group: TaskGroup, agentId: string, deps: string[], dur: number, cost: number, extra: Partial<TaskDef> = {}): TaskDef => ({ id, name, group, agentId, deps, dur, cost: EXTERNAL_SPEND.has(id) ? cost : 0, ...extra })

/** The standardized launch checklist as an executable graph. */
export const LAUNCH_TASKS: TaskDef[] = [
  t('i1', 'Register and configure a domain', 'Infrastructure', 'devops', [], 3, 12, { approval: 'Purchase the domain ($12 a year). Simulated: no real purchase is made.', tool: 'Registrar' }),
  t('i2', 'Create a GitHub repository in the company’s organization', 'Infrastructure', 'swe', [], 2, 0, { tool: 'GitHub' }),
  t('i3', 'Initialize the shared SaaS starter template', 'Infrastructure', 'swe', ['i2'], 3, 0.4, { tool: 'GitHub' }),
  t('i4', 'Configure Vercel production and preview deployments', 'Infrastructure', 'devops', ['i3'], 3, 0.2, { tool: 'Vercel' }),
  t('i5', 'Provision Neon PostgreSQL databases', 'Infrastructure', 'devops', ['i3'], 3, 0.2, { tool: 'Neon' }),
  t('i6', 'Configure authentication', 'Infrastructure', 'swe', ['i4', 'i5'], 3, 0.6, { tool: 'Clerk' }),
  t('i7', 'Configure transactional email', 'Infrastructure', 'devops', ['i1'], 2, 0.2, { tool: 'Email' }),
  t('i8', 'Configure environment variables and secrets', 'Infrastructure', 'devops', ['i4', 'i5'], 2, 0.1, { tool: 'Vercel' }),
  t('i9', 'Configure logging and error monitoring', 'Infrastructure', 'devops', ['i4'], 2, 0.2, { tool: 'Sentry' }),
  t('a1', 'Implement core product functionality', 'Application', 'swe', ['i6', 'i8'], 9, 6.8, { tool: 'GitHub' }),
  t('a2', 'Implement onboarding', 'Application', 'swe', ['a1'], 4, 2.1, { tool: 'GitHub' }),
  t('a3', 'Configure Stripe subscriptions and billing', 'Application', 'swe', ['i6'], 5, 1.9, { tool: 'Stripe (test mode)' }),
  t('a4', 'Create platform administration', 'Application', 'swe', ['a1'], 4, 1.6, { tool: 'GitHub' }),
  t('a5', 'Implement analytics', 'Application', 'swe', ['i4'], 2, 0.5, { tool: 'Google Analytics' }),
  t('a6', 'Create unit tests', 'Application', 'qa', ['a1'], 4, 1.2, { tool: 'GitHub' }),
  t('a7', 'Create Playwright end-to-end tests', 'Application', 'qa', ['a2', 'a3'], 5, 1.8, { tool: 'Playwright', failOnce: 'checkout.spec.ts timed out waiting for the Stripe test webhook. Retrying with a longer wait.' }),
  t('a8', 'Verify accessibility and responsive design', 'Application', 'qa', ['a2'], 3, 0.7, { tool: 'Playwright' }),
  t('a9', 'Conduct security and production-readiness checks', 'Application', 'devops', ['a4', 'a6', 'a7', 'a8', 'i9'], 4, 1.1, { approval: 'Release to production. Checks passed; billing and auth code were touched.', tool: 'GitHub' }),
  t('m1', 'Create the marketing website', 'Marketing', 'content', ['i4'], 5, 1.4, { tool: 'Content tool' }),
  t('m2', 'Generate SEO-focused pages', 'Marketing', 'seo', ['m1'], 4, 1.1, { tool: 'Content tool' }),
  t('m3', 'Generate sitemap and structured data', 'Marketing', 'seo', ['m2'], 2, 0.2),
  t('m4', 'Configure search engine indexing', 'Marketing', 'seo', ['m3', 'i1'], 2, 0.1, { tool: 'Search Console' }),
  t('m5', 'Establish an AI visibility baseline', 'Marketing', 'seo', ['m1'], 3, 0.9, { tool: 'AI visibility tool' }),
  t('m6', 'Create a 30-day content calendar', 'Marketing', 'marketing', [], 4, 0.8, { tool: 'Content tool' }),
  t('m7', 'Prepare launch announcements', 'Marketing', 'content', ['m6'], 3, 0.6, { tool: 'Content tool' }),
  t('m8', 'Identify relevant software directories', 'Marketing', 'marketing', [], 3, 0.4),
  t('m9', 'Establish initial customer acquisition experiments', 'Marketing', 'marketing', ['m1', 'm8'], 3, 0.5),
  t('e1', 'Connect pull request automation', 'Ecosystem', 'devops', ['i2'], 2, 0, { tool: 'GitHub' }),
  t('e2', 'Connect AI visibility monitoring', 'Ecosystem', 'seo', ['m5'], 2, 0, { tool: 'AI visibility tool' }),
  t('e3', 'Connect content scheduling', 'Ecosystem', 'marketing', ['m6'], 2, 0, { tool: 'Content tool' }),
  t('e4', 'Install the feedback widget where applicable', 'Ecosystem', 'swe', ['a1'], 2, 0.1, { tool: 'Feedback tool' }),
  t('e5', 'Register the business in the Startup Factory portfolio', 'Ecosystem', 'ops', ['a9'], 2, 0),
  t('e6', 'Establish operational playbooks', 'Ecosystem', 'ops', ['e5'], 2, 0.3),
  t('e7', 'Configure recurring AI maintenance routines', 'Ecosystem', 'ops', ['e1', 'e5'], 2, 0.2),
]

export const VALIDATION_TASKS: TaskDef[] = [
  t('v1', 'Publish landing page with $49 offer and audit waitlist', 'Validation', 'content', [], 3, 4, { tool: 'Content tool' }),
  t('v2', 'Run the audit script against the portfolio’s four products', 'Validation', 'swe', [], 4, 6, { tool: 'Stripe (read-only)' }),
  t('v3', 'Write up findings as a public post', 'Validation', 'content', ['v2'], 3, 3, { tool: 'Content tool' }),
  t('v4', 'Post in three founder communities', 'Validation', 'marketing', ['v1', 'v3'], 3, 0, { approval: 'Publish the write-up externally under the company name. Simulated: nothing is posted.' }),
  t('v5', 'Draft 25 direct messages to founders with billing bugs', 'Validation', 'sales', ['v1'], 3, 5, { tool: 'Gmail drafts' }),
  t('v6', 'Boost the post in one newsletter slot', 'Validation', 'marketing', ['v4'], 2, 46.5),
  t('v7', 'Collect sign-ups and pricing answers for 7 days', 'Validation', 'research', ['v4', 'v5', 'v6'], 5, 2, { tool: 'Google Analytics' }),
  t('v8', 'Score results against success and failure criteria', 'Validation', 'strategist', ['v7'], 2, 1.5),
]

export interface Playbook {
  id: string
  name: string
  category: 'Create' | 'Grow' | 'Operate' | 'Engineering' | 'Portfolio'
  version: string
  description: string
  inputs: { key: string; label: string; value: string }[]
  steps: TaskDef[]
  success: string[]
  failure: string
  retry: string
  runs: { when: string; biz: string; result: 'Succeeded' | 'Failed' | 'Partial'; cost: number; note: string }[]
  lessons: { text: string; proposed: string }[]
  state?: 'template' | 'suggested' | 'adopted'
  autonomy: 1 | 2 | 3 | 4
}

const p = (id: string, name: string, agentId: string, deps: string[], dur: number, cost: number, extra: Partial<TaskDef> = {}): TaskDef => ({ id, name, group: 'Playbook', agentId, deps, dur, cost: 0 * cost, ...extra })
const base = { failure: 'Stop at the failed step, keep completed outputs, notify the Operations Manager.', retry: 'Retry a failed step up to 2 times with backoff, then escalate.' }

export const PLAYBOOKS: Playbook[] = [
  { id: 'pb-discover', name: 'Discover new business opportunities', category: 'Create', version: 'v1.4', autonomy: 4, description: 'Scan complaint sources, score ten opportunities and research the top three.', inputs: [{ key: 'count', label: 'Opportunities to surface', value: '10' }, { key: 'deep', label: 'Deep-research count', value: '3' }], steps: [p('s1', 'Scan communities, reviews and GitHub issues', 'research', [], 4, 3), p('s2', 'Scan internal pain points and missing capabilities', 'research', [], 2, 0.5), p('s3', 'Remove previously rejected ideas without new evidence', 'research', ['s1', 's2'], 1, 0.1), p('s4', 'Score with the weighted model', 'strategist', ['s3'], 2, 0.8), p('s5', 'Deep research on the top three', 'research', ['s4'], 5, 5), p('s6', 'Recommend one idea with a validation experiment', 'strategist', ['s5'], 2, 1)], success: ['Ten scored opportunities', 'Evidence and assumptions labeled on every claim'], ...base, runs: [{ when: 'Mon Nov 30', biz: 'Portfolio', result: 'Succeeded', cost: 0, note: 'Recommended Leakwatch' }, { when: 'Mon Nov 23', biz: 'Portfolio', result: 'Succeeded', cost: 0, note: 'Recommended DirectoryDash' }], lessons: [{ text: 'Ideas that start from the portfolio’s own pain score higher on ecosystem fit and are faster to validate.', proposed: 'Weight the internal scan first and run it before external sources.' }] },
  { id: 'pb-validate', name: 'Validate a business idea', category: 'Create', version: 'v1.2', autonomy: 3, description: 'Run a low-cost experiment that tests willingness to pay, with criteria set in advance.', inputs: [{ key: 'budget', label: 'Budget cap', value: '$100' }, { key: 'days', label: 'Duration', value: '7 days' }], steps: [p('s1', 'Write success and failure criteria', 'strategist', [], 1, 0.3), p('s2', 'Build the offer page', 'content', ['s1'], 3, 4), p('s3', 'Prepare outreach drafts', 'sales', ['s1'], 3, 4), p('s4', 'Publish and distribute', 'marketing', ['s2', 's3'], 2, 0, { approval: 'External publication' }), p('s5', 'Measure against criteria', 'research', ['s4'], 4, 2), p('s6', 'Write the result to the knowledge base', 'ops', ['s5'], 1, 0.2)], success: ['A go or no-go backed by pre-set criteria'], ...base, runs: [], lessons: [{ text: 'Asking for a price beats asking for an email.', proposed: 'Make the pricing question mandatory on every offer page.' }] },
  { id: 'pb-launch', name: 'Launch a SaaS business', category: 'Create', version: 'v2.1', autonomy: 3, description: 'The standardized launch checklist: infrastructure, application, marketing and ecosystem.', inputs: [{ key: 'template', label: 'Starter template', value: 'shared-saas-starter' }, { key: 'target', label: 'Aspirational target', value: '24 hours (simple products only)' }], steps: [p('s1', 'Infrastructure (9 tasks)', 'devops', [], 5, 14), p('s2', 'Application (9 tasks)', 'swe', ['s1'], 9, 18), p('s3', 'Marketing (9 tasks)', 'marketing', ['s1'], 6, 6), p('s4', 'Ecosystem connections (7 tasks)', 'ops', ['s2', 's3'], 3, 1), p('s5', 'Production release', 'devops', ['s4'], 2, 0, { approval: 'Production release' })], success: ['Healthy production deployment', 'Billing verified in test mode', 'First acquisition experiment defined'], ...base, runs: [], lessons: [{ text: 'Missing environment variables caused most launch delays.', proposed: 'Add an environment parity check before the first production deploy.' }] },
  { id: 'pb-first-customer', name: 'Acquire the first paying customer', category: 'Grow', version: 'v1.1', autonomy: 3, description: 'Run up to three acquisition experiments until one real charge is verified.', inputs: [{ key: 'budget', label: 'Budget cap', value: '$150' }, { key: 'deadline', label: 'Deadline', value: 'Day 30' }], steps: [p('s1', 'List 40 qualified prospects', 'sales', [], 3, 3), p('s2', 'Draft the offer and outreach', 'content', ['s1'], 2, 2), p('s3', 'Send outreach', 'sales', ['s2'], 2, 0, { approval: 'Send outreach' }), p('s4', 'Submit to five directories', 'marketing', [], 3, 1), p('s5', 'Follow up and log objections', 'sales', ['s3'], 4, 2), p('s6', 'Verify the charge in Stripe', 'finance', ['s5', 's4'], 1, 0.1)], success: ['One verified charge from a non-affiliated customer'], ...base, runs: [], lessons: [] },
  { id: 'pb-first-ten', name: 'Acquire the first ten paying customers', category: 'Grow', version: 'v1.0', autonomy: 2, description: 'Repeat the channel that produced customer one and test a second.', inputs: [{ key: 'budget', label: 'Budget cap', value: '$400' }], steps: [p('s1', 'Review how customer one was won', 'strategist', [], 1, 0.5), p('s2', 'Repeat the winning channel', 'marketing', ['s1'], 5, 8), p('s3', 'Test one new channel', 'marketing', ['s1'], 5, 8), p('s4', 'Interview paying customers', 'success', ['s2'], 3, 1), p('s5', 'Recommend scale, modify or stop', 'strategist', ['s2', 's3', 's4'], 1, 0.5)], success: ['Ten verified paying customers', 'One channel shown to work twice'], ...base, runs: [], lessons: [] },
  { id: 'pb-billing', name: 'Configure subscription billing', category: 'Engineering', version: 'v1.6', autonomy: 3, description: 'Stripe products, checkout, webhooks, entitlement mapping and test coverage.', inputs: [{ key: 'plans', label: 'Plans', value: 'Free, Pro' }], steps: [p('s1', 'Create products and prices in test mode', 'swe', [], 2, 0.4), p('s2', 'Implement checkout and customer portal', 'swe', ['s1'], 3, 1.2), p('s3', 'Implement webhook handlers with idempotency', 'swe', ['s1'], 3, 1.4), p('s4', 'Map plans to entitlements', 'swe', ['s2', 's3'], 2, 0.8), p('s5', 'End-to-end billing tests', 'qa', ['s4'], 3, 1), p('s6', 'Switch to live mode', 'devops', ['s5'], 1, 0, { approval: 'Live billing' })], success: ['All billing tests pass', 'Entitlements match Stripe after replayed webhooks'], ...base, runs: [], lessons: [{ text: 'Webhook retries created duplicate entitlements twice.', proposed: 'Idempotency keys are now a required step, not a recommendation.' }] },
  { id: 'pb-ph', name: 'Launch on Product Hunt', category: 'Grow', version: 'v1.0', autonomy: 2, description: 'Prepare assets, schedule the launch and work the day.', inputs: [{ key: 'date', label: 'Launch date', value: 'Not set' }], steps: [p('s1', 'Prepare gallery, tagline and first comment', 'content', [], 3, 2), p('s2', 'Line up early supporters', 'marketing', [], 3, 1), p('s3', 'Schedule the launch', 'marketing', ['s1', 's2'], 1, 0, { approval: 'External publication' }), p('s4', 'Reply to comments on launch day', 'success', ['s3'], 4, 2), p('s5', 'Report sign-ups and paid conversions', 'finance', ['s4'], 1, 0.2)], success: ['Sign-ups and paid conversions reported, not just upvotes'], ...base, runs: [], lessons: [] },
  { id: 'pb-campaign', name: 'Create a 30-day marketing campaign', category: 'Grow', version: 'v1.3', autonomy: 3, description: 'Plan, draft and schedule a month of content tied to one acquisition goal.', inputs: [{ key: 'goal', label: 'Goal', value: 'Qualified sign-ups' }], steps: [p('s1', 'Pick one audience and one offer', 'marketing', [], 1, 0.3), p('s2', 'Draft 30 days of posts', 'content', ['s1'], 4, 4), p('s3', 'Draft 4 blog articles', 'content', ['s1'], 4, 5), p('s4', 'Adapt assets for sister brands', 'content', ['s2', 's3'], 2, 1.5), p('s5', 'Schedule in the content tool', 'marketing', ['s4'], 1, 0, { approval: 'External publication (batched)' }), p('s6', 'Weekly results in revenue terms', 'marketing', ['s5'], 2, 0.8)], success: ['Campaign scheduled', 'Weekly report ties content to sign-ups and revenue'], ...base, runs: [{ when: 'Nov 2', biz: 'Postpuffin', result: 'Partial', cost: 0, note: 'Scheduled. Paid conversions unverified (Stripe not connected).' }], lessons: [] },
  { id: 'pb-seo', name: 'Improve organic search visibility', category: 'Grow', version: 'v1.2', autonomy: 4, description: 'Find gaps, generate pages, fix technical issues.', inputs: [{ key: 'pages', label: 'Pages per run', value: '6' }], steps: [p('s1', 'Pull Search Console queries', 'seo', [], 1, 0.2), p('s2', 'Find content gaps against competitors', 'seo', ['s1'], 2, 1), p('s3', 'Generate pages and structured data', 'content', ['s2'], 3, 3), p('s4', 'Open a content pull request', 'swe', ['s3'], 1, 0.4), p('s5', 'Measure after 14 days', 'seo', ['s4'], 1, 0.2)], success: ['Indexed pages up', 'Qualified organic sign-ups up'], ...base, runs: [], lessons: [] },
  { id: 'pb-aeo', name: 'Improve AI search visibility', category: 'Grow', version: 'v1.1', autonomy: 4, description: 'Measure how AI assistants describe the business and close the gaps.', inputs: [{ key: 'prompts', label: 'Prompts sampled', value: '40' }], steps: [p('s1', 'Sample answers from AI assistants', 'seo', [], 2, 2), p('s2', 'Compare with competitor mentions', 'seo', ['s1'], 1, 0.6), p('s3', 'Draft answer-ready pages and FAQs', 'content', ['s2'], 3, 2.4), p('s4', 'Publish and request indexing', 'seo', ['s3'], 1, 0, { approval: 'External publication' }), p('s5', 'Re-measure in 7 days', 'seo', ['s4'], 1, 1)], success: ['Mention rate up on target prompts'], ...base, runs: [{ when: 'Wed Dec 2', biz: 'Echofinch', result: 'Succeeded', cost: 0, note: 'Baseline recorded' }], lessons: [] },
  { id: 'pb-audit', name: 'Audit production integrations', category: 'Engineering', version: 'v1.0', autonomy: 3, description: 'Verify webhooks, credentials, scopes and failure handling for every connected service.', inputs: [{ key: 'scope', label: 'Scope', value: 'All integrations' }], steps: [p('s1', 'Inventory integrations and scopes', 'devops', [], 2, 0.4), p('s2', 'Replay webhooks in a sandbox', 'qa', ['s1'], 3, 0.8), p('s3', 'Check secret rotation dates', 'devops', ['s1'], 1, 0.1), p('s4', 'Reconcile billing state with entitlements', 'finance', ['s2'], 2, 0.6), p('s5', 'File fixes as pull requests', 'swe', ['s2', 's3', 's4'], 3, 2)], success: ['No unowned credentials', 'Billing and access agree'], ...base, runs: [], lessons: [{ text: 'The manual reconciliation step here is what surfaced the Leakwatch opportunity.', proposed: 'Replace step 4 with Leakwatch once it exists.' }] },
  { id: 'pb-ci', name: 'Resolve broken CI checks', category: 'Engineering', version: 'v2.0', autonomy: 3, description: 'Diagnose a failing check, dispatch a coding agent, verify the fix.', inputs: [{ key: 'attempts', label: 'Max attempts', value: '3' }], steps: [p('s1', 'Read the failure logs from CI', 'swe', [], 1, 0.2), p('s2', 'Classify: flaky, real failure or infrastructure', 'qa', ['s1'], 1, 0.2), p('s3', 'Dispatch fix to a coding agent', 'swe', ['s2'], 3, 1.6), p('s4', 'Verify on a preview deployment', 'qa', ['s3'], 2, 0.5), p('s5', 'Mark ready for merge', 'swe', ['s4'], 1, 0)], success: ['Checks green', 'Fix verified by QA, not by the author agent'], ...base, runs: [{ when: 'Today', biz: 'Mergeboat', result: 'Succeeded', cost: 0, note: 'Flaky test quarantined and fixed' }], lessons: [] },
  { id: 'pb-costs', name: 'Reduce infrastructure costs', category: 'Operate', version: 'v1.0', autonomy: 2, description: 'Find idle resources, oversized plans and expensive CI.', inputs: [{ key: 'threshold', label: 'Flag changes above', value: '15%' }], steps: [p('s1', 'Pull invoices and usage', 'finance', [], 1, 0.2), p('s2', 'Find idle previews and databases', 'devops', ['s1'], 2, 0.4), p('s3', 'Analyze CI minutes by workflow', 'devops', ['s1'], 2, 0.4), p('s4', 'Recommend changes with savings', 'finance', ['s2', 's3'], 1, 0.3), p('s5', 'Apply approved changes', 'devops', ['s4'], 2, 0, { approval: 'Plan or resource changes' })], success: ['Savings reported as internal savings, not revenue'], ...base, runs: [], lessons: [] },
  { id: 'pb-review', name: 'Conduct a monthly business review', category: 'Portfolio', version: 'v1.2', autonomy: 2, description: 'Score a business against its milestones and recommend a strategic category.', inputs: [{ key: 'month', label: 'Month', value: 'November 2026' }], steps: [p('s1', 'Collect finance, growth and engineering data', 'finance', [], 2, 0.5), p('s2', 'Compare against review milestones', 'ops', ['s1'], 1, 0.3), p('s3', 'Summarize founder hours and autonomy', 'coo', ['s1'], 1, 0.2), p('s4', 'Recommend Growth, Maintain, Experiment or Sunset', 'strategist', ['s2', 's3'], 1, 0.6), p('s5', 'Founder decision', 'coo', ['s4'], 1, 0, { approval: 'Category decision' })], success: ['Decision recorded with rationale'], ...base, runs: [{ when: 'Tue Dec 1', biz: 'Mergeboat', result: 'Succeeded', cost: 0, note: 'Stays in Experiment until revenue is verified' }], lessons: [] },
  { id: 'pb-sunset', name: 'Sunset an underperforming business', category: 'Portfolio', version: 'v1.0', autonomy: 2, description: 'Wind down responsibly and keep what was learned.', inputs: [{ key: 'notice', label: 'Customer notice', value: '30 days' }], steps: [p('s1', 'Confirm the decision and its criteria', 'strategist', [], 1, 0.3, { approval: 'Discontinue a business' }), p('s2', 'Notify customers and export data', 'success', ['s1'], 2, 0.5), p('s3', 'Cancel billing and issue refunds', 'finance', ['s2'], 1, 0, { approval: 'Refunds' }), p('s4', 'Archive the repository and tear down infrastructure', 'devops', ['s3'], 2, 0.2), p('s5', 'Extract reusable code into the starter', 'swe', ['s1'], 3, 1.5), p('s6', 'Write lessons to the knowledge base', 'ops', ['s4', 's5'], 1, 0.3)], success: ['No orphaned infrastructure', 'Lessons recorded'], ...base, runs: [], lessons: [] },
]
