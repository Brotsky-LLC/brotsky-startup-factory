/**
 * Exercises the Factory MCP the way an AI client would, against a running app: token auth, the
 * company setup run (every record it creates waits for review, with provenance), the rules that
 * refuse revenue writes, stage-gate skips and off-list tools, emergency stop, token revocation and
 * the append-only audit log.
 *
 *   npm run mcp:smoke                 creates temporary tokens, cleans up its "Test Co" records after
 *   npm run mcp:smoke -- --keep       leaves the pending "Test Co" records for a review walkthrough
 *   MCP_URL=http://localhost:3001/api/mcp npm run mcp:smoke
 *
 * It also walks the hourly runner loop with a temporary routine: check_in lists what is due, start_run
 * claims it (a second claim is refused), set_run_status reports working and blocked, finish_run sets
 * the next due time, and a run whose claim runs out is marked abandoned.
 *
 * It writes only obviously fake records ("Test Co", "Test Client"). The audit log keeps its
 * entries: it is append-only by design. `npm run db:reset` empties everything.
 */
import { createHash, randomBytes } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import postgres from 'postgres'

const BASE = process.env.MCP_URL ?? `http://localhost:${process.env.APP_PORT ?? 3000}/api/mcp`
const KEEP = process.argv.includes('--keep')
const sql = postgres(process.env.DATABASE_URL ?? 'postgres://factory:factory@localhost:5432/factory', { max: 1, onnotice: () => {} })

type Out = { isError?: boolean; content: { type: string; text?: string }[] }
const text = (r: unknown) => ((r as Out).content[0]?.text ?? '')
const json = (r: unknown) => { try { return JSON.parse(text(r)) } catch { return {} } }
let failures = 0
const check = (ok: boolean, label: string, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `\n      ${detail.replace(/\s+/g, ' ').slice(0, 220)}` : ''}`) }

async function tempToken(clientId: string) {
  const token = `bsf_${clientId}_smoke_${randomBytes(18).toString('base64url')}`
  const id = `tok-smoke-${randomBytes(4).toString('hex')}`
  await sql`insert into mcp_tokens (id, client_id, hash, hint, label) values (${id}, ${clientId}, ${createHash('sha256').update(token).digest('hex')}, ${token.slice(-4)}, 'Smoke test (temporary)')`
  return { id, token }
}
async function connect(token: string) {
  const c = new Client({ name: 'factory-smoke', version: '1.0.0' })
  await c.connect(new StreamableHTTPClientTransport(new URL(BASE), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  return c
}
const post = (token?: string) => fetch(BASE, { method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })

async function main() {
  const since = new Date()
  const [before] = await sql<{ claude: Date | null; cursor: Date | null; stop: boolean; brief: string }[]>`
    select (select last_seen_at from ai_clients where id = 'claude-code') as claude, (select last_seen_at from ai_clients where id = 'other') as cursor,
           (select emergency_stop from settings where id = 1) as stop, (select state from routines where id = 'r-brief') as brief`
  const [setupBefore] = await sql<{ next_due_at: Date | null; last_run_at: Date | null; last_outcome: string | null }[]>`select next_due_at, last_run_at, last_outcome from routines where id = 'r-setup'`
  const [marks] = await sql<{ a: number; n: number }[]>`select coalesce((select max(seq) from activity), 0)::int as a, coalesce((select max(seq) from notes), 0)::int as n`
  const tokens = [await tempToken('claude-code'), await tempToken('other')]
  const runIds: string[] = []
  const approvalIds: string[] = []
  try {
    check((await post()).status === 401, 'A call without a token is rejected')
    check((await post('bsf_wrong')).status === 401, 'A wrong token is rejected')

    const claude = await connect(tokens[0].token)
    const { tools } = await claude.listTools()
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from factory_tools`
    check(tools.length === n, 'tools/list returns the catalogue', `${tools.length} tools`)
    check(!tools.some((t) => /approve/.test(t.name) && !['request_approval', 'get_approval_decision', 'list_approvals'].includes(t.name)), 'No tool can approve anything')
    const [seen] = await sql<{ at: Date | null }[]>`select last_seen_at as at from ai_clients where id = 'claude-code'`
    check(Boolean(seen.at && seen.at >= since), 'The token identifies the client and records its first call', `claude last_seen_at ${seen.at?.toISOString()}`)

    check(Boolean((await claude.callTool({ name: 'get_setup_status', arguments: {} })).isError), 'A call without start_run is refused')
    if (before.brief === 'template') check(json(await claude.callTool({ name: 'start_run', arguments: { routine_id: 'r-brief' } })).status === 'stop', 'A template routine nobody adopted answers stop')

    const run = json(await claude.callTool({ name: 'start_run', arguments: { routine_id: 'r-setup' } }))
    check(run.status === 'go', 'start_run opens the company setup run', `run ${run.run_id}, ${run.autonomy}`)
    runIds.push(run.run_id)
    const R = run.run_id as string

    const status = json(await claude.callTool({ name: 'get_setup_status', arguments: { run_id: R } }))
    check(status.company?.id === 'company' && Array.isArray(status.templates?.routines), 'get_setup_status returns the company, brief and templates')

    const withRevenue = await claude.callTool({ name: 'create_business', arguments: { run_id: R, name: 'Test Co', kind: 'owned', stage: 'Launched', description: 'Fake business for the smoke test.', mrr: 5000 } })
    check(Boolean(withRevenue.isError) && /not writable/.test(text(withRevenue)), 'create_business refuses revenue', text(withRevenue))
    const skip = await claude.callTool({ name: 'create_business', arguments: { run_id: R, name: 'Test Co', kind: 'owned', stage: 'Revenue Generating', description: 'Fake business for the smoke test.' } })
    check(Boolean(skip.isError) && /verified paying customer/.test(text(skip)), 'create_business enforces the stage gate', text(skip))
    const noBasis = await claude.callTool({ name: 'create_business', arguments: { run_id: R, name: 'Test Co', kind: 'owned', stage: 'Launched', description: 'Fake business.', monthly_costs: { infra: 20 } } })
    check(Boolean(noBasis.isError), 'Costs without an actual/estimate label are refused', text(noBasis))

    const biz = json(await claude.callTool({ name: 'create_business', arguments: { run_id: R, id: 'test-co', name: 'Test Co', kind: 'owned', stage: 'Launched', description: 'Fake business for the smoke test.', monthly_costs: { infra: 20, ai: 5 }, costs_basis: 'estimate' } }))
    check(biz.business_id === 'test-co' && biz.review === 'pending', 'create_business creates a record waiting for review', JSON.stringify(biz))
    const ent = json(await claude.callTool({ name: 'create_entity', arguments: { run_id: R, id: 'test-client', name: 'Test Client', kind: 'client', description: 'Fake consulting client for the smoke test.' } }))
    check(ent.review === 'pending', 'create_entity creates an organization waiting for review')
    const rel = json(await claude.callTool({ name: 'set_relationship', arguments: { run_id: R, from: 'company', to: 'test-co', type: 'ownership', label: 'Owns' } }))
    check(rel.review === 'pending', 'set_relationship links the company to Test Co')
    const shared = json(await claude.callTool({ name: 'record_cost', arguments: { run_id: R, business_id: 'shared', name: 'Test hosting', category: 'infra', amount: 12, basis: 'actual' } }))
    check(shared.review === 'pending', 'record_cost "shared" creates a shared cost waiting for review')
    check(!(await claude.callTool({ name: 'set_budget', arguments: { run_id: R, business_id: 'test-co', monthly_budget: 100 } })).isError, 'set_budget sets the budget of a pending business')
    const pref = json(await claude.callTool({ name: 'save_knowledge', arguments: { run_id: R, title: 'Test preference', type: 'Founder preference', summary: 'Fake preference for the smoke test.' } }))
    check(pref.review === 'pending', 'save_knowledge during setup waits for review')
    check(json(await claude.callTool({ name: 'suggest_template', arguments: { run_id: R, kind: 'routine', template_id: 'r-brief', reason: 'Smoke test suggestion.' } })).state !== undefined, 'suggest_template marks a template as suggested')
    const off = await claude.callTool({ name: 'get_portfolio_summary', arguments: { run_id: R } })
    check(Boolean(off.isError) && /not on the tool list/.test(text(off)), 'A tool outside the routine’s list is refused', text(off))

    const [row] = await sql<{ review: string; source: string; source_run_id: string; budget: number }[]>`select review, source, source_run_id, budget from businesses where id = 'test-co'`
    check(row?.review === 'pending' && row.source === 'claude-code' && row.source_run_id === R && row.budget === 100, 'Provenance is stored: client and run', JSON.stringify(row))

    // Setup runs in whichever client the founder connected.
    const cursor = await connect(tokens[1].token)
    const cRun = json(await cursor.callTool({ name: 'start_run', arguments: { routine_id: 'r-setup' } }))
    check(cRun.status === 'stop' && /already claimed/.test(cRun.reason), 'A second AI cannot claim a routine another AI is running', cRun.reason)
    const again = json(await claude.callTool({ name: 'start_run', arguments: { routine_id: 'r-setup' } }))
    check(again.status === 'stop' && again.reason.includes(R), 'The same AI is pointed back to its open run instead of opening a second', again.reason)
    const steal = await cursor.callTool({ name: 'get_setup_status', arguments: { run_id: R } })
    check(Boolean(steal.isError) && /belongs to/.test(text(steal)), 'A client cannot use another client’s run', text(steal))

    // The hourly runner loop, with a temporary routine assigned to Claude Code.
    const RT = 'r-smoke-runner'
    await sql`insert into routines (id, name, schedule, trigger, condition, agent_id, budget, autonomy, enabled, next_run, notify, scope, client_id, state, spec)
      values (${RT}, 'Smoke runner routine', 'Every 4 hours', 'Schedule', 'Always', 'ops', 0, 2, true, '', 'Briefing', 'Portfolio', 'claude-code', 'adopted',
              ${sql.json({ when: 'Every 4 hours', writes: 'Nothing (smoke test).', tools: ['start_run', 'finish_run'], steps: ['Do nothing.'] })})`
    try {
      const ci = json(await claude.callTool({ name: 'check_in', arguments: {} }))
      const dueRow = ci.due?.find((d: { routine_id: string }) => d.routine_id === RT)
      check(ci.status === 'go' && Boolean(dueRow) && dueRow.schedule === 'Every 4 hours', 'check_in lists a new hourly-cadence routine as due, with no run_id needed', JSON.stringify(dueRow))
      check(ci.your_open_runs?.some((o: { run_id: string }) => o.run_id === R), 'check_in lists the runner’s own open runs first')
      const other = json(await cursor.callTool({ name: 'check_in', arguments: {} }))
      check(!other.due?.some((d: { routine_id: string }) => d.routine_id === RT), 'Another AI does not see a routine assigned elsewhere')
      const [{ n: checkins }] = await sql<{ n: number }[]>`select count(*)::int as n from runner_checkins where at >= ${since}`
      check(checkins >= 2, 'Each check-in is recorded', `${checkins} check-ins`)

      const claim = json(await claude.callTool({ name: 'start_run', arguments: { routine_id: RT } }))
      check(claim.status === 'go' && Boolean(claim.claim_expires_at) && claim.allowed_tools.includes('set_run_status'), 'start_run claims the routine with a lease and allows status reports', JSON.stringify({ claim_expires_at: claim.claim_expires_at }))
      runIds.push(claim.run_id)
      const after = json(await claude.callTool({ name: 'check_in', arguments: {} }))
      check(!after.due?.some((d: { routine_id: string }) => d.routine_id === RT), 'A claimed routine is no longer listed as due')

      const vague = await claude.callTool({ name: 'set_run_status', arguments: { run_id: claim.run_id, status: 'blocked', current_step: 'Reading data' } })
      check(Boolean(vague.isError) && /blocked_on/.test(text(vague)), 'Blocked without saying what is missing is refused', text(vague))
      const blocked = json(await claude.callTool({ name: 'set_run_status', arguments: { run_id: claim.run_id, status: 'blocked', current_step: 'Reading data', blocked_on: 'Smoke test: pretend a credential is missing', needs: 'founder' } }))
      const [b] = await sql<{ state: string; blocked_on: string; lease: Date }[]>`select state, blocked_on, lease_expires_at as lease from routine_runs where id = ${claim.run_id}`
      check(blocked.status === 'blocked' && b.state === 'blocked' && b.lease.getTime() > Date.now() + 20 * 3_600_000, 'set_run_status blocked is stored and holds the claim for a day', JSON.stringify(b))
      const [note] = await sql<{ n: number }[]>`select count(*)::int as n from notes where seq > ${marks.n} and title like '%blocked%'`
      check(note.n >= 1, 'A blocked run notifies the founder')
      check(json(await claude.callTool({ name: 'set_run_status', arguments: { run_id: claim.run_id, status: 'working', current_step: 'Back on it', progress: 50 } })).status === 'working', 'set_run_status working records the current step')

      const fin = json(await claude.callTool({ name: 'finish_run', arguments: { run_id: claim.run_id, outcome: 'skipped', summary: 'Smoke test: nothing to do.', next_note: 'Smoke note for the next run' } }))
      const hours = (new Date(fin.next_due_at).getTime() - Date.now()) / 3_600_000
      check(fin.outcome === 'skipped' && hours > 3.9 && hours < 4.1, 'finish_run with an outcome sets the next due time from the schedule', fin.next_due_at)
      const later = json(await claude.callTool({ name: 'check_in', arguments: {} }))
      const up = later.upcoming?.find((u: { routine_id: string }) => u.routine_id === RT)
      check(up?.last_run?.next_note === 'Smoke note for the next run' && up.last_run.outcome === 'skipped', 'check_in shows the last run’s outcome and note', JSON.stringify(up?.last_run))

      await sql`update routines set next_due_at = now() where id = ${RT}`
      const stale = json(await claude.callTool({ name: 'start_run', arguments: { routine_id: RT } }))
      runIds.push(stale.run_id)
      await sql`update routine_runs set lease_expires_at = now() - interval '1 minute' where id = ${stale.run_id}`
      const swept = json(await claude.callTool({ name: 'check_in', arguments: {} }))
      const [ab] = await sql<{ status: string }[]>`select status from routine_runs where id = ${stale.run_id}`
      check(ab.status === 'abandoned' && swept.due?.some((d: { routine_id: string }) => d.routine_id === RT), 'A run whose claim ran out is marked abandoned and the routine is due again', ab.status)

      // Routine management over the MCP: reads are open, every change is an approval that carries it.
      const listed = json(await claude.callTool({ name: 'list_routines', arguments: {} }))
      check(listed.routines?.some((r: { id: string }) => r.id === RT), 'list_routines works without a run')
      const one = json(await claude.callTool({ name: 'get_routine', arguments: { routine_id: RT } }))
      check(one.id === RT && one.read_as === 'Every 4 hours' && Array.isArray(one.recent_runs), 'get_routine returns the routine with its recent runs')
      const badSchedule = await claude.callTool({ name: 'propose_routine', arguments: { name: 'Smoke proposed routine', schedule: 'whenever', steps: ['Do nothing.'], reason: 'Smoke test proposal.' } })
      check(Boolean(badSchedule.isError) && /not understood/.test(text(badSchedule)), 'propose_routine refuses a schedule it cannot read', text(badSchedule))
      const badTool = await claude.callTool({ name: 'propose_routine', arguments: { name: 'Smoke proposed routine', schedule: 'Every day, 7:00 AM', steps: ['Do nothing.'], tools: ['approve_everything'], reason: 'Smoke test proposal.' } })
      check(Boolean(badTool.isError) && /Unknown tools/.test(text(badTool)), 'propose_routine refuses tools that do not exist', text(badTool))
      const created = json(await claude.callTool({ name: 'propose_routine', arguments: { name: 'Smoke proposed routine', schedule: 'Every day, 7:00 AM', steps: ['Do nothing.'], tools: ['get_portfolio_summary'], reason: 'Smoke test proposal.' } }))
      if (created.approval_id) approvalIds.push(created.approval_id)
      const [ap] = await sql<{ action: { kind: string; fields: { name: string; clientId: string } } }[]>`select action from approvals where id = ${created.approval_id ?? ''}`
      check(created.status === 'pending' && ap?.action.kind === 'routine.create' && ap.action.fields.clientId === 'claude-code', 'propose_routine without a run files an approval carrying the new routine, assigned to the asking AI', JSON.stringify(created.change))
      const [{ n: notCreated }] = await sql<{ n: number }[]>`select count(*)::int as n from routines where name = 'Smoke proposed routine'`
      check(notCreated === 0, 'Nothing is created before the founder approves')
      const dup = await claude.callTool({ name: 'propose_routine', arguments: { name: 'Smoke proposed routine', schedule: 'Every day, 7:00 AM', steps: ['Do nothing.'], reason: 'Smoke test proposal again.' } })
      check(Boolean(dup.isError) && /already waiting/.test(text(dup)), 'The same request is not filed twice', text(dup))
      const change = json(await claude.callTool({ name: 'propose_routine_change', arguments: { routine_id: RT, schedule: 'Weekdays at 9:00 AM', priority: 5, reason: 'Smoke test change.' } }))
      if (change.approval_id) approvalIds.push(change.approval_id)
      check(change.status === 'pending' && change.change?.some((l: string) => l.startsWith('Schedule: Every 4 hours →')), 'propose_routine_change shows the change as before → after', JSON.stringify(change.change))
      const removal = json(await claude.callTool({ name: 'propose_routine_removal', arguments: { routine_id: RT, reason: 'Smoke test removal.' } }))
      if (removal.approval_id) approvalIds.push(removal.approval_id)
      check(removal.status === 'pending', 'propose_routine_removal files an approval')
      const setupGone = await claude.callTool({ name: 'propose_routine_removal', arguments: { routine_id: 'r-setup', reason: 'Smoke test removal.' } })
      check(Boolean(setupGone.isError) && /Company setup/.test(text(setupGone)), 'Company setup cannot be removed over the MCP', text(setupGone))
    } finally {
      await sql`delete from routine_run_steps where run_id in (select id from routine_runs where routine_id = ${RT})`
      await sql`delete from routine_runs where routine_id = ${RT}`
      await sql`delete from routines where id = ${RT}`
    }

    await sql`update settings set emergency_stop = true where id = 1`
    const stopped = await claude.callTool({ name: 'get_setup_status', arguments: { run_id: R } })
    await sql`update settings set emergency_stop = ${before.stop} where id = 1`
    check(Boolean(stopped.isError) && /Emergency stop/.test(text(stopped)), 'Emergency stop refuses every call', text(stopped))

    check(!(await claude.callTool({ name: 'finish_run', arguments: { run_id: R, summary: 'Smoke test: created Test Co records for review.' } })).isError, 'finish_run closes the run')

    // Clients that cannot send a header put the token in the address instead.
    const viaUrl = (tok: string) => fetch(`${BASE.replace(/\/$/, '')}/t/${tok}`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })
    const urlOk = await viaUrl(tokens[1].token)
    check(urlOk.status === 200 && /start_run/.test(await urlOk.text()), 'The token-in-address endpoint (/api/mcp/t/<token>) answers tools/list')
    check((await viaUrl('bsf_wrong')).status === 401, 'The token-in-address endpoint rejects a wrong token')
    check((await post(`Bearer ${tokens[0].token}`)).status === 200, 'A doubled "Bearer Bearer" header from a client is tolerated')

    await sql`update mcp_tokens set revoked_at = now() where id = ${tokens[1].id}`
    check((await post(tokens[1].token)).status === 401, 'A revoked token is rejected')
    check((await viaUrl(tokens[1].token)).status === 401, 'A revoked token is rejected in the address too')

    const rows = await sql<{ seq: number; actor: string; tool: string; outcome: string; reason: string | null }[]>`
      select seq, actor, tool, outcome, reason from audit_log where kind = 'tool_call' and at >= ${since} order by seq`
    console.log('\nAudit log entries written by this run:')
    for (const a of rows) console.log(`  #${a.seq}  ${a.actor.padEnd(8)} ${(a.tool ?? '').padEnd(22)} ${a.outcome}${a.reason ? `  (${a.reason.slice(0, 80)})` : ''}`)
    check(rows.some((a) => a.outcome === 'allowed') && rows.filter((a) => a.outcome === 'refused').length >= 5, 'Audit recorded the allowed and refused calls', `${rows.length} entries`)
    const tamper = await sql`update audit_log set outcome = 'allowed' where seq = ${rows[0]?.seq ?? 0}`.then(() => 'updated', (e: Error) => e.message)
    check(tamper !== 'updated', 'Audit log is append-only (UPDATE is blocked)', tamper)
  } finally {
    await sql`update settings set emergency_stop = ${before.stop} where id = 1`
    if (!KEEP) {
      await sql`delete from relationships where source_run_id = any(${runIds}) or "from" in ('test-co', 'test-client') or "to" in ('test-co', 'test-client')`
      await sql`delete from businesses where id = 'test-co'`
      await sql`delete from entities where id = 'test-client'`
      await sql`delete from cost_entries where biz = 'test-co'`
      await sql`delete from shared_costs where source_run_id = any(${runIds})`
      await sql`delete from knowledge where source_run_id = any(${runIds})`
      await sql`update routines set state = 'template', suggested_by = null where id = 'r-brief' and state = 'suggested'`
      await sql`delete from routine_run_steps where run_id = any(${runIds})`
      await sql`delete from routine_runs where id = any(${runIds})`
      await sql`delete from approvals where id = any(${approvalIds})`
      await sql`delete from runner_checkins where at >= ${since} and client_id in ('claude-code', 'other')`
      await sql`update routines set next_due_at = ${setupBefore.next_due_at}, last_run_at = ${setupBefore.last_run_at}, last_outcome = ${setupBefore.last_outcome} where id = 'r-setup'`
      await sql`delete from activity where seq > ${marks.a}`
      await sql`delete from notes where seq > ${marks.n}`
      await sql`delete from mcp_tokens where id = any(${tokens.map((t) => t.id)})`
      await sql`update ai_clients set last_seen_at = ${before.claude} where id = 'claude-code'`
      await sql`update ai_clients set last_seen_at = ${before.cursor} where id = 'other'`
      await sql`update settings set version = version + 1 where id = 1`
      console.log('\nCleaned up the Test Co records and temporary tokens. Audit entries stay (append-only).')
    } else {
      await sql`delete from mcp_tokens where id = any(${tokens.map((t) => t.id)})`
      await sql`update settings set version = version + 1 where id = 1`
      console.log('\n--keep: the pending Test Co records stay for review. Temporary tokens were removed.')
    }
    await sql.end()
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll MCP checks passed')
  process.exit(failures ? 1 : 0)
}

main().catch(async (e) => { console.error(e); await sql.end().catch(() => {}); process.exit(1) })
