/**
 * How the factory runs without a model of its own.
 * The factory is a database with rules. The founder's AI clients connect to it through one MCP server
 * and do the thinking inside subscriptions the founder already pays for.
 */
import type { Autonomy } from './core'

export type ClientId = 'claude' | 'claude-code' | 'chatgpt' | 'cursor' | 'grok' | 'other'
export const CLIENT_IDS: ClientId[] = ['claude', 'claude-code', 'chatgpt', 'cursor', 'grok', 'other']

export interface AiClient {
  id: ClientId
  name: string
  mark: string
  job: string
  scheduler: string
  trigger: string
  connect: string
  schedule: string
  /** The founder's plan price. Null until entered. */
  fee: number | null
  /** Sign-in email and plan name of the default account. Founder-entered. */
  email?: string
  plan?: string
  defaultScope: string
  caveat: string
}

/**
 * Reference rows for ai_clients. What each client can do (auth, reachability, scheduling) and the
 * sources for it live in src/data/clients.ts. Prices are never assumed: fee starts empty.
 */
export const AI_CLIENTS: AiClient[] = [
  {
    id: 'claude', name: 'Claude', mark: 'CL', job: 'Portfolio thinking in the Claude apps: briefings, research, reviews, finance',
    scheduler: 'Scheduled task', trigger: 'Time schedule',
    connect: 'Add the Factory MCP as a custom connector in Claude (Customize → Connectors) with its public HTTPS address.',
    schedule: 'Create a scheduled task in Claude with the schedule below.',
    fee: null, defaultScope: 'All factory data',
    caveat: 'Claude connects from Anthropic’s cloud, so it needs the public HTTPS address. Runs count against your plan’s usage limits.',
  },
  {
    id: 'claude-code', name: 'Claude Code', mark: 'CC', job: 'Company setup and hands-on work from the terminal',
    scheduler: 'Routine (cloud) or session', trigger: 'Time schedule or on demand',
    connect: 'Run the claude mcp add command shown in the factory on the computer where you use Claude Code.',
    schedule: 'Create a routine with /schedule, or run the prompt on demand in a session.',
    fee: null, defaultScope: 'All factory data',
    caveat: 'A local session reaches localhost. Cloud routines do not see servers added with claude mcp add: they need the public address, added as a connector or in the repo’s .mcp.json.',
  },
  {
    id: 'chatgpt', name: 'ChatGPT', mark: 'GP', job: 'Marketing and content, plus a second opinion on research',
    scheduler: 'On demand', trigger: 'On demand',
    connect: 'Turn on developer mode in ChatGPT and add the Factory MCP as an app with the token address shown in the factory.',
    schedule: 'Run the prompt on demand. Scheduled tasks with custom MCP apps are not confirmed in OpenAI’s docs.',
    fee: null, defaultScope: 'Marketing, growth and knowledge',
    caveat: 'ChatGPT connects from OpenAI’s cloud, so it needs the public HTTPS address. It cannot send a custom bearer header, so it uses an address with the token in it.',
  },
  {
    id: 'cursor', name: 'Cursor', mark: 'CU', job: 'Engineering: pull requests, broken checks, maintenance',
    scheduler: 'Automation (cloud agent)', trigger: 'Schedule or GitHub event',
    connect: 'Add the Factory MCP to Cursor’s mcp.json with the bearer header shown in the factory.',
    schedule: 'Create an automation with the trigger below, using an MCP server from your Cursor dashboard.',
    fee: null, defaultScope: 'Engineering data and repositories',
    caveat: 'The desktop app reaches localhost. Cloud agents and automations do not read your local mcp.json and need the public address.',
  },
  {
    id: 'grok', name: 'Grok', mark: 'GK', job: 'Research and a second opinion',
    scheduler: 'On demand', trigger: 'On demand',
    connect: 'Add the Factory MCP as a custom connector in Grok, or pass it as a remote MCP tool in the xAI API.',
    schedule: 'Run the prompt on demand. Scheduled use with connectors is not confirmed in xAI’s docs.',
    fee: null, defaultScope: 'Research and knowledge',
    caveat: 'Grok connects from xAI’s cloud, so it needs the public HTTPS address. Whether grok.com connectors accept a custom bearer header is not confirmed.',
  },
  {
    id: 'other', name: 'Other MCP client', mark: 'MC', job: 'Any other MCP-capable client you name',
    scheduler: 'Depends on the client', trigger: 'Depends on the client',
    connect: 'Point it at the Factory MCP address with Streamable HTTP and the bearer header shown in the factory.',
    schedule: 'If the client can run scheduled work, create it there with the schedule below.',
    fee: null, defaultScope: 'All factory data',
    caveat: 'The factory knows nothing about this client beyond its token. Check its own docs for transport, auth and scheduling.',
  },
]

/**
 * Default client for each routine template. Null = adopted unassigned: it does not run until the
 * founder picks a client. Only clients that can run scheduled work are defaults.
 */
export const ROUTINE_CLIENT: Record<string, ClientId | null> = {
  'r-setup': 'claude-code',
  'r-brief': 'claude', 'r-idea': 'claude', 'r-pr': 'cursor', 'r-content': null,
  'r-aeo': null, 'r-acq': 'claude', 'r-cost': 'claude', 'r-review': 'claude',
}
/** Simulated state: which routines already exist as scheduled work inside an AI client. */
export const ROUTINE_SETUP: Record<string, boolean> = {
  'r-brief': true, 'r-idea': true, 'r-pr': true, 'r-content': true, 'r-aeo': true, 'r-acq': true, 'r-cost': false, 'r-review': false,
}
export const AGENT_CLIENT: Record<string, ClientId> = {
  coo: 'claude', research: 'claude', strategist: 'claude', finance: 'claude', ops: 'claude', pm: 'claude',
  swe: 'cursor', qa: 'cursor', devops: 'cursor', marketing: 'chatgpt', content: 'chatgpt', seo: 'chatgpt', sales: 'claude', success: 'chatgpt',
}

export type ToolMode = 'read' | 'write' | 'propose'
export interface FactoryTool { name: string; mode: ToolMode; min: Autonomy; does: string; rule?: string }
export interface DataDomain { id: string; name: string; holds: string; page: string; tools: FactoryTool[]; never: string }

/** Every table the factory owns, and the only doors into it. */
export const DOMAINS: DataDomain[] = [
  {
    id: 'setup', name: 'Company setup', holds: 'The founder’s brief and everything the setup routine creates, each waiting for the founder’s review', page: 'onboarding',
    tools: [
      { name: 'get_setup_status', mode: 'read', min: 1, does: 'The company, the founder’s brief, what already exists, what is waiting for review and which templates can be adopted' },
      { name: 'create_business', mode: 'write', min: 2, does: 'Create a business with its ownership kind, stage, description and costs', rule: 'Waits for the founder’s review. Revenue and customers cannot be set' },
      { name: 'create_entity', mode: 'write', min: 2, does: 'Create another organization on the ecosystem map: consulting client, distribution channel or external relationship', rule: 'Waits for the founder’s review. Never counted in portfolio totals' },
      { name: 'set_relationship', mode: 'write', min: 2, does: 'Connect two records on the ecosystem map (ownership, infrastructure, data, marketing or external). "company" is the founder’s own company', rule: 'Waits for the founder’s review' },
      { name: 'set_budget', mode: 'write', min: 2, does: 'Set the monthly budget of a business that is still waiting for review', rule: 'Accepted businesses change budget only through propose_budget_change' },
      { name: 'suggest_template', mode: 'propose', min: 2, does: 'Suggest adopting a built-in routine, agent role, playbook or approval policy', rule: 'The founder adopts or dismisses it' },
    ],
    never: 'Accept its own records, invent a figure the founder did not give, or set revenue, customers or paid conversions.',
  },
  {
    id: 'portfolio', name: 'Businesses and stages', holds: 'Each business, its stage, health, objectives and next action', page: 'businesses',
    tools: [
      { name: 'get_portfolio_summary', mode: 'read', min: 1, does: 'Portfolio metrics, each with its data-source label' },
      { name: 'get_business', mode: 'read', min: 1, does: 'One business with stage, costs and milestones' },
      { name: 'update_business', mode: 'write', min: 3, does: 'Change health, objectives and next action' },
      { name: 'move_stage', mode: 'write', min: 3, does: 'Move a business to another lifecycle stage', rule: 'Refused past Acquiring Customers until a billing source verifies a paying customer' },
    ],
    never: 'Mark a business as revenue generating without a verified charge. Discontinue a business.',
  },
  {
    id: 'opportunities', name: 'Opportunities and ideas', holds: 'Scanned ideas, scores, evidence and the Idea of the Week', page: 'opportunity-discovery',
    tools: [
      { name: 'list_opportunities', mode: 'read', min: 1, does: 'Opportunities with scores and status' },
      { name: 'save_opportunity', mode: 'write', min: 2, does: 'Add or update an idea with evidence and assumptions', rule: 'Every claim must be tagged evidence or assumption' },
      { name: 'set_idea_of_the_week', mode: 'write', min: 4, does: 'Publish this week’s recommendation' },
    ],
    never: 'Start a validation experiment or a launch. Both go through an approval.',
  },
  {
    id: 'approvals', name: 'Approvals', holds: 'Requests waiting for you, your decisions and the policies behind them', page: 'approvals',
    tools: [
      { name: 'list_approvals', mode: 'read', min: 1, does: 'Pending and decided requests' },
      { name: 'request_approval', mode: 'propose', min: 1, does: 'Ask the founder to authorize an action, with cost, risk and alternatives' },
      { name: 'get_approval_decision', mode: 'read', min: 1, does: 'Check whether a request was approved, changed or rejected' },
    ],
    never: 'Approve, reject or edit a request. There is no tool for it. Decisions happen only in this app, by you.',
  },
  {
    id: 'finance', name: 'Finance and budgets', holds: 'Costs by business, shared costs, budgets and spending limits', page: 'finance',
    tools: [
      { name: 'get_finance_summary', mode: 'read', min: 1, does: 'Costs, budgets and what is still unverified' },
      { name: 'record_cost', mode: 'write', min: 3, does: 'Log a cost against a business', rule: 'Must be labeled actual or estimate' },
      { name: 'propose_budget_change', mode: 'propose', min: 2, does: 'Request a budget change. Creates an approval' },
    ],
    never: 'Write revenue or customer counts. Those come only from a connected billing source.',
  },
  {
    id: 'growth', name: 'Growth experiments', holds: 'Experiments, hypotheses, budgets, results and the First Paying Customer milestone', page: 'growth',
    tools: [
      { name: 'list_experiments', mode: 'read', min: 1, does: 'Experiments and their results' },
      { name: 'propose_experiment', mode: 'propose', min: 2, does: 'Propose an experiment with success criteria set up front', rule: 'Any budget above $0 creates an approval' },
      { name: 'record_experiment_result', mode: 'write', min: 3, does: 'Record sign-ups, replies and spend for a running experiment', rule: 'Traffic and sign-ups are stored as inputs, never as revenue' },
    ],
    never: 'Mark the First Paying Customer milestone as met.',
  },
  {
    id: 'routines', name: 'Routines and runs', holds: 'What runs on a schedule, in which AI client, and the record of every run', page: 'ai-workforce',
    tools: [
      { name: 'check_in', mode: 'read', min: 1, does: 'What this AI should do now: its own open runs, the routines due now with their last runs, and what comes next. Records the check-in', rule: 'Call first on every scheduled wake. Needs no run_id. Returns stop when emergency stop is on or the client is disconnected' },
      { name: 'list_routines', mode: 'read', min: 1, does: 'Routines with schedule, next due time, last outcome, owner and tools', rule: 'Works with or without a run' },
      { name: 'get_routine', mode: 'read', min: 1, does: 'One routine in full: steps, tools, schedule, assignment and its recent runs', rule: 'Works with or without a run' },
      { name: 'start_run', mode: 'write', min: 1, does: 'Claim a routine and open a run. Returns the instructions, the tools this run may use and the previous run’s note', rule: 'Returns stop when the routine is paused, already claimed by another run, or emergency stop is on' },
      { name: 'set_run_status', mode: 'write', min: 1, does: 'Report what an open run is doing: working on a step, blocked on something, or waiting on approval', rule: 'Blocked needs blocked_on and needs, and notifies the founder' },
      { name: 'log_run_step', mode: 'write', min: 1, does: 'Record one step of work in the live log' },
      { name: 'finish_run', mode: 'write', min: 1, does: 'Close the run with an outcome (done, skipped, failed or partial), a summary and a note for the next run', rule: 'Sets when the routine is next due' },
      { name: 'propose_routine', mode: 'propose', min: 2, does: 'Request a new routine: name, schedule, steps, tools and which AI runs it. Creates an approval; approving creates the routine', rule: 'Works with or without a run. Nothing changes until the founder approves' },
      { name: 'propose_routine_change', mode: 'propose', min: 2, does: 'Request changes to a routine: schedule, steps, tools, assignment, priority or on/off. Creates an approval; approving applies the change', rule: 'Works with or without a run. Company setup cannot be changed' },
      { name: 'propose_routine_removal', mode: 'propose', min: 2, does: 'Request removing a routine. Creates an approval; approving removes it (built-in routines go back to the template library)', rule: 'Works with or without a run. Run history is kept' },
    ],
    never: 'Change a routine, its schedule, autonomy level or permissions without the founder approving that exact change.',
  },
  {
    id: 'playbooks', name: 'Playbooks', holds: 'Standard procedures, their steps and versions', page: 'playbooks',
    tools: [
      { name: 'list_playbooks', mode: 'read', min: 1, does: 'Playbooks and versions' },
      { name: 'get_playbook', mode: 'read', min: 1, does: 'Steps, dependencies and approval checkpoints' },
      { name: 'record_lesson', mode: 'write', min: 2, does: 'Attach a lesson to a playbook after a run' },
    ],
    never: 'Publish a new playbook version. A proposed change waits for you.',
  },
  {
    id: 'knowledge', name: 'Knowledge base', holds: 'Decisions, failed experiments, patterns and your stated preferences', page: 'knowledge-base',
    tools: [
      { name: 'search_knowledge', mode: 'read', min: 1, does: 'Look up what was learned before acting' },
      { name: 'save_knowledge', mode: 'write', min: 2, does: 'Store a decision record, result or pattern' },
    ],
    never: 'Edit or delete a founder preference.',
  },
  {
    id: 'activity', name: 'Activity and audit log', holds: 'Every tool call, by which AI client, for which routine', page: 'activity',
    tools: [
      { name: 'get_activity', mode: 'read', min: 1, does: 'Recent activity across the portfolio' },
      { name: 'log_activity', mode: 'write', min: 1, does: 'Add an entry', rule: 'Append only' },
    ],
    never: 'Edit or remove an entry. Tool calls are logged by the server whether or not the AI reports them.',
  },
  {
    id: 'integrations', name: 'Integrations and credentials', holds: 'Connected tools and their status', page: 'integrations',
    tools: [
      { name: 'list_integrations', mode: 'read', min: 1, does: 'Which tools are connected and healthy' },
    ],
    never: 'Read, write or see a credential. Secrets stay on the server and are never returned by any tool.',
  },
]

export const ALL_TOOLS = DOMAINS.flatMap((d) => d.tools.map((t) => ({ ...t, domain: d.name, domainId: d.id })))

export interface RoutineSpec {
  tools: string[]
  steps: string[]
  writes: string
  when: string
  subject?: import('./core').ProjectSubject
}
export const ROUTINE_SPEC: Record<string, RoutineSpec> = {
  'r-brief': {
    when: 'Every day at 7:00 AM', writes: 'One briefing in the knowledge base. Approval requests if it recommends spend.',
    tools: ['start_run', 'get_portfolio_summary', 'list_approvals', 'get_finance_summary', 'search_knowledge', 'save_knowledge', 'request_approval', 'finish_run'],
    steps: [
      'Read the portfolio summary, pending approvals and the finance summary.',
      'Use search_knowledge with type "Founder preference" and an empty query. Apply the returned preferences.',
      'Write a briefing in five sections: what happened, what agents did, what changed financially, what needs attention, recommended actions.',
      'Use request_approval if you recommend spending money. Check for a matching pending request first.',
      'Save the briefing with save_knowledge, type "briefing".',
    ],
  },
  'r-idea': { when: 'Mondays at 6:00 AM', writes: 'Up to ten opportunities and one Idea of the Week.', tools: ['start_run', 'list_opportunities', 'search_knowledge', 'save_opportunity', 'set_idea_of_the_week', 'request_approval', 'finish_run'], steps: ['List current opportunities and skip rejected ideas unless you have new evidence.', 'Research ten problems worth solving. Tag every claim as evidence or assumption.', 'Save each with save_opportunity, then publish the strongest with set_idea_of_the_week.', 'Call request_approval for a validation experiment under $100.'] },
  'r-pr': {
    when: 'On a failed check or merge conflict',
    writes: 'PR triage notes in Factory and an authorized GitHub pull request when the assigned account can write.',
    tools: ['start_run', 'get_business', 'log_run_step', 'request_approval', 'finish_run'],
    steps: [
      'For a GitHub trigger, supply pr_event with the repository, PR number, exact head SHA, event kind and delivery or check ID to start_run. Handle that PR only.',
      'Check the current PR head and failure before proposing changes. If the head changed, report the stale event and stop.',
      'Merge the base into the existing head branch when needed. Never rebase or force-push. Scope any fix to the triggering PR.',
      'If the runner lacks an approved committer identity, record the diagnosis and handoff. Keep account restrictions in place.',
      'For authentication, billing or migration changes, request approval and stop. Keep each event and its steps attached to its own run.',
    ],
  },
  'r-content': {
    when: 'Every day at 5:30 AM', writes: 'Drafts in the knowledge base and one batched approval request.',
    tools: ['start_run', 'get_portfolio_summary', 'get_business', 'search_knowledge', 'list_experiments', 'save_knowledge', 'request_approval', 'finish_run'],
    steps: [
      'Read the portfolio and recent knowledge entries. For each relevant brand, check for an existing draft for the same date and any running experiment.',
      'Save each new draft with save_knowledge, type "Marketing draft", and link it to the relevant business. Keep drafts private.',
      'Call request_approval once for the new drafts, with links or titles for the founder to review.',
    ],
  },
  'r-aeo': { when: 'Wednesdays at 6:00 AM', writes: 'Visibility results and content recommendations.', tools: ['start_run', 'get_portfolio_summary', 'record_experiment_result', 'save_knowledge', 'finish_run'], steps: ['Sample how AI assistants answer the key prompts for each brand.', 'Record the scores. They are inputs, not revenue.', 'Save three content recommendations per brand to knowledge.'] },
  'r-acq': { when: 'Every day at 6:30 AM', writes: 'Experiment results. A note only when something changed.', tools: ['start_run', 'list_experiments', 'record_experiment_result', 'log_activity', 'finish_run'], steps: ['List running experiments.', 'Record new sign-ups, replies and spend for each.', 'Never record a paying customer. Only a connected billing source can.'] },
  'r-cost': {
    when: 'Fridays at 4:00 PM', writes: 'A cost review, budget proposals, and cost entries when the routine has permission.',
    tools: ['start_run', 'get_finance_summary', 'record_cost', 'save_knowledge', 'propose_budget_change', 'finish_run'],
    steps: [
      'Read the finance summary. Identify documented monthly costs and note any providers whose costs are missing.',
      'With L3 or higher and confirmed inputs, record new monthly costs as actual or estimate. Save a cost review in the knowledge base at any level that allows save_knowledge.',
      'If recorded costs exceed 90% of a known budget, use propose_budget_change with the evidence.',
    ],
  },
  'r-review': { when: 'The 1st of each month', writes: 'One review per business and a strategic recommendation for approval.', tools: ['start_run', 'get_portfolio_summary', 'get_business', 'list_experiments', 'get_finance_summary', 'save_knowledge', 'request_approval', 'finish_run'], steps: ['List the current portfolio. For each business past Launched, compare results with its review milestones.', 'Recommend Growth, Maintain, Experiment or Sunset, and say what evidence would change that.', 'Save the review, then call request_approval for the recommendation.'] },
}

/** The first routine every factory has: the AI client sets up the company from the founder's brief. */
export const SETUP_ROUTINE = {
  id: 'r-setup', name: 'Company setup', schedule: 'Once, during onboarding', trigger: 'Founder starts it', condition: 'Until the founder finishes onboarding',
  agentId: 'coo', budget: 0, autonomy: 2 as Autonomy, enabled: true, lastRun: null as string | null, nextRun: 'When you paste the prompt', notify: 'Onboarding review', scope: 'Portfolio',
}
ROUTINE_SPEC['r-setup'] = {
  when: 'Once, during onboarding', writes: 'Businesses, organizations, relationships, costs, budgets and preferences, all waiting for your review.',
  tools: ['start_run', 'get_setup_status', 'search_knowledge', 'create_business', 'create_entity', 'set_relationship', 'set_budget', 'record_cost', 'save_knowledge', 'suggest_template', 'log_run_step', 'finish_run'],
  steps: [
    'Call get_setup_status and read the founder’s brief and what already exists.',
    'Ask the founder, in this conversation, about anything essential the brief leaves out: each business and who owns it, its lifecycle stage, monthly costs (and whether they are actual or estimates) and budgets. Do not guess. Leave out any value the founder did not give you.',
    'Create each business with create_business, other organizations (consulting clients, channels, external relationships) with create_entity, and how they connect with set_relationship. The founder’s own company already exists as "company".',
    'Record the costs the founder gave you with record_cost, labeled actual or estimate (business_id "shared" for costs shared across businesses), and budgets with set_budget.',
    'Save the founder’s stated preferences and rules with save_knowledge, type "Founder preference".',
    'Suggest the routines and agent roles that fit with suggest_template. Log each step with log_run_step.',
    'Tell the founder that everything waits for their review in the app.',
  ],
}

export function getRoutineSpec(r: { id: string; spec?: RoutineSpec | null; schedule?: string; trigger?: string; condition?: string }): RoutineSpec | undefined {
  const declared = ROUTINE_SPEC[r.id] ?? r.spec
  if (declared) return declared
  if (!r.schedule) return undefined
  return {
    when: r.trigger === 'Schedule' || !r.trigger ? r.schedule : r.trigger,
    writes: 'A run summary in Startup Factory.',
    tools: ['start_run', 'finish_run'],
    steps: [
      `Check the configured condition: ${r.condition || 'Always'}. Use the trigger context supplied by the founder or client.`,
      'Record the outcome in the run summary. State what evidence is missing if the condition cannot be evaluated.',
    ],
  }
}

export const MCP_URL = 'https://factory.example.com/mcp'

export function routinePrompt(r: { id: string; name: string }, role: string) {
  const s = ROUTINE_SPEC[r.id]
  const steps = s ? s.steps : ['Follow the instructions returned by start_run.']
  return [
    `You are the ${role} for Startup Factory. This is the "${r.name}" routine.`,
    'Use only the startup-factory tools.',
    '',
    `1. Call start_run with routine_id "${r.id}". If it returns stop, end here and do nothing else.`,
    ...steps.map((t, i) => `${i + 2}. ${t}`),
    `${steps.length + 2}. Call finish_run with a three-line summary of what you did and what changed.`,
    '',
    'Rules:',
    '- Revenue and customers marked unverified stay unverified. Never estimate them.',
    '- Anything that spends money, publishes under the company name or touches production needs request_approval first.',
    '- If a tool refuses a call, do not retry another way. Record the refusal in finish_run.',
  ].join('\n')
}

export interface TraceStep { lane: 'client' | 'server' | 'data' | 'founder'; title: string; detail: string; tool?: string; mode?: ToolMode | 'check' }
/** One real run, start to finish: the daily briefing in Claude. */
export const TRACE: TraceStep[] = [
  { lane: 'client', title: '7:00 AM. The scheduled task wakes up in Claude', detail: 'It runs on your Claude plan. The factory is not involved yet and no model call is billed to you.' },
  { lane: 'server', title: 'Claude asks permission to start', tool: 'start_run', mode: 'check', detail: 'The factory checks three things: the routine is enabled, emergency stop is off, and Claude is allowed to run it. It answers with the instructions and the exact tools this run may use.' },
  { lane: 'data', title: 'Claude reads the state of the business', tool: 'get_portfolio_summary', mode: 'read', detail: 'Followed by list_approvals and get_finance_summary. Every number arrives with its label: actual, estimate or unverified. Claude cannot see credentials.' },
  { lane: 'data', title: 'Claude checks what you have already decided', tool: 'search_knowledge', mode: 'read', detail: 'It finds your preferences, for example “lead with paying customers” and applies them.' },
  { lane: 'data', title: 'Claude writes the briefing into the factory', tool: 'save_knowledge', mode: 'write', detail: 'This routine is at L4, so the write goes straight in. It appears on the Executive Briefing page the moment it is saved.' },
  { lane: 'server', title: 'Claude wants to recommend a $60 budget increase', tool: 'request_approval', mode: 'propose', detail: 'It cannot change the budget. The only tool available creates a request with cost, risk and alternatives.' },
  { lane: 'founder', title: 'The request waits for you', detail: 'It sits in the Approval Center. No AI client has a tool that approves anything, so nothing moves until you decide here.' },
  { lane: 'server', title: 'Claude closes the run', tool: 'finish_run', mode: 'write', detail: 'The run, its summary and all six tool calls are in the audit log. If finish_run had not arrived by 7:30, the routine would show as missed in What Needs My Attention.' },
]
