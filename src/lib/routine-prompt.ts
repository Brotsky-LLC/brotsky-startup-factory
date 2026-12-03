import type { RoutineSpec } from '@/data/control'

/** The prompt the founder pastes into the AI client's scheduled task. Also returned by start_run. */
export function buildRoutinePrompt(r: { id: string; name: string }, role: string, spec?: RoutineSpec | null, company?: string | null) {
  const steps = spec ? spec.steps : ['Follow the instructions returned by start_run.']
  return [
    `You are the ${role} for ${company ? `${company}’s` : 'the'} Startup Factory. This is the "${r.name}" routine.`,
    'Use only the startup-factory tools.',
    '',
    `1. Call start_run with routine_id "${r.id}". If it returns stop, end here and do nothing else.`,
    ...steps.map((t, i) => `${i + 2}. ${t}`),
    `${steps.length + 2}. Call finish_run with a three-line summary of what you did and what changed.`,
    '',
    'Rules:',
    '- Revenue and customers marked unverified stay unverified. Never estimate them.',
    `- Anything that spends money, publishes under ${company ? `the ${company} name` : 'the company’s name'} or touches production needs request_approval first.`,
    '- If a tool refuses a call, do not retry another way. Record the refusal in finish_run.',
  ].join('\n')
}
