import type { RoutineSpec } from '@/data/control'

/** The instructions for one routine. start_run returns them; they can also be pasted to run that routine on its own. */
export function buildRoutinePrompt(r: { id: string; name: string }, role: string, spec?: RoutineSpec | null, company?: string | null) {
  const steps = spec ? spec.steps : ['Follow the instructions returned by start_run.']
  const trigger = r.id === 'r-pr' ? ' For a GitHub-triggered run, include pr_event for this exact repository, PR number, head SHA and event kind. Supply event_id when the provider gives one.' : ''
  return [
    `You are the ${role} for ${company ? `${company}’s` : 'the'} Startup Factory. This is the "${r.name}" routine.`,
    'Use only the startup-factory tools.',
    '',
    `1. Call start_run with routine_id "${r.id}" (skip this if you already claimed it).${trigger} If it returns stop, end here and do nothing else.`,
    ...steps.map((t, i) => `${i + 2}. ${t}`),
    `${steps.length + 2}. Call finish_run with an outcome (done, skipped, failed or partial), a three-line summary of what you did and what changed, and a next_note under 800 characters for the next run.`,
    '',
    'Rules:',
    '- Keep the run’s status current with set_run_status: working with the step you are on, or blocked with what you are stuck on and who can unblock it.',
    '- Revenue and customers marked unverified stay unverified. Never estimate them.',
    `- Anything that spends money, publishes under ${company ? `the ${company} name` : 'the company’s name'} or touches production needs request_approval first.`,
    '- If a tool refuses a call, do not retry another way. Record the refusal in finish_run.',
  ].join('\n')
}

/**
 * The one scheduled task every AI client gets. It is the same for every client: the MCP token in the
 * client's connector tells the factory who is calling, and the factory decides what is due.
 */
export function buildRunnerPrompt(company?: string | null) {
  const name = company ? `${company} Startup Factory` : 'Startup Factory'
  return [
    `Run every hour. Work through the ${name} routines that are due. Use Startup Factory to claim, report and close work. Only use external sources authorized by each check.`,
    '',
    '1. Call check_in. If it answers stop, end here.',
    '2. If check_in lists any of your own open runs, deal with them first: continue the work, or close them with finish_run.',
    '3. Look at the routines it lists as due, highest first. For each, use its last runs and their next_note to decide: run it, skip it with a reason, or leave it for a later hour.',
    '4. To run or skip one, claim it with start_run using its routine_id and from_runner: true. If start_run answers stop (another AI has it, or it was paused), move on to the next one.',
    '5. Follow the instructions start_run returns. Keep the run’s status current with set_run_status: working with the step you are on, or blocked with what you are stuck on (blocked_on) and who can unblock it (needs).',
    '6. Close every claimed routine with finish_run: outcome done, skipped, failed or partial, a short summary, and a next_note for whoever runs it next. If it returned due_checks, include a check_results item for each one.',
    '7. Take on no more routines than check_in allows this hour (max_routines_this_wake). Stop early if you are near your usage limit; the rest stay due.',
    '',
    'Never estimate revenue or customers. Anything that spends money, publishes or touches production needs request_approval first. Only the founder approves.',
  ].join('\n')
}
