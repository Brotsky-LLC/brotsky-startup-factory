import { z } from 'zod'

export const pullRequestEventSchema = z.object({
  repository: z.string().regex(/^[a-z\d_.-]+\/[a-z\d_.-]+$/i).max(200).transform((value) => value.toLowerCase()),
  number: z.number().int().positive(),
  head_sha: z.string().regex(/^[a-f\d]{40}$/i).transform((value) => value.toLowerCase()),
  kind: z.enum(['check', 'pull_request', 'review']),
  event_id: z.string().trim().min(1).max(160).optional(),
}).strict()
export type PullRequestEvent = z.infer<typeof pullRequestEventSchema>

/** A review or check can happen more than once for a head; only deduplicate a replay of the same event. */
export function prEventKey(event: PullRequestEvent | null | undefined): string | null {
  if (!event?.event_id) return null
  return [event.repository, event.number, event.head_sha, event.kind, event.event_id].join(':')
}
